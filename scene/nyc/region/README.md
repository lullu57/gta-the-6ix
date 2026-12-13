# New York regional map

This 53.248 km square covers Manhattan, the Bronx, Queens, Brooklyn, Staten Island and part of New Jersey, including Newark. Its origin is Times Square at 40.7579° N, 73.9855° W. Local x increases southward at 111,100 metres per degree. Local z increases westward at 84,440 metres per degree. The national coordinate axes do not rotate with the Manhattan street grid.

## Contents and limitations

- `world.json.gz` contains public street centerlines, highway links, bridge and tunnel flags, one-way directions, simplified building boxes, rail alignments and station points, destinations, airport entrances and runway endpoints. All road coordinates use 0.1 m precision. Each junction retains its shared coordinate during line simplification. The packer keeps the largest strongly connected part of the directed graph and checks that every retained vertex has a route from Times Square and a return path. Turn restrictions, changing lane use and temporary closures are outside this model.
- Building boxes represent selected mapped footprints. The generator keeps a representative building per grid cell, sampling more densely around Manhattan. Height tags take priority over storey counts, with estimates for missing values. The boxes shrink to reduce overhang at irregular façades. Individual buildings and road widths are approximate.
- Transit follows a representative route variant per service, with matching stop positions and exposed viaduct segments where mapped. Service intervals in the game are simulated. Airfield directions use mapped runway designations and endpoints, combining ways split at intermediate junctions. The map is for gameplay only.
- `world.webp` is a 4,096 × 4,096 north-up satellite composite with adjusted color, vegetation, built-up areas and water at 13 m per pixel. `world.bin` stores a matching 513 × 513 grid of signed 16-bit little-endian elevation samples at 104 m spacing, with sea level at zero. The image includes historic conditions and may differ from newer road and building geometry.

## Data and attribution

[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via [BBBike New York](https://download.bbbike.org/osm/bbbike/NewYork/), 5 December 2026. The derived vector database in `world.json.gz` is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The original extract has SHA-256 `6c64a1724a6e452b1b9b30bce9f43f22a96a439a03b9cb3e07d2e131e4ac3196`.

[© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium](https://esa-worldcover.org/en/data-access). The texture uses the 2021 Sentinel-2 RGBNIR annual composite and the 2021 v200 land cover classification under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See Zanaga et al. (2022), [ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221).

[Mapzen Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), accessed 12 December 2026 via the Skadi archive. U.S. elevation data and global GMTED2010 and SRTM data courtesy of the U.S. Geological Survey. Global ETOPO1 terrain data courtesy of NOAA. See [source acknowledgements](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). The game filters and resamples the elevation data and levels the water.

## Rebuild

Run from the repository root. Set `CACHE` to an SSD scratch directory outside the repository. To reproduce the same map, supply the archived PBF in that directory. The example fetches the current extract if one is absent. The atlas generator reads and caches only the required satellite windows and elevation tiles. No map service is needed at runtime.

```sh
mkdir -p "$CACHE"
test -f "$CACHE/NewYork.osm.pbf" || curl -fL https://download.bbbike.org/osm/bbbike/NewYork/NewYork.osm.pbf -o "$CACHE/NewYork.osm.pbf"
uv run scene/nyc/region/extract.py "$CACHE/NewYork.osm.pbf" "$CACHE/roads.json"
uv run scene/nyc/region/buildings.py "$CACHE/NewYork.osm.pbf" "$CACHE/buildings.json"
uv run scene/nyc/region/world.py "$CACHE"
uv run scene/nyc/region/atlas.py "$CACHE"
```
