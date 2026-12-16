# Reusable Codex prompts

Use these as separate messages. Prompt A in Plan mode; after explicit approval and official build start, use an implementation-capable mode. The extracted directory already contains the source specification; do not regenerate it from scratch.

## A — Plan and clarify (first message)

> Read AGENTS.md, README.md and every file in specs/. We are building CivicProof for Hack4Hack Buildathon 1.0 Finale PS-6 in four hours. Stay in planning mode: do not write application code, initialize dependencies, create migrations or modify files yet. Review the existing requirements and acceptance tests for completeness; compare the proposed architecture, database, decision logic and 240-minute milestones. Identify current free-tier API/account eligibility, dependency compatibility, deployment limitations, auth and race-condition risks. Recommend only essential changes; prioritize a working vertical slice and conservative duplicate review. State unverified assumptions, ask only critical questions, then return a concise, ordered implementation plan mapped to T0–T6 and M1–M5. Wait for my explicit approval.

## B — Start approved implementation

> I approve the plan, and the official coding window has started. Record approved changes in the relevant spec files and specs/progress.md. Initialize the project; implement T0 only, then validate real service connections with non-sensitive test inputs. Never commit secrets; create .env.example with placeholders and ignore real environment files. Use currently eligible free models only; no paid services. Run available lint/typecheck/build/tests, fix failures and log observed results. Report changed files, time elapsed, blocker and next milestone. Stop after T0.

## C — Repeat for next milestone

> Read AGENTS.md, specs/tasks.md, specs/progress.md and the relevant specs first. Inspect the actual repository and prior test evidence. Implement the next incomplete milestone only, starting with mandatory M1–M5. Do not silently change thresholds or scope; log decisions and update specs. Use real API/database inputs; label any fixture. Run relevant tests, fix regressions, record actual elapsed time, PASS/FAIL/PARTIAL/NOT RUN, changed paths and blockers. If behind schedule, skip optional features and finish the required flow. Stop at the milestone gate.

## D — Strict final verification

> Act as jury and senior QA engineer. Read acceptance-tests.md and run each feasible acceptance case against the actual app, including real photo submission, different-angle duplicates and two distinct nearby same-category issues, exact/near photo reuse, EXIF missing/mismatch, hazard override, count/idempotency, public map, SLA, authorized status, before/after closure, proof-of-fix if implemented, mobile, access control and API failure. Distinguish live cases and fixture replays. Never mark unrun tests PASS. Fix critical regressions only within the remaining time. Update progress.md and README with requirement traceability, actual measurements, limitations and observed test results. Verify production build and reproducible setup. Do not fabricate results.

## E — Jury and submission

> Based only on verified functionality and specs/jury-demo.md, produce the final README, architecture diagram, setup/migration instructions, known limitations and a max-10-slide presentation outline (create the PPT only if available and requested). Prepare a five-minute live demo and three-minute Q&A, including a two-minute backup recording plan. Explain the three engines, uncertainty, duplicate trade-off, privacy and zero-cost stack. Do not claim broad accuracy, external fraud detection or completed stretch goals without evidence. Ensure PS-6 and repository submission details are clear. Flag remaining blockers before deadline.

## F — Recovery if deadline is close

> Stop feature expansion. Check elapsed time against specs/tasks.md. Identify the smallest missing mandatory end-to-end flow and any security/crash blockers. Fix those first. Preserve real review fallbacks, remove broken decorative features, and keep app deployable. Record incomplete requirements honestly, prepare local demo/backup video if deployment fails, and finish submission before the cutoff.
