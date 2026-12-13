import * as T from "/deck/three.js";
import { createVehicle } from "/deck/vehicle.js";
import { createPeople } from "/deck/pedestrians.js";
import { surfaceHeight } from "/deck/spatial.js";
import { canvasMap } from "/deck/surfaces.js";

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

// keep two packets of history and coast for at most one missing packet.
// use relay timing so a burst of messages doesn't speed cars through a turn.
class Motion {
  frames = [];

  push({ pose, timestamp }, received) {
    const prev = this.frames.at(-1);
    if (prev && timestamp < prev.timestamp) return;
    if (prev && (received - prev.received > 500 || prev.pose.walking !== pose.walking ||
        Math.hypot(pose.x - prev.pose.x, pose.z - prev.pose.z) > 16)) this.frames.length = 0;
    let time = received;
    if (this.frames.length) {
      const predicted = prev.time + timestamp - prev.timestamp;
      time = Math.max(prev.time + 1, predicted + clamp(received - predicted, -5, 5));
      if (Math.abs(time - received) > 200) {
        this.frames.length = 0;
        time = received;
      }
    }
    this.frames.push({ time, received, timestamp, pose });
    if (this.frames.length > 8) this.frames.shift();
  }

  sample(now) {
    const at = now - 120;
    while (this.frames.length > 2 && this.frames[1].time <= at) this.frames.shift();
    const [a, b] = this.frames;
    if (!b || at < a.time) return a?.pose;
    const extra = Math.abs(b.pose.speed) > 0.1 ? 65 : 0;
    const t = (Math.min(at, b.time + extra) - a.time) / Math.max(1, b.time - a.time);
    const pose = { ...b.pose };
    for (const k of ["x", "z", "carX", "carZ", "roadY", "roadPitch"]) {
      const x = a.pose[k] || 0;
      pose[k] = x + ((b.pose[k] || 0) - x) * t;
    }
    for (const k of ["heading", "carHeading"]) {
      const delta = b.pose[k] - a.pose[k];
      pose[k] = a.pose[k] + Math.atan2(Math.sin(delta), Math.cos(delta)) * t;
    }
    return pose;
  }
}

