import { betterAuth } from "better-auth";
import { getSessionCookie } from "better-auth/cookies";
import { accountOptions, cookiePrefix, providers } from "./auth-config.js";
import { driveKey } from "./drive-routing.js";

const prefix = "/api/auth/";
const error = status => new Response(null, { status, headers: { "Cache-Control": "no-store" } });
const drive = (env, player) => env.DRIVES.getByName(driveKey(player.id), { locationHint: "enam" });

export function accountOrigin(env, url) {
  return ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ? url.origin : env.ACCOUNT_ORIGIN;
}

// a submitted signup or controller grant can never select someone's player.
export async function currentPlayer(request, env) {
  const url = new URL(request.url);
  if (!env.PLAYERS || url.origin !== accountOrigin(env, url) ||
      !getSessionCookie(request, { cookiePrefix })) return null;
  const auth = betterAuth(accountOptions(env, url.origin));
  const result = await auth.api.getSession({ headers: request.headers });
  const user = result?.user;
  if (!user?.emailVerified || user.banned) return null;
  const db = env.PLAYERS;
  const find = () => db.prepare("SELECT id, name FROM players WHERE auth_user_id = ?").bind(user.id).first();
  const existing = await find();
  if (existing) return existing;
  const id = crypto.randomUUID();
  const name = "Driver " + id.slice(0, 8).toUpperCase();
  await db.prepare("INSERT INTO players(id, auth_user_id, name) VALUES (?, ?, ?) ON CONFLICT(auth_user_id) DO NOTHING")
    .bind(id, user.id, name).run();
  return find();
}

async function allowCode(env, address) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(env.BETTER_AUTH_SECRET + ":" + address));
  const key = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
  const now = Math.floor(Date.now() / 1000);
  const [, grant] = await env.PLAYERS.batch([
    env.PLAYERS.prepare("DELETE FROM code_limits WHERE sent_at < ?").bind(now - 600),
    env.PLAYERS.prepare(`INSERT INTO code_limits(bucket, sent_at) VALUES (?, ?)
      ON CONFLICT(bucket) DO UPDATE SET sent_at = excluded.sent_at
      WHERE code_limits.sent_at <= ?`).bind(key, now, now - 60),
  ]);
  return grant.meta.changes === 1;
}

// expose just the flows used by the game, including a fixed redirect back to its mode chooser.
export async function authenticate(request, env, destination) {
  const url = new URL(request.url);
  if (url.origin !== accountOrigin(env, url)) return error(403);
  const path = url.pathname.slice(prefix.length);
  const available = providers(env);
  if (path === "callback/google" && request.method === "GET" && available.google) {
    return betterAuth(accountOptions(env, url.origin)).handler(request);
  }
  if (request.method !== "POST" || request.headers.get("Origin") !== url.origin || url.search) return error(403);
  if (request.headers.get("Content-Type")?.split(";")[0] !== "application/json") return error(415);
  const length = Number(request.headers.get("Content-Length"));
  if (!length || length > 2048) return error(413);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object") return error(400);
  let player;
  let body;
  if (path === "sign-out") {
    player = await currentPlayer(request, env);
    body = {};
  } else if (path === "sign-in/social" && available.google && input.provider === "google") {
    if (typeof input.callbackURL !== "string" || !input.callbackURL.startsWith("/account/?")) return error(400);
    const next = new URL(input.callbackURL, url.origin).searchParams.get("next");
    const callbackURL = "/account/?next=" + encodeURIComponent(destination(next));
    body = { provider: "google", callbackURL, errorCallbackURL: callbackURL };
  } else if (available.email && (path === "email-otp/send-verification-otp" || path === "sign-in/email-otp")) {
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[^\s@,<>;]+@[^\s@,<>;]+\.[^\s@,<>;]+$/.test(email)) return error(400);
    if (path === "email-otp/send-verification-otp") {
      if (input.type !== "sign-in") return error(400);
      if (!await allowCode(env, email)) return error(429);
      body = { email, type: "sign-in" };
    } else {
      if (typeof input.otp !== "string" || !/^\d{6}$/.test(input.otp)) return error(400);
      body = { email, otp: input.otp };
    }
  } else return error(404);

  const headers = new Headers(request.headers);
  headers.delete("Content-Length");
  const auth = betterAuth(accountOptions(env, url.origin));
  const response = await auth.handler(new Request(url, { method: "POST", headers, body: JSON.stringify(body) }));
  if (player && response.ok) {
    await drive(env, player).fetch(url.origin + "/leave", { method: "POST", headers: { "X-Player-Id": player.id } });
  }
  // forward cookies but never expose the session token or provider user object to page scripts.
  const result = new Headers(response.headers);
  result.set("Cache-Control", "private, no-store");
  result.delete("Content-Length");
  result.delete("Location");
  const data = response.ok && path === "sign-in/social" ? { url: (await response.json()).url } : { ok: response.ok };
  return Response.json(data, { status: response.status, headers: result });
}

export async function joinDrive(request, env) {
  const url = new URL(request.url);
  if (request.method !== "GET" || request.headers.get("Origin") !== url.origin || url.search ||
      request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return error(403);
  const player = await currentPlayer(request, env);
  if (!player) return error(401);
  const headers = new Headers({ "X-Player-Id": player.id, "X-Driver-Name": player.name });
  for (const name of ["Upgrade", "Connection", "Sec-WebSocket-Key", "Sec-WebSocket-Version"]) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  return drive(env, player).fetch(request.url, { headers });
}
