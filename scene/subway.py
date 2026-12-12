# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.2.0", "shapely==2.2.0"]
# ///
"""bake downtown line 1 positions, spacing and public entrance signs.

uv run scene/subway.py opendata_ttc_schedules.zip Toronto.osm.pbf
"""

import csv
import io
import json
import math
import sys
from pathlib import Path
from zipfile import ZipFile

import osmium
from shapely import LineString, Point, Polygon, STRtree

root = Path(__file__).resolve().parents[1] / "deck"
district = json.loads((root / "district.json").read_text())
north, east, south, west = district["bounds"]


def local(lat, lon):
    return round((43.6407061 - float(lat)) * 111100, 2), round(
        (-79.3915229 - float(lon)) * 80500, 2
    )


def inside(x, z):
    return north <= x <= south and east <= z <= west


def line_one(feed):
    def records(name):
        return csv.DictReader(
            io.TextIOWrapper(feed.open(name + ".txt"), encoding="utf-8-sig")
        )

    stops = {}
    for row in records("stops"):
        x, z = local(row["stop_lat"], row["stop_lon"])
        if inside(x, z) and " Station - " in row["stop_name"]:
            name = row["stop_name"].split(" Station - ")[0]
            stops[row["stop_id"]] = (name, x, z)
    trips = {
        t["trip_id"]: []
        for t in records("trips")
        if t["route_id"] == "1" and "Finch" in t["trip_headsign"]
    }
    # some scheduled trips only run parts of the line. select a through service.
    with io.TextIOWrapper(feed.open("stop_times.txt"), encoding="utf-8-sig") as times:
        rows = csv.reader(times)
        header = next(rows)
        trip, stop, dist = (
            header.index(key) for key in ("trip_id", "stop_id", "shape_dist_traveled")
        )
        for r in rows:
            if r[trip] in trips and r[stop] in stops and r[dist]:
                trips[r[trip]].append((round(float(r[dist]) * 1000), *stops[r[stop]]))
    service = sorted(max(trips.values(), key=len))
    assert len(service) >= 14, "through trip missing from gtfs"
    return [
        {"name": name, "x": x, "z": z, "distance": d - service[0][0], "entrances": []}
        for d, name, x, z in service
    ]


def entrances(stations, path):
    roads = [LineString(r["points"]) for r in district["roads"]]
    blocked = [
        r.buffer(info["width"] / 2 + 1.1) for r, info in zip(roads, district["roads"])
    ]
    blocked.extend(
        Polygon(p).buffer(0.95) for p in district["buildings"] + district["water"]
    )
    blocked.extend(
        Point(x, z).buffer(radius + 0.95) for x, z, radius in district["obstacles"]
    )
    forbidden = STRtree(blocked)
    road_index = STRtree(roads)
    markers = []
    candidates = osmium.FileProcessor(path, osmium.osm.NODE).with_filter(
        osmium.filter.TagFilter(("railway", "subway_entrance"))
    )
    for node in candidates:
        if node.tags.get("access") in ("private", "no") or "PATH" in node.tags.get(
            "name", ""
        ):
            continue
        u, v = local(node.location.lat, node.location.lon)
        if not inside(u, v):
            continue
        station = min(stations, key=lambda s: math.hypot(u - s["x"], v - s["z"]))
        if math.hypot(u - station["x"], v - station["z"]) > 167:
            continue
        # the source often places the stair at a facade. offset the totem to
        # the nearest clear frontage, preserving the surveyed entrance for proximity.
        for step in range(17):
            count = max(1, step * 6)
            found = False
            for k in range(count):
                a = math.tau * k / count
                x = round(u + 0.75 * step * math.cos(a), 2)
                z = round(v + 0.75 * step * math.sin(a), 2)
                pt = Point(x, z)
                if not inside(x, z) or len(forbidden.query(pt, predicate="intersects")):
                    continue
                if any(pt.distance(p) < 16 for p in markers):
                    continue
                road = roads[road_index.nearest(pt)]
                if road.distance(pt) > 24:
                    continue
                target = road.interpolate(road.project(pt))
                yaw = round(math.atan2(target.x - x, target.y - z), 4)
                station["entrances"].append([u, v, x, z, yaw])
                markers.append(pt)
                found = True
                break
            if found:
                break


with ZipFile(sys.argv[1]) as feed:
    stations = line_one(feed)
entrances(stations, sys.argv[2])
for s in stations:
    print(s["name"], s["distance"], s["x"], s["z"], len(s["entrances"]))
data = {
    "source": "Contains information licensed under the Open Government Licence - Toronto. Entrance positions © OpenStreetMap contributors, ODbL 1.0.",
    "schedule": "https://open.toronto.ca/dataset/ttc-routes-and-schedules/",
    "stations": stations,
}
(root / "subway.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
