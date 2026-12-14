# Contribute to Open City Streets

Know a street by heart? Help us get a turn, a sign or a skyline right. You can also propose a new city with just a route and a few sources.

## Try a change in Calgary

Fork this repository and follow the [local setup](README.md#run-a-local-game) using your fork for the first clone. Stop after installing the scene dependencies. Install `uv` for the city builder, then run these commands from the game folder with `EXACT` still set.

```sh
git switch -c calgary-tower-sign
./play-city calgary --no-open
```

Open [Calgary](http://127.0.0.1:8815/) and hold **W** to drive down Centre Street toward Calgary Tower. Try adjusting the letter spacing of `towername` in [signs.js](scene/calgary/signs.js). Stop the server with **Ctrl+C**, then run these commands.

```sh
bun test scene/calgary/
./play-city calgary --refresh --no-open
```

Reload and check the sign from the same spot. Press **N** to cycle through daylight and night. For mesh changes, use `--rebuild` in place of `--refresh`. The [city guide](scene/editions/README.md) covers the other maps.

## Propose a city

Start a draft pull request with `scene/<city>/README-sources.md`. Pick one starting intersection, describe a short drive to a landmark and tell us what a local would recognize along the way.

Link the data and artwork you plan to use. Include the creator, license, required credits and any changes you make. Check that we can share the results with the game. See [Calgary’s source notes](scene/calgary/README-sources.md) and [project credits](NOTICES.md).

## Share your work

Push your branch to your fork and open a pull request against `main` in `rami-maalouf/gta-the-6ix`. For playable changes, include the launch command, directions to the spot, tests you ran and before-and-after screenshots for visual changes.
