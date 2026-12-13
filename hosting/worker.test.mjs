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
