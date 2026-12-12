// exact owns the simulation. this camera reads the published local pose in metres.
import * as T from "./three.js";
import { applyMaterials, textures } from "./surfaces.js";
import { loadCars, parkCars } from "./parking.js";
import { plantTrees } from "./trees.js";
import { createCameraRig } from "./camera.js";
import { navigation } from "./navigation.js";
import { createAudio } from "./audio.js";

async function environment(name) {
  const file = new URL("materials/" + name + "_hdri.hdr", import.meta.url);
  const image = await new T.HDRLoader().loadAsync(file.href);
  image.mapping = T.EquirectangularReflectionMapping;
  return image;
}

function daylight(scene, renderer) {
  const sun = new T.DirectionalLight(0xffe8c7, 4.2);
  sun.target.position.set(-58, 0, -341);
  sun.position.copy(sun.target.position).add(new T.Vector3(225, 162, -67));
  sun.castShadow = true;
  const resolution = innerWidth < 700 ? 2048 : 4096;
  sun.shadow.mapSize.set(resolution, resolution);
  Object.assign(sun.shadow.camera, { left: -213, right: 213, bottom: -191, top: 191, near: 1, far: 690 });
  sun.shadow.normalBias = 0.044;
  sun.shadow.bias = -0.00008;
  sun.shadow.radius = 1.5;
  scene.add(sun, sun.target, new T.HemisphereLight(0xcce0ff, 0xb3a798, 0.43));
  scene.environmentIntensity = 0.48;
  scene.backgroundIntensity = 1.7;
  scene.fog = new T.FogExp2(0xc5d7e8, 0.00115);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  const offset = sun.position.clone().sub(sun.target.position);
  return ({ x, z }) => {
    if (Math.hypot(x - sun.target.position.x, z - sun.target.position.z) < 125) return;
    sun.target.position.set(x, 0, z);
    sun.position.copy(sun.target.position).add(offset);
    renderer.shadowMap.needsUpdate = true;
  };
}

