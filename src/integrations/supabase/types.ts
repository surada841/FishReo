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
      auction_bids: {
        Row: {
          amount: number
          auction_id: string
          bidder_id: string
          bidder_name: string
          created_at: string
          id: string
        }
        Insert: {
          amount: number
          auction_id: string
          bidder_id: string
          bidder_name: string
          created_at?: string
          id?: string
        }
        Update: {
          amount?: number
          auction_id?: string
          bidder_id?: string
          bidder_name?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "auction_bids_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auction_bids_bidder_id_fkey"
            columns: ["bidder_id"]
            isOneToOne: false
            referencedRelation: "buyer_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "auction_bids_bidder_id_fkey"
            columns: ["bidder_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      auctions: {
        Row: {
          auction_name: string | null
          boat_user_id: string
          created_at: string
          description: string | null
          ends_at: string
          estimated_quantity_kg: number
          fish_name: string
          id: string
          minimum_bid_increment: number
          starting_price: number
          starts_at: string
          status: Database["public"]["Enums"]["auction_status"]
          winner_user_id: string | null
          winning_price: number | null
        }
        Insert: {
          auction_name?: string | null
          boat_user_id: string
          created_at?: string
          description?: string | null
          ends_at: string
          estimated_quantity_kg: number
          fish_name: string
          id?: string
          minimum_bid_increment: number
          starting_price: number
          starts_at?: string
          status?: Database["public"]["Enums"]["auction_status"]
          winner_user_id?: string | null
          winning_price?: number | null
        }
        Update: {
          auction_name?: string | null
          boat_user_id?: string
          created_at?: string
          description?: string | null
          ends_at?: string
          estimated_quantity_kg?: number
          fish_name?: string
          id?: string
          minimum_bid_increment?: number
          starting_price?: number
          starts_at?: string
          status?: Database["public"]["Enums"]["auction_status"]
          winner_user_id?: string | null
          winning_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "auctions_boat_user_id_fkey"
            columns: ["boat_user_id"]
            isOneToOne: false
            referencedRelation: "buyer_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "auctions_boat_user_id_fkey"
            columns: ["boat_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "auctions_winner_user_id_fkey"
            columns: ["winner_user_id"]
            isOneToOne: false
            referencedRelation: "buyer_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "auctions_winner_user_id_fkey"
            columns: ["winner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      direct_transactions: {
        Row: {
          base_price_per_kg: number
          created_at: string
          fish_name: string
          id: string
          owner_user_id: string
          total_kg: number
          transaction_name: string
        }
        Insert: {
          base_price_per_kg: number
          created_at?: string
          fish_name: string
          id?: string
          owner_user_id: string
          total_kg: number
          transaction_name: string
        }
        Update: {
          base_price_per_kg?: number
          created_at?: string
          fish_name?: string
          id?: string
          owner_user_id?: string
          total_kg?: number
          transaction_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "direct_transactions_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "buyer_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "direct_transactions_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      fishermen: {
        Row: {
          address: string | null
          auction_id: string | null
          catch_details: string | null
          created_at: string
          id: string
          kg_contributed: number | null
          mobile: string
          name: string
          notes: string | null
          owner_user_id: string
          transaction_id: string | null
        }
        Insert: {
          address?: string | null
          auction_id?: string | null
          catch_details?: string | null
          created_at?: string
          id?: string
          kg_contributed?: number | null
          mobile: string
          name: string
          notes?: string | null
          owner_user_id: string
          transaction_id?: string | null
        }
        Update: {
          address?: string | null
          auction_id?: string | null
          catch_details?: string | null
          created_at?: string
          id?: string
          kg_contributed?: number | null
          mobile?: string
          name?: string
          notes?: string | null
          owner_user_id?: string
          transaction_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fishermen_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fishermen_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "buyer_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fishermen_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fishermen_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "direct_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fishermen_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transaction_summary"
            referencedColumns: ["transaction_id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          id: string
          notes: string | null
          payment_mode: Database["public"]["Enums"]["payment_mode"]
          reference_number: string | null
          transaction_buyer_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_mode: Database["public"]["Enums"]["payment_mode"]
          reference_number?: string | null
          transaction_buyer_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          notes?: string | null
          payment_mode?: Database["public"]["Enums"]["payment_mode"]
          reference_number?: string | null
          transaction_buyer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_transaction_buyer_id_fkey"
            columns: ["transaction_buyer_id"]
            isOneToOne: false
            referencedRelation: "transaction_buyer_summary"
            referencedColumns: ["transaction_buyer_id"]
          },
          {
            foreignKeyName: "payments_transaction_buyer_id_fkey"
            columns: ["transaction_buyer_id"]
            isOneToOne: false
            referencedRelation: "transaction_buyers"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          address: string | null
          boat_license_number: string | null
          boat_name: string | null
          buyer_company_name: string | null
          buyer_name: string | null
          created_at: string
          display_name: string
          email: string
          mobile: string | null
          owner_name: string | null
          user_id: string
        }
        Insert: {
          address?: string | null
          boat_license_number?: string | null
          boat_name?: string | null
          buyer_company_name?: string | null
          buyer_name?: string | null
          created_at?: string
          display_name: string
          email: string
          mobile?: string | null
          owner_name?: string | null
          user_id: string
        }
        Update: {
          address?: string | null
          boat_license_number?: string | null
          boat_name?: string | null
          buyer_company_name?: string | null
          buyer_name?: string | null
          created_at?: string
          display_name?: string
          email?: string
          mobile?: string | null
          owner_name?: string | null
          user_id?: string
        }
        Relationships: []
      }
      transaction_buyers: {
        Row: {
          buyer_company_name: string
          buyer_name: string
          buyer_user_id: string | null
          created_at: string
          id: string
          mobile: string
          price_per_kg: number
          purchased_kg: number
          transaction_id: string
        }
        Insert: {
          buyer_company_name: string
          buyer_name: string
          buyer_user_id?: string | null
          created_at?: string
          id?: string
          mobile: string
          price_per_kg: number
          purchased_kg: number
          transaction_id: string
        }
        Update: {
          buyer_company_name?: string
          buyer_name?: string
          buyer_user_id?: string | null
          created_at?: string
          id?: string
          mobile?: string
          price_per_kg?: number
          purchased_kg?: number
          transaction_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transaction_buyers_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "buyer_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transaction_buyers_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transaction_buyers_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "direct_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_buyers_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transaction_summary"
            referencedColumns: ["transaction_id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["account_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          role: Database["public"]["Enums"]["account_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["account_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      buyer_directory: {
        Row: {
          buyer_company_name: string | null
          buyer_name: string | null
          mobile: string | null
          user_id: string | null
        }
        Relationships: []
      }
      transaction_buyer_summary: {
        Row: {
          buyer_company_name: string | null
          buyer_name: string | null
          buyer_user_id: string | null
          mobile: string | null
          outstanding_amount: number | null
          payment_status: string | null
          price_per_kg: number | null
          purchased_kg: number | null
          total_amount: number | null
          total_paid: number | null
          transaction_buyer_id: string | null
          transaction_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transaction_buyers_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "buyer_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transaction_buyers_buyer_user_id_fkey"
            columns: ["buyer_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "transaction_buyers_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "direct_transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transaction_buyers_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transaction_summary"
            referencedColumns: ["transaction_id"]
          },
        ]
      }
      transaction_summary: {
        Row: {
          base_price_per_kg: number | null
          created_at: string | null
          fish_name: string | null
          outstanding_amount: number | null
          owner_user_id: string | null
          payment_status: string | null
          remaining_kg: number | null
          sold_kg: number | null
          total_amount: number | null
          total_kg: number | null
          total_paid: number | null
          transaction_id: string | null
          transaction_name: string | null
        }
        Relationships: [
          {
            foreignKeyName: "direct_transactions_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "buyer_directory"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "direct_transactions_owner_user_id_fkey"
            columns: ["owner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
    }
    Functions: {
      cancel_fishreo_auction: {
        Args: { p_auction_id: string }
        Returns: undefined
      }
      confirm_fishreo_auction: {
        Args: { p_auction_id: string }
        Returns: {
          winner_name: string
          winner_user_id: string
          winning_price: number
        }[]
      }
      create_fishreo_auction: {
        Args: {
          p_auction_name: string
          p_description: string
          p_ends_at: string
          p_estimated_quantity_kg: number
          p_fish_name: string
          p_minimum_bid_increment: number
          p_publish: boolean
          p_starting_price: number
        }
        Returns: string
      }
      create_fishreo_transaction: {
        Args: {
          p_base_price_per_kg: number
          p_buyer_allocations: Json
          p_fish_name: string
          p_fishermen: Json
          p_total_kg: number
          p_transaction_name: string
        }
        Returns: string
      }
      has_bid_on_auction: {
        Args: { p_auction_id: string; p_user_id: string }
        Returns: boolean
      }
      has_transaction_access: {
        Args: { p_transaction_id: string; p_user_id: string }
        Returns: boolean
      }
      place_fishreo_bid: {
        Args: { p_amount: number; p_auction_id: string }
        Returns: {
          bid_id: string
          highest_amount: number
          highest_bidder_name: string
        }[]
      }
      record_fishreo_payment: {
        Args: {
          p_amount: number
          p_notes: string
          p_payment_mode: Database["public"]["Enums"]["payment_mode"]
          p_reference_number: string
          p_transaction_buyer_id: string
        }
        Returns: string
      }
    }
    Enums: {
      account_role: "boat" | "buyer"
      auction_status: "draft" | "active" | "completed" | "cancelled"
      payment_mode: "cash" | "upi" | "bank_transfer" | "other"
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
      account_role: ["boat", "buyer"],
      auction_status: ["draft", "active", "completed", "cancelled"],
      payment_mode: ["cash", "upi", "bank_transfer", "other"],
    },
  },
} as const
