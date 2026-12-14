# Contribute to Open City Streets

You can [improve either website](#improve-the-websites), [build a city](#build-your-own-city) or [work on the game](README.md#run-a-local-game). A button that’s easier to reach on a phone and a street corner that locals recognize are both useful contributions.

[Fork Open City Streets](https://github.com/rami-maalouf/open-city-streets/fork) and clone your fork. Start a branch for your change. The examples below start at the repository root.

## Improve the websites

Start with [Bun](https://bun.sh/) and a browser. For the city hub, install [Node.js](https://nodejs.org/) 22.19 or newer as well. You can skip the Rust and Exact setup for design, copy and frontend work.

| What you want to change | Source files | Guide |
| --- | --- | --- |
| Open City Streets homepage and city cards | [HTML](hosting/ocs/public/index.html), [CSS](hosting/ocs/public/styles.css), [interactions](hosting/ocs/public/app.js) | [Run the hub](hosting/ocs/README.md#run-locally) |
| The globe or a miniature landmark | [Globe](hosting/ocs/world/globe.js), [landmarks](hosting/ocs/world/landmarks.js), [sky](hosting/ocs/world/sky.js) | [Globe sources](hosting/ocs/README.md#where-to-edit) |
| Toronto’s cover, map or trailer | [HTML](launch/public/index.html), [CSS](launch/public/style.css), [interactions](launch/public/page.js) | [Run Play the 6ix](launch/README.md#run-locally) |
| The city request form on both sites | [Shared form](launch/public/cities.js), [submission handler](hosting/city-waitlist.js) | [Test requests locally](hosting/README.md#city-waitlist) |

For each frontend edit to the hub, run `bun hosting/ocs/stage.mjs` from the repository root and reload [the hub](http://127.0.0.1:9182/). Toronto’s [standalone preview](http://127.0.0.1:8790/) reads `launch/public/` directly, so a refresh is enough. Check shared changes on both sites.

Try your change at phone and desktop widths. Use the keyboard to reach the changed control and check where focus goes when a dialog closes. For globe changes, compare day and night and try reduced motion. See the [hub checks](hosting/ocs/README.md#check-your-change) and [Toronto checks](launch/README.md#check-your-changes).

Keep generated builds, account data and credentials out of the pull request. For new artwork, fonts or data, credit the source and describe the license in [NOTICES.md](NOTICES.md). You can [submit your change](#share-your-work) without deploying either site.

## Build your own city

Where would you take a first-time visitor? Propose that drive before writing any code, or [try a small change in Calgary](#try-a-change-in-calgary).

### Propose a city

Open a draft pull request with a short route description in `scene/<city>/README-sources.md`. Include the starting intersection and direction, the turns to one landmark and a detail a local would notice along the way.

Link the sources for streets, buildings, terrain and artwork. Record each creator, license, required credit and any changes you make. Check that the material can be shared with the game. See [Calgary’s source notes](scene/calgary/README-sources.md) and [project credits](NOTICES.md).

### Make the route playable

In Calgary, the [district survey](scene/calgary/collect.py) supplies roads and building footprints. [courses.js](scene/calgary/courses.js) sets the starting position, heading and routes. [location.js](scene/calgary/location.js) sets the city name, coordinates and time zone. The [regional map](scene/calgary/region/README-sources.md) extends beyond downtown.

Give the city its own port in [play-city](play-city), register its key in [stage.mjs](scene/editions/stage.mjs) and assign a distinct app ID in [game.mjs](scene/editions/game.mjs). See [region.mjs](scene/editions/region.mjs) for terrain and airport inputs. On your first drive, check the starting lane, clearance around turns and the view of the landmark.

When the game is ready for the city picker, check the [hosted routes](hosting/worlds.js) and [globe tour](hosting/ocs/README.md#where-to-edit). A city’s name, landmark and Play button should all point to the same destination.

### Try a change in Calgary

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

Push your branch to your fork and [open a pull request](https://github.com/rami-maalouf/open-city-streets/compare) against `main`. Describe what changed, how to try it and which checks you ran. For a website change, include the page and steps to reach the relevant state. For a map change, include the launch command and directions to the spot. Add before-and-after screenshots for visual changes, including a phone view for responsive layouts.
