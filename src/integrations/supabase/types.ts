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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      recipes: {
        Row: {
          id: string
          organization_id: string
          department_id: string
          code: string | null
          name: string
          category: string
          yield_quantity: number
          yield_unit: string
          target_stock: number | null
          current_stock: number | null
          note: string
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          department_id: string
          code?: string | null
          name: string
          category?: string
          yield_quantity?: number
          yield_unit?: string
          target_stock?: number | null
          current_stock?: number | null
          note?: string
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          department_id?: string
          code?: string | null
          name?: string
          category?: string
          yield_quantity?: number
          yield_unit?: string
          target_stock?: number | null
          current_stock?: number | null
          note?: string
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      recipe_ingredients: {
        Row: {
          id: string
          recipe_id: string
          department_id: string
          sort_order: number
          component: string
          name: string
          quantity: number
          unit: string
          sub_recipe_id: string | null
        }
        Insert: {
          id?: string
          recipe_id: string
          department_id: string
          sort_order?: number
          component?: string
          name?: string
          quantity?: number
          unit?: string
          sub_recipe_id?: string | null
        }
        Update: {
          id?: string
          recipe_id?: string
          department_id?: string
          sort_order?: number
          component?: string
          name?: string
          quantity?: number
          unit?: string
          sub_recipe_id?: string | null
        }
        Relationships: []
      }
      department_request_needs: {
        Row: {
          request_id: string
          ingredient_key: string
          unit: string
          name: string
          quantity: number
        }
        Insert: {
          request_id: string
          ingredient_key: string
          unit?: string
          name: string
          quantity: number
        }
        Update: {
          request_id?: string
          ingredient_key?: string
          unit?: string
          name?: string
          quantity?: number
        }
        Relationships: []
      }
      ingredient_links: {
        Row: {
          organization_id: string
          ingredient_key: string
          unit: string
          article_id: string
          factor: number
          created_at: string
        }
        Insert: {
          organization_id: string
          ingredient_key: string
          unit?: string
          article_id: string
          factor?: number
          created_at?: string
        }
        Update: {
          organization_id?: string
          ingredient_key?: string
          unit?: string
          article_id?: string
          factor?: number
          created_at?: string
        }
        Relationships: []
      }
      organizations: {
        Row: {
          id: string
          name: string
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          created_at?: string
        }
        Relationships: []
      }
      departments: {
        Row: {
          id: string
          organization_id: string
          name: string
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          name: string
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          name?: string
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      organization_members: {
        Row: {
          organization_id: string
          user_id: string
          role: string
          department_id: string | null
          actions: string[]
          created_at: string
        }
        Insert: {
          organization_id: string
          user_id: string
          role?: string
          department_id?: string | null
          actions?: string[]
          created_at?: string
        }
        Update: {
          organization_id?: string
          user_id?: string
          role?: string
          department_id?: string | null
          actions?: string[]
          created_at?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          id: string
          organization_id: string
          value: string
          label: string
          sort_order: number
          archived: boolean
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          value: string
          label: string
          sort_order?: number
          archived?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          value?: string
          label?: string
          sort_order?: number
          archived?: boolean
          created_at?: string
        }
        Relationships: []
      }
      member_categories: {
        Row: {
          organization_id: string
          user_id: string
          category_id: string
        }
        Insert: {
          organization_id: string
          user_id: string
          category_id: string
        }
        Update: {
          organization_id?: string
          user_id?: string
          category_id?: string
        }
        Relationships: []
      }
      member_storages: {
        Row: {
          organization_id: string
          user_id: string
          storage_id: string
        }
        Insert: {
          organization_id: string
          user_id: string
          storage_id: string
        }
        Update: {
          organization_id?: string
          user_id?: string
          storage_id?: string
        }
        Relationships: []
      }
      department_requests: {
        Row: {
          id: string
          organization_id: string
          department_id: string
          article_id: string | null
          recipe_id: string | null
          quantity: number
          submitted_quantity: number | null
          current_stock: number | null
          status: string
          created_by: string | null
          submitted_at: string | null
          ordered_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          organization_id: string
          department_id: string
          article_id?: string | null
          recipe_id?: string | null
          quantity: number
          submitted_quantity?: number | null
          current_stock?: number | null
          status?: string
          created_by?: string | null
          submitted_at?: string | null
          ordered_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          organization_id?: string
          department_id?: string
          article_id?: string | null
          recipe_id?: string | null
          quantity?: number
          submitted_quantity?: number | null
          current_stock?: number | null
          status?: string
          created_by?: string | null
          submitted_at?: string | null
          ordered_at?: string | null
          created_at?: string
        }
        Relationships: []
      }
      department_storages: {
        Row: {
          organization_id: string
          department_id: string
          storage_id: string
        }
        Insert: {
          organization_id: string
          department_id: string
          storage_id: string
        }
        Update: {
          organization_id?: string
          department_id?: string
          storage_id?: string
        }
        Relationships: []
      }
      department_request_lines: {
        Row: {
          request_id: string
          article_id: string
          quantity: number
          cleared_quantity: number
        }
        Insert: {
          request_id: string
          article_id: string
          quantity: number
          cleared_quantity?: number
        }
        Update: {
          request_id?: string
          article_id?: string
          quantity?: number
          cleared_quantity?: number
        }
        Relationships: []
      }
      department_request_reviews: {
        Row: {
          request_id: string
          article_id: string
          need_quantity: number
          approved_quantity: number
          reviewed_by: string | null
          reviewed_at: string
        }
        Insert: {
          request_id: string
          article_id: string
          need_quantity: number
          approved_quantity: number
          reviewed_by?: string | null
          reviewed_at?: string
        }
        Update: {
          request_id?: string
          article_id?: string
          need_quantity?: number
          approved_quantity?: number
          reviewed_by?: string | null
          reviewed_at?: string
        }
        Relationships: []
      }
      user_hidden_storages: {
        Row: {
          created_at: string
          storage_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          storage_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          storage_id?: string
          user_id?: string
        }
        Relationships: []
      }
      article_packagings: {
        Row: {
          organization_id: string
          article_id: string
          created_at: string
          package_size: number
          unit: string
        }
        Insert: {
          organization_id?: string
          article_id: string
          created_at?: string
          package_size?: number
          unit?: string
        }
        Update: {
          organization_id?: string
          article_id?: string
          created_at?: string
          package_size?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "article_packagings_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: true
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      article_shelf: {
        Row: {
          article_id: string
          organization_id: string
          position: string
          pack_name: string
          pack_size: number | null
          updated_at: string
        }
        Insert: {
          article_id: string
          organization_id?: string
          position?: string
          pack_name?: string
          pack_size?: number | null
          updated_at?: string
        }
        Update: {
          article_id?: string
          organization_id?: string
          position?: string
          pack_name?: string
          pack_size?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      inventory_counts: {
        Row: {
          organization_id: string
          storage_id: string
          article_id: string
          quantity: number
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          organization_id?: string
          storage_id: string
          article_id: string
          quantity: number
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          organization_id?: string
          storage_id?: string
          article_id?: string
          quantity?: number
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      inventories: {
        Row: {
          id: string
          organization_id: string
          storage_id: string | null
          storage_name: string
          category: string
          created_at: string
          created_by: string | null
          created_by_email: string
          lines: Json
        }
        Insert: {
          id?: string
          organization_id?: string
          storage_id?: string | null
          storage_name?: string
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_email?: string
          lines?: Json
        }
        Update: {
          id?: string
          organization_id?: string
          storage_id?: string | null
          storage_name?: string
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_email?: string
          lines?: Json
        }
        Relationships: []
      }
      sales_recipes: {
        Row: {
          organization_id: string
          article_id: string
          created_at: string
          factor: number
          id: string
          sales_name: string
          unit: string
        }
        Insert: {
          organization_id?: string
          article_id: string
          created_at?: string
          factor?: number
          id?: string
          sales_name: string
          unit?: string
        }
        Update: {
          organization_id?: string
          article_id?: string
          created_at?: string
          factor?: number
          id?: string
          sales_name?: string
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_recipes_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      article_recipes: {
        Row: {
          organization_id: string
          created_at: string
          id: string
          ingredient_article_id: string
          parent_article_id: string
          quantity: number
        }
        Insert: {
          organization_id?: string
          created_at?: string
          id?: string
          ingredient_article_id: string
          parent_article_id: string
          quantity?: number
        }
        Update: {
          organization_id?: string
          created_at?: string
          id?: string
          ingredient_article_id?: string
          parent_article_id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "article_recipes_ingredient_article_id_fkey"
            columns: ["ingredient_article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "article_recipes_parent_article_id_fkey"
            columns: ["parent_article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      articles: {
        Row: {
          organization_id: string
          storage_id: string | null
          category: string
          created_at: string
          id: string
          name: string
          note: string
          sort_order: number
          storage_sort_order: number
          storage_type: string
          supplier_article_name: string
          supplier_id: string | null
          target_stock: number
          unit: string
        }
        Insert: {
          organization_id?: string
          storage_id?: string | null
          category?: string
          created_at?: string
          id?: string
          name: string
          note?: string
          sort_order?: number
          storage_sort_order?: number
          storage_type?: string
          supplier_article_name?: string
          supplier_id?: string | null
          target_stock?: number
          unit?: string
        }
        Update: {
          organization_id?: string
          storage_id?: string | null
          category?: string
          created_at?: string
          id?: string
          name?: string
          note?: string
          sort_order?: number
          storage_sort_order?: number
          storage_type?: string
          supplier_article_name?: string
          supplier_id?: string | null
          target_stock?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "articles_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      email_templates: {
        Row: {
          organization_id: string
          body_template: string
          created_at: string
          id: string
          subject_template: string
          supplier_id: string | null
        }
        Insert: {
          organization_id?: string
          body_template?: string
          created_at?: string
          id?: string
          subject_template?: string
          supplier_id?: string | null
        }
        Update: {
          organization_id?: string
          body_template?: string
          created_at?: string
          id?: string
          subject_template?: string
          supplier_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_templates_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: true
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          organization_id: string
          article_id: string
          created_at: string
          current_stock: number
          id: string
          manual_order_qty: number | null
        }
        Insert: {
          organization_id?: string
          article_id: string
          created_at?: string
          current_stock?: number
          id?: string
          manual_order_qty?: number | null
        }
        Update: {
          organization_id?: string
          article_id?: string
          created_at?: string
          current_stock?: number
          id?: string
          manual_order_qty?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: true
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_orders: {
        Row: {
          organization_id: string
          user_id: string
          article_id: string
          created_at: string
          current_stock: number
          id: string
          manual_order_qty: number | null
        }
        Insert: {
          organization_id?: string
          user_id?: string
          article_id: string
          created_at?: string
          current_stock?: number
          id?: string
          manual_order_qty?: number | null
        }
        Update: {
          organization_id?: string
          user_id?: string
          article_id?: string
          created_at?: string
          current_stock?: number
          id?: string
          manual_order_qty?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "user_orders_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: false
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe_exclusions: {
        Row: {
          organization_id: string
          article_id: string
          created_at: string
        }
        Insert: {
          organization_id?: string
          article_id: string
          created_at?: string
        }
        Update: {
          organization_id?: string
          article_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_exclusions_article_id_fkey"
            columns: ["article_id"]
            isOneToOne: true
            referencedRelation: "articles"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_types: {
        Row: {
          organization_id: string
          category: string
          color_hue: number
          created_at: string
          id: string
          name: string
          sort_order: number
        }
        Insert: {
          organization_id?: string
          category?: string
          color_hue?: number
          created_at?: string
          id?: string
          name: string
          sort_order?: number
        }
        Update: {
          organization_id?: string
          category?: string
          color_hue?: number
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          organization_id: string
          category: string
          contact_method: string
          created_at: string
          email: string
          id: string
          name: string
          phone: string
          sort_order: number
        }
        Insert: {
          organization_id?: string
          category?: string
          contact_method?: string
          created_at?: string
          email?: string
          id?: string
          name: string
          phone?: string
          sort_order?: number
        }
        Update: {
          organization_id?: string
          category?: string
          contact_method?: string
          created_at?: string
          email?: string
          id?: string
          name?: string
          phone?: string
          sort_order?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      member_directory: {
        Args: { org: string }
        Returns: { user_id: string; email: string; last_sign_in_at: string | null }[]
      }
      add_member_by_email: {
        Args: { org: string; member_email: string }
        Returns: string
      }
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
  public: {
    Enums: {},
  },
} as const
