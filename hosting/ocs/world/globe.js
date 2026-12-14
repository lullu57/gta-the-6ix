import * as THREE from "three";
import { makeLand } from "./land.js";
import { makeLandmark } from "./landmarks.js";
import { makeBoat, makeCloud, makePlane } from "./sky.js";

// longitude, latitude, then the longitude and latitude facing the viewer.
// unwrapped angles carry the flight west over the pacific between stops.
const route = [
  ["toronto", -79.38, 43.64, -56, 14],
  ["new-york", -74.04, 40.69, -90, 11],
  ["calgary", -114.06, 51.04, -112, 24],
  ["san-francisco", -122.48, 37.82, -134, 10],
  ["dubai", 55.27, 25.2, -286, -2],
  ["beirut", 35.47, 33.89, -342, 8],
];
const rad = Math.PI / 180;
const span = 2.84;
const { clamp, lerp } = THREE.MathUtils;
const vector = (x, y, z) => new THREE.Vector3(x, y, z);

function surface(lon, lat, radius = 1.017) {
  const up = vector(Math.sin(lon * rad) * Math.cos(lat * rad), Math.sin(lat * rad), Math.cos(lon * rad) * Math.cos(lat * rad));
  const east = vector(Math.cos(lon * rad), 0, -Math.sin(lon * rad));
  const base = new THREE.Group();
  base.position.copy(up).multiplyScalar(radius);
  base.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, up, east.clone().cross(up)));
  return base;
}

function landscape() {
  const earth = new THREE.Group();
  const sea = new THREE.Mesh(new THREE.SphereGeometry(1, 100, 72), new THREE.MeshStandardMaterial({
    color: 0x35bafa, roughness: .54, metalness: 0,
  }));
  const land = makeLand();
  earth.add(sea, land);
  earth.traverse(node => { if (node.isMesh) node.receiveShadow = true; });

  // place small forests and snow caps away from the landmark silhouettes.
  const groves = [
    [-141,62],[-123,57],[-97,57],[-67,53],[-87,34],[-101,22],[-69,7],[-55,-5],[-65,-15],[-51,-21],
    [-71,-40],[8,48],[25,58],[52,57],[84,64],[115,55],[137,46],[104,15],[77,20],[115,28],
    [12,6],[22,-2],[30,-17],[146,-29],[126,-19],[170,-43],[-60,-32],[-4,39],[99,44],
  ];
  const peaks = [[-143,61],[-126,55],[-112,40],[-105,27],[-76,-8],[-69,-20],[-71,-34],[10,46],[40,44],[76,36],[89,31],[99,33],[119,53],[147,-35],[37,7]];
  const parts = [];
  for (const [list, snow] of [[groves, false], [peaks, true]]) {
    list.forEach(([lon, lat], i) => {
      const base = surface(lon, lat);
      base.rotateY(Math.sin(i) * .6);
      base.updateMatrix();
      const size = (snow ? .104 : .062) * (1 + Math.cos(i * 27) * .23);
      for (const [dx, dz, scale] of [[0,0,1],[-.61,.23,.65],[.54,.42,.52]]) {
        const h = size * scale;
        const piece = (r, height, y, color) => {
          const transform = new THREE.Matrix4().makeScale(r, height, r);
          transform.setPosition(dx * size, y, dz * size);
          parts.push([transform.premultiply(base.matrix), color]);
        };
        if (snow) {
          piece(h * .67, h, h * .45, i % 2 ? 0x8697ab : 0x8f9aae);
          piece(h * .266, h * .39, h * .764, 0xfffef5);
        } else {
          piece(h * .39, h, h * .49, scale === 1 ? 0x118651 : 0x29a754);
        }
      }
    });
  }
  const forest = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshStandardMaterial({roughness: .83}), parts.length);
  parts.forEach(([matrix, color], i) => {
    forest.setMatrixAt(i, matrix);
    forest.setColorAt(i, new THREE.Color(color));
  });
  forest.castShadow = true;
  earth.add(forest);

  // discrete glints give the water scale without a second transparent sphere.
  const glints = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 5), new THREE.MeshBasicMaterial({
    color: 0xe1ffff, opacity: .54, transparent: true, depthWrite: false,
  }), 220);
  for (let i = 0; i < glints.count; i++) {
    const patch = surface(i * 137.508, Math.asin(1.82 * (i / glints.count - .5)) / rad, 1.0015);
    patch.scale.set(.012 + .012 * Math.abs(Math.sin(i)), .0016, .004);
    patch.updateMatrix();
    glints.setMatrixAt(i, patch.matrix);
  }
  earth.add(glints);
  const boat = makeBoat();
  boat.castShadow = true;
  for (const [lon, lat] of [[-36,24],[-132,-8],[77,-17],[-28,-24],[167,29]]) {
    const port = surface(lon, lat, 1);
    const ship = boat.clone();
    ship.rotation.set(-.76, .12, 0);
    ship.scale.setScalar(.157);
    port.add(ship);
    earth.add(port);
  }
  return earth;
}

