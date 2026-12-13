# Lebanon driving data

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright) provided the map data, distributed as a [Geofabrik Lebanon extract](https://download.geofabrik.de/asia/lebanon.html). The derived database in `world.json.gz` is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Keep the attribution visible in the game and offer this database and collector alongside it.

## Rebuild

Run this at the repository root with the [Lebanon PBF](https://download.geofabrik.de/asia/lebanon-latest.osm.pbf) saved locally. The collector uses the existing [mainland outline](../../lebanon/lebanon-border.json) from the flight terrain pipeline. Terrain, land cover and satellite imagery are separate assets documented in the [flight sources](../../lebanon/README-sources.md).

```sh
uv run scene/beirut/region/collect.py /path/to/lebanon-latest.osm.pbf
```

The packaged source is the 2026-12-12T21:21:21Z extract with SHA-256 `f016fbc3a201a772f314041fdbe18adf7454376cd1425afd043c4abe9dd7ed4f`. The mainland input has SHA-256 `c09a8fc02e6d9cf120e7c5f53526c4b403bad33f2eecd2b2d334ba22ec3d548f`. Geofabrik updates the latest file. Refresh the way IDs and review validation output if the source changes.

## Scope

Coordinates are local metres south and west of 33.8938 N, 35.5018 E, matching the flight atlas. Roads include municipal Beirut for continuous routes into and out of the detailed district. Shared vertices are retained at 0.1 m precision, while shapes between them are simplified with a 2.4 m tolerance. The collector retains the largest strongly connected component, respects mapped one-way traffic and checks shortest routes in both directions between Beirut and every exported road vertex. It checks major destinations and the airport against their original positions. Labels are snapped to reachable vertices. Distances in the game omit turn restrictions and live closures.

The 164,000 scenery boxes represent a sample of mapped building outlines outside the central district, prioritizing towns and main roads and omitting boxes that would overlap the road surface. Heights come from tagged heights and floor counts where available. Other heights and missing road widths are estimates. Bus paths follow route relation member ways and split at gaps. Named stops are included within 160 m of the mapped routes. They do not imply live service or verified schedules.

The only included civilian airport is [Beirut-Rafic Hariri International](https://www.openstreetmap.org/relation/13271009). Runway endpoints are taken from the three mapped centerlines and ordered by runway designation. Ground access is the connected public street vertex closest to the terminal centroid. These are game coordinates, unsuitable for aviation or navigation.
