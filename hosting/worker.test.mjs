import { expect, mock, test } from "bun:test";

// exercise the actual signup form and worker without requiring a staged game.
const gate = await Bun.file(new URL("./gate.html", import.meta.url)).text();
mock.module("cloudflare:workers", () => ({ DurableObject: class {} }));
mock.module("./gate.html", () => ({ default: gate }));
mock.module("./.build/landing.json", () => ({ default: ["/index.html"] }));
mock.module("./.build/media.json", () => ({ default: {} }));
const { default: worker } = await import("./worker.js");

const origin = "https://example.test";
const env = {
  SESSION_KEY: "test".repeat(12),
  SIGNUPS: { getByName: () => ({ register: async email => email ? "ok" : "invalid" }) },
  ASSETS: { fetch: async url => new Response(url.pathname) },
};

function visit(path, cookie = "") {
  return worker.fetch(new Request(origin + path, { headers: { Cookie: cookie } }), env);
}

function signup(next, email = "six-smoke-test@example.invalid") {
  const body = new URLSearchParams({ email, next }).toString();
  return worker.fetch(new Request(origin + "/signup", {
    method: "POST", body,
    headers: {
      Origin: origin, "Content-Type": "application/x-www-form-urlencoded",
      "Content-Length": String(body.length),
    },
  }), env);
}

test("the four map starts survive the trailing slash redirect, signup and validation retry", async () => {
  for (const scene of ["flight", "yonge", "union", "drift"]) {
    const target = "/play/?start=" + scene;
    const redirect = await visit("/play?start=" + scene);
    expect(redirect.status).toBe(308);
    expect(redirect.headers.get("Location")).toBe(origin + target);
    const field = 'name="next" value="' + target + '"';
    expect(await (await visit(target)).text()).toContain(field);
    const retry = await signup(target, "");
    expect(retry.status).toBe(400);
    expect(await retry.text()).toContain(field);
    expect(retry.headers.has("Set-Cookie")).toBe(false);
    const access = await signup(target);
    expect(access.status).toBe(303);
    expect(access.headers.get("Location")).toBe(target);
    const cookie = access.headers.get("Set-Cookie").split(";")[0];
    expect(await (await visit(target, cookie)).text()).toBe("/play/index.html");
  }
});

test("only game and controller entries can be returned in the form or redirect", async () => {
  for (const target of ["/play/", "/controller/"]) {
    expect((await signup(target)).headers.get("Location")).toBe(target);
  }
  for (const next of [
    "/play/?start=unknown", "/play/?start=drift&other=1", "/play/?start=union#x",
    "/controller/?claimed=1", "/app.wasm", "//example.invalid/", "https://example.invalid/",
  ]) {
    expect((await signup(next)).headers.get("Location")).toBe("/play/");
  }
  const form = await visit("/play/?start=invalid");
  expect(await form.text()).toContain('name="next" value="/play/"');
  expect((await visit("/app.wasm?start=flight")).status).toBe(403);
});

const entry = async response => JSON.parse((await response.text()).match(/id="account-state">([^<]+)</)[1]);
test("solo signup never grants a verified driver identity or room access", async () => {
  const cookie = (await signup("/play/")).headers.get("set-cookie").split(";")[0];
  const state = await entry(await visit("/play/?start=yonge&online=1", cookie));
  expect(state).toMatchObject({ online: true, player: null, guest: true, google: false, email: false });
  const request = new Request(origin + "/drive", {
    headers: { Origin: origin, Cookie: cookie, Upgrade: "websocket", "X-Player-Id": crypto.randomUUID() },
  });
  expect((await worker.fetch(request, env)).status).toBe(401);
  expect((await visit("/drive", cookie)).status).toBe(403);
});

test("provider switches, canonical origin and account paths do not expose private config", async () => {
  const prod = {
    ...env, PLAYERS: {}, DRIVES: {}, EMAIL: {}, ACCOUNT_ORIGIN: origin,
    BETTER_AUTH_SECRET: crypto.randomUUID(), GOOGLE_CLIENT_ID: "client", GOOGLE_CLIENT_SECRET: "secret",
  };
  const path = "/account/?online=1&next=" + encodeURIComponent("/play/?start=union");
  const page = () => worker.fetch(new Request(origin + path), prod);
  expect(await entry(await page())).toEqual({ online: true, guest: false, player: null, email: false, google: true });
  expect(await (await page()).text()).toContain('name="next" value="/play/?start=union"');
  prod.LOGIN_MAIL = "cloudflare";
  expect((await entry(await page())).email).toBe(true);
  const alias = await worker.fetch(new Request("https://beta.example.test" + path), prod);
  expect(alias.headers.get("location")).toBe(origin + path);
  const hostile = await visit("/account/?next=" + encodeURIComponent("https://example.invalid/"));
  expect(await hostile.text()).toContain('name="next" value="/play/"');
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
