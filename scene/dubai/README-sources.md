# Dubai Drive

Start on Sheikh Mohammed bin Rashid Boulevard facing the Burj Khalifa. The playable area covers about 11.6 square kilometres of Downtown Dubai and parts of Business Bay, Sheikh Zayed Road and Al Wasl. Six races, six driving missions and three solo trials use the connected street graph. Drive, walk or fly from the starting district into the wider [Dubai region](region/README-sources.md). The regional atlas also has selected transit services.

## Try the interchanges

Press **O** to open the atlas, choose a destination and select **Drive here**. **E11 · Marina interchange** puts you on Sheikh Zayed Road heading toward the stack by Dubai Marina. **D67 · Three-level flyover** climbs past another carriageway. **D67 · Skyline descent** runs the opposite way. **Hessa · Loop ramp** starts on the elevated curve, while **E11 · Hessa Street** starts on the main road below. Accelerate with **W**, steer with **A/D** and press **C** for the cockpit.

At dusk the E11 carriageways use staggered amber lamps. White and amber reflectors trace ramp edges, and headlights follow the gradient of the occupied deck. The [Sheikh Zayed Road night drive](https://www.aaa.com/tripcanvas/thing-to-do/dubai-night-drive-skyline-experience-in-a-premium-vehicle-5560614P1) and [interchange photography](https://www.speedydrive.ae/blog/reasons-dubai-have-the-best-road-infrastructure-in-mena/) informed the colours. The [RTA project description](https://www.rta.ae/wps/portal/rta/ae/home/news-and-media/all-news/NewsDetails/opening-of-the-first-phase-of-hessa-street-development-project) provides context for the Hessa Street crossing. Fixture spacing, light levels and gantry details are artistic approximations attached to the mapped road profiles.

## Map and attribution

The map database in [dubai.json](./dubai.json) is derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and released under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The source snapshot came from four OpenStreetMap API map extracts on December 12, 2026. Retain attribution and supply the derived map database under the same license when distributing the map.

The four source boxes are [southwest](https://api.openstreetmap.org/api/0.6/map?bbox=55.2514,25.1763,55.2713,25.1951), [northwest](https://api.openstreetmap.org/api/0.6/map?bbox=55.2514,25.1951,55.2713,25.2134), [southeast](https://api.openstreetmap.org/api/0.6/map?bbox=55.2713,25.1763,55.2931,25.1951) and [northeast](https://api.openstreetmap.org/api/0.6/map?bbox=55.2713,25.1951,55.2931,25.2134). The live API changes over time. Use the checked-in snapshot for a repeatable game build.

## Accuracy and scope

The extraction includes 1,433 road segments, 5,504 building outlines, 605 building parts and 15 water outlines. These counts include the scenery margin. Only connected streets within the play area are driveable. Roads use mapped widths where available and lane-based estimates elsewhere. The Downtown district keeps its existing flat race grids. Selected regional interchanges have separately drivable levels. Tunnels, private roads and many access drives are omitted.

The 828-metre Burj Khalifa follows 35 mapped building parts. Other tower podiums, roofs, the sky bridge, mall signs, date palms and fountain choreography are visual approximations. Of the building heights, 4,254 are footprint-based estimates. The remaining heights come from tags, building parts or floor counts. The 3D scene uses original procedural geometry and shared game materials. It has no photographic facade capture, live traffic or synchronized fountain timetable.

## Regeneration and checks

For a fresh map, save the four XML extracts to a local directory as the corresponding comma-separated coordinates followed by `.osm`. Run the collector from the repository root. It also accepts a local merged OSM file.

```sh
uv run scene/dubai/collect.py /path/to/tiles
bun test scene/dubai/courses.test.mjs scene/dubai/motorways.test.mjs
DUBAI_OUTPUT=/path/to/dubai-drive bun test scene/dubai/courses.test.mjs
DUBAI_HOUR=22 SHOTS=/tmp bun scene/dubai/check-highways.mjs
```

The second test run uses the built collision map. Recheck landmark IDs, plate outlines and event grids whenever the data changes. The origin is 25.1972 N, 55.2744 E. Blender uses metres south, east and up. Course positions use south and west.
