-- =============================================================================
-- NoChoice Initial Schema (14 tables + RLS + Indexes + Triggers + Master Seed)
-- =============================================================================

-- 日本語部分一致検索用拡張
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- -----------------------------------------------------------------------------
-- 共通関数: updated_at 自動更新
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- =============================================================================
-- A. ユーザー基本設定・ルール層 (2 tables)
-- =============================================================================

-- 1. user_settings
CREATE TABLE public.user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  work_start_time time NOT NULL DEFAULT '08:30',
  work_end_time time NOT NULL DEFAULT '19:00',
  study_session_start_time time NOT NULL DEFAULT '20:00',
  study_session_end_time time NOT NULL DEFAULT '22:00',
  default_sleep_minutes smallint NOT NULL DEFAULT 450
    CHECK (default_sleep_minutes IN (360, 450)),
  commute_walk_1_min smallint NOT NULL DEFAULT 10 CHECK (commute_walk_1_min >= 0),
  commute_train_min smallint NOT NULL DEFAULT 30 CHECK (commute_train_min >= 0),
  commute_walk_2_min smallint NOT NULL DEFAULT 10 CHECK (commute_walk_2_min >= 0),
  morning_prep_min smallint NOT NULL DEFAULT 45 CHECK (morning_prep_min >= 0),
  evening_routine_min smallint NOT NULL DEFAULT 60 CHECK (evening_routine_min >= 0),
  morning_run_min smallint NOT NULL DEFAULT 15 CHECK (morning_run_min >= 0),
  strength_workout_min smallint NOT NULL DEFAULT 15 CHECK (strength_workout_min >= 0),
  core_workout_min smallint NOT NULL DEFAULT 10 CHECK (core_workout_min >= 0),
  strength_split_names jsonb NOT NULL DEFAULT '["Push","Pull","Legs"]'::jsonb
    CHECK (
      jsonb_typeof(strength_split_names) = 'array'
      AND jsonb_array_length(strength_split_names) = 3
    ),
  strength_next_slot_index smallint NOT NULL DEFAULT 0
    CHECK (strength_next_slot_index BETWEEN 0 AND 2),
  legs_slot_index smallint NOT NULL DEFAULT 2
    CHECK (legs_slot_index BETWEEN 0 AND 2),
  swap_run_to_core_after_legs boolean NOT NULL DEFAULT true,
  week_start_day smallint NOT NULL DEFAULT 1
    CHECK (week_start_day BETWEEN 0 AND 6),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_user_settings_updated_at
  BEFORE UPDATE ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. user_nutrition_targets (17栄養素の1日基準値)
CREATE TABLE public.user_nutrition_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nutrient_key text NOT NULL CHECK (
    nutrient_key IN (
      'calories_kcal', 'protein_g', 'fat_g', 'carbs_g', 'fiber_g',
      'calcium_mg', 'iron_mg',
      'vitamin_b1_mg', 'vitamin_b2_mg', 'vitamin_b6_mg', 'vitamin_b12_ug', 'folate_ug',
      'vitamin_a_ug', 'vitamin_d_ug', 'vitamin_c_mg', 'vitamin_e_mg', 'vitamin_k_ug'
    )
  ),
  daily_min numeric(10, 2) CHECK (daily_min IS NULL OR daily_min >= 0),
  daily_max numeric(10, 2) CHECK (daily_max IS NULL OR daily_max >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, nutrient_key),
  CHECK (daily_min IS NULL OR daily_max IS NULL OR daily_min <= daily_max)
);

CREATE TRIGGER trg_user_nutrition_targets_updated_at
  BEFORE UPDATE ON public.user_nutrition_targets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- B. カレンダー・日次スケジュール層 (1 table)
-- =============================================================================

-- 3. daily_schedules
CREATE TABLE public.daily_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  schedule_date date NOT NULL,
  day_type text NOT NULL CHECK (day_type IN ('weekday', 'weekend', 'holiday', 'pto')),
  has_study_session boolean NOT NULL DEFAULT false,
  sleep_minutes smallint NOT NULL DEFAULT 450 CHECK (sleep_minutes IN (360, 450)),
  is_commute_day boolean NOT NULL DEFAULT true,
  wake_up_time time NOT NULL,
  bed_time time NOT NULL,
  planned_desk_study_min smallint NOT NULL DEFAULT 0 CHECK (planned_desk_study_min >= 0),
  planned_commute_study_min smallint NOT NULL DEFAULT 0 CHECK (planned_commute_study_min >= 0),
  schedule_blocks jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, schedule_date)
);

