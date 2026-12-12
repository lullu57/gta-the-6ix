// exact owns the simulation. this camera reads the published local pose in metres.
import * as T from "./three.js";
import { applyMaterials, textures } from "./surfaces.js";
import { loadCars, parkCars } from "./parking.js";
import { plantTrees } from "./trees.js";
import { createCameraRig } from "./camera.js";
import { navigation } from "./navigation.js";
import { createProps } from "./props.js";
import { createRaces } from "./race.js";
import { createAircraft } from "./aircraft.js";
import { createAirfield } from "./airfield.js";
import { flightPose, createInstruments } from "./flight-deck.js";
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
      <span class="map-footer"><span class="street"></span><span class="pin-help">Tap a road to set a route</span><span class="map-control">M</span></span>
    </button>
    <div class="road-help"><span><b>W S</b> <span class="forward">Drive</span></span><span><b>A D</b> <span class="turn">Steer</span></span><span class="drift"><b>Space</b> Handbrake</span><span class="drift"><b>Q</b> Look back</span><span>Drag to look</span></div>
    <div class="tach" aria-hidden="true"><b>1</b><i></i></div>
    <div class="notice" role="status"></div>
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>
    <div class="loading" role="status">Loading GTA: The 6ix</div>`;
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
  let renderer, rig, drag, frame, shadows, drawMap, bounds, trees, races, props, parking, parked;
  let broken = "",
    lastBroken,
    wasMoving = false;
  const instruments = createInstruments(view);
  let flight = null,
    lastFlight = "",
    roadRig,
    airRig,
    airfield;
  let groundView = "chase";
  const tach = el(".tach");
  const rpm = tach.querySelector("i");
  const gear = tach.querySelector("b");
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
    parking.sync(parked);
    const subject = flight || pose;
    if (flight && !airRig) airRig = createAircraft(scene, camera);
    rig = flight ? airRig : roadRig;
    airfield(flight, dt);
    const animating = rig.update(subject, dt);
    if (view.dataset.camera !== rig.mode) {
      view.dataset.camera = rig.mode;
      label(
        el(".camera span"),
        flight && rig.mode === "driver"
          ? "Cockpit"
          : { chase: "Chase", driver: "Driver", cinematic: "Cinema", free: "Free look" }[rig.mode] ||
              "Camera",
      );
      label(
        look,
        rig.mode === "tower" || rig.mode === "intro" ? (flight ? "Plane view" : "Road view") : "CN Tower",
      );
    }
    shadows(subject);
    trees?.(subject);
    if (lastBroken !== broken) {
      const hits = props.sync(broken);
      if (hits) sound.crash(pose);
      renderer.shadowMap.needsUpdate = true;
      lastBroken = broken;
    }
    const flying = props.update(pose, dt);
    if (wasMoving && !props.active) renderer.shadowMap.needsUpdate = true;
    wasMoving = Boolean(props.active);
    if (view.dataset.flying !== String(props.active)) view.dataset.flying = String(props.active);
    const racing = !flight && races.update(pose, now, broken, parked);
    renderer.render(scene, camera);
    if (status.isConnected) {
      status.remove();
      focus();
    }
    if (flight) drawMap.flight(flight);
    else drawMap(pose, races.state);
    if (animating || racing || flying || subject.speed || subject.impact || (flight && flight.state !== 5))
      schedule();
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
  function readFlight() {
    const raw = world.querySelector("[data-testid=flight]")?.textContent || "";
    if (!ready || raw === lastFlight) return false;
    const previous = flight;
    flight = flightPose(raw);
    lastFlight = raw;
    if (Boolean(previous) !== Boolean(flight)) {
      drag = null;
      world.dataset.flight = String(Boolean(flight));
      world.dataset.walking = String(!flight && pose.walking);
      renderer.shadowMap.needsUpdate = true;
      scene.fog.density = flight ? 0.00048 : 0.00115;
      scene.fog.color.setHex(flight ? 0xbcbec9 : 0xc5d7e8);
      if (map.ariaExpanded === "true") toggleMap();
      if (flight) {
        races.suspend();
        roadRig.park(pose);
        groundView = driveMode;
        driveMode = "chase";
        camera.far = 6500;
        camera.near = 0.55;
      } else {
        airRig?.hide();
        camera.far = 1900;
        camera.near = 0.15;
        driveMode = groundView;
        roadRig.reset();
        roadRig.setMode(driveMode);
      }
      camera.updateProjectionMatrix();
      focus();
    }
    if (flight) {
      if (
        previous &&
        ((flight.state === 0 && previous.state !== 0) ||
          Math.hypot(flight.x - previous.x, flight.z - previous.z) > 50)
      ) {
        airRig?.hide();
        driveMode = "chase";
      }
      if (flight.state === 5 && previous?.state !== 5) sound.crash(previous || flight);
      if (flight.state === 4 && previous?.state !== 4) sound.beep(true);
      instruments(flight);
    }
    sound.update(flight || pose);
    schedule();
    return true;
  }
  function readPose() {
    // exact reconciles the canvas children when the flight controls mount or unmount.
    // keep the same renderer and its loaded scene through that transition.
    if (view.parentNode !== world) world.append(view);
    readFlight();
    const raw = world.querySelector("[data-testid=city-pose]")?.textContent;
    const nextParked = world.querySelector("[data-testid=parked]")?.textContent || "";
    const nextBroken = world.querySelector("[data-testid=broken]")?.textContent || "";
    const ticks = Number(world.querySelector("[data-testid=ticks]")?.textContent) || 0;
    if (!raw || (raw === lastPose && parked === nextParked && nextBroken === broken && ticks === pose?.ticks))
      return;
    broken = nextBroken;
    parked = nextParked;
    const values = raw.split(",").map(Number);
    if (values.length !== 15 || !values.every(Number.isFinite)) return;
    lastPose = raw;
    const [
      x,
      z,
      heading,
      carX,
      carZ,
      carHeading,
      onFoot,
      speed,
      steering,
      slip,
      impact,
      engineRpm,
      transmission,
      throttle,
      brake,
    ] = values;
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
    pose = {
      x,
      z,
      heading,
      carX,
      carZ,
      carHeading,
      walking,
      speed,
      steering,
      slip,
      impact,
      ticks,
      rpm: engineRpm,
      gear: transmission,
      throttle,
      brake,
    };
    label(gear, transmission < 0 ? "R" : String(transmission));
    rpm.style.transform = "scaleX(" + Math.min(1, engineRpm / 7400) + ")";
    tach.classList.toggle("redline", engineRpm >= 6500);
    if (!flight) sound.update(pose);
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
  map.addEventListener(
    "click",
    (e) => {
      if (!flight && map.ariaExpanded === "true" && e.detail && drawMap && !e.target.closest(".map-footer")) {
        const goal = drawMap.location(e.clientX, e.clientY);
        if (goal) races.navigate(goal, "Waypoint");
      }
      toggleMap();
    },
    { signal },
  );
  el(".sound").addEventListener(
    "click",
    () => {
      sound.toggle(flight || pose);
      focus();
    },
    { signal },
  );
  el(".camera").addEventListener(
    "click",
    () => {
      if (!rig || (!flight && pose?.walking)) return;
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
        rig?.reset?.();
        races?.reset();
        setMode("chase");
      }
      if (e.target.closest("[data-action]")) focus();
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
      if (e.code === "KeyR" && !flight) {
        if (map.ariaExpanded === "true") toggleMap();
        races.toggle();
        return;
      }
      if (races.open) {
        if (e.key === "Escape") races.toggle(false);
        return;
      }
      if (e.key === "Escape") {
        if (map.ariaExpanded === "true") toggleMap();
        else setMode(driveMode);
      }
      if (e.code === "KeyT") look.click();
      if (e.code === "KeyC") el(".camera").click();
      if (e.code === "KeyQ" && rig.rearView(true)) schedule();
      if (e.code === "KeyM") toggleMap();
      if (
        ["KeyW", "KeyA", "KeyS", "KeyD", "KeyE", "KeyF", "KeyL", "KeyX", "Space"].includes(e.code) ||
        e.code.startsWith("Arrow")
      ) {
        sound.activate(flight || pose);
        if (map.ariaExpanded === "true") toggleMap();
      }
    },
    { signal },
  );
  function releaseGlance() {
    rig?.rearView(false);
    schedule();
  }
  window.addEventListener(
    "keyup",
    (e) => {
      if (e.code === "KeyQ") releaseGlance();
    },
    { signal },
  );
  window.addEventListener("blur", releaseGlance, { signal });
  world.addEventListener(
    "pointerdown",
    (e) => {
      if (!ready || e.button !== 0) return;
      if (e.target.closest("[data-action]")) sound.activate(flight || pose);
      if (drag || e.target.closest("button,a,[role=slider],.event-picker")) return;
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
    const [asset, maps, sky, street, cars, district, pace] = await Promise.all([
      new T.GLTFLoader().loadAsync(new URL("bremner.glb", import.meta.url).href),
      textures(),
      environment("kloofendal_48d_partly_cloudy_puresky"),
      environment("urban_street_01"),
      loadCars(),
      fetch(new URL("district.json", import.meta.url), { signal }).then((response) => response.json()),
      fetch(new URL("pace.json", import.meta.url), { signal })
        .then((response) => response.json())
        .catch(() => ({})),
    ]);
    if (signal.aborted) return;
    scene.background = sky;
    scene.environment = street;
    applyMaterials(asset.scene, maps);
    scene.add(asset.scene);
    const scenery = asset.scene.getObjectByName("grass").userData;
    trees = plantTrees(scene, JSON.parse(scenery.trees), maps);
    const positions = JSON.parse(scenery.parking);
    parking = parkCars(scene, cars, positions);
    bounds = district.bounds;
    shadows = daylight(scene, renderer);
    props = createProps(scene, district);
    races = createRaces(view, scene, cars[0], district, {
      positions,
      pace,
      focus,
      schedule,
      beep: sound.beep,
      reset: () => world.querySelector("[data-testid=restart]").click(),
    });
    drawMap = navigation(map, district);
    roadRig = rig = createCameraRig(scene, camera, cars, district, parking);
    airfield = createAirfield(scene, district, maps);
    resize();
    readPose();
    ready = true;
    readFlight();
    draw(performance.now());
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
