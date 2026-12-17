# Progress and decision log

## Signed-in reporting, camera and trust follow-up

Added session sign-in, server-side upload authorization, browser camera capture with device coordinates, photo evidence scores and officer-only reviewed citizen trust. Migration 0007 binds the authenticated reporter transactionally and must be applied before uploads work. Camera GPS is stored with the report and is not tamper-proof. External internet-image search is unavailable. Live migration, device permissions and provider integration remain NOT RUN pending deployment and device testing.

Local typecheck, lint, 15 unit tests and production build passed. Production smoke checks returned 200 for report/sign-in/session pages and 401 for anonymous upload. Authenticated upload, hosted migration, camera/GPS and reviewed-trust end-to-end tests remain NOT RUN. S3 is PARTIAL pending those checks. Elapsed time was not tracked separately.

## Report form follow-up

Removed the large safety panel and separate consent checkbox. The submission
button follows a short disclosure about Gemini analysis and private storage.
Dictation now reports browser error causes beside the note and catches start
failures. Microphone and browser speech service behavior require device testing.

M4 checks prior image hashes and EXIF location and time. Missing metadata is
informational. A new downloaded image outside the stored corpus cannot be
identified reliably. S2 hotspot prediction and S3 citizen trust scoring remain
deferred. Existing acceptance statuses remain unchanged pending verification.

## UI and signup follow-up

Updated the landing page, navigation, map dashboard and photo control styling.
Added citizen and officer signup, server-side code validation and migration
0006 for a unique officer slot. Officer workspace access now requires the
officer role. Apply 0006 before officer registration can succeed.

The local Tailwind compiler generates styles before development and production
builds because package installation encountered a Windows symlink error.
Type checking, lint, production build and 12 existing unit tests passed.
Browser inspection confirmed the landing design, map, navigation and conditional
officer code field. Account creation, email confirmation and concurrent officer
registration remain untested against Supabase. The configured code is a demo
credential and should be replaced before public deployment.

## Build metadata

- Date: 2026-12-16. User authorized implementation. Assumed start 10:43 IST; four-hour cutoff 14:43 IST. Official start was not independently confirmed.
- Local Next.js app, Supabase project configured in private .env.local, Gemini model gemini-3.5-flash-lite. No public deployment or Git remote configured.
- Final evidence recorded approximately 14:15 IST (212 minutes from assumed start). Times below are approximate; milestones overlapped with documentation and fixes.

## Milestone tracking

| ID | Status | Elapsed from start | Changed paths and observed gate | Remaining |
|---|---|---|---|---|
| T0 | PARTIAL | 37 min | Scaffold, dependencies, env example, migrations; Supabase health 200, private bucket and RLS checked, Gemini structured readiness accepted | No officer account; public remote unavailable |
| T1 | PARTIAL | 64 min | Report form, map picker, classification and intake route; live synthetic upload returned receipt | Device GPS, voice and six-category coverage unverified |
| T2 | PARTIAL | By 13:00 IST | Server matching, integrity, priority, validation and tests; second live synthetic intake and retry | No live distinct-angle corpus; transactional link migration not applied |
| T3 | PARTIAL | By 13:20 IST | Public map/detail, officer authorization and workflows, before/after UI and APIs; browser map/filter/detail/report smoke | Officer success and cross-ward checks unverified; no SQL 0004/0005 |
| T4 | PARTIAL | By 13:20 IST | Required before/after closure implemented; optional repair evidence storage and approval | S1 scene scoring deferred; S2/S3 deferred |
| T5 | PARTIAL | By 14:12 IST | Unit, lint, typecheck, build and local smoke; fixed origin check and reran production smoke | Full device, authorization and provider failure tests remain |
| T6 | PARTIAL | By 14:12 IST | README, setup, migrations, demo script and slide outline | No public repo, deployment, final deck or organizer submission |

## Decisions

| ID | Decision and reason | Impact |
|---|---|---|
| D-001 | User approved single Next.js app with Supabase and Gemini | M1–M5, N4 |
| D-002 | Conservative matching and provisional review protect distinct hazards | M3, AT06–AT09 |
| D-003 | SLA and thresholds are demo defaults pending municipal policy | M2–M5 |
| D-004 | Prefix objects with civicproof_ and bucket with civicproof- because the configured project contains unrelated tables | N2, AT16, AT23 |
| D-005 | Anonymous auth returned 422; citizen writes use a validated server route without reporter ID, UUID idempotency and per-instance rate limits | M1, N2, N3 |
| D-006 | Owner chose to continue without applying new SQL. Migrations 0004/0005 are prepared but unapplied. Automatic linking retains a review ticket if RPC is unavailable; officer fallback uses conditional writes and prior audit intent | Multirow atomic workflows remain unverified and fallback is not transactional; apply migrations before production use |
| D-007 | Owner chose to continue without officer credentials. No test account was created | Officer success, cross-ward and repair closure flows remain unverified |
| D-008 | Webpack replaces Turbopack because the Windows sandbox denied junction creation | Build succeeds with configured scripts |

## Acceptance evidence

Status refers to the whole acceptance case. PARTIAL means some material steps remain unverified. See acceptance-tests.md for the contract.

