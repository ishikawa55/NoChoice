"use client";

import { useState, useTransition } from "react";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Plus,
  RotateCcw,
  Star,
  Target,
  Trash2,
  Trophy,
} from "lucide-react";
import {
  achieveGoal,
  addStudyLog,
  createCertificationGoal,
  createGeneralGoal,
  deleteGoal,
  deleteStudyLog,
  reopenGoal,
  setPrimaryCertification,
  updateGoalValue,
} from "@/actions/goals";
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
import type {
  CalcCertificationPaceResult,
  CalcGoalProgressResult,
  CalcWeeklyStudySummaryResult,
  CertificationPaceStatus,
  GoalProgressType,
  GoalStatus,
  StudyLogType,
} from "@/domain/goals";

export interface CertificationItemView {
  certId: string;
  goalId: string;
  title: string;
  description: string | null;
  examDate: string;
  targetTotalMinutes: number;
  completedMinutes: number;
  weekdayTargetMinutes: number;
  holidayTargetMinutes: number;
  isPrimary: boolean;
  status: GoalStatus;
  achievedAt: string | null;
  reflectionNote: string | null;
  pace: CalcCertificationPaceResult;
  weeklySummary: CalcWeeklyStudySummaryResult;
}

export interface GeneralGoalItemView {
  id: string;
  title: string;
  description: string | null;
  category: "fitness" | "career" | "lifestyle" | "general";
  progressType: GoalProgressType;
  targetValue: number | null;
  currentValue: number;
  unit: string | null;
  deadlineDate: string;
  status: GoalStatus;
  achievedAt: string | null;
  reflectionNote: string | null;
  progress: CalcGoalProgressResult;
}

export interface RecentStudyLogView {
  id: string;
  certificationId: string;
  certificationTitle: string;
  studyDate: string;
  durationMinutes: number;
  studyType: StudyLogType;
  memo: string | null;
}

export interface EarnedTrophyView {
  id: string;
  code: string;
  title: string;
  description: string;
  tier: string;
  periodKey: string;
  earnedAt: string;
}

export interface GoalsBoardProps {
  todayYmd: string;
  certifications: CertificationItemView[];
  generalGoals: GeneralGoalItemView[];
  recentLogs: RecentStudyLogView[];
  earnedTrophies: EarnedTrophyView[];
}

const PACE_BADGE: Record<
  CertificationPaceStatus,
  { label: string; className: string }
