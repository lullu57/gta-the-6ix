import { normalizeEmail } from "./signups.js";

const cityNames = new Map([
  ["new york", "New York"], ["new york city", "New York"], ["nyc", "New York"],
  ["san francisco", "San Francisco"], ["sf", "San Francisco"],
  ["dubai", "Dubai"], ["beirut", "Beirut"],
]);

function normalizeCity(value) {
  if (typeof value !== "string" || /[\p{C}\p{Zl}\p{Zp}]/u.test(value)) return null;
  const city = value.normalize("NFKC").trim().replace(/ +/g, " ").replaceAll("’", "'").replace(/[‐‑]/g, "-");
  if (city.length > 80 || !/\p{L}/u.test(city) || !/^[\p{L}\p{M}\p{Nd} .,'()\-]+$/u.test(city)) return null;
  return cityNames.get(city.toLowerCase()) ?? city;
}

export async function cityWaitlist(request, env, headers) {
  const url = new URL(request.url);
  const reply = (status, extra) => new Response(null, { status, headers: { ...headers, ...extra } });
  const invalid = field => Response.json({ field }, { status: 400, headers });
  if (request.method !== "POST") return reply(405, { Allow: "POST" });
  if (url.search || request.headers.get("Origin") !== url.origin) return reply(403);
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply(415);
  const size = Number(request.headers.get("Content-Length"));
  if (!Number.isSafeInteger(size) || size < 1 || size > 1024) return reply(413);

  // rate limit before parsing. never store the visitor's ip in the waitlist.
  const key = request.headers.get("CF-Connecting-IP") || "local";
  if (!(await env.CITY_REQUESTS.limit({ key })).success) return reply(429, { "Retry-After": "60" });
  const body = await request.json().catch(() => null);
  if (body?.website !== "") return invalid("form");
  const city = normalizeCity(body.city);
  if (!city) return invalid("city");
  const email = normalizeEmail(body.email);
  if (!email) return invalid("email");
  if (body.consent !== true) return invalid("consent");

  // unverified requests must never disclose or modify an existing subscription.
  const result = await env.PLAYERS.prepare(`
    INSERT INTO city_waitlist (email, city, city_key, consent_version)
    VALUES (?, ?, ?, 1)
    ON CONFLICT(email, city_key) DO NOTHING
  `).bind(email, city, city.toLowerCase()).run();
  return reply(result.success ? 204 : 503);
}
