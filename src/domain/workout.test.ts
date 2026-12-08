import { describe, expect, it } from "vitest";
import {
  advanceStrengthSlot,
  calcDailyCommuteWalkMin,
  decideEveningWorkout,
} from "./workout";

describe("workout domain logic", () => {
  const splitNames: [string, string, string] = ["Push", "Pull", "Legs"];

  it("勉強会がある日は休養（筋トレOFF）になる", () => {
    const res = decideEveningWorkout({
      hasStudySession: true,
      consecutiveStrengthDays: 0,
      nextSlotIndex: 0,
      splitNames,
      strengthDurationMin: 15,
      coreDurationMin: 10,
    });
    expect(res).toEqual({ type: "rest", durationMin: 0 });
  });

  it("通常日は3分割の次スロットを15分で割り当てる", () => {
    const res = decideEveningWorkout({
      hasStudySession: false,
      consecutiveStrengthDays: 1,
      nextSlotIndex: 1,
      splitNames,
      strengthDurationMin: 15,
      coreDurationMin: 10,
    });
    expect(res).toEqual({
      type: "strength",
      slotIndex: 1,
      slotName: "Pull",
      durationMin: 15,
    });
  });

  it("3日連続で筋トレ済みなら4日目は体幹トレ（回復日）に切り替わる", () => {
    const res = decideEveningWorkout({
      hasStudySession: false,
      consecutiveStrengthDays: 3,
      nextSlotIndex: 2,
      splitNames,
      strengthDurationMin: 15,
      coreDurationMin: 10,
    });
    expect(res).toEqual({ type: "core", durationMin: 10 });
  });

  it("完了時のみスロットが 0→1→2→0 で循環し、スキップ時は据え置かれる", () => {
    expect(advanceStrengthSlot(0, "completed")).toBe(1);
    expect(advanceStrengthSlot(2, "completed")).toBe(0);
    expect(advanceStrengthSlot(1, "skipped")).toBe(1);
  });

  it("出社日の通勤徒歩を往復合算し、休日は0分を返す", () => {
    expect(
      calcDailyCommuteWalkMin({
        isCommuteDay: true,
        commuteWalk1Min: 10,
        commuteWalk2Min: 12,
      })
    ).toBe(44);
    expect(
      calcDailyCommuteWalkMin({
        isCommuteDay: false,
        commuteWalk1Min: 10,
        commuteWalk2Min: 12,
      })
    ).toBe(0);
  });
});
