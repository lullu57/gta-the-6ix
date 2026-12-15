import * as T from "./three.js";

// Madalin’s fitted measurements in millimetres and scale factors.
const profile = {
  height: 239,
  width: 0.99,
  jaw: 0.99,
  eye: 30.4,
  bridge: 15.5,
  tip: 26.7,
  chin: 2.6,
  lips: 3,
  crease: 1559.2,
  lipDepth: 97,
  smile: 3,
  cheekWidth: 0.062,
  lid: 0.11,
  noseDrop: 10.1,
};

// Match the bake to the opponent's tip and base, in fractions of head height.
export const opponentNoseOffset = profile.noseDrop / profile.height;

// The shirt and the head share this open ring, in unposed metres.
export const neckSection = { radius: 0.0555, depth: 0.049, z: -0.01, y: 1.495 };

const levels = [0, 0.4, 0.48, 0.615, 0.666, 0.773, 0.868, 1];
const mix = (a, b, u) => a + (b - a) * u;
const gauss = (x, r) => Math.exp(-((x / r) ** 2));
const ramp = (a, b, x) => {
  const f = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
};

// A single repeating, linear intensity map per renderer. Strokes run along
// +Y in texture space and wrap over each edge so the scalp has no seam.
// Creating it at shader compilation keeps it off the city start-up path.
const strandMaps = new WeakMap();
function strandMap(renderer) {
  if (strandMaps.has(renderer)) return strandMaps.get(renderer);
  const surface = document.createElement("canvas");
  const size = 512;
  surface.width = surface.height = size;
  const c = surface.getContext("2d");
  c.fillStyle = "#808080";
  c.fillRect(0, 0, size, size);
  let seed = 739;
  const sample = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Layer fine filaments of varying brightness on gently curving locks.
  for (let lock = 0; lock < 250; lock++) {
    const root = sample() * size,
      start = sample() * size;
    const bend = (sample() - 0.5) * 28,
      length = 48 + sample() * 185;
    const tone = sample() - 0.5;
    for (let hair = 0; hair < 11; hair++) {
      const x = root + sample() * 18,
        y = start + sample() * 28;
      const drift = (sample() - 0.5) * 16;
      const span = length * (0.72 + 0.35 * sample());
      const light = tone + (sample() - 0.5) * 1.75;
      c.strokeStyle = light > 0 ? "white" : "black";
      c.globalAlpha = 0.12 + 0.62 * Math.abs(light);
      c.lineWidth = 0.55 + sample() * 1.65;
      for (const dx of [0, x > size / 2 ? -size : size]) {
        if (x + dx < -40 || x + dx > size + 40) continue;
        for (let cy = y; cy + span > 0; cy -= size) {
          c.beginPath();
          c.moveTo(x + dx, cy);
          c.quadraticCurveTo(x + dx + bend, cy + 0.55 * span, x + dx + drift, cy + span);
          c.stroke();
        }
      }
    }
  }
  const texture = new T.CanvasTexture(surface);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  strandMaps.set(renderer, texture);
  return texture;
}

