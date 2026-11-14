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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      articles: {
        Row: {
          body_en: string | null
          body_es: string | null
          body_pt: string | null
          error_msg: string | null
          fetched_at: number
          guid: string
          id: number
          image_path: string | null
          image_url: string | null
          published_at: number | null
          source_id: number
          status: string
          summary_en: string | null
          summary_es: string
          summary_pt: string | null
          title_en: string | null
          title_es: string
          title_orig: string | null
          title_pt: string | null
          updated_at: number | null
          url: string
          url_hash: string
        }
        Insert: {
          body_en?: string | null
          body_es?: string | null
          body_pt?: string | null
          error_msg?: string | null
          fetched_at?: number
          guid: string
          id?: number
          image_path?: string | null
          image_url?: string | null
          published_at?: number | null
          source_id: number
          status?: string
          summary_en?: string | null
          summary_es?: string
          summary_pt?: string | null
          title_en?: string | null
          title_es: string
          title_orig?: string | null
          title_pt?: string | null
          updated_at?: number | null
          url: string
          url_hash: string
        }
        Update: {
          body_en?: string | null
          body_es?: string | null
          body_pt?: string | null
          error_msg?: string | null
          fetched_at?: number
          guid?: string
          id?: number
          image_path?: string | null
          image_url?: string | null
          published_at?: number | null
          source_id?: number
          status?: string
          summary_en?: string | null
          summary_es?: string
          summary_pt?: string | null
          title_en?: string | null
          title_es?: string
          title_orig?: string | null
          title_pt?: string | null
          updated_at?: number | null
          url?: string
          url_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "articles_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          about: string | null
          business_model: string | null
          canonical_id: number | null
          hq: string | null
          id: number
          name: string
          priority: string | null
          region: string | null
          slug: string
          status_label: string | null
          verification: string | null
          website: string | null
        }
        Insert: {
          about?: string | null
          business_model?: string | null
          canonical_id?: number | null
          hq?: string | null
          id?: number
          name: string
          priority?: string | null
          region?: string | null
          slug: string
          status_label?: string | null
          verification?: string | null
          website?: string | null
        }
        Update: {
          about?: string | null
          business_model?: string | null
          canonical_id?: number | null
          hq?: string | null
          id?: number
          name?: string
          priority?: string | null
          region?: string | null
          slug?: string
          status_label?: string | null
          verification?: string | null
          website?: string | null
        }
        Relationships: []
      }
      company_aliases: {
        Row: {
          alias_name: string
          company_id: number
          id: number
        }
        Insert: {
          alias_name: string
          company_id: number
          id?: number
        }
        Update: {
          alias_name?: string
          company_id?: number
          id?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_aliases_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      errors: {
        Row: {
          created_at: number
          detail: string
          id: number
          scope: string
          source_id: number | null
        }
        Insert: {
          created_at?: number
          detail: string
          id?: number
          scope: string
          source_id?: number | null
        }
        Update: {
          created_at?: number
          detail?: string
          id?: number
          scope?: string
          source_id?: number | null
        }
        Relationships: []
      }
      partner_messages: {
        Row: {
          company: string | null
          created_at: number
          email: string
          id: number
          message: string
          name: string
        }
        Insert: {
          company?: string | null
          created_at?: number
          email: string
          id?: number
          message: string
          name: string
        }
        Update: {
          company?: string | null
          created_at?: number
          email?: string
          id?: number
          message?: string
          name?: string
        }
        Relationships: []
      }
      people: {
        Row: {
          company: string | null
          id: number
          name: string
          role: string | null
          slug: string
        }
        Insert: {
          company?: string | null
          id?: number
          name: string
          role?: string | null
          slug: string
        }
        Update: {
          company?: string | null
          id?: number
          name?: string
          role?: string | null
          slug?: string
        }
        Relationships: []
      }
      portal_admin_emails: {
        Row: {
          email: string
        }
        Insert: {
          email: string
        }
        Update: {
          email?: string
        }
        Relationships: []
      }
      portal_ingestion_state: {
        Row: {
          id: number
          locked_until: string | null
        }
        Insert: {
          id?: number
          locked_until?: string | null
        }
        Update: {
          id?: number
          locked_until?: string | null
        }
        Relationships: []
      }
      rankings: {
        Row: {
          companies_count: number | null
          criterion: string
          date_label: string
          edition: string | null
          entity: string
          id: number
          news_keyword: string
          period: string | null
          position: number
          scope: string
          source_name: string
          title: string
        }
        Insert: {
          companies_count?: number | null
          criterion: string
          date_label: string
          edition?: string | null
          entity: string
          id?: number
          news_keyword: string
          period?: string | null
          position: number
          scope?: string
          source_name: string
          title: string
        }
        Update: {
          companies_count?: number | null
          criterion?: string
          date_label?: string
          edition?: string | null
          entity?: string
          id?: number
          news_keyword?: string
          period?: string | null
          position?: number
          scope?: string
          source_name?: string
          title?: string
        }
        Relationships: []
      }
      sources: {
        Row: {
          active: number
          created_at: number
          id: number
          name: string
          url: string
        }
        Insert: {
          active?: number
          created_at?: number
          id?: number
          name: string
          url: string
        }
        Update: {
          active?: number
          created_at?: number
          id?: number
          name?: string
          url?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_portal_ingestion: { Args: never; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      release_portal_ingestion: { Args: never; Returns: undefined }
    }
    Enums: {
      app_role: "admin"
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
    Enums: {
      app_role: ["admin"],
    },
  },
} as const
