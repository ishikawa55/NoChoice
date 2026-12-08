export type StrengthSlotIndex = 0 | 1 | 2;

export type EveningWorkoutSlot =
  | {
      type: "strength";
      slotIndex: StrengthSlotIndex;
      slotName: string;
      durationMin: number;
    }
  | {
      type: "core";
      durationMin: number;
    }
  | {
      type: "rest";
      durationMin: 0;
    };

export interface DecideEveningWorkoutInput {
  hasStudySession: boolean;
  consecutiveStrengthDays: number;
  nextSlotIndex: StrengthSlotIndex;
  splitNames: [string, string, string];
  strengthDurationMin: number;
  coreDurationMin: number;
  /** デフォルト3勤1休（3日連続筋トレしたら4日目は体幹で回復） */
  maxConsecutiveStrengthDays?: number;
}

/**
 * 夜の運動スロット（3分割筋トレ / 体幹回復 / 休養）を決定する
 */
export function decideEveningWorkout(
  input: DecideEveningWorkoutInput
): EveningWorkoutSlot {
  if (input.hasStudySession) {
    return { type: "rest", durationMin: 0 };
  }

  const maxConsecutive = input.maxConsecutiveStrengthDays ?? 3;
  if (input.consecutiveStrengthDays >= maxConsecutive) {
    return { type: "core", durationMin: input.coreDurationMin };
  }

  return {
    type: "strength",
    slotIndex: input.nextSlotIndex,
    slotName: input.splitNames[input.nextSlotIndex],
    durationMin: input.strengthDurationMin,
  };
}

/**
 * 筋トレを完了した時だけ次の3分割スロットへ進め、スキップ時は据え置く
 */
export function advanceStrengthSlot(
  currentIndex: StrengthSlotIndex,
  status: "completed" | "skipped"
): StrengthSlotIndex {
  if (status === "skipped") {
    return currentIndex;
  }
  return ((currentIndex + 1) % 3) as StrengthSlotIndex;
}

/**
 * 出社日の通勤徒歩時間（往復合計分）を算出する
 */
export function calcDailyCommuteWalkMin(params: {
  isCommuteDay: boolean;
  commuteWalk1Min: number;
  commuteWalk2Min: number;
}): number {
  if (!params.isCommuteDay) return 0;
  return (params.commuteWalk1Min + params.commuteWalk2Min) * 2;
}
