# Calgary terrain and the Canadian Rockies

Both the Calgary ground grid and the distant mountain mesh use the [Copernicus GLO-30 digital elevation model](https://registry.opendata.aws/copernicus-dem/). The [required credit for modified data](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) applies to both files.

Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

The 1025 by 1025 city grid uses 48 m spacing. Heights are relative to a 1,040 m local reference. The builder filters roof and canopy spikes, levels the downtown core and runways and softens the transitions. Both driving and flight use the resulting surface. This is approximate game terrain.

The separate 1041 by 993 grid spans 208 km north to south and reaches from 68 km east of downtown to 180 km west. At the horizon, the renderer keeps ridge crests, enhances vertical relief for a wide field of view and simulates snow cover, lighting and haze. View direction and parallax use the camera position. The first 49 km of ground imagery use 12 m pixels. A second 200 km wide composite covers the surrounding valleys. The mountains beyond the playable map are scenery.

Both 4096 by 4096 ground textures contain modified Copernicus Sentinel data (2021) processed by the [ESA WorldCover consortium](https://esa-worldcover.org/en/data-access) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The urban and foothill maps use a resampled and colour-adjusted Sentinel-2 RGBNIR composite with enhanced vegetation and water. See [Zanaga et al. 2022](https://doi.org/10.5281/zenodo.7254221).

Run `uv run scene/calgary/region/raster.py /path/to/cache` from the project root to regenerate the four assets. Raw elevation tiles and cropped Sentinel data remain in the external cache.
