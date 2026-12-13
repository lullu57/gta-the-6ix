# Dubai region

This pack spans 55.6 km north to south and 53.4 km west to east. The detailed Downtown mesh supplies the inner district. The regional layer adds 63,346 road polylines, 49,851 simplified building volumes, 25 reachable places, four runways, five rail itineraries and 72 station records. The Red Line branches share their central track. Station records can represent separate platforms or entrances.

## Sources and limits

- [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies the roads, airport geometry, rail routes, station locations and building footprints through [Geofabrik's GCC States extract](https://download.geofabrik.de/asia/gcc-states.html) dated 2026-12-12. The derived database in [world.json.gz](world.json.gz) is © OpenStreetMap contributors, licensed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Hand-selected place markers snap to public road nodes reachable from Downtown in both directions. Widths and building heights use estimates where tags are missing. Building boxes approximate outlines. Roads retain shared vertices and one-way flags, without restriction relations or live closures.
- The [OurAirports public domain runway table](https://ourairports.com/data/) was used to cross-check designators and dimensions for DXB and DWC. Endpoint coordinates come from mapped OpenStreetMap runway segments, including threshold extensions. Airport scenery and flight behavior are game approximations. These data are unsuitable for real navigation.
- [world.webp](world.webp) is a north-up 3,934 × 4,096 colour rendering of two [2021 ESA WorldCover Sentinel-2 RGBNIR composites](https://esa-worldcover.org/en/data-access), N24E055 and N25E055. The map uses a reflectance stretch and water colour adjustment, and fills missing offshore samples with an ocean gradient. Older imagery can diverge from the road network or recent reclamation. © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [Zanaga et al., ESA WorldCover 10 m 2021 v200](https://doi.org/10.5281/zenodo.7254221).
- [world.bin](world.bin) stores a 513 × 513 row-major grid of signed little-endian metres. [Copernicus DEM GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) surface elevations are resampled and smoothed to reduce building spikes. The map controls water elevation and the game flattens runways. Attribution for the modified elevations follows the provider's notice.

  > produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

  > The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.

  When sharing these elevation data or modifications, keep both notices and pass on the obligations in [Article 6 of the Copernicus WorldDEM-30 licence](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf) to subsequent users. Do not imply endorsement by the providers.

## Highway geometry

[Motorways](../deck/motorways.bin) uses the same Geofabrik source and ODbL terms as the regional road graph. The sample covers 1,161 mapped ways including 701 ramp and connector ways in the coastal corridor south of Downtown. The 460.7 km total counts each carriageway separately. It excludes the centre of the city and does not represent the length of distinct highways.

[The generator](motorways.py) uses mapped bridge levels and road connections. Each level is approximated at 7.2 m above the previous one, with slopes carried through way boundaries. Heights return to grade at the edge of the selected network. The vehicle and the rendered decks read the same cross sections. Widths, concrete piers, path clearances, taper geometry, overhead signs and their destinations are gameplay approximations. Interchange 5 is near the American University in Dubai, as shown in [Dubai RTA's project description](https://www.rta.ae/wps/portal/rta/ae/home/news-and-media/AllProjects/ongoing-project-details/bridge-leading-to-dubai-harbour-entry-and-exit-points?projid=Bridge-Leading-to-Dubai-Harbour-Entry-and-Exit-Points). No additional proposed roads are inferred from that project.

## Rebuilding

Run from the repository root. The raster tool fetches the required public data ranges and caches the cropped composites. The regional clip and intermediate files remain outside the repository.

```sh
cache="${TMPDIR:-/tmp}/dubai-region"
mkdir -p "$cache"
curl -fLsS -o "$cache/gcc.osm.pbf" https://download.geofabrik.de/asia/gcc-states/gcc-states-261212.osm.pbf
uv run scene/dubai/region/extract.py "$cache/gcc.osm.pbf" "$cache"
uv run scene/dubai/region/build.py "$cache"
uv run scene/dubai/region/motorways.py "$cache"
uv run scene/dubai/region/raster.py "$cache"
uv run scene/dubai/region/check.py
```

The pinned PBF has MD5 `8ae68a08e0189c1742bb516681bcdc93`. Geofabrik rotates snapshots. If a newer extract is used, recheck station and relation IDs, runway dimensions, and road access before publishing. The check reads the distributed files and traverses the directed graph from the Downtown start and in reverse.

After changing the graph, verify the atlas launch points in [motorways.js](../deck/motorways.js) and run `bun test scene/dubai/motorways.test.mjs`. Start `./play-city dubai --refresh` and run `bun scene/dubai/check-highways.mjs` in another shell. Set `SHOTS` to save screenshots or `DUBAI_URL` to check a separate build.
