"use server";

import { revalidatePath } from "next/cache";
import type { SleepMinutes } from "@/domain/schedule";
import { addDaysYmd, resolveDayType, type DayType } from "@/domain/time";
import { advanceStrengthSlot, type StrengthSlotIndex } from "@/domain/workout";
import {
  computeDayScheduleFromDb,
  isValidYmd,
  mergeDoneState,
  parseScheduleBlocks,
} from "@/lib/schedule";
import { toUserSettingsView } from "@/lib/settings";
import type { Json } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { syncCertificationProgressAndTrophy } from "@/lib/goals-sync";

export type ScheduleActionResult = {
  ok: boolean;
  error?: string;
  notice?: string;
};

async function getAuthedContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("ログインセッションが切れました。再ログインしてください。");
  }

  let { data: settingsRow } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!settingsRow) {
    const { data: inserted, error } = await supabase
      .from("user_settings")
      .insert({ user_id: user.id })
      .select("*")
      .single();

    if (error || !inserted) {
      throw new Error("ユーザー設定の読み込みに失敗しました。");
    }
    settingsRow = inserted;
  }

  return {
    supabase,
    userId: user.id,
    settings: toUserSettingsView(settingsRow),
  };
}

/**
 * 日次フラグ（勉強会・睡眠・有給）の切替、または最新設定での再生成を行う
 * 勉強会フラグを変更した場合、翌日レコードが既にDBにあれば翌朝ランOFF連動も自動更新する
 */