CREATE INDEX idx_daily_schedules_user_date
  ON public.daily_schedules (user_id, schedule_date DESC);

CREATE TRIGGER trg_daily_schedules_updated_at
  BEFORE UPDATE ON public.daily_schedules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- C. 運動・回復層 (1 table)
-- =============================================================================

-- 4. workout_logs
CREATE TABLE public.workout_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_date date NOT NULL,
  category text NOT NULL CHECK (category IN ('run', 'strength', 'core', 'commute_walk')),
  strength_slot_index smallint CHECK (strength_slot_index IS NULL OR strength_slot_index BETWEEN 0 AND 2),
  strength_slot_name text,
  duration_minutes smallint NOT NULL CHECK (duration_minutes > 0),
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'completed', 'skipped')),
  rpe smallint CHECK (rpe IS NULL OR rpe BETWEEN 1 AND 10),
  source text NOT NULL DEFAULT 'auto' CHECK (source IN ('auto', 'manual')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_workout_logs_user_date_cat
  ON public.workout_logs (user_id, workout_date DESC, category);

CREATE TRIGGER trg_workout_logs_updated_at
  BEFORE UPDATE ON public.workout_logs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- D. 目標・資格管理層 (3 tables)
-- =============================================================================

-- 5. goals
CREATE TABLE public.goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  category text NOT NULL DEFAULT 'general'
    CHECK (category IN ('certification', 'fitness', 'career', 'lifestyle', 'general')),
  progress_type text NOT NULL CHECK (progress_type IN ('boolean', 'numeric', 'hours')),
  target_value numeric(10, 2) CHECK (target_value IS NULL OR target_value > 0),
  current_value numeric(10, 2) NOT NULL DEFAULT 0 CHECK (current_value >= 0),
  unit text,
  deadline_date date NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'achieved', 'archived')),
  achieved_at timestamptz,
  reflection_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_goals_user_status_deadline
  ON public.goals (user_id, status, deadline_date ASC);

CREATE TRIGGER trg_goals_updated_at
  BEFORE UPDATE ON public.goals
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. certifications
CREATE TABLE public.certifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id uuid NOT NULL UNIQUE REFERENCES public.goals(id) ON DELETE CASCADE,
  exam_date date NOT NULL,
  target_total_minutes integer NOT NULL CHECK (target_total_minutes > 0),
  weekday_target_minutes smallint NOT NULL DEFAULT 60 CHECK (weekday_target_minutes >= 0),
  holiday_target_minutes smallint NOT NULL DEFAULT 360 CHECK (holiday_target_minutes >= 0),
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_certifications_user_primary
  ON public.certifications (user_id, is_primary);

CREATE TRIGGER trg_certifications_updated_at
  BEFORE UPDATE ON public.certifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 7. study_logs
CREATE TABLE public.study_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  certification_id uuid NOT NULL REFERENCES public.certifications(id) ON DELETE CASCADE,
  study_date date NOT NULL,
  duration_minutes smallint NOT NULL CHECK (duration_minutes > 0),
  study_type text NOT NULL CHECK (study_type IN ('desk', 'commute', 'session')),
  memo text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_study_logs_user_cert_date
  ON public.study_logs (user_id, certification_id, study_date DESC);

-- =============================================================================
-- E. 食生活・栄養クエスト層 (5 tables)
-- =============================================================================

