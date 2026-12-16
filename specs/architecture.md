# Architecture and implementation plan

## Implementation notes

The running app uses server routes and 10-second public polling. Citizen submissions currently have no reporter identity because anonymous authentication is disabled in the configured project. Public routes project safe fields and round coordinates; private originals are published only as separately approved copies after officer inspection.

The create RPC is applied. Transactional linking and officer workflow RPCs are prepared in migrations 0004 and 0005 but have not been applied. Without them, linking retains the independent review ticket and officer actions use conditional writes with a prior audit record. The fallback is not atomic across rows. No officer account was provisioned for verification. See progress.md for observed results.

## Decisions

- Single Next.js App Router TypeScript application, server routes and UI in the same deployment; React client components only where needed (map, camera, GPS, voice). Tailwind, small set of shadcn/ui components, Lucide. Recharts optional.
- Supabase Postgres, Auth, Storage and Realtime. Anonymous-auth citizen submissions if available; authenticated officer with ward-scoped role provisioned by a trusted admin. Public read-only sanitized view; no open writes. Supabase server/service credentials never exposed.
- Gemini API: choose an eligible current multimodal model from the actual account. Set model ID in environment and use structured output when supported; validate against a strict schema. No dependency on an exact model version. Do not send raw EXIF or citizen identifiers to external services.
- Leaflet dynamically loaded client side with OpenStreetMap tiles, attribution and compliant low-volume usage. No bulk prefetch. List fallback if tiles unavailable.
- ExifReader (original bytes before transcoding); deterministic server-side SHA-256 and perceptual hash from normalized decoded pixels. Select a lightweight compatible image decoder/hash library during T0, verify deployment runtime. Vitest.
- Browser Speech Recognition (where available, user-selected locale, microphone permission); always provide typed input. Browser capture hint is not guaranteed fresh capture. Visual notes in local language remain intact.
- Vercel free deployment only if account/project eligible, otherwise local demo and optional recording. Avoid paid reverse-image search/embedding services; verify quotas before making API calls.

## Runtime flow

Citizen device (photo, GPS, note)
  → validated Next.js submission route (use anonymous identity when enabled; otherwise store no reporter ID)
  → validate file and coordinates, extract EXIF, hash image, store private original
  → classify with Gemini (sanitized resized image + note), validate response
  → find active nearby candidates + candidate comparison
  → atomic merge/new/provisional-ticket transaction
  → priority and evidence flags, ticket receipt
  → Supabase realtime or bounded refresh
  → public sanitized map + officer queue
  → authorized review/status/repair endpoint → history + closure

A single submission may produce both a visible critical ticket and an evidence-review flag. These are independent.

## Screens and information architecture

| Route | Minimum working UI |
|---|---|
| / | Simple choose report/view map/officer sign-in |
| /report | Capture/upload, GPS or manual pin, accuracy/permission status, Unicode note, voice fallback, submit |
| /report result | Real ticket ID, merge/new/review reason, classification, risk warnings, next action |
| /map | Interactive map, accessible list, active/closed filters, color + labels, counts, last refresh |
| /tickets/[id] | Public safe summary/status/timeline + approved before/after photos |
| /officer | Authentication, ward-specific priority queue, SLA countdown/overdue, review flags |
| /officer/tickets/[id] | Evidence, matching rationale, status workflow, repair upload and review decisions |

Prefer direct functional screens over a decorative landing page. Use neutral background, navy type, teal/emerald resolution, amber review, red critical, consistent spacing, accessible contrast. Mobile report first; dashboard optimized for desktop but usable on mobile.

## API contracts (proposed, not code)

| Request | Inputs | Result / errors |
|---|---|---|
| POST /api/reports | multipart image, lat/lng, accuracy metres (nullable), source device/manual, note, locale, client request UUID | status 201 new/linked or 202 review, reportId, ticketId, decision, reason codes, classification status, severity, integrity flags; 400/413 invalid, 401 auth, 429 rate limit, 503 retryable storage/database fault |
| GET /api/tickets | bbox/filter/status, bounded page size | sanitized ticket summaries with count, coordinates, severity, status and approved media; never raw report metadata |
| GET /api/tickets/:id | ticket ID | sanitized detail or 404 |
| GET /api/officer/tickets | status/filter, page | authorized ward-specific queue and SLA targets |
| POST /api/officer/tickets/:id/status | target status, reason, expected version | updated row + event; 403 unauthorized/outside ward, 409 stale/illegal transition or missing closure evidence |
| POST /api/officer/reports/:id/review | confirm/dismiss flag, merge/reassign/keep separate action and reason, authorized target ID/version | committed decision; counts recomputed; audit event |
| POST /api/officer/tickets/:id/repair | new image, GPS/source/accuracy, preceding ticket version, notes | evidence checks, eligible/review-required status; does not itself falsely certify repair |

All officer write routes validate identity and ward scope. Citizen reports go through the validated server endpoint; the client never writes tables or storage directly. Use anonymous auth when the project setting permits. If it is disabled, accept a report without reporter_id, validate and rate-limit it, and deduplicate retries using the globally unique request UUID. Treat user data as untrusted (including prompt injection in note/image); do not permit tools or side effects from model content. Response errors are actionable, no secrets/stack traces. Generate timestamps server-side, display IST for demo, store UTC. Public routes return explicitly selected columns. Do not expose unreviewed media in public buckets.

## Classifier contract

Input: one sanitized image, original Unicode note, locale; no reporter ID or raw GPS. Output: category enum; severity enum critical/high/medium/low/uncertain; hazard indicators from an allowlist; short localized or normalized description; observable cues (object/scene/landmark); confidence band high/medium/low (not calibrated probability); uncertainty reason; normalized semantic tags. Model descriptions and similarity evidence are suggestions, not independent verified facts. Validate enums, lengths and fields. Never accept AI-provided ticket IDs/status/actions. If invalid/timeout/quota, save provisional other/uncertain using user-selected category if present, keep hazard report visible, ask for manual review, and show failure reason.

Candidate comparison input: bounded candidate IDs assigned by server, sanitized representative images and notes, object/landmark evidence. Strict output: same/different/uncertain, rationale, distinct-object and shared-landmark cues. IDs outside candidate set rejected. Use server thresholds and review ambiguous matches (algorithms.md). Never send originals with metadata.

## Failure and performance

Proposed limits: JPEG/PNG/WebP up to 5 MB, reject undecodable/unsupported files; transcode for AI to roughly 768–1024 px long side and target <=300 KB where reasonable; preserve privately original solely for evidence. Check MIME, signature, dimensions and pixel count, cap processing resources. Location must be finite and valid. Note <= 500 Unicode characters; preserve script. Rate-limit by authenticated session and server protections; no unlimited endpoint.

Cap comparisons at 3; preferably batch them into one additional multimodal request if supported, otherwise compare individually within remaining bounded time. Set a ~15-second per-submission AI time budget; on timeout create a visible provisional ticket rather than spinning or inventing output. Show user upload/analysis phases; measure latency on actual device. Record timing and provider error reason without sensitive content. Use a bounded refresh (e.g., 10 seconds) if Realtime is unavailable. Cache/reuse already validated classifier result only for exact retry; never count retries as new reports. Avoid background jobs unless necessary; document actual runtime timeouts.

If uploads partially fail, clean orphan media or show retryable state. If DB unavailable, do not return a successful receipt; preserve local form where feasible. A manual classification should be clearly marked. No fake API responses in the live demo. Clearly label optional seed records.
