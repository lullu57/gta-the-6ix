import * as T from "./three.js";
import { mobile } from "./mobile.js";
import { sunlight } from "./time.js";
import { prairie } from "./prairie.js";

// north to south within each row. rows run from the continental divide east
// across calgary and onto the plains. the playable area has its own finer mesh.
const columns = 1041,
  rows = 993;
export function relief(samples, compact) {
  if (samples.length !== columns * rows) throw Error("Invalid Calgary relief grid");
  const stride = compact ? 2 : 1;
  const band = compact ? 8 : 4;
  const width = (columns - 1) / stride + 1;
  const depth = Math.ceil(rows / band);
  const xyz = new Float32Array(width * depth * 3);
  const faces = new Array((width - 1) * (depth - 1) * 6);
  let at = 0;
  for (let i = 0; i < depth; i++) {
    for (let j = 0; j < width; j++) {
      const k = i * width + j,
        c = j * stride;
      // keep the highest sample in each band at its measured westing.
      let r = i * band;
      for (let b = r + 1; b < Math.min(rows, (i + 1) * band); b++) {
        if (samples[b * columns + c] > samples[r * columns + c]) r = b;
      }
      xyz[k * 3] = -104000 + c * 200;
      xyz[k * 3 + 1] = samples[r * columns + c] - 1040;
      xyz[k * 3 + 2] = 180000 - r * 250;
      if (!i || !j) continue;
      faces[at++] = k - width - 1;
      faces[at++] = k - width;
      faces[at++] = k - 1;
      faces[at++] = k - 1;
      faces[at++] = k - width;
      faces[at++] = k;
    }
  }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  mesh.setIndex(faces);
  mesh.computeVertexNormals();
  return mesh;
}

