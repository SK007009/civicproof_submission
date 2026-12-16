import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

if (!process.argv.includes("--live")) {
  console.error("Pass --live to send a labelled synthetic image to Gemini and write a Supabase demo ticket.");
  process.exit(1);
}

const image = await readFile(new URL("../test/fixtures/synthetic-pothole.jpg", import.meta.url));
const requestId = randomUUID();
const url = process.env.CIVICPROOF_URL ?? "http://127.0.0.1:3000";

async function submit() {
  const form = new FormData();
  const fields = {
    requestId, latitude: "20", longitude: "78", accuracyM: "", locationSource: "manual",
    note: "SYNTHETIC TEST FIXTURE: pothole illustration for intake and retry verification.",
    locale: "en-IN", selectedCategory: "pothole", consent: "true",
  };
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  form.set("image", new Blob([image], { type: "image/jpeg" }), "synthetic-pothole.jpg");
  const started = Date.now();
  const response = await fetch(`${url}/api/reports`, { method: "POST", body: form });
  return { status: response.status, elapsedMs: Date.now() - started, body: await response.json() };
}

const first = await submit();
const retry = await submit();
console.log(JSON.stringify({ first, retry, sameReceipt: first.body.reportId === retry.body.reportId && Boolean(first.body.reportId) }, null, 2));
if (first.status !== 201 || retry.status !== 200 || first.body.reportId !== retry.body.reportId) process.exitCode = 1;
