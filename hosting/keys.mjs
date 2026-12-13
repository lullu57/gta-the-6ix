import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const directory = join(import.meta.dir, "../.exact/hosting");
const secret = join(directory, "session.json");
const dev = join(import.meta.dir, ".dev.vars");
const random = () => randomBytes(32).toString("base64url");
const options = { flag: "wx", mode: 0o600 };

await mkdir(directory, { recursive: true, mode: 0o700 });
if (!await Bun.file(secret).exists()) {
  const legacy = Bun.file(join(directory, "secret.json"));
  const SESSION_KEY = await legacy.exists() ? (await legacy.json()).SESSION_KEY : random();
  if (!SESSION_KEY) throw Error("missing signing key");
  await writeFile(secret, JSON.stringify({ SESSION_KEY }), options);
}
if (!await Bun.file(dev).exists()) {
  await writeFile(dev, "SESSION_KEY=" + random() + "\n", options);
}
const keys = await Bun.file(secret).json();
const { SESSION_KEY } = keys;
if (!/^[\w-]{43}$/.test(SESSION_KEY)) {
  throw Error("invalid session key in .exact/hosting/session.json");
}
// keep guest and account signing keys independent and stable across deployments.
if (!keys.BETTER_AUTH_SECRET) {
  keys.BETTER_AUTH_SECRET = random();
  await writeFile(secret, JSON.stringify(keys), { mode: 0o600 });
}
if (!/^BETTER_AUTH_SECRET=/m.test(await Bun.file(dev).text())) {
  await writeFile(dev, "\nBETTER_AUTH_SECRET=" + random() + "\n", { flag: "a", mode: 0o600 });
}
