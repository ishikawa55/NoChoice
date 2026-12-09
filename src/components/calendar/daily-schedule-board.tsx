"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Dumbbell,
  Moon,
  RefreshCw,
  Sun,
} from "lucide-react";
import {
  toggleScheduleBlockDone,
  updateDayScheduleOptions,
} from "@/actions/schedule";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  ScheduleBlock,
  ScheduleBlockType,
  ScheduleWarning,
  SleepMinutes,
} from "@/domain/schedule";
import { addDaysYmd, type DayType } from "@/domain/time";

export interface WeekDayPill {
  date: string;
  dayNum: number;
  weekdayLabel: string;
  dayType: DayType;
  hasStudySession: boolean;
  isToday: boolean;
  isSaved: boolean;
}

export interface DailyScheduleBoardProps {
  selectedDate: string;
  dateHeading: string;
  todayYmd: string;
  weekDays: WeekDayPill[];
  dayType: DayType;
  calendarDayType: Exclude<DayType, "pto">;
  isSaved: boolean;
  hasStudySession: boolean;
  prevDayHasStudySession: boolean;
  prevDayWasLegsWorkout: boolean;
  sleepMinutes: SleepMinutes;
  wakeUpTime: string;
  bedTime: string;
  plannedDeskStudyMin: number;
  plannedCommuteStudyMin: number;
  morningWorkoutType: "run" | "core" | "rest";
  eveningWorkoutSummary: string;
  blocks: ScheduleBlock[];
  warnings: ScheduleWarning[];
}

const DAY_TYPE_LABEL: Record<DayType, { text: string; className: string }> = {
  weekday: {
    text: "平日・出社",
    className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  },
  weekend: {
    text: "土日",
    className: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200",
  },
  holiday: {
    text: "祝日",
    className: "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-200",
  },
  pto: {
    text: "有給休暇",
    className:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  },
};

const BLOCK_STYLE: Record<
  ScheduleBlockType,
  { accent: string; tag: string; tagBg: string }
