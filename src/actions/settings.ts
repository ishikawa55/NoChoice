"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type SettingsActionState = {
  error?: string;
  success?: string;
};

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const settingsSchema = z.object({
  work_start_time: z.string().regex(hhmmRegex, "開始時刻の形式が不正です"),
  work_end_time: z.string().regex(hhmmRegex, "終了時刻の形式が不正です"),
  study_session_start_time: z
    .string()
    .regex(hhmmRegex, "勉強会開始時刻の形式が不正です"),
  study_session_end_time: z
    .string()
    .regex(hhmmRegex, "勉強会終了時刻の形式が不正です"),
  default_sleep_minutes: z.coerce
    .number()
    .refine((v): v is 360 | 450 => v === 360 || v === 450, {
      message: "睡眠時間は360分(6h)または450分(7.5h)を選択してください",
    }),
  commute_walk_1_min: z.coerce.number().int().min(0).max(180),
  commute_train_min: z.coerce.number().int().min(0).max(240),
  commute_walk_2_min: z.coerce.number().int().min(0).max(180),
  morning_prep_min: z.coerce.number().int().min(0).max(180),
  evening_routine_min: z.coerce.number().int().min(0).max(240),
  morning_run_min: z.coerce.number().int().min(0).max(120),
  strength_workout_min: z.coerce.number().int().min(0).max(120),
  core_workout_min: z.coerce.number().int().min(0).max(120),
  split_name_0: z.string().trim().min(1, "分割名1を入力してください").max(30),
  split_name_1: z.string().trim().min(1, "分割名2を入力してください").max(30),
  split_name_2: z.string().trim().min(1, "分割名3を入力してください").max(30),
  strength_next_slot_index: z.coerce.number().int().min(0).max(2),
  legs_slot_index: z.coerce.number().int().min(0).max(2),
  swap_run_to_core_after_legs: z.boolean(),
  week_start_day: z.coerce.number().int().min(0).max(6),
});

export async function updateUserSettings(
  _prevState: SettingsActionState,
  formData: FormData
): Promise<SettingsActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "ログインセッションが切れました。再ログインしてください。" };
  }

  const parsed = settingsSchema.safeParse({
    work_start_time: formData.get("work_start_time"),
    work_end_time: formData.get("work_end_time"),
    study_session_start_time: formData.get("study_session_start_time"),
    study_session_end_time: formData.get("study_session_end_time"),
    default_sleep_minutes: formData.get("default_sleep_minutes"),
    commute_walk_1_min: formData.get("commute_walk_1_min"),
    commute_train_min: formData.get("commute_train_min"),
    commute_walk_2_min: formData.get("commute_walk_2_min"),
    morning_prep_min: formData.get("morning_prep_min"),
    evening_routine_min: formData.get("evening_routine_min"),
    morning_run_min: formData.get("morning_run_min"),
    strength_workout_min: formData.get("strength_workout_min"),
    core_workout_min: formData.get("core_workout_min"),
    split_name_0: formData.get("split_name_0"),
    split_name_1: formData.get("split_name_1"),
    split_name_2: formData.get("split_name_2"),
    strength_next_slot_index: formData.get("strength_next_slot_index"),
    legs_slot_index: formData.get("legs_slot_index"),
    swap_run_to_core_after_legs:
      formData.get("swap_run_to_core_after_legs") === "on",
    week_start_day: formData.get("week_start_day"),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return {
      error: firstIssue?.message ?? "入力内容を確認してください。",
    };
  }

  const v = parsed.data;

  const { error } = await supabase
    .from("user_settings")
    .update({
      work_start_time: v.work_start_time,
      work_end_time: v.work_end_time,
      study_session_start_time: v.study_session_start_time,
      study_session_end_time: v.study_session_end_time,
      default_sleep_minutes: v.default_sleep_minutes,
      commute_walk_1_min: v.commute_walk_1_min,
      commute_train_min: v.commute_train_min,
      commute_walk_2_min: v.commute_walk_2_min,
      morning_prep_min: v.morning_prep_min,
      evening_routine_min: v.evening_routine_min,
      morning_run_min: v.morning_run_min,
      strength_workout_min: v.strength_workout_min,
      core_workout_min: v.core_workout_min,
      strength_split_names: [v.split_name_0, v.split_name_1, v.split_name_2],
      strength_next_slot_index: v.strength_next_slot_index,
      legs_slot_index: v.legs_slot_index,
      swap_run_to_core_after_legs: v.swap_run_to_core_after_legs,
      week_start_day: v.week_start_day,
    })
    .eq("user_id", user.id);

  if (error) {
    return { error: `保存に失敗しました: ${error.message}` };
  }

  revalidatePath("/settings");
  revalidatePath("/");
  return { success: "基本設定を保存しました。" };
}
