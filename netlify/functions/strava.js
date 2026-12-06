// Strava proxy for the Hyrox PWA. Needs env vars STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET (Netlify > Site settings > Environment variables).
const H = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
};
const out = (code, obj) => ({ statusCode: code, headers: H, body: JSON.stringify(obj) });

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return out(200, {});
  if (event.httpMethod !== "POST") return out(405, { error: "POST only" });
  const id = process.env.STRAVA_CLIENT_ID, secret = process.env.STRAVA_CLIENT_SECRET;
  if (!id || !secret) return out(500, { error: "STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET not set in Netlify" });
  let b;
  try { b = JSON.parse(event.body || "{}"); } catch (e) { return out(400, { error: "Bad JSON" }); }
  try {
    if (b.action === "config") return out(200, { client_id: id });
    if (b.action === "token" || b.action === "refresh") {
      const p = new URLSearchParams({ client_id: id, client_secret: secret });
      if (b.action === "token") { p.set("grant_type", "authorization_code"); p.set("code", String(b.code || "")); }
      else { p.set("grant_type", "refresh_token"); p.set("refresh_token", String(b.refresh_token || "")); }
      const r = await fetch("https://www.strava.com/oauth/token", { method: "POST", body: p });
      const j = await r.json();
      if (!r.ok) return out(r.status, { error: j.message || "Strava token error" });
      return out(200, { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, athlete: j.athlete ? { firstname: j.athlete.firstname } : undefined });
    }
    if (b.action === "activities") {
      const q = new URLSearchParams({ per_page: "100", page: String(b.page || 1) });
      if (b.after) q.set("after", String(b.after));
      const r = await fetch("https://www.strava.com/api/v3/athlete/activities?" + q, { headers: { Authorization: "Bearer " + b.access_token } });
      const j = await r.json();
      if (!r.ok) return out(r.status, { error: (j && j.message) || "Strava API error" });
      return out(200, j);
    }
    return out(400, { error: "Unknown action" });
  } catch (e) {
    return out(502, { error: String(e.message || e) });
  }
};