function panel(view, signal) {
  const dock = document.createElement("div");
  dock.className = "online-drive";
  dock.innerHTML = `
    <button type="button" aria-controls="drive-players" aria-expanded="false">
      <i></i><span aria-live="polite">Connecting</span>
      <svg viewBox="0 0 12 8" width="10" height="7" fill="none" aria-hidden="true"><path d="m1 1 5 5 5-5" stroke="currentColor" stroke-width="1.6"/></svg>
    </button>
    <section id="drive-players" hidden>
      <strong>Online drive</strong>
      <ul></ul>
      <nav><a href="/account/">Account</a><a class="play-solo" href="/play/?online=0">Play solo</a></nav>
    </section>`;
  const button = dock.querySelector("button"), message = dock.querySelector("span");
  const sheet = dock.querySelector("section"), list = dock.querySelector("ul");
  const solo = new URL(location.href);
  solo.searchParams.set("online", "0");
  sheet.querySelector(".play-solo").href = solo.href;
  const toggle = (open) => {
    sheet.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.onclick = () => toggle(sheet.hidden);
  dock.addEventListener("pointerdown", e => e.stopPropagation());
  window.addEventListener("pointerdown", e => {
    if (!sheet.hidden && !dock.contains(e.target)) toggle(false);
  }, { signal, capture: true });
  window.addEventListener("keydown", e => {
    if (e.key === "Escape" && !sheet.hidden) {
      toggle(false);
      button.focus();
      e.stopPropagation();
    }
  }, { signal, capture: true });
  view.append(dock);
  return (text, players = [], me) => {
    message.textContent = text;
    dock.toggleAttribute("data-connected", !!me);
    list.replaceChildren();
    for (const player of players) {
      const row = document.createElement("li");
      row.style.setProperty("--paint", player.color);
      row.textContent = player.name + (player.id === me ? " (you)" : "");
      list.append(row);
    }
  };
}

// keep the relay session separate from the simulation. during a credential
// refresh, wait for a new welcome before retiring the previous connection.
function connect(signal, receive, status) {
  const url = new URL("/drive", location.href);
  url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
  let active, pending, lastReply, timeout, retry, refresh, failures = 0;
  let suspended = false;
  function send(packet) {
    if (active?.readyState !== WebSocket.OPEN || active.bufferedAmount > 16384) return false;
    active.send(JSON.stringify(packet));
    return true;
  }
  function stop() {
    clearTimeout(refresh);
    clearTimeout(timeout);
    clearTimeout(retry);
    const sockets = [active, pending];
    active = pending = null;
    for (const ws of sockets) ws?.close();
  }
  function open() {
    if (pending || suspended || signal.aborted) return;
    const ws = pending = new WebSocket(url);
    timeout = setTimeout(() => ws.close(), 10000);
    ws.onmessage = ({ data }) => {
      if (ws !== pending && ws !== active) return;
      const packet = JSON.parse(data);
      // the relay can revoke a seat before the browser finishes closing tcp.
      if (packet.type === "closed") {
        disconnected(packet);
        ws.close();
        return;
      }
      if (ws === pending) {
        if (packet.type !== "welcome") return;
        clearTimeout(timeout);
        clearTimeout(refresh);
        const old = active;
        active = ws;
        pending = null;
        old?.close();
        failures = 0;
        refresh = setTimeout(open, 9 * 60 * 1000);
      }
      lastReply = performance.now();
      receive(packet, lastReply);
    };
    ws.onclose = disconnected;
    function disconnected({ code }) {
      if (ws !== active && ws !== pending) return;
      if (ws === active) {
        active = null;
        clearTimeout(refresh);
        if (pending) return;
      } else {
        pending = null;
        clearTimeout(timeout);
      }
      const final = { 4001: "Sign in again", 4002: "Playing in another tab", 1008: "Offline" }[code];
      if (final || failures >= 4) {
        stop();
        status(final || "Offline");
        return;
      }
      if (!active) status("Reconnecting");
      clearTimeout(retry);
      retry = setTimeout(open, 1000 * 2 ** failures++);
    }
  }
  const heartbeat = setInterval(() => {
    if (!active) return;
    const now = performance.now();
    if (now - lastReply > 18000) active.close();
    else send({ type: "ping", echo: now });
  }, 5000);
  window.addEventListener("pagehide", () => { suspended = true; stop(); }, { signal });
  window.addEventListener("pageshow", e => {
    if (e.persisted && suspended) {
      suspended = false;
      open();
    }
  }, { signal });
  signal.addEventListener("abort", () => { clearInterval(heartbeat); stop(); }, { once: true });
  open();
  return send;
}

// bind one reusable nameplate texture to each car. depth testing lets buildings
// occlude names, and the plate follows the driver when they get out.
function nameplate(scene) {
  const map = canvasMap(384, 96, () => {});
  map.flipY = true;
  const mat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, fog: false });
  const tag = new T.Mesh(new T.PlaneGeometry(1, 0.25), mat);
  tag.visible = false;
  scene.add(tag);
  function paint({ name, color }) {
    const ctx = map.image.getContext("2d");
    ctx.clearRect(0, 0, 384, 96);
    ctx.fillStyle = "#081523eb";
    ctx.beginPath();
    ctx.roundRect(0, 0, 384, 90, 45);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(43, 45, 14, 0, 2 * Math.PI);
    ctx.fill();
    ctx.strokeStyle = "#ffffff88";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "white";
    ctx.font = "bold 47px system-ui";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name, 212, 44, 278);
    map.needsUpdate = true;
  }
  return { tag, paint };
}

