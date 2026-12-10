import type { SupabaseClient } from "@supabase/supabase-js";
import {
  generateDailySchedule,
  type GenerateDayResult,
  type ScheduleBlock,
  type SleepMinutes,
} from "@/domain/schedule";
import { addDaysYmd, resolveDayType, type DayType } from "@/domain/time";
import {
  decideEveningWorkout,
  type EveningWorkoutSlot,
} from "@/domain/workout";
import type { UserSettingsView } from "@/lib/settings";
import type { Database } from "@/lib/supabase/database.types";

type TypedSupabase = SupabaseClient<Database>;

const VALID_BLOCK_TYPES = new Set([
  "run",
  "core",
  "strength",
  "prep",
  "commute_walk",
  "commute_train_study",
  "work",
  "study_session",
  "evening_routine",
  "desk_study",
  "lunch",
  "free",
]);

const JP_WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"] as const;

export function isValidYmd(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function getDayOfWeekJst(ymd: string): number {
  const jstNoon = new Date(`${ymd}T12:00:00+09:00`);
  return jstNoon.getUTCDay();
}

export function formatJpDateParts(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = getDayOfWeekJst(ymd);
  return {
    year: y,
    month: m,
    day: d,
    weekdayLabel: JP_WEEKDAYS[dow],
    dow,
  };
}

/**
 * 選択日を含む7日間（weekStartDay を週の開始曜日とする）を "YYYY-MM-DD" 配列で返す
 */
export function getWeekDates(selectedYmd: string, weekStartDay: number): string[] {
  const dow = getDayOfWeekJst(selectedYmd);
  const diffFromStart = (dow - weekStartDay + 7) % 7;
  const startYmd = addDaysYmd(selectedYmd, -diffFromStart);
  return Array.from({ length: 7 }, (_, i) => addDaysYmd(startYmd, i));
}

/**
 * DBの jsonb カラムから安全に ScheduleBlock[] を復元する
 */
export function parseScheduleBlocks(raw: unknown): ScheduleBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is ScheduleBlock => {
    if (!item || typeof item !== "object") return false;
    const b = item as Record<string, unknown>;
    return (
      typeof b.startMin === "number" &&
      typeof b.endMin === "number" &&
      typeof b.startTime === "string" &&
      typeof b.endTime === "string" &&
      typeof b.type === "string" &&
      VALID_BLOCK_TYPES.has(b.type) &&
      typeof b.label === "string" &&
      typeof b.done === "boolean"
    );
  });
}

/**
 * 再計算時に、既存の完了チェック（done）を可能な限り引き継ぐ
 */
export function mergeDoneState(
  nextBlocks: ScheduleBlock[],
  prevBlocks: ScheduleBlock[]
): ScheduleBlock[] {
  if (prevBlocks.length === 0) return nextBlocks;
  const doneSet = new Set(
    prevBlocks
      .filter((b) => b.done)
      .map((b) => `${b.type}:${b.startTime}:${b.label}`)
  );
  return nextBlocks.map((b) => ({
    ...b,
    done: doneSet.has(`${b.type}:${b.startTime}:${b.label}`),
  }));
}

export interface ComputedDayContext {
  date: string;
  dayType: DayType;
  hasStudySession: boolean;
  sleepMinutes: SleepMinutes;
  prevDayHasStudySession: boolean;
  prevDayWasLegsWorkout: boolean;
  consecutiveStrengthDays: number;
  eveningWorkout: EveningWorkoutSlot;
  generated: GenerateDayResult;
}

/**
 * 前日の勉強会・過去3日の筋トレ実績をDBから参照し、指定日のスケジュールを計算する
 */
export async function computeDayScheduleFromDb(params: {
  supabase: TypedSupabase;
  userId: string;
  date: string;
  settings: UserSettingsView;
  dayTypeOverride?: DayType;
  hasStudySessionOverride?: boolean;
  sleepMinutesOverride?: SleepMinutes;
  prevDayHasStudySessionOverride?: boolean;
}): Promise<ComputedDayContext> {
  const { supabase, userId, date, settings } = params;
  const prev1 = addDaysYmd(date, -1);
  const prev2 = addDaysYmd(date, -2);
  const prev3 = addDaysYmd(date, -3);

  const [prevScheduleRes, recentStrengthRes, primaryCertRes] =
    await Promise.all([
      params.prevDayHasStudySessionOverride === undefined
        ? supabase
            .from("daily_schedules")
            .select("has_study_session")
            .eq("user_id", userId)
            .eq("schedule_date", prev1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("workout_logs")
        .select("workout_date, strength_slot_index")
        .eq("user_id", userId)
        .eq("category", "strength")
        .eq("status", "completed")
        .in("workout_date", [prev1, prev2, prev3]),
      supabase
        .from("certifications")
        .select("holiday_target_minutes")
        .eq("user_id", userId)
        .eq("is_primary", true)
        .maybeSingle(),
    ]);

  const prevDayHasStudySession =
    params.prevDayHasStudySessionOverride ??
    prevScheduleRes.data?.has_study_session ??
    false;

  const strengthLogs = recentStrengthRes.data ?? [];
  const completedDateSet = new Set(strengthLogs.map((l) => l.workout_date));

  let consecutiveStrengthDays = 0;
  for (const d of [prev1, prev2, prev3]) {
    if (completedDateSet.has(d)) {
      consecutiveStrengthDays += 1;
    } else {
      break;
    }
  }

  const prevDayWasLegsWorkout = strengthLogs.some(
    (l) =>
      l.workout_date === prev1 &&
      l.strength_slot_index === settings.legsSlotIndex
  );

  const dayType: DayType = params.dayTypeOverride ?? resolveDayType(date);
  const hasStudySession = params.hasStudySessionOverride ?? false;
  const sleepMinutes: SleepMinutes =
    params.sleepMinutesOverride ?? settings.defaultSleepMinutes;

  const eveningWorkout = decideEveningWorkout({
    hasStudySession,
    consecutiveStrengthDays,
    nextSlotIndex: settings.strengthNextSlotIndex,
    splitNames: settings.strengthSplitNames,
    strengthDurationMin: settings.strengthWorkoutMin,
    coreDurationMin: settings.coreWorkoutMin,
  });

  const holidayStudyTargetMin =
    primaryCertRes.data && primaryCertRes.data.holiday_target_minutes > 0
      ? primaryCertRes.data.holiday_target_minutes
      : undefined;

  const generated = generateDailySchedule({
    date,
    settings,
    dayType,
    hasStudySession,
    sleepMinutes,
    prevDayHasStudySession,
    prevDayWasLegsWorkout,
    assignedEveningWorkout: eveningWorkout,
    holidayStudyTargetMin,
  });

  return {
    date,
    dayType,
    hasStudySession,
    sleepMinutes,
    prevDayHasStudySession,
    prevDayWasLegsWorkout,
    consecutiveStrengthDays,
    eveningWorkout,
    generated,
  };
}
