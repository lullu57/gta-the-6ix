import { DurableObject } from "cloudflare:workers";

const windowMs = 10 * 60 * 1000;
const retentionMs = 365 * 24 * 60 * 60 * 1000;
const attemptsPerWindow = 20;

export function normalizeEmail(input) {
  if (typeof input !== "string" || input.length > 254 || /[\r\n]/.test(input)) return null;
  const email = input.trim();
  const [local, domain, extra] = email.split("@");
  if (extra !== undefined || !domain || !local || local.length > 64) return null;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) ||
      local.startsWith(".") || local.endsWith(".") || local.includes("..")) return null;
  const labels = domain.split(".");
  if (labels.length < 2 || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))) return null;
  return email.toLowerCase();
}

// only the worker may register interest. there is no public lookup or profile.
export class Signups extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS signups (
          email TEXT PRIMARY KEY NOT NULL,
          signed_up_at TEXT NOT NULL,
          updates_requested INTEGER NOT NULL CHECK (updates_requested IN (0, 1))
        );
        CREATE INDEX IF NOT EXISTS signups_by_date ON signups (signed_up_at);
        CREATE TABLE IF NOT EXISTS signup_limits (
          bucket TEXT PRIMARY KEY NOT NULL,
          attempts INTEGER NOT NULL,
          expires_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS limits_by_expiry ON signup_limits (expires_at);
      `);
    });
  }

  async register(input, updates, bucket) {
    const email = normalizeEmail(input);
    if (!email || typeof updates !== "boolean" ||
        typeof bucket !== "string" || !/^[a-zA-Z0-9_-]{16,128}$/.test(bucket)) return "invalid";

    const alarm = await this.ctx.storage.getAlarm();
    const now = Date.now();
    const expires = (Math.floor(now / windowMs) + 1) * windowMs;
    // count retries as well as new signups. keep both writes in one synchronous turn.
    const attempt = this.sql.exec(`
      INSERT INTO signup_limits (bucket, attempts, expires_at) VALUES (?, 1, ?)
      ON CONFLICT(bucket) DO UPDATE SET
        attempts = CASE WHEN expires_at <= ? THEN 1 ELSE attempts + 1 END,
        expires_at = excluded.expires_at
      WHERE expires_at <= ? OR attempts < ?
      RETURNING attempts
    `, bucket, expires, now, now, attemptsPerWindow).toArray();
    if (!attempt.length) return "limited";

    // an unverified repeat cannot change interest or extend retention.
    this.sql.exec(`
      INSERT INTO signups (email, signed_up_at, updates_requested) VALUES (?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET
        signed_up_at = excluded.signed_up_at, updates_requested = excluded.updates_requested
      WHERE signed_up_at <= ?
    `, email, new Date(now).toISOString(), Number(updates), new Date(now - retentionMs).toISOString());
    if (alarm === null || alarm > expires) await this.ctx.storage.setAlarm(expires);
    return "ok";
  }

  async alarm() {
    const now = Date.now();
    this.sql.exec("DELETE FROM signup_limits WHERE expires_at <= ?", now);
    this.sql.exec("DELETE FROM signups WHERE signed_up_at <= ?", new Date(now - retentionMs).toISOString());
    const limit = this.sql.exec("SELECT MIN(expires_at) AS deadline FROM signup_limits").one().deadline;
    const oldest = this.sql.exec("SELECT MIN(signed_up_at) AS signup FROM signups").one().signup;
    const deadline = Math.min(limit ?? Infinity, oldest ? Date.parse(oldest) + retentionMs : Infinity);
    if (Number.isFinite(deadline)) await this.ctx.storage.setAlarm(deadline);
  }
}