-- 8. foods (標準成分表 + カスタム食品統合マスター)
CREATE TABLE public.foods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('standard_db', 'custom')),
  standard_food_code text UNIQUE,
  name text NOT NULL,
  name_kana text,
  category text,
  base_unit text NOT NULL DEFAULT 'g',
  base_amount numeric(10, 2) NOT NULL DEFAULT 100 CHECK (base_amount > 0),
  is_quick_food boolean NOT NULL DEFAULT false,

  -- 必須4項目
  calories_kcal numeric(10, 2) NOT NULL DEFAULT 0 CHECK (calories_kcal >= 0),
  protein_g numeric(10, 2) NOT NULL DEFAULT 0 CHECK (protein_g >= 0),
  fat_g numeric(10, 2) NOT NULL DEFAULT 0 CHECK (fat_g >= 0),
  carbs_g numeric(10, 2) NOT NULL DEFAULT 0 CHECK (carbs_g >= 0),

  -- 任意13項目 (未記載は NULL)
  fiber_g numeric(10, 2) CHECK (fiber_g IS NULL OR fiber_g >= 0),
  calcium_mg numeric(10, 2) CHECK (calcium_mg IS NULL OR calcium_mg >= 0),
  iron_mg numeric(10, 2) CHECK (iron_mg IS NULL OR iron_mg >= 0),
  vitamin_b1_mg numeric(10, 2) CHECK (vitamin_b1_mg IS NULL OR vitamin_b1_mg >= 0),
  vitamin_b2_mg numeric(10, 2) CHECK (vitamin_b2_mg IS NULL OR vitamin_b2_mg >= 0),
  vitamin_b6_mg numeric(10, 2) CHECK (vitamin_b6_mg IS NULL OR vitamin_b6_mg >= 0),
  vitamin_b12_ug numeric(10, 2) CHECK (vitamin_b12_ug IS NULL OR vitamin_b12_ug >= 0),
  folate_ug numeric(10, 2) CHECK (folate_ug IS NULL OR folate_ug >= 0),
  vitamin_a_ug numeric(10, 2) CHECK (vitamin_a_ug IS NULL OR vitamin_a_ug >= 0),
  vitamin_d_ug numeric(10, 2) CHECK (vitamin_d_ug IS NULL OR vitamin_d_ug >= 0),
  vitamin_c_mg numeric(10, 2) CHECK (vitamin_c_mg IS NULL OR vitamin_c_mg >= 0),
  vitamin_e_mg numeric(10, 2) CHECK (vitamin_e_mg IS NULL OR vitamin_e_mg >= 0),
  vitamin_k_ug numeric(10, 2) CHECK (vitamin_k_ug IS NULL OR vitamin_k_ug >= 0),

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CHECK (
    (source_type = 'standard_db' AND user_id IS NULL)
    OR (source_type = 'custom' AND user_id IS NOT NULL)
  )
);

CREATE INDEX idx_foods_name_trgm ON public.foods USING gin (name gin_trgm_ops);
CREATE INDEX idx_foods_name_kana_trgm ON public.foods USING gin (name_kana gin_trgm_ops);
CREATE INDEX idx_foods_user_source ON public.foods (user_id, source_type);

CREATE TRIGGER trg_foods_updated_at
  BEFORE UPDATE ON public.foods
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. user_food_stats (お気に入り・使用頻度キャッシュ)
CREATE TABLE public.user_food_stats (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  food_id uuid NOT NULL REFERENCES public.foods(id) ON DELETE CASCADE,
  is_favorite boolean NOT NULL DEFAULT false,
  use_count integer NOT NULL DEFAULT 0 CHECK (use_count >= 0),
  last_used_at timestamptz,
  PRIMARY KEY (user_id, food_id)
);

CREATE INDEX idx_user_food_stats_rank
  ON public.user_food_stats (user_id, is_favorite DESC, use_count DESC);

-- 10. recipes
CREATE TABLE public.recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  servings numeric(5, 2) NOT NULL DEFAULT 1 CHECK (servings > 0),
  prep_minutes smallint NOT NULL DEFAULT 15 CHECK (prep_minutes >= 0),
  instructions text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_recipes_user_prep ON public.recipes (user_id, prep_minutes);

CREATE TRIGGER trg_recipes_updated_at
  BEFORE UPDATE ON public.recipes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. recipe_ingredients
CREATE TABLE public.recipe_ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
  food_id uuid NOT NULL REFERENCES public.foods(id) ON DELETE RESTRICT,
  amount numeric(10, 2) NOT NULL CHECK (amount > 0),
  sort_order smallint NOT NULL DEFAULT 0
);

CREATE INDEX idx_recipe_ingredients_recipe ON public.recipe_ingredients (recipe_id, sort_order);

