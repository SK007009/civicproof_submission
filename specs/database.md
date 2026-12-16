# Database design

## Implemented scope

The migrations in supabase/migrations are the executable schema. The configured project has 0001–0003 applied; 0004–0005 remain unapplied at the owner's request. The entity table below describes the original design. In the implementation, integrity flags and match reasons are stored on reports and decisions are recorded in ticket events, rather than in separate evidence_flags and match_decisions tables. The base schema stores repair media and links it through audit events; 0005 adds the repairs table and backfills those links.

The base create RPC is transactional. Linking needs 0004; officer workflow transactions need 0005. The server uses guarded fallback writes and prior audit intent when officer RPCs are unavailable. Those writes are not atomic across rows. Citizen reports currently have no reporter identity because anonymous auth was disabled.

## Original design

Postgres via Supabase. Use UUID identifiers, timestamptz, constrained enums/checks, foreign keys, unique request IDs. Implement migrations during the official build window. Ward can be one configured demo ward initially, with all demo data explicitly in that ward. In an existing Supabase project, prefix CivicProof tables with `civicproof_` and use a `civicproof-` private Storage bucket name to avoid collisions with unrelated project data. Server queries must use these names.

| Entity | Proposed fields and constraints |
|---|---|
| civicproof_profiles | auth user ID PK, ward ID nullable, role citizen/officer/admin; role never writable by client; no unnecessary PII |
| civicproof_wards | id PK, name, optional boundary/configured area; demo ward clearly labelled |
| civicproof_tickets | id PK, ward_id FK, category, severity, possible_critical boolean, lat/lng, representative_report_id nullable, status, match_review_state, created_at, updated_at, sla_due_at, resolved_at nullable, version integer; canonical issue coordinates, not latest reporter location |
| civicproof_reports | id PK, reporter_id nullable FK when provider anonymous sign-in is unavailable, globally unique request_id, ticket_id FK, note_original, locale, normalized_summary, submitted_lat/lng, accuracy_m nullable, location_source, classifier_status, confidence_band, selected_category, inferred_category/severity, reason_codes, visual_tags, matching_decision, matching_rationale, created_at |
| civicproof_media | id PK, report_id nullable FK, repair_id nullable FK (exactly one), private_storage_key unique, MIME, byte size, sha256, hash_64bit hex or equivalent, EXIF fields nullable, metadata_state, redacted_public_key nullable, public_approved boolean false; original object paths not exposed |
| evidence_flags | id PK, report_id or repair_id (exactly one), reason_code, signal_strength informational/review/high, evidence reference, state open/dismissed/confirmed_abuse, reviewer_id, review_reason, reviewed_at; confirmed abuse requires explicit authorized decision |
| civicproof_ticket_events | id PK, ticket_id FK, actor_id nullable, event_type, previous_state/new_state, reason, version, created_at; append-only audit; public history sanitized |
| repairs | id PK, ticket_id FK, officer_id FK, captured_at_claimed nullable, submitted_at server time, lat/lng, accuracy, location_source, check_status eligible/review_required/rejected, comparison_reason, officer_review_reason, approved_at nullable |
| match_decisions | id PK, report_id FK, candidate_ticket_id nullable, distance_m, similarity signals, score, decision merge/new/review/reassign, reasons, decided_by (system/officer), created_at; append-only |

Derive report counts from linked reports with genuine request IDs (or maintain in transaction and reconcile); count all linked reports, not only trusted ones. Show separate confirmed-abuse count where implemented. No popularity boost from flagged/confirmed abusive inputs where S3 is enabled. A critical ticket must not disappear due to review or score. A representative image should not be a known unrelated reuse.

## Indexes / invariants

- Index reports.ticket_id, reports.reporter_id/request_id, media.sha256, tickets.ward_id/status/category, tickets priority fields and SLA; use bounding box + Haversine in the small MVP. Hash scan bounded for demo, report search coverage; scale later with geospatial index/PostGIS and hash indexing.
- Only active tickets are auto-match candidates; resolved ticket recurrence is a new ticket unless officer explicitly links history.
- Serialize final match/create within ward (transaction/advisory lock or equivalent) to avoid concurrent duplicate creation. Re-evaluate candidate set under lock; never hold DB lock while waiting for external AI. If candidate snapshot changed and evidence is absent, create review-required provisional ticket rather than unsafe auto-merge. Idempotency key prevents retry increments.
- Officer merge/reassign/undo records a new match decision, updates links and counts atomically. Retain all original evidence and close/archive superseded empty ticket with audit/redirect rather than losing history.
- Hazard upgrades update severity/possible_critical and SLA conservatively (earliest of existing and new severity deadline), not reset on ordinary new reports. Explicit authorized changes with reason; preserve previous state in event.
- A resolved ticket requires at least one approved after photo plus original before image; S1 adds stronger eligibility/review checks. Before and after public versions separately approved or redacted. If approval is unavailable, show placeholders with reasons, not private originals.

## Access matrix

| Actor | Read | Write |
|---|---|---|
| Public | safe public ticket projection and reviewed media; no auth IDs, exact reporter GPS, raw notes/EXIF or private keys | none |
| Citizen | public view and report receipt/status | report through validated server endpoint; store reporter_id only when an authenticated identity exists; never allow direct table writes or ticket priority/role edits |
| Ward officer | authorized ticket/report/evidence/history for own ward | review, status, approved images and repairs via server routes |
| Trusted admin | authorized administrative scope | provision role/ward outside public client |

Enable RLS on tables; explicit policies, secure private object buckets and scoped signed URLs; do not allow arbitrary client writes bypassing server logic. If a service role performs writes it bypasses RLS, so server authorization is mandatory for every call. Publish safe views/RPC results with appropriate grants/security semantics; test anonymous and cross-ward access. Realtime only on public-safe data or authorized channels; otherwise refresh sanitized endpoints.

## Retention and demo data

Obtain permission for photo/location; no face/plate publication without redaction/review. Separate demo fixtures from real data with explicit labels, use synthetic/consented/licensed content. Do not collect phone, government ID or unrelated metadata. Purge temporary demo originals after event if not needed. Keep keys in local environment/server secret manager; .env.example contains names only.
