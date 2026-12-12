# GTA: The 6ix

*Greater Toronto Area*

Start beside Rogers Centre on Bremner Boulevard. Follow the teal route along Bremner, Lower Simcoe, Front and Yonge to the Eaton Centre entrance by Dundas. Look up at the pedestrian bridge where it crosses Queen, or get out at the mall and walk around the square. For the waterfront, turn right on Rees Street and right again under the Gardiner onto Queens Quay West.

For a first flight, press **F** or click **Fly** for a Porter Dash 8-400 at Billy Bishop. Press **P** or select **YYZ** for an Air Canada A220-300 at Pearson. Hold **W** through liftoff, then release it. Press **C** for the cockpit or **T** for a terminal panorama while stopped. Starting the takeoff roll brings the camera back to the plane.

The playable web district covers 19.25 km² of central Toronto, from the waterfront north to Bloor and beyond. Press **M** and choose a gold landmark label for directions to Kensington, U of T, Queen’s Park, the ROM, St. Lawrence Market or the Distillery District. The map contains 11,811 mapped building shapes, 174 parks and 415 street names across 240.8 km of roads, counting each side of a divided road separately. The roads and footprints come from local map extracts. The skyline, glass atrium, storefronts, props and road widths are artistic reconstructions. Four Queen Street blocks marked for construction use their open alignment in the game. The Gardiner is overhead scenery. Driving and walking are at street level. This build runs the single-player game. The multiplayer prototype runs separately. Streetcars and cars share the road. Building interiors are limited to the subway scenes.

## Play locally

On SSK SSD, open the exact folder and double-click **Play Toronto Drive.command**. This mounts the workspace and opens the game in your browser. Use a browser with WebGPU, WebGL 2 and hardware acceleration enabled. Press Control-C in the server Terminal before ejecting Exact, then eject SSK SSD.

For development, mount the workspace with **Open Exact.command** and use the SSD environment in each new shell. Stop the play server before starting the development server on the same port.

```sh
source /Volumes/Exact/env.sh
cd /Volumes/Exact/projects/toronto-drive
export EXACT="$EXACT2" UV_CACHE_DIR="$EXACT_ROOT/cache/uv"
bun exact.mjs web --port 8765
```

Run `bun exact.mjs web-build` from the same environment after making changes to refresh the packaged game used by the Finder launcher. The game source, Rust targets and local web builds live on the SSD. The original Mac project path is a link to this folder.

