import { DayType, formatMinToTime, parseTimeToMin } from "./time";
import { EveningWorkoutSlot } from "./workout";

export type SleepMinutes = 360 | 450;

export type ScheduleBlockType =
  | "run"
  | "core"
  | "strength"
  | "prep"
  | "commute_walk"
  | "commute_train_study"
  | "work"
  | "study_session"
  | "evening_routine"
  | "desk_study"
  | "lunch"
  | "free";

export interface ScheduleBlock {
  startMin: number;
  endMin: number;
  startTime: string;
  endTime: string;
  type: ScheduleBlockType;
  label: string;
  done: boolean;
}

export type ScheduleWarning =
  | "commute_overlaps_study_session"
  | "suggest_short_sleep";

export interface UserSettingsDomain {
  workStartTime: string; // "08:30"
  workEndTime: string; // "19:00"
  studySessionStartTime: string; // "20:00"
  studySessionEndTime: string; // "22:00"
  defaultSleepMinutes: SleepMinutes;
  commuteWalk1Min: number;
  commuteTrainMin: number;
  commuteWalk2Min: number;
  morningPrepMin: number;
  eveningRoutineMin: number;
  morningRunMin: number;
  strengthWorkoutMin: number;
  coreWorkoutMin: number;
  strengthSplitNames: [string, string, string];
  legsSlotIndex: 0 | 1 | 2;
  swapRunToCoreAfterLegs: boolean;
}

export interface GenerateDayInput {
  date: string; // "YYYY-MM-DD"
  settings: UserSettingsDomain;
  dayType: DayType;
  hasStudySession: boolean; // 当日Dの勉強会フラグ
  sleepMinutes: SleepMinutes; // 当日Dの夜の睡眠
  prevDayHasStudySession: boolean; // 前日D-1の勉強会フラグ（当日朝ランOFF判定）
  prevDayWasLegsWorkout: boolean; // 前日D-1の脚トレ実施フラグ（体幹切替判定）
  assignedEveningWorkout: EveningWorkoutSlot;
  /** 土日祝の日中資格勉強目標（未指定時は仕事枠08:30-19:00の昼休憩以外すべてを充当） */
  holidayStudyTargetMin?: number;
}

export interface GenerateDayResult {
  wakeUpMin: number;
  wakeUpTime: string;
  bedTimeMin: number;
  bedTime: string;
  isCommuteDay: boolean;
  morningWorkoutType: "run" | "core" | "rest";
  plannedDeskStudyMin: number;
  plannedCommuteStudyMin: number;
  blocks: ScheduleBlock[];
  warnings: ScheduleWarning[];
}

const MIN_DESK_STUDY_BLOCK = 15;

function createBlock(
  startMin: number,
  endMin: number,
  type: ScheduleBlockType,
  label: string
): ScheduleBlock {
  return {
    startMin,
    endMin,
    startTime: formatMinToTime(startMin),
    endTime: formatMinToTime(endMin),
    type,
    label,
    done: false,
  };
}

/**
 * 平日出社から逆算した基準起床時刻（朝ランあり前提）
 */
export function calcBaseWakeUpMin(settings: UserSettingsDomain): number {
  const workStart = parseTimeToMin(settings.workStartTime);
  const commuteOneWay =
    settings.commuteWalk1Min +
    settings.commuteTrainMin +
    settings.commuteWalk2Min;
  const departTime = workStart - commuteOneWay;
  return departTime - settings.morningPrepMin - settings.morningRunMin;
}

/**
 * 1日分の生活タイムラインを自動生成する純粋関数
 */
