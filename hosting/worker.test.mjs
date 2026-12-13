import { expect, mock, test } from "bun:test";
import { session } from "./session.js";

// exercise the sign-in page and worker without requiring a staged game.
const gate = await Bun.file(new URL("./gate.html", import.meta.url)).text();
mock.module("cloudflare:workers", () => ({ DurableObject: class {} }));
mock.module("./gate.html", () => ({ default: gate }));
mock.module("./.build/landing.json", () => ({ default: ["/index.html"] }));
mock.module("./.build/media.json", () => ({ default: {} }));
const { default: worker } = await import("./worker.js");

const origin = "https://example.test";
const env = {
  SESSION_KEY: "test".repeat(12),
  ASSETS: { fetch: async url => new Response(url.pathname) },
};

function visit(path, cookie = "") {
  return worker.fetch(new Request(origin + path, { headers: { Cookie: cookie } }), env);
}

const entry = async response => JSON.parse((await response.text()).match(/id="account-state">([^<]+)</)[1]);

test("account screens stay private and use only first-party scripts", async () => {
  for (const path of ["/play/", "/account/", "/controller/"]) {
    const response = await visit(path);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store, no-transform");
    expect(response.headers.get("Content-Security-Policy")).toContain("script-src 'self';");
  }
});

test("sign-in remembers each map start without preselecting a mode", async () => {
  for (const scene of ["flight", "yonge", "union", "drift"]) {
    const next = "/play/?start=" + scene;
    const redirect = await visit("/play?start=" + scene);
    expect(redirect.status).toBe(308);
    expect(redirect.headers.get("Location")).toBe(origin + next);
    for (const query of ["", "&online=0", "&online=1"]) {
      const response = await visit(next + query);
      expect(response.headers.has("Set-Cookie")).toBe(false);
      expect(await entry(response)).toEqual({ next, player: null, email: false, google: false });
    }
  }
});

test("only game starts and the phone controller are allowed return destinations", async () => {
  for (const next of ["/play/", "/controller/", "/play/?start=drift"]) {
    expect((await entry(await visit("/account/?next=" + encodeURIComponent(next)))).next).toBe(next);
  }
  for (const next of [
    "/play/?start=unknown", "/play/?start=drift&other=1", "/play/?start=union#x",
    "/controller/?claimed=1", "/app.wasm", "//example.invalid/", "https://example.invalid/",
  ]) {
    expect((await entry(await visit("/account/?next=" + encodeURIComponent(next)))).next).toBe("/play/");
  }
  expect((await entry(await visit("/play/?start=invalid"))).next).toBe("/play/");
});

test("the old signup and guest cookie cannot launch a game or grant asset access", async () => {
  const form = new URLSearchParams({ email: "test@example.invalid", next: "/play/" });
  const result = await worker.fetch(new Request(origin + "/signup", {
    method: "POST", body: form, headers: { Origin: origin, "Content-Length": String(form.toString().length) },
  }), env);
  expect(result.status).toBe(403);
  expect(result.headers.has("set-cookie")).toBe(false);
  const auth = await session(new Request(origin), env);
  const cookie = (await auth.issue("play", "guest", 600)).split(";")[0];
  for (const path of ["/play/", "/play/?online=1", "/play/?online=0", "/account/?online=1"]) {
    expect((await entry(await visit(path, cookie))).player).toBeNull();
  }
  for (const path of ["/app.wasm", "/online.js", "/flights"]) expect((await visit(path, cookie)).status).toBe(403);
  expect((await visit("/play/index.html", cookie)).status).toBe(404);
  const request = new Request(origin + "/drive", {
    headers: { Origin: origin, Cookie: cookie, Upgrade: "websocket", "X-Player-Id": crypto.randomUUID() },
  });
  expect((await worker.fetch(request, env)).status).toBe(401);
  expect((await visit("/drive", cookie)).status).toBe(403);
});

