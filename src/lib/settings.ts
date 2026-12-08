import type { SleepMinutes, UserSettingsDomain } from "@/domain/schedule";
import type { StrengthSlotIndex } from "@/domain/workout";
import type { Database } from "@/lib/supabase/database.types";

export type UserSettingsRow =
  Database["public"]["Tables"]["user_settings"]["Row"];

export interface UserSettingsView extends UserSettingsDomain {
  strengthNextSlotIndex: StrengthSlotIndex;
  weekStartDay: number;
}

/**
 * PostgreSQL の time ("08:30:00") を input[type="time"] 用の "08:30" に整形する
 */
export function toHm(timeStr: string): string {
  return timeStr.slice(0, 5);
}

/**
 * jsonb の strength_split_names を安全に長さ3のタプルへ変換する
 */
export function parseSplitNames(raw: unknown): [string, string, string] {
  if (
    Array.isArray(raw) &&
    raw.length === 3 &&
    raw.every((v) => typeof v === "string" && v.trim().length > 0)
  ) {
    return [raw[0], raw[1], raw[2]];
  }
  return ["Push", "Pull", "Legs"];
}

function toSlotIndex(val: number): StrengthSlotIndex {
  if (val === 1) return 1;
  if (val === 2) return 2;
  return 0;
}

function toSleepMinutes(val: number): SleepMinutes {
  return val === 360 ? 360 : 450;
}

/**
 * DBの user_settings 行をドメインロジック・UI共通の型に変換する
 */
export function toUserSettingsView(row: UserSettingsRow): UserSettingsView {
  return {
    workStartTime: toHm(row.work_start_time),
    workEndTime: toHm(row.work_end_time),
    studySessionStartTime: toHm(row.study_session_start_time),
    studySessionEndTime: toHm(row.study_session_end_time),
    defaultSleepMinutes: toSleepMinutes(row.default_sleep_minutes),
    commuteWalk1Min: row.commute_walk_1_min,
    commuteTrainMin: row.commute_train_min,
    commuteWalk2Min: row.commute_walk_2_min,
    morningPrepMin: row.morning_prep_min,
    eveningRoutineMin: row.evening_routine_min,
    morningRunMin: row.morning_run_min,
    strengthWorkoutMin: row.strength_workout_min,
    coreWorkoutMin: row.core_workout_min,
    strengthSplitNames: parseSplitNames(row.strength_split_names),
    strengthNextSlotIndex: toSlotIndex(row.strength_next_slot_index),
    legsSlotIndex: toSlotIndex(row.legs_slot_index),
    swapRunToCoreAfterLegs: row.swap_run_to_core_after_legs,
    weekStartDay: row.week_start_day,
  };
}
