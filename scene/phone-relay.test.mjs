import { afterEach, expect, spyOn, test } from "bun:test";
import QRCode from "qrcode";
import { startPhoneRelay } from "./phone-relay.mjs";

const game = "http://127.0.0.1:8765";
const frame = { x: -0.5, y: 1, pitch: 0, lookX: 0, lookY: -0.2, brake: false, rear: true, throttle: null };
let relay, admin, qr;

afterEach(async () => {
  qr?.mockRestore();
  qr = undefined;
  await relay?.stop();
});

async function open(url, origin) {
  const ws = new WebSocket(url.replace("http:", "ws:"), { headers: { Origin: origin } });
  const messages = new ReadableStream({
    start(controller) {
      ws.onmessage = (event) => controller.enqueue(JSON.parse(event.data));
      ws.onclose = () => controller.close();
    },
  }).getReader();
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(Error("rejected"));
  });
  return {
    send: (type, data) => ws.send(JSON.stringify({ type, ...data })),
    next: async () => (await messages.read()).value,
    close: () => ws.close(),
  };
}

function start(options) {
  relay = startPhoneRelay({ hostPort: 0, phonePort: 0, address: "127.0.0.1", ...options });
  admin = "http://127.0.0.1:" + relay.port;
  return open(admin + "/host", game);
}

async function scan(host) {
  qr = spyOn(QRCode, "toDataURL");
  host.send("invite");
  const invite = await host.next();
  expect(invite.type).toBe("invite");
  expect(invite.qr).toStartWith("data:image/png;base64,");
  expect(invite.code).toMatch(/^\d{6}$/);
  const url = new URL(qr.mock.calls[0][0]);
  const token = new URLSearchParams(url.hash.slice(1)).get("token");
  expect(token).toMatch(/^[\w-]{32}$/);
  expect(url.origin + "/").toBe(invite.url);
  expect(url.search).toBe("");
  return { ...invite, token, phone: () => open(invite.url + "phone", url.origin) };
}

test("only the local game can create a session and only controller files are served", async () => {
  const host = await start();
  const landing = relay.phoneUrl;
  expect((await fetch(landing)).status).toBe(200);
  await expect(open(landing + "phone", new URL(landing).origin)).rejects.toThrow("rejected");
  expect(await (await fetch(admin + "/health")).text()).toBe("toronto-drive-phone");
  await expect(open(admin + "/host", "http://example.org")).rejects.toThrow("rejected");
  const { url, phone } = await scan(host);
  expect(url).toBe(landing);
  const asset = await fetch(url + "link.js");
  expect(asset.status).toBe(200);
  expect(asset.headers.get("cache-control")).toBe("no-store");
  for (const path of ["host", "health", "deck/city.js", ".env", "scene/package.json"]) {
    expect((await fetch(url + path)).status).toBe(404);
  }
  await expect(open(url + "phone", game)).rejects.toThrow("rejected");
  host.send("disconnect");
  expect(await host.next()).toEqual({ type: "disconnected" });
  expect((await fetch(url)).status).toBe(200);
  await expect(phone()).rejects.toThrow("rejected");
  await relay.stop();
  relay = null;
  await expect(fetch(url)).rejects.toThrow();
});

test("a new window can move a pending invitation but never take a connected phone", async () => {
  const first = await start();
  const previous = await scan(first);
  const other = await open(admin + "/host", "http://localhost:8775");
  other.send("invite");
  expect((await first.next()).message).toContain("moved");
  const current = await other.next();
  expect(current.type).toBe("invite");
  const player = await open(current.url + "phone", new URL(current.url).origin);
  player.send("pair", { token: previous.token });
  expect((await player.next()).type).toBe("expired");
  const phone = await open(current.url + "phone", new URL(current.url).origin);
  phone.send("pair", { code: current.code });
  expect((await phone.next()).type).toBe("connected");
  expect((await other.next()).type).toBe("connected");
  first.send("invite");
  expect((await first.next()).message).toContain("connected to another game");
  first.send("disconnect");
  phone.send("input", { frame });
  expect(await other.next()).toEqual({ type: "input", frame });
});

