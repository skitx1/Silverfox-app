// share.js   (destination path: repo root, skitx1/silverfox-app/share.js)
//
// OBJECTIVE  Connection to the family-link storage, used by index.html and family.html.
// CREATED    2026-12-30 12:45 America/Chicago
// CONTRACT   shareReady() -> bool; rpc(name, args) -> Promise of JSON (see share_setup.sql)
// SETUP      Fill in both values from the Supabase project. The publishable key is
//            meant to be public. Never put the secret key here.
const SHARE_URL = "";   // https://xxxx.supabase.co
const SHARE_KEY = "";   // publishable key

const shareReady = () => Boolean(SHARE_URL && SHARE_KEY);

async function rpc(name, args) {
  const res = await fetch(SHARE_URL + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SHARE_KEY },
    body: JSON.stringify(args)
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}