> = {
  run: {
    accent: "border-l-emerald-500",
    tag: "運動",
    tagBg: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  core: {
    accent: "border-l-teal-500",
    tag: "回復トレ",
    tagBg: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  },
  strength: {
    accent: "border-l-orange-500",
    tag: "筋トレ",
    tagBg: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  },
  prep: {
    accent: "border-l-slate-300",
    tag: "支度",
    tagBg: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  },
  commute_walk: {
    accent: "border-l-lime-500",
    tag: "徒歩",
    tagBg: "bg-lime-500/15 text-lime-700 dark:text-lime-300",
  },
  commute_train_study: {
    accent: "border-l-indigo-500",
    tag: "電車勉強",
    tagBg: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  },
  work: {
    accent: "border-l-slate-600",
    tag: "仕事",
    tagBg: "bg-slate-600/15 text-slate-700 dark:text-slate-200",
  },
  study_session: {
    accent: "border-l-purple-500",
    tag: "勉強会",
    tagBg: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
  },
  evening_routine: {
    accent: "border-l-amber-400",
    tag: "夕食・入浴",
    tagBg: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  desk_study: {
    accent: "border-l-blue-600",
    tag: "資格勉強",
    tagBg: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  },
  lunch: {
    accent: "border-l-amber-400",
    tag: "昼休憩",
    tagBg: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  free: {
    accent: "border-l-zinc-300",
    tag: "余白",
    tagBg: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300",
  },
};

function formatMinJa(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}分`;
  if (m === 0) return `${h}時間`;
  return `${h}時間${m}分`;
}

export function DailyScheduleBoard(props: DailyScheduleBoardProps) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "notice" | "error";
    text: string;
  } | null>(null);

  const prevDate = addDaysYmd(props.selectedDate, -1);
  const nextDate = addDaysYmd(props.selectedDate, 1);
  const prevWeekDate = addDaysYmd(props.selectedDate, -7);
  const nextWeekDate = addDaysYmd(props.selectedDate, 7);

  const doneCount = props.blocks.filter((b) => b.done).length;
  const totalCount = props.blocks.length;
  const progressPct =
    totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const totalStudyMin =
    props.plannedDeskStudyMin + props.plannedCommuteStudyMin;

  const runAction = (
    fn: () => Promise<{ ok: boolean; error?: string; notice?: string }>
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok && res.error) {
        setFeedback({ type: "error", text: res.error });
      } else if (res.notice) {
        setFeedback({ type: "notice", text: res.notice });
      }
    });
  };

  const dayTypeBadge = DAY_TYPE_LABEL[props.dayType];

  const morningLabel =
    props.morningWorkoutType === "run"
      ? "朝ラン"
      : props.morningWorkoutType === "core"
        ? "朝体幹（脚回復）"
        : "朝ランOFF（休養）";

  return (
    <div className="space-y-6">
      {/* 1. 週間カレンダーストリップ */}
      <Card>
        <CardContent className="pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-muted-foreground" />
              <h1 className="text-lg font-bold tracking-tight sm:text-xl">
                {props.dateHeading}
              </h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${dayTypeBadge.className}`}
              >
                {dayTypeBadge.text}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Link
                href={`/?date=${prevWeekDate}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border text-muted-foreground hover:bg-accent hover:text-foreground"
                title="前の週"
              >
                <ChevronLeft className="h-4 w-4" />
              </Link>
              <Link
                href={`/?date=${props.todayYmd}`}
                className="inline-flex h-8 items-center rounded-md border px-2.5 text-xs font-medium hover:bg-accent"
              >
                今日
              </Link>
              <Link
                href={`/?date=${nextWeekDate}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border text-muted-foreground hover:bg-accent hover:text-foreground"
                title="次の週"
              >
                <ChevronRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {props.weekDays.map((d) => {
              const isSelected = d.date === props.selectedDate;
              const isHolidayOrSun =
                d.dayType === "holiday" || d.weekdayLabel === "日";
              const isSat = d.weekdayLabel === "土";

              return (
                <Link
                  key={d.date}
                  href={`/?date=${d.date}`}
                  className={`flex flex-col items-center rounded-lg border px-1 py-2 text-center transition-colors ${
                    isSelected
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : d.isToday
                        ? "border-primary/50 bg-primary/5 hover:bg-primary/10"
                        : "border-transparent bg-muted/40 hover:bg-muted"
                  }`}
                >
                  <span
                    className={`text-[11px] ${
                      isSelected
                        ? "text-primary-foreground/80"
                        : isHolidayOrSun
                          ? "text-rose-600 dark:text-rose-400"
                          : isSat
                            ? "text-sky-600 dark:text-sky-400"
                            : "text-muted-foreground"
                    }`}
                  >
                    {d.weekdayLabel}
                  </span>
                  <span className="mt-0.5 text-sm font-semibold sm:text-base">
                    {d.dayNum}
                  </span>
                  <div className="mt-1 flex h-2 items-center gap-1">
                    {d.hasStudySession && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSelected ? "bg-purple-200" : "bg-purple-500"
                        }`}
                        title="勉強会あり"
                      />
                    )}
                    {d.dayType === "pto" && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isSelected ? "bg-emerald-200" : "bg-emerald-500"
                        }`}
                        title="有給"
                      />
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* 2. 当日サマリー4指標 */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Sun className="h-3.5 w-3.5" />
              起床 / 就寝
            </div>
            <div className="mt-1 text-lg font-bold">
              {props.wakeUpTime} → {props.bedTime}
            </div>
            <div className="text-xs text-muted-foreground">
              睡眠 {props.sleepMinutes === 450 ? "7.5h" : "6.0h"}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <BookOpen className="h-3.5 w-3.5" />
              資格勉強（予定）
            </div>
            <div className="mt-1 text-lg font-bold">
              {formatMinJa(totalStudyMin)}
            </div>
            <div className="text-xs text-muted-foreground">
              机上 {props.plannedDeskStudyMin}m / 電車{" "}
              {props.plannedCommuteStudyMin}m
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Dumbbell className="h-3.5 w-3.5" />
              今日の運動
            </div>
            <div className="mt-1 text-sm font-bold leading-snug">
              {morningLabel}
            </div>
            <div className="text-xs text-muted-foreground">
              夜：{props.eveningWorkoutSummary}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CheckCircle2 className="h-3.5 w-3.5" />
              実行進捗
            </div>
            <div className="mt-1 text-lg font-bold">
              {doneCount} / {totalCount}
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                ({progressPct}%)
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3. クイック操作バー */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {/* 勉強会トグル */}
            <Button
              type="button"
              size="sm"
              variant={props.hasStudySession ? "default" : "outline"}
              disabled={isPending}
              onClick={() =>
                runAction(() =>
                  updateDayScheduleOptions({
                    date: props.selectedDate,
                    hasStudySession: !props.hasStudySession,
                  })
                )
              }
            >
              <BookOpen className="mr-1.5 h-4 w-4" />
              勉強会：{props.hasStudySession ? "ON" : "OFF"}
            </Button>

            {/* 睡眠時間トグル */}
            <Button
              type="button"
              size="sm"
              variant={props.sleepMinutes === 360 ? "default" : "outline"}
              disabled={isPending}
              onClick={() =>
                runAction(() =>
                  updateDayScheduleOptions({
                    date: props.selectedDate,
                    sleepMinutes: props.sleepMinutes === 450 ? 360 : 450,
                  })
                )
              }
            >
              <Moon className="mr-1.5 h-4 w-4" />
              睡眠：{props.sleepMinutes === 450 ? "7.5h (標準)" : "6.0h (短縮)"}
            </Button>

            {/* 平日のみ有給トグルを表示 */}
            {props.calendarDayType === "weekday" && (
              <Button
                type="button"
                size="sm"
                variant={props.dayType === "pto" ? "default" : "outline"}
                disabled={isPending}
                onClick={() =>
                  runAction(() =>
                    updateDayScheduleOptions({
                      date: props.selectedDate,
                      togglePto: true,
                    })
                  )
                }
              >
                有給：{props.dayType === "pto" ? "ON" : "OFF"}
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isPending}
              onClick={() =>
                runAction(() =>
                  updateDayScheduleOptions({
                    date: props.selectedDate,
                    regenerate: true,
                  })
                )
              }
              title="基本設定の変更を反映して再計算"
            >
              <RefreshCw
                className={`mr-1.5 h-3.5 w-3.5 ${isPending ? "animate-spin" : ""}`}
              />
              設定を反映して再計算
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 連動ルール通知・警告 */}
      {(props.prevDayHasStudySession || props.prevDayWasLegsWorkout) && (
        <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-sm text-sky-900 dark:text-sky-200">
          {props.prevDayHasStudySession
            ? "前日に勉強会があったため、今朝のランニングを自動でOFFにし起床を後ろ倒ししています。"
            : "前日に脚トレを完了したため、今朝のランニングを体幹トレ（脚回復）へ自動切替しています。"}
        </div>
      )}

      {props.warnings.length > 0 && (
        <div className="space-y-2">
          {props.warnings.includes("commute_overlaps_study_session") && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                帰宅予定時刻が勉強会の開始時刻と重なっています。設定画面で勤務終了・通勤時間または勉強会時刻を調整してください。
              </span>
            </div>
          )}
          {props.warnings.includes("suggest_short_sleep") && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                夜のルーティンが7.5時間睡眠の就寝時刻をオーバーしています。上のボタンから「睡眠：6.0h (短縮)」への切替をおすすめします。
              </span>
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-lg px-4 py-2.5 text-sm ${
            feedback.type === "error"
              ? "bg-destructive/10 text-destructive"
              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 4. タイムライン */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle className="text-base">本日のオートパイロット</CardTitle>
            <CardDescription>
              各ブロックをクリックして完了チェック（筋トレ完了で3分割キューが自動で次へ進みます）
            </CardDescription>
          </div>
          <div className="flex items-center gap-1">
            <Link
              href={`/?date=${prevDate}`}
              className="inline-flex h-8 items-center rounded-md border px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              ← 前日
            </Link>
            <Link
              href={`/?date=${nextDate}`}
              className="inline-flex h-8 items-center rounded-md border px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              翌日 →
            </Link>
          </div>
        </CardHeader>

        <CardContent className="space-y-2">
          {props.blocks.map((block, index) => {
            const style = BLOCK_STYLE[block.type];
            const duration = block.endMin - block.startMin;

            return (
              <button
                key={`${block.startMin}-${block.type}-${index}`}
                type="button"
                disabled={isPending}
                onClick={() =>
                  runAction(() =>
                    toggleScheduleBlockDone({
                      date: props.selectedDate,
                      blockIndex: index,
                    })
                  )
                }
                className={`flex w-full items-center gap-3 rounded-lg border border-l-4 px-3.5 py-3 text-left transition-colors ${style.accent} ${
                  block.done
                    ? "bg-muted/40 opacity-65 hover:opacity-85"
                    : "bg-card hover:bg-accent/40"
                }`}
              >
                <span className="shrink-0 text-muted-foreground">
                  {block.done ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </span>

                <div className="w-28 shrink-0 font-mono text-xs text-muted-foreground sm:w-32 sm:text-sm">
                  {block.startTime} - {block.endTime}
                </div>

                <div className="min-w-0 flex-1">
                  <div
                    className={`truncate text-sm font-medium ${
                      block.done ? "line-through" : ""
                    }`}
                  >
                    {block.label}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`hidden rounded-full px-2 py-0.5 text-[11px] font-medium sm:inline-block ${style.tagBg}`}
                  >
                    {style.tag}
                  </span>
                  <span className="w-12 text-right text-xs text-muted-foreground">
                    {duration}分
                  </span>
                </div>
              </button>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
