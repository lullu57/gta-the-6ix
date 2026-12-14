# Build your own city

Where would you take a first-time visitor? Propose that drive before writing any code, or [try a small change in Calgary](#try-a-change-in-calgary).

## Propose a city

Fork [Open City Streets](https://github.com/rami-maalouf/open-city-streets) and open a draft pull request with a short route description in `scene/<city>/README-sources.md`. Include the starting intersection and direction, the turns to one landmark and a detail a local would notice along the way.

Link the sources for streets, buildings, terrain and artwork. Record each creator, license, required credit and any changes you make. Check that the material can be shared with the game. See [Calgary’s source notes](scene/calgary/README-sources.md) and [project credits](NOTICES.md).

## Make the route playable

In Calgary, the [district survey](scene/calgary/collect.py) supplies roads and building footprints. [courses.js](scene/calgary/courses.js) sets the starting position, heading and routes. [location.js](scene/calgary/location.js) sets the city name, coordinates and time zone. The [regional map](scene/calgary/region/README-sources.md) extends beyond downtown.

Give the city its own port in [play-city](play-city), register its key in [stage.mjs](scene/editions/stage.mjs) and assign a distinct app ID in [game.mjs](scene/editions/game.mjs). See [region.mjs](scene/editions/region.mjs) for terrain and airport inputs. On your first drive, check the starting lane, clearance around turns and the view of the landmark.

## Try a change in Calgary

Follow the [local setup](README.md#run-a-local-game) using your fork. Stop after installing the scene dependencies and install `uv` for the city builder. Run these commands from the game folder with `EXACT` still set.

```sh
git switch -c calgary-tower-sign
./play-city calgary --no-open
```

Open [Calgary](http://127.0.0.1:8815/) and hold **W** to drive south on Centre Street toward Calgary Tower. Take a screenshot, then change the spacing in `lettering("towername", "CALGARY TOWER", 12)` in [signs.js](scene/calgary/signs.js). Stop the server with **Ctrl+C**, then run these commands.

```sh
bun test scene/calgary/
./play-city calgary --refresh --no-open
```

Reload and check the sign from the same spot. Press **N** to compare daylight and night. For mesh changes, use `--rebuild` in place of `--refresh`.

With Playwright Chromium installed, leave Calgary running and try `bun scene/editions/check.mjs calgary` in a second terminal at the repository root. See the [city guide](scene/editions/README.md#build-and-test) for more browser checks.

## Share your work

Push your branch to your fork and [open a pull request](https://github.com/rami-maalouf/open-city-streets/compare) against `main`. Include the launch command, directions to the spot, tests you ran and before-and-after screenshots for visual changes.