Open [the local game](http://127.0.0.1:8765/). All city geometry, textures, lighting and renderer code are in `deck/`. The scene loads without a map provider account or token.

## Controls

| Control | What it does |
| --- | --- |
| W / S or up / down | Accelerate or brake. Keep holding the opposite direction to reverse. |
| A / D or left / right | Steer. You control the car through curves and intersections. |
| Space | Hold the handbrake. Steer while braking to slide. |
| E | Get out below about 5 km/h. Get back in within 3.5 m of your car. |
| F or Fly | Switch from driving or walking to Billy Bishop. F or Street brings you back. |
| W / S and A / D on foot | Walk forward or backward and turn. The gold dot marks the parked car. |
| C | Cycle through chase, driver and cinematic cameras. |
| Hold Q | Look behind the car in a driving camera. Release to return. |
| T | Look at the CN Tower or return to your driving camera. |
| Drag | Look horizontally and vertically. Escape or double-click to recenter. |
| B or Transit | Watch streetcars or ride Line 1. C changes the camera or boards a train. Esc or Street returns to the street. |
| N or the clock | N jumps to the next of dawn, day, sunset and night. The clock lets you set any minute, cycle through a day or follow Toronto time. |
| M or tap the minimap | Open the north-up map. Select a road or gold landmark label to route to it. M, Escape or Close dismisses the map. |
| R or Races | Choose a time trial, Street scramble, free drive or directions to Eaton Centre. |
| Restart | Reset the car, parked vehicles and street furniture, then return to Bremner in chase view. |

On a touchscreen, drag the drive stick up or down for speed and sideways for steering. The Brake button applies the handbrake. After getting out, the stick controls walking. The speaker button toggles synthesized engine, tyre and impact sounds, which begin on the first driving input.

## Time and street life

The default day starts at 15:00 and lasts 24 real minutes. Select a preset or drag the slider to hold the time. Cycle resumes from the selected hour. Toronto follows the local wall clock, including daylight saving. Your browser remembers the mode and selected start time. All three modes use a repeating June 21 solar path for Toronto, based on [NOAA's solar equations](https://gml.noaa.gov/grad/solcalc/solareqns.PDF). Seasons and live weather are not simulated.

As daylight fades, watch for the red CN Tower, lit windows, headlights, brake lights and pools of light under the streetlamps. Knocking down a lamp removes its light. Try looking back at the city during a flight at sunset.

Pedestrians walk along 1,708 sidewalk routes and 3,185 crossing paths. They walk alone or in pairs, pause at curbs and react to nearby cars. Crowd density changes by time of day and location. The game uses historical pedestrian counts at 557 intersections, weighted by survey age and proximity. Walkers run locally near the player. Crossings use individual timing, independent of signal phases. People are visual characters without physical collisions.

Traffic density follows historical vehicle counts at the same 557 locations. Nearby cars follow lanes, signal turns, wait at intersections and leave room when a streetcar opens its doors. Signal timings and overnight volumes are simulated. Moving traffic yields to the player, but it does not participate in the collision physics for parked cars.

## Transit

Press **B** or select **Transit** from the street to see the 501 Queen at John Street. Select the destination on the ticket to change direction or try the 504 King, 505 Dundas, 506 Carlton, 509 Harbourfront, 510 Spadina or 511 Bathurst. Try the 509 at sunset for a view along the water. **C** cycles through Trackside, Follow and Front. Drag to look around, scroll to zoom in the exterior views, and press **N** to change the light.

The five-section Flexity model follows the rails through curves. Watch for the pantograph under the contact wire, boarding passengers, four opening doors and the double bell at departure. The 215 stop calls count each route and direction separately. The destination display names the full service, while the simulation covers the downtown tracks. At the edge of the district the camera picks up the return service. This is a passenger view. It does not let you drive the streetcar.

Select **Subway** for Union or walk near a red subway entrance sign and press **B**. Use **Board train** to ride a six-car Toronto Rocket. **Platform** puts you on the current or approaching platform. The 7 km Line 1 segment connects 14 stations between Spadina and Bloor via Union. Street signs mark 50 entrances at 13 stations. Museum is available through the station picker. The stations share an interior design with local signs and colours.

These are local tours. Starting one ends an active race. **Street** or **Esc** returns to your car or walking position. Transit uses a simulated timetable, with no live vehicle locations or arrival predictions.

## Flying

The game recreates the Toronto end of four scheduled Montréal services. It uses example aircraft assignments, which can vary by date. Departures begin on the runway. Choose **Land** to join an inbound service on final approach. The other planes and their movements are simulated locally. There is no live flight feed or playable Montréal airport.

| Start | Aircraft | Departure to YUL | Arrival from YUL | Liftoff in game |
| --- | --- | --- | --- | --- |
| Y or YTZ, Billy Bishop 08 | Porter Dash 8-400 | [PD2457](https://info.flightmapper.net/flight/Porter_Airlines_PD_2457) | [PD2458](https://info.flightmapper.net/flight/Porter_Airlines_PD_2458) | 209 km/h |
| P or YYZ, Pearson 05 | Air Canada A220-300 | [AC402](https://info.flightmapper.net/flight/Air_Canada_AC_402) | [AC403](https://info.flightmapper.net/flight/Air_Canada_AC_403) | 256 km/h |

With power on, the Dash climbs toward 420 m and the A220 toward 610 m until you take over pitch. The flight area spans 34.5 by 23 km with a 1,600 m ceiling and an automatic turn near the boundary. You can fly the Dash between airports. It can land on Billy Bishop 08/26 or any of Pearson's five runways in either direction. The jet uses Pearson only. Billy Bishop's shorter 06/24 is scenery for these aircraft.

| Flight control | What it does |
| --- | --- |
| W / S | Increase or decrease throttle. Releasing the key holds the current setting. Add power to recover from a stall. |
| A / D or left / right | Steer on the ground or bank in the air. Release to level the wings. |
| Up / down | Pitch up to climb or down to descend. |
| L or Land | Start on final approach to the selected runway. Hold Space through touchdown until stopped. |
| Space | Set a gentle glide and approach speed in the air. Brake on the runway. |
| X or Reset | Return to the start of the runway, including after a crash. |
| C / Q / T | Cycle chase, cockpit and cinematic views, hold to look behind, or look toward the terminal while stopped, Pearson in the west or the CN Tower downtown. Drag to look around and press Escape to recenter. |
| M | Open the flight chart. The small map shows the bearing and distance to the runway. |

On touchscreens, move the stick up or down for throttle and sideways to bank. Use Climb, Descend and Brake on the left. Hold Brake through touchdown until stopped. Switching to the plane ends any unfinished event and pauses the street simulation. Returning to the street resumes the car or walker where you left them.

## Driving and events

Try a brisk turn under power on Bremner at about 45 to 55 km/h. As the car rotates, ease off the steering and throttle to catch the rear. The six-speed automatic, weight transfer and lateral grip respond to the road surface. A small steering correction stays composed, while a committed corner lets the rear slide. Space locks the rear for a much bigger slide. The gear readout and rev bar share their inputs with the engine sound.

All four events restart the car on Bremner and wait for motion before starting the clock. Restart, free drive, setting a new destination and getting out all end an unfinished attempt. Records are local to this browser and origin.

| Event | Route or scoring |
| --- | --- |
| Eaton Centre | 2.445 km, 26 gates. Sprint to the Yonge entrance near Dundas. |
| Harbourfront | 388 m, 4 gates. Turn onto Rees and then Queens Quay West. |
| Downtown circuit | 5.539 km, 58 gates. Continue past Eaton Centre on Dundas, then take University, King, Blue Jays Way and Navy Wharf back to Bremner. |
| Street scramble | Score for 90 seconds anywhere in the district. A sustained drift earns 75 points, a post 100 and a displaced car 200. Chain within three seconds for up to 4×. |

Pass each gate in sequence in a time trial. The first ghost on each course is a recorded keyboard run. After your first finish you race your own best run. Negative checkpoint splits mean you are ahead. Ghosts do not collide with the city or your car. The starter runs are in `deck/pace.json`. They were recorded before the latest cornering adjustment.

In Street scramble, posts and cars score only once each. Drive fast enough to break a lamp away from its base or move a parked car at least 45 cm. A drift needs 0.3 seconds of sustained sideways motion and continues scoring every half second. A collision interrupts the drift.

## How it works

Exact runs the Rust simulation at 60 ticks per second. The driver in `logic/src/physics.rs` keeps position, velocity, heading and grip independent of the nearest street. Three overlapping discs approximate the vehicle body. All 24 parked cars can slide, rotate, hit solid obstacles and push one another. Hard impacts release 5,495 streetlights, 33 bollards and eight parking signs. Traffic signals, buildings and trees stay fixed. On foot you can return to the car where you left it.

The web renderer uses the impact velocity to spin each broken object into the air, then settles it against the street and sidewalks. Debris can pass through walls or other vehicles, and downed props no longer block driving. A wheel can briefly intersect a curb because the car follows the surface height at its centre. The native fallback is the earlier simplified environment.

`logic/src/flight.rs` simulates the plane, including lift-off assistance, banking, stalls, landing and collisions. The web aircraft, cockpits, terminal façades and airfield lighting are built locally in `deck/`. The aircraft samples heights at the nose and across the wings against a 3 m grid generated from the downtown meshes, plus building footprints and tower volumes at both airports. Runways share the same mapped endpoints in the simulation, on the ground and on the chart. The two airports use a common flat datum. Outlying buildings, traffic and parked planes are visual scenery. The grid records the highest surface in each cell, so there is no flying under overhangs.

The simulation publishes speed and pose through `app.contract`. The web renderer in `deck/city.js` uses this pose to update the camera, vehicle, sound, moving minimap and street name. Street geometry, collision locations and the map use one coordinate system. Local X points south and Z points west, with the origin at 43.6407061, -79.3915229. Nearby trees use the full crown mesh. More distant blocks use fewer leaves or are culled. Static shadows refresh as the player crosses the district.

## Rebuilding

`scene/collect.py` combines four waterfront map exports with downtown data in `scene/toronto.json`. The downtown query is in `scene/downtown.ql`. The expanded district uses the December 5, 2026 [BBBike Toronto extract](https://download.bbbike.org/osm/bbbike/Toronto/). To refresh it, run `uv run scene/collect.py /path/to/Toronto.osm.pbf`. Refresh the separate city survey with `uv run scene/activity.py` or supply a local CSV path. The included local extract works offline. Blender and Shapely produce the scene and map. Regenerate the Rust collision data from the map before building the web app.

```sh
uv run scene/build.py
uv run scene/footways.py
uv run scene/streetcars.py /path/to/opendata_ttc_schedules.zip
uv run scene/subway.py /path/to/opendata_ttc_schedules.zip /path/to/Toronto.osm.pbf
uv run scene/traffic.py
bun scene/collisions.mjs
bun scene/airspace.mjs
uv run scene/airports.py /path/to/Toronto.osm.pbf
uv run scene/region.py /path/to/Toronto.osm.pbf
bun scene/airports.mjs
bun install --cwd scene --frozen-lockfile
bun run --cwd scene build
bun exact.mjs web-build
```

## Verification

```sh
bun scene/collisions.mjs --check
bun scene/airspace.mjs --check
bun scene/airports.mjs --check
bun test scene/
bun exact.mjs test-rust
bun exact.mjs contract build app.contract --json
bun exact.mjs test web
# run against the local game with the checkout's playwright chromium installed
bun scene/check.mjs
bun scene/check-world.mjs
bun scene/check-transit.mjs
bun scene/check-plane.mjs
bun scene/check-handling.mjs
bun scene/check-events.mjs
bun scene/check-race.mjs quay
bun scene/check-race.mjs eaton
bun scene/check-race.mjs circuit
```

Set `SHOTS` to an existing directory to capture rendered states. The tests use keyboard and touch input. The general browser check also measures actual WebGL frames over five seconds. The handling check compares a slow turn, a brisk powered corner and a handbrake turn. The event check lets the full 90-second timer expire.

To refresh the starter ghosts, export `RECORDS` pointing to a scratch directory on the SSD, run the three race checks and run `bun scene/pace.mjs` in the same shell. It verifies the recorded gates before writing the bundled ghosts. Rebuild the web package after a change.

## Data and assets

Contains information licensed under the [Open Government Licence - Toronto](https://open.toronto.ca/open-data-licence/). [Traffic volumes at intersections for all modes](https://open.toronto.ca/dataset/traffic-volumes-at-intersections-for-all-modes/) provides the historical pedestrian counts in `deck/activity.json` and vehicle counts in `deck/traffic.json`. The game uses a local snapshot.

The [TTC schedule feed](https://open.toronto.ca/dataset/ttc-routes-and-schedules/) from December 20, 2026 to January 2, 2027 supplies the streetcar routes, service destinations, stop positions and subway distances. The streetcar importer follows the most frequent rail pattern in each direction and skips replacement buses. It matches these patterns to local tracks. The streetcars and trains are original models. References include the [TTC floor plan](https://cdn.ttc.ca/-/media/Project/TTC/DevProto/Images/Home/Safety-and-Security/StreetCarCameras_v4.jpg) and [Flexity fleet photos](https://www.barraclou.com/bus/toronto/flexity.html).

Airport layouts, regional scenery, roads, building footprints, height data and tree locations are derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The extracted data in `scene/toronto.json`, `scene/neighbourhood.json`, `deck/district.json`, `deck/footways.json`, `deck/streetcars.json`, `deck/subway.json`, `logic/src/district.rs`, `logic/src/route.rs`, `logic/src/airspace.rs`, `logic/src/airports.rs`, `deck/airports.json`, `deck/region.json`, `deck/region-0.webp`, `deck/region-1.webp` and `logic/src/skyline.bin` are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Some building heights use storey estimates. The landmark profiles, façade patterns, widths, parking pockets and other details are artistic reconstructions.

[Poly Haven](https://polyhaven.com/license) provides the CC0 photographs and HDR environments. The assets are [Asphalt 02](https://polyhaven.com/a/asphalt_02), [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02), [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004), [Red Brick 03](https://polyhaven.com/a/red_brick_03), [Grass Path 2](https://polyhaven.com/a/grass_path_2), [Tree Small 02](https://polyhaven.com/a/tree_small_02), [Kloofendal 48d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) and [Urban Street 01](https://polyhaven.com/a/urban_street_01). The sky and reflection photographs were taken outside this simulated street.

The [sedan](https://mint.gg/free-3d-models/realistic-modern-car) and [crossover](https://mint.gg/free-3d-models/red-crossover-suv) models are CC0 from Mint. The local Three.js bundle includes the GLTF and HDR loaders and is distributed under the [MIT license](deck/three-license.txt).
