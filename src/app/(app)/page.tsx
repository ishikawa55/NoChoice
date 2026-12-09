import { redirect } from "next/navigation";
import {
  DailyScheduleBoard,
  type WeekDayPill,
} from "@/components/calendar/daily-schedule-board";
import type { SleepMinutes } from "@/domain/schedule";
import { getTodayJstYmd, resolveDayType, type DayType } from "@/domain/time";
import {
  computeDayScheduleFromDb,
  formatJpDateParts,
  getWeekDates,
  isValidYmd,
  parseScheduleBlocks,
} from "@/lib/schedule";
import { toHm, toUserSettingsView } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

export default async function CalendarHomePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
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
      throw new Error("ユーザー基本設定の初期化に失敗しました。");
    }
    settingsRow = inserted;
  }

  const settings = toUserSettingsView(settingsRow);
  const todayYmd = getTodayJstYmd();
  const params = await searchParams;
  const selectedDate = isValidYmd(params.date) ? params.date : todayYmd;

  const weekDates = getWeekDates(selectedDate, settings.weekStartDay);

  const { data: weekRows } = await supabase
    .from("daily_schedules")
    .select("*")
    .eq("user_id", user.id)
    .in("schedule_date", weekDates);

  const rowMap = new Map(
    (weekRows ?? []).map((row) => [row.schedule_date, row])
  );

  const selectedRow = rowMap.get(selectedDate);
  const calendarDayType = resolveDayType(selectedDate);

  // 保存済みレコードの有無にかかわらず、警告・連動状態・運動サマリーを算出
  const computed = await computeDayScheduleFromDb({
    supabase,
    userId: user.id,
    date: selectedDate,
    settings,
    dayTypeOverride:
      (selectedRow?.day_type as DayType | undefined) ?? calendarDayType,
    hasStudySessionOverride: selectedRow?.has_study_session ?? false,
    sleepMinutesOverride:
      selectedRow?.sleep_minutes === 360
        ? 360
        : selectedRow?.sleep_minutes === 450
          ? 450
          : settings.defaultSleepMinutes,
  });

  const blocks = selectedRow
    ? parseScheduleBlocks(selectedRow.schedule_blocks)
    : computed.generated.blocks;

  const wakeUpTime = selectedRow
    ? toHm(selectedRow.wake_up_time)
    : computed.generated.wakeUpTime;
  const bedTime = selectedRow
    ? toHm(selectedRow.bed_time)
    : computed.generated.bedTime;
  const plannedDeskStudyMin =
    selectedRow?.planned_desk_study_min ??
    computed.generated.plannedDeskStudyMin;
  const plannedCommuteStudyMin =
    selectedRow?.planned_commute_study_min ??
    computed.generated.plannedCommuteStudyMin;

  // 保存済みブロックからも夜運動サマリーを読み取れるようにする
  const strengthBlock = blocks.find((b) => b.type === "strength");
  const eveningCoreBlock = blocks.find(
    (b) => b.type === "core" && b.startMin >= 18 * 60
  );
  const eveningWorkoutSummary = strengthBlock
    ? strengthBlock.label
    : eveningCoreBlock
      ? eveningCoreBlock.label
      : computed.hasStudySession
        ? "休養（勉強会）"
        : "休養";

  const weekDays: WeekDayPill[] = weekDates.map((d) => {
    const r = rowMap.get(d);
    const parts = formatJpDateParts(d);
    return {
      date: d,
      dayNum: parts.day,
      weekdayLabel: parts.weekdayLabel,
      dayType: (r?.day_type as DayType | undefined) ?? resolveDayType(d),
      hasStudySession: r?.has_study_session ?? false,
      isToday: d === todayYmd,
      isSaved: Boolean(r),
    };
  });

  const selectedParts = formatJpDateParts(selectedDate);
  const dateHeading = `${selectedParts.year}年${selectedParts.month}月${selectedParts.day}日 (${selectedParts.weekdayLabel})`;

  return (
    <DailyScheduleBoard
      selectedDate={selectedDate}
      dateHeading={dateHeading}
      todayYmd={todayYmd}
      weekDays={weekDays}
      dayType={computed.dayType}
      calendarDayType={calendarDayType}
      isSaved={Boolean(selectedRow)}
      hasStudySession={computed.hasStudySession}
      prevDayHasStudySession={computed.prevDayHasStudySession}
      prevDayWasLegsWorkout={computed.prevDayWasLegsWorkout}
      sleepMinutes={computed.sleepMinutes as SleepMinutes}
      wakeUpTime={wakeUpTime}
      bedTime={bedTime}
      plannedDeskStudyMin={plannedDeskStudyMin}
      plannedCommuteStudyMin={plannedCommuteStudyMin}
      morningWorkoutType={computed.generated.morningWorkoutType}
      eveningWorkoutSummary={eveningWorkoutSummary}
      blocks={blocks}
      warnings={computed.generated.warnings}
    />
  );
}