test("each city can pair on loopback, while other ports and LAN pages cannot host", async () => {
  relay = startPhoneRelay({ hostPort: 0, phonePort: 0, address: "127.0.0.1" });
  const endpoint = "http://127.0.0.1:" + relay.port + "/host";
  for (const origin of [
    "http://127.0.0.1:8767",
    "http://localhost:8786",
    "http://192.168.1.2:8765",
    "http://localhost.example.org:8775",
  ]) {
    await expect(open(endpoint, origin)).rejects.toThrow("rejected");
  }
  for (const port of [8765, 8775, 8785, 8795, 8805, 8815]) {
    for (const hostname of ["127.0.0.1", "localhost"]) {
      const host = await open(endpoint, "http://" + hostname + ":" + port);
      host.send("invite");
      expect((await host.next()).type).toBe("invite");
      host.send("disconnect");
      expect((await host.next()).type).toBe("disconnected");
      host.close();
    }
  }
});

test("a public address cannot be selected for the phone server", async () => {
  const host = await start({ address: "203.0.113.12" });
  expect(relay.phoneUrl).toBeUndefined();
  host.send("invite");
  expect((await host.next()).type).toBe("error");
});

test("a scan pairs once, relays valid controls and map telemetry, then closes with the game", async () => {
  const host = await start();
  const { phone, token, code } = await scan(host);
  const player = await phone();
  const second = await phone();
  player.send("pair", { token });
  expect(await host.next()).toEqual({ type: "connected" });
  expect(await player.next()).toEqual({ type: "connected" });
  second.send("pair", { code });
  expect(await second.next()).toEqual({ type: "expired" });
  await expect(phone()).rejects.toThrow("rejected");
  const state = { mode: "fly", map: "data:image/webp;base64," + "x".repeat(100000) };
  host.send("state", { state });
  expect(await player.next()).toEqual({ type: "state", state });
  for (const bad of [
    { action: "other" },
    { x: 2 },
    { throttle: -1 },
    { brake: "no" },
    { pitch: null },
    { unexpected: true },
  ]) {
    player.send("input", { frame: { ...frame, ...bad } });
  }
  player.send("input", { frame: { ...frame, action: "gear" } });
  expect(await host.next()).toEqual({ type: "input", frame: { ...frame, action: "gear" } });
  host.close();
  expect(await player.next()).toBeUndefined();
});

test("manual guesses are limited per invite across sockets and the qr code still works", async () => {
  const host = await start();
  const { phone, code, token } = await scan(host);
  for (let i = 1; i <= 6; i++) {
    const guest = await phone();
    guest.send("pair", { code: i <= 5 ? (code === "000000" ? "000001" : "000000") : code });
    expect((await guest.next()).type).toBe(i < 5 ? "pair" : "expired");
  }
  const player = await phone();
  player.send("pair", { token });
  expect(await host.next()).toEqual({ type: "connected" });
  player.close();
  expect(await host.next()).toEqual({ type: "disconnected" });
});

test("a manual pairing has a heartbeat and goes offline if the phone stops responding", async () => {
  const host = await start({ staleMs: 250 });
  const { phone, code } = await scan(host);
  const player = await phone();
  player.send("pair", { code });
  expect(await player.next()).toEqual({ type: "connected" });
  expect(await host.next()).toEqual({ type: "connected" });
  player.send("heartbeat");
  expect(await player.next()).toEqual({ type: "heartbeat" });
  expect(await host.next()).toEqual({ type: "disconnected" });
  expect(await player.next()).toBeUndefined();
});

test("expiry closes pending sockets and leaves the same page ready for a new code", async () => {
  const host = await start({ inviteMs: 500 });
  const { phone, url } = await scan(host);
  const pending = await phone();
  expect(await host.next()).toEqual({ type: "expired" });
  expect(await pending.next()).toBeUndefined();
  expect((await fetch(url)).status).toBe(200);
  await expect(phone()).rejects.toThrow("rejected");
  host.send("invite");
  const next = await host.next();
  expect(next.url).toBe(url);
  const player = await phone();
  player.send("pair", { code: next.code });
  expect((await player.next()).type).toBe("connected");
  host.send("disconnect");
  expect(await player.next()).toBeUndefined();
  expect((await fetch(url)).status).toBe(200);
  await expect(phone()).rejects.toThrow("rejected");
});
