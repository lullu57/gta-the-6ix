# Toronto Drive

Start beside Rogers Centre on Bremner Boulevard. Turn right at Rees Street, drive under the Gardiner and turn right again on Queens Quay West. Stop to walk by the waterfront or look back at the CN Tower.

The playable web district spans 1.12 km² around the CN Tower, from the Spadina area to York Street and from Front Street to the waterfront. Its 27 named streets cover about 14 km of carriageways when both sides of a divided road are counted separately. The roads and building footprints come from a local map extract. The skyline, façade patterns, props and road widths are approximations. The Gardiner is overhead scenery. Driving and walking are at street level. There is no moving traffic, access to building interiors or multiplayer.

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
| W / S and A / D on foot | Walk forward or backward and turn. The gold dot marks the parked car. |
| C | Cycle through chase, driver and cinematic cameras. |
| T | Look at the CN Tower or return to your driving camera. |
| Drag | Look horizontally and vertically. Escape or double-click to recenter. |
| M or tap the minimap | Open the north-up map of the district. Press Escape or tap again to close it. |
| Restart | Return to Bremner Boulevard in chase view. |

On a touchscreen, drag the drive stick up or down for speed and sideways for steering. The Brake button applies the handbrake. After getting out, the stick controls walking. The speaker button toggles synthesized engine, tyre and impact sounds, which begin on the first driving input.

## How it works

Exact runs the Rust simulation at 60 ticks per second. The driver in `logic/src/physics.rs` keeps position, velocity, heading and grip independent of the nearest street. Paved and unpaved surfaces have different drag. Three overlapping discs approximate the vehicle body for collisions against buildings, the water, parked cars, trees and other street furniture. A separate pedestrian can leave the parked vehicle and walk back to it. The car follows the curb height at its centre, so a wheel can briefly intersect a curb. The native fallback is the earlier simplified environment.

The simulation publishes speed and pose through `app.contract`. The web renderer in `deck/city.js` uses this pose to update the camera, vehicle, sound, moving minimap and street name. Street geometry, collision locations and the map use one coordinate system. Local X points south and Z points west, with the origin at 43.6407061, -79.3915229. Nearby trees use the full crown mesh. More distant blocks use fewer leaves or are culled. Static shadows refresh as the player crosses the district.

## Rebuilding

`scene/collect.py` records a local extract in `scene/toronto.json` from four map exports. Their bounding boxes are in the extract. No download is required to rebuild the included district. Blender and Shapely produce the scene and map. Regenerate the Rust collision data from the map before building the web app.

```sh
uv run scene/build.py
bun scene/collisions.mjs
bun install --cwd scene --frozen-lockfile
bun run --cwd scene build
bun exact.mjs web-build
```

## Verification

```sh
bun scene/collisions.mjs --check
bun exact.mjs test-rust
bun exact.mjs contract build app.contract --json
bun exact.mjs test web
# run against the local game with the checkout's playwright chromium installed
bun scene/check.mjs
```

Set `SHOTS` to an existing directory when running the browser check to capture the cameras, district map, a two-turn trip to Queens Quay, walking, portrait, landscape and recovery states. The browser check uses keyboard and touch input and measures actual WebGL frames over five seconds.

## Data and assets

The road, building footprints, height data and tree locations are derived from © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The extracted data in `scene/toronto.json`, `scene/neighbourhood.json`, `deck/district.json`, `logic/src/district.rs` and `logic/src/route.rs` are available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Some building heights use storey estimates. The landmark profiles, façade patterns, widths, parking pockets and other details are artistic reconstructions.

[Poly Haven](https://polyhaven.com/license) provides the CC0 photographs and HDR environments. The assets are [Asphalt 02](https://polyhaven.com/a/asphalt_02), [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02), [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004), [Red Brick 03](https://polyhaven.com/a/red_brick_03), [Grass Path 2](https://polyhaven.com/a/grass_path_2), [Tree Small 02](https://polyhaven.com/a/tree_small_02), [Kloofendal 48d Partly Cloudy Pure Sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) and [Urban Street 01](https://polyhaven.com/a/urban_street_01). The sky and reflection photographs were taken outside this simulated street.

The [sedan](https://mint.gg/free-3d-models/realistic-modern-car) and [crossover](https://mint.gg/free-3d-models/red-crossover-suv) models are CC0 from Mint. The local Three.js bundle includes the GLTF and HDR loaders and is distributed under the [MIT license](deck/three-license.txt).
