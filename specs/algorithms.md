# Algorithm specifications

## Implementation status

The deterministic distance, priority, transition and match rules are implemented in src/lib/algorithms.ts. Image hashing and metadata checks are in src/lib/server/integrity.ts. The intake route bounds its internal evidence search and compares at most three candidates using Gemini. The classifier has a 12-second request timeout and falls back to review on failure.

Automatic linking requires usable device accuracy and the transactional function in migration 0004. The configured project does not have that migration, so an independent review ticket remains when linking is attempted. Officer workflow transactions require 0005; the server has a guarded but nontransactional fallback. No live distinct-angle merge or officer closure has been verified. S1 scene scoring and S2/S3 are deferred. See progress.md for test evidence.

These are proposed thresholds and testable heuristics, not municipal policy or empirically calibrated accuracy. Document any change in progress.md. AI supplies cues; deterministic logic enforces constraints, safety and audit. Explain every decision in plain words.

## A1 — Classify and safeguard (M2)

Normalize category taxonomy: pothole, garbage, waterlogging, streetlight, open_manhole, live_wire, other. Preserve original note; generate a short normalized summary and scene/object/landmark tags. Validate model response per architecture.md. Category compatibility is exact category initially, except officer-reviewed equivalents. Uncertain category cannot auto-merge.

Severity: critical/high/medium/low, or uncertain (review). Open manhole and exposed live wire are potential danger-to-life by category; any credible hazard indication from image, model or explicit user report sets possible_critical true pending review. The officer can dismiss that flag only with an audited reason. Do not require multiple reports or trustworthy EXIF for hazard priority. Present clear warning that the app does not dispatch emergency services.

## A2 — Civic Fusion Engine (M3)

1. Select active candidates in same ward inside a 50 m Haversine radius of issue anchor (latitude/longitude radians, Earth radius 6,371,000 m). Compute distance to canonical ticket location, not nearest report, to avoid chaining unrelated issues. Consider GPS accuracy: low-quality (>30 m or missing/manual) may require review; manual pins are user claims. At most three best candidates, ordered by category match, geographic closeness and recency. Log truncation.
2. Reject incompatible categories and strong cues of different objects/locations (two distinct potholes or a different side of roadway); never equate proximity with identity. Resolved complaints are excluded.
3. For compatible candidates, extract shared scene landmarks, visual/object structure and note meaning. Compare candidate representative image plus note to new report using Gemini pairwise structured output. Use independent normalized tags/text similarity (e.g., Jaccard of normalized tokens) as a supporting signal. Do not require exact textual language overlap. An identical image alone is not evidence of independent corroboration; integrity engine runs separately.
4. Express similarity as a transparent ordinal rule. Proposed components: distance closeness (1 minus distance/50, bounded); visual/scene match (same = 1, uncertain = 0.4, different = 0); normalized note/tag similarity [0,1]. Weight 0.25 distance, 0.50 visual/scene, 0.25 text/tag. If candidate image is unavailable, visual signal is unknown, not zero evidence of sameness; route plausible candidates to review. Use the score only to rank, not as probability.
5. Auto-link only when compatible category, valid location within 50 m with usable accuracy, strong shared visual/scene evidence, at least one supporting semantic cue, score >= 0.75, no contradiction and a unique best candidate (margin >= 0.10 over next viable candidate). A reused image with conflicting claimed location or suspected unrelated content goes to review, not auto-link. When image hash indicates reuse at same site, preserve flag, require review if this is the only matching evidence.
6. If plausible but insufficient evidence (score 0.45–0.75, tie, inaccurate location, conflicting metadata or uncertain classification), create visible provisional independent ticket + review candidate suggestions. Strong evidence of a different object or no plausible candidate creates new ticket. If classifier fails but user explicitly reports a hazard, retain critical review ticket. Do not silently drop an ambiguous report.
7. Atomically link/create, update count and priority, append match rationale and show outcome. Officer can merge/reassign/undo with audit. Preserve all evidence and link history.

**Demo tuning:** use distinct photos of the same scene, plus distinct nearby issues of the same category. Test edge distance just below and above 50 m. A full 25-report replay is desirable; if quotas limit AI testing, distinguish live fresh pairwise matches from a clearly labelled deterministic fixture replay. Never claim all 25 real uploads succeeded unless observed. Expect cross-angle ambiguity and explicitly measure false merges/missed matches.

## A3 — Evidence Integrity Engine (M4)

Extract metadata from original before resizing. Validate decoded image; compute SHA-256 of original bytes for exact reuse. Compute a documented 64-bit perceptual image hash (pHash preferred: downsample grayscale, DCT and low-frequency threshold; equivalent tested implementation acceptable). Store fixed-width representation. Hamming distance = number of differing bits.

