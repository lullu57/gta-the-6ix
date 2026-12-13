import * as T from "./three.js";

const colours = [
  "#ff1737",
  "#ff7827",
  "#ffd02f",
  "#19ca78",
  "#15bdea",
  "#386aff",
  "#cc4bea",
  "#ff1429",
  "#f6f3df",
  "#ffe332",
  "#211e1c",
  "#ec221a",
];

// a one-row atlas keeps all illuminated faces in one draw, even at night.
function atlas(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"));
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

export function nathanPhillipsMaterials(model) {
  const leds = atlas(12, 1, (ctx) => {
    colours.forEach((colour, i) => {
      ctx.fillStyle = colour;
      ctx.fillRect(i, 0, 1, 1);
    });
  });

  // rasterize the actual sign once. the pool can then trace a reflected
  // camera ray into this plane without a second render of the city.
  // transparent padding keeps all four edges clear, even at the coarsest
  // mip used by the ripples. the inner three metres contain the actual sign.
  const silhouette = atlas(1224, 216, (ctx) => {
    ctx.translate(612, 108);
    ctx.scale(36, -36);
    const length = Math.hypot(7.15, 25.32);
    model?.traverse((mesh) => {
      if (mesh.material?.name !== "nathanLights") return;
      const {
        index,
        attributes: { position, uv },
      } = mesh.geometry;
      const paths = colours.map(() => new Path2D());
      for (let i = 0; i < (index?.count ?? position.count); i += 3) {
        const colour = Math.floor(uv.getX(index ? index.getX(i) : i) * colours.length);
        const path = paths[colour];
        for (let j = i; j < i + 3; j++) {
          const id = index ? index.getX(j) : j;
          const x = position.getX(id) + 1297.45;
          const z = position.getZ(id) + 640.4;
          const u = -(7.15 * x + 25.32 * z) / length;
          const y = position.getY(id) - 1.85;
          if (i === j) path.moveTo(u, y);
          else path.lineTo(u, y);
        }
        path.closePath();
      }
      paths.forEach((path, i) => {
        ctx.fillStyle = colours[i];
        ctx.fill(path);
      });
    });
  });

  return {
    nathanLights: {
      map: leds,
      emissiveMap: leds,
      emissive: 0xffffff,
      emissiveIntensity: 0.82,
      roughness: 0.45,
    },
    nathanPool: {
      color: 0x336579,
      metalness: 0.42,
      roughness: 0.16,
      envMapIntensity: 1.22,
      onBeforeCompile(shader) {
        shader.uniforms.citySign = { value: silhouette };
        shader.vertexShader =
          "varying vec3 plazaPosition;\n" +
          shader.vertexShader.replace(
            "#include <project_vertex>",
            "#include <project_vertex>\nplazaPosition = (modelMatrix * vec4(transformed, 1.)).xyz;",
          );
        shader.fragmentShader =
          "uniform sampler2D citySign; varying vec3 plazaPosition;\n" +
          shader.fragmentShader.replace(
            "#include <opaque_fragment>",
            `
          vec2 delta = plazaPosition.xz - vec2(-1297.45, -640.4);
          vec2 front = normalize(vec2(25.32, -7.15));
          vec2 east = vec2(front.y, -front.x);
          vec3 ray = plazaPosition - cameraPosition;
          float approach = -dot(ray.xz, front);
          float distanceToSign = dot(delta, front) - 0.5;
          if (approach > 0.001 && distanceToSign > 0.0) {
            float t = distanceToSign / approach;
            float ripple = sin(delta.y*27. + delta.x*14.) * sin(delta.y*18. - delta.x*13.);
            vec2 hit = vec2(dot(delta + t*ray.xz, east), plazaPosition.y - t*ray.y - 1.85);
            vec2 coord = 0.5 + (hit + ripple * vec2(.12, .18)) / vec2(34., 6.);
            // implicit derivatives at a divergent uv bounds check select the
            // 1x1 mip on some gpus, drawing a dotted box around the reflection.
            float lod = clamp(log2(length(ray) * .085), .5, 3.5);
            vec4 reflection = textureLod(citySign, coord, lod);
            outgoingLight = mix(outgoingLight, reflection.rgb, reflection.a * (.66 + .14 * ripple));
          }
          #include <opaque_fragment>
          `,
          );
      },
    },
  };
}
