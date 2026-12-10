"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { syncCertificationProgressAndTrophy } from "@/lib/goals-sync";
import { createClient } from "@/lib/supabase/server";

export type GoalActionResult = {
  ok: boolean;
  error?: string;
  notice?: string;
};

const ymdRegex = /^\d{4}-\d{2}-\d{2}$/;

const createGeneralGoalSchema = z.object({
  title: z.string().trim().min(1, "目標タイトルを入力してください").max(100),
  description: z.string().trim().max(500).optional(),
  category: z.enum(["fitness", "career", "lifestyle", "general"]),
  progressType: z.enum(["boolean", "numeric", "hours"]),
  targetValue: z.coerce.number().positive().optional(),
  unit: z.string().trim().max(20).optional(),
  deadlineDate: z.string().regex(ymdRegex, "期限日の形式が不正です"),
});

const createCertGoalSchema = z.object({
  title: z.string().trim().min(1, "資格名を入力してください").max(100),
  description: z.string().trim().max(500).optional(),
  examDate: z.string().regex(ymdRegex, "試験日の形式が不正です"),
  targetTotalHours: z.coerce
    .number()
    .min(1, "目標総学習時間は1時間以上で入力してください")
    .max(5000),
  weekdayTargetMinutes: z.coerce.number().int().min(0).max(720),
  holidayTargetMinutes: z.coerce.number().int().min(0).max(960),
  isPrimary: z.boolean(),
});

const studyLogSchema = z.object({
  certificationId: z.string().uuid("資格の指定が不正です"),
  studyDate: z.string().regex(ymdRegex, "日付の形式が不正です"),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(1, "1分以上で入力してください")
    .max(960, "1回の記録は960分以内で入力してください"),
  studyType: z.enum(["desk", "commute", "session"]),
  memo: z.string().trim().max(300).optional(),
});

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("ログインセッションが切れました。再ログインしてください。");
  }
  return { supabase, userId: user.id };
}

/**
 * 一般目標を新規作成する
 */
