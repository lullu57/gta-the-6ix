# Globe coastlines

The [Open City Streets globe](../globe.js) draws its land and water from [earth.json](earth.json) through [land.js](../land.js). For colors and materials, edit the rendering code and [restage the hub](../../README.md#try-a-first-change). To change the geometry, edit [build.py](build.py) and regenerate the data. The [playable city maps](../../../../scene/editions/README.md) use separate sources.

Made with [Natural Earth](https://www.naturalearthdata.com/), using the 1:110 million [land](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_land.geojson) and [lake](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_lakes.geojson) layers from v5.1.2. Natural Earth publishes these vectors in the [public domain](https://www.naturalearthdata.com/about/terms-of-use/).

Run `uv run hosting/ocs/world/land-data/build.py` from the repository root to regenerate `earth.json`. The generator verifies both source files, softens the coastlines, cuts out lakes and triangulates small patches. Coordinates are longitude and latitude in hundredths of a degree. Triangle and coastline indices share vertices across the date line. Only the generated geometry is bundled for the browser.

After regenerating the geometry, follow the [globe checks](../../README.md#check-your-change). Rotate through all six stops and check the coastlines in daylight and at night.
