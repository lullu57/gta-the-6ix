import { expect, test } from "bun:test";
import { commercialFlights, flightFeed, flightRelay } from "./air-feed.mjs";
import { nearbyFlights } from "../deck/live-air.js";

const at = 1800000000000;
const sample = {
  type: "adsb_icao",
  t: "A320",
  flight: "ACA101  ",
  track: 90,
  gs: 180,
  seen_pos: 2,
  lat: 43.6407061,
  lon: -79.3915229,
  alt_baro: 1100,
  alt_geom: 1000,
  geom_rate: 600,
  r: "private registration",
  hex: "private identifier",
};
const url = "http://127.0.0.1:8766/flights";
const origin = "http://127.0.0.1:8765";
const get = (site = origin, path = url, method = "GET") =>
  new Request(path, { method, headers: { Origin: site } });

test("the hosted feed uses worker-compatible redirects and never follows a new destination", async () => {
  let mode;
  const feed = flightFeed(async (_, options) => {
    mode = options.redirect;
    return Response.redirect("https://example.org/");
  });
  expect((await feed("toronto")).status).toBe(503);
  expect(mode).toBe("manual");
});

test("the relay projects airliners into scene metres and returns no registration or transponder fields", () => {
  const { planes } = commercialFlights(
    {
      now: at,
      ac: [sample, { ...sample, seen_pos: 4, track: 0 }, { ...sample, flight: "POE77", t: "DH8D", track: 0 }],
    },
    at,
  );
  expect(planes).toHaveLength(2);
  const [jet, prop] = planes;
  expect(Object.keys(jet).sort()).toEqual(["id", "jet", "time", "vx", "vy", "vz", "x", "y", "z"]);
  expect(jet).toMatchObject({ id: "ACA101", jet: true, time: at - 2000, y: 260, vy: 3.05, vz: -92.6 });
  expect(jet.x).toBeCloseTo(0);
  expect(jet.z).toBeCloseTo(0);
  expect(jet.vx).toBeCloseTo(0);
  expect(prop.jet).toBe(false);
  expect(prop.vx).toBeCloseTo(-92.6);
});

test("unverified, flagged, ground, malformed and old tracks never reach the game", () => {
  const invalid = [
    { flight: "XYZ123" },
    { flight: "ACA!!" },
    { flight: "ACA" },
    { type: "mlat" },
    { dbFlags: 1 },
    { emergency: "general" },
    { t: "C172" },
    { alt_baro: "ground" },
    { alt_geom: "1100" },
    { lat: 53 },
    { lon: 0 },
    { seen_pos: 13 },
    { gs: 0 },
    { track: NaN },
  ];
  expect(
    commercialFlights({ now: at, ac: invalid.map((p) => ({ ...sample, ...p })) }, at).planes,
  ).toHaveLength(0);
  for (const offset of [-21000, 6000])
    expect(() => commercialFlights({ now: at + offset, ac: [sample] }, at)).toThrow();
});

test("only the local game can request the fixed feed, and concurrent reads share a 45 second cache", async () => {
  let clock = at;
  const calls = [];
  const relay = flightRelay(
    async (link) => {
      calls.push(link);
      return Response.json({ now: clock, ac: [sample] });
    },
    () => clock,
  );
  expect((await relay(get("https://unrelated.test"))).status).toBe(403);
  expect((await relay(new Request(url))).status).toBe(403);
  expect((await relay(get(origin, "http://other.test/flights"))).status).toBe(403);
  expect((await relay(get(origin, url + "?url=arbitrary"))).status).toBe(404);
  expect((await relay(get(origin, url, "POST"))).status).toBe(405);
  expect((await relay(get(origin, url, "OPTIONS"))).status).toBe(204);
  expect(calls).toHaveLength(0);
  const second = "http://localhost:8765";
  const [a, b] = await Promise.all([relay(get()), relay(get(second))]);
  expect(a.headers.get("Access-Control-Allow-Origin")).toBe(origin);
  expect(b.headers.get("Access-Control-Allow-Origin")).toBe(second);
  expect(await a.json()).toEqual(await b.json());
  clock += 44999;
  expect((await (await relay(get())).json()).refreshAt).toBe(at + 45000);
  expect(calls).toEqual(["https://api.adsb.lol/v2/lat/43.66/lon/-79.5/dist/22"]);
  clock++;
  await relay(get());
  expect(calls).toHaveLength(2);
});