-- 12. meal_logs (食事記録 + 17栄養素スナップショット)
CREATE TABLE public.meal_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  eaten_date date NOT NULL,
  meal_slot text NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack')),
  recipe_id uuid REFERENCES public.recipes(id) ON DELETE SET NULL,
  food_id uuid REFERENCES public.foods(id) ON DELETE SET NULL,
  item_name text NOT NULL,
  quantity numeric(8, 2) NOT NULL DEFAULT 1 CHECK (quantity > 0),
  has_missing_micros boolean NOT NULL DEFAULT false,

  -- 必須4項目
  calories_kcal numeric(10, 2) NOT NULL DEFAULT 0 CHECK (calories_kcal >= 0),
  protein_g numeric(10, 2) NOT NULL DEFAULT 0 CHECK (protein_g >= 0),
  fat_g numeric(10, 2) NOT NULL DEFAULT 0 CHECK (fat_g >= 0),
  carbs_g numeric(10, 2) NOT NULL DEFAULT 0 CHECK (carbs_g >= 0),

  -- 任意13項目
  fiber_g numeric(10, 2) CHECK (fiber_g IS NULL OR fiber_g >= 0),
  calcium_mg numeric(10, 2) CHECK (calcium_mg IS NULL OR calcium_mg >= 0),
  iron_mg numeric(10, 2) CHECK (iron_mg IS NULL OR iron_mg >= 0),
  vitamin_b1_mg numeric(10, 2) CHECK (vitamin_b1_mg IS NULL OR vitamin_b1_mg >= 0),
  vitamin_b2_mg numeric(10, 2) CHECK (vitamin_b2_mg IS NULL OR vitamin_b2_mg >= 0),
  vitamin_b6_mg numeric(10, 2) CHECK (vitamin_b6_mg IS NULL OR vitamin_b6_mg >= 0),
  vitamin_b12_ug numeric(10, 2) CHECK (vitamin_b12_ug IS NULL OR vitamin_b12_ug >= 0),
  folate_ug numeric(10, 2) CHECK (folate_ug IS NULL OR folate_ug >= 0),
  vitamin_a_ug numeric(10, 2) CHECK (vitamin_a_ug IS NULL OR vitamin_a_ug >= 0),
  vitamin_d_ug numeric(10, 2) CHECK (vitamin_d_ug IS NULL OR vitamin_d_ug >= 0),
  vitamin_c_mg numeric(10, 2) CHECK (vitamin_c_mg IS NULL OR vitamin_c_mg >= 0),
  vitamin_e_mg numeric(10, 2) CHECK (vitamin_e_mg IS NULL OR vitamin_e_mg >= 0),
  vitamin_k_ug numeric(10, 2) CHECK (vitamin_k_ug IS NULL OR vitamin_k_ug >= 0),

  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_meal_logs_user_date ON public.meal_logs (user_id, eaten_date DESC);

-- =============================================================================
-- F. ゲーム要素・トロフィー層 (2 tables)
-- =============================================================================

-- 13. achievements (読み取り専用マスター)
CREATE TABLE public.achievements (
  code text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  category text NOT NULL CHECK (category IN ('nutrition', 'workout', 'study', 'cycle')),
  tier text NOT NULL CHECK (tier IN ('bronze', 'silver', 'gold', 'special')),
  is_repeatable boolean NOT NULL DEFAULT true
);

-- 14. user_achievements
CREATE TABLE public.user_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  achievement_code text NOT NULL REFERENCES public.achievements(code) ON DELETE RESTRICT,
  period_key text NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now(),
  meta jsonb,
  UNIQUE (user_id, achievement_code, period_key)
);

CREATE INDEX idx_user_achievements_user_earned
  ON public.user_achievements (user_id, earned_at DESC);

-- =============================================================================
-- RLS (Row Level Security) 全14テーブル適用
-- =============================================================================

-- パターン1: 完全プライベート (12 tables)
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own user_settings" ON public.user_settings
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.user_nutrition_targets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own user_nutrition_targets" ON public.user_nutrition_targets
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.daily_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own daily_schedules" ON public.daily_schedules
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.workout_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own workout_logs" ON public.workout_logs
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own goals" ON public.goals
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.certifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own certifications" ON public.certifications
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.study_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own study_logs" ON public.study_logs
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.user_food_stats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own user_food_stats" ON public.user_food_stats
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own recipes" ON public.recipes
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.recipe_ingredients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own recipe_ingredients" ON public.recipe_ingredients
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.meal_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own meal_logs" ON public.meal_logs
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own user_achievements" ON public.user_achievements
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- パターン2: ハイブリッド共有 (foods)
ALTER TABLE public.foods ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users read standard and own custom foods"
  ON public.foods FOR SELECT TO authenticated
  USING (source_type = 'standard_db' OR (SELECT auth.uid()) = user_id);

