// the flight surface and the chart share the same projected regional map.
import * as T from "./three.js";
import { mobile } from "./mobile.js";
import { canvasMap, randomStream } from "./surfaces.js";
import { createAerialLights } from "./aerial-lights.js";
import { attachNightWindows } from "./night-windows.js";
import { skyName } from "./time.js";

export async function loadRegion(signal) {
  const json = (name) =>
    fetch(new URL(name, import.meta.url), { signal }).then((r) => {
      if (!r.ok) throw new Error(name + " unavailable");
      return r.json();
    });
  const [airports, region, ...tiles] = await Promise.all([
    json("airports.json"),
    json("region.json"),
    ...[0, 1].map((i) =>
      new T.TextureLoader().loadAsync(new URL(`region-${i}${mobile ? "-mobile" : ""}.webp`, import.meta.url).href),
    ),
  ]);
  return { airports, ...region, tiles };
}
function water(group, sky) {
  const random = randomStream(72);
  const waves = canvasMap(512, 512, (ctx) => {
    ctx.fillStyle = "#8080ff";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9600; i++) {
      const x = random() * 512,
        y = random() * 512;
      ctx.fillStyle = random() < 0.5 ? "#7972ff97" : "#868fff97";
      ctx.fillRect(x, y, 3 + random() * 23, 1 + random() * 2);
    }
  });
  waves.colorSpace = "";
  waves.repeat.set(450, 450);
  const material = new T.MeshStandardMaterial({
    color: 0x195667,
    metalness: 0.26,
    roughness: 0.28,
    envMapIntensity: 1.34,
    normalMap: waves,
    normalScale: new T.Vector2(0.75, 1.1),
    depthWrite: false,
  });
  // the lake spans the entire region. draw it over open sky pixels only, so
  // rounding the depth of a distant triangle can never put water over land.
  // keep the real view position for reflections, wave texture and distance fog.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      "#include <project_vertex>\n gl_Position.z = gl_Position.w;",
    );
  };
  const lake = new T.Mesh(new T.PlaneGeometry(82000, 82000).rotateX(-Math.PI / 2), material);
  lake.renderOrder = sky.renderOrder + 1;
  lake.position.set(0, -1.22, 0);
  group.add(lake);
  return (dt) => {
    waves.offset.x += dt * 0.003;
    waves.offset.y += dt * 0.005;
  };
}

export function horizon(group, scene, { region }) {
  const { north, west, step, width, height, tiles, buildings } = region;
  const w = (step * width) / tiles.length,
    h = step * height;
  for (const [i, map] of tiles.entries()) {
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const land = new T.Mesh(
      // keep triangles local instead of clipping a single 37 km face against the camera.
      new T.PlaneGeometry(w, h, Math.ceil(w / 512), Math.ceil(h / 512))
        .rotateX(-Math.PI / 2)
        .rotateY(Math.PI / 2),
      new T.MeshStandardMaterial({
        map,
        alphaTest: 0.5,
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -0.03,
        polygonOffsetUnits: -1,
      }),
    );
    land.position.set(north + h / 2, -0.02, west - w * (i + 0.5));
    group.add(land);
  }
  // keep draw calls local even on the flight between the two airports.
  const batches = new Map();
  for (const building of buildings) {
    const [x, z, w, h, d] = building;
    if (w < 1 || h < 1 || d < 1) continue;
    const id = Math.floor(x / 3200) + "," + Math.floor(z / 3200);
    if (!batches.has(id)) batches.set(id, []);
    batches.get(id).push(building);
  }
  const facade = scene.getObjectByName("facade").material.clone();
  facade.side = 0;
  facade.roughness = 0.52;
  facade.metalness = 0.28;
  const windows = attachNightWindows(facade, "toronto");
  const cube = new T.BoxGeometry(),
    cap = new T.PlaneGeometry().rotateX(-Math.PI / 2);
  const concrete = new T.MeshStandardMaterial({ roughness: 0.88 });
  const temp = new T.Object3D(),
    random = randomStream(313);
  for (const rows of batches.values()) {
    const walls = new T.InstancedMesh(cube, facade, rows.length);
    const roofs = new T.InstancedMesh(cap, concrete, rows.length);
    rows.forEach(([x, z, w, h, d, angle], i) => {
      temp.rotation.y = angle;
      temp.position.set(x, h * 0.5, z);
      temp.scale.set(w, h, d);
      temp.updateMatrix();
      walls.setMatrixAt(i, temp.matrix);
      const c = 0.6 + random() * 0.6;
      walls.setColorAt(i, new T.Color(c, c * 0.94, c * 0.91));
      temp.position.y = h + 0.16;
      temp.updateMatrix();
      roofs.setMatrixAt(i, temp.matrix);
      const tint = 0.1 + random() * 0.24;
      roofs.setColorAt(i, new T.Color(tint, tint * 0.97, tint * 0.92));
    });
    group.add(walls, roofs);
  }
  const waves = water(group, scene.getObjectByName(skyName));
  const aerial = createAerialLights(group, torontoSurvey, 11500);
  return (dt, dark, pose) => {
    waves(dt);
    windows.value = dark;
    concrete.color.setScalar(1 - 0.7 * dark);
    aerial.update(pose, dark);
  };
}

// unlike the regional terrain, toronto's outer roads are baked into an image.
// the companion survey packs signed metre coordinates followed by a lamp type.
async function torontoSurvey(register) {
  const response = await fetch(new URL("toronto-lamps.bin", import.meta.url));
  if (!response.ok) throw Error("Missing Toronto lamp survey");
  const view = new DataView(await response.arrayBuffer());
  const cells = new Map();
  for (let i = 0; i < view.byteLength; i += 5) {
    const x = view.getInt16(i, true),
      z = view.getInt16(i + 2, true);
    const key = Math.floor(x / 560) * 4096 + Math.floor(z / 560);
    if (!cells.has(key)) {
      const offsets = [];
      cells.set(key, offsets);
      register(x, z, (emit) => {
        for (const k of offsets)
          emit(view.getInt16(k, true), 9, view.getInt16(k + 2, true), view.getUint8(k + 4));
      });
    }
    cells.get(key).push(i);
  }
}
