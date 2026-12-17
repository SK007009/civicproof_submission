# Product requirements — PS-6

Source: Buildathon_1.0_Finale_Problem_Statements.pdf, page 8; judging and timing page 2; final checklist page 10. This is a paraphrase with implementation-level acceptance criteria. Judging weights: problem fit 25%, working product 30%, technical depth 25%, presentation/Q&A 20%.

## Problem and outcome

In the official scenario, 25 citizens report one flooded underpass from different angles in an hour, a reused/downloaded pothole photo is submitted, and an open manhole 300 m away risks being overlooked. The target experience is one flood ticket reinforced by 25 pieces of evidence, a separately flagged suspicious photograph, and a critical manhole ticket at the top of the officer's queue. Optimize operational triage, not social-media engagement.

## Users and journeys

- Citizen: submit photo with GPS and a note typed in their language or dictated; understand whether accepted as new, linked or awaiting review; see ticket status.
- Ward officer: sign in, examine prioritized tickets and evidence, confirm ambiguous matches or suspected reuse, assign status, attach repair photo, resolve.
- Public viewer: discover active/closed issues and report counts on a map, see approved before/after images and statuses without citizen identities.
- Administrator (minimal): provision officer role and ward scope out of band; no user-management UI required.

## Mandatory scope

| ID | Requirement / observable outcome | Tests |
|---|---|---|
| M1 | Citizen capture/upload, permission-based GPS + accuracy, short text or voice note in any language; accept Unicode, preserve original note, translated/normalized summary if model supports it. Browser speech where supported, locale selector and typed fallback; manual pin explicitly labelled if denied. Show validation, progress and receipt. | AT01, AT02, AT03, AT17 |
| M2 | Automatically classify image and note into pothole, garbage, waterlogging, streetlight, open manhole, live wire, other/uncertain; severity and reason. Critical life hazards hard-prioritized. Uncertain/failed results visible, manual category/review allowed. | AT04, AT05, AT12, AT17 |
| M3 | Merge same issue within approximately 50 m using compatible category AND visual/text evidence, count independent reports, preserve each report. Separate different issues even on same street, allow officer decisions/undo and explain reasons. | AT06, AT07, AT08, AT09, AT16 |
| M4 | Detect exact/near reuse through hashes against earlier images; inspect EXIF missing/inconsistent signals and distance from submitted GPS. Flag suspected downloaded/reused photos without claiming external internet coverage. Officer review independent of ticket urgency. | AT10, AT11, AT12, AT16 |
| M5 | Functional public map and ward-officer dashboard: unique tickets, counts, status, priority, SLA timers, before/after photos at closure, live changes, review and audit history. Authorized officer update; protect citizen identity. | AT05, AT13, AT14, AT15, AT16, AT18 |

## Stretch scope (in order)

| ID | Outcome | Tests |
|---|---|---|
| S1 | Officer proof-of-fix: new repair capture at same spot, check time/location and compare with original; flag uncertainty, require review with reason where necessary; preserve before/after evidence. | AT19, AT20 |
| S2 | Emerging hotspots from history. A count-based cluster/recurrence map is valid exploratory analytics, not predictive forecasting; only call it prediction with a validated historical method. | AT21 |
| S3 | Trust signal based on reviewed confirmed abuse, with reversible audit and no automatic down-weighting of critical safety. No penalty for privacy features/missing EXIF. | AT22 |

## Nonfunctional requirements

| ID | Target | Tests |
|---|---|---|
| N1 | Responsive, keyboard-accessible, readable citizen/officer screens, labelled inputs and non-color-only severity. | AT18 |
| N2 | Validate images/coordinates/schema, auth and role scope, limit request sizes/rates, private originals and no secrets/public PII. | AT03, AT16, AT17 |
| N3 | Handle failures and duplicate retries, bound AI work to at most 3 candidate comparisons per submission; measure actual client end-to-end latency and AI quota, not an invented benchmark. | AT09, AT12, AT17 |
| N4 | Single-app zero-budget deploy where eligible; README setup with architecture and test results, attribution, no secrets; clearly labelled fixtures. | AT23 |

## Key UX decisions

Citizen uploads require a signed-in Supabase account. The browser camera can attach a fresh device location at capture. Photo evidence scores and reviewed citizen trust are private review aids. Neither establishes fraud or suppresses critical hazards.

Citizen flow: upload → location + note → submit → analysis receipt (ticket reference, category and reason, confirmation/check status). A provisional/manual review is still a report, never a silent rejection. Text note should accept any script; dictation accuracy depends on platform and supported locale, so do not claim all languages are recognized.

Officer queue: critical first, then score, with date/urgency and filter controls. Show risk flags and duplicate reasons separately. Ticket detail includes consolidated count, evidence list, SLA target, history, review actions, repair photos.

Public: map with status/severity legend and accessible list alternative. Approved, safe public photos before/after; no raw EXIF, reporter names or precise citizen location separate from the issue coordinates. No claim of official municipal integration.

## Non-goals

Nationwide rollout; municipal dispatch integration, emergency response guarantee, universal web-image plagiarism detection, perfect cross-angle image identification, guaranteed GPS freshness, biometric verification, model training, city-wide forecasting without real data, full offline operation, payment, native mobile app. These are not required for the four-hour MVP.

## Acceptance

M1–M5 are mandatory. S1 is the recommended stretch goal; S2/S3 only if time remains. For any incomplete requirement, mark PARTIAL/FAIL and show why in final README. Do not represent a demo fallback as proof that all acceptance tests passed.
