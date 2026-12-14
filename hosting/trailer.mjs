import { createHash } from "node:crypto";
import { join } from "node:path";

// only the cleared, web-sized edit may replace the effects-only checkout.
const approved = "0e2cdcdf5dbf12a306243b9daf7e9a7ee0c904fa19f4c41fb1806c30d7acdb18";
const release = join(import.meta.dir, "../.exact/launch/release/trailer.mp4");

export async function stageMusicCaptions(assets) {
  const target = join(assets, "media/trailer.vtt");
  const captions = await Bun.file(target).text();
  const cue = '00:00:00.000 --> 00:00:02.490\n[“Know Yourself” by Drake]\n[Engine revs as a car rushes past]';
  if (!captions.startsWith("WEBVTT\n\n00:00:00.343 --> 00:00:02.490\n")) {
    throw Error("check the opening trailer cue against the music edit");
  }
  await Bun.write(target, ["WEBVTT", cue, ...captions.split("\n\n").slice(2)].join("\n\n"));
}

export async function stageTrailer(assets, required, source = release) {
  const file = Bun.file(source);
  if (!(await file.exists())) {
    if (required) throw Error("missing approved trailer at " + source);
    return;
  }
  const bytes = await file.bytes();
  if (createHash("sha256").update(bytes).digest("hex") !== approved) {
    throw Error("unexpected trailer edit at " + source);
  }
  await Bun.write(join(assets, "media/trailer.mp4"), bytes);
  await stageMusicCaptions(assets);
}