export async function updateDayScheduleOptions(input: {
  date: string;
  hasStudySession?: boolean;
  sleepMinutes?: SleepMinutes;
  togglePto?: boolean;
  regenerate?: boolean;
}): Promise<ScheduleActionResult> {
  if (!isValidYmd(input.date)) {
    return { ok: false, error: "日付の形式が不正です。" };
  }

  try {
    const { supabase, userId, settings } = await getAuthedContext();

    const { data: existing } = await supabase
      .from("daily_schedules")
      .select("*")
      .eq("user_id", userId)
      .eq("schedule_date", input.date)
      .maybeSingle();

    const calendarDayType = resolveDayType(input.date);
    let nextDayType: DayType =
      (existing?.day_type as DayType | undefined) ?? calendarDayType;

    if (input.togglePto && calendarDayType === "weekday") {
      nextDayType = nextDayType === "pto" ? "weekday" : "pto";
    }

    const nextHasStudySession =
      input.hasStudySession ?? existing?.has_study_session ?? false;
    const nextSleepMinutes: SleepMinutes =
      input.sleepMinutes ??
      (existing?.sleep_minutes === 360
        ? 360
        : existing?.sleep_minutes === 450
          ? 450
          : settings.defaultSleepMinutes);

    const computed = await computeDayScheduleFromDb({
      supabase,
      userId,
      date: input.date,
      settings,
      dayTypeOverride: nextDayType,
      hasStudySessionOverride: nextHasStudySession,
      sleepMinutesOverride: nextSleepMinutes,
    });

    const prevBlocks = existing
      ? parseScheduleBlocks(existing.schedule_blocks)
      : [];
    const mergedBlocks = mergeDoneState(computed.generated.blocks, prevBlocks);

    const { error: upsertErr } = await supabase.from("daily_schedules").upsert(
      {
        user_id: userId,
        schedule_date: input.date,
        day_type: computed.dayType,
        has_study_session: computed.hasStudySession,
        sleep_minutes: computed.sleepMinutes,
        is_commute_day: computed.generated.isCommuteDay,
        wake_up_time: computed.generated.wakeUpTime,
        bed_time: computed.generated.bedTime,
        planned_desk_study_min: computed.generated.plannedDeskStudyMin,
        planned_commute_study_min: computed.generated.plannedCommuteStudyMin,
        schedule_blocks: mergedBlocks as unknown as NonNullable<Json>,
      },
      { onConflict: "user_id,schedule_date" }
    );

    if (upsertErr) {
      return { ok: false, error: `保存に失敗しました: ${upsertErr.message}` };
    }

    let notice: string | undefined;

    // 勉強会フラグ変更時、翌日D+1の保存済みスケジュールがあれば連動再計算する
    if (input.hasStudySession !== undefined) {
      const nextDate = addDaysYmd(input.date, 1);
      const { data: nextDayRow } = await supabase
        .from("daily_schedules")
        .select("*")
        .eq("user_id", userId)
        .eq("schedule_date", nextDate)
        .maybeSingle();

      if (nextDayRow) {
        const nextComputed = await computeDayScheduleFromDb({
          supabase,
          userId,
          date: nextDate,
          settings,
          dayTypeOverride: nextDayRow.day_type as DayType,
          hasStudySessionOverride: nextDayRow.has_study_session,
          sleepMinutesOverride: nextDayRow.sleep_minutes === 360 ? 360 : 450,
          prevDayHasStudySessionOverride: nextHasStudySession,
        });

        const nextMergedBlocks = mergeDoneState(
          nextComputed.generated.blocks,
          parseScheduleBlocks(nextDayRow.schedule_blocks)
        );

        await supabase
          .from("daily_schedules")
          .update({
            is_commute_day: nextComputed.generated.isCommuteDay,
            wake_up_time: nextComputed.generated.wakeUpTime,
            bed_time: nextComputed.generated.bedTime,
            planned_desk_study_min: nextComputed.generated.plannedDeskStudyMin,
            planned_commute_study_min:
              nextComputed.generated.plannedCommuteStudyMin,
            schedule_blocks: nextMergedBlocks as unknown as NonNullable<Json>,
          })
          .eq("id", nextDayRow.id);
      }

      notice = nextHasStudySession
        ? "勉強会をONにしました（翌朝ランOFF連動が適用されます）。"
        : "勉強会をOFFにしました。";
    } else if (input.regenerate) {
      notice = "最新の基本設定でスケジュールを再計算しました。";
    }

    revalidatePath("/");
    return { ok: true, notice };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}

/**
 * タイムライン上の1ブロックの完了状態を切り替え、運動ブロックは workout_logs と 3分割キューへ連動させる
 */
export async function toggleScheduleBlockDone(input: {
  date: string;
  blockIndex: number;
}): Promise<ScheduleActionResult> {
  if (!isValidYmd(input.date)) {
    return { ok: false, error: "日付の形式が不正です。" };
  }

  try {
    const { supabase, userId, settings } = await getAuthedContext();

    let { data: row } = await supabase
      .from("daily_schedules")
      .select("*")
      .eq("user_id", userId)
      .eq("schedule_date", input.date)
      .maybeSingle();

    let blocks: ReturnType<typeof parseScheduleBlocks> = [];
    let eveningSlotInfo:
      | { slotIndex: StrengthSlotIndex; slotName: string }
      | undefined;

    if (!row) {
      const computed = await computeDayScheduleFromDb({
        supabase,
        userId,
        date: input.date,
        settings,
      });

      if (computed.eveningWorkout.type === "strength") {
        eveningSlotInfo = {
          slotIndex: computed.eveningWorkout.slotIndex,
          slotName: computed.eveningWorkout.slotName,
        };
      }

      const { data: inserted, error: insertErr } = await supabase
        .from("daily_schedules")
        .insert({
          user_id: userId,
          schedule_date: input.date,
          day_type: computed.dayType,
          has_study_session: computed.hasStudySession,
          sleep_minutes: computed.sleepMinutes,
          is_commute_day: computed.generated.isCommuteDay,
          wake_up_time: computed.generated.wakeUpTime,
          bed_time: computed.generated.bedTime,
          planned_desk_study_min: computed.generated.plannedDeskStudyMin,
          planned_commute_study_min: computed.generated.plannedCommuteStudyMin,
          schedule_blocks: computed.generated.blocks as unknown as NonNullable<Json>,
        })
        .select("*")
        .single();

      if (insertErr || !inserted) {
        return { ok: false, error: "スケジュールの初回保存に失敗しました。" };
      }
      row = inserted;
      blocks = computed.generated.blocks;
    } else {
      blocks = parseScheduleBlocks(row.schedule_blocks);
    }

    const target = blocks[input.blockIndex];
    if (!target) {
      return { ok: false, error: "対象のブロックが見つかりませんでした。" };
    }

    const nextDone = !target.done;
    const updatedBlocks = blocks.map((b, idx) =>
      idx === input.blockIndex ? { ...b, done: nextDone } : b
    );

    const { error: updateErr } = await supabase
      .from("daily_schedules")
      .update({ schedule_blocks: updatedBlocks as unknown as NonNullable<Json> })
      .eq("id", row.id);

    if (updateErr) {
      return { ok: false, error: `更新に失敗しました: ${updateErr.message}` };
    }

    let notice: string | undefined;

    // 運動ブロック（run / core / strength）は workout_logs に同期する
    if (
      target.type === "run" ||
      target.type === "core" ||
      target.type === "strength"
    ) {
      const durationMin = Math.max(1, target.endMin - target.startMin);
      const { data: existingLog } = await supabase
        .from("workout_logs")
        .select("*")
        .eq("user_id", userId)
        .eq("workout_date", input.date)
        .eq("category", target.type)
        .maybeSingle();

      if (target.type === "strength") {
        // ラベルから部位名を推定（または現在の次スロットを採用）
        const matchedIndex = settings.strengthSplitNames.findIndex((name) =>
          target.label.includes(name)
        );
        const slotIndex: StrengthSlotIndex =
          eveningSlotInfo?.slotIndex ??
          ((existingLog?.strength_slot_index ??
            (matchedIndex >= 0
              ? matchedIndex
              : settings.strengthNextSlotIndex)) as StrengthSlotIndex);
        const slotName =
          eveningSlotInfo?.slotName ??
          existingLog?.strength_slot_name ??
          settings.strengthSplitNames[slotIndex];

        if (existingLog) {
          await supabase
            .from("workout_logs")
            .update({
              status: nextDone ? "completed" : "planned",
              duration_minutes: durationMin,
              strength_slot_index: slotIndex,
              strength_slot_name: slotName,
            })
            .eq("id", existingLog.id);
        } else if (nextDone) {
          await supabase.from("workout_logs").insert({
            user_id: userId,
            workout_date: input.date,
            category: "strength",
            strength_slot_index: slotIndex,
            strength_slot_name: slotName,
            duration_minutes: durationMin,
            status: "completed",
            source: "auto",
          });
        }

        // 完了で次の3分割スロットへ自動進行（取り消し時は元スロットへ戻す）
        if (nextDone && existingLog?.status !== "completed") {
          const nextSlot = advanceStrengthSlot(slotIndex, "completed");
          await supabase
            .from("user_settings")
            .update({ strength_next_slot_index: nextSlot })
            .eq("user_id", userId);
          notice = `筋トレ（${slotName}）を記録しました。次回スロットは「${settings.strengthSplitNames[nextSlot]}」です。`;
        } else if (!nextDone && existingLog?.status === "completed") {
          await supabase
            .from("user_settings")
            .update({ strength_next_slot_index: slotIndex })
            .eq("user_id", userId);
        }
      } else {
        // run / core
        if (existingLog) {
          await supabase
            .from("workout_logs")
            .update({
              status: nextDone ? "completed" : "planned",
              duration_minutes: durationMin,
            })
            .eq("id", existingLog.id);
        } else if (nextDone) {
          await supabase.from("workout_logs").insert({
            user_id: userId,
            workout_date: input.date,
            category: target.type,
            duration_minutes: durationMin,
            status: "completed",
            source: "auto",
          });
        }
      }
    }
    
    // 学習ブロック（desk_study / commute_train_study / study_session）をプライマリ資格へ自動同期
    if (
      target.type === "desk_study" ||
      target.type === "commute_train_study" ||
      target.type === "study_session"
    ) {
      const { data: primaryCert } = await supabase
        .from("certifications")
        .select("id")
        .eq("user_id", userId)
        .eq("is_primary", true)
        .maybeSingle();

      if (primaryCert) {
        const studyType =
        target.type === "desk_study"
          ? "desk"
          : target.type === "commute_train_study"
          ? "commute"
          : "session";
        const autoMemo = `[カレンダー自動] ${target.startTime}-${target.endTime} ${target.label}`;
        const durationMin = Math.max(1, target.endMin - target.startMin);

        if (nextDone) {
          const { data: existingStudyLog } = await supabase
            .from("study_logs")
            .select("id")
            .eq("user_id", userId)
            .eq("certification_id", primaryCert.id)
            .eq("study_date", input.date)
            .eq("memo", autoMemo)
            .maybeSingle();

          if (!existingStudyLog) {
            await supabase.from("study_logs").insert({
              user_id: userId,
              certification_id: primaryCert.id,
              study_date: input.date,
              duration_minutes: durationMin,
              study_type: studyType,
              memo: autoMemo,
            });
          }

          const syncRes = await syncCertificationProgressAndTrophy({
            supabase,
            userId,
            certificationId: primaryCert.id,
            referenceDateYmd: input.date,
          });

          notice = syncRes.awardedWeeklyTrophy
            ? `学習 ${durationMin}分をメイン資格へ自動記録しました！トロフィー「学習ペースキープ」を獲得しました！`
            : `学習 ${durationMin}分をメイン資格のログへ自動記録しました。`;
        } else {
          await supabase
            .from("study_logs")
            .delete()
            .eq("user_id", userId)
            .eq("certification_id", primaryCert.id)
            .eq("study_date", input.date)
            .eq("memo", autoMemo);

          await syncCertificationProgressAndTrophy({
            supabase,
            userId,
            certificationId: primaryCert.id,
            referenceDateYmd: input.date,
          });
        }
      }
    }

    revalidatePath("/");
    revalidatePath("/settings");
    revalidatePath("/goals");
    return { ok: true, notice };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}
