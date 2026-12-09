import { describe, expect, it } from "vitest";
import {
  calcCertificationPace,
  calcGoalProgress,
  calcWeeklyStudySummary,
  diffDaysYmd,
} from "./goals";

describe("goals & certification domain logic", () => {
  it("年またぎを含む日付差を正確に計算する", () => {
    expect(diffDaysYmd("2026-12-30", "2027-01-02")).toBe(3);
    expect(diffDaysYmd("2026-12-10", "2026-12-09")).toBe(-1);
  });

  it("期限付き目標の進捗率と期限超過を正しく判定する", () => {
    const numeric = calcGoalProgress({
      progressType: "numeric",
      targetValue: 10,
      currentValue: 4,
      status: "active",
      todayYmd: "2026-12-09",
      deadlineDate: "2026-12-19",
    });
    expect(numeric).toEqual({ progressPct: 40, daysLeft: 10, isOverdue: false });

    const overdue = calcGoalProgress({
      progressType: "boolean",
      targetValue: null,
      currentValue: 0,
      status: "active",
      todayYmd: "2026-12-09",
      deadlineDate: "2026-12-08",
    });
    expect(overdue).toEqual({ progressPct: 0, daysLeft: -1, isOverdue: true });

    const achieved = calcGoalProgress({
      progressType: "hours",
      targetValue: 100,
      currentValue: 80,
      status: "achieved",
      todayYmd: "2026-12-09",
      deadlineDate: "2026-12-01",
    });
    expect(achieved.progressPct).toBe(100);
    expect(achieved.isOverdue).toBe(false);
  });

  it("資格試験の残日数・見込みキャパシティ・ペース判定（on_track / ahead / behind）を算出する", () => {
    // 2026-12-09(水)〜2026-12-15(火): 平日5日 + 土日2日 = 5*60 + 2*360 = 1020分
    const onTrack = calcCertificationPace({
      todayYmd: "2026-12-09",
      examDate: "2026-12-16",
      targetTotalMinutes: 1500,
      completedMinutes: 500,
      weekdayTargetMinutes: 60,
      holidayTargetMinutes: 360,
    });
    expect(onTrack.remainingDays).toBe(7);
    expect(onTrack.remainingWeekdays).toBe(5);
    expect(onTrack.remainingHolidays).toBe(2);
    expect(onTrack.plannedCapacityMinutes).toBe(1020);
    expect(onTrack.requiredDailyAvgMinutes).toBe(143);
    expect(onTrack.shortfallMinutes).toBe(0);
    expect(onTrack.paceStatus).toBe("on_track");

    const ahead = calcCertificationPace({
      todayYmd: "2026-12-09",
      examDate: "2026-12-16",
      targetTotalMinutes: 1500,
      completedMinutes: 700,
      weekdayTargetMinutes: 60,
      holidayTargetMinutes: 360,
    });
    expect(ahead.paceStatus).toBe("ahead");

    const behind = calcCertificationPace({
      todayYmd: "2026-12-09",
      examDate: "2026-12-16",
      targetTotalMinutes: 2000,
      completedMinutes: 500,
      weekdayTargetMinutes: 60,
      holidayTargetMinutes: 360,
    });
    expect(behind.paceStatus).toBe("behind");
    expect(behind.shortfallMinutes).toBe(480);
  });

  it("日本の祝日（元日）を休日枠としてカウントする", () => {
    // 2026-01-01(木・元日), 01-02(金・平日), 01-03(土), 01-04(日)
    const res = calcCertificationPace({
      todayYmd: "2026-01-01",
      examDate: "2026-01-05",
      targetTotalMinutes: 1200,
      completedMinutes: 0,
      weekdayTargetMinutes: 60,
      holidayTargetMinutes: 360,
    });
    expect(res.remainingWeekdays).toBe(1);
    expect(res.remainingHolidays).toBe(3);
    expect(res.plannedCapacityMinutes).toBe(1140);
  });

  it("目標達成済みと試験当日・超過（overdue）を正しく判定する", () => {
    const completed = calcCertificationPace({
      todayYmd: "2026-12-09",
      examDate: "2026-12-16",
      targetTotalMinutes: 1000,
      completedMinutes: 1050,
      weekdayTargetMinutes: 60,
      holidayTargetMinutes: 360,
    });
    expect(completed.paceStatus).toBe("completed");
    expect(completed.remainingMinutes).toBe(0);
    expect(completed.progressPct).toBe(100);

    const overdue = calcCertificationPace({
      todayYmd: "2026-12-16",
      examDate: "2026-12-16",
      targetTotalMinutes: 1000,
      completedMinutes: 600,
      weekdayTargetMinutes: 60,
      holidayTargetMinutes: 360,
    });
    expect(overdue.paceStatus).toBe("overdue");
    expect(overdue.remainingDays).toBe(0);
    expect(overdue.shortfallMinutes).toBe(400);
  });

  it("週間学習サマリーが有給上書きと種別内訳・達成判定を正しく集計する", () => {
    const weekDates = [
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
    ];
    // 12/09を有給にすると 平日4日(240m) + 休日3日(1080m) = 1320m
    const res = calcWeeklyStudySummary({
      weekDates,
      weekdayTargetMinutes: 60,
      holidayTargetMinutes: 360,
      dayTypeOverrides: { "2026-12-09": "pto" },
      logs: [
        { studyDate: "2026-12-07", durationMinutes: 60, studyType: "commute" },
        { studyDate: "2026-12-09", durationMinutes: 360, studyType: "desk" },
        { studyDate: "2026-12-10", durationMinutes: 120, studyType: "session" },
        { studyDate: "2026-12-12", durationMinutes: 400, studyType: "desk" },
        { studyDate: "2026-12-13", durationMinutes: 400, studyType: "desk" },
        // 週外のログは無視される
        { studyDate: "2026-12-14", durationMinutes: 999, studyType: "desk" },
      ],
    });

    expect(res.targetMinutes).toBe(1320);
    expect(res.actualMinutes).toBe(1340);
    expect(res.byType).toEqual({ desk: 1160, commute: 60, session: 120 });
    expect(res.achievementPct).toBe(102);
    expect(res.isGoalMet).toBe(true);
  });
});
