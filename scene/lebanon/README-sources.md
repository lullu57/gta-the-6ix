# Lebanon flight terrain

The north-up atlas covers 368.64 km on each side. Its origin is central Beirut at 33.8938° N, 35.5018° E. The game uses a local projection with 111,100 metres per degree south along x and 92,350 metres per degree west along z. A height of zero corresponds to sea level. The map extends beyond Lebanon so the surrounding mountains and Mediterranean remain visible from the air.

Greater Beirut has a second 49.152 km square texture at 12 m per pixel. It uses full-resolution windows of the same Sentinel-2 composite and land cover data. The game loads this layer when flying near Beirut, blends its edges into the national atlas over 3.072 km and releases the texture on return to street mode. The map keeps the national atlas throughout.

## Credits

[© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium](https://esa-worldcover.org/en/data-access). The flight texture uses the 2021 Sentinel-2 RGBNIR annual composite and the 2021 v200 land cover classification. Both are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See Zanaga et al. (2022), [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221). The game resamples these sources, adjusts colors, adds relief shading, brightens settlements, colors coastal water and simulates high-altitude snow. Imagery represents an annual composite. Snow coverage is artistic and does not report current conditions.

[Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) accessed 12 December 2026, via the AWS Skadi archive. Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data courtesy of the U.S. National Oceanic and Atmospheric Administration. These regional elevation sources are public domain. See [Mapzen source acknowledgements](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Terrain elevations are resampled and sea surfaces flattened. Street mode lowers terrain locally under the Beirut district.

[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via the [Geofabrik Lebanon extract](https://download.geofabrik.de/asia/lebanon.html) accessed 12 December 2026. The overlaid roads, runways, generalized coastline and borders are derived from OpenStreetMap. The vector extract in `lebanon-border.json` is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Borders follow the mapping project's relation for Lebanon and are approximate. They do not imply a position on territorial claims. This game map is unsuitable for navigation.

## Rebuilding

Run `uv run scene/lebanon/terrain.py /path/to/ssd-cache` from the repository root. The script caches source tiles and the Lebanon extract there. An empty cache uses the latest Geofabrik snapshot. Reusing the original cache preserves the original source data.

The resulting `lebanon-height.bin` has 2,049 × 2,049 signed little-endian 16-bit elevation samples at 180 m spacing. The 4,096 × 4,096 `lebanon-color.webp` texture covers the same extent at 90 m per pixel. The border file contains polylines of local [x, z] coordinates. Use `--detail-only` to regenerate just `beirut-color.webp`. Ship all four files alongside `terrain.js`, `three.js` and these credits. Loading the terrain in the browser requires no external map services or API keys.
