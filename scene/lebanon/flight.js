import * as T from "./three.js";
import { skyName, sunlight } from "./time.js";
import { setGridHold } from "./drive-controls.js";
import { makeAirframe } from "./airframe.js";
import { flightChart } from "./chart.js";
import { createTerrain, terrainHeight } from "./terrain.js";
import { cruise, depart } from "./cruise.js";

const coastalApproach = { x: 3860, z: 6120, yaw: 0.72, altitude: 2650 };
const rad = Math.PI / 180;
const format = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });

function cityFromAbove(data) {
  // place the surveyed footprints on the elevation grid, including slopes.
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.91 }),
    data.length / 6,
  );
  const block = new T.Object3D();
  const colors = [0xb6a391, 0xe1d8cd, 0xd1c4ae, 0xe4d2b7, 0xaca6a0].map((c) => new T.Color(c));
  for (let i = 0; i < mesh.count; i++) {
    const k = 6 * i,
      x = data[k],
      z = data[k + 1],
      height = data[k + 2];
    block.position.set(x, terrainHeight(x, z) + height / 2 - 4, z);
    block.rotation.y = -data[k + 3];
    block.scale.set(data[k + 4], height + 8, data[k + 5]);
    block.updateMatrix();
    mesh.setMatrixAt(i, block.matrix);
    mesh.setColorAt(i, colors[i % colors.length]);
  }
  return mesh;
}