test("a phone claim grants only the controller, never the game or host socket", async () => {
  const auth = await session(new Request(origin), env);
  const qr = (await auth.issue("qr", "q".repeat(32), 120)).split(";")[0];
  expect(await (await visit("/controller/?claimed=1", qr)).text()).toBe("/controller/index.html");
  expect((await visit("/controller/controller.js", qr)).status).toBe(200);
  expect((await entry(await visit("/play/?online=0", qr))).player).toBeNull();
  expect((await visit("/app.wasm", qr)).status).toBe(403);
  const host = new Request(origin + "/host", { headers: { Origin: origin, Cookie: qr, Upgrade: "websocket" } });
  expect((await worker.fetch(host, env)).status).toBe(403);
});

test("username checks disclose only availability and require a same-origin, rate-limited request", async () => {
  let allow = true;
  const profiles = {
    ...env, ACCOUNT_ORIGIN: origin,
    NAME_LOOKUPS: { limit: async ({ key }) => ({ success: allow && key === "192.0.2.1" }) },
    PLAYERS: { prepare: () => ({ bind: name => ({ first: () => name === "Bay" ? { id: "hidden" } : null }) }) },
  };
  const post = (name, path = "check", extra = {}) => {
    const body = JSON.stringify({ username: name, player_id: "ignored" });
    return worker.fetch(new Request(origin + "/api/username/" + path, {
      method: "POST", body, headers: {
        Origin: origin, "Content-Type": "application/json", "Content-Length": String(body.length),
        "CF-Connecting-IP": "192.0.2.1", ...extra,
      },
    }), profiles);
  };
  expect((await visit("/api/username/check")).status).toBe(403);
  for (const path of ["check", "claim"]) {
    expect((await post("Bay", path, { Origin: "https://other.example.test" })).status).toBe(403);
    expect((await post("Bay", path, { "Content-Type": "text/plain" })).status).toBe(415);
    expect((await post("X".repeat(512), path)).status).toBe(413);
    for (const bad of [null, 123, "ab", "a".repeat(17), "Bay St", "@@Queen", "école"]) {
      expect((await post(bad, path)).status).toBe(400);
    }
  }
  const available = await post(" @King_St ");
  expect(available.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await available.json()).toEqual({ username: "King_St", available: true });
  for (const name of ["Bay", "AdMin", "the_6ix", "Support"]) {
    expect(await (await post(name)).json()).toEqual({ username: name, available: false });
  }
  allow = false;
  expect((await post("Yonge")).status).toBe(429);
  expect((await post("Yonge", "claim")).status).toBe(401);
  const auth = await session(new Request(origin), env);
  const qr = (await auth.issue("qr", "q".repeat(32), 120)).split(";")[0];
  expect((await post("Yonge", "claim", { Cookie: qr })).status).toBe(401);
});

test("provider switches, canonical origin and account paths do not expose private config", async () => {
  const prod = {
    ...env, PLAYERS: {}, DRIVES: {}, EMAIL: {}, ACCOUNT_ORIGIN: origin,
    BETTER_AUTH_SECRET: crypto.randomUUID(), GOOGLE_CLIENT_ID: "client", GOOGLE_CLIENT_SECRET: "secret",
  };
  const path = "/account/?online=1&next=" + encodeURIComponent("/play/?start=union");
  const page = () => worker.fetch(new Request(origin + path), prod);
  expect(await entry(await page())).toEqual({ next: "/play/?start=union", player: null, email: false, google: true });
  prod.LOGIN_MAIL = "cloudflare";
  expect((await entry(await page())).email).toBe(true);
  const alias = await worker.fetch(new Request("https://beta.example.test" + path), prod);
  expect(alias.headers.get("location")).toBe(origin + path);
});

test("account handlers reject foreign origins and omit internal auth endpoints", async () => {
  const root = { ...env, ACCOUNT_ORIGIN: origin };
  function post(path, source, input) {
    const body = JSON.stringify(input);
    return worker.fetch(new Request(origin + "/api/auth/" + path, {
      method: "POST", body, headers: { Origin: source, "Content-Type": "application/json", "Content-Length": String(body.length) },
    }), root);
  }
  expect((await post("sign-out", "https://example.invalid", {})).status).toBe(403);
  expect((await post("admin/list-users", origin, {})).status).toBe(404);
  expect((await post("email-otp/send-verification-otp", origin, { email: "a@example.invalid", type: "sign-in" })).status).toBe(404);
});
