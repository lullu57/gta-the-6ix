# Midtown Manhattan

The district covers a 2.72 km north-south by 2.60 km east-west rectangle around Times Square. World coordinates are metres south and west of 40.7579, -73.9855. The source file and Blender use east for the second horizontal axis. The exporter reverses that sign for the simulation, routes, map and collision geometry.

## Map source

[OpenStreetMap contributors](https://www.openstreetmap.org/copyright) supply the map data under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The derived database in [midtown.json](midtown.json) is available under the same license. This snapshot uses the December 5, 2026 [BBBike New York extract](https://download.bbbike.org/osm/bbbike/NewYork/) with SHA-256 `6c64a1724a6e452b1b9b30bce9f43f22a96a439a03b9cb3e07d2e131e4ac3196`. No tile service or API key is required.

To update the extract, run `uv run scene/nyc/collect.py /path/to/NewYork.osm.pbf` from the project root. The normal build uses the checked-in snapshot. When refreshing it, check the landmark identifiers, start positions and event paths against the rebuilt streets before publishing.

The extract includes a 320 m buffer for the skyline. The playable area intersects 5,874 source building outlines. The exporter trims buildings away from drivable space and writes 5,823 building shapes to the collision map. Building and part tags supply most heights. Remaining heights use storeys or estimates. The 116.6 km of street centerlines count divided carriageways separately. Street widths use lane counts, and the ground is flat. Pavement details, interiors behind glass, custom landmarks and billboards are artistic reconstructions.