export async function createGeneralGoal(
  formData: FormData
): Promise<GoalActionResult> {
  try {
    const { supabase, userId } = await requireUser();
    const rawTarget = formData.get("target_value");

    const parsed = createGeneralGoalSchema.safeParse({
      title: formData.get("title"),
      description: String(formData.get("description") ?? "") || undefined,
      category: formData.get("category") ?? "general",
      progressType: formData.get("progress_type") ?? "numeric",
      targetValue:
        rawTarget && String(rawTarget).trim() !== "" ? rawTarget : undefined,
      unit: String(formData.get("unit") ?? "") || undefined,
      deadlineDate: formData.get("deadline_date"),
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "入力内容を確認してください。",
      };
    }

    const v = parsed.data;
    if (v.progressType !== "boolean" && !v.targetValue) {
      return {
        ok: false,
        error: "数値・時間型の目標には目標値（1以上）を入力してください。",
      };
    }

    const { error } = await supabase.from("goals").insert({
      user_id: userId,
      title: v.title,
      description: v.description ?? null,
      category: v.category,
      progress_type: v.progressType,
      target_value: v.progressType === "boolean" ? null : (v.targetValue ?? null),
      current_value: 0,
      unit:
        v.progressType === "hours"
          ? "時間"
          : v.progressType === "boolean"
            ? null
            : (v.unit ?? "回"),
      deadline_date: v.deadlineDate,
      status: "active",
    });

    if (error) {
      return { ok: false, error: `作成に失敗しました: ${error.message}` };
    }

    revalidatePath("/goals");
    return { ok: true, notice: `目標「${v.title}」を作成しました。` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}

/**
 * 資格目標（goals + certifications）を新規作成する
 */
export async function createCertificationGoal(
  formData: FormData
): Promise<GoalActionResult> {
  try {
    const { supabase, userId } = await requireUser();

    const parsed = createCertGoalSchema.safeParse({
      title: formData.get("title"),
      description: String(formData.get("description") ?? "") || undefined,
      examDate: formData.get("exam_date"),
      targetTotalHours: formData.get("target_total_hours"),
      weekdayTargetMinutes: formData.get("weekday_target_minutes"),
      holidayTargetMinutes: formData.get("holiday_target_minutes"),
      isPrimary: formData.get("is_primary") === "on",
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "入力内容を確認してください。",
      };
    }

    const v = parsed.data;
    const targetTotalMinutes = Math.round(v.targetTotalHours * 60);

    // 既存の資格が無い場合は自動でプライマリにする
    const { count: existingCertCount } = await supabase
      .from("certifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId);

    const makePrimary = v.isPrimary || (existingCertCount ?? 0) === 0;

    if (makePrimary) {
      await supabase
        .from("certifications")
        .update({ is_primary: false })
        .eq("user_id", userId)
        .eq("is_primary", true);
    }

    const { data: goal, error: goalErr } = await supabase
      .from("goals")
      .insert({
        user_id: userId,
        title: v.title,
        description: v.description ?? null,
        category: "certification",
        progress_type: "hours",
        target_value: v.targetTotalHours,
        current_value: 0,
        unit: "時間",
        deadline_date: v.examDate,
        status: "active",
      })
      .select("id")
      .single();

    if (goalErr || !goal) {
      return {
        ok: false,
        error: `資格目標の作成に失敗しました: ${goalErr?.message ?? ""}`,
      };
    }

    const { error: certErr } = await supabase.from("certifications").insert({
      user_id: userId,
      goal_id: goal.id,
      exam_date: v.examDate,
      target_total_minutes: targetTotalMinutes,
      weekday_target_minutes: v.weekdayTargetMinutes,
      holiday_target_minutes: v.holidayTargetMinutes,
      is_primary: makePrimary,
    });

    if (certErr) {
      // ロールバック相当で作成したgoalを削除
      await supabase.from("goals").delete().eq("id", goal.id);
      return {
        ok: false,
        error: `資格設定の保存に失敗しました: ${certErr.message}`,
      };
    }

    revalidatePath("/goals");
    revalidatePath("/");
    return {
      ok: true,
      notice: makePrimary
        ? `資格「${v.title}」をメイン資格として登録しました（カレンダーと自動連動します）。`
        : `資格「${v.title}」を登録しました。`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}

/**
 * メイン資格（カレンダー連動対象）を切り替える
 */
export async function setPrimaryCertification(
  certificationId: string
): Promise<GoalActionResult> {
  try {
    const { supabase, userId } = await requireUser();

    await supabase
      .from("certifications")
      .update({ is_primary: false })
      .eq("user_id", userId);

    const { error } = await supabase
      .from("certifications")
      .update({ is_primary: true })
      .eq("id", certificationId)
      .eq("user_id", userId);

    if (error) {
      return { ok: false, error: `切替に失敗しました: ${error.message}` };
    }

    revalidatePath("/goals");
    revalidatePath("/");
    return {
      ok: true,
      notice: "メイン資格を切り替えました（カレンダーの学習枠・自動記録対象が更新されます）。",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}

/**
 * 一般目標の進捗値を更新する
 */
export async function updateGoalValue(input: {
  goalId: string;
  currentValue: number;
}): Promise<GoalActionResult> {
  if (Number.isNaN(input.currentValue) || input.currentValue < 0) {
    return { ok: false, error: "0以上の数値を入力してください。" };
  }

  try {
    const { supabase, userId } = await requireUser();

    const { error } = await supabase
      .from("goals")
      .update({ current_value: input.currentValue })
      .eq("id", input.goalId)
      .eq("user_id", userId);

    if (error) {
      return { ok: false, error: `更新に失敗しました: ${error.message}` };
    }

    revalidatePath("/goals");
    return { ok: true, notice: "進捗を更新しました。" };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}

/**
 * 目標を達成済みにし、初達成ならトロフィー「初陣の旗」を付与する
 */
export async function achieveGoal(input: {
  goalId: string;
  reflectionNote?: string;
}): Promise<GoalActionResult> {
  try {
    const { supabase, userId } = await requireUser();

    const { data: goal } = await supabase
      .from("goals")
      .select("id, title, progress_type, target_value, current_value")
      .eq("id", input.goalId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!goal) {
      return { ok: false, error: "対象の目標が見つかりませんでした。" };
    }

    const nextValue =
      goal.progress_type === "boolean"
        ? 1
        : goal.target_value
          ? Math.max(goal.current_value, goal.target_value)
          : goal.current_value;

    const { error } = await supabase
      .from("goals")
      .update({
        status: "achieved",
        current_value: nextValue,
        achieved_at: new Date().toISOString(),
        reflection_note: input.reflectionNote?.trim() || null,
      })
      .eq("id", goal.id)
      .eq("user_id", userId);

    if (error) {
      return { ok: false, error: `達成処理に失敗しました: ${error.message}` };
    }

    // 初回達成トロフィー（first_goal_achieved）判定
    let earnedFirstTrophy = false;
    const { data: existingTrophy } = await supabase
      .from("user_achievements")
      .select("id")
      .eq("user_id", userId)
      .eq("achievement_code", "first_goal_achieved")
      .eq("period_key", "once")
      .maybeSingle();

    if (!existingTrophy) {
      const { error: trophyErr } = await supabase
        .from("user_achievements")
        .insert({
          user_id: userId,
          achievement_code: "first_goal_achieved",
          period_key: "once",
          meta: { goal_id: goal.id, title: goal.title },
        });
      if (!trophyErr) {
        earnedFirstTrophy = true;
      }
    }

    revalidatePath("/goals");
    return {
      ok: true,
      notice: earnedFirstTrophy
        ? `目標「${goal.title}」を達成しました！トロフィー「初陣の旗」を獲得しました！`
        : `目標「${goal.title}」を達成済みにしました。`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}

/**
 * 達成済みの目標を進行中へ戻す
 */
export async function reopenGoal(goalId: string): Promise<GoalActionResult> {
  try {
    const { supabase, userId } = await requireUser();
    const { error } = await supabase
      .from("goals")
      .update({ status: "active", achieved_at: null })
      .eq("id", goalId)
      .eq("user_id", userId);

    if (error) {
      return { ok: false, error: `更新に失敗しました: ${error.message}` };
    }

    revalidatePath("/goals");
    return { ok: true, notice: "目標を進行中へ戻しました。" };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}

/**
 * 目標（資格の場合は certifications / study_logs もカスケード削除）を削除する
 */
export async function deleteGoal(goalId: string): Promise<GoalActionResult> {
  try {
    const { supabase, userId } = await requireUser();
    const { error } = await supabase
      .from("goals")
      .delete()
      .eq("id", goalId)
      .eq("user_id", userId);

    if (error) {
      return { ok: false, error: `削除に失敗しました: ${error.message}` };
    }

    revalidatePath("/goals");
    revalidatePath("/");
    return { ok: true, notice: "目標を削除しました。" };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}

/**
 * 学習ログを手動追加し、累計時間同期＋週間トロフィー判定を行う
 */
export async function addStudyLog(
  formData: FormData
): Promise<GoalActionResult> {
  try {
    const { supabase, userId } = await requireUser();

    const parsed = studyLogSchema.safeParse({
      certificationId: formData.get("certification_id"),
      studyDate: formData.get("study_date"),
      durationMinutes: formData.get("duration_minutes"),
      studyType: formData.get("study_type"),
      memo: String(formData.get("memo") ?? "") || undefined,
    });

    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "入力内容を確認してください。",
      };
    }

    const v = parsed.data;
    const { error } = await supabase.from("study_logs").insert({
      user_id: userId,
      certification_id: v.certificationId,
      study_date: v.studyDate,
      duration_minutes: v.durationMinutes,
      study_type: v.studyType,
      memo: v.memo ?? null,
    });

    if (error) {
      return { ok: false, error: `記録に失敗しました: ${error.message}` };
    }

    const syncRes = await syncCertificationProgressAndTrophy({
      supabase,
      userId,
      certificationId: v.certificationId,
      referenceDateYmd: v.studyDate,
    });

    revalidatePath("/goals");
    revalidatePath("/");
    return {
      ok: true,
      notice: syncRes.awardedWeeklyTrophy
        ? `${v.durationMinutes}分の学習を記録しました！週間目標を達成し、トロフィー「学習ペースキープ」を獲得しました！`
        : `${v.durationMinutes}分の学習を記録しました。`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}

/**
 * 学習ログを削除して累計時間を再同期する
 */
export async function deleteStudyLog(logId: string): Promise<GoalActionResult> {
  try {
    const { supabase, userId } = await requireUser();

    const { data: log } = await supabase
      .from("study_logs")
      .select("id, certification_id, study_date")
      .eq("id", logId)
      .eq("user_id", userId)
      .maybeSingle();

    if (!log) {
      return { ok: false, error: "対象の学習ログが見つかりませんでした。" };
    }

    const { error } = await supabase
      .from("study_logs")
      .delete()
      .eq("id", log.id)
      .eq("user_id", userId);

    if (error) {
      return { ok: false, error: `削除に失敗しました: ${error.message}` };
    }

    await syncCertificationProgressAndTrophy({
      supabase,
      userId,
      certificationId: log.certification_id,
      referenceDateYmd: log.study_date,
    });

    revalidatePath("/goals");
    return { ok: true, notice: "学習ログを削除しました。" };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "処理に失敗しました。",
    };
  }
}
