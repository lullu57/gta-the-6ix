import gate from "./gate.html";
import media from "./.build/media.json";
import { serveMedia } from "./media.js";
import { session } from "./session.js";
import { flightFeed } from "../scene/air-feed.mjs";
export { PhoneRooms } from "./rooms.js";

const flights = flightFeed();
const pages = new Set(["/", "/play/", "/controller/"]);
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

function locked(path, failed = false) {
  const html = gate.replace("__NEXT_PATH__", path)
    .replace("__ERROR__", failed ? "That key didn’t work. Check your invitation and try again." : "");
  return new Response(html, {
    status: failed ? 403 : 200,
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
  if (path === "/unlock" && type === "application/x-www-form-urlencoded") {
    const form = new URLSearchParams(await request.text());
    const next = pages.has(form.get("next")) ? form.get("next") : "/";
    if (!await auth.matches(form.get("key") || "")) return locked(next, true);
    return new Response(null, {
      status: 303,
      headers: { ...privateHeaders, Location: next, "Set-Cookie": await auth.issue("beta", "member", 604800) },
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

async function assets(request, env, url) {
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
    if (!(env.BETA_KEY?.length >= 32 && env.SESSION_KEY?.length >= 32) || env.BETA_KEY === env.SESSION_KEY) {
      return deny(503);
    }
    const local = request.headers.get("Origin") === url.origin;
    const auth = await session(request, env);
    if (request.method === "POST") return local ? authorize(request, env, auth, path) : deny();
    if (request.method !== "GET" && request.method !== "HEAD") return deny(405);
    // even returning members open the gate here so it erases the invitation fragment.
    if (path === "/enter") return locked("/");
    if (path === "/play" || path === "/controller") return Response.redirect(url.origin + path + "/", 308);

    const member = await auth.read("beta") === "member";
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
      if (!grant || !(phonePage || controller.has(path))) return pages.has(path) ? locked(path) : deny();
    }
    if (path === "/flights") return request.method === "GET" && !url.search ? flights("toronto") : deny(404);
    return assets(request, env, url);
  },
};
