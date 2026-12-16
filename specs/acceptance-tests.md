# Acceptance tests and traceability

Use unit tests for pure distance/hash/threshold/priority/timer functions; integration tests for actual database operations, role checks and retries; end-to-end/manual smoke for photo capture, Gemini, map, voice and closure. All cases begin NOT RUN. Record evidence (test command/output, screenshot, timestamps, ticket IDs, latency, observed values) in progress.md. Synthetic fixtures clearly marked. Never manufacture results.

| ID | Covers | Given / action / expected result |
|---|---|---|
| AT01 | M1 | Citizen uploads supported photo, allows device GPS, types Hindi/Marathi/English note. Real report persisted with original Unicode, location source/accuracy, and receipt. |
| AT02 | M1 | On supported browser select locale and dictate; text appears/editable before submit. Denied/unavailable microphone has typed fallback; do not claim unsupported languages work. |
| AT03 | M1 N2 | Deny GPS and select manual map pin; source labelled manual and no fabricated device accuracy. Invalid latitude, missing image, bad MIME, oversized file or too-long note rejected clearly without partial success. |
| AT04 | M2 | Actual Gemini call on consented/synthetic examples for pothole, garbage, flood, streetlight, manhole, live wire. Observe category, severity, reasoning and validated schema; model mistakes recorded and reviewable. |
| AT05 | M2 M5 | Create 25-report ordinary flooded ticket and one manhole 300 m away plus possible-live-wire report. Both critical hazards appear ahead of all ordinary tickets; one suspicious hazard remains visible. Score/override reason shown. |
| AT06 | M3 | Submit different-angle photos of same flooded underpass within 50 m with supporting visual/text cues. Observe one ticket and independent evidence count increments; inspect rationale. Aim for 25 reports; report actual tested count and explicitly label any fixture replay. |
| AT07 | M3 | Two distinct potholes on same street within 50 m and different-category nearby issue: neither incorrectly auto-merged. Report just outside 50 m not auto-linked. |
| AT08 | M3 | Ambiguous same-category/tie, manual/poor accuracy, incompatible category or moved anchor. Plausible uncertain report goes to visible review; incompatible remains separate. Officer links/reassigns/undoes with reason and count/history consistency. |
| AT09 | M3 N3 | Double-submit identical request UUID and concurrent requests. Retry returns previous receipt without increment. Distinct independent concurrent reports never silently lost; merge when supported or provisional review when snapshot changed. |
| AT10 | M4 | Reuse earlier exact bytes; then resized/recompressed version. SHA catches exact and perceptual hash catches sufficiently similar transformation; inspect measured distance and flags. Unrelated photo not falsely marked on this test. |
| AT11 | M4 | No EXIF, EXIF GPS discrepancy > threshold, old/inconsistent date in controlled image. Missing EXIF warning only; discrepancy triggers review. Unsupported EXIF interpreted as unknown, not fraud. |
| AT12 | M2 M4 N3 | New low-metadata downloaded-style test photo not in corpus, invalid/timeout/rate-limited AI and suspicious note. No omniscient fraud verdict or fabricated classification; visible review and possible-critical override. Candidate comparison count <=3; record actual latency. |
| AT13 | M5 | Real submitted ticket appears in public map and accessible list, filters/status/count correct after realtime or bounded refresh; view detail safely. Map attribution and tile-failure list fallback. |
| AT14 | M5 | Authorized officer moves open → acknowledged → in_progress, tests invalid transition/stale version. SLA countdown uses due timestamp, does not reset on duplicates or status change; critical escalation does not extend deadline. History records events. |
| AT15 | M5 | Try resolution without after photo: blocked. Attach new after image and approve media, resolve; before/after both visible in approved public/detail view; timer finalizes with history. |
| AT16 | M3 M4 M5 N2 | Test public/citizen attempts on officer endpoints and cross-ward officer changes: denied. Public APIs do not leak reporter IDs, exact reporter GPS/EXIF/private keys. Review decisions/merge audit authorized. Test no client-accessible service/API secret. |
| AT17 | M1 M2 N2 N3 | Upload or DB failure shows error/retry, no invented receipt; API invalid JSON/timeouts/manual review; untrusted note cannot instruct AI to mutate state. Enforce file limits, rate/candidate bounds. |
| AT18 | M5 N1 | Smoke public map and officer dashboard on desktop and narrow mobile; labelled controls, focus/keyboard access, icons/labels supplement color, accessible list if map unavailable. |
| AT19 | S1 | Officer submits distinct after photo with usable location close to original; inspect time, hash, location and scene comparison. Eligible only with adequate cues plus officer confirmation; persist evidence and resolve. |
| AT20 | S1 | Submit original image as repair (reject); distant or ambiguous new image (review required), missing GPS or unverified scene. No automatic closure; explicit audited reason on eligible manual override; never bypass missing image. |
| AT21 | S2 | Load labelled historical reports, compare known cluster counts across time. If actual prediction implemented, compare to held-out data and report error; otherwise mark forecasting PARTIAL. |
| AT22 | S3 | Confirm and reverse an abuse review. Popularity boost changes only for confirmed-abuse evidence; missing EXIF never reduces trust; life-hazard priority unaffected; public view has no trust score. |
| AT23 | N4 | Fresh setup from README and .env.example, migrations and deployment/local smoke. Lint/typecheck/build/unit tests actually run; Git secret check; map attribution; final PPT <=10 slides, PS-6 selected, no unlabelled fixtures. |

## Traceability cross-check

| Requirement | Tests |
|---|---|
| M1 | AT01 AT02 AT03 AT17 |
| M2 | AT04 AT05 AT12 AT17 |
| M3 | AT06 AT07 AT08 AT09 AT16 |
| M4 | AT10 AT11 AT12 AT16 |
| M5 | AT05 AT13 AT14 AT15 AT16 AT18 |
| S1 | AT19 AT20 |
| S2 | AT21 |
| S3 | AT22 |
| N1 | AT18 |
| N2 | AT03 AT16 AT17 |
| N3 | AT09 AT12 AT17 |
| N4 | AT23 |

## Audit policy

For each requirement: PASS means all material tests observed and passed; PARTIAL means working subset or unresolved cases; FAIL means objective unmet; NOT RUN means no evidence. No requirement with unexecuted material test is PASS. If a quota blocks full 25-case live exercise, disclose live vs replay counts, coverage and blockers. Also record false merges, missed merges and ambiguous-review count from a labelled small corpus; no broad accuracy claims from tiny samples.

## Verification report format

Requirement | Status | Test IDs | Observed evidence | Limitation/next step

Use measured values (e.g. number of distinct reports compressed into one ticket, real submitted/expected count, latency range/median if enough runs). Do not prefill numbers that haven't been measured.
