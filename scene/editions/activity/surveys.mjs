// run on demand against the public portal. the game only reads the baked data.
import assert from "node:assert/strict";

const sources = {
  traffic: [
    "7ym2-wayt",
    "SELECT hh,count(*) as n,sum(vol) as total WHERE yr=2024 and vol>=0 GROUP BY hh ORDER BY hh",
  ],
  walking: [
    "ct66-47at",
    "SELECT date_extract_hh(timestamp) as hh, count(*) as n, sum(counts) as total " +
      "WHERE travelmode='pedestrian' AND granularity='PT15M' AND status='raw' AND counts>=0 " +
      "AND timestamp>='2024-01-01T00:00:00' AND timestamp < '2025-01-01T00:00:00' " +
      "GROUP BY date_extract_hh(timestamp) ORDER BY hh",
  ],
};

const module = await Bun.file(new URL("../world/activity-profile.js", import.meta.url)).text();
const compact = (text) => text.replaceAll(/\s/g, "");
for (const [name, [dataset, sql]] of Object.entries(sources)) {
  const url = "https://data.cityofnewyork.us/resource/" + dataset + ".json?$query=" + encodeURIComponent(sql);
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  assert(response.ok, dataset + " returned " + response.status);
  const rows = await response.json();
  assert.equal(rows.length, 24);
  const totals = [],
    samples = [];
  for (const [i, { hh, n, total }] of rows.entries()) {
    assert.equal(+hh, i);
    assert(Number.isSafeInteger(+n) && +n > 0 && Number.isSafeInteger(+total) && +total >= 0);
    totals.push(+total);
    samples.push(+n);
  }
  console.log(
    name,
    dataset,
    samples.reduce((a, b) => a + b),
    "observations",
  );
  for (const values of [totals, samples]) {
    console.log(JSON.stringify(values));
    if (!compact(module).includes(JSON.stringify(values))) {
      console.error(
        name,
        "counts differ from the bundled snapshot. Review source revisions before updating.",
      );
      process.exitCode = 1;
    }
  }
}
