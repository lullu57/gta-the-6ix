import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { packMedia } from "./pack-media.mjs";
import { serveMedia } from "./media.js";

const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const url = "https://example.test/deck/toronto%20city.glb";
const limit = 20 * 1024 * 1024;

test("packing leaves small binaries untouched and serves the original large binary", async () => {
  const root = await mkdtemp(join(tmpdir(), "media-test-"));
  try {
    const bytes = new Uint8Array(limit + 419);
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251;
    const small = join(root, "exact.bin");
    const glb = join(root, "deck", "toronto city.glb");
    await Bun.write(small, bytes.subarray(0, limit));
    await Bun.write(glb, bytes);
    const manifest = JSON.parse(JSON.stringify(await packMedia(root)));
    const path = new URL(url).pathname;
    expect(Object.keys(manifest)).toEqual([path]);
    expect(await Bun.file(glb).exists()).toBe(false);
    expect(Bun.file(small).size).toBe(limit);
    const { size, parts, etag } = manifest[path];
    expect(size).toBe(bytes.length);
    expect(parts.length).toBe(2);
    expect(etag).toBe('"' + sha(bytes) + '"');
    for (const part of parts) {
      const file = Bun.file(join(root, part));
      expect(file.size).toBeLessThanOrEqual(limit);
      expect(part).toBe("/_parts/" + sha(await file.bytes()) + ".bin");
    }
    expect(await readdir(join(root, "_parts"))).toHaveLength(2);

    const fetched = [];
    const assets = {
      async fetch(request) {
        const part = new URL(request.url);
        expect(request.headers.get("Accept-Encoding")).toBe("identity");
        expect(request.headers.has("Cookie")).toBe(false);
        expect(part.search).toBe("");
        fetched.push(part.pathname);
        return new Response(Bun.file(join(root, part.pathname)));
      },
    };
    const request = new Request(url + "?v=2", { headers: { Cookie: "session=private" } });
    const response = await serveMedia(request, assets, manifest[path]);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("model/gltf-binary");
    expect(response.headers.get("Content-Length")).toBe(String(bytes.length));
    expect(sha(await response.bytes())).toBe(sha(bytes));
    expect(fetched).toEqual(parts);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("short clips, ambient audio and radio tracks support byte ranges", async () => {
  const root = await mkdtemp(join(tmpdir(), "preview-test-"));
  try {
    const files = {
      "/media/drift.mp4": "video/mp4",
      "/media/ambience.m4a": "audio/mp4",
      "/deck/radio/junction-1.mp3": "audio/mpeg",
    };
    for (const path in files) await Bun.write(join(root, path), "abcd");
    const manifest = await packMedia(root);
    const assets = { fetch: async request => new Response(Bun.file(join(root, new URL(request.url).pathname))) };
    for (const [path, type] of Object.entries(files)) {
      expect(manifest[path]?.type).toBe(type);
      const request = new Request(new URL(path, url), { headers: { Range: "bytes=0-1" } });
      const response = await serveMedia(request, assets, manifest[path]);
      expect(response.status).toBe(206);
      expect(response.headers.get("Content-Type")).toBe(type);
      expect(response.headers.get("Accept-Ranges")).toBe("bytes");
      expect(response.headers.get("Content-Range")).toBe("bytes 0-1/4");
      expect(await response.text()).toBe("ab");
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

const movie = {
  type: "video/mp4", size: 10, partSize: 4, etag: '"version"',
  parts: ["/_parts/a.bin", "/_parts/b.bin", "/_parts/c.bin"],
};

function serve(headers, honorRange = false, method = "GET") {
  const fetched = [];
  const assets = {
    async fetch(request) {
      const index = movie.parts.indexOf(new URL(request.url).pathname);
      const bytes = ["abcd", "efgh", "ij"][index];
      const range = request.headers.get("Range");
      fetched.push([index, range]);
      if (!honorRange || !range) return new Response(bytes);
      const [, start, end] = /bytes=(\d+)-(\d+)/.exec(range);
      return new Response(bytes.slice(+start, +end + 1), {
        status: 206,
        headers: { "Content-Range": "bytes " + start + "-" + end + "/" + bytes.length },
      });
    },
  };
  const request = new Request(url, { method, headers });
  return { fetched, result: serveMedia(request, assets, movie) };
}

for (const honor of [true, false]) {
  test("video seeks preserve bytes when asset binding " + (honor ? "honors" : "ignores") + " ranges", async () => {
    const { result, fetched } = serve({ Range: "bytes=2-8", "If-Range": movie.etag }, honor);
    const response = await result;
    expect(response.status).toBe(206);
    expect(response.headers.get("Content-Type")).toBe("video/mp4");
    expect(response.headers.get("Content-Length")).toBe("7");
    expect(response.headers.get("Content-Range")).toBe("bytes 2-8/10");
    expect(await response.text()).toBe("cdefghi");
    expect(fetched).toEqual([[0, "bytes=2-3"], [1, null], [2, "bytes=0-0"]]);

    for (const [range, text] of [["0-1", "ab"], ["-1", "j"], ["4-", "efghij"], ["8-50", "ij"]]) {
      const seek = await serve({ Range: "bytes=" + range }, honor).result;
      expect(seek.status).toBe(206);
      expect(await seek.text()).toBe(text);
    }
  });
}

test("metadata, validators, and unsatisfiable ranges avoid unnecessary reads", async () => {
  const head = serve({}, false, "HEAD");
  const response = await head.result;
  expect(response.headers.get("Content-Length")).toBe("10");
  expect(response.headers.get("Accept-Ranges")).toBe("bytes");
  expect(response.body).toBeNull();
  expect(head.fetched).toEqual([]);
  for (const range of ["10-", "5-3", "-0", "-"]) {
    const { result, fetched } = serve({ Range: "bytes=" + range });
    const error = await result;
    expect(error.status).toBe(416);
    expect(error.headers.get("Content-Range")).toBe("bytes */10");
    expect(fetched).toEqual([]);
  }
  const cached = serve({ "If-None-Match": movie.etag });
  expect((await cached.result).status).toBe(304);
  expect(cached.fetched).toEqual([]);
  const stale = await serve({ Range: "bytes=0-1", "If-Range": '"old"' }).result;
  expect(stale.status).toBe(200);
  expect(await stale.text()).toBe("abcdefghij");
});

test("a cancelled request stops before reading more parts", async () => {
  const { result, fetched } = serve({});
  const response = await result;
  await response.body.cancel();
  await Bun.sleep(0);
  expect(fetched).toEqual([[0, null]]);
});
