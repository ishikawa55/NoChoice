import { addDaysYmd, resolveDayType, type DayType } from "./time";

export type GoalProgressType = "boolean" | "numeric" | "hours";
export type GoalStatus = "active" | "achieved" | "archived";
export type StudyLogType = "desk" | "commute" | "session";
export type CertificationPaceStatus =
  | "completed"
  | "ahead"
  | "on_track"
  | "behind"
  | "overdue";

/**
 * 2つの "YYYY-MM-DD" の日数差（toYmd - fromYmd）を返す（タイムゾーン非依存）
 */
export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split("-").map(Number);
  const [ty, tm, td] = toYmd.split("-").map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

export interface CalcGoalProgressInput {
  progressType: GoalProgressType;
  targetValue: number | null;
  currentValue: number;
  status: GoalStatus;
  todayYmd: string;
  deadlineDate: string;
}

export interface CalcGoalProgressResult {
  progressPct: number;
  daysLeft: number;
  isOverdue: boolean;
}

/**
 * 期限付き目標の進捗率（0〜100%）と残日数を算出する
 */
export function calcGoalProgress(
  input: CalcGoalProgressInput
): CalcGoalProgressResult {
  const daysLeft = diffDaysYmd(input.todayYmd, input.deadlineDate);
  const isOverdue = input.status === "active" && daysLeft < 0;

  if (input.status === "achieved") {
    return { progressPct: 100, daysLeft, isOverdue: false };
  }

  if (input.progressType === "boolean") {
    const progressPct = input.currentValue >= 1 ? 100 : 0;
    return { progressPct, daysLeft, isOverdue };
  }

  if (!input.targetValue || input.targetValue <= 0) {
    return { progressPct: 0, daysLeft, isOverdue };
  }

  const rawPct = Math.round((input.currentValue / input.targetValue) * 100);
  const progressPct = Math.max(0, Math.min(100, rawPct));
  return { progressPct, daysLeft, isOverdue };
}

export interface CalcCertificationPaceInput {
  todayYmd: string;
  examDate: string;
  targetTotalMinutes: number;
  completedMinutes: number;
  weekdayTargetMinutes: number;
  holidayTargetMinutes: number;
  /** 有給などカレンダー上の日種別上書きがある場合に使用 */
  dayTypeOverrides?: Record<string, DayType>;
}

export interface CalcCertificationPaceResult {
  /** 試験前日までの残り学習可能日数（試験当日は0） */
  remainingDays: number;
  remainingWeekdays: number;
  remainingHolidays: number;
  remainingMinutes: number;
  progressPct: number;
  /** 現在の平日/休日目標ペースで試験前日までに確保できる見込み分数 */
  plannedCapacityMinutes: number;
  /** 残日数が1日以上ある場合の1日あたり必要平均分数 */
  requiredDailyAvgMinutes: number;
  /** 見込み分数が残り必要分数に足りない場合の不足分数 */
  shortfallMinutes: number;
  paceStatus: CertificationPaceStatus;
}

/**
 * 資格試験日から逆算し、土日祝を考慮した学習キャパシティとペース判定を算出する
 * 対象期間: [todayYmd, examDate) （試験当日は学習日数に含めない）
 */
export function calcCertificationPace(
  input: CalcCertificationPaceInput
): CalcCertificationPaceResult {
  const safeCompleted = Math.max(0, input.completedMinutes);
  const remainingMinutes = Math.max(0, input.targetTotalMinutes - safeCompleted);
  const progressPct =
    input.targetTotalMinutes > 0
      ? Math.min(100, Math.round((safeCompleted / input.targetTotalMinutes) * 100))
      : 0;

  const rawDiff = diffDaysYmd(input.todayYmd, input.examDate);
  const remainingDays = Math.max(0, rawDiff);

  let remainingWeekdays = 0;
  let remainingHolidays = 0;

  for (let i = 0; i < remainingDays; i++) {
    const d = addDaysYmd(input.todayYmd, i);
    const dayType = input.dayTypeOverrides?.[d] ?? resolveDayType(d);
    if (dayType === "weekday") {
      remainingWeekdays += 1;
    } else {
      remainingHolidays += 1;
    }
  }

  const plannedCapacityMinutes =
    remainingWeekdays * input.weekdayTargetMinutes +
    remainingHolidays * input.holidayTargetMinutes;

  const requiredDailyAvgMinutes =
    remainingDays > 0
      ? Math.ceil(remainingMinutes / remainingDays)
      : remainingMinutes;

  const shortfallMinutes = Math.max(0, remainingMinutes - plannedCapacityMinutes);

  let paceStatus: CertificationPaceStatus;
  if (remainingMinutes === 0) {
    paceStatus = "completed";
  } else if (remainingDays === 0) {
    paceStatus = "overdue";
  } else if (plannedCapacityMinutes >= remainingMinutes * 1.15) {
    paceStatus = "ahead";
  } else if (plannedCapacityMinutes >= remainingMinutes) {
    paceStatus = "on_track";
  } else {
    paceStatus = "behind";
  }

  return {
    remainingDays,
    remainingWeekdays,
    remainingHolidays,
    remainingMinutes,
    progressPct,
    plannedCapacityMinutes,
    requiredDailyAvgMinutes,
    shortfallMinutes,
    paceStatus,
  };
}

export interface StudyLogEntry {
  studyDate: string;
  durationMinutes: number;
  studyType: StudyLogType;
}

export interface CalcWeeklyStudySummaryInput {
  weekDates: string[];
  logs: StudyLogEntry[];
  weekdayTargetMinutes: number;
  holidayTargetMinutes: number;
  dayTypeOverrides?: Record<string, DayType>;
}

export interface CalcWeeklyStudySummaryResult {
  targetMinutes: number;
  actualMinutes: number;
  byType: Record<StudyLogType, number>;
  achievementPct: number;
  isGoalMet: boolean;
}

/**
 * 1週間（weekDates）の目標学習時間と実績内訳・達成判定を算出する
 */
export function calcWeeklyStudySummary(
  input: CalcWeeklyStudySummaryInput
): CalcWeeklyStudySummaryResult {
  const weekSet = new Set(input.weekDates);

  let targetMinutes = 0;
  for (const d of input.weekDates) {
    const dayType = input.dayTypeOverrides?.[d] ?? resolveDayType(d);
    targetMinutes +=
      dayType === "weekday"
        ? input.weekdayTargetMinutes
        : input.holidayTargetMinutes;
  }

  const byType: Record<StudyLogType, number> = {
    desk: 0,
    commute: 0,
    session: 0,
  };

  let actualMinutes = 0;
  for (const log of input.logs) {
    if (!weekSet.has(log.studyDate)) continue;
    const min = Math.max(0, log.durationMinutes);
    actualMinutes += min;
    byType[log.studyType] += min;
  }

  const achievementPct =
    targetMinutes > 0 ? Math.round((actualMinutes / targetMinutes) * 100) : 0;
  const isGoalMet = targetMinutes > 0 && actualMinutes >= targetMinutes;

  return {
    targetMinutes,
    actualMinutes,
    byType,
    achievementPct,
    isGoalMet,
  };
}
