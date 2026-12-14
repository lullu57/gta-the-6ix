// on-demand local cache for https://www.adsb.lol/docs/open-data/free-adsb-api (odbl).
// each edition has one fixed query and coordinate transform. clients send no
// player location or arbitrary upstream parameters.
const regions = {
  toronto: {
    port: 8765,
    path: "/flights",
    area: "43.66/lon/-79.5/dist/22",
    latitude: 43.6407061,
    longitude: -79.3915229,
    south: 111100,
    west: 80500,
    limits: [43.22, 44.1, -80.09, -78.91],
  },
  nyc: {
    port: 8775,
    path: "/flights/nyc",
    area: "40.72/lon/-73.99/dist/22",
    latitude: 40.7579,
    longitude: -73.9855,
    south: 111100,
    west: 84440,
    limits: [40.32, 41.12, -74.51, -73.46],
  },
  beirut: {
    port: 8785,
    path: "/flights/beirut",
    area: "33.9/lon/35.65/dist/70",
    latitude: 33.8938,
    longitude: 35.5018,
    south: 111100,
    west: 92350,
    limits: [33.0, 34.78, 35.0, 36.72],
  },
  calgary: {
    port: 8815,
    path: "/flights/calgary",
    area: "51.04/lon/-114.06/dist/19",
    latitude: 51.047,
    longitude: -114.064,
    south: 111200,
    west: 70000,
    datum: 1040,
    limits: [50.803, 51.245, -114.423, -113.722],
  },
  sf: {
    port: 8805,
    path: "/flights/sf",
    area: "37.78/lon/-122.36/dist/17",
    latitude: 37.794,
    longitude: -122.397,
    south: 111000,
    west: 88080,
    limits: [37.588, 37.956, -122.6, -122.136],
  },
  dubai: {
    port: 8795,
    path: "/flights/dubai",
    area: "25.1/lon/55.27/dist/22",
    latitude: 25.1972,
    longitude: 55.2744,
    south: 110780,
    west: 100800,
    limits: [24.7, 25.51, 54.84, 55.72],
  },
};
const origins = new Map();
for (const [region, { port }] of Object.entries(regions)) {
  for (const host of ["localhost", "127.0.0.1"]) origins.set("http://" + host + ":" + port, region);
}
const interval = 45000;
const airlines = new Set(
  "ACA POE WJA JZA TSC FLE ROU WEN POZ DAL EDV SKW UAL ASH RPA JIA AAL ENY PDT ASA BAW VIR DLH KLM AFR EIN TAP AIC UAE QTR ETD CPA CCA KAL SIA THY LOT SWR ICE SAS GFA JBU FFT NKS SCX AAY FDB ABY MEA RJA SVA KAC MSR OMA ANZ PGT IGO AXB QFA FIN AUA ARG IBE ITY ANA RAM KQA ETH AEE".split(
    " ",
  ),
);
const airliner =
  /^(?:A(?:3[123458][0-9K]|19N|2[01]N)|B3[789]M|B7(?:[34567][A-Z0-9]|8[89X])|BCS[13]|E(?:1[79][05]|29[05])|CRJ[1279X]|DH8[A-D]|AT[47][256])$/;
const between = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;
const round = (n) => Math.round(n * 100) / 100;