Proposed signals:
- EXACT_REUSE: SHA-256 matches earlier independent report; flag for check (could be legitimate same photo).
- NEAR_REUSE: pHash Hamming distance <= 8 of 64 against prior image; flag high review if locations inconsistent; same-image transformations may match; different angles are not reliably matched by hash. Validate threshold on fixtures.
- EXIF_ABSENT: no useful EXIF fields; informational/review, not proof.
- EXIF_GPS_MISMATCH: image GPS exists and Haversine distance from claimed issue > max(100 m, 2× device accuracy); if unknown accuracy use 100 m, label estimate. Inconsistent location signal, not certainty.
- EXIF_TIME_ODD: timestamp in future beyond a reasonable tolerance (~10 min, consider timezone) or substantially old relative to claimed capture; flag only if timestamp is interpretable. Screenshots and edited images often strip metadata.
- IMAGE_DECODE_FAILED: invalid input; reject file with actionable correction, not fraud.

Review severity: high for reuse plus location conflict; review for reused photo or GPS discrepancy; informational for missing metadata alone. Search against bounded previous internal submissions, not the entire web. A fresh first-time internet photo with no metadata may only be suspicious, and externally downloaded status cannot be verified from absence alone. Log which comparison or metadata signal fired, without exposing private location or photo EXIF publicly. Officer can dismiss or confirm abuse after review; only confirmed decisions feed S3. Integrity and life-safety severity are separate.

## A4 — Risk-first Priority Engine and SLA (M2/M5)

Sort active tickets using critical flag first (true before false), then deterministic priority score descending, followed by older creation timestamp and stable ticket ID. Resolved tickets excluded from action queue unless filtered.

Demo severity base: high 60, medium 35, low 10, uncertain 25 (possible critical overrides). Additional capped support: report support = min(15, 3 × floor(log2(max(1, linked count)))); age = min(15, elapsed hours); SLA urgency = 0–20 ramp as proportion of allowed time elapsed, capped at due/overdue. For critical tickets score only breaks ties among critical tickets. Show components and hard override. If S3 enabled, reviewed confirmed-abuse reports do not add popularity bonus; do not suppress safety concerns. Normalize displayed total to a documented range or label raw points (may exceed 100). No false probabilistic confidence.

Demo SLA target: critical 2h, high 8h, medium 24h, low 48h, uncertain/review 8h. Deadline computed server-side from creation; escalation may shorten to earliest existing deadline/new severity target from escalation time. Ordinary duplicates and status changes never reset timer. Public dashboard shows target vs remaining/overdue, non-binding demo policy. Freeze final resolution time in history; SLA performance = resolved_at vs deadline.

Transitions: open → acknowledged → in_progress → resolved; officer may reopen with reason, retaining history and original due date unless an explicit policy is recorded. Pending evidence review is an independent dimension, not a blocker to investigating critical tickets. A closure always requires after photo (M5); proof checks are S1.

## A5 — Proof of Fix (S1)

Officer uploads new repair image from camera when possible; request current location and accuracy. Compare against canonical issue location (proposed <=50 m and accuracy <=30 m), compare hash to before and earlier repair photos to flag identical/reused evidence, consider claimed capture/exif timestamps if reliable. Compare sanitized before/after evidence with model (same scene cues and visible repair indicator). Mark eligible only if enough supporting evidence and explicit officer confirmation; uncertain/missing GPS or scene mismatch goes to review, not automatic certification. Identical before image is rejected as repair proof. Keep original and after media plus reasons in audit history. Authorized override of uncertain evidence requires explicit rationale and is labelled; do not override missing after image. Client GPS/EXIF/camera are spoofable, so call this evidence-supported closure, not verified physical reality. Publish only approved photos.

## A6 — Optional historical analytics / trust (S2/S3)

Current photo evidence scoring starts at 50, adds 25 for visible claim alignment and 10 for device location, and subtracts 25 for conflict, 25 for exact reuse or 15 for near reuse, 20 for GPS mismatch and 10 for unusual timestamps. Scores are bounded to 0–100. Missing EXIF has no penalty. Model and browser signals can be wrong or spoofed.

Citizen trust requires five reviewed reports and uses (2 + dismissed) / (4 + dismissed + confirmed), expressed as a percentage. Only the latest decision per flag counts; a report with any confirmed flag is excluded from the ordinary support bonus. Critical priority remains independent. Scores are withheld when history is insufficient or the history query is incomplete.

S2: group incidents by fixed spatial cells (approx 100 m) and category, time window weekly/monthly. Show ground-truthed historical counts and recurrence rates. Label seeded history, never imply forecasting without validation on held-out time periods. If time permits, compare rolling historical occurrence with held-out periods and report error; else mark prediction partial.

S3: display confirmed reviewed abuse count / reviewed report count with minimum sample size (e.g., 5 reviewed). Low evidence means unknown, not untrustworthy. Exclude confirmed-abuse reports from ordinary popularity boost; no demographic or sensitive attributes, no missing-EXIF penalty, no automatic denial of reports. Officer can reverse a review; recalculate and log. Do not publish citizen trust scores.
