# Globe coastlines

Made with [Natural Earth](https://www.naturalearthdata.com/), using the 1:110 million [land](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_land.geojson) and [lake](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_lakes.geojson) layers from v5.1.2. Natural Earth publishes these vectors in the [public domain](https://www.naturalearthdata.com/about/terms-of-use/).

Run `uv run hosting/ocs/world/land-data/build.py` from the repository root to regenerate `earth.json`. The generator verifies both source files, softens the coastlines, cuts out lakes and triangulates small patches. Coordinates are longitude and latitude in hundredths of a degree. Triangle and coastline indices share vertices across the date line. Only the generated geometry is bundled for the browser.
