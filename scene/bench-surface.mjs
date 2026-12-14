// bun scene/bench-surface.mjs /path/to/baseline
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { GLTFLoader, Scene } from "../deck/three.js";
import { surfaceHeight } from "../deck/spatial.js";

const baseline = await import(resolve(process.argv[2], "deck/spatial.js"));
const glb = await Bun.file(new URL("../deck/bremner.glb", import.meta.url)).arrayBuffer();
const { scene } = await new GLTFLoader().parseAsync(glb, "");
const path = scene.getObjectByName("path");
const versions = [baseline.surfaceHeight, surfaceHeight];
function init(fn) {
  const source = new Scene();
  source.add(path.clone());
  const sample = fn(source);
  sample(21.745, -268.604);
  return sample;
}
const [before, after] = versions.map(init);
const { position } = path.geometry.attributes;
let checked = 0;
for (let i = 0; i < position.count; i++) {
  const x = position.getX(i), z = position.getZ(i);
  for (const top of [0.2, 0.25]) {
    assert.equal(after(x, z, top), before(x, z, top));
    assert.equal(after(x + 0.47, z - 0.54, top), before(x + 0.47, z - 0.54, top));
    checked += 2;
  }
}
const times = [[], []];
for (let j = 0; j < 26; j++) {
  for (const i of j % 2 ? [1, 0] : [0, 1]) {
    const start = performance.now();
    init(versions[i]);
    const elapsed = performance.now() - start;
    if (j >= 5) times[i].push(elapsed);
  }
}
const [beforeMs, afterMs] = times.map(t => t.sort((a, b) => a - b)[10]);
console.log("Toronto sidewalk index + spawn sample", { checked, beforeMs, afterMs, speedup: beforeMs / afterMs });
