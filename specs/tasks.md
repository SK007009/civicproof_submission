# Four-hour task plan

## Current status

See progress.md for actual milestone times, test results and scope cuts. T0–T6 have partial gates: public intake, map, deterministic rules and local checks are implemented; transactional linking and officer workflows require the pending migrations and authenticated verification. S1 scoring and S2/S3 were deferred. Submission remains outstanding.

Wall-clock budget: 240 minutes after official build start. Plan review may be done before coding only if organizer permits. Keep a real elapsed timer. Do not wait for polished design before testing the vertical slice. Code and fixtures must be created during build. A single developer can execute sequentially; teams can split UI/backend after agreeing contracts, but avoid integration churn.

| Milestone / elapsed | Work and dependency | Gate / tests |
|---|---|---|
| T0 00–20 min | Read/approve specs, check Gemini account/model + sample non-sensitive request, Supabase and deployment access; initialize Next.js, TS/Tailwind, env example, Git, minimal schema/auth/RLS/storage and test runner. Confirm role provisioning. | Runnable app, real DB connection, no secret committed; AT16/AT23 preliminary |
| T1 20–65 min | Depends T0. Citizen mobile report, validation, upload/privacy, GPS/manual pin, voice+typed note, Gemini structured classify + review fallback, receipt and insert independent ticket. | M1/M2 vertical slice; AT01–AT05, AT17 initial |
| T2 65–120 min | Depends T1. A2 merge candidate selection + pairwise evidence/review, A3 hash/metadata, A4 priority, atomic linking and idempotency, unit tests. Wire explanations and officer review hooks. | M2/M3/M4; AT05–AT12, AT16; live different-angle and distinct-nearby case |
| T3 120–165 min | Depends T2. Public map/list with filters, ward officer auth/queue, ticket detail, status and SLA, review/reassign, live safe refresh, mandatory before/after closure. | M5 and full M3/M4 review; AT13–AT18; mandatory end-to-end gate |
| T4 165–190 min | Depends T3 mandatory gate. Implement S1 repair checks, comparison, review workflow. If mandatory gate not passed, use this time to fix it. S2/S3 only if measured time remains after S1 and core tests. | AT19–AT20; optional AT21–AT22 |
| T5 190–215 min | Depends available flows. Integration smoke, realistic samples, full regression, mobile and security checks, measure latency/counts, save test evidence, fix severe bugs. | Test log PASS/FAIL/PARTIAL/NOT RUN, lint/typecheck/build, known limitations |
| T6 215–240 min | Freeze changes except blocking fixes; deploy if eligible or local fallback, README, public repo, migrations, demo data, <=10-slide PPT outline/deck, two-minute backup video if time, rehearsal, submit PS-6. | AT23, submission checklist, demo rehearsal |

## Hard scope gates

- Minute 20: If Gemini key is not functional, check eligible free model/quotas; no paid setup. Keep a real manual review path and do not label M2 complete if auto-classifier fails.
- Minute 65: Submit real photo + location + note and observe persisted receipt. If not, focus on persistence and capture; cut charts and fancy landing page.
- Minute 120: Demonstrate a merge, a distinct ticket, a reused-photo flag and critical ordering. If similarity is ambiguous, show review rather than unsafe merge. Preserve truthful partial status.
- Minute 165: Mandatory public/officer views and before/after closure working. Otherwise repair required work instead of starting S1.
- Minute 190: Stop adding features. Maintain 25 minutes for testing and 25 minutes for submission.
- Minute 215: Freeze unless crash/security blocker. Keep local demo/video fallback if deployment fails. Never fake a live service.

## Work slicing

Optional two-person split: builder A owns backend/schema/intelligence/tests; builder B owns citizen capture/map/officer UX, both integrate after T1 and T2 against agreed routes. One member handles README/PPT/demo while another does final verification, but all must understand architecture.

## Implementation checklist

- [ ] T0 approved plan, services, bootstrapped app, security setup
- [ ] T1 real reporting and classification
- [ ] T2 fusion, integrity and risk priority
- [ ] T3 map, officer workflow, SLA and required closure photos
- [ ] T4 stretch proof-of-fix (if eligible)
- [ ] T5 observed tests, regressions fixed, limitations documented
- [ ] T6 repository, presentation, demo and submission

The package contains no implementation; each box starts unchecked.
