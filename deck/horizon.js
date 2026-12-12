// the ground map is surveyed. scenery beyond its boundary is a visual backdrop only.
import * as T from "./three.js";
import { canvasMap, randomStream } from "./surfaces.js";

const size = 10240;
const north = -7040;
const west = 4420;
// the ends of the surveyed shoreline in local metres (south, west).
const westShore = [1294.93, 2503.19],
  eastShore = [827.5, -3579.17];

export function coastline(ctx, surface, north, west) {
  // reuse the actual lake triangles to preserve slips, piers and the harbour.
  const {
    index,
    attributes: { position },
  } = surface.geometry;
  ctx.beginPath();
  for (let i = 0; i < (index?.count ?? position.count); i++) {
    const id = index ? index.getX(i) : i;
    const u = west - position.getZ(id),
      v = position.getX(id) - north;
    if (i % 3 === 0) ctx.moveTo(u, v);
    else ctx.lineTo(u, v);
  }
  ctx.fill();
  ctx.fillRect(0, westShore[0] - north, west - westShore[1], 4000);
  ctx.fillRect(west - eastShore[1], eastShore[0] - north, size, 4000);
  ctx.fillRect(0, 2100 - north, size, 4000);
}

function water(group) {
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
  });
  const aboveTiling = material.clone();
  aboveTiling.polygonOffset = true;
  aboveTiling.polygonOffsetUnits = -2;
  // the short extensions bring water up through the base mesh beyond the survey.
  for (const [x, y, z, w, h] of [
    [0, -1.22, 0, 18000, 18000],
    ...[westShore, eastShore].map(([x, z]) => [
      (9000 + x) / 2,
      -0.03,
      (9000 * Math.sign(z) + z) / 2,
      9000 - x,
      9000 - Math.abs(z),
    ]),
  ]) {
    const ground = new T.Mesh(
      new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2),
      y < -1 ? material : aboveTiling,
    );
    ground.position.set(x, y, z);
    ground.renderOrder = -1;
    group.add(ground);
  }
  return (dt) => {
    waves.offset.x += dt * 0.003;
    waves.offset.y += dt * 0.005;
  };
}

function outskirts(group, scene, bounds) {
  const [minX, minZ, maxX, maxZ] = bounds;
  const random = randomStream(941);
  const towers = [];
  const scale = 2048 / size;
  const map = canvasMap(2048, 2048, (ctx, w, h) => {
    ctx.fillStyle = "#636c70";
    ctx.fillRect(0, 0, w, h);
    ctx.scale(scale, scale);
    ctx.save();
    ctx.translate(west, -north);
    const rotation = -0.286;
    ctx.rotate(rotation);
    const colours = ["#8a908d", "#88807d", "#8a8882", "#9a9891", "#808c84", "#827f78"];
    const roofs = ["#6b6763", "#b2b6b2", "#a39f94", "#74787a", "#686d73"];
    const cos = Math.cos(rotation),
      sin = Math.sin(rotation);
    for (let i = -52; i <= 52; i++) {
      for (let j = -64; j <= 64; j++) {
        const u = i * 178,
          v = j * 128;
        const x = (u + 89) * sin + (v + 64) * cos;
        const z = (v + 64) * sin - (u + 89) * cos;
        if (x > 2150 || x < north - 140 || z > west + 190 || z < west - size - 190) continue;
        const park = random() < 0.105;
        const width = i % 5 === 0 ? 151 : 161,
          height = j % 5 === 0 ? 103 : 113;
        ctx.fillStyle = park ? "#547346" : colours[Math.floor(random() * colours.length)];
        ctx.fillRect(u, v, width, height);
        for (let n = 0; n < 7; n++) {
          const a = u + random() * (width - 25),
            b = v + random() * (height - 25);
          if (park || random() < 0.24) {
            ctx.fillStyle = random() > 0.5 ? "#648353" : "#425a3a";
            ctx.fillRect(a, b, 18, 23);
          } else {
            ctx.fillStyle = roofs[Math.floor(random() * roofs.length)];
            ctx.fillRect(a, b, 15 + random() * 19, 13 + random() * 18);
          }
        }
        if (park || x > 1050 || x < -5000 || z > 3200 || z < -4090) continue;
        for (let row = 0; row < 2; row++)
          for (let col = 0; col < 3; col++) {
            if (random() < 0.33) continue;
            const a = u + 27 + col * 51,
              b = v + 26 + row * 54;
            const px = a * sin + b * cos,
              pz = b * sin - a * cos;
            if (px > minX - 85 && px < maxX + 85 && pz > minZ - 85 && pz < maxZ + 85) continue;
            const inside = px > minX - 600 && px < 2350 && pz > minZ - 600 && pz < maxZ + 600;
            const sy = 7 + random() ** 2 * (inside ? 12 : 45) + (inside || random() > 0.06 ? 0 : 46);
            const sx = 22 + random() * 19,
              sz = 19 + random() * 22;
            ctx.fillStyle = "#182a3560";
            ctx.fillRect(a - sz * 0.5 - sy * 0.28, b - sx * 0.5 - sy * 0.7, sz, sx + sy * 0.7);
            towers.push([px, pz, sx, sy, sz, random()]);
          }
      }
    }
    ctx.restore();
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "black";
    ctx.fillRect(west - maxZ - 2, minX - north - 2, maxZ - minZ + 4, maxX - minX + 4);
    coastline(ctx, scene.getObjectByName("lake"), north, west);
  });
  const pixels = map.image.getContext("2d").getImageData(0, 0, 2048, 2048).data;
  const dry = (x, z) =>
    pixels[(Math.floor((x - north) * scale) * 2048 + Math.floor((west - z) * scale)) * 4 + 3] === 255;
  const land = new T.Mesh(
    new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2).rotateY(Math.PI / 2),
    new T.MeshStandardMaterial({
      map,
      alphaTest: 0.5,
      side: T.DoubleSide,
      color: 0xabb1ae,
      polygonOffset: true,
      polygonOffsetFactor: -0.03,
      polygonOffsetUnits: -1,
    }),
  );
  // a horizontal plane rotated east has uv origin in its southwest corner.
  map.flipY = true;
  land.position.set(north + size / 2, -0.02, west - size / 2);
  group.add(land);
  const houses = towers.filter(([x, z]) => dry(x, z) && dry(x + 30, z + 30) && dry(x + 30, z - 30));
  const building = new T.BoxGeometry();
  const facade = scene.getObjectByName("facade").material.clone();
  facade.side = 0;
  facade.roughness = 0.47;
  facade.metalness = 0.28;
  const walls = new T.InstancedMesh(building, facade, houses.length);
  const roofs = new T.InstancedMesh(
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({ roughness: 0.74 }),
    houses.length,
  );
  const temp = new T.Object3D();
  temp.rotation.y = 0.286;
  houses.forEach(([x, z, w, h, d, t], i) => {
    temp.position.set(x, h * 0.5, z);
    temp.scale.set(w, h, d);
    temp.updateMatrix();
    walls.setMatrixAt(i, temp.matrix);
    walls.setColorAt(i, new T.Color(0.61 + t * 0.66, 0.61 + t * 0.59, 0.61 + t * 0.53));
    temp.position.y = h + 0.15;
    temp.updateMatrix();
    roofs.setMatrixAt(i, temp.matrix);
    roofs.setColorAt(i, new T.Color(0.11 + t * 0.21, 0.12 + t * 0.21, 0.12 + t * 0.21));
  });
  group.add(walls, roofs);
}

export function horizon(group, scene, district) {
  outskirts(group, scene, district.bounds);
  return water(group);
}
