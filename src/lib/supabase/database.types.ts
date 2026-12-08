export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      achievements: {
        Row: {
          category: string
          code: string
          description: string
          is_repeatable: boolean
          tier: string
          title: string
        }
        ComputedFields: never
        Insert: {
          category: string
          code: string
          description: string
          is_repeatable?: boolean
          tier: string
          title: string
        }
        Update: {
          category?: string
          code?: string
          description?: string
          is_repeatable?: boolean
          tier?: string
          title?: string
        }
        Relationships: []
      }
      certifications: {
        Row: {
          created_at: string
          exam_date: string
          goal_id: string
          holiday_target_minutes: number
          id: string
          is_primary: boolean
          target_total_minutes: number
          updated_at: string
          user_id: string
          weekday_target_minutes: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exam_date: string
          goal_id: string
          holiday_target_minutes?: number
          id?: string
          is_primary?: boolean
          target_total_minutes: number
          updated_at?: string
          user_id: string
          weekday_target_minutes?: number
        }
        Update: {
          created_at?: string
          exam_date?: string
          goal_id?: string
          holiday_target_minutes?: number
          id?: string
          is_primary?: boolean
          target_total_minutes?: number
          updated_at?: string
          user_id?: string
          weekday_target_minutes?: number
        }
        Relationships: [
          {
            foreignKeyName: "certifications_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: true
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_schedules: {
        Row: {
          bed_time: string
          created_at: string
          day_type: string
          has_study_session: boolean
          id: string
          is_commute_day: boolean
          notes: string | null
          planned_commute_study_min: number
          planned_desk_study_min: number
          schedule_blocks: NonNullable<Json>
          schedule_date: string
          sleep_minutes: number
          updated_at: string
          user_id: string
          wake_up_time: string
        }
        ComputedFields: never
        Insert: {
          bed_time: string
          created_at?: string
          day_type: string
          has_study_session?: boolean
          id?: string
          is_commute_day?: boolean
          notes?: string | null
          planned_commute_study_min?: number
          planned_desk_study_min?: number
          schedule_blocks?: NonNullable<Json>
          schedule_date: string
          sleep_minutes?: number
          updated_at?: string
          user_id: string
          wake_up_time: string
        }
        Update: {
          bed_time?: string
          created_at?: string
          day_type?: string
          has_study_session?: boolean
          id?: string
          is_commute_day?: boolean
          notes?: string | null
          planned_commute_study_min?: number
          planned_desk_study_min?: number
          schedule_blocks?: NonNullable<Json>
          schedule_date?: string
          sleep_minutes?: number
          updated_at?: string
          user_id?: string
          wake_up_time?: string
        }
        Relationships: []
      }
      foods: {
        Row: {
          base_amount: number
          base_unit: string
          calcium_mg: number | null
          calories_kcal: number
          carbs_g: number
          category: string | null
          created_at: string
          fat_g: number
          fiber_g: number | null
          folate_ug: number | null
          id: string
          iron_mg: number | null
          is_quick_food: boolean
          name: string
          name_kana: string | null
          protein_g: number
          source_type: string
          standard_food_code: string | null
          updated_at: string
          user_id: string | null
          vitamin_a_ug: number | null
          vitamin_b1_mg: number | null
          vitamin_b12_ug: number | null
          vitamin_b2_mg: number | null
          vitamin_b6_mg: number | null
          vitamin_c_mg: number | null
          vitamin_d_ug: number | null
          vitamin_e_mg: number | null
          vitamin_k_ug: number | null
        }
        ComputedFields: never
        Insert: {
          base_amount?: number
          base_unit?: string
          calcium_mg?: number | null
          calories_kcal?: number
          carbs_g?: number
          category?: string | null
          created_at?: string
          fat_g?: number
          fiber_g?: number | null
          folate_ug?: number | null
          id?: string
          iron_mg?: number | null
          is_quick_food?: boolean
          name: string
          name_kana?: string | null
          protein_g?: number
          source_type: string
          standard_food_code?: string | null
          updated_at?: string
          user_id?: string | null
          vitamin_a_ug?: number | null
          vitamin_b1_mg?: number | null
          vitamin_b12_ug?: number | null
          vitamin_b2_mg?: number | null
          vitamin_b6_mg?: number | null
          vitamin_c_mg?: number | null
          vitamin_d_ug?: number | null
          vitamin_e_mg?: number | null
          vitamin_k_ug?: number | null
        }
        Update: {
          base_amount?: number
          base_unit?: string
          calcium_mg?: number | null
          calories_kcal?: number
          carbs_g?: number
          category?: string | null
          created_at?: string
          fat_g?: number
          fiber_g?: number | null
          folate_ug?: number | null
          id?: string
          iron_mg?: number | null
          is_quick_food?: boolean
          name?: string
          name_kana?: string | null
          protein_g?: number
          source_type?: string
          standard_food_code?: string | null
          updated_at?: string
          user_id?: string | null
          vitamin_a_ug?: number | null
          vitamin_b1_mg?: number | null
          vitamin_b12_ug?: number | null
          vitamin_b2_mg?: number | null
          vitamin_b6_mg?: number | null
          vitamin_c_mg?: number | null
          vitamin_d_ug?: number | null
          vitamin_e_mg?: number | null
          vitamin_k_ug?: number | null
        }
        Relationships: []
      }
      goals: {
        Row: {
          achieved_at: string | null
          category: string
          created_at: string
          current_value: number
          deadline_date: string
          description: string | null
          id: string
          progress_type: string
          reflection_note: string | null
          status: string
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          category?: string
          created_at?: string
          current_value?: number
          deadline_date: string
          description?: string | null
          id?: string
          progress_type: string
          reflection_note?: string | null
          status?: string
          target_value?: number | null
          title: string
          unit?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          achieved_at?: string | null
          category?: string
          created_at?: string
          current_value?: number
          deadline_date?: string
          description?: string | null
          id?: string
          progress_type?: string
          reflection_note?: string | null
          status?: string
          target_value?: number | null
          title?: string
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      meal_logs: {
        Row: {
          calcium_mg: number | null
          calories_kcal: number
          carbs_g: number
          created_at: string
          eaten_date: string
          fat_g: number
          fiber_g: number | null
          folate_ug: number | null
          food_id: string | null
          has_missing_micros: boolean
          id: string
          iron_mg: number | null
          item_name: string
          meal_slot: string
          protein_g: number
          quantity: number
          recipe_id: string | null
          user_id: string
          vitamin_a_ug: number | null
          vitamin_b1_mg: number | null
          vitamin_b12_ug: number | null
          vitamin_b2_mg: number | null
          vitamin_b6_mg: number | null
          vitamin_c_mg: number | null
          vitamin_d_ug: number | null
          vitamin_e_mg: number | null
          vitamin_k_ug: number | null
        }
        ComputedFields: never
        Insert: {
          calcium_mg?: number | null
          calories_kcal?: number
          carbs_g?: number
          created_at?: string
          eaten_date: string
          fat_g?: number
          fiber_g?: number | null
          folate_ug?: number | null
          food_id?: string | null
          has_missing_micros?: boolean
          id?: string
          iron_mg?: number | null
          item_name: string
          meal_slot: string
          protein_g?: number
          quantity?: number
          recipe_id?: string | null
          user_id: string
          vitamin_a_ug?: number | null
          vitamin_b1_mg?: number | null
          vitamin_b12_ug?: number | null
          vitamin_b2_mg?: number | null
          vitamin_b6_mg?: number | null
          vitamin_c_mg?: number | null
          vitamin_d_ug?: number | null
          vitamin_e_mg?: number | null
          vitamin_k_ug?: number | null
        }
        Update: {
          calcium_mg?: number | null
          calories_kcal?: number
          carbs_g?: number
          created_at?: string
          eaten_date?: string
          fat_g?: number
          fiber_g?: number | null
          folate_ug?: number | null
          food_id?: string | null
          has_missing_micros?: boolean
          id?: string
          iron_mg?: number | null
          item_name?: string
          meal_slot?: string
          protein_g?: number
          quantity?: number
          recipe_id?: string | null
          user_id?: string
          vitamin_a_ug?: number | null
          vitamin_b1_mg?: number | null
          vitamin_b12_ug?: number | null
          vitamin_b2_mg?: number | null
          vitamin_b6_mg?: number | null
          vitamin_c_mg?: number | null
          vitamin_d_ug?: number | null
          vitamin_e_mg?: number | null
          vitamin_k_ug?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "meal_logs_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_logs_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_ingredients: {
        Row: {
          amount: number
          food_id: string
          id: string
          recipe_id: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          food_id: string
          id?: string
          recipe_id: string
          sort_order?: number
          user_id: string
        }
        Update: {
          amount?: number
          food_id?: string
          id?: string
          recipe_id?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_ingredients_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_ingredients_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          created_at: string
          id: string
          instructions: string | null
          name: string
          prep_minutes: number
          servings: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          instructions?: string | null
          name: string
          prep_minutes?: number
          servings?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          instructions?: string | null
          name?: string
          prep_minutes?: number
          servings?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_logs: {
        Row: {
          certification_id: string
          created_at: string
          duration_minutes: number
          id: string
          memo: string | null
          study_date: string
          study_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          certification_id: string
          created_at?: string
          duration_minutes: number
          id?: string
          memo?: string | null
          study_date: string
          study_type: string
          user_id: string
        }
        Update: {
          certification_id?: string
          created_at?: string
          duration_minutes?: number
          id?: string
          memo?: string | null
          study_date?: string
          study_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_logs_certification_id_fkey"
            columns: ["certification_id"]
            isOneToOne: false
            referencedRelation: "certifications"
            referencedColumns: ["id"]
          },
        ]
      }
      user_achievements: {
        Row: {
          achievement_code: string
          earned_at: string
          id: string
          meta: Json | null
          period_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achievement_code: string
          earned_at?: string
          id?: string
          meta?: Json | null
          period_key: string
          user_id: string
        }
        Update: {
          achievement_code?: string
          earned_at?: string
          id?: string
          meta?: Json | null
          period_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_achievements_achievement_code_fkey"
            columns: ["achievement_code"]
            isOneToOne: false
            referencedRelation: "achievements"
            referencedColumns: ["code"]
          },
        ]
      }
      user_food_stats: {
        Row: {
          food_id: string
          is_favorite: boolean
          last_used_at: string | null
          use_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          food_id: string
          is_favorite?: boolean
          last_used_at?: string | null
          use_count?: number
          user_id: string
        }
        Update: {
          food_id?: string
          is_favorite?: boolean
          last_used_at?: string | null
          use_count?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_food_stats_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "foods"
            referencedColumns: ["id"]
          },
        ]
      }
      user_nutrition_targets: {
        Row: {
          daily_max: number | null
          daily_min: number | null
          id: string
          nutrient_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          daily_max?: number | null
          daily_min?: number | null
          id?: string
          nutrient_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          daily_max?: number | null
          daily_min?: number | null
          id?: string
          nutrient_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_settings: {
        Row: {
          commute_train_min: number
          commute_walk_1_min: number
          commute_walk_2_min: number
          core_workout_min: number
          created_at: string
          default_sleep_minutes: number
          evening_routine_min: number
          legs_slot_index: number
          morning_prep_min: number
          morning_run_min: number
          strength_next_slot_index: number
          strength_split_names: NonNullable<Json>
          strength_workout_min: number
          study_session_end_time: string
          study_session_start_time: string
          swap_run_to_core_after_legs: boolean
          updated_at: string
          user_id: string
          week_start_day: number
          work_end_time: string
          work_start_time: string
        }
        ComputedFields: never
        Insert: {
          commute_train_min?: number
          commute_walk_1_min?: number
          commute_walk_2_min?: number
          core_workout_min?: number
          created_at?: string
          default_sleep_minutes?: number
          evening_routine_min?: number
          legs_slot_index?: number
          morning_prep_min?: number
          morning_run_min?: number
          strength_next_slot_index?: number
          strength_split_names?: NonNullable<Json>
          strength_workout_min?: number
          study_session_end_time?: string
          study_session_start_time?: string
          swap_run_to_core_after_legs?: boolean
          updated_at?: string
          user_id: string
          week_start_day?: number
          work_end_time?: string
          work_start_time?: string
        }
        Update: {
          commute_train_min?: number
          commute_walk_1_min?: number
          commute_walk_2_min?: number
          core_workout_min?: number
          created_at?: string
          default_sleep_minutes?: number
          evening_routine_min?: number
          legs_slot_index?: number
          morning_prep_min?: number
          morning_run_min?: number
          strength_next_slot_index?: number
          strength_split_names?: NonNullable<Json>
          strength_workout_min?: number
          study_session_end_time?: string
          study_session_start_time?: string
          swap_run_to_core_after_legs?: boolean
          updated_at?: string
          user_id?: string
          week_start_day?: number
          work_end_time?: string
          work_start_time?: string
        }
        Relationships: []
      }
      workout_logs: {
        Row: {
          category: string
          created_at: string
          duration_minutes: number
          id: string
          rpe: number | null
          source: string
          status: string
          strength_slot_index: number | null
          strength_slot_name: string | null
          updated_at: string
          user_id: string
          workout_date: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          duration_minutes: number
          id?: string
          rpe?: number | null
          source?: string
          status?: string
          strength_slot_index?: number | null
          strength_slot_name?: string | null
          updated_at?: string
          user_id: string
          workout_date: string
        }
        Update: {
          category?: string
          created_at?: string
          duration_minutes?: number
          id?: string
          rpe?: number | null
          source?: string
          status?: string
          strength_slot_index?: number | null
          strength_slot_name?: string | null
          updated_at?: string
          user_id?: string
          workout_date?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
