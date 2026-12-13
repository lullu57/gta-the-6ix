import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { betterAuth } from "better-auth";
import { authenticate } from "./accounts.js";
import { accountOptions } from "./auth-config.js";

// stand in for the identity provider only. exercise the real oauth state,
// secure cookies, token exchange, migrations and session lookup over https.
async function provider(client, nonce) {
  const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" };
  const keys = await crypto.subtle.generateKey({
    ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]),
  }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "RS256", typ: "JWT", kid: "fixture" });
  const profile = encode({
    sub: "test-driver", iss: "https://accounts.google.com", aud: client, nonce, iat: now, exp: now + 300,
    name: "Test Driver", email: "driver@example.invalid", email_verified: true,
  });
  const input = header + "." + profile;
  const signature = await crypto.subtle.sign(algorithm, keys.privateKey, Buffer.from(input));
  const idToken = input + "." + Buffer.from(signature).toString("base64url");
  return async url => {
    if (String(url) === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "test", token_type: "Bearer", expires_in: 300, id_token: idToken });
    }
    if (String(url) === "https://www.googleapis.com/oauth2/v3/certs") {
      return Response.json({ keys: [{ ...jwk, kid: "fixture", use: "sig" }] });
    }
    throw Error("unexpected provider request");
  };
}

test("google callback establishes an https session and returns to the selected start", async () => {
  const origin = "https://game.example.test";
  using db = new Database(":memory:");
  for (const name of ["0001_better_auth", "0002_players", "0003_driver_profiles"]) {
    db.exec(await Bun.file(import.meta.dir + "/migrations/" + name + ".sql").text());
  }
  const env = {
    ACCOUNT_ORIGIN: origin, PLAYERS: db, DRIVES: {}, BETTER_AUTH_SECRET: crypto.randomUUID(),
    GOOGLE_CLIENT_ID: "test.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "fixture",
  };
  const callbackURL = "/account/?next=" + encodeURIComponent("/play/?start=union");
  const body = JSON.stringify({ provider: "google", callbackURL: callbackURL + "&online=1" });
  const response = await authenticate(new Request(origin + "/api/auth/sign-in/social", {
    method: "POST", body,
    headers: { Origin: origin, "Content-Type": "application/json", "Content-Length": String(body.length) },
  }), env, path => path);
  expect(response.status).toBe(200);
  const { searchParams, hostname } = new URL((await response.json()).url);
  expect(hostname).toBe("accounts.google.com");
  const callback = new URL(searchParams.get("redirect_uri"));
  expect(callback.href).toBe(origin + "/api/auth/callback/google");
  callback.searchParams.set("code", "test-code");
  callback.searchParams.set("state", searchParams.get("state"));
  const cookies = res => res.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const original = globalThis.fetch;
  let result;
  try {
    globalThis.fetch = await provider(env.GOOGLE_CLIENT_ID, searchParams.get("nonce"));
    result = await authenticate(new Request(callback, { headers: { Cookie: cookies(response) } }), env);
  } finally {
    globalThis.fetch = original;
  }
  expect(result.status).toBe(302);
  expect(new URL(result.headers.get("location"), origin).href).toBe(origin + callbackURL);
  const session = result.headers.getSetCookie().find(c => c.startsWith("__Secure-six-player.session_token="));
  expect(session).toContain("HttpOnly");
  expect(session).toContain("Secure;");
  const auth = betterAuth(accountOptions(env, origin));
  const restored = await auth.api.getSession({ headers: new Headers({ Cookie: cookies(result) }) });
  expect(restored.user.emailVerified).toBe(true);
  expect(restored.user.email).toBe("driver@example.invalid");
});

test("founding numbers respect signup order and never get reassigned", async () => {
  using db = new Database(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const migrate = async file => db.exec(await Bun.file(import.meta.dir + "/migrations/" + file + ".sql").text());
  await migrate("0001_better_auth");
  await migrate("0002_players");
  function driver(id, time) {
    db.run("INSERT INTO user(id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)",
      id, id, id + "@example.invalid", time, time);
    db.run("INSERT INTO players(id, auth_user_id, name, created_at) VALUES (?, ?, ?, ?)", id, id, id, time);
  }
  driver("later", 2);
  driver("first", 1);
  driver("second", 1);
  await migrate("0003_driver_profiles");
  const profiles = () => db.query("SELECT player_id, number FROM driver_profiles ORDER BY number").values();
  expect(profiles()).toEqual([["first", 1], ["second", 2], ["later", 3]]);
  db.run("DELETE FROM user WHERE id = 'later'");
  driver("new", 3);
  expect(profiles()).toEqual([["first", 1], ["second", 2], ["new", 4]]);
  const claim = db.query("UPDATE OR IGNORE driver_profiles SET username = ? WHERE player_id = ? RETURNING number");
  expect(claim.values("BaySt", "first")).toEqual([[1]]);
  expect(claim.values("King_St", "second")).toEqual([[2]]);
  expect(claim.values("BAYST", "second")).toEqual([]);
  expect(claim.values("King_St", "new")).toEqual([]);
  for (const invalid of ["ok", "King St", "0".repeat(17)]) expect(claim.values(invalid, "new")).toEqual([]);
  expect(claim.values("Queen", "first")).toEqual([[1]]);
  expect(claim.values("bayst", "new")).toEqual([[4]]);
});
