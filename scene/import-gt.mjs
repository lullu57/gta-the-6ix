// bun scene/import-gt.mjs [local copy of the pinned source glb]
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { prune } from "@gltf-transform/functions";
import { join } from "node:path";

const origin = "https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept";
const url =
  "https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/CarConcept/glTF-Binary/CarConcept.glb";
const source = process.argv[2] ? Bun.file(process.argv[2]) : await fetch(url);
const data = new Uint8Array(await source.arrayBuffer());
const hash = new Bun.CryptoHasher("sha256").update(data).digest("hex");
if (hash !== "c272098089d78c5cd9fd9f24ff50ee8acf8d932c55f2d55fc10adb6c8998966b")
  throw new Error("Unexpected model revision. Check the license and texture assignments before importing.");

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.readBinary(data);
const root = doc.getRoot();
const images = root.listTextures();
// the license excludes the marks printed on the plate and tyre sidewalls.
// remove the image resources entirely, including their emissive references.
const excluded = [images[3], images[10]];
for (const t of excluded) t.dispose();
for (const n of root.listNodes()) {
  if (["InteriorSteeringEmblem", "License Plate", "BodyWindshieldWipers"].includes(n.getName())) n.dispose();
  if (/^Wheel(Front|Rear)[LR]$/.test(n.getName())) {
    // cancel the show car steering and expose a straight axle for our wheel rig.
    n.setRotation([0, 0, 0, 1]);
  }
}
for (const m of root.listMaterials()) {
  if (m.getName() === "Tireside") m.setBaseColorFactor([0.018, 0.019, 0.022, 1]);
  if (!m.getEmissiveTexture() && !/light$/.test(m.getName())) m.setEmissiveFactor([0, 0, 0]);
  if (m.getName() === "Glass") {
    // a tinted reflective surface avoids an additional full-city transmission pass.
    m.setExtension("KHR_materials_transmission", null);
    m.setAlphaMode("BLEND")
      .setDoubleSided(false)
      .setBaseColorFactor([0.025, 0.046, 0.065, 0.63])
      .setRoughnessFactor(0.12);
  }
}
for (const ext of root.listExtensionsUsed()) {
  if (["KHR_materials_variants", "KHR_materials_transmission"].includes(ext.extensionName)) ext.dispose();
}
root.getAsset().copyright =
  "Car Concept by Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH. Based on Unity Fan's CC0 Concept Car 004. CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ | " +
  origin +
  " | Adapted for The 6ix: removed marks, changed glazing, materials and wheel transforms.";
await doc.transform(prune());
const bytes = await io.writeBinary(doc);
for (const logo of excluded)
  if (logo.getImage() && Buffer.from(bytes).includes(logo.getImage()))
    throw new Error("unexpected logo texture");
await Bun.write(join(import.meta.dir, "../deck/vector-gt.glb"), bytes);
console.log(bytes.byteLength, "bytes", root.listTextures().length, "textures");
