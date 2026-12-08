import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: settings }, { count: nutritionCount }] = await Promise.all([
    supabase
      .from("user_settings")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("user_nutrition_targets")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id),
  ]);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>認証・DB疎通チェック完了</CardTitle>
          <CardDescription>
            ログイン成功。RLS経由であなたの初期設定を取得しています。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            仕事時間：{settings?.work_start_time.slice(0, 5)} 〜{" "}
            {settings?.work_end_time.slice(0, 5)}
          </p>
          <p>
            勉強会枠：{settings?.study_session_start_time.slice(0, 5)} 〜{" "}
            {settings?.study_session_end_time.slice(0, 5)}
          </p>
          <p>初期睡眠設定：{settings?.default_sleep_minutes} 分</p>
          <p>自動生成された栄養基準：{nutritionCount ?? 0} / 17 項目</p>
        </CardContent>
      </Card>
    </div>
  );
}
