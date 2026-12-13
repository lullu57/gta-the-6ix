import gate from "./gate.html";
import landing from "./.build/landing.json";
import media from "./.build/media.json";
import { serveMedia } from "./media.js";
import { session } from "./session.js";
import { accountOrigin, authenticate, currentPlayer, joinDrive } from "./accounts.js";
import { providers } from "./auth-config.js";
import { place } from "../deck/location.js";
import { flightFeed } from "../scene/air-feed.mjs";
export { PhoneRooms } from "./rooms.js";
export { Signups } from "./signups.js";
export { DriveRooms } from "./drive-rooms.js";

const flights = flightFeed();
const pages = new Set(["/play/", "/controller/"]);
const starts = new Set(place.starts.map(({ id }) => "/play/?start=" + encodeURIComponent(id)));
const publicAssets = new Set(landing);
const controller = new Set(["/controller/controller.css", "/controller/controller.js", "/controller/link.js"]);
const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex, nofollow",
};
const deny = (status = 403) => new Response(null, { status, headers: privateHeaders });
const rooms = env => env.ROOMS.get(env.ROOMS.idFromName("beta"));

// only known destinations may reach the hidden form field or the redirect header.
function destination(path, search = "") {
  if (path === "/controller/") return path;
  const target = path + search;
  return starts.has(target) ? target : "/play/";
}

function signup(path, status = 200, message = "", account = {}) {
  const state = JSON.stringify(account).replaceAll("<", "\\u003c");
  const html = gate.replace("__NEXT_PATH__", path).replace("__ERROR__", message).replace("__ACCOUNT_STATE__", state);
  return new Response(html, {
    status,
    headers: {
      ...privateHeaders,
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
        "connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; img-src data:",
    },
  });
}

async function authorize(request, env, auth, path) {
  const type = request.headers.get("Content-Type")?.split(";")[0];
  const length = Number(request.headers.get("Content-Length"));
  if (!length || length > 1024) return deny(413);
  if (path === "/signup" && type === "application/x-www-form-urlencoded") {
    const form = new URLSearchParams(await request.text());
    const next = destination(form.get("next"));
    const registry = env.SIGNUPS.getByName("early-access");
    const result = await registry.register(
      form.get("email"), form.get("updates") === "yes", await auth.signupBucket(),
    ).catch(() => "unavailable");
    if (result === "invalid") return signup(next, 400, "Enter a valid email address to continue.", providers(env));
    if (result === "limited") return signup(next, 429, "Too many attempts. Try again in ten minutes.", providers(env));
    if (result !== "ok") return signup(next, 503, "We couldn’t save your signup. Please try again.", providers(env));
    // this grants the same access to every browser. it conveys no identity or ownership.
    return new Response(null, {
      status: 303,
      headers: { ...privateHeaders, Location: next, "Set-Cookie": await auth.issue("play", "guest", 30 * 86400) },
    });
  }
  if (path === "/claim" && type === "application/json") {
    const token = (await request.json().catch(() => null))?.token;
    if (typeof token !== "string" || !/^[\w-]{32}$/.test(token)) return deny();
    const result = await rooms(env).fetch(request.url, { method: "POST", body: JSON.stringify({ token }) });
    if (result.status !== 204) return deny();
    return new Response(null, {
      status: 204,
      headers: { ...privateHeaders, "Set-Cookie": await auth.issue("qr", token, 120) },
    });
  }
  return deny();
}

async function assets(request, env, url, isPublic = false) {
  if (Object.hasOwn(media, url.pathname)) return serveMedia(request, env.ASSETS, media[url.pathname]);
  if (url.pathname.startsWith("/_parts/") || /%2f|%5c|%25/i.test(url.pathname)) return deny(404);
  if (pages.has(url.pathname)) url.pathname += "index.html";
  url.search = "";
  const headers = new Headers();
  for (const name of ["Range", "If-Range", "If-None-Match", "If-Modified-Since"]) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }
  const asset = await env.ASSETS.fetch(url, { method: request.method, headers });
  const response = new Response(asset.body, asset);
  for (const [name, value] of Object.entries(privateHeaders)) response.headers.set(name, value);
  if (isPublic) response.headers.delete("X-Robots-Tag");
  if (!url.pathname.endsWith(".html")) response.headers.set("Cache-Control", "private, no-cache");
  return response;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      url.protocol = "https:";
      return request.method === "GET" ? Response.redirect(url, 308) : deny();
    }
    if (request.method === "GET" || request.method === "HEAD") {
      if (path === "/enter") return Response.redirect(url.origin + "/#home", 302);
      if (path === "/") url.pathname = "/index.html";
      if (path === "/privacy") url.pathname = "/privacy.html";
      if (publicAssets.has(url.pathname)) return assets(request, env, url, true);
    }
    if (!env.SESSION_KEY || env.SESSION_KEY.length < 32) return deny(503);
    if (path.startsWith("/api/auth/") || path === "/drive") {
      try {
        return path === "/drive" ? await joinDrive(request, env) : await authenticate(request, env, destination);
      } catch {
        return deny(503);
      }
    }
    const local = request.headers.get("Origin") === url.origin;
    const auth = await session(request, env);
    if (request.method === "POST") return local ? authorize(request, env, auth, path) : deny();
    if (request.method !== "GET" && request.method !== "HEAD") return deny(405);
    if (path === "/play" || path === "/controller") {
      return Response.redirect(url.origin + destination(path + "/", url.search), 308);
    }

    const member = await auth.read("play") === "guest";
    const online = url.searchParams.get("online") === "1";
    if (path === "/account/" || path === "/account" || (path === "/play/" && (online || !member))) {
      const origin = accountOrigin(env, url);
      if (origin && origin !== url.origin) return Response.redirect(origin + path + url.search, 302);
      const start = url.searchParams.get("start");
      const next = path === "/play/" ? destination("/play/", start ? "?start=" + start : "")
        : destination(url.searchParams.get("next"));
      const player = await currentPlayer(request, env).catch(() => null);
      if (path !== "/play/" || !player) {
        return signup(next, 200, "", { ...providers(env), player, guest: member, online });
      }
      // issue only asset access here. every online socket checks the actual auth session.
      const response = await assets(request, env, url);
      if (!member) response.headers.append("Set-Cookie", await auth.issue("play", "guest", 30 * 86400));
      return response;
    }
    const grant = member ? null : await auth.read("qr");
    if (path === "/host" || path === "/phone") {
      if (!local || url.search || request.method !== "GET" ||
          request.headers.get("Upgrade")?.toLowerCase() !== "websocket") return deny();
      if (!member && !(path === "/phone" && grant)) return deny();
      const headers = new Headers();
      for (const name of ["Upgrade", "Connection", "Origin", "Sec-WebSocket-Key", "Sec-WebSocket-Version", "CF-Connecting-IP"]) {
        if (request.headers.has(name)) headers.set(name, request.headers.get(name));
      }
      if (grant) headers.set("x-qr-token", grant);
      return rooms(env).fetch(request.url, { headers });
    }
    if (!member) {
      const phonePage = path === "/controller/" && url.searchParams.get("claimed") === "1";
      if (!grant || !(phonePage || controller.has(path))) {
        return pages.has(path) ? signup(destination(path, url.search)) : deny();
      }
    }
    if (path === "/flights") return request.method === "GET" && !url.search ? flights("toronto") : deny(404);
    return assets(request, env, url);
  },
};
