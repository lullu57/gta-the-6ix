import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sharedPath } from "./shared-store.js";

// read back the exact keys in the release, independent of r2 usage reports.
const [mode, ...extra] = Bun.argv.slice(2);
if (!["--local", "--remote"].includes(mode) || extra.length) throw Error("usage: bun verify-shared.mjs --local | --remote");
const config = await Bun.file(join(import.meta.dir, ".wrangler-r2-" + mode.slice(2) + ".jsonc")).json();
const bucket = config.r2_buckets.find(b => b.binding === "SHARED_ASSETS").bucket_name;
const { objects } = await Bun.file(join(import.meta.dir, ".build/shared.json")).json();
const queue = Object.entries(objects);
if (!queue.length) throw Error("no staged objects to verify");
const temp = await mkdtemp(join(tmpdir(), "shared-readback-"));
let verified = 0;
try {
  for (const [path, { size }] of queue) {
    const match = sharedPath.exec(path);
    if (!match) throw Error("unexpected shared key " + path);
    const destination = join(temp, match[1]);
    const child = Bun.spawn([
      process.execPath, "run", "wrangler", "r2", "object", "get", bucket + path, mode, "--file", destination,
      ...(mode === "--local" ? ["--persist-to", ".wrangler/world-state"] : []),
    ], { cwd: import.meta.dir, stdout: "ignore", stderr: "inherit" });
    if (await child.exited !== 0) throw Error("missing " + path);
    const file = Bun.file(destination);
    const sha = createHash("sha256");
    for await (const chunk of file.stream()) sha.update(chunk);
    if (file.size !== size || sha.digest("hex") !== match[1]) throw Error("content mismatch for " + path);
    verified += size;
  }
  console.log("verified", queue.length, "objects and", verified, "bytes from", mode, bucket);
} finally {
  await rm(temp, { recursive: true, force: true });
}