export function generateDailySchedule(
  input: GenerateDayInput
): GenerateDayResult {
  const { settings } = input;
  const warnings: ScheduleWarning[] = [];
  const blocks: ScheduleBlock[] = [];

  const isCommuteDay = input.dayType === "weekday";
  const workStart = parseTimeToMin(settings.workStartTime);
  const workEnd = parseTimeToMin(settings.workEndTime);
  const sessionStart = parseTimeToMin(settings.studySessionStartTime);
  const sessionEnd = parseTimeToMin(settings.studySessionEndTime);
  const commuteOneWay =
    settings.commuteWalk1Min +
    settings.commuteTrainMin +
    settings.commuteWalk2Min;
  const departTime = workStart - commuteOneWay;
  const baseWakeUp = calcBaseWakeUpMin(settings);

  // ---------------------------------------------------------------------------
  // 1. 朝スロット（前日勉強会が最優先で休養 → 次に脚トレ翌朝の体幹切替 → 通常朝ラン）
  // ---------------------------------------------------------------------------
  let morningWorkoutType: "run" | "core" | "rest" = "run";
  let wakeUpMin = baseWakeUp;

  if (input.prevDayHasStudySession) {
    morningWorkoutType = "rest";
    wakeUpMin = baseWakeUp + settings.morningRunMin;
  } else if (input.prevDayWasLegsWorkout && settings.swapRunToCoreAfterLegs) {
    morningWorkoutType = "core";
    wakeUpMin = baseWakeUp;
  }

  let cursor = wakeUpMin;

  if (morningWorkoutType === "run" && settings.morningRunMin > 0) {
    blocks.push(
      createBlock(
        cursor,
        cursor + settings.morningRunMin,
        "run",
        `朝ランニング (${settings.morningRunMin}分)`
      )
    );
    cursor += settings.morningRunMin;
  } else if (morningWorkoutType === "core" && settings.coreWorkoutMin > 0) {
    blocks.push(
      createBlock(
        cursor,
        cursor + settings.coreWorkoutMin,
        "core",
        `朝体幹トレ・脚回復 (${settings.coreWorkoutMin}分)`
      )
    );
    cursor += settings.coreWorkoutMin;
  }

  // 朝の支度・朝食（脚トレ体幹切替で浮いた分も支度枠に含めて細切れを防ぐ）
  if (departTime > cursor) {
    blocks.push(createBlock(cursor, departTime, "prep", "身支度・朝食"));
    cursor = departTime;
  }

  // ---------------------------------------------------------------------------
  // 2. 翌日D+1の起床時刻から当日Dの就寝時刻を逆算
  //    当日Dに勉強会がある → 翌日D+1の朝ランOFF → 翌朝は morningRunMin 分遅く起きる
  // ---------------------------------------------------------------------------
  const nextDayWakeUpMin = input.hasStudySession
    ? baseWakeUp + settings.morningRunMin
    : baseWakeUp;
  const bedTimeMin = nextDayWakeUpMin + 1440 - input.sleepMinutes;

  let plannedDeskStudyMin = 0;
  let plannedCommuteStudyMin = 0;

  // ---------------------------------------------------------------------------
  // 3. 日中スロット（平日：通勤＋仕事 / 土日祝・有給：仕事枠を資格勉強に充当）
  // ---------------------------------------------------------------------------
  if (isCommuteDay) {
    // 往路通勤
    if (settings.commuteWalk1Min > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + settings.commuteWalk1Min,
          "commute_walk",
          "通勤徒歩（自宅→駅）"
        )
      );
      cursor += settings.commuteWalk1Min;
    }
    if (settings.commuteTrainMin > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + settings.commuteTrainMin,
          "commute_train_study",
          "電車インプット勉強（往路）"
        )
      );
      plannedCommuteStudyMin += settings.commuteTrainMin;
      cursor += settings.commuteTrainMin;
    }
    if (settings.commuteWalk2Min > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + settings.commuteWalk2Min,
          "commute_walk",
          "通勤徒歩（駅→会社）"
        )
      );
      cursor += settings.commuteWalk2Min;
    }

    // 仕事
    blocks.push(createBlock(workStart, workEnd, "work", "仕事"));
    cursor = workEnd;

    // 復路通勤
    if (settings.commuteWalk2Min > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + settings.commuteWalk2Min,
          "commute_walk",
          "通勤徒歩（会社→駅）"
        )
      );
      cursor += settings.commuteWalk2Min;
    }
    if (settings.commuteTrainMin > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + settings.commuteTrainMin,
          "commute_train_study",
          "電車インプット勉強（復路）"
        )
      );
      plannedCommuteStudyMin += settings.commuteTrainMin;
      cursor += settings.commuteTrainMin;
    }
    if (settings.commuteWalk1Min > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + settings.commuteWalk1Min,
          "commute_walk",
          "通勤徒歩（駅→自宅）"
        )
      );
      cursor += settings.commuteWalk1Min;
    }
  } else {
    // 土日祝・有給：起床〜workStart の余白は朝バッファ
    if (workStart > cursor) {
      blocks.push(createBlock(cursor, workStart, "free", "朝バッファ"));
      cursor = workStart;
    }

    // 日中（workStart〜workEnd）を資格勉強枠に充当（12:00-13:00は昼休憩）
    const lunchStart = 12 * 60;
    const lunchEnd = 13 * 60;
    const segments: Array<{ start: number; end: number; label: string }> =
      workStart < lunchStart && workEnd > lunchEnd
        ? [
            { start: workStart, end: lunchStart, label: "資格勉強（午前）" },
            { start: lunchEnd, end: workEnd, label: "資格勉強（午後）" },
          ]
        : [{ start: workStart, end: workEnd, label: "資格勉強（日中）" }];

    let remainingHolidayGoal =
      input.holidayStudyTargetMin ?? Number.POSITIVE_INFINITY;

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (i === 1 && workStart < lunchStart && workEnd > lunchEnd) {
        blocks.push(createBlock(lunchStart, lunchEnd, "lunch", "昼食・休憩"));
      }

      const segLen = seg.end - seg.start;
      const studyLen = Math.min(segLen, Math.max(0, remainingHolidayGoal));

      if (studyLen >= MIN_DESK_STUDY_BLOCK) {
        blocks.push(
          createBlock(seg.start, seg.start + studyLen, "desk_study", seg.label)
        );
        plannedDeskStudyMin += studyLen;
        remainingHolidayGoal -= studyLen;
      }

      const leftoverStart =
        studyLen >= MIN_DESK_STUDY_BLOCK ? seg.start + studyLen : seg.start;
      if (seg.end > leftoverStart) {
        blocks.push(
          createBlock(leftoverStart, seg.end, "free", "自由・作り置き枠")
        );
      }
    }
    cursor = workEnd;
  }

  // ---------------------------------------------------------------------------
  // 4. 夜スロット（勉強会あり vs 通常夜）
  // ---------------------------------------------------------------------------
  if (input.hasStudySession) {
    if (cursor > sessionStart) {
      warnings.push("commute_overlaps_study_session");
    } else if (cursor < sessionStart) {
      blocks.push(
        createBlock(cursor, sessionStart, "free", "勉強会準備バッファ")
      );
      cursor = sessionStart;
    }

    const actualSessionEnd = Math.max(cursor, sessionEnd);
    blocks.push(
      createBlock(cursor, actualSessionEnd, "study_session", "勉強会")
    );
    cursor = actualSessionEnd;

    // 勉強会後の夕食・入浴
    if (settings.eveningRoutineMin > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + settings.eveningRoutineMin,
          "evening_routine",
          "夕食・入浴（時短推奨）"
        )
      );
      cursor += settings.eveningRoutineMin;
    }
  } else {
    // 筋トレ（3分割15分）または体幹（回復日10分）
    const ew = input.assignedEveningWorkout;
    if (ew.type === "strength" && ew.durationMin > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + ew.durationMin,
          "strength",
          `筋トレ：${ew.slotName} (${ew.durationMin}分)`
        )
      );
      cursor += ew.durationMin;
    } else if (ew.type === "core" && ew.durationMin > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + ew.durationMin,
          "core",
          `体幹トレ・回復日 (${ew.durationMin}分)`
        )
      );
      cursor += ew.durationMin;
    }

    // 夕食・入浴
    if (settings.eveningRoutineMin > 0) {
      blocks.push(
        createBlock(
          cursor,
          cursor + settings.eveningRoutineMin,
          "evening_routine",
          "夕食・入浴"
        )
      );
      cursor += settings.eveningRoutineMin;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. 就寝までの残り時間（空き時間の自動充填 ＋ オーバー時の睡眠短縮提案）
  // ---------------------------------------------------------------------------
  const remainingBeforeBed = bedTimeMin - cursor;

  if (remainingBeforeBed < 0) {
    if (input.sleepMinutes === 450) {
      warnings.push("suggest_short_sleep");
    }
  } else if (remainingBeforeBed >= MIN_DESK_STUDY_BLOCK) {
    if (isCommuteDay) {
      blocks.push(
        createBlock(cursor, bedTimeMin, "desk_study", "資格勉強（空き時間）")
      );
      plannedDeskStudyMin += remainingBeforeBed;
    } else {
      blocks.push(
        createBlock(cursor, bedTimeMin, "free", "自由・資格リカバリー枠")
      );
    }
  } else if (remainingBeforeBed > 0) {
    blocks.push(createBlock(cursor, bedTimeMin, "free", "就寝前バッファ"));
  }

  return {
    wakeUpMin,
    wakeUpTime: formatMinToTime(wakeUpMin),
    bedTimeMin,
    bedTime: formatMinToTime(bedTimeMin),
    isCommuteDay,
    morningWorkoutType,
    plannedDeskStudyMin,
    plannedCommuteStudyMin,
    blocks,
    warnings,
  };
}
