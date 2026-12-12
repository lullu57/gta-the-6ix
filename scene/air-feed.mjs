// on-demand local cache for https://www.adsb.lol/docs/open-data/free-adsb-api (odbl).
const endpoint = "https://api.adsb.lol/v2/lat/43.66/lon/-79.5/dist/22";
const origins = new Set(["http://localhost:8765", "http://127.0.0.1:8765"]);
const interval = 45000;
const airlines = new Set(
  "ACA POE WJA JZA TSC FLE ROU WEN POZ DAL EDV SKW UAL ASH RPA JIA AAL ENY PDT ASA BAW VIR DLH KLM AFR EIN TAP AIC UAE QTR ETD CPA CCA KAL SIA THY LOT SWR ICE SAS GFA".split(
    " ",
  ),
);
const airliner =
  /^(?:A(?:3[123458][0-9K]|19N|2[01]N)|B3[789]M|B7(?:[34567][A-Z0-9]|8[89X])|BCS[13]|E(?:1[79][05]|29[05])|CRJ[1279X]|DH8[A-D]|AT[47][256])$/;
const between = (n, lo, hi) => Number.isFinite(n) && n >= lo && n <= hi;
const round = (n) => Math.round(n * 100) / 100;

export function commercialFlights(data, now = Date.now()) {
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
      !between(row.lat, 43.22, 44.1) ||
      !between(row.lon, -80.09, -78.91) ||
      !between(row.gs, 70, 540) ||
      !between(row.track, 0, 360) ||
      !between(row.alt_baro, 100, 17500) ||
      (row.alt_geom != null && !between(row.alt_geom, 100, 17500))
    )
      continue;
    const x = Math.round((43.6407061 - row.lat) * 111100),
      z = Math.round((-79.3915229 - row.lon) * 80500);
    // approximate the game's shared airport datum. readsb geometric heights are
    // in feet above the ellipsoid. the terrain rises westward toward pearson.
    const base = 45 + 93 * Math.min(1, Math.max(0, (z - 1000) / 14000));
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

export function flightRelay(request = fetch, clock = Date.now) {
  let next = 0,
    cache = null,
    status = 503,
    pending;
  async function refresh() {
    cache = null;
    status = 503;
    try {
      const response = await request(endpoint, { signal: AbortSignal.timeout(6000), redirect: "error" });
      if (response.status === 429) {
        status = 429;
        next = clock() + cooldown(response.headers.get("Retry-After"), clock());
        return;
      }
      if (!response.ok) return;
      cache = commercialFlights(await response.json(), clock());
      status = 200;
    } catch {
      // leave the game on simulated traffic until the next permitted request.
    } finally {
      next = Math.max(next, clock() + interval);
    }
  }
  return async (req) => {
    const origin = req.headers.get("Origin");
    const url = new URL(req.url);
    if (!origins.has(origin) || url.host !== "127.0.0.1:8766") return new Response(null, { status: 403 });
    if (url.pathname !== "/flights" || url.search) return new Response(null, { status: 404 });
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
    if (clock() >= next) pending ??= refresh().finally(() => (pending = null));
    if (pending) await pending;
    if (status === 429) headers["Retry-After"] = String(Math.ceil((next - clock()) / 1000));
    return Response.json(cache ? { ...cache, refreshAt: next } : {}, { status, headers });
  };
}

if (import.meta.main) Bun.serve({ hostname: "127.0.0.1", port: 8766, fetch: flightRelay() });
