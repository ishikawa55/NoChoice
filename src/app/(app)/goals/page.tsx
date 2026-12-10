import { redirect } from "next/navigation";
import {
  GoalsBoard,
  type CertificationItemView,
  type EarnedTrophyView,
  type GeneralGoalItemView,
  type RecentStudyLogView,
} from "@/components/goals/goals-board";
import {
  calcCertificationPace,
  calcGoalProgress,
  calcWeeklyStudySummary,
  type GoalProgressType,
  type GoalStatus,
  type StudyLogType,
} from "@/domain/goals";
import { getTodayJstYmd, type DayType } from "@/domain/time";
import { getWeekDates } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export default async function GoalsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const todayYmd = getTodayJstYmd();

  const [
    { data: settingsRow },
    { data: goalsRows },
    { data: certRows },
    { data: studyLogRows },
    { data: ptoRows },
    { data: userAchievementsRows },
    { data: achievementsMaster },
  ] = await Promise.all([
    supabase
      .from("user_settings")
      .select("week_start_day")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("goals")
      .select("*")
      .eq("user_id", user.id)
      .order("deadline_date", { ascending: true }),
    supabase.from("certifications").select("*").eq("user_id", user.id),
    supabase
      .from("study_logs")
      .select("*")
      .eq("user_id", user.id)
      .order("study_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("daily_schedules")
      .select("schedule_date, day_type")
      .eq("user_id", user.id)
      .eq("day_type", "pto"),
    supabase
      .from("user_achievements")
      .select("*")
      .eq("user_id", user.id)
      .order("earned_at", { ascending: false })
      .limit(12),
    supabase.from("achievements").select("*"),
  ]);

  const weekStartDay = settingsRow?.week_start_day ?? 1;
  const weekDates = getWeekDates(todayYmd, weekStartDay);

  const dayTypeOverrides: Record<string, DayType> = {};
  for (const r of ptoRows ?? []) {
    dayTypeOverrides[r.schedule_date] = "pto";
  }

  const certByGoalId = new Map((certRows ?? []).map((c) => [c.goal_id, c]));
  const goalById = new Map((goalsRows ?? []).map((g) => [g.id, g]));

  // 資格ごとの学習ログ集計
  const logsByCertId = new Map<string, NonNullable<typeof studyLogRows>>();
  for (const log of studyLogRows ?? []) {
    const list = logsByCertId.get(log.certification_id) ?? [];
    list.push(log);
    logsByCertId.set(log.certification_id, list);
  }

  const certifications: CertificationItemView[] = [];
  const generalGoals: GeneralGoalItemView[] = [];

  for (const g of goalsRows ?? []) {
    const cert = certByGoalId.get(g.id);
    if (cert) {
      const certLogs = logsByCertId.get(cert.id) ?? [];
      const completedMinutes = certLogs.reduce(
        (acc, l) => acc + l.duration_minutes,
        0
      );

      const pace = calcCertificationPace({
        todayYmd,
        examDate: cert.exam_date,
        targetTotalMinutes: cert.target_total_minutes,
        completedMinutes,
        weekdayTargetMinutes: cert.weekday_target_minutes,
        holidayTargetMinutes: cert.holiday_target_minutes,
        dayTypeOverrides,
      });

      const weeklySummary = calcWeeklyStudySummary({
        weekDates,
        weekdayTargetMinutes: cert.weekday_target_minutes,
        holidayTargetMinutes: cert.holiday_target_minutes,
        dayTypeOverrides,
        logs: certLogs.map((l) => ({
          studyDate: l.study_date,
          durationMinutes: l.duration_minutes,
          studyType: l.study_type as StudyLogType,
        })),
      });

      certifications.push({
        certId: cert.id,
        goalId: g.id,
        title: g.title,
        description: g.description,
        examDate: cert.exam_date,
        targetTotalMinutes: cert.target_total_minutes,
        completedMinutes,
        weekdayTargetMinutes: cert.weekday_target_minutes,
        holidayTargetMinutes: cert.holiday_target_minutes,
        isPrimary: cert.is_primary,
        status: g.status as GoalStatus,
        achievedAt: g.achieved_at,
        reflectionNote: g.reflection_note,
        pace,
        weeklySummary,
      });
    } else {
      const progress = calcGoalProgress({
        progressType: g.progress_type as GoalProgressType,
        targetValue: g.target_value,
        currentValue: g.current_value,
        status: g.status as GoalStatus,
        todayYmd,
        deadlineDate: g.deadline_date,
      });

      generalGoals.push({
        id: g.id,
        title: g.title,
        description: g.description,
        category: (g.category === "certification"
          ? "general"
          : g.category) as GeneralGoalItemView["category"],
        progressType: g.progress_type as GoalProgressType,
        targetValue: g.target_value,
        currentValue: g.current_value,
        unit: g.unit,
        deadlineDate: g.deadline_date,
        status: g.status as GoalStatus,
        achievedAt: g.achieved_at,
        reflectionNote: g.reflection_note,
        progress,
      });
    }
  }

  // メイン資格を先頭に並べる
  certifications.sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary));

  const certTitleByCertId = new Map(
    (certRows ?? []).map((c) => [c.id, goalById.get(c.goal_id)?.title ?? "資格"])
  );

  const recentLogs: RecentStudyLogView[] = (studyLogRows ?? [])
    .slice(0, 15)
    .map((l) => ({
      id: l.id,
      certificationId: l.certification_id,
      certificationTitle: certTitleByCertId.get(l.certification_id) ?? "資格",
      studyDate: l.study_date,
      durationMinutes: l.duration_minutes,
      studyType: l.study_type as StudyLogType,
      memo: l.memo,
    }));

  const achievementMap = new Map(
    (achievementsMaster ?? []).map((a) => [a.code, a])
  );

  const earnedTrophies: EarnedTrophyView[] = (userAchievementsRows ?? []).map(
    (ua) => {
      const def = achievementMap.get(ua.achievement_code);
      return {
        id: ua.id,
        code: ua.achievement_code,
        title: def?.title ?? ua.achievement_code,
        description: def?.description ?? "",
        tier: def?.tier ?? "bronze",
        periodKey: ua.period_key,
        earnedAt: ua.earned_at,
      };
    }
  );

  return (
    <GoalsBoard
      todayYmd={todayYmd}
      certifications={certifications}
      generalGoals={generalGoals}
      recentLogs={recentLogs}
      earnedTrophies={earnedTrophies}
    />
  );
}
