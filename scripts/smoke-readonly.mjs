import { randomUUID } from "node:crypto";

const base = process.env.CIVICPROOF_URL ?? "http://127.0.0.1:3000";
const checks = [];
async function check(name, fn) {
  try { await fn(); checks.push({ name, pass: true }); }
  catch (error) { checks.push({ name, pass: false, error: error.message }); }
}
function assert(condition, message) { if (!condition) throw new Error(message); }
async function get(path) { return fetch(`${base}${path}`, { cache: "no-store" }); }
let tickets = [];
await check("public ticket list and privacy projection", async () => {
  const response = await get("/api/tickets"); assert(response.status === 200, `HTTP ${response.status}`);
  const body = await response.json(); assert(Array.isArray(body.tickets), "Missing ticket list"); tickets = body.tickets;
  for (const ticket of tickets) {
    for (const field of ["reporter_id", "original_note", "storage_key", "exif_gps_latitude"]) assert(!(field in ticket), `Leaked ${field}`);
    assert(Math.abs(ticket.latitude * 1000 - Math.round(ticket.latitude * 1000)) < 1e-8, "Latitude not rounded");
    assert(Math.abs(ticket.longitude * 1000 - Math.round(ticket.longitude * 1000)) < 1e-8, "Longitude not rounded");
  }
});
await check("public detail", async () => {
  if (!tickets.length) return;
  const response = await get(`/api/tickets/${tickets[0].id}`); assert(response.status === 200, `HTTP ${response.status}`);
  const body = await response.json(); assert(Array.isArray(body.timeline) && Array.isArray(body.before) && Array.isArray(body.after), "Missing public detail fields");
  assert(!JSON.stringify(body).includes("storage_key"), "Private storage key exposed");
});
await check("officer queue rejects anonymous access", async () => {
  assert((await get("/api/officer/tickets")).status === 401, "Anonymous queue access was not denied");
  const session = await (await get("/api/officer/session")).json(); assert(session.authenticated === false, "Unexpected officer session");
});
await check("officer mutations reject anonymous and cross-origin requests", async () => {
  const path = `/api/officer/tickets/${tickets[0]?.id ?? randomUUID()}/status`;
  const send = (origin) => fetch(`${base}${path}`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ version: 1, status: "acknowledged", reason: "Smoke test" }) });
  assert((await send(new URL(base).origin)).status === 401, "Anonymous mutation was not denied");
  assert((await send("https://example.invalid")).status === 403, "Cross-origin mutation was not denied");
});
await check("unapproved image is private", async () => {
  assert((await get(`/api/public/media/${randomUUID()}`)).status === 404, "Unknown media was not denied");
});
await check("invalid report rejected", async () => {
  const response = await fetch(`${base}/api/reports`, { method: "POST", body: new FormData() });
  assert(response.status === 400, `HTTP ${response.status}`);
});
console.log(JSON.stringify({ checks, publicTicketCount: tickets.length }, null, 2));
if (checks.some((check) => !check.pass)) process.exitCode = 1;
