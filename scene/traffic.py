"""extract motor vehicle volumes from toronto's latest intersection counts."""

import csv
import io
import json
import sys
from pathlib import Path
from urllib.request import urlopen

from area import BOUNDS

resource = "https://ckan0.cf.opendata.inter.prod-toronto.ca/datastore/dump/6afa3b1f-f6a5-4235-8bd6-7568411c19f4"
source = (
    Path(sys.argv[1]).read_bytes()
    if len(sys.argv) > 1
    else urlopen(resource, timeout=60).read()
)
north, west, south, east = BOUNDS
sites = []
for row in csv.DictReader(io.StringIO(source.decode("utf-8-sig"))):
    if not all(
        row[key]
        for key in ["latitude", "longitude", "total_vehicle", "latest_count_date"]
    ):
        continue
    x = round((43.6407061 - float(row["latitude"])) * 111100)
    z = round((-79.3915229 - float(row["longitude"])) * 80500)
    if not (north <= x <= south and west <= -z <= east):
        continue
    year = int(row["latest_count_date"][:4])
    hours = {"8R": 8, "8S": 8, "14": 14}[row["count_duration"]]
    # peak totals cover one hour. do not divide them by the full survey length.
    rate = round(int(row["total_vehicle"]) / hours)
    if year >= 2010:
        sites.append(
            [
                x,
                z,
                year,
                rate,
                int(row["am_peak_vehicle"] or rate),
                int(row["pm_peak_vehicle"] or rate),
            ]
        )
if len(sites) < 200:
    raise ValueError("unexpected intersection coverage")
data = {
    "source": "Contains information licensed under the Open Government Licence - Toronto.",
    "url": "https://open.toronto.ca/dataset/traffic-volumes-at-intersections-for-all-modes/",
    "sites": sorted(sites),
}
Path(__file__).resolve().parents[1].joinpath("deck/traffic.json").write_text(
    json.dumps(data, separators=(",", ":")) + "\n"
)
print(len(sites), "intersection surveys")
