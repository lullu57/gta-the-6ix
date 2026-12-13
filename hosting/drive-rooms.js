import { DurableObject } from "cloudflare:workers";
import { finishes, isPaint, vehicles } from "../deck/vehicle-options.js";

const colors = finishes.map(([, color]) => color);
const models = new Set(vehicles.map(([id]) => id).filter(id => id !== "track"));
const roomLimit = 8;
const shardLimit = 6 * roomLimit;
const idleMs = 25_000;
const refreshMs = 600_000;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// only forward the driving fields. never relay client identity, text, or private game state.
function cleanPose(value) {
  if (!value || typeof value !== "object") return;
  const {
    x, z, heading, carX, carZ, carHeading, walking, speed, steering, slip,
    impact, rpm, gear, throttle, brake, roadY = 0, roadPitch = 0, vehicle, track, paint,
  } = value;
  if (![x, z, heading, carX, carZ, carHeading, speed, steering, slip, impact,
    rpm, gear, throttle, brake, roadY, roadPitch].every(Number.isFinite)) return;
  // toronto district bounds in metres, shared by the street and raised carriageways.
  if ([x, carX].some(v => v < -3630 || v > 380) || [z, carZ].some(v => v < -3000 || v > 1800)) return;
  if (typeof walking !== "boolean" || (!walking && (x !== carX || z !== carZ))) return;
  if (Math.abs(heading) > 1e6 || Math.abs(carHeading) > 1e6 || Math.abs(speed) > 100 ||
      Math.abs(steering) > 1.01 || [slip, impact, throttle, brake].some(v => v < 0 || v > 1.01) ||
      rpm < 0 || rpm > 12_000 || !Number.isInteger(gear) || gear < -1 || gear > 10 ||
      Math.abs(roadY) > 30 || Math.abs(roadPitch) > 0.5) return;
  // older clients omit all three fields. the track edition uses the gt model.
  const appearance = vehicle !== undefined || track !== undefined || paint !== undefined;
  if (appearance && (!models.has(vehicle) || typeof track !== "boolean" ||
      (track && vehicle !== "gt") || !isPaint(paint))) return;
  return {
    x, z, heading, carX, carZ, carHeading, walking, speed, steering, slip,
    impact, rpm, gear, throttle, brake, roadY, roadPitch,
    ...(appearance ? { vehicle, track, paint } : {}),
  };
}

function send(socket, packet) {
  if (socket.readyState === WebSocket.OPEN) socket.send(packet);
}

function directory(room) {
  return Array.from(room.values(), ({ id, name, color }) => ({ id, name, color }));
}

function share(room, message, except) {
  const packet = JSON.stringify(message);
  for (const socket of room.keys()) if (socket !== except) send(socket, packet);
}

