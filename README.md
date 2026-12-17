# CivicProof

PS-6 Buildathon prototype for reporting civic issues, reviewing evidence, prioritizing hazards and recording repairs. Built as one Next.js app with Supabase and Gemini.

## Run locally

1. Install Node.js 24 and pnpm 11.25.0. Run `pnpm install`.
2. Copy `.env.example` to `.env.local`. Fill in the Supabase project URL, anon key, service role key, Gemini API key and an available model ID. Keep `.env.local` private.
3. In the **intended Supabase project**, run all migrations in `supabase/migrations` in numerical order through `0007_authenticated_reports.sql`. Review migrations before applying them to a shared project. Migration 0007 is required for signed-in uploads.
4. Run `npm run dev` and open `http://localhost:3000`.

The configured development project has migrations 0001–0003 applied. Migrations 0004–0005 were prepared but **not applied** at the owner's request. Without them, automatic linking retains a separate review ticket and officer writes use a server-side audit journal and conditional updates. This fallback is not a multirow transaction. Apply the remaining migrations before relying on transactional workflows.

## Officer access

The Sign up page offers citizen and officer registration. Set
`CIVICPROOF_OFFICER_CODE` in the server environment to enable officer registration.
Apply `supabase/migrations/0006_single_officer.sql` after the earlier migrations.
It creates a unique officer slot and a service-only registration function.
If email confirmation is enabled, confirm the email and return to Sign up to
activate officer access with the existing account. Officer workspace access
requires the single officer role. The demo code should be changed before any
public deployment. Existing officer profiles must be reconciled before applying
the unique index if more than one exists.

An authorized administrator must create or select an existing Supabase Auth user. To grant that user access to the demo ward, run:

```sh
node --env-file=.env.local scripts/provision-officer.mjs --user-id <existing-auth-user-uuid> --confirm
```

This grants a persistent, ward scoped officer role. The script refuses to replace a different existing CivicProof role. Sign in at `/officer`. The current build has no provisioned test officer, so authenticated officer success and cross-ward tests remain unverified.

## What works

- `/report`: signed-in uploads, browser camera with device coordinates, photo upload, manual map pin, Unicode notes, optional dictation and a receipt.
- `/map` and `/tickets/[id]`: public map and list, filters, rounded locations, counts, timeline and approved images. Refreshes every 10 seconds; the list remains usable if tiles fail.
- `/officer`: Supabase sign-in, ward queue, risk ordering and SLA, evidence review, status changes, repair upload and explicit photo approval. Server routes verify the user and ward for each action.
- Intake validates files and coordinates, strips metadata before Gemini, preserves private originals, checks SHA-256 and a 64-bit perceptual hash, and records review signals. Nearby candidates require visual and semantic evidence; proximity or image reuse alone cannot auto-link.

Photo evidence scores combine model-assessed issue alignment, device location and reuse/metadata signals. They are review aids, and cannot establish internet origin. Officer-only citizen trust uses reviewed outcomes with a minimum of five reviewed reports. Confirmed abuse does not remove critical priority. Camera capture attaches location to the report; it does not embed GPS in the JPEG or provide tamper-proof attestation. Camera and location require permission and HTTPS or localhost.

The live synthetic pothole illustration was classified as an open manhole. Its conflict and reuse were retained for review. See [the evidence log](specs/progress.md) for actual results and limitations. S1 proof-of-fix scoring and S2 forecasting remain deferred; closure still requires approved before and after photos.

## Architecture

```mermaid
flowchart LR
  C[Citizen browser] --> N[Next.js server]
  O[Officer browser] --> N
  N --> G[Gemini: sanitized images and text]
  N --> D[Supabase Postgres: RLS and audit]
  N --> S[Private Supabase Storage]
  P[Public map and detail] --> N
```

Originals and metadata stay private. Public APIs return selected fields and rounded coordinates; public photos are separately prepared copies released only after officer approval. Officers must inspect images for identifying details before approval; the app does not automatically redact faces or plates. Missing EXIF and image similarity do not establish fraud. Citizen writes require a verified Supabase session and bind the reporter ID transactionally. Request UUIDs make retries idempotent for the same reporter. Rate limits are per server instance and need a trusted shared limiter for a public deployment.

## Checks and smoke tests

```sh
npm run lint
npm run typecheck
npm run test
npm run build
npm run start
node scripts/smoke-readonly.mjs
```

`node scripts/smoke-intake.mjs --live` sends a labelled synthetic illustration to Gemini and creates one Supabase demo ticket, then retries the same UUID. Run only against the intended test project. It uses real provider quota and writes real records. The readonly smoke script checks public projection and unauthenticated denial.

## Deployment

Use a Node.js Next.js host. Set the same environment variables as server secrets, apply the migrations to the chosen Supabase project, and provision an officer. Build with `npm run build`; start with `npm run start`. The Webpack build is configured for Windows environments where Turbopack cannot create junctions. Configure HTTPS for secure session cookies. Verify the provider quota, storage policy and the smoke checks after deployment. No public deployment or repository has been created in this workspace.

## Demo and submission

Use [the demo script and slide outline](specs/jury-demo.md). Select PS-6 in the organizer submission and keep the final deck within ten slides. Label synthetic records and report unrun tests honestly. The source specifications and decisions are in `specs/`.