test("regional feeds isolate game origins, caches and local metre projections", async () => {
  const regions = [
    ["nyc", 8775, "JBU123", 40.7579, -73.9855, 111100, 84440, "40.72/lon/-73.99/dist/22"],
    ["beirut", 8785, "MEA703", 33.8938, 35.5018, 111100, 92350, "33.9/lon/35.65/dist/70"],
    ["calgary", 8815, "WJA601", 51.047, -114.064, 111200, 70000, "51.04/lon/-114.06/dist/19"],
    ["sf", 8805, "UAL415", 37.794, -122.397, 111000, 88080, "37.78/lon/-122.36/dist/17"],
    ["dubai", 8795, "FDB344", 25.1972, 55.2744, 110780, 100800, "25.1/lon/55.27/dist/22"],
  ];
  const calls = [];
  const tracks = regions.flatMap(([region, , flight, lat, lon, south, west]) => {
    const alt_geom = region === "calgary" ? 4412 : sample.alt_geom;
    return [
      { ...sample, alt_geom, flight, lat, lon },
      { ...sample, alt_geom, flight, lat: lat - 100 / south, lon: lon + 100 / west, seen_pos: 1 },
    ];
  });
  const relay = flightRelay(
    async (link) => {
      calls.push(link);
      return Response.json({ now: at, ac: [sample, ...tracks] });
    },
    () => at,
  );
  for (const [region, port, id] of regions) {
    const address = url + "/" + region;
    const site = "http://localhost:" + port;
    const other = "http://127.0.0.1:" + port;
    expect((await relay(get(site))).status).toBe(404);
    expect((await relay(get(origin, address))).status).toBe(404);
    expect((await relay(get(site, address + "?area=outside"))).status).toBe(404);
    expect((await relay(get(site, address, "OPTIONS"))).status).toBe(204);
    const [a, b] = await Promise.all([relay(get(site, address)), relay(get(other, address))]);
    expect(a.headers.get("Access-Control-Allow-Origin")).toBe(site);
    expect(b.headers.get("Access-Control-Allow-Origin")).toBe(other);
    const feed = await a.json();
    expect(feed).toEqual(await b.json());
    expect(feed.planes).toHaveLength(1);
    expect(feed.planes[0]).toMatchObject({ id, x: 100, z: -100, y: 305, time: at - 1000 });
    expect(await (await relay(get(site, address))).json()).toEqual(feed);
  }
  expect(calls).toEqual(regions.map((row) => "https://api.adsb.lol/v2/lat/" + row.at(-1)));
});

test("share rate limits and recover after a failed provider request without leaking its response", async () => {
  let clock = at,
    calls = 0;
  const relay = flightRelay(
    async () => {
      calls++;
      if (calls === 1)
        return new Response("provider body", { status: 429, headers: { "Retry-After": "123" } });
      if (calls === 2) throw Error("network unavailable");
      return Response.json({ now: clock, ac: [] });
    },
    () => clock,
  );
  const limited = await relay(get());
  expect(limited.status).toBe(429);
  expect(await limited.json()).toEqual({});
  expect(limited.headers.get("Retry-After")).toBe("123");
  clock += 120000;
  expect((await relay(get())).headers.get("Retry-After")).toBe("3");
  const dubai = get("http://127.0.0.1:8795", url + "/dubai");
  const denied = await relay(dubai);
  expect(denied.status).toBe(429);
  expect(denied.headers.get("Retry-After")).toBe("3");
  expect(calls).toBe(1);
  clock += 3000;
  expect((await relay(get())).status).toBe(503);
  expect((await relay(get())).status).toBe(503);
  expect(calls).toBe(2);
  clock += 45000;
  expect((await relay(get())).status).toBe(200);
});

test("selection uses predicted distance, drops stale and landing tracks, and caps traffic at four", () => {
  const player = { x: 0, y: 100, z: 0 };
  const row = { id: "ACA0", jet: true, x: 0, y: 100, z: 0, time: at, vx: 0, vy: 0, vz: -50 };
  const planes = [
    { ...row, id: "close", z: 400 },
    { ...row, id: "landing", vy: -10 },
    { ...row, id: "far", z: -9400 },
    { ...row, id: "future", time: at + 16000 },
    { ...row, id: "stale", time: at - 60000 },
    { ...row, id: "invalid", vx: NaN },
    ...[4, 2, 0, 1, 3].map((i) => ({ ...row, id: "ACA" + i, z: -500 * i })),
  ];
  const data = { at, planes };
  expect(nearbyFlights(data, player, at + 10000).map((p) => p.id)).toEqual(["ACA0", "ACA1", "ACA2", "ACA3"]);
  expect(nearbyFlights(data, player, at + 66000)).toEqual([]);
  expect(nearbyFlights(data, null, at)).toEqual([]);
});
