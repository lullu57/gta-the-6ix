import { expect, test } from "bun:test";
import { session } from "./session.js";

const env = { SESSION_KEY: "private".repeat(6) };
const request = (cookie = "", keys = env) =>
  session(new Request("https://example.test/play/", { headers: { Cookie: cookie } }), keys);

test("play access is signed, expires and never contains an email or secret", async () => {
  const auth = await request();
  const header = await auth.issue("play", "guest", 600);
  expect(header).toStartWith("__Host-6ix-play=guest.");
  expect(header).toContain("Path=/; HttpOnly; SameSite=Lax; Max-Age=600; Secure");
  expect(header).not.toContain(env.SESSION_KEY);
  expect(header).not.toContain("@");
  const cookie = header.split(";")[0];
  expect(await (await request("other=1; " + cookie)).read("play")).toBe("guest");
  expect(await (await request(cookie, { SESSION_KEY: "new".repeat(14) })).read("play")).toBeNull();
  expect(await (await request(await auth.issue("play", "guest", -1))).read("play")).toBeNull();
});

test("signup throttle buckets vary by connection without storing the address", async () => {
  const bucket = async ip => (await session(new Request("https://example.test/signup", {
    headers: { "CF-Connecting-IP": ip },
  }), env)).signupBucket();
  const first = await bucket("192.0.2.1");
  expect(first).toMatch(/^[0-9a-f]{64}$/);
  expect(first).not.toEqual(await bucket("192.0.2.2"));
});

test("guest cookies cannot be renamed, edited or used past expiry", async () => {
  const auth = await request();
  const token = "q".repeat(32);
  const guest = (await auth.issue("qr", token, 120)).split(";")[0];
  expect(await (await request(guest)).read("qr")).toBe(token);
  expect(await (await request(guest.replace("-qr=", "-play="))).read("play")).toBeNull();
  expect(await (await request(guest.replace(token, "guest"))).read("qr")).toBeNull();
  expect(await (await request(await auth.issue("qr", token, -1))).read("qr")).toBeNull();
  expect(await (await request("__Host-6ix-qr=malformed")).read("qr")).toBeNull();
});
