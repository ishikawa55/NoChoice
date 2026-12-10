import type { SupabaseClient } from "@supabase/supabase-js";
import { calcWeeklyStudySummary, type StudyLogType } from "@/domain/goals";
import type { DayType } from "@/domain/time";
import { getWeekDates } from "@/lib/schedule";
import type { Database } from "@/lib/supabase/database.types";

type TypedSupabase = SupabaseClient<Database>;

/**
 * 資格に紐づく study_logs を合算し、goals.current_value（時間単位）を同期する。
 * さらに指定日を含む週の学習目標を100%達成していれば weekly_study_goal トロフィーを付与する。
 */
export async function syncCertificationProgressAndTrophy(params: {
  supabase: TypedSupabase;
  userId: string;
  certificationId: string;
  referenceDateYmd: string;
}): Promise<{ totalMinutes: number; awardedWeeklyTrophy: boolean }> {
  const { supabase, userId, certificationId, referenceDateYmd } = params;

  const [{ data: cert }, { data: settings }, { data: allLogs }] =
    await Promise.all([
      supabase
        .from("certifications")
        .select(
          "id, goal_id, weekday_target_minutes, holiday_target_minutes"
        )
        .eq("id", certificationId)
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("user_settings")
        .select("week_start_day")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("study_logs")
        .select("study_date, duration_minutes, study_type")
        .eq("user_id", userId)
        .eq("certification_id", certificationId),
    ]);

  const logs = allLogs ?? [];
  const totalMinutes = logs.reduce((acc, l) => acc + l.duration_minutes, 0);

  if (!cert) {
    return { totalMinutes, awardedWeeklyTrophy: false };
  }

  // goals.current_value を時間（小数第1位丸め）に同期
  const hoursRounded = Math.round((totalMinutes / 60) * 10) / 10;
  await supabase
    .from("goals")
    .update({ current_value: hoursRounded })
    .eq("id", cert.goal_id)
    .eq("user_id", userId);

  // 参照日を含む週の学習達成チェック
  const weekStartDay = settings?.week_start_day ?? 1;
  const weekDates = getWeekDates(referenceDateYmd, weekStartDay);
  const periodKey = weekDates[0];

  const { data: ptoRows } = await supabase
    .from("daily_schedules")
    .select("schedule_date, day_type")
    .eq("user_id", userId)
    .in("schedule_date", weekDates);

  const dayTypeOverrides: Record<string, DayType> = {};
  for (const r of ptoRows ?? []) {
    if (r.day_type === "pto") {
      dayTypeOverrides[r.schedule_date] = "pto";
    }
  }

  const weekly = calcWeeklyStudySummary({
    weekDates,
    weekdayTargetMinutes: cert.weekday_target_minutes,
    holidayTargetMinutes: cert.holiday_target_minutes,
    dayTypeOverrides,
    logs: logs.map((l) => ({
      studyDate: l.study_date,
      durationMinutes: l.duration_minutes,
      studyType: l.study_type as StudyLogType,
    })),
  });

  let awardedWeeklyTrophy = false;

  if (weekly.isGoalMet) {
    const { data: existing } = await supabase
      .from("user_achievements")
      .select("id")
      .eq("user_id", userId)
      .eq("achievement_code", "weekly_study_goal")
      .eq("period_key", periodKey)
      .maybeSingle();

    if (!existing) {
      const { error } = await supabase.from("user_achievements").insert({
        user_id: userId,
        achievement_code: "weekly_study_goal",
        period_key: periodKey,
        meta: {
          actual_minutes: weekly.actualMinutes,
          target_minutes: weekly.targetMinutes,
          certification_id: certificationId,
        },
      });
      if (!error) {
        awardedWeeklyTrophy = true;
      }
    }
  }

  return { totalMinutes, awardedWeeklyTrophy };
}
