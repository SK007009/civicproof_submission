# Jury demo and presentation

## Five-minute local demo

Prerequisites: follow README.md, use the intended Supabase project and a provisioned officer account. Apply migrations 0004 and 0005 before demonstrating transactional linking or officer workflows. These were not applied or authenticated in this build. Without them, show the public workflow and explain the remaining gates.

| Time | Show |
|---|---|
| 0:00–0:30 | Explain the problem: many reports can describe one issue, while a single dangerous issue still needs attention. |
| 0:30–1:30 | Open /report. Upload the labelled synthetic fixture, select a manual pin, add a note and consent. Show the actual receipt and classification or review. A live submission writes a record and consumes Gemini quota. |
| 1:30–2:15 | Open /map and the receipt detail. Show list, filters, counts and the labelled synthetic tickets. Locations are rounded publicly. |
| 2:15–3:00 | Explain the actual evidence signals and the critical override. The live synthetic pothole image was misclassified once; show why officer review matters. Do not claim a proven same-scene merge. |
| 3:00–4:15 | If the required migrations and officer account are available, sign in at /officer. Review evidence and move a ticket through acknowledged and in progress. Attach an after photo, inspect and approve before/after copies, then resolve. Show history and public detail. Otherwise describe this as implemented but unverified. |
| 4:15–5:00 | Show the architecture and actual test log. State remaining limitations, including the deferred proof of fix scoring. |

For repeatable live intake, use node scripts/smoke-intake.mjs --live only against the intended test project. It creates one labelled synthetic report and retries the same request ID. Use node scripts/smoke-readonly.mjs for public and anonymous access checks. Never present synthetic data as a field observation. For a full matching demonstration, first collect consented distinct angles and distinct nearby issues, apply the pending SQL and measure the results.

## Measurements

Two synthetic live reports produced two tickets. The second request took 17,987 ms; its retry took 1,400 ms and returned the same receipt. These are individual observations, not performance or accuracy benchmarks. Same-scene merge rates, device GPS and officer success have not been measured. See progress.md for test evidence.

## Slide outline

1. CivicProof and the PS-6 problem.
2. Citizen reporting and a real receipt.
3. Ticket versus report: intended fusion and conservative review.
4. Integrity signals and limits of missing metadata.
5. Critical priority and demo SLA.
6. Public map and officer workflow.
7. Next.js, Gemini and Supabase architecture.
8. Actual acceptance evidence, limitations and next steps.

Use actual screenshots and label synthetic data. Keep the final deck within ten slides.

## Q&A

- Why not merge by distance or hash? Nearby objects can differ, and reused images do not establish scene identity. The server requires supporting evidence and routes uncertainty to review.
- Can the app prove fraud? No. Reuse and metadata discrepancies are review signals.
- What if Gemini fails? The intake creates a visible provisional review record rather than inventing a classification.
- How do critical hazards stay visible? The priority rule places possible critical tickets ahead of ordinary tickets independently of report count.
- Is closure proof conclusive? The required before/after workflow records officer approval. S1 scene and location scoring remains deferred.
- Are workflows transactional? The SQL functions are prepared. The configured project lacks migrations 0004/0005, so the current fallback is not atomic across rows.
- How is privacy protected? Private originals and metadata remain server side. Officers inspect separately prepared copies before publication.
- What remains before submission? Apply and verify pending migrations, provision an officer, run device and authorization checks, create the public repository and deck, then submit PS-6.