// The vertex colours hold the skin and hair tones. Add finer detail in head space.
export function portraitMaterial() {
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.81 });
  material.onBeforeCompile = (shader, renderer) => {
    material.strands = strandMap(renderer);
    shader.uniforms.strands = { value: material.strands };
    const optical = "varying float vEye; varying vec3 vSculpt; varying vec3 vLocalNormal;\n";
    shader.vertexShader =
      optical +
      "attribute float eye;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvEye = eye; vSculpt = position*1000.; vLocalNormal = normal;",
      );
    shader.fragmentShader =
      optical +
      `
      uniform sampler2D strands;
      // Smoothed random cells. The first coordinate runs across the strands,
      // the second along them, both in the head's own frame.
      float hairNoise(vec2 uv) {
        vec2 cell = floor(uv), w = fract(uv);
        w *= w * (3. - 2.*w);
        vec4 ix = cell.x + vec4(0.,1.,0.,1.);
        vec4 iy = cell.y + vec4(0.,0.,1.,1.);
        vec4 n = fract(ix*.1031+iy*.0797);
        n *= n + 33.33;
        n = fract(n*(n+iy+2.*ix))-.5;
        return mix(mix(n.x,n.y,w.x),mix(n.z,n.w,w.x),w.y);
      }
      float sweptHair(vec2 strand, float lengthScale, float detail) {
        float lock = hairNoise(strand * vec2(.16,.034));
        strand.x += 3.65*lock;
        strand.y /= lengthScale;
        float tuft = hairNoise(strand * vec2(.67,.082));
        strand.x += .86*tuft;
        float fine = texture2D(strands,strand/vec2(87.,148.)).r-.5;
        float flyaway = hairNoise((strand+vec2(.13*strand.y,26.)) * vec2(3.9,.2));
        return .88*lock + .78*tuft + detail * (2.25*fine+.62*flyaway);
      }
      // De-correlate adjacent samples to avoid visible bands in short hair.
      float portraitHash(vec3 p) {
        vec3 f = fract(p*vec3(.1031,.1030,.0973));
        f += dot(f, f.yxz+33.33);
        return fract((f.x+f.y)*f.z);
      }
      ` +
      shader.fragmentShader
        .replace(
          "#include <opaque_fragment>",
          `
      // Warm indirect fill in the skin at grazing angles. Keep the cornea
      // clear so the actual window reflection can follow the viewer.
      float rim = 1. - max(0.,dot(normal,normalize(vViewPosition)));
      outgoingLight += faceWeight * (1.-vEye) * vec3(.108,.046,.024) * rim * diffuseColor.rgb;
      #include <opaque_fragment>`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `
      #include <roughnessmap_fragment>
      // A swept quiff and silver temples share the same directional
      // texture, but the shorter hairs have their own path and scale.
      vec3 p = vSculpt - vec3(0.,80.,0.);
      float fringe = smoothstep(-54.,-8.,p.y)*(1.-smoothstep(.065,.19,diffuseColor.r));
      float front = smoothstep(25.,66.,p.z) * smoothstep(26.,68.,p.y);
      float taper = smoothstep(-8.,75.,p.y-.25*p.z);
      float dx = p.z-23.;
      vec2 sideFlow = vec2(p.y+.003*dx*dx-.18*p.z+.12*p.x,p.z-.37*p.y);
      vec2 crest = vec2(p.x-.48*p.y+.26*p.z+3.5*sin(p.x*.07),p.z-.64*p.y);
      float focus = 1.-smoothstep(.97,3.1,length(fwidth(p)));
      float wisps = mix(sweptHair(sideFlow,.35+.55*taper,focus),sweptHair(crest,1.,focus),front);
      float silver = smoothstep(54.,76.,abs(p.x))*(1.-taper)*smoothstep(.28,.96,wisps);
      diffuseColor.rgb = mix(diffuseColor.rgb*exp2(wisps*1.25),vec3(.42,.39,.37),.29*silver)*fringe
                        + diffuseColor.rgb*(1.-fringe);
      // Keep short-range shadows under the jaw and between ear folds.
      vec3 nLocal=normalize(vLocalNormal);
      float upLight = smoothstep(-.67,.65,nLocal.y+.16*nLocal.x);
      // The player rotates around the upper neck.
      float faceWeight = smoothstep(-42.,8.,vSculpt.y);
      float occluded = mix(1.,.89+.20*upLight,faceWeight);
      diffuseColor.rgb *= mix(vec3(occluded+.045*faceWeight,occluded,occluded),vec3(1.),vEye);
      float clarity=1.-smoothstep(.84,2.7,length(fwidth(vSculpt)));
      vec3 subPixel=floor(vSculpt*1.65);
      float grain=portraitHash(subPixel);
      diffuseColor.rgb *= 1.+.126*faceWeight*clarity*(grain-.5);
      roughnessFactor = mix(roughnessFactor, .37, vEye);
    `,
        );
  };
  return material;
}

