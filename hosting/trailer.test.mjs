import { expect, test } from "bun:test";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stageMusicCaptions, stageTrailer } from "./trailer.mjs";

async function withTrailer(check) {
  const root = await mkdtemp(join(tmpdir(), "trailer-"));
  const movie = join(root, "media/trailer.mp4");
  const text = join(root, "media/trailer.vtt");
  try {
    await mkdir(join(root, "media"));
    await copyFile(join(import.meta.dir, "../launch/public/media/trailer.vtt"), text);
    await Bun.write(movie, "game sounds");
    await check({ root, movie, text });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("local checkouts can use effects, release builds require the approved cut", () =>
  withTrailer(async ({ root, movie, text }) => {
    const source = join(root, "missing.mp4");
    const original = await Bun.file(text).text();
    await stageTrailer(root, false, source);
    await expect(stageTrailer(root, true, source)).rejects.toThrow("missing approved trailer");
    await Bun.write(source, "unrelated edit");
    await expect(stageTrailer(root, true, source)).rejects.toThrow("unexpected trailer edit");
    expect(await Bun.file(movie).text()).toBe("game sounds");
    expect(await Bun.file(text).text()).toBe(original);
  }));

test("the music credit keeps the remaining game cues in sync", () =>
  withTrailer(async ({ root, text }) => {
    const original = (await Bun.file(text).text()).split("\n\n");
    await stageMusicCaptions(root);
    const cues = (await Bun.file(text).text()).split("\n\n");
    expect(cues[0]).toBe("WEBVTT");
    expect(cues[1]).toContain("“Know Yourself” by Drake");
    expect(cues.slice(2)).toEqual(original.slice(2));
  }));
