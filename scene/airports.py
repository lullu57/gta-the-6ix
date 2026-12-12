# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.2.0","shapely>=2.1,<3"]
# ///
"""extract both airport sites from the same bbbike toronto snapshot as downtown."""

import json
import sys
from pathlib import Path

import osmium
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

root = Path(__file__).resolve().parents[1]
out = root / "deck" / "airports.json"


def local(n):
    return [
        round((43.6407061 - n.lat) * 111100, 1),
        round((-79.3915229 - n.lon) * 80500, 1),
    ]


def extract(path):
    items = osmium.FileProcessor(path, osmium.osm.NODE | osmium.osm.WAY).with_locations(
        "flex_mem"
    )
    for item in items:
        if item.is_node():
            if "aeroway" not in item.tags:
                continue
            p = item
        elif item.is_way() and item.nodes:
            p = item.nodes[0]
        else:
            continue
        x, z = local(p)
        if not (
            440 < x < 2300
            and -1050 < z < 1700
            or -7200 < x < -650
            and 15400 < z < 22600
        ):
            continue
        if item.id in (
            101897257,
            31536142,
            713065620,
            143179007,
            4929263,
            659684390,
        ) or any(
            k in item.tags
            for k in ("aeroway", "building", "tower:type", "man_made", "building:part")
        ):
            yield (
                item.id,
                (
                    dict(item.tags),
                    [local(n) for n in item.nodes] if item.is_way() else [[x, z]],
                ),
            )


def ring(p):
    return [[round(x, 1), round(z, 1)] for x, z in p.exterior.coords]


def airport(code, ways):
    pearson = code == "YYZ"

    # bishop's boundary consists of three joined outer ways. terminal 3 has two wings.
    def points(i):
        return ways[i][1]

    outline = (
        points(148396221)
        if pearson
        else points(101897257) + points(713065620)[1:] + points(31536142)[::-1][1:]
    )
    area = Polygon(outline).buffer(0)
    assert area.area > 500000
    runways = {}
    buildings = []
    aprons = []
    gates = []
    taxiways = []
    bridges = []
    parking = []
    tower = None
    for t, p in ways.values():
        if not area.covers(Point(p[0])):
            continue
        name = t.get("ref", t.get("name", ""))
        a = t.get("aeroway")
        line = {"name": name, "points": p}
        if a == "runway":
            runways.setdefault(name, []).extend(p)
        elif a in ("taxiway", "taxilane"):
            taxiways.append(
                dict(**line, width=float(t.get("width", 23 if pearson else 15)))
            )
        elif a == "apron" and len(p) >= 3:
            aprons.append(p)
        elif a == "jet_bridge":
            bridges.append(line)
        elif a == "gate":
            gates.append({"name": name, "x": p[0][0], "z": p[0][1]})
        elif a == "parking_position":
            parking.append(line)
        elif t.get("tower:type") == "aircraft_control" and len(p) >= 3:
            tower = list(Polygon(p).centroid.coords[0])
        elif (
            (t.get("building") or a in ("terminal", "hangar"))
            and len(p) > 3
            and p[0] == p[-1]
        ):
            h = (
                float(t["height"].split()[0])
                if "height" in t
                else int(t.get("building:levels", 0)) * 3.7
            )
            if not h:
                h = 27 if a == "terminal" else 18 if a == "hangar" else 10
            buildings.append(
                {
                    "points": p,
                    "name": t.get("name", ""),
                    "height": h,
                    "kind": a or t.get("building"),
                }
            )
    if pearson:
        terminal3 = unary_union(
            [Polygon(points(i)).buffer(0) for i in (4929263, 659684390)]
        )
        for part in getattr(terminal3, "geoms", [terminal3]):
            buildings.append(
                {
                    "name": "Terminal 3",
                    "points": ring(part),
                    "height": 23,
                    "kind": "terminal",
                }
            )
    else:
        buildings.append(
            {
                "name": "Billy Bishop Airport Terminal",
                "points": points(143179007),
                "height": 14,
                "kind": "terminal",
            }
        )
    strips = []
    for name in (
        ["05/23", "06L/24R", "06R/24L", "15L/33R", "15R/33L"]
        if pearson
        else ["08/26", "06/24"]
    ):
        # align the endpoints with the first runway designator regardless of way direction.
        ordered = sorted(
            runways[name], key=lambda p: p[0] if name.startswith("15") else -p[1]
        )
        width = 60.96 if pearson else 45 if name.startswith("08") else 30
        strips.append(
            {"name": name, "width": width, "points": [ordered[0], ordered[-1]]}
        )
    assert tower
    print(
        code,
        len(buildings),
        "buildings",
        len(taxiways),
        "taxiways",
        len(parking),
        "stands",
        tower,
    )
    return {
        "code": code,
        "outline": outline,
        "runways": strips,
        "taxiways": taxiways,
        "buildings": buildings,
        "aprons": aprons,
        "gates": gates,
        "tower": tower,
        "bridges": bridges,
        "parking": parking,
    }


if __name__ == "__main__":
    ways = dict(extract(sys.argv[1]))
    out.write_text(
        json.dumps(
            [airport(code, ways) for code in ("YTZ", "YYZ")], separators=(",", ":")
        )
    )