function mount(world) {
  const view = document.createElement("div");
  view.className = "road-view";
  view.innerHTML = `
    <div class="tools">
      <button class="sound" type="button" title="Mute sound" aria-label="Sound" aria-pressed="true">
        <svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="waves" d="M16 8q4 4 0 8m3-11q7 7 0 14"/><path class="mute" d="m16 9 6 6m0-6-6 6"/></svg>
      </button>
      <button class="camera" type="button" title="Switch camera (C)" aria-label="Switch camera">
        <svg viewBox="0 0 24 24"><path d="M4 7h3l2-3h6l2 3h3q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 2-2Z"/><circle cx="12" cy="13" r="4"/></svg>
        <span>Camera</span>
      </button>
      <button class="look" type="button" title="Look at the CN Tower (T)">CN Tower</button>
    </div>
    <button class="atlas" type="button" aria-label="District map" aria-expanded="false" title="Open map (M)">
      <canvas aria-hidden="true"></canvas>
      <span class="map-footer"><span class="street"></span><span class="map-control">M</span></span>
    </button>
    <div class="road-help"><span><b>W S</b> <span class="forward">Drive</span></span><span><b>A D</b> <span class="turn">Steer</span></span><span class="drift"><b>Space</b> Handbrake</span><span>Drag to look</span></div>
    <div class="notice" role="status"></div>
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>
    <div class="loading" role="status">Loading downtown Toronto</div>`;
  world.append(view);
  const el = (selector) => view.querySelector(selector);
  const status = el(".loading"),
    look = el(".look"),
    map = el(".atlas");
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(86, 1, 0.15, 1900);
  const events = new AbortController();
  const { signal } = events;
  const sound = createAudio(el(".sound"), signal);
  let renderer, rig, drag, frame, shadows, drawMap, bounds, trees;
  let pose,
    lastPose,
    lastTime,
    ready = false,
    driveMode = "chase";

  function focus() {
    world.focus({ preventScroll: true });
  }
  function schedule() {
    if (ready && !frame) frame = requestAnimationFrame(draw);
  }
  function label(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }
  function draw(now) {
    frame = 0;
    if (!pose || !ready) return;
    const dt = lastTime ? Math.min(0.05, Math.max(0, (now - lastTime) / 1000)) : 1 / 60;
    lastTime = now;
    const animating = rig.update(pose, dt);
    if (view.dataset.camera !== rig.mode) {
      view.dataset.camera = rig.mode;
      label(
        el(".camera span"),
        { chase: "Chase", driver: "Driver", cinematic: "Cinema", free: "Free look" }[rig.mode] || "Camera",
      );
      label(look, rig.mode === "tower" || rig.mode === "intro" ? "Road view" : "CN Tower");
    }
    shadows(pose);
    trees?.(pose);
    renderer.render(scene, camera);
    drawMap(pose);
    if (animating || pose.speed || pose.impact) schedule();
  }
  function resize() {
    if (!renderer) return;
    const { clientWidth: w, clientHeight: h } = view;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    schedule();
  }
  function readPose() {
    const raw = world.querySelector("[data-testid=city-pose]")?.textContent;
    if (!raw || raw === lastPose) return;
    const values = raw.split(",").map(Number);
    if (values.length !== 11 || !values.every(Number.isFinite)) return;
    lastPose = raw;
    const [x, z, heading, carX, carZ, carHeading, onFoot, speed, steering, slip, impact] = values;
    const walking = Boolean(onFoot);
    if (pose?.walking !== walking) {
      world.dataset.walking = String(walking);
      label(el(".forward"), walking ? "Walk" : "Drive");
      label(el(".turn"), walking ? "Turn" : "Steer");
    }
    const distance = Math.hypot(x - carX, z - carZ);
    const canInteract = walking ? distance <= 3.5 : Math.abs(speed) <= 1.5;
    if (world.dataset.near !== String(canInteract)) world.dataset.near = String(canInteract);
    const reverse = !walking && speed < -0.1;
    if (world.dataset.reverse !== String(reverse)) world.dataset.reverse = String(reverse);
    let message = "";
    if (bounds) {
      const [n, e, s, w] = bounds;
      if (Math.min(x - n, s - x, z - e, w - z) < 16) message = "Edge of district";
      else if (walking && !canInteract) message = "Car · " + Math.round(distance) + " m";
    }
    label(el(".notice"), message);
    pose = { x, z, heading, carX, carZ, carHeading, walking, speed, steering, slip, impact };
    sound.update(pose);
    schedule();
  }
  function setMode(mode) {
    if (!rig) return;
    if (["driver", "chase", "cinematic"].includes(mode)) driveMode = mode;
    rig.setMode(mode);
    focus();
    schedule();
  }
  function toggleMap() {
    const open = map.getAttribute("aria-expanded") !== "true";
    map.setAttribute("aria-expanded", String(open));
    label(el(".map-control"), open ? "Close" : "M");
    map.title = open ? "Close map (M)" : "Open map (M)";
    focus();
    schedule();
  }
  map.addEventListener("click", toggleMap, { signal });
  el(".sound").addEventListener(
    "click",
    () => {
      sound.toggle(pose);
      focus();
    },
    { signal },
  );
  el(".camera").addEventListener(
    "click",
    () => {
      if (!rig || pose?.walking) return;
      setMode({ chase: "driver", driver: "cinematic", cinematic: "chase" }[rig.mode] || driveMode);
    },
    { signal },
  );
  look.addEventListener(
    "click",
    () => {
      if (!rig) return;
      setMode(rig.mode === "tower" || rig.mode === "intro" ? driveMode : "tower");
    },
    { signal },
  );
  world.addEventListener(
    "click",
    (e) => {
      if (e.target.closest("[data-testid=restart]")) {
        if (map.ariaExpanded === "true") toggleMap();
        setMode("chase");
      }
      if (e.target.closest("[data-testid=interact],[data-testid=brake]")) focus();
    },
    { signal, capture: true },
  );
  world.addEventListener(
    "dblclick",
    (e) => {
      if (!e.target.closest("button,a")) setMode(driveMode);
    },
    { signal },
  );
  world.addEventListener(
    "keydown",
    (e) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || !ready) return;
      if (e.key === "Escape") {
        if (map.ariaExpanded === "true") toggleMap();
        else setMode(driveMode);
      }
      if (e.code === "KeyT") look.click();
      if (e.code === "KeyC") el(".camera").click();
      if (e.code === "KeyM") toggleMap();
      if (["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "Space"].includes(e.code) || e.code.startsWith("Arrow")) {
        sound.activate(pose);
        if (map.ariaExpanded === "true") toggleMap();
      }
    },
    { signal },
  );
  world.addEventListener(
    "pointerdown",
    (e) => {
      if (!ready || e.button !== 0) return;
      if (e.target.closest("[data-testid=drive],[data-testid=interact],[data-testid=brake]"))
        sound.activate(pose);
      if (drag || e.target.closest("button,a,[role=slider]")) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      world.setPointerCapture(e.pointerId);
      focus();
    },
    { signal },
  );
  world.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerId !== drag?.id) return;
      rig.drag(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX;
      drag.y = e.clientY;
      schedule();
    },
    { signal },
  );
  world.addEventListener(
    "lostpointercapture",
    (e) => {
      if (e.pointerId === drag?.id) drag = null;
    },
    { signal },
  );
  const changes = new MutationObserver(readPose);
  changes.observe(world, { subtree: true, childList: true, characterData: true });
  const size = new ResizeObserver(resize);
  size.observe(view);

  function dispose() {
    const maps = new Set([scene.environment, scene.background]);
    scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry.dispose();
        for (const material of [obj.material].flat()) {
          for (const value of Object.values(material)) if (value?.isTexture) maps.add(value);
          material.dispose();
        }
        if (obj.isInstancedMesh) obj.dispose();
      }
      obj.shadow?.dispose();
    });
    for (const texture of maps) texture?.dispose();
    renderer?.dispose();
  }

  async function start() {
    renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
    view.prepend(renderer.domElement);
    const [asset, maps, sky, street, cars, district] = await Promise.all([
      new T.GLTFLoader().loadAsync(new URL("bremner.glb", import.meta.url).href),
      textures(),
      environment("kloofendal_48d_partly_cloudy_puresky"),
      environment("urban_street_01"),
      loadCars(),
      fetch(new URL("district.json", import.meta.url), { signal }).then((response) => response.json()),
    ]);
    if (signal.aborted) return;
    scene.background = sky;
    scene.environment = street;
    applyMaterials(asset.scene, maps);
    scene.add(asset.scene);
    const scenery = asset.scene.getObjectByName("grass").userData;
    trees = plantTrees(scene, JSON.parse(scenery.trees), maps);
    parkCars(scene, cars, JSON.parse(scenery.parking));
    bounds = district.bounds;
    shadows = daylight(scene, renderer);
    drawMap = navigation(map, district);
    rig = createCameraRig(scene, camera, cars, district);
    resize();
    readPose();
    ready = true;
    draw(performance.now());
    status.remove();
    focus();
  }
  start().catch((error) => {
    if (signal.aborted) return;
    console.error(error);
    ready = false;
    status.textContent = "Toronto couldn’t load. Check WebGL and the local scene files.";
    const retry = document.createElement("button");
    retry.textContent = "Reload";
    retry.onclick = () => location.reload();
    status.append(retry);
  });
  return () => {
    ready = false;
    events.abort();
    size.disconnect();
    changes.disconnect();
    cancelAnimationFrame(frame);
    dispose();
    view.remove();
  };
}

let current, unmount;
function sync() {
  const world = document.querySelector("[data-testid=world]");
  if (world === current) return;
  unmount?.();
  current = world;
  unmount = world ? mount(world) : undefined;
}
new MutationObserver(sync).observe(document.body, { childList: true, subtree: true });
sync();
