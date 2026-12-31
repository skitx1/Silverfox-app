/*
server/worker.js   (destination path: repo root, skitx1/silverfox-app/server/worker.js)

OBJECTIVE
  Small server (a Cloudflare Worker) that holds the Gemini API key, so people
  using SilverFox never have to paste in their own.

CREATED: 2026-12-31 17:03 America/Chicago

DATA CONTRACTS
  Request : POST, JSON {"parts":[{"text":...} | {"inline_data":{mime_type,data}}]}
  Reply   : Gemini's own JSON reply, or {"error":{"message":...}}
  Settings (made in the Cloudflare dashboard, never written in this file):
    GEMINI_API_KEY : secret holding the key
    LIMITS         : KV storage binding that counts lookups per day

USAGE
  Paste into a Cloudflare Worker, add the two settings, deploy, then put the
  Worker's web address in PROXY_URL in index.html. Meals are not stored here.
*/
const MODEL = "gemini-2.5-flash";
const ALLOWED_ORIGIN = "https://skitx1.github.io";
const MAX_BYTES = 6000000;    // largest photo or recording accepted
const PER_PERSON = 100;       // lookups a day from one internet address
const EVERYONE = 400;         // lookups a day in total, to cap the bill

const headers = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json"
};
const fail = (status, message) =>
  new Response(JSON.stringify({ error: { message } }), { status, headers });

function validParts(parts) {
  return Array.isArray(parts) && parts.length > 0 && parts.length <= 4 && parts.every(p =>
    p && (typeof p.text === "string" ||
      (p.inline_data && /^(image|audio)\//.test(p.inline_data.mime_type) &&
       typeof p.inline_data.data === "string")));
}

async function overLimit(store, ip, day) {
  const mine = "ip:" + day + ":" + ip, all = "all:" + day;
  const [a, b] = (await Promise.all([store.get(mine), store.get(all)])).map(v => Number(v) || 0);
  if (a >= PER_PERSON || b >= EVERYONE) return true;
  const keep = { expirationTtl: 172800 };
  await Promise.all([store.put(mine, String(a + 1), keep), store.put(all, String(b + 1), keep)]);
  return false;
}

export default {
  async fetch(request, env) {
    if (request.headers.get("Origin") !== ALLOWED_ORIGIN) return fail(403, "Not allowed.");
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return fail(405, "Not allowed.");
    if (!env.GEMINI_API_KEY || !env.LIMITS) return fail(500, "Server is not set up yet.");
    const raw = await request.text();
    if (raw.length > MAX_BYTES) return fail(413, "That photo or recording is too big.");
    let parts;
    try { parts = JSON.parse(raw).parts; } catch (e) { return fail(400, "Bad request."); }
    if (!validParts(parts)) return fail(400, "Bad request.");
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (await overLimit(env.LIMITS, ip, new Date().toISOString().slice(0, 10)))
      return fail(429, "Daily limit reached.");
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" +
      MODEL + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts }], generationConfig:
        { responseMimeType: "application/json", temperature: 0.2, maxOutputTokens: 8192 } })
    });
    return new Response(await res.text(), { status: res.status, headers });
  }
};
