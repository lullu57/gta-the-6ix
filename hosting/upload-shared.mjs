import { createHash } from "node:crypto";
import { link, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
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

// the bucket release excludes all private shared objects, including media
// chunks unless a separate, non-shared file still needs one of those chunks.
export async function bucketAssets(build) {
  const media = await Bun.file(join(build, "media.json")).json();
  const exclude = new Set();
  for (const [key, value] of Object.entries(media)) {
    if (sharedPath.test(key)) for (const part of value.parts) exclude.add(part);
  }
  for (const [key, value] of Object.entries(media)) {
    if (!sharedPath.test(key)) for (const part of value.parts) exclude.delete(part);
  }
  const dest = join(build, "bucket-assets");
  await rm(dest, { recursive: true, force: true });
  async function visit(folder) {
    const source = join(build, "assets", folder);
    await mkdir(join(dest, folder));
    for (const entry of await readdir(source, { withFileTypes: true })) {
      const path = folder + "/" + entry.name;
      if (path === "/_shared" || exclude.has(path)) continue;
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) await link(join(source, entry.name), join(dest, path));
      else throw Error("unexpected staged entry " + path);
    }
  }
  await visit("");
}

if (import.meta.main) {
  const [mode = "--dry-run", bucket, ...extra] = Bun.argv.slice(2);
  const valid = mode === "--dry-run" ? !bucket :
    ["--local", "--remote"].includes(mode) && /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket ?? "");
  if (!valid || extra.length) throw Error("usage: bun upload-shared.mjs [--dry-run | --local bucket | --remote bucket]");
  const temp = await mkdtemp(join(tmpdir(), "shared-upload-"));
  try {
    const build = join(import.meta.dir, ".build");
    const manifest = await Bun.file(join(build, "shared.json")).text();
    const files = await prepareShared(build, temp);
    console.log("verified", files.length, "shared objects,", files.reduce((sum, f) => sum + f.size, 0), "bytes");
    if (mode !== "--dry-run") {
      const config = join(import.meta.dir, ".wrangler-r2-" + mode.slice(2) + ".jsonc");
      await rm(config, { force: true });
      for (const { path, file, type } of files) {
        const child = Bun.spawn([
          process.execPath, "run", "wrangler", "r2", "object", "put", bucket + path, mode,
          ...(mode === "--local" ? ["--persist-to", ".wrangler/world-state"] : []),
          "--file", file, "--content-type", type, "--cache-control", "private, no-cache, no-transform",
        ], { cwd: import.meta.dir, stdout: "inherit", stderr: "inherit" });
        if (await child.exited !== 0) throw Error("failed to upload " + path);
      }
      const settings = Bun.JSONC.parse(await Bun.file(join(import.meta.dir, "wrangler.jsonc")).text());
      settings.r2_buckets = [{ binding: "SHARED_ASSETS", bucket_name: bucket }];
      settings.assets.directory = "./.build/bucket-assets";
      await bucketAssets(build);
      if (manifest !== await Bun.file(join(build, "shared.json")).text()) throw Error("staged assets changed during upload");
      await Bun.write(config, JSON.stringify(settings, null, 2));
      console.log("bucket release prepared", config);
    }
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}
