import { expect, test } from "bun:test";
import { session } from "./session.js";

const env = { SESSION_KEY: "private".repeat(6) };
const request = (cookie = "", keys = env) =>
  session(new Request("https://example.test/play/", { headers: { Cookie: cookie } }), keys);

test("asset access is bound to the login and never contains the session token", async () => {
  const login = "__Secure-six-player.session_token=fixture";
  const auth = await request(login);
  const header = await auth.issue("play", "verified", 600);
  expect(header).toStartWith("__Host-6ix-play=verified.");
  expect(header).toContain("Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=600");
  expect(header).not.toContain(env.SESSION_KEY);
  expect(header).not.toContain("fixture");
  const cookie = header.split(";")[0];
  const valid = login + "; " + cookie;
  expect(await (await request(valid)).read("play")).toBe("verified");
  expect(await (await request(cookie)).read("play")).toBeNull();
  expect(await (await request(valid.replace("fixture", "different"))).read("play")).toBeNull();
  expect(await (await request(valid, { SESSION_KEY: "new".repeat(14) })).read("play")).toBeNull();
  const expired = await auth.issue("play", "verified", -1);
  expect(await (await request(login + "; " + expired)).read("play")).toBeNull();
  expect(auth.clear("play")).toBe("__Host-6ix-play=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0");
});

test("qr grants cannot be renamed, edited or used past expiry", async () => {
  const auth = await request();
  const token = "q".repeat(32);
  const guest = (await auth.issue("qr", token, 120)).split(";")[0];
  expect(await (await request(guest)).read("qr")).toBe(token);
  expect(await (await request(guest.replace("-qr=", "-play="))).read("play")).toBeNull();
  expect(await (await request(guest.replace(token, "guest"))).read("qr")).toBeNull();
  expect(await (await request(await auth.issue("qr", token, -1))).read("qr")).toBeNull();
  expect(await (await request("__Host-6ix-qr=malformed")).read("qr")).toBeNull();
});
