import { isHoliday } from "@holiday-jp/holiday_jp";

export type DayType = "weekday" | "weekend" | "holiday" | "pto";

/**
 * "HH:mm" または PostgreSQLの "HH:mm:ss" を当日0:00からの経過分数に変換する
 */
export function parseTimeToMin(timeStr: string): number {
  const [hStr, mStr] = timeStr.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) {
    throw new Error(`Invalid time format: ${timeStr}`);
  }
  return h * 60 + m;
}

/**
 * 経過分数（日またぎ >= 1440 を含む）を "HH:mm" 形式に変換する
 */
export function formatMinToTime(totalMin: number): string {
  const normalized = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * "YYYY-MM-DD" に日数を加減算して "YYYY-MM-DD" で返す（タイムゾーン非依存）
 */
export function addDaysYmd(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

/**
 * JST基準で "YYYY-MM-DD" が平日・土日・日本の祝日のどれかを判定する
 */
export function resolveDayType(ymd: string): Exclude<DayType, "pto"> {
  // 正午(+09:00)でDate化することで、実行環境のタイムゾーンに依存せずJST日付を固定する
  const jstNoon = new Date(`${ymd}T12:00:00+09:00`);
  if (isHoliday(jstNoon)) {
    return "holiday";
  }
  const dayOfWeek = jstNoon.getUTCDay(); // +09:00の12:00はUTC同日03:00なので曜日が一致
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return "weekend";
  }
  return "weekday";
}

/**
 * 現在のJST日付を "YYYY-MM-DD" で返す
 */
export function getTodayJstYmd(now: Date = new Date()): string {
  const jstMs = now.getTime() + 9 * 60 * 60 * 1000;
  const jst = new Date(jstMs);
  const yy = jst.getUTCFullYear();
  const mm = String(jst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(jst.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}