CREATE POLICY "Users insert own custom foods"
  ON public.foods FOR INSERT TO authenticated
  WITH CHECK (source_type = 'custom' AND (SELECT auth.uid()) = user_id);

CREATE POLICY "Users update own custom foods"
  ON public.foods FOR UPDATE TO authenticated
  USING (source_type = 'custom' AND (SELECT auth.uid()) = user_id)
  WITH CHECK (source_type = 'custom' AND (SELECT auth.uid()) = user_id);

CREATE POLICY "Users delete own custom foods"
  ON public.foods FOR DELETE TO authenticated
  USING (source_type = 'custom' AND (SELECT auth.uid()) = user_id);

-- パターン3: 読み取り専用マスター (achievements)
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users read achievements master"
  ON public.achievements FOR SELECT TO authenticated
  USING (true);

-- =============================================================================
-- 新規サインアップ時の初期データ自動生成トリガー
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.user_settings (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  -- 日本人の食事摂取基準をベースにした1日あたり初期目標値（設定画面で変更可）
  INSERT INTO public.user_nutrition_targets (user_id, nutrient_key, daily_min, daily_max)
  VALUES
    (NEW.id, 'calories_kcal', 2000, 2400),
    (NEW.id, 'protein_g',       65,  130),
    (NEW.id, 'fat_g',           45,   75),
    (NEW.id, 'carbs_g',        250,  350),
    (NEW.id, 'fiber_g',         22, NULL),
    (NEW.id, 'calcium_mg',     750, 2500),
    (NEW.id, 'iron_mg',        7.5,   50),
    (NEW.id, 'vitamin_b1_mg',  1.2, NULL),
    (NEW.id, 'vitamin_b2_mg',  1.5, NULL),
    (NEW.id, 'vitamin_b6_mg',  1.5,   55),
    (NEW.id, 'vitamin_b12_ug', 4.0, NULL),
    (NEW.id, 'folate_ug',      240, 1000),
    (NEW.id, 'vitamin_a_ug',   850, 2700),
    (NEW.id, 'vitamin_d_ug',   9.0,  100),
    (NEW.id, 'vitamin_c_mg',   100, NULL),
    (NEW.id, 'vitamin_e_mg',   6.5,  800),
    (NEW.id, 'vitamin_k_ug',   150, NULL)
  ON CONFLICT (user_id, nutrient_key) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- 初期トロフィーマスター定義
-- =============================================================================
INSERT INTO public.achievements (code, title, description, category, tier, is_repeatable)
VALUES
  ('weekly_nutrition_bronze', '栄養バランス・ブロンズ', '週間栄養クエストで17項目中13項目以上をクリア', 'nutrition', 'bronze', true),
  ('weekly_nutrition_silver', '栄養バランス・シルバー', '週間栄養クエストで17項目中15項目以上をクリア', 'nutrition', 'silver', true),
  ('weekly_nutrition_gold',   '栄養バランス・ゴールド', '週間栄養クエストで全17項目を適正範囲でクリア', 'nutrition', 'gold', true),
  ('weekly_recovery_balancer','帳尻合わせマスター',     '週前半の栄養偏りを週末までに週間目標内へリカバリー', 'nutrition', 'special', true),
  ('weekly_workout_cycle',    '3分割コンプリート',      '1週間で3分割筋トレの全スロットと朝ランを計画通り消化', 'workout', 'silver', true),
  ('study_session_survivor',  '勉強会ディフェンダー',   '勉強会ありの日に睡眠確保と翌朝リカバリーを完遂', 'cycle', 'special', true),
  ('weekly_study_goal',       '学習ペースキープ',       '週間の資格勉強目標時間を100%達成', 'study', 'silver', true),
  ('perfect_cycle_week',      'パーフェクトサイクル',   '1週間で栄養・運動・学習の3領域すべてをクリア', 'cycle', 'gold', true),
  ('first_goal_achieved',     '初陣の旗',               '期限付き目標を初めて達成する', 'cycle', 'special', false)
ON CONFLICT (code) DO NOTHING;
