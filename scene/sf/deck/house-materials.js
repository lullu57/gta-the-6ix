// a shared texture sheet keeps the individual window sashes, curtains, siding
// and night lights on a single material for every house in the neighborhood.
import * as T from "./three.js";

export function houseMaterial() {
  const sheet = (color) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1024;
    const c = canvas.getContext("2d");
    c.fillStyle = color;
    c.fillRect(0, 0, 1024, 1024);
    return c;
  };
  const c = sheet("#fff"),
    rooms = sheet("#000");
  const fill = (color, x, y, w, h, ctx = c) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  for (let slot = 1; slot < 16; slot++) {
    for (const ctx of [c, rooms]) ctx.setTransform(1, 0, 0, 1, (slot % 4) * 256, Math.floor(slot / 4) * 256);
    if (slot === 1 || slot === 2) {
      const pitch = slot === 1 ? 12 : 16;
      for (let y = 0; y < 256; y += pitch) {
        fill("#d0ceca", 0, y, 256, 1);
        fill("#eeece8", 0, y + 1, 256, 3);
        if (slot === 2) {
          for (let x = ((y / pitch) % 2) * 12; x < 256; x += 24) fill("#c5c1bc", x, y, 1, pitch);
        }
      }
      const shade = c.createLinearGradient(0, 0, 0, 256);
      shade.addColorStop(0, "#251e1c55");
      shade.addColorStop(0.16, "#4239320a");
      shade.addColorStop(0.8, "#00000000");
      shade.addColorStop(1, "#221c1926");
      fill(shade, 0, 0, 256, 256);
    } else if (slot === 3) {
      fill("#25272c", 0, 0, 256, 256);
      fill("#ccc9c0", 5, 9, 246, 247);
      for (let y = 16; y < 255; y += 48)
        for (let x = 10; x < 238; x += 48) {
          fill("#918f88", x, y, 43, 36);
          fill("#f1f0ec", x + 2, y + 3, 41, 33);
          fill(y === 16 ? "#3d454e" : "#cbc9c2", x + 4, y + 5, 36, 27);
        }
    } else if (slot < 8) {
      fill("#292526", 0, 0, 256, 256);
      fill(["#604038", "#254250", "#42614d", "#7c3430"][slot - 4], 13, 5, 230, 251);
      for (let x = 23; x < 225; x += 109) {
        for (const y of [69, 171]) {
          fill("#0e0e104d", x, y, 96, 76);
          fill("#ffffff24", x + 4, y + 4, 90, 71);
          fill(y === 69 ? "#25323d" : "#13141c44", x + 7, y + 7, 84, 64);
        }
      }
      fill("#121d26", 24, 14, 208, 43);
      for (let x = 60; x < 226; x += 46) fill("#c1b7a1", x, 15, 3, 41);
      fill("#e4b465", 207, 146, 11, 17);
      fill("#ffc773", 25, 14, 206, 42, rooms);
    } else {
      // dark raised glazing, a sky reflection, and warm light behind some panes.
      fill("#545154", 0, 0, 256, 256);
      fill("#f5efe2", 7, 3, 242, 250);
      fill("#5e5b59", 17, 9, 222, 235);
      const sky = c.createLinearGradient(0, 0, 50, 250);
      sky.addColorStop(0, "#16222d");
      sky.addColorStop(0.16, slot % 3 === 0 ? "#7891a5" : "#435771");
      sky.addColorStop(0.52, "#253440");
      sky.addColorStop(1, "#111921");
      fill(sky, 24, 14, 208, 226);
      const curtain = slot % 2 ? "#e6ddd855" : "#938a8044";
      const width = 16 + ((slot * 37) % 57);
      for (let x = 0; x < width; x += 6)
        for (const side of [24 + x, 226 - x]) fill(curtain, side, 14, 4, 226);
      for (let y = 15; y < 18 + ((slot * 29) % 94); y += 4) fill("#e6e3d9a6", 24, y, 208, 3);
      if (slot !== 8 && slot !== 13 && slot !== 15) {
        const glow = rooms.createRadialGradient(99, 167, 0, 128, 100, 182);
        glow.addColorStop(0, "#ffd687");
        glow.addColorStop(1, slot % 2 ? "#57301e" : "#985434");
        fill(glow, 24, 14, 208, 226, rooms);
      }
      for (const [x, y, w, h] of [
        [18, 107, 220, 7],
        [122, 12, 10, 98],
        ...(slot % 2 ? [[20, 61, 215, 4]] : []),
      ]) {
        fill("#efeadc", x, y, w, h);
        fill("#000", x, y, w, h, rooms);
      }
      fill("#fffdf6", 2, 247, 252, 6);
    }
  }
  const texture = (ctx) => {
    const t = new T.CanvasTexture(ctx.canvas);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return new T.MeshStandardMaterial({
    map: texture(c),
    emissiveMap: texture(rooms),
    emissive: 0xffeed9,
    emissiveIntensity: 0,
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.83,
  });
}

// build one indexed mesh per city block. the four corners of a surface share
// indices but neighboring faces have sharp normals.
export function surfaces() {
  const vertices = [],
    uv = [],
    colors = [],
    indices = [];
  const tints = new Map();
  function face(a, b, c, d, color, slot = 0) {
    const i = vertices.length / 3;
    if (!tints.has(color)) tints.set(color, new T.Color(color).toArray());
    const tint = tints.get(color);
    vertices.push(...a, ...b, ...c, ...d);
    colors.push(...tint, ...tint, ...tint, ...tint);
    const u = (slot % 4) * 0.25 + 0.003,
      v = 0.753 - Math.floor(slot / 4) * 0.25;
    uv.push(u, v, u + 0.244, v, u + 0.244, v + 0.244, u, v + 0.244);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  function finish(material) {
    if (!indices.length) return null;
    const geometry = new T.BufferGeometry();
    for (const [name, items, count] of [
      ["position", vertices, 3],
      ["uv", uv, 2],
      ["color", colors, 3],
    ])
      geometry.setAttribute(name, new T.Float32BufferAttribute(items, count));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }
  return { face, finish };
}
