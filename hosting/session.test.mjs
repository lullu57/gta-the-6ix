import { expect, test } from "bun:test";
import { session } from "./session.js";

const env = { BETA_KEY: "invite".repeat(7), SESSION_KEY: "private".repeat(6) };
const request = (cookie = "", keys = env) =>
  session(new Request("https://example.test/play/", { headers: { Cookie: cookie } }), keys);

test("only the invitation unlocks the game and neither secret is in the session", async () => {
  const auth = await request();
  expect(await auth.matches(env.BETA_KEY)).toBe(true);
  expect(await auth.matches(env.SESSION_KEY)).toBe(false);
  expect(await auth.matches(env.BETA_KEY.slice(1))).toBe(false);
  const header = await auth.issue("beta", "member", 600);
  expect(header).toStartWith("__Host-6ix-beta=");
  expect(header).toContain("Path=/; HttpOnly; SameSite=Lax; Max-Age=600; Secure");
  for (const value of Object.values(env)) expect(header).not.toContain(value);
  const cookie = header.split(";")[0];
  expect(await (await request("other=1; " + cookie)).read("beta")).toBe("member");
  expect(await (await request(cookie, { ...env, SESSION_KEY: env.BETA_KEY })).read("beta")).toBeNull();
});

test("guest cookies cannot be renamed, edited or used past expiry", async () => {
  const auth = await request();
  const token = "q".repeat(32);
  const guest = (await auth.issue("qr", token, 120)).split(";")[0];
  expect(await (await request(guest)).read("qr")).toBe(token);
  expect(await (await request(guest.replace("-qr=", "-beta="))).read("beta")).toBeNull();
  expect(await (await request(guest.replace(token, "member"))).read("qr")).toBeNull();
  expect(await (await request(await auth.issue("qr", token, -1))).read("qr")).toBeNull();
  expect(await (await request("__Host-6ix-qr=malformed")).read("qr")).toBeNull();
});
