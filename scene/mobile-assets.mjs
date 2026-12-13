// run bun scene/mobile-assets.mjs after replacing a car, a material or the regional survey.
// shrink before delivery so a phone never has to decode the desktop texture first.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const deck = join(import.meta.dir, "../deck");
const cars = join(deck, "mobile");
const materials = join(deck, "materials");
await mkdir(cars, { recursive: true });
await mkdir(join(materials, "mobile"), { recursive: true });
for (const i of [0, 1]) {
  await sharp(join(deck, `region-${i}.webp`))
    .resize(1024, 1536)
    .webp({ quality: 88, alphaQuality: 100 })
    .toFile(join(deck, `region-${i}-mobile.webp`));
}
for (const file of (await readdir(materials)).filter((name) => name.endsWith(".jpg"))) {
  await sharp(join(materials, file))
    .resize(file === "asphalt_02_Diffuse.jpg" ? 1024 : 512)
    .jpeg({ quality: 92, chromaSubsampling: "4:4:4" })
    .toFile(join(materials, "mobile", file));
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const file of ["realistic-modern-car.glb", "red-crossover-suv.glb", "vector-gt.glb"]) {
  const model = await io.read(join(deck, file));
  for (const texture of model.getRoot().listTextures()) {
    if (Math.max(...texture.getSize()) <= 1024) continue;
    const image = sharp(texture.getImage()).resize(1024, 1024, { fit: "inside" });
    if (texture.getMimeType() === "image/jpeg") image.jpeg({ quality: 92, chromaSubsampling: "4:4:4" });
    texture.setImage(await image.toBuffer());
  }
  await io.write(join(cars, file), model);
}