export function commercialFlights(data, now = Date.now(), region = "toronto") {
  const profile = regions[region];
  const [south, north, west, east] = profile.limits;
  const at = data?.now;
  if (!Array.isArray(data?.ac) || !between(at, now - 20000, now + 5000)) throw Error("stale aircraft data");
  const planes = new Map();
  for (const row of data.ac) {
    if (row?.type !== "adsb_icao" || row.dbFlags || (row.emergency && row.emergency !== "none")) continue;
    const id = typeof row.flight === "string" ? row.flight.trim() : "";
    if (
      !/^[A-Z]{3}\d{1,4}[A-Z]?$/.test(id) ||
      !airlines.has(id.slice(0, 3)) ||
      typeof row.t !== "string" ||
      !airliner.test(row.t)
    )
      continue;
    if (
      !between(row.seen_pos, 0, 12) ||
      !between(row.lat, south, north) ||
      !between(row.lon, west, east) ||
      !between(row.gs, 70, 540) ||
      !between(row.track, 0, 360) ||
      !between(row.alt_baro, 100, 17500) ||
      (row.alt_geom != null && !between(row.alt_geom, 100, 17500))
    )
      continue;
    const x = Math.round((profile.latitude - row.lat) * profile.south),
      z = Math.round((profile.longitude - row.lon) * profile.west);
    // approximate the game's shared airport datum. readsb geometric heights are
    // in feet above the ellipsoid. the terrain rises westward toward pearson.
    const base = region === "toronto" ? 45 + 93 * Math.min(1, Math.max(0, (z - 1000) / 14000)) : profile.datum ?? 0;
    const y = Math.round((row.alt_geom ?? row.alt_baro) * 0.3048 - base);
    const vertical = row.geom_rate ?? row.baro_rate ?? 0;
    if (!between(y, 25, 4800) || !between(vertical, -6000, 6000)) continue;
    const speed = (row.gs * 1852) / 3600,
      angle = (row.track * Math.PI) / 180;
    const time = at - Math.round(row.seen_pos * 1000);
    if (planes.has(id) && planes.get(id).time >= time) continue;
    planes.set(id, {
      id,
      time,
      jet: !/^(?:DH8|AT)/.test(row.t),
      x,
      y,
      z,
      vx: round(-Math.cos(angle) * speed),
      vy: round((vertical * 0.3048) / 60),
      vz: round(-Math.sin(angle) * speed),
    });
  }
  return { at, planes: [...planes.values()] };
}

function cooldown(header, now) {
  if (!header) return 300000;
  const ms = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now;
  return Number.isFinite(ms) ? Math.max(interval, ms) : 300000;
}

export function flightFeed(request = fetch, clock = Date.now) {
  const feeds = new Map();
  let blockedUntil = 0;
  async function refresh(region, feed) {
    feed.cache = null;
    try {
      const url = "https://api.adsb.lol/v2/lat/" + regions[region].area;
      const response = await request(url, { signal: AbortSignal.timeout(6000), redirect: "manual" });
      if (response.status === 429) {
        const now = clock();
        // the upstream quota belongs to the public ip, across all editions.
        blockedUntil = Math.max(blockedUntil, now + cooldown(response.headers.get("Retry-After"), now));
        return;
      }
      if (response.ok) feed.cache = commercialFlights(await response.json(), clock(), region);
    } catch {
      // leave the game on simulated traffic until the next permitted request.
    } finally {
      feed.next = clock() + interval;
    }
  }
  return async (region, headers = { "Cache-Control": "no-store" }) => {
    if (!feeds.has(region)) feeds.set(region, { cache: null, pending: null, next: 0 });
    const feed = feeds.get(region);
    if (clock() >= Math.max(feed.next, blockedUntil)) {
      feed.pending ??= refresh(region, feed).finally(() => {
        feed.pending = null;
      });
    }
    if (feed.pending) await feed.pending;
    const now = clock();
    if (now < blockedUntil) {
      headers["Retry-After"] = String(Math.ceil((blockedUntil - now) / 1000));
      return Response.json({}, { status: 429, headers });
    }
    return feed.cache
      ? Response.json({ ...feed.cache, refreshAt: feed.next }, { headers })
      : Response.json({}, { status: 503, headers });
  };
}

export function flightRelay(request = fetch, clock = Date.now) {
  const feed = flightFeed(request, clock);
  return async (req) => {
    const origin = req.headers.get("Origin");
    const region = origins.get(origin);
    const url = new URL(req.url);
    if (!region || url.origin !== "http://127.0.0.1:8766") return new Response(null, { status: 403 });
    if (url.pathname !== regions[region].path || url.search) return new Response(null, { status: 404 });
    const headers = {
      "Access-Control-Allow-Origin": origin,
      "Cache-Control": "no-store",
      Vary: "Origin",
      "Access-Control-Expose-Headers": "Retry-After",
    };
    if (req.method === "OPTIONS")
      return new Response(null, {
        status: 204,
        headers: { ...headers, "Access-Control-Allow-Methods": "GET" },
      });
    if (req.method !== "GET") return new Response(null, { status: 405, headers });
    return feed(region, headers);
  };
}

if (import.meta.main) Bun.serve({ hostname: "127.0.0.1", port: 8766, fetch: flightRelay() });