| ID | Status | Observed evidence and limitation |
|---|---|---|
| AT01 | PARTIAL | Synthetic upload and manual coordinates persisted; Unicode validation covered in unit tests. Device GPS and multilingual end-to-end not run. |
| AT02 | NOT RUN | Browser dictation implemented; microphone and locale behavior not exercised. |
| AT03 | PARTIAL | Manual source has null device accuracy in DB; invalid intake denied; form map displayed. Device denial and map click not exercised. |
| AT04 | PARTIAL | Two real Gemini calls on a labelled synthetic pothole illustration; one classified it as open manhole/critical, another produced conflicting evidence for review. Six-category accuracy not tested. |
| AT05 | PARTIAL | Priority unit tests exercise critical override independent of ordinary report count. Full 25-report live queue and live wire not run. |
| AT06 | NOT RUN | No distinct-angle corpus or transactional auto-link verification. |
| AT07 | PARTIAL | Unit coverage of distance/category/candidate limits; live nearby distinct cases not run. |
| AT08 | PARTIAL | Unit logic and live uncertain classification retained for review. Officer reassign/undo not run. |
| AT09 | PARTIAL | Sequential retry returned the same receipt without a second ticket; concurrent requests not run. |
| AT10 | PARTIAL | Hash tests cover transformed fixtures; live reuse on the same fixture flagged. Separate live recompression and unrelated-photo checks not run. |
| AT11 | PARTIAL | Metadata mismatch logic tested with controlled values; actual EXIF GPS/date fixtures not exercised. Missing EXIF is not fraud. |
| AT12 | PARTIAL | Live conflict retained for review; bounded candidates covered in code/unit checks. Timeout, quota and hostile note injection not exercised. |
| AT13 | PARTIAL | Desktop browser showed real labelled tickets, map, filters and detail. Ten-second refresh implemented; live status change and tile outage not observed. |
| AT14 | PARTIAL | Status transition and SLA unit tests passed; authenticated transitions, stale writes and event history not run. |
| AT15 | NOT RUN | Before/after gate and upload implemented; authenticated resolution and published photos not verified. |
| AT16 | PARTIAL | Local production smoke checks anonymous queue/mutation denial, cross-origin denial, private media and public projection. Cross-ward and authenticated audit checks not run. See smoke note below. |
| AT17 | PARTIAL | Invalid intake rejected and UUID retry observed. Provider outage, database failure and hostile note scenarios not exercised. |
| AT18 | PARTIAL | Desktop map and report form viewed; responsive styles and labels implemented. Narrow device, keyboard and officer UI not tested. |
| AT19 | NOT RUN | S1 scene and location scoring deferred. |
| AT20 | NOT RUN | S1 rejection and override scenarios deferred. |
| AT21 | NOT RUN | S2 forecasting deferred. |
| AT22 | NOT RUN | S3 trust scoring deferred. |
| AT23 | PARTIAL | Local lint/typecheck/unit/build and smoke; setup docs and slide outline prepared. Fresh project migration, public repo, deployment, final deck and submission not run. |

## Requirement status

| Requirement | Status | Evidence |
|---|---|---|
| M1 | PARTIAL | AT01–03, AT17 |
| M2 | PARTIAL | AT04–05, AT12, AT17 |
| M3 | PARTIAL | AT06–09, AT16 |
| M4 | PARTIAL | AT10–12, AT16 |
| M5 | PARTIAL | AT05, AT13–16, AT18 |
| S1 | NOT RUN | AT19–20; scoring deferred |
| S2 | NOT RUN | AT21 |
| S3 | NOT RUN | AT22 |
| N1 | PARTIAL | AT18 |
| N2 | PARTIAL | AT03, AT16–17 |
| N3 | PARTIAL | AT09, AT12, AT17 |
| N4 | PARTIAL | AT23 |

## Measurements and checks

- Supabase health HTTP 200; anonymous auth returned 422. Private bucket and prefixed tables checked. Migrations 0001–0003 applied to configured project; 0004–0005 not applied.
- Two labelled synthetic reports created two tickets. IDs: 3b69462e-e1e3-4662-b59e-b07853c9381e and b2b718f7-3392-4226-b8dd-cefe30b33e75. They are visible on the map and are not field observations.
- Second live intake returned 201 in 17,987 ms; same UUID retry returned 200 in 1,400 ms. Two separate reports are not a labelled same-issue merge experiment. No true/false merge rate measured.
- Desktop browser: map/list, filters, ticket detail, report form and selected synthetic image displayed. No GPS, microphone or mobile device checks.
- Commands: npm run lint, npm run typecheck, npm run test (12 tests in 3 files), npm run build. Final results and smoke notes below.
- Production readonly smoke: initial mutation check returned 403 instead of 401 because Next normalized the internal URL to localhost. Updated origin check to use requested Host. After rebuilding, all six checks passed: public list/detail, anonymous queue and mutation denial, cross-origin denial, unknown media denial, invalid intake. Two public synthetic tickets observed.
- Final lint, typecheck, 12 unit tests in 3 files, and production build passed after the origin fix. The local production server was stopped after smoke checks.

## Blockers and scope cuts

| Blocker | Workaround | Impact |
|---|---|---|
| No new SQL authorized | Prepared migrations and guarded fallback | No transactional linking or officer validation |
| No officer credentials | Anonymous denial and public smoke only | Authenticated flows remain unverified |
| Limited live image samples | Clearly labelled synthetic input | No real-world classification or merge accuracy claim |
| No public remote or deployment | Local build and setup instructions | Organizer submission remains outstanding |

## Handoff

README, migrations, env example, demo script and slide outline prepared. Before submission, apply pending SQL to the intended project, provision an officer and exercise authenticated flows, rehearse on a mobile device, create the public repository and final deck, and submit PS-6 through the organizer portal. No submission has been made.