// In head-local millimetres, v is the height above the mouth crease.
// Keep the curl of the lip independent of the texture and the smile angle.
function restingLips(x, v, z, lipDepth) {
  const edgeDistance = Math.abs(x);
  const turn = ramp(2, 26, edgeDistance);
  const arc = lipDepth - 0.014 * x * x;
  const envelope = ramp(34, 16, edgeDistance) * ramp(20, 8, Math.abs(v)) * ramp(arc - 13, arc - 5, z);
  const round = 2.35 * gauss(v - 5.65, 4.3) + 2.14 * gauss(v + 5.8, 5.3);
  z += 0.68 * envelope * (arc + round * (1 - turn) - 1.35 * ramp(-6, -12, v) - z);
  // At contact the upper lip rolls inward and the lower lip meets it.
  const contact = envelope * (1 - turn);
  z += contact * (0.64 * gauss(v + 2.15, 2.45) + (arc - 0.53 - z) * 0.83 * gauss(v, 1.25));
  return { z, drop: 0.52 * contact * v * gauss(v, 1.95) };
}

// The export stores positions in tenths of a millimetre, then triangle
// indices and ambient visibility. The sclerae follow the skin vertices.
export function headGeometry(anatomy) {
  if (!anatomy) return new T.SphereGeometry(1, 24, 16).scale(0.08, 0.12, 0.105).translate(0, 1.62, 0);
  const [count, skin] = new Uint16Array(anatomy, 0, 2);
  const source = new Int16Array(anatomy, 8, count * 3);
  const triangles = new Uint16Array(anatomy, 8 + source.byteLength, new DataView(anatomy).getUint32(4, true));
  const ambient = new Uint8Array(anatomy, anatomy.byteLength - count);
  const p = profile,
    rim = neckSection;
  const vertices = [],
    colors = [],
    eyes = [];
  const pigment = new T.Color(),
    hairColor = new T.Color(0x312c2b);
  // Measured landmark heights of the neutral mesh, relative to eye level.
  const landmarks = [113.4, 19, 0, -35, -49, -74, -92, -118];
  for (let i = 0; i < count; i++) {
    const sx = source[3 * i] / 10,
      sy = source[3 * i + 1] / 10,
      sz = source[3 * i + 2] / 10;
    let k = 1;
    while (k < landmarks.length - 1 && sy < landmarks[k]) k++;
    const t = mix(levels[k - 1], levels[k], (sy - landmarks[k - 1]) / (landmarks[k] - landmarks[k - 1]));
    const depth = ramp(15, 72, sz);
    const ax = Math.abs(sx);
    const eyeFit = depth * gauss(sy, 26);
    // Fit the outer cheek and mandible without scaling the lips or eye sockets.
    const cheek = ramp(28, 63, ax) * gauss(sy + 42, 35);
    const jaw = ramp(-32, -79, sy) * ramp(16, 47, ax);
    const width = p.width * mix(1, p.jaw, jaw) * (1 - 0.048 * cheek);
    let x = sx * mix(width, p.eye / 32, eyeFit);
    let y = p.height * t;
    let z = sz * 1.035 - 8;
    // Raise lip corners with the cheeks. Keep the mouth seam attached to
    // the chin and the inner eyelids aligned with the eyeballs.
    const lift = depth * ramp(3, 32, ax) * gauss(ax - 30, 26) * gauss(sy + 70, 25);
    y -= p.smile * lift;
    // A little width at the angle of the jaw prevents the cheeks from
    // collapsing toward the smile when setting the eyes closer together.
    x += x * p.cheekWidth * ramp(28, 55, ax) * gauss(sy + 58, 29) * ramp(-7, 24, sz);
    // Move the nasal tip and base together, leaving the smile in place.
    // The measured offset fades out across the cheeks and toward the eyes.
    const nose = ramp(0, -35, sy) * ramp(-74, -49, sy);
    y += p.noseDrop * nose * depth * gauss(ax, 36);
    // The lateral cartilages end just above the septum. Carry the
    // downward turn across both wings without pinching the nostrils.
    const wing = depth * gauss(ax - 14, 10) * gauss(sy + 42, 11);
    x += 0.1 * x * wing;
    y += 1.7 * wing;
    z += 2.5 * wing + 1.8 * depth * gauss(ax, 8) * gauss(sy + 45, 7);
    y += 1.45 * depth * gauss(ax, 32) * gauss(sy + 72, 16);
    // Hood the upper lids in the same coordinate frame as the eyeballs.
    const orbital = depth * gauss(ax - 31, 20);
    const lid = sy * gauss(sy, 9);
    y += orbital * (p.lid * lid);
    z +=
      depth *
      ((p.bridge - 12) * gauss(sx, 12) * gauss(sy + 16, 20) +
        (p.tip - 25) * gauss(sx, 15) * gauss(sy + 37, 13) +
        (p.lips - 4) * gauss(sx, 25) * gauss(sy + 74, 14) +
        p.chin * gauss(sx, 29) * gauss(sy + 103, 17) +
        p.smile * 0.42 * lift);
    // Ease into the shared 48-point neck section below the jaw.
    const seam = i >= skin - 48 && i < skin;
    const neck = ramp(-56, -116, sy) * ramp(81, 50, sz);
    const angle = seam ? (2 * Math.PI * (i - skin + 48)) / 48 : Math.atan2(sx, sz + 9);
    const seamHeight = 1.508 + 0.00097 * (sy + 124);
    const collarX = Math.sin(angle),
      collarZ = Math.cos(angle);
    const throat = ramp(-53, -117, sy) * ramp(95, 46, sz);
    const taper = 3.8 * gauss(sy + 102, 23);
    const radius = rim.radius * 1000 - taper;
    const depthRadius = rim.depth * 1000 - taper - 2.6 * gauss(sy + 95, 16);
    const centerZ = rim.z * 1000 - 3 * gauss(sy + 89, 21);
    x = mix(x, radius * collarX, neck);
    z = mix(z, depthRadius * collarZ + centerZ, neck);
    y = mix(y, p.height + (1.505 - seamHeight) * 1000, neck);
    // Relative cheekbone, brow, muzzle and occiput proportions.
    z +=
      depth *
      (2 * gauss(sy - 17, 12) * gauss(ax - 22, 24) +
        2.6 * gauss(ax - 42, 17) * gauss(sy + 24, 24) -
        2 * gauss(sy + 73, 23) * gauss(ax, 35));
    z += 8 * ramp(-43, -103, sz) * (1 - neck);
    const ao = ambient[i] / 255;
    const a = Math.atan2(x, z + 14),
      c = Math.cos(a);
    const ear =
      ramp(67, 78, ax) * ramp(24, 3, sz) * ramp(-32, -14, sz) * ramp(19, 4, sy) * ramp(-58, -36, sy);
    // Flare the outer helix out of the temporal bone. Preserve the concha
    // in relief so that the ear reads both head-on and in a grazing view.
    x += Math.sign(x) * ear * (1.4 - 0.115 * sz - 4 * ramp(-17, 8, sy));
    x -= Math.sign(x) * ear * 1.25;
    const chin = gauss(sy + 107, 16) * ramp(25, 73, sz);
    x += 0.15 * x * chin;
    y -= 5.2 * ramp(-82, -117, sy) * ramp(44, 74, sz);
    // The underside of the jaw climbs from the chin to the hyoid before
    // turning down into the throat. Preserve the front of the chin and the
    // open ring where the collar starts, even as the jawline slopes up.
    const underJaw = gauss(sz - 55, 21) * ramp(-80, -117, sy) * ramp(-124, -118, sy);
    y -= 15.5 * underJaw;
    // Ease the change in tangent at the throat and the back of the collar.
    z += 3.1 * gauss(sz - 51, 12) * gauss(sy + 118, 5);
    z -= 4.5 * ramp(-20, -63, sz) * gauss(sy + 116, 20);
    // The paired neck muscles run diagonally from just behind the ears.
    const line = Math.abs(angle) - (0.95 + 0.011 * (sy + 140));
    const muscle = gauss(sy + 97, 28) * ramp(-140, -115, sy);
    const relief = muscle * (2.2 * gauss(line, 0.27) - 1.1 * gauss(line + 0.38, 0.23));
    x += relief * collarX;
    z += relief * collarZ;
    // Recess the soft tissue below the cheekbone and behind the jaw angle.
    x *= 1 - 0.052 * gauss(sy + 78, 24) * gauss(sz - 34, 29) * ramp(26, 58, ax);
    z += 4 * ramp(-18, -66, sz) * gauss(sy + 74, 25);
    z += ear * 3.5;
    y += ear * (y - 0.55 * p.height) * 0.08;
    const hairline =
      mix(0.412, 0.746, ramp(0.39, -0.33, c)) + 0.1 * gauss(c - 0.23, 0.084) + 0.022 * Math.sin(5 * a);
    const hair = ramp(hairline + 0.04, hairline - 0.045, t) * (1 - ear);
    const fullness = 8 * ramp(0.5, 0.2, t);
    y -= fullness * ramp(0.31, 0, t);
    // Part on the left, with a lifted forelock and shorter temple hair.
    const sweep = gauss(x + 15, 61) * gauss(z - 36, 38) * ramp(0.237, 0.04, t);
    const sides = gauss(sy - 88, 31) * ramp(10, 62, ax);
    const part = gauss(x + 42, 6) * ramp(6, 46, z) * ramp(0.23, 0.035, t);
    y -= 13 * sweep + 10 * sides - 5.5 * part + 4 * gauss(sy - 110, 14);
    x += Math.sign(x) * sides * 9.8;
    z += 8.5 * sweep + 4 * sides - 4 * part;
    // Taper the back of the crown into the occiput.
    z += 9 * ramp(-36, -89, sz) * ramp(49, 102, sy);
    y += 4.2 * ramp(-16, -68, sz) * ramp(46, 94, sy);
    x += fullness * Math.sin(a) * 0.6;
    x += 0.029 * x * gauss(t - 0.195, 0.141);
    z += fullness * c * 0.55;
    if (ax < 36 && sz > 56 && Math.abs(sy + 73) < 24) {
      const v = 1505 + p.height - y - p.crease - p.smile * lift;
      const lips = restingLips(x, v, z, p.lipDepth);
      z = lips.z + 0.38 * gauss(v, 2.1) * gauss(x, 16);
      y += lips.drop;
    }
    if (seam) vertices.push(rim.radius * collarX, rim.y, rim.depth * collarZ + rim.z);
    else vertices.push(0.001 * x, 1.505 + 0.001 * (p.height - y), 0.001 * z);
    eyes.push(i >= skin ? 1 : 0);
    const aoWeight = i >= skin ? 0.11 : mix(0.225, 0.84, ear);
    const shade = (1 - 0.21 * throat) * (1 - 0.13 * ear) * (1 - aoWeight * (1 - ao));
    const neckLight =
      (0.73 - 0.17 * Math.max(0, collarZ) ** 2) *
      (seam
        ? 1
        : 1 -
          0.34 * gauss(sy + 96, 18) * ramp(-0.4, 0.3, collarZ) +
          muscle * (0.1 * gauss(line, 0.23) - 0.12 * gauss(line + 0.34, 0.28)));
    const toBody = seam ? 1 : ramp(-51, -114, sy) * ramp(78, 50, sz);
    pigment.set(0xc48668).lerp(hairColor, hair);
    const tone = mix(shade, neckLight, toBody);
    colors.push(tone * pigment.r, tone * pigment.g, tone * pigment.b);
  }
  const mesh = new T.BufferGeometry();
  mesh.setIndex(Array.from(triangles));
  mesh.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  mesh.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  mesh.setAttribute("eye", new T.Float32BufferAttribute(eyes, 1));
  refinePortrait(mesh);
  mesh.userData.neckStart = skin - 48;
  mesh.computeVertexNormals();
  const { normal } = mesh.attributes;
  const surface = new T.Vector3();
  const archNormal = new T.Vector3();
  // Ease lighting at the lip corners into the cheek. A closed mouth also
  // needs a little fill at the fold where its two normals point apart.
  const pos = mesh.attributes.position;
  const crease = p.crease;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) * 1000;
    if (Math.abs(y - crease) > 15 || pos.getZ(i) < 0.069) continue;
    const x = pos.getX(i) * 1000,
      ax = Math.abs(x);
    if (ax >= 35) continue;
    const edge = ramp(11, 23, ax) * ramp(35, 26, ax);
    const h = y - crease - p.smile * ramp(3, 32, ax);
    const corner = 0.78 * edge * ramp(10, 2, Math.abs(h));
    const fold = 0.6 * ramp(23, 10, ax) * gauss(h, 1.42);
    const weight = Math.max(corner, fold) * ramp(69, 83, pos.getZ(i) * 1000);
    if (weight > 0) {
      archNormal.set(0.024 * x, 0, 1).normalize();
      surface.fromBufferAttribute(normal, i).lerp(archNormal, weight).normalize();
      normal.setXYZ(i, surface.x, surface.y, surface.z);
    }
  }
  for (let j = 0; j < 48; j++) {
    const a = (2 * Math.PI * j) / 48,
      n = Math.hypot(1, 0.16);
    mesh.attributes.normal.setXYZ(skin - 48 + j, Math.sin(a) / n, 0.16 / n, Math.cos(a) / n);
  }
  return mesh;
}