> = {
  completed: {
    label: "目標時間クリア",
    className:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  ahead: {
    label: "余裕ペース",
    className: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  },
  on_track: {
    label: "順調ペース",
    className:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  },
  behind: {
    label: "ペース不足",
    className: "bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  overdue: {
    label: "試験日到達",
    className: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  },
};

const CATEGORY_LABEL: Record<GeneralGoalItemView["category"], string> = {
  fitness: "運動・体づくり",
  career: "キャリア",
  lifestyle: "生活習慣",
  general: "その他",
};

const STUDY_TYPE_LABEL: Record<StudyLogType, string> = {
  desk: "机上勉強",
  commute: "電車インプット",
  session: "勉強会",
};

function formatMinToHours(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}分`;
  if (m === 0) return `${h}時間`;
  return `${h}時間${m}分`;
}

export function GoalsBoard(props: GoalsBoardProps) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "notice" | "error";
    text: string;
  } | null>(null);
  const [createTab, setCreateTab] = useState<"cert" | "general">("cert");
  const [showCreateForm, setShowCreateForm] = useState(
    props.certifications.length === 0 && props.generalGoals.length === 0
  );
  const [generalProgressType, setGeneralProgressType] =
    useState<GoalProgressType>("numeric");
  const [filterStatus, setFilterStatus] = useState<"active" | "achieved">(
    "active"
  );
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [achievingGoalId, setAchievingGoalId] = useState<string | null>(null);
  const [reflectionText, setReflectionText] = useState("");

  const primaryCert =
    props.certifications.find((c) => c.isPrimary && c.status === "active") ??
    props.certifications.find((c) => c.status === "active") ??
    null;

  const activeCerts = props.certifications.filter(
    (c) => c.status === filterStatus
  );
  const visibleGeneralGoals = props.generalGoals.filter(
    (g) => g.status === filterStatus
  );

  const runAction = (
    fn: () => Promise<{ ok: boolean; error?: string; notice?: string }>,
    onSuccess?: () => void
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok && res.error) {
        setFeedback({ type: "error", text: res.error });
      } else {
        if (res.notice) {
          setFeedback({ type: "notice", text: res.notice });
        }
        onSuccess?.();
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* ヘッダー */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">目標・資格管理</h1>
          <p className="text-sm text-muted-foreground">
            試験日からのペース逆算、学習ログ記録、期限付き目標の進捗を一元管理します。
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          variant={showCreateForm ? "outline" : "default"}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          {showCreateForm ? "作成フォームを閉じる" : "目標・資格を追加"}
        </Button>
      </div>

      {feedback && (
        <div
          className={`rounded-lg px-4 py-3 text-sm ${
            feedback.type === "error"
              ? "bg-destructive/10 text-destructive"
              : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 新規作成フォーム */}
      {showCreateForm && (
        <Card className="border-primary/30">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">新規登録</CardTitle>
                <CardDescription>
                  資格目標は試験日・必要学習時間・平日/休日目標を設定するとカレンダーと自動連動します。
                </CardDescription>
              </div>
              <div className="flex rounded-md border p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCreateTab("cert")}
                  className={`rounded-sm px-3 py-1.5 font-medium ${
                    createTab === "cert"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  資格目標
                </button>
                <button
                  type="button"
                  onClick={() => setCreateTab("general")}
                  className={`rounded-sm px-3 py-1.5 font-medium ${
                    createTab === "general"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  一般目標
                </button>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {createTab === "cert" ? (
              <form
                action={(fd) =>
                  runAction(
                    () => createCertificationGoal(fd),
                    () => setShowCreateForm(false)
                  )
                }
                className="space-y-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="cert_title">資格名</Label>
                    <Input
                      id="cert_title"
                      name="title"
                      required
                      placeholder="例：ITパスポート / 基本情報技術者 / CCNA"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="exam_date">試験日</Label>
                    <Input
                      id="exam_date"
                      name="exam_date"
                      type="date"
                      required
                      defaultValue={props.todayYmd}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="target_total_hours">目標総学習時間（時間）</Label>
                    <Input
                      id="target_total_hours"
                      name="target_total_hours"
                      type="number"
                      min={1}
                      max={5000}
                      step="0.5"
                      required
                      defaultValue={100}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="weekday_target_minutes">平日目標（分/日）</Label>
                    <Input
                      id="weekday_target_minutes"
                      name="weekday_target_minutes"
                      type="number"
                      min={0}
                      max={720}
                      required
                      defaultValue={90}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="holiday_target_minutes">休日目標（分/日）</Label>
                    <Input
                      id="holiday_target_minutes"
                      name="holiday_target_minutes"
                      type="number"
                      min={0}
                      max={960}
                      required
                      defaultValue={360}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="cert_description">メモ・教材（任意）</Label>
                  <Input
                    id="cert_description"
                    name="description"
                    placeholder="例：過去問道場で正答率85%以上を安定させる"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="is_primary"
                    defaultChecked
                    className="h-4 w-4 accent-primary"
                  />
                  <span>メイン資格として設定（カレンダーの学習枠・完了チェックと連動）</span>
                </label>

                <div className="flex justify-end">
                  <Button type="submit" disabled={isPending}>
                    {isPending ? "登録中..." : "資格目標を登録"}
                  </Button>
                </div>
              </form>
            ) : (
              <form
                action={(fd) =>
                  runAction(
                    () => createGeneralGoal(fd),
                    () => setShowCreateForm(false)
                  )
                }
                className="space-y-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="goal_title">目標タイトル</Label>
                    <Input
                      id="goal_title"
                      name="title"
                      required
                      placeholder="例：月間ランニング100km / 技術記事を5本書く"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="deadline_date">期限日</Label>
                    <Input
                      id="deadline_date"
                      name="deadline_date"
                      type="date"
                      required
                      defaultValue={props.todayYmd}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="space-y-2">
                    <Label htmlFor="category">カテゴリ</Label>
                    <select
                      id="category"
                      name="category"
                      defaultValue="general"
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                    >
                      <option value="fitness">運動・体づくり</option>
                      <option value="career">キャリア</option>
                      <option value="lifestyle">生活習慣</option>
                      <option value="general">その他</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="progress_type">計測タイプ</Label>
                    <select
                      id="progress_type"
                      name="progress_type"
                      value={generalProgressType}
                      onChange={(e) =>
                        setGeneralProgressType(
                          e.target.value as GoalProgressType
                        )
                      }
                      className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                    >
                      <option value="numeric">数値目標（回数・kmなど）</option>
                      <option value="hours">時間目標（時間）</option>
                      <option value="boolean">完了チェック型</option>
                    </select>
                  </div>

                  {generalProgressType !== "boolean" && (
                    <div className="space-y-2">
                      <Label htmlFor="target_value">目標値</Label>
                      <Input
                        id="target_value"
                        name="target_value"
                        type="number"
                        min={1}
                        step="0.5"
                        required
                        defaultValue={10}
                      />
                    </div>
                  )}

                  {generalProgressType === "numeric" && (
                    <div className="space-y-2">
                      <Label htmlFor="unit">単位</Label>
                      <Input
                        id="unit"
                        name="unit"
                        placeholder="回 / km / 本"
                        defaultValue="回"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="goal_description">詳細・達成基準（任意）</Label>
                  <Input
                    id="goal_description"
                    name="description"
                    placeholder="達成の条件やメモ"
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={isPending}>
                    {isPending ? "登録中..." : "一般目標を登録"}
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* プライマリ資格ダッシュボード ＋ クイック学習ログ */}
      {primaryCert && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">
                    {primaryCert.title}
                  </CardTitle>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                    メイン資格
                  </span>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    PACE_BADGE[primaryCert.pace.paceStatus].className
                  }`}
                >
                  {PACE_BADGE[primaryCert.pace.paceStatus].label}
                </span>
              </div>
              <CardDescription>
                試験日：{primaryCert.examDate}（残り{" "}
                {primaryCert.pace.remainingDays}日：平日{" "}
                {primaryCert.pace.remainingWeekdays}日 / 休日{" "}
                {primaryCert.pace.remainingHolidays}日）
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* 総学習進捗バー */}
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">
                    累計 {formatMinToHours(primaryCert.completedMinutes)} /{" "}
                    {formatMinToHours(primaryCert.targetTotalMinutes)}
                  </span>
                  <span className="font-bold text-primary">
                    {primaryCert.pace.progressPct}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${primaryCert.pace.progressPct}%` }}
                  />
                </div>
              </div>

              {/* 逆算指標 */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-md border bg-muted/30 p-3">
                  <div className="text-xs text-muted-foreground">
                    必要ペース（日平均）
                  </div>
                  <div className="mt-1 text-base font-bold">
                    {primaryCert.pace.requiredDailyAvgMinutes}分 / 日
                  </div>
                </div>
                <div className="rounded-md border bg-muted/30 p-3">
                  <div className="text-xs text-muted-foreground">
                    計画キャパ見込み
                  </div>
                  <div className="mt-1 text-base font-bold">
                    {formatMinToHours(primaryCert.pace.plannedCapacityMinutes)}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {primaryCert.pace.shortfallMinutes > 0
                      ? `不足 ${formatMinToHours(primaryCert.pace.shortfallMinutes)}`
                      : "必要時間をカバー"}
                  </div>
                </div>
                <div className="col-span-2 rounded-md border bg-muted/30 p-3 sm:col-span-1">
                  <div className="text-xs text-muted-foreground">
                    今週の達成率
                  </div>
                  <div className="mt-1 text-base font-bold">
                    {primaryCert.weeklySummary.achievementPct}%
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {formatMinToHours(primaryCert.weeklySummary.actualMinutes)}{" "}
                    /{" "}
                    {formatMinToHours(primaryCert.weeklySummary.targetMinutes)}
                  </div>
                </div>
              </div>

              {/* 今週の内訳 */}
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>
                  今週の内訳：机上{" "}
                  <strong className="text-foreground">
                    {primaryCert.weeklySummary.byType.desk}分
                  </strong>
                </span>
                <span>
                  電車{" "}
                  <strong className="text-foreground">
                    {primaryCert.weeklySummary.byType.commute}分
                  </strong>
                </span>
                <span>
                  勉強会{" "}
                  <strong className="text-foreground">
                    {primaryCert.weeklySummary.byType.session}分
                  </strong>
                </span>
              </div>
            </CardContent>
          </Card>

          {/* クイック学習ログ記録 */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-1.5 text-base">
                <Clock className="h-4 w-4" />
                学習ログを記録
              </CardTitle>
              <CardDescription>
                カレンダー完了チェックと併用できます。
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                action={(fd) => runAction(() => addStudyLog(fd))}
                className="space-y-3"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="log_cert">対象資格</Label>
                  <select
                    id="log_cert"
                    name="certification_id"
                    defaultValue={primaryCert.certId}
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                  >
                    {props.certifications.map((c) => (
                      <option key={c.certId} value={c.certId}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="study_date">日付</Label>
                    <Input
                      id="study_date"
                      name="study_date"
                      type="date"
                      required
                      defaultValue={props.todayYmd}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="duration_minutes">時間（分）</Label>
                    <Input
                      id="duration_minutes"
                      name="duration_minutes"
                      type="number"
                      min={1}
                      max={960}
                      required
                      defaultValue={30}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="study_type">種別</Label>
                  <select
                    id="study_type"
                    name="study_type"
                    defaultValue="desk"
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                  >
                    <option value="desk">机上勉強</option>
                    <option value="commute">電車インプット</option>
                    <option value="session">勉強会</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="study_memo">メモ（任意）</Label>
                  <Input
                    id="study_memo"
                    name="memo"
                    placeholder="例：過去問 30問"
                  />
                </div>

                <Button type="submit" className="w-full" disabled={isPending}>
                  {isPending ? "記録中..." : "学習を記録"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ステータス切替タブ */}
      <div className="flex items-center gap-2 border-b pb-2">
        <button
          type="button"
          onClick={() => setFilterStatus("active")}
          className={`rounded-md px-3 py-1.5 text-sm font-medium ${
            filterStatus === "active"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted"
          }`}
        >
          進行中（
          {props.certifications.filter((c) => c.status === "active").length +
            props.generalGoals.filter((g) => g.status === "active").length}
          ）
        </button>
        <button
          type="button"
          onClick={() => setFilterStatus("achieved")}
          className={`rounded-md px-3 py-1.5 text-sm font-medium ${
            filterStatus === "achieved"
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-muted"
          }`}
        >
          達成済み（
          {props.certifications.filter((c) => c.status === "achieved").length +
            props.generalGoals.filter((g) => g.status === "achieved").length}
          ）
        </button>
      </div>

      {/* 資格目標一覧 */}
      {activeCerts.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <BookOpen className="h-4 w-4 text-muted-foreground" />
            資格目標
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {activeCerts.map((cert) => (
              <Card key={cert.certId}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{cert.title}</CardTitle>
                      <CardDescription>
                        試験日：{cert.examDate} / 平日 {cert.weekdayTargetMinutes}
                        m・休日 {cert.holidayTargetMinutes}m
                      </CardDescription>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        PACE_BADGE[cert.pace.paceStatus].className
                      }`}
                    >
                      {PACE_BADGE[cert.pace.paceStatus].label}
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {cert.description && (
                    <p className="text-xs text-muted-foreground">
                      {cert.description}
                    </p>
                  )}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>
                        {formatMinToHours(cert.completedMinutes)} /{" "}
                        {formatMinToHours(cert.targetTotalMinutes)}
                      </span>
                      <span className="font-semibold">
                        {cert.pace.progressPct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${cert.pace.progressPct}%` }}
                      />
                    </div>
                  </div>

                  {cert.reflectionNote && (
                    <p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">
                      振り返り：{cert.reflectionNote}
                    </p>
                  )}

                  {achievingGoalId === cert.goalId && (
                    <div className="space-y-2 rounded-md border p-2.5">
                      <Input
                        placeholder="合格・達成の振り返りメモ（任意）"
                        value={reflectionText}
                        onChange={(e) => setReflectionText(e.target.value)}
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          type="button"
                          onClick={() => {
                            setAchievingGoalId(null);
                            setReflectionText("");
                          }}
                        >
                          キャンセル
                        </Button>
                        <Button
                          size="sm"
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            runAction(
                              () =>
                                achieveGoal({
                                  goalId: cert.goalId,
                                  reflectionNote: reflectionText,
                                }),
                              () => {
                                setAchievingGoalId(null);
                                setReflectionText("");
                              }
                            )
                          }
                        >
                          達成を確定
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-1.5">
                      {cert.status === "active" && !cert.isPrimary && (
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            runAction(() =>
                              setPrimaryCertification(cert.certId)
                            )
                          }
                        >
                          <Star className="mr-1 h-3.5 w-3.5" />
                          メインに設定
                        </Button>
                      )}
                      {cert.status === "active" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            setAchievingGoalId(cert.goalId);
                            setReflectionText("");
                          }}
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                          達成にする
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            runAction(() => reopenGoal(cert.goalId))
                          }
                        >
                          <RotateCcw className="mr-1 h-3.5 w-3.5" />
                          進行中へ戻す
                        </Button>
                      )}
                    </div>

                    <Button
                      size="sm"
                      variant="ghost"
                      type="button"
                      disabled={isPending}
                      onClick={() => runAction(() => deleteGoal(cert.goalId))}
                      className="text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* 一般目標一覧 */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Target className="h-4 w-4 text-muted-foreground" />
          期限付き目標
        </h2>

        {visibleGeneralGoals.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              {filterStatus === "active"
                ? "進行中の一般目標はまだありません。右上の「目標・資格を追加」から登録できます。"
                : "達成済みの目標はまだありません。"}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {visibleGeneralGoals.map((goal) => {
              const draft =
                draftValues[goal.id] ?? String(goal.currentValue);
              return (
                <Card key={goal.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">{goal.title}</CardTitle>
                        <CardDescription>
                          {CATEGORY_LABEL[goal.category]} ・ 期限：
                          {goal.deadlineDate}（
                          {goal.progress.isOverdue
                            ? `${Math.abs(goal.progress.daysLeft)}日超過`
                            : `残り${goal.progress.daysLeft}日`}
                          ）
                        </CardDescription>
                      </div>
                      <span className="text-sm font-bold text-primary">
                        {goal.progress.progressPct}%
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {goal.description && (
                      <p className="text-xs text-muted-foreground">
                        {goal.description}
                      </p>
                    )}

                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${
                          goal.progress.isOverdue
                            ? "bg-amber-500"
                            : "bg-primary"
                        }`}
                        style={{ width: `${goal.progress.progressPct}%` }}
                      />
                    </div>

                    {goal.status === "active" &&
                      goal.progressType !== "boolean" && (
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            min={0}
                            step="0.5"
                            value={draft}
                            onChange={(e) =>
                              setDraftValues((prev) => ({
                                ...prev,
                                [goal.id]: e.target.value,
                              }))
                            }
                            className="h-8 w-28"
                          />
                          <span className="text-xs text-muted-foreground">
                            / {goal.targetValue} {goal.unit ?? ""}
                          </span>
                          <Button
                            size="sm"
                            variant="secondary"
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              runAction(() =>
                                updateGoalValue({
                                  goalId: goal.id,
                                  currentValue: Number(draft),
                                })
                              )
                            }
                          >
                            更新
                          </Button>
                        </div>
                      )}

                    {goal.reflectionNote && (
                      <p className="rounded-md bg-muted/50 p-2 text-xs text-muted-foreground">
                        振り返り：{goal.reflectionNote}
                      </p>
                    )}

                    {achievingGoalId === goal.id && (
                      <div className="space-y-2 rounded-md border p-2.5">
                        <Input
                          placeholder="達成の振り返りメモ（任意）"
                          value={reflectionText}
                          onChange={(e) => setReflectionText(e.target.value)}
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            type="button"
                            onClick={() => {
                              setAchievingGoalId(null);
                              setReflectionText("");
                            }}
                          >
                            キャンセル
                          </Button>
                          <Button
                            size="sm"
                            type="button"
                            disabled={isPending}
                            onClick={() =>
                              runAction(
                                () =>
                                  achieveGoal({
                                    goalId: goal.id,
                                    reflectionNote: reflectionText,
                                  }),
                                () => {
                                  setAchievingGoalId(null);
                                  setReflectionText("");
                                }
                              )
                            }
                          >
                            達成を確定
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      {goal.status === "active" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                          disabled={isPending}
                          onClick={() => {
                            setAchievingGoalId(goal.id);
                            setReflectionText("");
                          }}
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                          達成にする
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          type="button"
                          disabled={isPending}
                          onClick={() => runAction(() => reopenGoal(goal.id))}
                        >
                          <RotateCcw className="mr-1 h-3.5 w-3.5" />
                          進行中へ戻す
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="ghost"
                        type="button"
                        disabled={isPending}
                        onClick={() => runAction(() => deleteGoal(goal.id))}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* 下段：直近の学習ログ ＆ 獲得済みトロフィー */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">直近の学習ログ</CardTitle>
            <CardDescription>最新15件の記録（カレンダー自動記録を含む）</CardDescription>
          </CardHeader>
          <CardContent>
            {props.recentLogs.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                まだ学習ログがありません。
              </p>
            ) : (
              <div className="space-y-2">
                {props.recentLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-muted-foreground">
                          {log.studyDate}
                        </span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px]">
                          {STUDY_TYPE_LABEL[log.studyType]}
                        </span>
                        <span className="truncate font-medium">
                          {log.certificationTitle}
                        </span>
                      </div>
                      {log.memo && (
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {log.memo}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-semibold">
                        {log.durationMinutes}分
                      </span>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          runAction(() => deleteStudyLog(log.id))
                        }
                        className="text-muted-foreground hover:text-destructive"
                        title="削除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-1.5 text-base">
              <Trophy className="h-4 w-4 text-amber-500" />
              獲得トロフィー
            </CardTitle>
            <CardDescription>目標達成・週間学習ペース達成で自動解除</CardDescription>
          </CardHeader>
          <CardContent>
            {props.earnedTrophies.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">
                まだ獲得したトロフィーはありません。目標を達成するか、今週の学習目標をクリアしてみましょう！
              </p>
            ) : (
              <div className="space-y-2">
                {props.earnedTrophies.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-start gap-3 rounded-md border bg-amber-500/5 px-3 py-2.5"
                  >
                    <Award className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">{t.title}</span>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {t.periodKey === "once" ? "初回限定" : `週: ${t.periodKey}`}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {t.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
