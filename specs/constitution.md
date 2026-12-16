# Engineering constitution

## Product principle
One real-world issue may have many independent reports, but needs one actionable ticket. Critical hazards must never be hidden by popularity or suspicion.

## Non-negotiable rules

1. **Problem fit first:** Uplift M1–M5 from requirements.md before stretch work. Implement working user journeys, not mock dashboards.
2. **Evidence before certainty:** Preserve provenance and distinguish observation, model inference and reviewed decisions. Show understandable reasons for classification, matching, risk and closure.
3. **Conservative fusion:** Use geographic distance AND independent visual/text similarity, with category compatibility. Ambiguous matches stay separate pending review. Support undo/reassignment with audit.
4. **Fair integrity:** Missing metadata, reuse and GPS discrepancy are review signals, not definitive fraud. Never automatically reject a critical hazard solely because of these signals. No unrestricted reverse-image-search claim.
5. **Safety priority:** Hard-sort potential danger to life above routine issues. Manual review must be able to correct severity, with an audit event. CivicProof is not an emergency dispatch service; show a concise warning to avoid approaching hazards.
6. **Privacy/security:** Minimize collection. Get location and photo consent; do not require personal contact details. Originals private, public images reviewed/redacted. Server-side secrets, validated inputs, authenticated ward officer actions, RLS and no unrestricted administrative API.
7. **Graceful failure:** Missing GPS, permission denial, malformed images, weak network, quota exhaustion and malformed AI output have visible fallbacks. No fabricated results.
8. **Measured engineering:** Use bounded inputs/candidate counts, latency logs, unit tests, realistic evaluation and reproducible demo fixtures. Record observed PASS/FAIL/PARTIAL/NOT RUN.
9. **Cost and time:** Zero spend by default. Prefer open-source dependencies, current eligible free plans and simple workflows; no training a model. Four hours maximum for build and demo preparation.
10. **Integrity of competition:** No pre-event application code, secret leakage, unlicensed photos or disguised fixtures. Verify allowed preparation with organizers.

## Change control

Record ID, reason, scope/time effect, affected requirements and test cases, decision and owner in progress.md. Update the spec first when changing acceptance criteria. Do not silently downgrade a must-have. Thresholds and SLA values are provisional hackathon defaults, not official municipal standards; show them as configurable demo policy.

## Definition of done

A feature is done only if implemented, integrated, accepted by relevant tests, reproducible on the target demo device, documented with limitations, and covered by an actual observed test outcome. A failed test remains failed until rerun.