// The opponent's close-up uses vertex colors. Sample the same surface
// more densely near the eyes and mouth without subdividing the whole bust.
// Split shared edges on both sides so no cracks open around the refinement.
function refinePortrait(mesh) {
  const { position, color, eye } = mesh.attributes;
  let triangles = mesh.index.array;
  const points = Array.from(position.array),
    colors = Array.from(color.array),
    eyes = Array.from(eye.array);
  for (const threshold of [3, 1.55]) {
    const mids = new Map(),
      next = [],
      pointsAtStart = eyes.length;
    function split(a, b) {
      const left = 3 * a,
        right = 3 * b;
      if (points[left + 2] < 0.042 || points[right + 2] < 0.042) return -1;
      // Leave the moving neck on the base mesh at both distances.
      // Twice the edge midpoint height. Keep the forehead coarse and
      // reserve the second pass for features near the midline.
      const height = points[left + 1] + points[right + 1];
      if (height < 3.13 && Math.min(points[left + 2], points[right + 2]) < 0.066) return -1;
      if (
        height < 3.06 ||
        (height > 3.328 && height < 3.373) ||
        (threshold < 2 && (Math.abs(points[left] + points[right]) > 0.105 || height < 3.088))
      )
        return -1;
      const key = Math.min(a, b) * pointsAtStart + Math.max(a, b);
      if (mids.has(key)) return mids.get(key);
      const d =
        (points[left] - points[right]) ** 2 +
        (points[left + 1] - points[right + 1]) ** 2 +
        (points[left + 2] - points[right + 2]) ** 2;
      if (d < (threshold * 0.001) ** 2) return -1;
      const n = eyes.length;
      mids.set(key, n);
      eyes.push(eyes[a]);
      for (let i = 0; i < 3; i++) {
        points.push(0.5 * (points[left + i] + points[right + i]));
        colors.push(0.5 * (colors[left + i] + colors[right + i]));
      }
      return n;
    }
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i],
        b = triangles[i + 1],
        c = triangles[i + 2];
      const ab = split(a, b),
        bc = split(b, c),
        ca = split(c, a);
      if (ab >= 0 && bc >= 0 && ca >= 0) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else if (ab >= 0 && bc >= 0) next.push(a, ab, c, ab, b, bc, ab, bc, c);
      else if (bc >= 0 && ca >= 0) next.push(b, bc, a, bc, c, ca, bc, ca, a);
      else if (ca >= 0 && ab >= 0) next.push(c, ca, b, ca, a, ab, ca, ab, b);
      else if (ab >= 0) next.push(a, ab, c, ab, b, c);
      else if (bc >= 0) next.push(b, bc, a, bc, c, a);
      else if (ca >= 0) next.push(c, ca, b, ca, a, b);
      else next.push(a, b, c);
    }
    triangles = next;
  }
  // The base vertices retain their original indices. Once the camera has
  // pulled back we can use the coarse triangle list with the same colors.
  mesh.userData.closeCount = triangles.length;
  mesh.setIndex(triangles.concat(Array.from(mesh.index.array)));
  mesh.setDrawRange(0, triangles.length);
  mesh.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  mesh.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  mesh.setAttribute("eye", new T.Float32BufferAttribute(eyes, 1));
}
