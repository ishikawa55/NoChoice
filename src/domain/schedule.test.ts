import { describe, expect, it } from "vitest";
import { generateDailySchedule, UserSettingsDomain } from "./schedule";
import { addDaysYmd, formatMinToTime, resolveDayType } from "./time";

const defaultSettings: UserSettingsDomain = {
  workStartTime: "08:30",
  workEndTime: "19:00",
  studySessionStartTime: "20:00",
  studySessionEndTime: "22:00",
  defaultSleepMinutes: 450,
  commuteWalk1Min: 10,
  commuteTrainMin: 30,
  commuteWalk2Min: 10,
  morningPrepMin: 45,
  eveningRoutineMin: 60,
  morningRunMin: 15,
  strengthWorkoutMin: 15,
  coreWorkoutMin: 10,
  strengthSplitNames: ["Push", "Pull", "Legs"],
  legsSlotIndex: 2,
  swapRunToCoreAfterLegs: true,
};

describe("time & holiday helpers", () => {
  it("2026年の日本の祝日・土日・平日を正しく判定する", () => {
    expect(resolveDayType("2026-01-01")).toBe("holiday"); // 元日
    expect(resolveDayType("2026-12-08")).toBe("weekday"); // 火曜
    expect(resolveDayType("2026-12-12")).toBe("weekend"); // 土曜
  });

  it("日付加算と日またぎ時刻フォーマットが正しい", () => {
    expect(addDaysYmd("2026-12-31", 1)).toBe("2027-01-01");
    expect(formatMinToTime(1480)).toBe("00:40");
  });
});

describe("generateDailySchedule", () => {
  it("通常平日（睡眠7.5h）で起床06:40・就寝23:10・電車60m・机上125mを生成する", () => {
    const res = generateDailySchedule({
      date: "2026-12-08",
      settings: defaultSettings,
      dayType: "weekday",
      hasStudySession: false,
      sleepMinutes: 450,
      prevDayHasStudySession: false,
      prevDayWasLegsWorkout: false,
      assignedEveningWorkout: {
        type: "strength",
        slotIndex: 0,
        slotName: "Push",
        durationMin: 15,
      },
    });

    expect(res.wakeUpTime).toBe("06:40");
    expect(res.bedTime).toBe("23:10");
    expect(res.morningWorkoutType).toBe("run");
    expect(res.plannedCommuteStudyMin).toBe(60);
    expect(res.plannedDeskStudyMin).toBe(125);
    expect(res.warnings).toEqual([]);
  });

  it("勉強会あり平日は翌朝ランOFF連動で就寝23:25になり、勉強会ブロックが入る", () => {
    const res = generateDailySchedule({
      date: "2026-12-08",
      settings: defaultSettings,
      dayType: "weekday",
      hasStudySession: true,
      sleepMinutes: 450,
      prevDayHasStudySession: false,
      prevDayWasLegsWorkout: false,
      assignedEveningWorkout: { type: "rest", durationMin: 0 },
    });

    expect(res.wakeUpTime).toBe("06:40");
    expect(res.bedTime).toBe("23:25");
    expect(res.plannedDeskStudyMin).toBe(25);
    expect(res.blocks.some((b) => b.type === "study_session")).toBe(true);
    expect(res.blocks.some((b) => b.type === "strength")).toBe(false);
  });

  it("前日に勉強会があった翌朝は06:55起床・朝ランOFFになる（脚トレより優先）", () => {
    const res = generateDailySchedule({
      date: "2026-12-09",
      settings: defaultSettings,
      dayType: "weekday",
      hasStudySession: false,
      sleepMinutes: 450,
      prevDayHasStudySession: true,
      prevDayWasLegsWorkout: true,
      assignedEveningWorkout: {
        type: "strength",
        slotIndex: 1,
        slotName: "Pull",
        durationMin: 15,
      },
    });

    expect(res.wakeUpTime).toBe("06:55");
    expect(res.morningWorkoutType).toBe("rest");
    expect(res.blocks.some((b) => b.type === "run")).toBe(false);
  });

  it("前日が脚トレで勉強会なしの場合、翌朝ランが体幹10分に自動切替される", () => {
    const res = generateDailySchedule({
      date: "2026-12-10",
      settings: defaultSettings,
      dayType: "weekday",
      hasStudySession: false,
      sleepMinutes: 450,
      prevDayHasStudySession: false,
      prevDayWasLegsWorkout: true,
      assignedEveningWorkout: {
        type: "strength",
        slotIndex: 0,
        slotName: "Push",
        durationMin: 15,
      },
    });

    expect(res.wakeUpTime).toBe("06:40");
    expect(res.morningWorkoutType).toBe("core");
    expect(res.blocks[0].type).toBe("core");
    expect(res.blocks[0].endMin - res.blocks[0].startMin).toBe(10);
  });

  it("土日祝は平日と同起床・朝ランありで、日中の仕事枠が資格勉強枠になる", () => {
    const res = generateDailySchedule({
      date: "2026-12-12",
      settings: defaultSettings,
      dayType: "weekend",
      hasStudySession: false,
      sleepMinutes: 450,
      prevDayHasStudySession: false,
      prevDayWasLegsWorkout: false,
      assignedEveningWorkout: {
        type: "strength",
        slotIndex: 0,
        slotName: "Push",
        durationMin: 15,
      },
    });

    expect(res.isCommuteDay).toBe(false);
    expect(res.wakeUpTime).toBe("06:40");
    expect(res.plannedCommuteStudyMin).toBe(0);
    // 08:30-12:00 (210m) + 13:00-19:00 (360m) = 570m
    expect(res.plannedDeskStudyMin).toBe(570);
    expect(res.blocks.some((b) => b.type === "lunch")).toBe(true);
  });

  it("睡眠6h(360m)選択時は日またぎ就寝 00:40 が正しく計算される", () => {
    const res = generateDailySchedule({
      date: "2026-12-08",
      settings: defaultSettings,
      dayType: "weekday",
      hasStudySession: false,
      sleepMinutes: 360,
      prevDayHasStudySession: false,
      prevDayWasLegsWorkout: false,
      assignedEveningWorkout: {
        type: "strength",
        slotIndex: 0,
        slotName: "Push",
        durationMin: 15,
      },
    });

    expect(res.bedTime).toBe("00:40");
    expect(res.plannedDeskStudyMin).toBe(215);
  });

  it("長距離通勤で勉強会に被り、かつ7.5h睡眠が収まらない場合は警告を返す", () => {
    const longCommuteSettings: UserSettingsDomain = {
      ...defaultSettings,
      commuteTrainMin: 60, // 片道80分 → 朝06:10起床、帰宅20:20
      eveningRoutineMin: 90,
    };

    const res = generateDailySchedule({
      date: "2026-12-08",
      settings: longCommuteSettings,
      dayType: "weekday",
      hasStudySession: true,
      sleepMinutes: 450,
      prevDayHasStudySession: false,
      prevDayWasLegsWorkout: false,
      assignedEveningWorkout: { type: "rest", durationMin: 0 },
    });

    expect(res.warnings).toContain("commute_overlaps_study_session");
    expect(res.warnings).toContain("suggest_short_sleep");
  });
});
