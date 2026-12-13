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
const { SESSION_KEY } = await Bun.file(secret).json();
if (!/^[\w-]{43}$/.test(SESSION_KEY)) {
  throw Error("invalid session key in .exact/hosting/session.json");
}
