import { redirect } from "next/navigation";
import { toUserSettingsView } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "./settings-form";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let { data: settingsRow } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  // 万が一トリガー前の既存ユーザー等でレコードが無ければ自動補完
  if (!settingsRow) {
    const { data: inserted, error } = await supabase
      .from("user_settings")
      .insert({ user_id: user.id })
      .select("*")
      .single();

    if (error || !inserted) {
      throw new Error("ユーザー基本設定の初期化に失敗しました。");
    }
    settingsRow = inserted;
  }

  const initialSettings = toUserSettingsView(settingsRow);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">基本設定</h1>
        <p className="text-sm text-muted-foreground">
          仕事・通勤・睡眠・3分割筋トレのルールを設定します。変更は今後の日次スケジュール自動生成に反映されます。
        </p>
      </div>

      <SettingsForm initialSettings={initialSettings} />
    </div>
  );
}
