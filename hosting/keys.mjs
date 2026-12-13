import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const directory = join(import.meta.dir, "../.exact/hosting");
const secret = join(directory, "secret.json");
const dev = join(import.meta.dir, ".dev.vars");
const random = () => randomBytes(32).toString("base64url");
const options = { flag: "wx", mode: 0o600 };

await mkdir(directory, { recursive: true, mode: 0o700 });
if (!await Bun.file(secret).exists()) {
  await writeFile(secret, JSON.stringify({ BETA_KEY: random(), SESSION_KEY: random() }), options);
}
if (!await Bun.file(dev).exists()) {
  await writeFile(dev, "BETA_KEY=" + random() + "\nSESSION_KEY=" + random() + "\n", options);
}
const { BETA_KEY, SESSION_KEY } = await Bun.file(secret).json();
if (![BETA_KEY, SESSION_KEY].every(key => /^[\w-]{43}$/.test(key)) || BETA_KEY === SESSION_KEY) {
  throw Error("expected two distinct random keys in .exact/hosting/secret.json");
}
// only the invitation goes in the shareable file. keep the signing key on the host.
await writeFile(join(directory, "access-key.txt"), BETA_KEY + "\n", { mode: 0o600 });
