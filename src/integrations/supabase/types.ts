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
  public: {
    Tables: {
      addresses: {
        Row: {
          city: string
          country: string
          customer_id: string
          id: string
          postal_code: string
          province: string
          street: string
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          city: string
          country?: string
          customer_id: string
          id?: string
          postal_code: string
          province: string
          street: string
          unit?: string | null
        }
        Update: {
          city?: string
          country?: string
          customer_id?: string
          id?: string
          postal_code?: string
          province?: string
          street?: string
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "addresses_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      authorized_admins: {
        Row: {
          email: string
        }
        ComputedFields: never
        Insert: {
          email: string
        }
        Update: {
          email?: string
        }
        Relationships: []
      }
      checkout_session_items: {
        Row: {
          description: string
          external_product_id: string
          external_variant_id: string | null
          id: string
          image_url: string | null
          name: string
          quantity: number
          session_id: string
          unit_price_minor: number
          variation_name: string | null
        }
        ComputedFields: never
        Insert: {
          description?: string
          external_product_id: string
          external_variant_id?: string | null
          id?: string
          image_url?: string | null
          name: string
          quantity: number
          session_id: string
          unit_price_minor: number
          variation_name?: string | null
        }
        Update: {
          description?: string
          external_product_id?: string
          external_variant_id?: string | null
          id?: string
          image_url?: string | null
          name?: string
          quantity?: number
          session_id?: string
          unit_price_minor?: number
          variation_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkout_session_items_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "checkout_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_sessions: {
        Row: {
          created_at: string
          currency: string
          expires_at: string
          id: string
          request_id: string
          status: string
          store_domain: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          expires_at: string
          id?: string
          request_id: string
          status?: string
          store_domain: string
        }
        Update: {
          created_at?: string
          currency?: string
          expires_at?: string
          id?: string
          request_id?: string
          status?: string
          store_domain?: string
        }
        Relationships: []
      }
      checkout_settings: {
        Row: {
          banner_active: boolean
          banner_size: string
          banner_url: string | null
          brand_name: string
          id: boolean
          logo_url: string | null
          store_domain: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banner_active?: boolean
          banner_size?: string
          banner_url?: string | null
          brand_name?: string
          id?: boolean
          logo_url?: string | null
          store_domain?: string
          updated_at?: string
        }
        Update: {
          banner_active?: boolean
          banner_size?: string
          banner_url?: string | null
          brand_name?: string
          id?: boolean
          logo_url?: string | null
          store_domain?: string
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          created_at: string
          email: string
          first_name: string
          id: string
          last_name: string
          phone: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          first_name: string
          id?: string
          last_name: string
          phone?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          phone?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      order_history: {
        Row: {
          created_at: string
          id: string
          order_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          order_id: string
          status: string
        }
        Update: {
          created_at?: string
          id?: string
          order_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          name: string
          order_id: string
          product_id: string
          quantity: number
          unit_price_minor: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          order_id: string
          product_id: string
          quantity: number
          unit_price_minor: number
        }
        Update: {
          id?: string
          name?: string
          order_id?: string
          product_id?: string
          quantity?: number
          unit_price_minor?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address_id: string
          created_at: string
          currency: string
          customer_id: string
          delivery_status: string
          discount_minor: number
          id: string
          idempotency_key: string
          number: number
          payment_status: string
          shipping_method_id: string
          shipping_minor: number
          subtotal_minor: number
          total_minor: number
          tracking_token: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address_id: string
          created_at?: string
          currency?: string
          customer_id: string
          delivery_status?: string
          discount_minor?: number
          id?: string
          idempotency_key: string
          number?: never
          payment_status?: string
          shipping_method_id: string
          shipping_minor: number
          subtotal_minor: number
          total_minor: number
          tracking_token?: string
          user_id?: string | null
        }
        Update: {
          address_id?: string
          created_at?: string
          currency?: string
          customer_id?: string
          delivery_status?: string
          discount_minor?: number
          id?: string
          idempotency_key?: string
          number?: never
          payment_status?: string
          shipping_method_id?: string
          shipping_minor?: number
          subtotal_minor?: number
          total_minor?: number
          tracking_token?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_address_id_fkey"
            columns: ["address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_shipping_method_id_fkey"
            columns: ["shipping_method_id"]
            isOneToOne: false
            referencedRelation: "shipping_methods"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_gateway_configs: {
        Row: {
          adapter_key: string
          configured_fields: string[]
          created_at: string
          credentials_ciphertext: string | null
          credentials_iv: string | null
          environment: string
          id: string
          is_active: boolean
          is_primary: boolean
          key_version: string | null
          name: string
          updated_at: string
          webhook_verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          adapter_key: string
          configured_fields?: string[]
          created_at?: string
          credentials_ciphertext?: string | null
          credentials_iv?: string | null
          environment?: string
          id?: string
          is_active?: boolean
          is_primary?: boolean
          key_version?: string | null
          name: string
          updated_at?: string
          webhook_verified_at?: string | null
        }
        Update: {
          adapter_key?: string
          configured_fields?: string[]
          created_at?: string
          credentials_ciphertext?: string | null
          credentials_iv?: string | null
          environment?: string
          id?: string
          is_active?: boolean
          is_primary?: boolean
          key_version?: string | null
          name?: string
          updated_at?: string
          webhook_verified_at?: string | null
        }
        Relationships: []
      }
      payment_integrations: {
        Row: {
          active: boolean
          environment: string
          id: boolean
          provider: string | null
          public_key: string | null
          secret_configured: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          environment?: string
          id?: boolean
          provider?: string | null
          public_key?: string | null
          secret_configured?: boolean
          updated_at?: string
        }
        Update: {
          active?: boolean
          environment?: string
          id?: boolean
          provider?: string | null
          public_key?: string | null
          secret_configured?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      payment_webhook_events: {
        Row: {
          event_id: string
          gateway_config_id: string
          id: string
          processed_at: string
        }
        ComputedFields: never
        Insert: {
          event_id: string
          gateway_config_id: string
          id?: string
          processed_at?: string
        }
        Update: {
          event_id?: string
          gateway_config_id?: string
          id?: string
          processed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_webhook_events_gateway_config_id_fkey"
            columns: ["gateway_config_id"]
            isOneToOne: false
            referencedRelation: "payment_gateway_configs"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_minor: number
          created_at: string
          id: string
          order_id: string
          provider: string
          provider_transaction_id: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          created_at?: string
          id?: string
          order_id: string
          provider: string
          provider_transaction_id?: string | null
          status: string
        }
        Update: {
          amount_minor?: number
          created_at?: string
          id?: string
          order_id?: string
          provider?: string
          provider_transaction_id?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          created_at: string
          description: string
          id: string
          image_url: string | null
          name: string
          price_minor: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          name: string
          price_minor: number
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          name?: string
          price_minor?: number
        }
        Relationships: []
      }
      shipping_methods: {
        Row: {
          active: boolean
          id: string
          max_days: number
          min_days: number
          name: string
          price_minor: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          id: string
          max_days: number
          min_days: number
          name: string
          price_minor?: number | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          id?: string
          max_days?: number
          min_days?: number
          name?: string
          price_minor?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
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
      admin_statistics: { Args: Record<PropertyKey, never>; Returns: Json }
      create_store_checkout_session: {
        Args: {
          _expires_at: string
          _items: Json
          _request_id: string
          _store_domain: string
        }
        Returns: string
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      update_delivery: {
        Args: { _order_id: string; _status: string }
        Returns: undefined
      }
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
