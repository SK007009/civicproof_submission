type Table<Row extends Record<string, unknown>> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};

type Ward = { id: string; name: string; created_at: string };
type Profile = { user_id: string; role: "citizen" | "officer" | "admin"; ward_id: string | null; created_at: string };
type Ticket = {
  id: string; ward_id: string; category: string; severity: string; possible_critical: boolean;
  latitude: number; longitude: number; status: string; sla_due_at: string; resolved_at: string | null;
  version: number; created_at: string; updated_at: string; redirect_ticket_id: string | null;
};
type Report = {
  id: string; reporter_id: string | null; request_id: string; ticket_id: string; original_note: string;
  locale: string | null; submitted_latitude: number; submitted_longitude: number; accuracy_m: number | null;
  location_source: string; selected_category: string | null; inferred_category: string; inferred_severity: string;
  classifier_status: string; confidence_band: string | null; normalized_summary: string | null;
  classification_reason: string | null; reason_codes: string[]; visual_tags: string[]; created_at: string;
};
type Media = {
  id: string; report_id: string | null; storage_key: string; mime_type: string; byte_size: number; sha256: string;
  perceptual_hash: string | null; exif_gps_latitude: number | null; exif_gps_longitude: number | null;
  exif_captured_at: string | null; public_storage_key: string | null; public_approved: boolean; created_at: string;
};
type Event = {
  id: string; ticket_id: string; actor_id: string | null; event_type: string; reason: string | null;
  previous_state: unknown; new_state: unknown; created_at: string;
};
type Repair = { id: string; ticket_id: string; media_id: string; officer_id: string; note: string; created_at: string };

export type Database = {
  public: {
    Tables: {
      civicproof_wards: Table<Ward>;
      civicproof_profiles: Table<Profile>;
      civicproof_tickets: Table<Ticket>;
      civicproof_reports: Table<Report>;
      civicproof_media: Table<Media>;
      civicproof_ticket_events: Table<Event>;
      civicproof_repairs: Table<Repair>;
    };
    Views: Record<string, never>;
    Functions: {
      civicproof_create_citizen_report: { Args: { p_reporter: string; p_payload: Record<string, unknown> }; Returns: Array<{ report_id: string; ticket_id: string; already_reported: boolean }> };
      civicproof_claim_officer: { Args: { p_user: string; p_ward: string }; Returns: undefined };
      civicproof_create_report: {
        Args: {
          p_request_id: string; p_ward_id: string; p_category: string; p_severity: string;
          p_possible_critical: boolean; p_latitude: number; p_longitude: number; p_location_source: string;
          p_accuracy_m: number | null; p_original_note: string; p_locale: string; p_selected_category: string | null;
          p_classifier_status: string; p_confidence_band: string | null; p_normalized_summary: string | null;
          p_classification_reason: string; p_reason_codes: string[]; p_visual_tags: string[];
          p_storage_key: string; p_mime_type: string; p_byte_size: number; p_sha256: string;
        };
        Returns: Array<{ report_id: string; ticket_id: string; already_reported: boolean }>;
      };
      civicproof_link_report: {
        Args: { p_report_id: string; p_target_ticket_id: string; p_expected_version: number; p_score: number; p_reason: string };
        Returns: string;
      };
      civicproof_officer_transition: { Args: { p_actor: string; p_ticket: string; p_version: number; p_status: string; p_reason: string }; Returns: number };
      civicproof_officer_add_repair: { Args: { p_actor: string; p_ticket: string; p_media: string; p_note: string }; Returns: string };
      civicproof_officer_approve_media: { Args: { p_actor: string; p_ticket: string; p_media: string; p_public_key: string; p_reason: string }; Returns: undefined };
      civicproof_officer_reassign: { Args: { p_actor: string; p_report: string; p_target: string; p_version: number; p_reason: string }; Returns: undefined };
      civicproof_officer_review_flag: { Args: { p_actor: string; p_report: string; p_code: string; p_decision: string; p_reason: string }; Returns: undefined };
      civicproof_officer_keep_report: { Args: { p_actor: string; p_report: string; p_reason: string }; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
