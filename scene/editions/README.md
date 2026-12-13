# Independent web games

Each game owns its app identity, origin, maps, collision geometry and saved progress. Launching a city uses its existing build if one is present. The other games can stay closed. Opening several games at once still shares the computer's memory and GPU.

| Game | Command from the repository root | Port | Save prefix |
| --- | --- | --- | --- |
| Toronto | `./play` | 8765 | `toronto-drive` |
| New York | `./play-new-york` | 8775 | `midtown-drive` |
| Beirut and Lebanon | `./play-city beirut` | 8785 | `beirut-drive` |
| Downtown Dubai | `./play-city dubai` | 8795 | `dubai-drive` |

## Play

Use W and S to drive and brake, A and D to steer, and Space for the handbrake. Drag to look around. Press M or tap the map to choose from twelve city events. Each city also has three time trials.

Beirut starts at Raouché on Général de Gaulle Avenue. Choose **Fly Lebanon** or press **F** in free drive. The car stops in place while you fly. Use W and S for throttle, A and D to bank, and the up and down arrows to climb or descend. Shift speeds up travel. Drag to look around and press C for an unobstructed view. The flight map opens with M or a tap on the mini map. Choose a marker or a point on the map to move there immediately. F returns to your car. On a touch screen use the on-screen arrows, speed buttons and Back to Beirut.

The flight mode starts airborne and keeps the aircraft above the terrain. The map includes all of Lebanon and a buffer around it. The country's elevation grid has 180 m spacing. The national color layer uses 90 m pixels and the extra detail around Greater Beirut uses 12 m pixels. The simulator uses a simplified skyline for aerial Beirut and a separate, flat driving surface at street level. The rest of the country is flyable. Roads outside the district are visual detail.

Dubai covers Downtown and adjoining parts of Business Bay, Al Wasl and Sheikh Zayed Road. Start on Sheikh Mohammed bin Rashid Boulevard looking toward the 828 m Burj Khalifa. The Dubai game supports driving and walking.

## Build and test

The launcher uses Bun, Git, tar, uv and the Exact checkout. The first build needs the engine's Rust toolchains, the pinned Git history and internet access for uncached dependencies. Source maps are checked in. Rebuilding or playing does not require an imagery service token.

On the SSD, the two new projects live in `/Volumes/Exact/cache/build/beirut-drive` and `/Volumes/Exact/cache/build/dubai-drive`. Elsewhere set `EXACT` to the engine checkout and optionally `DRIVE_BUILDS` to an absolute directory. The default without the SSD environment is `target/cache/build`. Each project has its own `target/web-dist`. To publish independently, deploy just that city's output to its own origin with WebAssembly support.

Use `--rebuild` to regenerate the street geometry or `--refresh` to repackage code and terrain with existing street geometry. Use `--build-only` to skip serving and `--no-open` to serve without opening a browser. Do not run two builds of the same city concurrently.

The staging script reads shared engine integration and driving assets at the fixed revision named in [stage.mjs](stage.mjs). It uses local survey data, landmarks, signs and events. No game reads another game's live output. Advancing the shared revision is an explicit change that requires rerunning both games' checks. Exact keeps the original project’s internal Rust crate names in build logs.

```sh
bun test scene/beirut/courses.test.mjs scene/dubai/courses.test.mjs scene/lebanon/cruise.test.mjs
# with the relevant game running and an installed playwright chromium
bun scene/editions/check.mjs beirut
bun scene/editions/check.mjs dubai
# with all four games running
bun scene/editions/isolated.mjs
```

Set `BEIRUT_OUTPUT` or `DUBAI_OUTPUT` to the corresponding app directory to test routes against the final clipped street network. Set `SHOTS` to a directory to save desktop and phone screenshots.

## Data and limitations

The buildings and road surfaces use original procedural artwork. Street elevations, bridges, entrances, storefronts and building exteriors are approximate. These are game maps and are unsuitable for real-world navigation. Credits, data licenses and reproduction details are included with the [Beirut street survey](../beirut/README-sources.md), [Lebanon terrain](../lebanon/README-sources.md) and [Dubai street survey](../dubai/README-sources.md).
