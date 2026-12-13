// the mac stays on loopback. serve the controller on one private interface even between invitations.
import { randomBytes, randomInt } from "node:crypto";
import { isIPv4 } from "node:net";
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";
import { canPairPhone } from "../deck/phone-origins.js";

const files = new Set(["index.html", "controller.js", "controller.css", "link.js"]);
const axes = ["x", "y", "pitch", "lookX", "lookY"];
const keys = new Set([...axes, "brake", "rear", "throttle", "action"]);
const actions = new Set([
  "interact",
  "plane",
  "bishop",
  "pearson",
  "gear",
  "reset",
  "approach",
  "camera",
  "map",
  "events",
  "tower",
  "transit",
  "hud",
  "prev",
  "next",
  "select",
  "back",
]);
const privateIP = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/;

function localAddress() {
  const interfaces = Object.entries(networkInterfaces()).sort(
    ([a], [b]) => Number(!/^(en|wl|eth)/.test(a)) - Number(!/^(en|wl|eth)/.test(b)),
  );
  for (const [, rows] of interfaces) {
    const ip = rows.find((row) => row.family === "IPv4" && privateIP.test(row.address));
    if (ip) return ip.address;
  }
}

function parse(data) {
  if (typeof data !== "string") return;
  try {
    return JSON.parse(data);
  } catch {
    return;
  }
}

function validFrame(frame) {
  return (
    frame &&
    Object.keys(frame).every((key) => keys.has(key)) &&
    axes.every((key) => Number.isFinite(frame[key]) && Math.abs(frame[key]) <= 1) &&
    typeof frame.brake === "boolean" &&
    typeof frame.rear === "boolean" &&
    (frame.throttle == null ||
      (Number.isFinite(frame.throttle) && frame.throttle >= 0 && frame.throttle <= 1)) &&
    (frame.action == null || actions.has(frame.action))
  );
}

function send(ws, type, data) {
  ws.send(JSON.stringify({ type, ...data }));
}

function reject() {
  return new Response(null, { status: 403 });
}

