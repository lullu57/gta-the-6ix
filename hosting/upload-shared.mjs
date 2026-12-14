import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sharedPath } from "./shared-store.js";

const partPath = /^\/_parts\/[a-f0-9]{64}\.bin$/;

// take a verified snapshot before the first upload. staging can be replaced
// during a release, and the private bucket stores whole objects, not parts.
export async function prepareShared(build, directory) {
  const { objects } = await Bun.file(join(build, "shared.json")).json();
  const media = await Bun.file(join(build, "media.json")).json();
  const files = [];
  for (const [path, { size, type, etag }] of Object.entries(objects)) {
    const match = sharedPath.exec(path);
    if (!match || etag !== '"' + match[1] + '"' || !size) throw Error("invalid shared object " + path);
    const parts = media[path]?.parts;
    if (parts && !parts.every(part => partPath.test(part))) throw Error("invalid media parts for " + path);
    const file = join(directory, path.slice("/_shared/".length));
    const writer = Bun.file(file).writer();
    try {
      for (const source of parts ?? [path]) {
        for await (const bytes of Bun.file(join(build, "assets", source)).stream()) writer.write(bytes);
      }
    } finally {
      await writer.end();
    }
    const hash = createHash("sha256");
    for await (const bytes of Bun.file(file).stream()) hash.update(bytes);
    if (Bun.file(file).size !== size || hash.digest("hex") !== match[1]) throw Error("corrupt shared object " + path);
    files.push({ path, file, type, size });
  }
  if (!files.length) throw Error("no shared objects staged");
  return files;
}

if (import.meta.main) {
  const [mode = "--dry-run", bucket, ...extra] = Bun.argv.slice(2);
  const valid = mode === "--dry-run" ? !bucket :
    ["--local", "--remote"].includes(mode) && /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket ?? "");
  if (!valid || extra.length) throw Error("usage: bun upload-shared.mjs [--dry-run | --local bucket | --remote bucket]");
  const temp = await mkdtemp(join(tmpdir(), "shared-upload-"));
  try {
    const files = await prepareShared(join(import.meta.dir, ".build"), temp);
    console.log("verified", files.length, "shared objects,", files.reduce((sum, f) => sum + f.size, 0), "bytes");
    if (mode !== "--dry-run") {
      for (const { path, file, type } of files) {
        const child = Bun.spawn([
          process.execPath, "run", "wrangler", "r2", "object", "put", bucket + path, mode,
          "--file", file, "--content-type", type, "--cache-control", "private, no-cache, no-transform",
        ], { cwd: import.meta.dir, stdout: "inherit", stderr: "inherit" });
        if (await child.exited !== 0) throw Error("failed to upload " + path);
      }
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