function groundDetail(scene, material, snow) {
  const grass = scene.getObjectByName("grass")?.material.map;
  if (!grass) return;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.verge = { value: grass };
    shader.uniforms.snowCover = snow;
    shader.vertexShader =
      "varying vec2 ground;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n ground = position.xz;",
      );
    shader.fragmentShader =
      `
      varying vec2 ground;
      uniform sampler2D verge;
      uniform float snowCover;
    ` +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
      vec3 base = texture2D(map, vMapUv).rgb;
      float distanceM = length(ground - cameraPosition.xz);
      float strength = (1. - smoothstep(50., 800., distanceM)) * smoothstep(8200., 12200., ground.y);
      if (strength > 0.) {
        vec3 soil = texture2D(verge, ground / 6.7).rgb;
        vec3 field = texture2D(verge, mat2(.6,.8,-.8,.6) * ground / 38.).rgb;
        float detail = clamp(.45 + dot(soil + field, vec3(.65)), .35, 1.8);
        vec3 grass = mix(base, vec3(.21,.196,.085), .62) * detail;
        base = mix(base, mix(grass, vec3(.76,.82,.88)*detail, snowCover), strength);
      }
      diffuseColor.rgb *= base;
    `,
      );
  };
}

export async function rockies(context) {
  const { scene, signal, terrain } = context;
  const response = await fetch(new URL("rockies.bin", import.meta.url), { signal });
  if (!response.ok) throw Error("Unable to load Calgary relief");
  const [samples, texture] = await Promise.all([
    response.arrayBuffer(),
    new T.TextureLoader().loadAsync(new URL("foothills.webp", import.meta.url).href),
  ]);
  const geometry = relief(new Uint16Array(samples), mobile);
  const plants = prairie(context);
  const snow = { value: 0 };
  groundDetail(scene, terrain.material, snow);
  const uniforms = {
    sun: { value: new T.Vector3() },
    day: { value: 1 },
    twilight: { value: 0 },
    cloud: { value: 0 },
    fields: { value: texture },
  };
  // project from the moving camera but keep the same depth as the sky. the
  // foreground terrain, aircraft and buildings always win the depth test.
  const material = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec3 terrain;
      varying vec3 incline;
      void main() {
        terrain = position;
        incline = normal;
        vec3 p = position - cameraPosition;
        // boost distant relief for wide driving lenses, leaving the foothills low.
        p.y += smoothstep(29000., 72000., position.z) * max(0., position.y - 210.) * 2.25;
        vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.);
        gl_Position = clip.xyww;
      }`,
    fragmentShader: `
      varying vec3 terrain;
      varying vec3 incline;
      uniform vec3 sun;
      uniform float day, twilight, cloud;
      uniform sampler2D fields;
      float grain(vec2 p) {
        vec3 a = fract(p.xyx * vec3(.1031,.1030,.0973));
        a += dot(a, a.yzx + 33.33);
        return fract((a.x + a.y) * a.z);
      }
      float noiseAt(vec2 p) {
        vec2 u = fract(p), a = floor(p);
        u = u * u * (3. - 2. * u);
        return mix(mix(grain(a), grain(a + vec2(1.,0.)), u.x),
                   mix(grain(a + vec2(0.,1.)), grain(a + 1.), u.x), u.y);
      }
      void main() {
        vec3 face = normalize(cross(dFdx(terrain), dFdy(terrain)));
        vec3 normal = normalize(mix(face, incline, .7));
        if (terrain.x > -20000. && terrain.x < 25000. && terrain.z > -22000. && terrain.z < 23000.) discard;
        float elevation = terrain.y + 1040.;
        vec2 strata = vec2(terrain.x + .47 * terrain.z, terrain.y - .13 * terrain.x);
        float fluting = noiseAt(strata / vec2(215., 90.)) - .5;
        float sunlit = clamp(dot(normal, sun) + .42 * fluting, 0., 1.);
        float crest = smoothstep(1450., 2130., elevation);
        // wind-scoured walls expose limestone between snow pockets.
        float slope = clamp(1. - normal.y, 0., 1.);
        float snow = smoothstep(2140., 2510., elevation - slope * 2100. - normal.x * 240. + fluting * 640.);
        vec3 pine = mix(vec3(.14,.255,.295), vec3(.24,.35,.44), smoothstep(1000.,1700.,elevation));
        vec3 rock = mix(vec3(.14,.20,.29), vec3(.46,.49,.56), sunlit);
        vec3 ice = mix(vec3(.53,.65,.81), vec3(1.,.99,.97), sunlit);
        vec3 colour = mix(pine, mix(rock, ice, snow), crest);
        float distanceM = length(terrain.xz - cameraPosition.xz);
        vec2 uv = (vec2(132000.,100000.) - terrain.zx) / 200000.;
        vec3 land = texture2D(fields, uv).rgb;
        float ranges = smoothstep(28500., 72500., terrain.z);
        colour = mix(land, colour, ranges);
        float haze = mix(smoothstep(2500., 62500., distanceM) * .74,
                         .15 + .53 * smoothstep(26000.,160000.,distanceM), ranges);
        colour = mix(colour, vec3(.78,.85,.95), haze);
        colour = mix(vec3(.049,.081,.128) + .033*snow, colour, day);
        colour = mix(colour, vec3(.24,.23,.31) + sunlit * vec3(.69,.36,.21), twilight*.76);
        colour = mix(colour, mix(vec3(.15,.2,.27), vec3(.76,.8,.82), day), cloud);
        float edge = max(smoothstep(86000.,104000.,abs(terrain.x)), smoothstep(49000.,68000.,-terrain.z));
        colour = mix(colour, mix(vec3(.11,.17,.27),vec3(.76,.83,.92),day),edge);
        gl_FragColor = vec4(colour,1.);
      }`,
  });
  const range = new T.Mesh(geometry, material);
  range.frustumCulled = false;
  range.name = "Canadian Rockies";
  range.renderOrder = 10001;
  scene.add(range);
  return {
    update(p, flight, hour, weather) {
      plants.update(p, flight, hour, weather);
      snow.value = Number(weather === "snow");
      const s = sunlight(hour);
      uniforms.sun.value.set(s.x, s.y, s.z);
      uniforms.day.value = s.day;
      uniforms.twilight.value = s.twilight;
      uniforms.cloud.value = weather === "overcast" ? 0.74 : 0;
      range.visible = weather !== "rain" && weather !== "snow";
    },
    dispose() {
      scene.remove(range);
      plants.dispose();
      texture.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