function controllerPage(path, socket) {
  const name = path === "/" ? "index.html" : path.slice(1);
  if (!files.has(name)) return new Response(null, { status: 404 });
  return new Response(Bun.file(new URL("../controller/" + name, import.meta.url)), {
    headers: {
      "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src ${socket}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

export function startPhoneRelay({
  hostPort = 8768,
  phonePort = 8767,
  address,
  hostname,
  cert,
  key,
  inviteMs = 120000,
  staleMs = 12000,
} = {}) {
  let host, lan, phone, invite, timeout;
  const clients = new Set();

  function release(status) {
    const owner = host;
    host = null;
    invite = null;
    phone = null;
    clearTimeout(timeout);
    for (const client of clients) client.close();
    clients.clear();
    if (owner && status) send(owner, status);
  }

  function receive(ws, raw) {
    const msg = parse(raw);
    if (ws !== phone) {
      if (!invite || ws.data !== invite || Date.now() >= invite.expires) {
        send(ws, "expired");
        return ws.close();
      }
      if (msg?.type !== "pair") return ws.close();
      if (msg.token !== invite.token && !(invite.attempts > 0 && msg.code === invite.code)) {
        if (typeof msg.code === "string" && invite.attempts > 0) invite.attempts--;
        if (invite.attempts > 0 && !msg.token) send(ws, "pair", { message: "Check the code on your Mac." });
        else send(ws, "expired", { message: "Scan the QR code on your Mac." });
        return ws.close();
      }
      phone = ws;
      invite = null;
      send(ws, "connected");
      send(host, "connected");
    } else if (msg?.type === "heartbeat") {
      send(ws, "heartbeat");
    } else if (msg?.type === "input" && validFrame(msg.frame)) {
      if (host.getBufferedAmount() < 4096) send(host, "input", { frame: msg.frame });
    } else return;
    clearTimeout(timeout);
    timeout = setTimeout(() => release("disconnected"), staleMs);
  }

  function listen(ip) {
    if (!!cert !== !!key) throw Error("incomplete tls configuration");
    const server = Bun.serve({
      hostname: ip,
      port: phonePort,
      tls: cert ? { cert: Bun.file(cert), key: Bun.file(key) } : undefined,
      development: false,
      maxRequestBodySize: 0,
      fetch(req, server) {
        if (req.method !== "GET" || req.headers.get("host") !== authority) return reject();
        const path = new URL(req.url).pathname;
        if (path !== "/phone") return controllerPage(path, socket);
        if (!invite || Date.now() >= invite.expires || req.headers.get("origin") !== origin)
          return reject();
        if (!server.upgrade(req, { data: invite })) return reject();
      },
      websocket: {
        open(ws) {
          if (ws.data !== invite) return ws.close();
          clients.add(ws);
        },
        message: receive,
        close(ws) {
          clients.delete(ws);
          if (ws === phone) release("disconnected");
        },
        maxPayloadLength: 1024,
        idleTimeout: 16,
        backpressureLimit: 256 * 1024,
        closeOnBackpressureLimit: true,
      },
    });
    const authority = (hostname || ip) + ":" + server.port;
    const origin = (cert ? "https://" : "http://") + authority;
    const socket = (cert ? "wss://" : "ws://") + authority;
    return { ip, server, url: origin + "/" };
  }

  function ensurePage() {
    const ip = address || localAddress();
    if (lan && lan.ip !== ip) {
      lan.server.stop(true);
      lan = null;
    }
    if (!isIPv4(ip) || !(privateIP.test(ip) || ip === "127.0.0.1")) return;
    lan ??= listen(ip);
    return lan.url;
  }

  async function offer(ws) {
    if (host && host !== ws) {
      if (phone) {
        return send(ws, "error", {
          message: "A phone is connected to another game. Disconnect it there before pairing here.",
        });
      }
      // an unused code follows the most recent request. a paired phone stays with its game.
      send(host, "error", { message: "Pairing moved to another window. Choose New code to pair here." });
    }
    if (phone) return send(ws, "connected");
    release();
    host = ws;
    const pending = {
      token: randomBytes(24).toString("base64url"),
      code: String(randomInt(1000000)).padStart(6, "0"),
      expires: Date.now() + inviteMs,
      attempts: 5,
    };
    invite = pending;
    timeout = setTimeout(() => release("expired"), inviteMs);
    try {
      const url = ensurePage();
      if (!url) {
        release();
        return send(ws, "error", { message: "Join a private Wi-Fi network, then try again." });
      }
      const qr = await QRCode.toDataURL(url + "#token=" + pending.token, { margin: 4, width: 480 });
      if (invite === pending) send(ws, "invite", { url, qr, code: pending.code, expires: pending.expires });
    } catch {
      if (invite !== pending) return;
      release();
      send(ws, "error", {
        message: "Could not open the phone controller. Check the network and port " + phonePort + ".",
      });
    }
  }

  const admin = Bun.serve({
    hostname: "127.0.0.1",
    port: hostPort,
    development: false,
    fetch(req, server) {
      if (req.method !== "GET" || req.headers.get("host") !== "127.0.0.1:" + server.port) return reject();
      const path = new URL(req.url).pathname;
      if (path === "/health") return new Response("toronto-drive-phone");
      if (path !== "/host" || !canPairPhone(req.headers.get("origin")) || !server.upgrade(req))
        return reject();
    },
    websocket: {
      message(ws, data) {
        const msg = parse(data);
        if (msg?.type === "invite") return offer(ws);
        if (ws !== host) return;
        if (msg?.type === "disconnect") release("disconnected");
        if (msg?.type === "state" && phone && phone.getBufferedAmount() < 4096) phone.send(data);
      },
      close(ws) {
        if (ws === host) release();
      },
      maxPayloadLength: 128 * 1024,
    },
  });
  // keep the local service usable if wi-fi is still connecting. each invitation retries the bind.
  try {
    ensurePage();
  } catch {
    console.warn("Phone page unavailable on port " + phonePort + ". Open Connect phone to retry.");
  }
  return {
    port: admin.port,
    get phoneUrl() {
      return lan?.url;
    },
    stop() {
      release();
      const closing = lan?.server.stop(true);
      lan = null;
      return Promise.all([closing, admin.stop(true)]);
    },
  };
}

if (import.meta.main) {
  startPhoneRelay({
    address: process.env.PHONE_IP,
    hostname: process.env.PHONE_HOST,
    cert: process.env.PHONE_TLS_CERT,
    key: process.env.PHONE_TLS_KEY,
  });
}
