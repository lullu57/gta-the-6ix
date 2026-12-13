import * as T from "./three.js";

// a single billboard batch keeps the four lenses legible beyond the distance
// where the actual light strips are smaller than a pixel.
export function lensGlow() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { brightness: { value: 0 } },
    vertexShader: `
      varying vec2 point;
      varying vec3 tint;
      void main() {
        mat4 model = modelViewMatrix * instanceMatrix;
        vec4 centre = model[3];
        float side = instanceColor.b > .3 ? 1. : -1.;
        float facing = dot(model[2].xyz*side, -normalize(centre.xyz));
        tint = instanceColor * smoothstep(.05,.62,facing);
        point = position.xy*2.;
        centre.xy += position.xy * max(1.25,-centre.z*.023);
        gl_Position = projectionMatrix * centre;
      }`,
    fragmentShader: `
      varying vec2 point;
      varying vec3 tint;
      uniform float brightness;
      void main() {
        float glow = pow(max(0.,1.-length(point)),3.)*.52;
        float core = 1.-smoothstep(.08,.24,length(point*vec2(.73,1.5)));
        gl_FragColor = vec4(tint, brightness*(glow+core));
      }`,
  });
}

// half spacing, height and longitudinal offset of the lenses on each fitted body.
const mounts = {
  sedan: [[0.64, 0.7, 2.22], [0.57, 0.94, -2.19]],
  trail: [[0.64, 0.84, 2.01], [0.57, 1.05, -2]],
  gt: [[0.63, 0.625, 1.99], [0.49, 0.91, -1.84]],
};

// attach to the visible car so the glow disappears with the body in driver view.
export function playerLenses(car) {
  const glow = new T.InstancedMesh(new T.PlaneGeometry(), lensGlow(), 4);
  glow.name = "player-lenses";
  glow.visible = false;
  glow.frustumCulled = false;
  car.add(glow);
  const matrix = new T.Matrix4();
  const head = new T.Color(0xe2f7ff);
  const tail = new T.Color(0xff1726);
  let last;
  return (vehicle, brightness) => {
    glow.visible = brightness > 0;
    if (!glow.visible) return;
    glow.material.uniforms.brightness.value = brightness;
    const mount = mounts[vehicle] ?? mounts.sedan;
    if (mount === last) return;
    last = mount;
    let i = 0;
    for (const [x, y, z] of mount) {
      for (const side of [-1, 1]) {
        glow.setMatrixAt(i, matrix.makeTranslation(side * x, y, z));
        glow.setColorAt(i++, z > 0 ? head : tail);
      }
    }
    glow.instanceMatrix.needsUpdate = true;
    glow.instanceColor.needsUpdate = true;
  };
}