function flightPath(points, color, dash, thickness) {
  const line = new THREE.CatmullRomCurve3(points.map(p => vector(...p)));
  const count = Math.ceil(line.getLength() / dash);
  const segments = new THREE.InstancedMesh(new THREE.CapsuleGeometry(thickness, dash * .44, 3, 6),
    new THREE.MeshBasicMaterial({color}), count);
  const segment = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const progress = (i + .45) / count;
    segment.position.copy(line.getPointAt(progress));
    segment.quaternion.setFromUnitVectors(vector(0,1,0), line.getTangentAt(progress));
    segment.updateMatrix();
    segments.setMatrixAt(i, segment.matrix);
  }
  return segments;
}

export function mount(canvas, marker, motion, go, context = null) {
  const renderer = new THREE.WebGLRenderer({canvas, context, alpha:true, antialias:true, powerPreference:"low-power"});
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const half = span / 2;
  const camera = new THREE.OrthographicCamera(-half, half, half, -half, .1, 11);
  camera.position.z = 5;
  const sun = new THREE.DirectionalLight(0xfff7df, 2.35);
  sun.position.set(-3.4, 5, 3.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera, {left:-1.35, right:1.35, top:1.35, bottom:-1.35, near:4, far:10});
  sun.shadow.normalBias = .009;
  sun.shadow.bias = -.00025;
  sun.shadow.radius = 3;
  sun.shadow.intensity = .62;
  const sky = new THREE.HemisphereLight(0xfffeff, 0x9ab8ed, 1.95);
  const rim = new THREE.DirectionalLight(0xd6faff, 1.35);
  rim.position.set(2, 1.3, -2);
  const earth = landscape();
  scene.add(earth, sky, sun, rim);
  const towns = route.map(([slug,lon,lat]) => {
    const base = surface(lon,lat);
    const model = makeLandmark(slug);
    model.rotation.x = -.29;
    model.traverse(child => { if (child.isMesh) child.castShadow = true; });
    base.add(model);
    earth.add(base);
    return base;
  });
  const plane = makePlane();
  plane.scale.setScalar(.395);
  plane.position.set(.895, .985, .66);
  plane.rotation.set(.52, -.56, .09, "ZYX");
  const prop = plane.getObjectByName("propeller");
  scene.add(plane, flightPath([
    [-1.04,.26,-.6],[-1.18,.49,-.3],[-.85,.89,-.38],[-.21,1.06,-.25],[.23,1.055,.25],[.74,.972,.62],
  ],0xffffff,.066,.006));
  const clouds = [
    [-1.03,.37,.45,.48],[-.83,-.66,.78,.46],[1.01,-.24,1.03,.51],
    [.56,-.86,.79,.28],[.97,.52,-.6,.33],[-.66,.87,-.61,.25],
  ].map(([x,y,z,s],i) => {
    const obj = makeCloud(i);
    obj.scale.setScalar(s);
    obj.position.set(x,y,z);
    scene.add(obj);
    return {obj,x,y};
  });
  const pos = vector(0,0,0);
  let longitude = route[0][3], latitude = route[0][4];
  let targetLon = longitude, targetLat = latitude, city = 0;
  let visible = true, frame = 0, time = 0, previous = 0, drag;
  let dirty = true, ready = false;
  const paused = () => !visible || document.hidden || document.querySelector("dialog[open]");
  function request() {
    if (!frame && !paused()) frame = requestAnimationFrame(draw);
  }
  function invalidate() {
    dirty = true;
    request();
  }
  function draw(now) {
    frame = 0;
    if (paused()) return;
    const dt = Math.min((now - previous) / 1000, .06);
    const rotating = Math.abs(targetLon - longitude) + Math.abs(targetLat - latitude) > .02;
    if (!dirty && !rotating && dt < .031) return request();
    previous = now;
    const amount = motion.matches || !rotating ? 1 : 1 - Math.exp(-dt * (drag ? 28 : 9));
    longitude = lerp(longitude, targetLon, amount);
    latitude = lerp(latitude, targetLat, amount);
    earth.rotation.set(latitude * rad, -longitude * rad, 0);
    if (!motion.matches) time += dt;
    prop.rotation.x = time * 13;
    plane.position.y = .985 + .028 * Math.sin(time * 1.15);
    plane.rotation.z = .09 + .047 * Math.cos(time * 1.2);
    clouds.forEach(({obj,x,y},i) => {
      obj.position.x = x + .045 * Math.sin(time * .42 + i);
      obj.position.y = y + .016 * Math.cos(time * .73 + i);
    });
    renderer.shadowMap.autoUpdate = dirty || rotating;
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      canvas.parentElement.classList.add("ready");
    }
    const selected = towns[city];
    selected.getWorldPosition(pos);
    marker.hidden = pos.z < .42 || pos.y > .73 || !!drag || Math.abs(longitude - targetLon) > 36;
    if (!marker.hidden) {
      marker.style.left = (50 + pos.x * 100 / span) + "%";
      marker.style.top = Math.max(16, 50 - (pos.y + .4) * 100 / span) + "%";
    }
    dirty = false;
    if (!motion.matches) request();
  }
  new ResizeObserver(() => {
    const pixels = Math.min(1550, Math.max(1, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio))));
    renderer.setSize(pixels, pixels, false);
    invalidate();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) invalidate();
  }).observe(canvas);
  const dialogs = new MutationObserver(invalidate);
  document.querySelectorAll("dialog").forEach(d => dialogs.observe(d,{attributes:true,attributeFilter:["open"]}));
  document.addEventListener("visibilitychange",invalidate);
  motion.addEventListener("change",invalidate);

  const point = event => {
    const b = canvas.getBoundingClientRect();
    return vector((event.clientX - b.left) / b.width - .5, .5 - (event.clientY - b.top) / b.height,0).multiplyScalar(span);
  };
  canvas.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button || point(e).length() > 1.23) return;
    canvas.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, lon:longitude, lat:latitude, moved:false};
  });
  canvas.addEventListener("pointermove", e => {
    if (drag?.id !== e.pointerId) return;
    const x = e.clientX - drag.x, y = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(x,y) < 5) return;
    drag.moved = true;
    targetLon = drag.lon - 230 * x / canvas.clientWidth;
    if (e.pointerType !== "touch") targetLat = clamp(drag.lat + 150 * y / canvas.clientHeight, -68,68);
    invalidate();
  });
  canvas.addEventListener("pointerup", e => {
    if (drag?.id !== e.pointerId || drag.moved) return;
    const tap = point(e);
    let nearest = -1, distance = .19;
    towns.forEach((town,i) => {
      if (!town.visible) return;
      town.getWorldPosition(pos);
      const d = Math.hypot(tap.x - pos.x, tap.y - pos.y);
      if (pos.z > .1 && d < distance) { nearest = i; distance = d; }
    });
    if (nearest === city) marker.click();
    else if (nearest >= 0) go(nearest);
  });
  canvas.addEventListener("lostpointercapture", () => {
    drag = null;
    invalidate();
  });
  return {
    turn(value) {
      const start = Math.floor(value), end = Math.ceil(value);
      city = Math.round(value);
      targetLon = lerp(route[start][3],route[end][3], value - start);
      targetLon += Math.round((longitude - targetLon) / 360) * 360;
      targetLat = lerp(route[start][4],route[end][4], value - start);
      towns.forEach((town,i) => {
        const active = i === city;
        town.visible = active || (i !== 1 && town.position.distanceTo(towns[city].position) > .28);
        town.scale.setScalar(active ? .29 : .132);
      });
      invalidate();
    },
    night(enabled) {
      sky.color.setHex(enabled ? 0x6d84e6 : 0xfffeff);
      sky.groundColor.setHex(enabled ? 0x2945a2 : 0x9ab8ed);
      sun.color.setHex(enabled ? 0x938dff : 0xfff7df);
      sun.intensity = enabled ? 1.55 : 2.35;
      rim.color.setHex(enabled ? 0xf9adff : 0xd6faff);
      invalidate();
    }
  };
}
