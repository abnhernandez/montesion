import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type CampRegistrationRow = {
  id: string;
  ticket_id: string;
  qr_payload: string;
  status: "registered" | "checked_in";
  checked_in_at: string | null;
  checked_in_by: string | null;
  created_at: string;
  first_name: string;
  last_name: string;
  birth_date: string;
  age: number;
  is_minor: boolean;
  curp: string;
  gender: string;
  attendance_confirmation: "yes" | "no" | "maybe";
  needs_transport: boolean;
  interested_in_baptism: boolean;
  church_name: string;
  city: string;
  camp_role: "participant" | "leader" | "server" | "guest";
  has_allergies: boolean;
  allergies_details: string;
  email: string;
  phone: string;
  emergency_name: string;
  emergency_phone: string;
  emergency_relationship: string;
  emergency_address: string;
  guardian_name: string;
  guardian_relationship: string;
  guardian_curp: string;
  guardian_phone: string;
  guardian_email: string;
  guardian_signature_data_url: string;
  guardian_id_path: string | null;
  terms_accepted: boolean;
};

type CampTicketRow = {
  ticket_id: string;
  first_name: string;
  last_name: string;
  checked_in_at: string | null;
  is_minor: boolean;
  camp_role: CampRegistrationRow["camp_role"];
  created_at: string;
};

type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Database = {
  public: {
    Tables: {
      camp_registrations: {
        Row: CampRegistrationRow;
        Insert: Omit<CampRegistrationRow, "checked_in_at" | "checked_in_by">;
        Update: Partial<CampRegistrationRow>;
        Relationships: [];
      };
      audit_logs: {
        Row: {
          actor_id: string;
          action: string;
          entity: string;
          entity_id: string | null;
          before_state: Json | null;
          after_state: Json | null;
        };
        Insert: {
          actor_id: string;
          action: string;
          entity: string;
          entity_id: string | null;
          before_state: Json | null;
          after_state: Json | null;
        };
        Update: Partial<{
          actor_id: string;
          action: string;
          entity: string;
          entity_id: string | null;
          before_state: Json | null;
          after_state: Json | null;
        }>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      get_camp_ticket: {
        Args: { p_ticket_id: string };
        Returns: CampTicketRow[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

let publicClient: SupabaseClient<Database> | null = null;

export function getSupabasePublicClient() {
  if (publicClient) {
    return publicClient;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url) {
    throw new Error("Falta configurar NEXT_PUBLIC_SUPABASE_URL.");
  }

  if (!key) {
    throw new Error(
      "Falta configurar NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY o NEXT_PUBLIC_SUPABASE_ANON_KEY."
    );
  }

  publicClient = createClient<Database>(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return publicClient;
}
