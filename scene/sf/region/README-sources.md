# San Francisco Bay Area regional survey

The game covers a 40.96 km square. Its local origin is 37.794° N, 122.397° W. X increases southward at 111,000 metres per degree and Z increases westward at 88,080 metres per degree. The game shares its ground samples between flight, driving and rendering. The detailed waterfront district and runway surfaces are levelled. Grade profiles, highway approaches, tunnels and rail service are simulations. Outlying buildings are sampled and simplified. This is a game map with no live road restrictions or real-world navigation support.

- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via [Geofabrik Northern California](https://download.geofabrik.de/north-america/us/california/norcal.html), 12 December 2026. The derived databases world.json.gz and bridges.bin are distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Roads retain shared vertices and directed travel. Stops, surface tracks and BART route alignments come from mapped rail features. Timetables are simulated.
- The [USGS 3D Elevation Program](https://www.usgs.gov/3d-elevation-program/about-3dep-products-services) supplies the public domain 1/3 arc-second bare-earth elevation model, resampled at 40 m intervals in a 1025 × 1025 signed little-endian metre grid. Terrain and road surfaces are approximate.
- [ESA WorldCover project 2021](https://esa-worldcover.org/en/data-access). Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. The 4096 × 4096 texture is a contrast-adjusted Sentinel-2 RGBNIR composite with recoloured water under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [Zanaga et al. 2022](https://doi.org/10.5281/zenodo.7254221).
- The [OurAirports runway table](https://ourairports.com/data/) supplies public domain runway endpoints for SFO and OAK.
- Structural references include [Golden Gate Bridge design statistics](https://www.goldengate.org/bridge/history-research/statistics-data/design-construction-stats/) and the [Metropolitan Transportation Commission Bay Bridge profile](https://mtc.ca.gov/operations/programs-projects/bridges/san-francisco-oakland-bay-bridge). The game uses approximate road heights and simplified tower, cable and ramp geometry.

In Russian Hill, Pacific Heights, Potrero Hill and Alamo Square, the map builder aligns simplified residential façades with nearby streets using the same OpenStreetMap building outlines. The survey controls position and scale. Bay windows, trim, paint, gardens and the lights behind the windows are artistic approximations. The seven homes on Steiner Street use [San Francisco Travel's Painted Ladies reference](https://www.sftravel.com/things-to-do/attractions/iconic-sf/painted-ladies) and [this view from Alamo Square](https://commons.wikimedia.org/wiki/File:Painted_ladies.San_Francisco._%2814781201051%29.jpg) as visual guides. The brick road and gardens follow the [Lombard Street switchbacks](https://www.komoot.com/highlight/88488). The downhill starts include [Filbert Street](https://www.lonelyplanet.com/points-of-interest/filbert-street-hill/1566334). No reference photos are bundled with the game.

In downtown Oakland and Berkeley, OpenStreetMap supplies the building outlines, streets, footpaths, parks, trees and Lake Merritt shoreline. The game fits simplified buildings to the street grid, with illustrative shop names and signs. The campus models follow the [UC Berkeley campus map](https://www.berkeley.edu/map-pdf/campusmap.pdf), [Sather Gate photographs](https://newsarchive.berkeley.edu/news/media/releases/2008/10/06_sathergate.shtml) and [Campanile visitor guide](https://visit.berkeley.edu/campus-attractions/campanile). Oakland references include [City Hall and its plaza](https://www.spur.org/news/2022-10-25/oaklands-measure-x-puts-forth-spur-ideas-government-reform), [Fox Theater](https://www.anotherplanetevents.com/fox-theater-oakland) and [Lake Merritt’s Necklace of Lights](https://www.lakemerritt.org/necklace-of-lights.html). The game spaces the lamp standards around the simplified shore.

From the repository root, use an external cache for source data. The pinned extract has MD5 639cd6a826443f46411e768a179a8a1c. Recheck the courses and rail relation IDs when changing snapshots.

```sh
cache="${TMPDIR:-/tmp}/sf-bay"
mkdir -p "$cache"
curl -fLsS -o "$cache/bay.osm.pbf" https://download.geofabrik.de/north-america/us/california/norcal/norcal-261212.osm.pbf
curl -fLsS -o "$cache/n38w123.tif" https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/n38w123/USGS_13_n38w123.tif
curl -fLsS -o "$cache/N37W123.tif" https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/N37/ESA_WorldCover_10m_2021_v200_N37W123_S2RGBNIR.tif
curl -fLsS -o "$cache/runways.csv" https://davidmegginson.github.io/ourairports-data/runways.csv
uv run scene/sf/region/extract.py "$cache/bay.osm.pbf" "$cache"
uv run scene/sf/region/east_bay_paths.py "$cache"
uv run scene/sf/region/raster.py "$cache"
uv run scene/sf/region/build.py "$cache"
./play-city sf --refresh --build-only
```
