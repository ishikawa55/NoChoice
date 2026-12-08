"use client";

import { useActionState, useMemo, useState } from "react";
import {
  updateUserSettings,
  type SettingsActionState,
} from "@/actions/settings";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { generateDailySchedule, type SleepMinutes } from "@/domain/schedule";
import type { StrengthSlotIndex } from "@/domain/workout";
import type { UserSettingsView } from "@/lib/settings";

const initialActionState: SettingsActionState = {};

const WEEKDAYS = [
  { value: 1, label: "月曜はじまり（推奨）" },
  { value: 0, label: "日曜はじまり" },
  { value: 6, label: "土曜はじまり" },
];

export function SettingsForm({
  initialSettings,
}: {
  initialSettings: UserSettingsView;
}) {
  const [state, formAction, isPending] = useActionState(
    updateUserSettings,
    initialActionState
  );
  const [draft, setDraft] = useState<UserSettingsView>(initialSettings);

  // フォーム編集中の設定から、通常平日の自動計算結果をリアルタイムプレビュー
  const preview = useMemo(() => {
    try {
      return generateDailySchedule({
        date: "2026-12-08",
        settings: draft,
        dayType: "weekday",
        hasStudySession: false,
        sleepMinutes: draft.defaultSleepMinutes,
        prevDayHasStudySession: false,
        prevDayWasLegsWorkout: false,
        assignedEveningWorkout: {
          type: "strength",
          slotIndex: draft.strengthNextSlotIndex,
          slotName: draft.strengthSplitNames[draft.strengthNextSlotIndex],
          durationMin: draft.strengthWorkoutMin,
        },
      });
    } catch {
      return null;
    }
  }, [draft]);

  const commuteOneWay =
    draft.commuteWalk1Min + draft.commuteTrainMin + draft.commuteWalk2Min;

  const updateNum = (
    key:
      | "commuteWalk1Min"
      | "commuteTrainMin"
      | "commuteWalk2Min"
      | "morningPrepMin"
      | "eveningRoutineMin"
      | "morningRunMin"
      | "strengthWorkoutMin"
      | "coreWorkoutMin",
    raw: string
  ) => {
    const n = Number(raw);
    setDraft((prev) => ({
      ...prev,
      [key]: Number.isNaN(n) || n < 0 ? 0 : Math.floor(n),
    }));
  };

  const updateSplitName = (index: 0 | 1 | 2, value: string) => {
    setDraft((prev) => {
      const next: [string, string, string] = [...prev.strengthSplitNames];
      next[index] = value;
      return { ...prev, strengthSplitNames: next };
    });
  };

  return (
    <div className="space-y-6">
      {/* リアルタイム計算プレビュー */}
      {preview && (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              通常平日のオートパイロット計算プレビュー
            </CardTitle>
            <CardDescription>
              以下の設定で自動生成される基準タイムライン（片道通勤 {commuteOneWay}分）
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div className="rounded-md bg-background p-3 shadow-xs">
                <div className="text-xs text-muted-foreground">基準起床</div>
                <div className="text-lg font-semibold">{preview.wakeUpTime}</div>
              </div>
              <div className="rounded-md bg-background p-3 shadow-xs">
                <div className="text-xs text-muted-foreground">基準就寝</div>
                <div className="text-lg font-semibold">{preview.bedTime}</div>
              </div>
              <div className="rounded-md bg-background p-3 shadow-xs">
                <div className="text-xs text-muted-foreground">
                  電車インプット勉強
                </div>
                <div className="text-lg font-semibold">
                  {preview.plannedCommuteStudyMin}分
                </div>
              </div>
              <div className="rounded-md bg-background p-3 shadow-xs">
                <div className="text-xs text-muted-foreground">
                  夜・机上勉強枠
                </div>
                <div className="text-lg font-semibold">
                  {preview.plannedDeskStudyMin}分
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <form action={formAction} className="space-y-6">
        {/* 1. 勤務・勉強会・睡眠 */}
        <Card>
          <CardHeader>
            <CardTitle>勤務・勉強会・睡眠</CardTitle>
            <CardDescription>
              平日の固定枠と標準睡眠時間。土日祝は勤務枠がそのまま資格勉強枠に割り当てられます。
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="work_start_time">仕事開始</Label>
              <Input
                id="work_start_time"
                name="work_start_time"
                type="time"
                required
                value={draft.workStartTime}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, workStartTime: e.target.value }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="work_end_time">仕事終了</Label>
              <Input
                id="work_end_time"
                name="work_end_time"
                type="time"
                required
                value={draft.workEndTime}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, workEndTime: e.target.value }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="study_session_start_time">勉強会開始</Label>
              <Input
                id="study_session_start_time"
                name="study_session_start_time"
                type="time"
                required
                value={draft.studySessionStartTime}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    studySessionStartTime: e.target.value,
                  }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="study_session_end_time">勉強会終了</Label>
              <Input
                id="study_session_end_time"
                name="study_session_end_time"
                type="time"
                required
                value={draft.studySessionEndTime}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    studySessionEndTime: e.target.value,
                  }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="default_sleep_minutes">標準睡眠時間</Label>
              <select
                id="default_sleep_minutes"
                name="default_sleep_minutes"
                value={draft.defaultSleepMinutes}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    defaultSleepMinutes: Number(e.target.value) as SleepMinutes,
                  }))
                }
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value={450}>7.5時間（450分・標準）</option>
                <option value={360}>6.0時間（360分・短縮モード）</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="week_start_day">週間クエストの開始曜日</Label>
              <select
                id="week_start_day"
                name="week_start_day"
                value={draft.weekStartDay}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    weekStartDay: Number(e.target.value),
                  }))
                }
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                {WEEKDAYS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        {/* 2. 通勤・朝夜ルーティン */}
        <Card>
          <CardHeader>
            <CardTitle>通勤・朝夜ルーティン（分）</CardTitle>
            <CardDescription>
              電車時間は往復ともインプット勉強枠として自動計上され、徒歩時間は運動ログに反映されます。
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="commute_walk_1_min">徒歩①（自宅→駅）</Label>
              <Input
                id="commute_walk_1_min"
                name="commute_walk_1_min"
                type="number"
                min={0}
                max={180}
                required
                value={draft.commuteWalk1Min}
                onChange={(e) => updateNum("commuteWalk1Min", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="commute_train_min">電車（片道）</Label>
              <Input
                id="commute_train_min"
                name="commute_train_min"
                type="number"
                min={0}
                max={240}
                required
                value={draft.commuteTrainMin}
                onChange={(e) => updateNum("commuteTrainMin", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="commute_walk_2_min">徒歩②（駅→会社）</Label>
              <Input
                id="commute_walk_2_min"
                name="commute_walk_2_min"
                type="number"
                min={0}
                max={180}
                required
                value={draft.commuteWalk2Min}
                onChange={(e) => updateNum("commuteWalk2Min", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="morning_prep_min">朝の身支度・朝食</Label>
              <Input
                id="morning_prep_min"
                name="morning_prep_min"
                type="number"
                min={0}
                max={180}
                required
                value={draft.morningPrepMin}
                onChange={(e) => updateNum("morningPrepMin", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="evening_routine_min">夜の夕食・入浴</Label>
              <Input
                id="evening_routine_min"
                name="evening_routine_min"
                type="number"
                min={0}
                max={240}
                required
                value={draft.eveningRoutineMin}
                onChange={(e) => updateNum("eveningRoutineMin", e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* 3. 運動・3分割筋トレルール */}
        <Card>
          <CardHeader>
            <CardTitle>運動・3分割筋トレキュー</CardTitle>
            <CardDescription>
              筋トレを完了すると自動で次スロットへ進みます。3日連続筋トレ後は自動で体幹回復日に切り替わります。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="morning_run_min">朝ランニング（分）</Label>
                <Input
                  id="morning_run_min"
                  name="morning_run_min"
                  type="number"
                  min={0}
                  max={120}
                  required
                  value={draft.morningRunMin}
                  onChange={(e) => updateNum("morningRunMin", e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="strength_workout_min">夜筋トレ（分）</Label>
                <Input
                  id="strength_workout_min"
                  name="strength_workout_min"
                  type="number"
                  min={0}
                  max={120}
                  required
                  value={draft.strengthWorkoutMin}
                  onChange={(e) =>
                    updateNum("strengthWorkoutMin", e.target.value)
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="core_workout_min">体幹回復トレ（分）</Label>
                <Input
                  id="core_workout_min"
                  name="core_workout_min"
                  type="number"
                  min={0}
                  max={120}
                  required
                  value={draft.coreWorkoutMin}
                  onChange={(e) => updateNum("coreWorkoutMin", e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {([0, 1, 2] as const).map((idx) => (
                <div key={idx} className="space-y-2">
                  <Label htmlFor={`split_name_${idx}`}>
                    3分割スロット {idx + 1}
                  </Label>
                  <Input
                    id={`split_name_${idx}`}
                    name={`split_name_${idx}`}
                    type="text"
                    required
                    maxLength={30}
                    value={draft.strengthSplitNames[idx]}
                    onChange={(e) => updateSplitName(idx, e.target.value)}
                  />
                </div>
              ))}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="strength_next_slot_index">
                  次回予定の筋トレ部位
                </Label>
                <select
                  id="strength_next_slot_index"
                  name="strength_next_slot_index"
                  value={draft.strengthNextSlotIndex}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      strengthNextSlotIndex: Number(
                        e.target.value
                      ) as StrengthSlotIndex,
                    }))
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {draft.strengthSplitNames.map((name, idx) => (
                    <option key={idx} value={idx}>
                      スロット{idx + 1}：{name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="legs_slot_index">
                  脚トレ担当スロット（翌朝リカバリー対象）
                </Label>
                <select
                  id="legs_slot_index"
                  name="legs_slot_index"
                  value={draft.legsSlotIndex}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      legsSlotIndex: Number(e.target.value) as StrengthSlotIndex,
                    }))
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {draft.strengthSplitNames.map((name, idx) => (
                    <option key={idx} value={idx}>
                      スロット{idx + 1}：{name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm">
              <input
                type="checkbox"
                name="swap_run_to_core_after_legs"
                checked={draft.swapRunToCoreAfterLegs}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    swapRunToCoreAfterLegs: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-primary"
              />
              <span>
                脚トレ実施日の翌朝は、朝ランニングを体幹トレ（脚回復）へ自動切替する
              </span>
            </label>
          </CardContent>
        </Card>

        {state.error && (
          <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {state.error}
          </p>
        )}

        {state.success && (
          <p className="rounded-md bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
            {state.success}
          </p>
        )}

        <div className="flex justify-end">
          <Button type="submit" disabled={isPending}>
            {isPending ? "保存中..." : "基本設定を保存"}
          </Button>
        </div>
      </form>
    </div>
  );
}