// each object is a bounded matchmaking shard. the worker verifies a session on every upgrade.
// account ids are private, while public ids and colors last only for a seat in one drive.
export class DriveRooms extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.clients = new Map();
    this.rooms = new Map();
    this.joins = new Map();
    for (const socket of ctx.getWebSockets()) {
      if (socket.readyState === WebSocket.OPEN) this.attach(socket, socket.deserializeAttachment());
    }
  }

  attach(socket, player) {
    if (!this.rooms.has(player.room)) this.rooms.set(player.room, new Map());
    this.rooms.get(player.room).set(socket, player);
    this.clients.set(socket, player);
  }

  match() {
    // resume the fullest available group, independent of socket restore order.
    let best;
    let occupied = 0;
    for (const [id, room] of this.rooms) {
      if (room.size >= roomLimit || room.size <= occupied) continue;
      best = id;
      occupied = room.size;
    }
    return best ?? crypto.randomUUID();
  }

  admit(account, now) {
    // fixed windows are inserted in expiry order. bound churn even across many accounts.
    for (const [id, record] of this.joins) {
      if (record.until > now) break;
      this.joins.delete(id);
    }
    const record = this.joins.get(account);
    if (record) return ++record.count <= 10;
    if (this.joins.size >= 512) return false;
    this.joins.set(account, { count: 1, until: now + 60_000 });
    return true;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const account = request.headers.get("X-Player-Id");
    if (!uuid.test(account) || url.search) return new Response(null, { status: 403 });
    const [old, previous] = [...this.clients].find(([, p]) => p.account === account) ?? [];
    if (url.pathname === "/leave" && request.method === "POST") {
      if (old) this.remove(old, 4001, "signed out");
      return new Response(null, { status: 204 });
    }
    const name = request.headers.get("X-Driver-Name");
    if (url.pathname !== "/drive" || request.method !== "GET" ||
        request.headers.get("Upgrade")?.toLowerCase() !== "websocket" ||
        !name || !/^[a-z0-9 _-]{1,32}$/i.test(name)) return new Response(null, { status: 403 });
    if (!old && this.clients.size >= shardLimit) return new Response(null, { status: 503 });
    const now = Date.now();
    if (!this.admit(account, now)) return new Response(null, { status: 429 });

    // overlapping refreshes keep the seat, last pose and public id without a leave/join flash.
    const roomId = previous?.room ?? this.match();
    const seated = Array.from(this.rooms.get(roomId)?.values() ?? []);
    const player = {
      account, name, room: roomId,
      id: previous?.id ?? crypto.randomUUID(),
      color: previous?.color ?? colors.find(color => !seated.some(p => p.color === color)) ?? colors[0],
      pose: previous?.pose ?? null, timestamp: previous?.timestamp ?? 0,
      idle: now + idleMs, refresh: now + refreshMs, credits: 12, updated: now,
    };
    const [browser, socket] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(socket);
    socket.serializeAttachment(player);
    this.attach(socket, player);
    if (old) this.remove(old, 4002, "connected elsewhere", false);
    const room = this.rooms.get(roomId);
    const players = directory(room);
    const poses = [];
    for (const { id, pose, timestamp } of room.values()) if (pose) poses.push({ id, pose, timestamp });
    send(socket, JSON.stringify({ type: "welcome", me: player.id, room: roomId, now, players, poses }));
    if (!old || name !== previous.name) share(room, { type: "state", players }, socket);
    if (this.clients.size === 1) await this.ctx.storage.setAlarm(player.idle);
    return new Response(null, { status: 101, webSocket: browser });
  }

  webSocketMessage(socket, raw) {
    const player = this.clients.get(socket);
    if (!player) return;
    const now = Date.now();
    if (this.expired(socket, player, now)) return;
    // allow brief mobile delivery bursts while bounding sustained fan-out.
    player.credits = Math.min(12, player.credits + (now - player.updated) / 50) - 1;
    player.updated = now;
    const invalid = () => this.remove(socket, 1008, "invalid drive message");
    if (player.credits < 0 || typeof raw !== "string" || raw.length > 768) return invalid();
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return invalid();
    }
    const room = this.rooms.get(player.room);
    const id = player.id;
    if (msg?.type === "leave") return this.remove(socket);
    if (msg?.type === "ping" && Number.isFinite(msg.echo)) {
      send(socket, JSON.stringify({ type: "pong", echo: msg.echo, now }));
    } else if (msg?.type === "away") {
      if (player.pose) share(room, { type: "away", id }, socket);
      player.pose = null;
    } else if (msg?.type === "pose") {
      const pose = cleanPose(msg.pose);
      if (!pose) return invalid();
      player.pose = pose;
      player.timestamp = now;
      if (pose.paint && pose.paint !== player.color) {
        player.color = pose.paint;
        share(room, { type: "state", players: directory(room) });
      }
      share(room, { type: "pose", id, pose, timestamp: now }, socket);
    } else return invalid();
    player.idle = now + idleMs;
    socket.serializeAttachment(player);
  }

  expired(socket, player, now) {
    if (player.refresh <= now) this.remove(socket, 4003, "refresh");
    else if (player.idle <= now) this.remove(socket, 4000, "idle");
    else return false;
    return true;
  }

  remove(socket, code = 1000, reason = "", announce = true) {
    const player = this.clients.get(socket);
    if (!player) return;
    this.clients.delete(socket);
    const room = this.rooms.get(player.room);
    room.delete(socket);
    if (!room.size) this.rooms.delete(player.room);
    else if (announce) share(room, { type: "state", players: directory(room) });
    if (socket.readyState === WebSocket.OPEN) {
      // the browser may wait for transport teardown before firing its close event.
      if (code === 4000 || code === 4001 || code === 4003) socket.send(JSON.stringify({ type: "closed", code }));
      socket.close(code, reason);
    }
  }

  webSocketClose(socket) { this.remove(socket); }
  webSocketError(socket) { this.remove(socket); }

  async alarm() {
    const now = Date.now();
    let next = Infinity;
    for (const [socket, player] of this.clients) {
      if (!this.expired(socket, player, now)) next = Math.min(next, player.idle, player.refresh);
    }
    if (Number.isFinite(next)) await this.ctx.storage.setAlarm(next);
  }
}