export function attachCountry({
  world,
  view,
  scene,
  camera,
  renderer,
  schedule,
  signal,
  focus,
  available,
  closeMap,
  read,
  sound,
}) {
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("flight.css", import.meta.url).href;
  const enter = document.createElement("button");
  enter.type = "button";
  enter.className = "fly-lebanon";
  enter.title = "Fly over Lebanon (F)";
  enter.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13 10.5 9V4c0-3.4 3-3.4 3 0v5l7.5 4v2l-7.5-2v5l2.5 2v1l-4-1-4 1v-1l2.5-2v-5L3 15z"/></svg>Fly Lebanon';
  view.append(css, enter);
  const overlay = document.createElement("section");
  overlay.className = "lebanon-flight";
  overlay.setAttribute("aria-label", "Lebanon flight");
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="lb-header">
      <button type="button" class="lb-return">Back to Beirut <kbd>F</kbd></button>
      <div class="lb-compass"><b></b><span></span></div>
      <button class="lb-view" type="button">Hide plane <kbd>C</kbd></button>
    </div>
    <div class="lb-stats"><div><small>Altitude</small><strong></strong> m</div><div><small>Airspeed</small><strong></strong> km/h</div></div>
    <div class="lb-guide"><span><kbd>W S</kbd> Speed</span><span><kbd>A D</kbd> Bank</span><span><kbd>↑ ↓</kbd> Climb / descend</span><span><kbd>Shift</kbd> 4× travel</span><span>Drag to look</span></div>
    <div class="lb-pad">
      <div><button data-control="KeyA" aria-label="Bank left">←</button><button data-control="KeyD" aria-label="Bank right">→</button></div>
      <div class="lb-thrust"><button data-control="KeyS" aria-label="Slow down">−</button><button data-control="KeyW" aria-label="Speed up">+</button></div>
      <div><button data-control="ArrowUp" aria-label="Climb">↑</button><button data-control="ArrowDown" aria-label="Descend">↓</button></div>
    </div>`;
  document.body.append(overlay);
  const el = (selector) => overlay.querySelector(selector);
  const [altitude, speed] = overlay.querySelectorAll(".lb-stats strong");
  const compass = el(".lb-compass b"),
    bearing = el(".lb-compass span");
  const keys = new Set();
  const air = new T.Scene(),
    eye = new T.PerspectiveCamera(58, 1, 1.4, 82000);
  air.fog = new T.FogExp2(0xc4d9eb, 0.000031);
  air.environment = scene.environment;
  air.environmentIntensity = 0.52;
  const sun = new T.DirectionalLight(0xfff4de, 2.5);
  const ambient = new T.HemisphereLight(0xf2faff, 0xa99879, 1.68);
  const sky = scene.getObjectByName(skyName).clone();
  air.add(sun, ambient, sky);
  let terrain, plane, chart, pos, buildings, loading, hour, drag;
  let active = false,
    exterior = true,
    bankLook = 0,
    heightLook = 0;
  const on = (node, type, handler, options = {}) => node.addEventListener(type, handler, { ...options, signal });
  const reset = () => {
    keys.clear();
    drag = null;
    bankLook = heightLook = 0;
  };
  function relocate(point) {
    reset();
    pos = depart(point, terrainHeight);
    schedule();
  }
  async function prepare() {
    enter.disabled = true;
    try {
      const country = await createTerrain(scene);
      enter.lastChild.textContent = "Fly Lebanon";
      if (signal.aborted) return country.dispose();
      terrain = country;
      terrain.setStreetMode(true);
      chart = flightChart(overlay, terrain, relocate, signal);
      camera.far = 62000;
      camera.updateProjectionMatrix();
      schedule();
    } catch (error) {
      console.error(error);
      enter.textContent = "Retry flight";
      loading = null;
    } finally {
      enter.disabled = false;
    }
  }
  function switchView() {
    exterior = !exterior;
    el(".lb-view").firstChild.data = exterior ? "Hide plane " : "Show plane ";
    reset();
  }
  async function toggle() {
    reset();
    if (active) {
      chart.toggle(false);
      terrain.setStreetMode(true);
      scene.add(terrain.group);
      world.removeAttribute("data-expedition");
      overlay.hidden = true;
      active = false;
      setGridHold(false);
      sound.update(read());
      renderer.shadowMap.needsUpdate = true;
      focus();
    } else {
      if (enter.disabled) await loading;
      if (active || signal.aborted) return;
      if (!terrain) {
        loading ??= prepare();
        await loading;
        if (!terrain || signal.aborted) return;
      }
      if (!available() || document.querySelector('[data-testid="grid-hold"]')?.checked) {
        enter.lastChild.textContent = "Finish drive first";
        setTimeout(() => {
          enter.lastChild.textContent = "Fly Lebanon";
        }, 2200);
        return;
      }
      closeMap();
      setGridHold(true);
      if (!plane) plane = makeAirframe(air);
      terrain.setStreetMode(false);
      air.add(terrain.group);
      if (!pos) relocate(coastalApproach);
      active = true;
      if (!buildings) {
        fetch(new URL("beirut-houses.bin", import.meta.url), { signal })
          .then((r) => r.arrayBuffer())
          .then((bytes) => {
            if (signal.aborted || !active || buildings) return;
            buildings = cityFromAbove(new Float32Array(bytes));
            air.add(buildings);
          })
          .catch((e) => {
            if (!signal.aborted) console.warn(e);
          });
      }
      world.dataset.expedition = "true";
      overlay.hidden = false;
      sound.activate(pos);
    }
    schedule();
  }

  on(enter, "click", toggle);
  on(el(".lb-return"), "click", toggle);
  on(el(".lb-view"), "click", switchView);
  on(window, "blur", reset);
  on(
    window,
    "keydown",
    (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.target.matches?.("input, textarea, [contenteditable]")) return;
      if (!active && e.code !== "KeyF") return;
      if (active && ["Enter", "Space", "Tab"].includes(e.code) && e.target.closest?.("button,a")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === "KeyF" || (e.code === "Escape" && !chart.open)) toggle();
      else if (e.code === "KeyM" || e.code === "Escape") {
        reset();
        chart.toggle(!chart.open);
      } else if (!chart.open && e.code === "KeyC") switchView();
      else if (!chart.open) keys.add(e.code);
    },
    { capture: true },
  );
  on(window, "keyup", (e) => keys.delete(e.code), { capture: true });
  for (const button of overlay.querySelectorAll("[data-control]")) {
    on(button, "pointerdown", (e) => {
      button.setPointerCapture(e.pointerId);
      keys.add(button.dataset.control);
    });
    on(button, "lostpointercapture", () => keys.delete(button.dataset.control));
  }
  on(overlay, "pointerdown", (e) => {
    if (chart.open || e.target !== overlay) return;
    overlay.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  on(overlay, "pointermove", (e) => {
    if (e.pointerId !== drag?.id) return;
    bankLook = (e.clientX - drag.x) * 0.008;
    heightLook = Math.max(-0.9, Math.min(0.64, (e.clientY - drag.y) * 0.006));
  });
  on(overlay, "lostpointercapture", (e) => {
    if (e.pointerId === drag?.id) drag = null;
  });
  loading = prepare();
  return {
    get active() {
      return active;
    },
    street(localHour) {
      if (!terrain || hour === localHour) return;
      hour = localHour;
      const s = sunlight(hour);
      terrain.group.children[0].material.color.setScalar(0.065 + 0.935 * s.day);
      sun.position.set(s.x, s.y, s.z);
      sun.intensity = 2.35 * s.day;
      ambient.intensity = 0.41 + 1.38 * s.day;
      air.fog.color.copy(scene.fog.color);
    },
    draw(dt) {
      if (!chart.open) cruise(pos, keys, dt, terrainHeight, terrain.bounds);
      if (!drag) {
        bankLook *= Math.exp(-dt * 4);
        heightLook *= Math.exp(-dt * 4);
      }
      const yaw = pos.yaw + bankLook;
      const behind = exterior ? 59 : -20;
      const lift = exterior ? 31 - pos.pitch * 37 : 3;
      eye.position.set(pos.x + behind * Math.cos(yaw), pos.y + lift, pos.z + behind * Math.sin(yaw));
      eye.rotation.set(-0.305 + pos.pitch * 0.52 + heightLook, Math.PI / 2 - yaw, -pos.bank * 0.2, "YXZ");
      const aspect = camera.aspect;
      if (aspect !== eye.aspect) {
        eye.aspect = aspect;
        eye.fov = aspect < 1 ? 81 : 58;
        eye.updateProjectionMatrix();
      }
      plane.update(pos, dt, false);
      plane.plane.visible = exterior;
      terrain.update(eye);
      renderer.render(air, eye);
      sound.update(pos);
      chart.update(pos);
      const angle = ((Math.round(pos.yaw / rad) % 360) + 360) % 360;
      compass.textContent = String(angle).padStart(3, "0") + "°";
      bearing.textContent = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(angle / 45) % 8];
      altitude.textContent = format.format(pos.y);
      speed.textContent = format.format(pos.speed * 3.6);
    },
    dispose() {
      if (active) setGridHold(false);
      overlay.remove();
      terrain?.dispose();
      sky.removeFromParent();
      air.traverse((obj) => {
        obj.geometry?.dispose();
        obj.material?.map?.dispose();
        obj.material?.dispose();
        if (obj.isInstancedMesh) obj.dispose();
      });
    },
  };
}
