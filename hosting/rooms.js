import { DurableObject } from "cloudflare:workers";
import { create } from "qrcode/lib/core/qrcode.js";
import { render } from "qrcode/lib/renderer/svg-tag.js";
import { validFrame } from "../controller/input-schema.js";

const inviteMs = 120_000;
const staleMs = 12_000;
const tokenPattern = /^[A-Za-z0-9_-]{32}$/;
const utf8 = new TextEncoder();

function send(socket, type, data) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type, ...data }));
}

function parse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function reject() {
  return new Response(null, { status: 403 });
}

// one object for the beta lets a phone find its game by a short code.
// only live sockets carry invitations and room ids, including across hibernation.
export class PhoneRooms extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.clients = new Map();
    this.peers = new Map();
    const rooms = new Map();
    for (const socket of ctx.getWebSockets()) {
      const client = socket.deserializeAttachment();
      this.clients.set(socket, client);
      if (!client.room) continue;
      const peer = rooms.get(client.room);
      if (peer) {
        this.peers.set(socket, peer);
        this.peers.set(peer, socket);
      } else rooms.set(client.room, socket);
    }
  }

  save(socket, client) {
    this.clients.set(socket, client);
    socket.serializeAttachment(client);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/claim" && request.method === "POST") {
      const body = await request.text();
      const token = body.length <= 128 && parse(body)?.token;
      return this.pending(token) ? new Response(null, { status: 204 }) : reject();
    }
    const host = url.pathname === "/host";
    const local = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      (!host && url.pathname !== "/phone") ||
      request.method !== "GET" ||
      request.headers.get("Upgrade")?.toLowerCase() !== "websocket" ||
      (url.protocol !== "https:" && !local)
    ) return reject();
    const grant = request.headers.get("x-qr-token");
    if (grant !== null && (host || !this.pending(grant))) return reject();
    if (this.clients.size >= 128) return new Response(null, { status: 503 });

    const [client, socket] = Object.values(new WebSocketPair());
    const expires = Date.now() + staleMs;
    this.ctx.acceptWebSocket(socket);
    this.save(socket, host
      ? { host, expires, origin: url.origin }
      : { host, expires, grant, ip: request.headers.get("CF-Connecting-IP") || "local" });
    const alarm = await this.ctx.storage.getAlarm();
    if (alarm === null || alarm > expires) await this.ctx.storage.setAlarm(expires);
    return new Response(null, { status: 101, webSocket: client });
  }

  pending(token, code) {
    const scan = typeof token === "string" && tokenPattern.test(token);
    if (!scan && !(typeof code === "string" && /^\d{6}$/.test(code))) return;
    for (const [socket, client] of this.clients) {
      if (client.host && client.expires > Date.now() && socket.readyState === WebSocket.OPEN &&
          (scan ? client.token === token : client.code === code)) return socket;
    }
  }

  invite(socket, host) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const token = btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_");
    let code;
    do {
      code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    } while (this.pending(null, code));
    const expires = Date.now() + inviteMs;
    const url = host.origin + "/controller/";
    const svg = render(create(url + "#token=" + token), { margin: 4, width: 480 });
    this.save(socket, { host: true, code, token, expires });
    send(socket, "invite", { code, expires, url, qr: "data:image/svg+xml;base64," + btoa(svg) });
  }

  // keep failed manual attempts across reconnects and hibernation. scanning is independent.
  manual(ip, code) {
    const failures = this.ctx.storage.kv.get("failures") || {};
    const attempt = failures[ip]?.expires > Date.now() ? failures[ip] : { count: 0, expires: Date.now() + inviteMs };
    if (attempt.count >= 5 || Object.keys(failures).length >= 256) return {};
    const host = this.pending(null, code);
    if (host) return { host };
    attempt.count++;
    failures[ip] = attempt;
    this.ctx.storage.kv.put("failures", failures);
    return { retry: attempt.count < 5 };
  }

  pair(socket, phone, msg) {
    let host, retry;
    if (phone.grant !== null || msg.token != null) {
      if ((phone.grant === null || phone.grant === msg.token) && !("code" in msg)) {
        host = this.pending(msg.token);
      }
    } else {
      ({ host, retry } = this.manual(phone.ip, msg.code));
    }
    if (!host) {
      if (retry) send(socket, "pair", { message: "Check the code on your Mac." });
      else send(socket, "expired", { message: "Scan the QR code on your Mac." });
      return this.release(socket);
    }
    // consuming the invitation and linking both sockets must happen without an await.
    const room = crypto.randomUUID();
    const expires = Date.now() + staleMs;
    this.save(host, { room, host: true, expires });
    this.save(socket, { room, host: false, expires });
    this.peers.set(socket, host);
    this.peers.set(host, socket);
    send(socket, "connected");
    send(host, "connected");
  }

  webSocketMessage(socket, raw) {
    const client = this.clients.get(socket);
    if (!client) return;
    const now = Date.now();
    if (client.expires <= now) return this.release(socket);
    const limit = client.host ? 128 * 1024 : 1024;
    if (typeof raw !== "string" || raw.length > limit) return this.release(socket);
    const bytes = utf8.encode(raw).length;
    if (bytes > limit) return this.release(socket);
    if (!client.windowStart || now - client.windowStart >= 1000) {
      client.windowStart = now;
      client.messages = client.bytes = 0;
    }
    client.bytes += bytes;
    if (++client.messages > (client.host ? 120 : 500) || client.bytes > 512 * 1024) return this.release(socket);
    const msg = parse(raw);
    if (!client.room) {
      if (client.host && !client.token && msg?.type === "invite") return this.invite(socket, client);
      if (!client.host && msg?.type === "pair") return this.pair(socket, client, msg);
      return this.release(socket);
    }

    const peer = this.peers.get(socket);
    if (!peer || peer.readyState !== WebSocket.OPEN) return this.release(socket);
    if (client.host) {
      if (msg?.type === "disconnect") return this.release(socket);
      if (msg?.type === "state" && msg.state && typeof msg.state === "object") peer.send(raw);
      return;
    }
    if (msg?.type === "heartbeat") send(socket, "heartbeat");
    else if (msg?.type === "input" && validFrame(msg.frame)) send(peer, "input", { frame: msg.frame });
    else return;

    // checkpoint liveness occasionally, never on every steering frame.
    if (client.expires - now <= staleMs - 1000) {
      client.expires = this.clients.get(peer).expires = now + staleMs;
      socket.serializeAttachment(client);
      peer.serializeAttachment(this.clients.get(peer));
    }
  }

  release(socket) {
    const peer = this.peers.get(socket);
    for (const ws of [socket, peer]) {
      const client = this.clients.get(ws);
      if (!client) continue;
      this.clients.delete(ws);
      this.peers.delete(ws);
      if (client.host) send(ws, client.token ? "expired" : "disconnected");
      if (ws.readyState === WebSocket.OPEN) ws.close(1000);
    }
  }

  webSocketClose(socket) { this.release(socket); }
  webSocketError(socket) { this.release(socket); }

  async alarm() {
    const now = Date.now();
    let next = Infinity;
    for (const [socket, client] of this.clients) {
      if (client.expires <= now) this.release(socket);
      else next = Math.min(next, client.expires);
    }
    const failures = this.ctx.storage.kv.get("failures");
    if (failures) {
      for (const [ip, attempt] of Object.entries(failures)) {
        if (attempt.expires <= now) delete failures[ip];
        else next = Math.min(next, attempt.expires);
      }
      if (Object.keys(failures).length) this.ctx.storage.kv.put("failures", failures);
      else this.ctx.storage.kv.delete("failures");
    }
    if (Number.isFinite(next)) await this.ctx.storage.setAlarm(next);
  }
}