// reuse the loaded garage models and recycle the seven remote slots across joins.
export function sixOnline({ scene, camera, renderer, cars, gt, suggestPaint, view, signal, schedule }) {
  const display = panel(view, signal);
  const peers = new Map(), free = [], walkers = [], occupied = [];
  const point = new T.Vector3();
  const ground = surfaceHeight(scene);
  let people, me, sent, lastSent = -Infinity, previous = 0;
  function remove(id) {
    const peer = peers.get(id);
    if (peer?.model) {
      const { vehicle, tag } = peer.model;
      vehicle.root.visible = tag.visible = false;
      vehicle.reset();
      free.push(peer.model);
    }
    peers.delete(id);
  }
  function clear(text) {
    for (const id of peers.keys()) remove(id);
    me = null;
    display(text);
    schedule();
  }
  function packet(m, now) {
    if (m.type === "welcome" || m.type === "state") {
      if (m.type === "welcome") {
        for (const id of peers.keys()) remove(id);
        me = m.me;
        sent = undefined;
        suggestPaint(m.players.find(player => player.id === me)?.color);
      }
      for (const id of peers.keys()) if (!m.players.some(p => p.id === id)) remove(id);
      for (const player of m.players) {
        if (player.id === me) continue;
        const current = peers.get(player.id);
        if (current) {
          if (current.name !== player.name || current.color !== player.color) current.model?.paint(player);
          current.name = player.name;
          current.color = player.color;
          current.actor.paint.set(player.color);
          continue;
        }
        peers.set(player.id, { ...player, motion: new Motion(), actor: {
          style: parseInt(player.color.slice(1), 16), gait: 0, scale: 1, look: 0,
          paint: new T.Color(player.color),
        } });
      }
      for (const pose of m.poses || []) peers.get(pose.id)?.motion.push(pose, now);
      display(m.players.length + (m.players.length === 1 ? " driver" : " drivers"), m.players, me);
    } else if (m.type === "pose") {
      peers.get(m.id)?.motion.push(m, now);
    } else if (m.type === "away") {
      const peer = peers.get(m.id);
      if (peer) peer.motion.frames.length = 0;
    } else return;
    schedule();
  }
  const send = connect(signal, packet, clear);
  function publish(local, now) {
    if (!me) return;
    if (!local) {
      if (sent !== null && send({ type: "away" })) sent = null;
      return;
    }
    if (now - lastSent < 70) return;
    // share the visible car only. credits, unlocks and other saved paints stay local.
    const { x, z, heading, carX, carZ, carHeading, walking, speed, steering, slip,
      impact, rpm, gear, throttle, brake, roadY, roadPitch, vehicle, track, paint } = local;
    const pose = { vehicle, track, paint, x, z, heading, carX, carZ, carHeading, walking, speed, steering,
      slip, impact, rpm, gear, throttle, brake, roadY: roadY || 0, roadPitch: roadPitch || 0 };
    lastSent = now;
    const next = JSON.stringify(pose);
    if (next !== sent && send({ type: "pose", pose })) sent = next;
  }
  function model(peer) {
    const item = free.pop() || { vehicle: createVehicle(scene, cars, undefined, gt, { remote: true }), ...nameplate(scene) };
    item.vehicle.root.name = "online-car";
    item.paint(peer);
    return item;
  }
  return (local, now) => {
    publish(local, now);
    const dt = clamp((now - previous) / 1000, 0, 0.08);
    previous = now;
    occupied.length = walkers.length = 0;
    let active = false;
    const width = Math.max(1, view.clientWidth);
    const labelWidth = clamp(width * 0.22, 82, 108) / width;
    const lens = camera.projectionMatrix.elements[0];
    camera.updateMatrixWorld();
    for (const peer of peers.values()) {
      const pose = local && peer.motion.sample(now);
      if (!pose) {
        if (peer.model) peer.model.vehicle.root.visible = peer.model.tag.visible = false;
        continue;
      }
      const dist = Math.hypot(pose.x - local.x, pose.z - local.z);
      const carDist = Math.hypot(pose.carX - local.x, pose.carZ - local.z);
      if (!peer.model && Math.min(dist, carDist) > 240) continue;
      const { vehicle, tag } = peer.model ??= model(peer);
      // a restart can put several drivers on the same grid point. keep the
      // local car and chase camera clear until their paths separate.
      const dx = pose.carX - local.carX, dz = pose.carZ - local.carZ;
      const sin = Math.sin(local.carHeading), cos = Math.cos(local.carHeading);
      const overlap = Math.abs(dx * cos + dz * sin) < 1.9 && Math.abs(dx * sin - dz * cos) < 4.5;
      const duplicate = occupied.some(p => Math.hypot(p.carX - pose.carX, p.carZ - pose.carZ) < 1.8);
      const behind = Math.hypot(camera.position.x - pose.carX, camera.position.z - pose.carZ) < 3.2;
      if (!duplicate) occupied.push(pose);
      vehicle.root.visible = !overlap && !duplicate && !behind && carDist < 240;
      if (vehicle.root.visible) {
        // clients connected before the rollout send only motion.
        vehicle.update({
          ...pose, vehicle: pose.vehicle ?? "gt", paint: pose.paint ?? peer.color,
          slip: 0, roadY: pose.roadY || undefined,
        }, dt, true, carDist);
      }
      const y = pose.roadY || ground(pose.x, pose.z);
      if (pose.walking && dist < 100 && dist > 0.55) {
        const p = peer.actor;
        const speed = Math.abs(pose.speed);
        p.gait += dt * speed * 4;
        Object.assign(p, { x: pose.x, y, z: pose.z, yaw: Math.PI - pose.heading,
          walking: Math.min(1, speed / 1.6), moving: speed > 0.1 });
        walkers.push(p);
      }
      tag.visible = dist < 115 && (pose.walking || (!duplicate && !behind));
      if (tag.visible) {
        tag.position.set(pose.x, y + 2.55, pose.z);
        tag.quaternion.copy(camera.quaternion);
        point.copy(tag.position).applyMatrix4(camera.matrixWorldInverse);
        tag.visible = point.z < -1 && Math.abs(point.x * lens) < -point.z * (1 - labelWidth);
        tag.scale.setScalar(clamp(-2 * point.z * labelWidth / lens, 0.1, 11));
        tag.material.opacity = clamp((115 - dist) / 30, 0, 1);
      }
      if (now - peer.motion.frames.at(-1).received < 215) active = true;
    }
    if (walkers.length) {
      people ??= createPeople(scene, renderer, () => walkers);
      for (const p of walkers) if (p.clothes) p.clothes.coat = p.paint;
    }
    if (people) people.update(local, dt);
    if (active) schedule();
  };
}
