# Calgary Drive

The detailed district covers 2.92 km east to west and 2.37 km north to south. Start on Centre Street in Chinatown and drive south toward the red crown of Calgary Tower. Press **M** to find the city races. The Tower Dash turns left onto 9 Avenue and ends beside Studio Bell. Follow the Bow runs along Riverfront Avenue toward the Peace Bridge. The bridge has a pedestrian crossing.

## Downtown survey

The street network, paths, bridges, building footprints, parks and riverbanks in `calgary.json` come from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via [BBBike Calgary](https://download.bbbike.org/osm/bbbike/Calgary/) on 12 December 2026. The derived database is distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Contains information licensed under the [Open Government Licence – City of Calgary](https://data.calgary.ca/stories/s/Open-Calgary-Terms-of-Use/u45n-7awa). The [City of Calgary 3D Buildings geodatabase](https://data.calgary.ca/Base-Maps/3D-Buildings-Citywide/cchr-krqg) supplies roof planes from aerial LiDAR captured in 2018 with partial updates in 2020. The extractor transforms the 3TM geometry into local metres and measures each roof above its building’s minimum ground elevation. It intersects roof plates with street-map footprints to generate stepped towers. Where coverage is missing or incomplete, the builder uses mapped heights, storey counts or area estimates. Distinctive landmarks use separate meshes.

The street surface is level within the district. The rail underpasses connecting downtown to the Beltline are represented at street level. The lower deck of the Centre Street Bridge is omitted. Façades, shop windows, lighting and road widths are approximations. These game routes do not describe current real-world driving restrictions.

## Rebuild

The checked-in survey is sufficient to play. To regenerate it, use the following commands from the repository root. The online street extract changes over time. Recheck race gates and landmark IDs after updating it.

```sh
cache="${TMPDIR:-/tmp}/calgary-survey"
mkdir -p "$cache"
curl -fLsS -o "$cache/Calgary.osm.pbf" https://download.bbbike.org/osm/bbbike/Calgary/Calgary.osm.pbf
curl -fLsS -o "$cache/Buildings_3D.gdb.zip" 'https://data.calgary.ca/api/views/cchr-krqg/files/33eaa584-0e5f-4c70-a093-b222d3077a2f?download=true&filename=Buildings_3D.gdb.zip'
unzip -q "$cache/Buildings_3D.gdb.zip" -d "$cache"
uv run scene/calgary/collect.py "$cache/Calgary.osm.pbf" "$cache/Buildings_3D.gdb"
bun test scene/calgary/courses.test.mjs
./play-city calgary --rebuild
```

| Source | SHA-256 of this snapshot |
| --- | --- |
| Calgary.osm.pbf | `4051fc7d5cc1c06f2e7b5686f924b51bac489a103565f97a15fef713da13f026` |
| Buildings_3D.gdb.zip | `74dbc282f80cbac347846f6db80520ce6ca6b6a906335b00a03ef58b94380e01` |
