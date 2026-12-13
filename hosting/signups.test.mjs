import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir, worker, base;
const bucket = "a".repeat(64);
const retention = 365 * 86400000;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "signups-"));
  const reservation = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = String(reservation.port);
  base = "http://127.0.0.1:" + port;
  await reservation.stop(true);

  // only this isolated fixture can inspect sql or advance an expiry.
  await Bun.write(join(dir, "signups.js"), Bun.file(join(import.meta.dir, "signups.js")));
  await Bun.write(join(dir, "fixture.mjs"), `
    import { Signups as Registry } from "./signups.js";
    export class Signups extends Registry {
      async inspect(email) {
        return {
          count: this.sql.exec("SELECT COUNT(*) AS n FROM signups").one().n,
          record: this.sql.exec("SELECT signed_up_at, updates_requested FROM signups WHERE email = ?", email).toArray()[0],
          buckets: this.sql.exec("SELECT attempts FROM signup_limits ORDER BY attempts").toArray(),
          alarm: await this.ctx.storage.getAlarm(),
        };
      }
      async expire(email) {
        this.sql.exec("UPDATE signups SET signed_up_at = ? WHERE email = ?", new Date(0).toISOString(), email);
        this.sql.exec("UPDATE signup_limits SET expires_at = 0");
        await this.ctx.storage.setAlarm(Date.now());
      }
    }
    export default {
      async fetch(req, env) {
        if (req.method === "GET") return new Response("ready");
        const { name, action, args } = await req.json();
        const stub = env.SIGNUPS.getByName(name);
        if (action === "inspect") return Response.json(await stub.inspect(...args));
        if (action === "expire") {
          await stub.expire(...args);
          return Response.json(true);
        }
        return Response.json(await stub.register(...args));
      }
    };
  `);
  await Bun.write(join(dir, "wrangler.json"), JSON.stringify({
    name: "signups-test", main: "fixture.mjs", compatibility_date: "2026-06-01",
    durable_objects: { bindings: [{ name: "SIGNUPS", class_name: "Signups" }] },
    migrations: [{ tag: "v1", new_sqlite_classes: ["Signups"] }],
  }));
  worker = Bun.spawn([
    join(import.meta.dir, "node_modules/.bin/wrangler"), "dev", "--local",
    "--ip", "127.0.0.1", "--port", port, "--inspector-port", "0",
    "--show-interactive-dev-session=false", "--log-level", "error",
  ], {
    cwd: dir, env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdout: "ignore", stderr: "inherit",
  });
  for (let i = 0; i < 450 && worker.exitCode === null; i++) {
    const ready = await fetch(base).catch(() => null);
    if (ready?.ok && await ready.text() === "ready") return;
    await Bun.sleep(100);
  }
  throw Error("local signups worker did not start");
}, 50000);

afterAll(async () => {
  if (worker) {
    worker.kill();
    await worker.exited;
  }
  if (dir) await rm(dir, { recursive: true, force: true });
});

async function call(name, action, ...args) {
  const response = await fetch(base, { method: "POST", body: JSON.stringify({ name, action, args }) });
  expect(response.status).toBe(200);
  return response.json();
}

test("unverified repeats cannot alter the original signup or its timestamp", async () => {
  const email = "test.o'neal+one@example.test";
  const start = Date.now();
  expect(await call("original", "register", " " + email.toUpperCase() + " ", false, bucket)).toBe("ok");
  const first = await call("original", "inspect", email);
  expect(first.count).toBe(1);
  expect(first.record.updates_requested).toBe(0);
  expect(Date.parse(first.record.signed_up_at)).toBeWithin(start, Date.now() + 1);
  expect(first.record.signed_up_at).toEndWith("Z");
  const responses = await Promise.all(Array.from({ length: 5 }, () =>
    call("original", "register", email, true, bucket)));
  expect(responses.every(status => status === "ok")).toBe(true);
  const after = await call("original", "inspect", email);
  expect(after.count).toBe(1);
  expect(after.record).toEqual(first.record);
  expect(after.buckets).toEqual([{ attempts: 6 }]);
});

test("malformed fields do not reach persistent storage", async () => {
  const bad = ["", null, 2, "@example.test", "bad@one", "bad@@example.test", "u@-example.test",
    "two words@example.test", "foo..bar@example.test", "u@example.test\n", "x".repeat(65) + "@example.test"];
  for (const email of bad) expect(await call("bad", "register", email, false, bucket)).toBe("invalid");
  expect(await call("bad", "register", "test@example.test", "yes", bucket)).toBe("invalid");
  expect(await call("bad", "register", "test@example.test", false, "127.0.0.1")).toBe("invalid");
  expect(await call("bad", "inspect", "test@example.test")).toEqual({ count: 0, buckets: [], alarm: null });
});

test("burst limits persist across concurrent calls and stay independent by bucket", async () => {
  const results = await Promise.all(Array.from({ length: 25 }, (_, i) =>
    call("burst", "register", "test" + i + "@example.test", false, bucket)));
  expect(results.filter(status => status === "ok")).toHaveLength(20);
  expect(results.filter(status => status === "limited")).toHaveLength(5);
  const email = "other@example.test";
  expect(await call("burst", "register", email, true, "b".repeat(43))).toBe("ok");
  const state = await call("burst", "inspect", email);
  expect(state.count).toBe(21);
  expect(state.record.updates_requested).toBe(1);
  expect(state.buckets).toEqual([{ attempts: 1 }, { attempts: 20 }]);
}, 15000);

test("workerd alarms remove expired buckets and signups and schedule the remaining record", async () => {
  const fresh = "fresh@example.test", old = "old@example.test";
  await call("expiry", "register", fresh, false, bucket);
  await call("expiry", "register", old, true, bucket);
  const before = await call("expiry", "inspect", fresh);
  expect(before.alarm).toBeWithin(Date.parse(before.record.signed_up_at), Date.now() + 600001);
  await call("expiry", "expire", old);
  for (let i = 0; i < 80; i++) {
    const state = await call("expiry", "inspect", fresh);
    if (state.count === 1) {
      expect(state.record).toEqual(before.record);
      expect(state.buckets).toEqual([]);
      expect(state.alarm).toBe(Date.parse(before.record.signed_up_at) + retention);
      return;
    }
    await Bun.sleep(50);
  }
  throw Error("expiry alarm did not run");
}, 10000);
