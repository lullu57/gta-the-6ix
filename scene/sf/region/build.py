# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0"]
# ///
"""assemble bay area roads, trips, terrain-aware blocks and airport access."""

import csv
import gzip
import json
import sys
from itertools import pairwise
from math import atan2, cos, dist, pi, sin
from pathlib import Path

from coordinates import BOUNDS, CORE, local
from shapely import LineString, box, get_parts

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from editions.network import connected, flat, number, road_segments

OUTPUT = Path(__file__).parent
PLACES = {
    "Ferry Building": (37.7954, -122.3942),
    "Golden Gate Bridge": (37.8106, -122.4768),
    "Bay Bridge": (37.7897, -122.3784),
    "Treasure Island": (37.8181, -122.3728),
    "Yerba Buena Island": (37.8105, -122.3642),
    "Berkeley": (37.8704, -122.2680),
    "UC Berkeley": (37.8691, -122.2591),
    "Berkeley Marina": (37.8659, -122.3130),
    "Oakland": (37.8052, -122.2727),
    "Jack London Square": (37.7957, -122.2776),
    "Emeryville": (37.8397, -122.2907),
    "Alameda": (37.7647, -122.2426),
    "Lombard Street": (37.8021, -122.4196),
    "Twin Peaks": (37.7545, -122.4473),
    "Coit Tower": (37.8023, -122.4058),
    "Fisherman's Wharf": (37.8076, -122.4165),
    "Pier 39": (37.8084, -122.4106),
    "Palace of Fine Arts": (37.8031, -122.4483),
    "Presidio": (37.801, -122.457),
    "Baker Beach": (37.7938, -122.4837),
    "Sausalito": (37.8566, -122.4797),
    "Marin Headlands": (37.8273, -122.4997),
    "Tiburon": (37.8733, -122.4558),
    "Golden Gate Park": (37.7698, -122.4775),
    "Ocean Beach": (37.7631, -122.5098),
    "Painted Ladies": (37.7763, -122.4327),
    "Mission Dolores": (37.7646, -122.4266),
    "Castro": (37.7625, -122.435),
    "Chinatown": (37.7955, -122.406),
    "Nob Hill": (37.792, -122.413),
    "Oracle Park": (37.7784, -122.3903),
    "Chase Center": (37.768, -122.3899),
    "San Francisco International": (37.615, -122.3887),
    "Oakland International": (37.7124, -122.2148),
}
TARGETS = {key: local(*p) for key, p in PLACES.items()}
SITES = {
    "SFO": ("San Francisco International", ["10L", "10R", "1L", "1R"]),
    "OAK": ("Oakland International", ["12", "10L", "10R", "15"]),
}


def airports(cache, places):
    # use the bay-facing departure direction for the initial runway.
    with (cache / "runways.csv").open() as f:
        rows = list(csv.reader(f))
    result = []
    for code, (name, refs) in SITES.items():
        strips = []
        for ref in refs:
            row = next(
                r
                for r in rows
                if r[2] == "K" + code and r[8].lstrip("0") == ref and r[7] == "0"
            )
            a, b = (local(float(row[k]), float(row[k + 1])) for k in (9, 15))
            strips.append([ref, row[14], *a, *b, round(float(row[4]) * 0.3048, 1)])
        result.append(
            {
                "id": code,
                "name": name,
                "runways": strips,
                "access": next(p[1:] for p in places if p[0] == name),
            }
        )
    return result


def block(t, points):
    if (
        len(points) < 4
        or points[0] != points[-1]
        or t["building"] in ("roof", "bridge", "no")
        or t.get("location") == "underground"
    ):
        return
    a, b = max(pairwise(points), key=lambda pair: dist(*pair))
    angle = atan2(b[1] - a[1], b[0] - a[0]) % pi
    c, s = cos(angle), sin(angle)
    us, vs = zip(*((x * c + z * s, z * c - x * s) for x, z in points))
    w, d = max(us) - min(us), max(vs) - min(vs)
    if min(w, d) < 3.5 or max(w, d) > 410:
        return
    u, v = (min(us) + max(us)) / 2, (min(vs) + max(vs)) / 2
    x, z = round(u * c - v * s, 1), round(u * s + v * c, 1)
    n, e, bottom, west = BOUNDS
    if not (n <= x <= bottom and e <= z <= west):
        return
    n, e, bottom, west = CORE
    if n <= x <= bottom and e <= z <= west:
        return
    h = number(t, "height")
    if "ft" in t.get("height", "") or "'" in t.get("height", ""):
        h *= 0.3048
    h = (
        h
        or 3.2 * number(t, "building:levels")
        or (7.5 if w * d < 240 else 10 if w * d < 700 else 14)
    )
    # keep a denser sample in the city, on the islands and near the east bay centres.
    density = (
        28
        if (
            -3200 < x < 5100
            and -1100 < z < 6000
            or -4800 < x < 3500
            and -4100 < z < -1100
        )
        else 48
        if (-10500 < x < 2500 and -13800 < z < -8500)
        else 83
    )
    return (int(x // density), int(z // density), density), [
        x,
        z,
        round(w * 0.86, 1),
        round(d * 0.86, 1),
        round(min(h, 330), 1),
        round(angle, 4),
    ]


def assemble(cache):
    streets = []
    blocks = {}
    rails = {}
    for row in (cache / "features.jsonl").open():
        i, t, path = json.loads(row)
        if "highway" in t:
            if t.get("name"):
                t["name:en"] = t.get("name:en", t["name"])
            if (
                t.get("highway") == "motorway"
                and t.get("ref") == "I 80"
                and -3200 < path[0][0] < 880
                and -6550 < path[0][1] < -480
            ):
                t["name:en"] = "Bay Bridge"
            streets.extend(road_segments(t, path, BOUNDS, TARGETS))
        if "railway" in t:
            rails[i] = [t, path]
        if "building" in t and (item := block(t, path)):
            key, b = item
            if b[4] > 32:
                key = i
            old = blocks.get(key)
            if not old or b[2] * b[3] * b[4] > old[2] * old[3] * old[4]:
                blocks[key] = b
    print("raw roads, blocks", len(streets), len(blocks), flush=True)
    streets, places = connected(streets, (44.5, -423.6), TARGETS)
    print("connected", len(streets), flush=True)
    records = {
        "bounds": BOUNDS,
        "roads": streets,
        "buildings": list(blocks.values()),
        "airports": airports(cache, places),
        "places": places,
    }
    (cache / "roads.json").write_text(json.dumps(records, separators=(",", ":")))
    (cache / "rails.json").write_text(json.dumps(rails, separators=(",", ":")))


def services(cache):
    lines = {
        2827683: "BART Yellow",
        2851510: "BART Orange",
        2851612: "BART Red",
        2851725: "BART Blue",
        2851726: "BART Green",
        2007933: "F tram • Market & Wharves",
        2852264: "California cable tram",
        1959009: "Powell-Hyde cable tram",
        1959010: "Powell-Mason cable tram",
    }
    relations = json.loads((cache / "metro.json").read_text())
    rails = json.loads((cache / "rails.json").read_text())
    routes = []
    elevated = {}
    tracks = []
    for key, name in lines.items():
        attrs, ids = relations[str(key)]
        spans = []
        for ident in ids:
            way = rails.get(str(ident))
            if not way:
                continue
            tags, pts = way
            if tags.get("bridge", "no") != "no":
                elevated[ident] = flat(pts)
            if not spans or spans[-1][-1] not in (pts[0], pts[-1]):
                if spans and spans[-1][0] in (pts[0], pts[-1]):
                    spans[-1].reverse()
                else:
                    spans.append(pts.copy())
                    continue
            spans[-1].extend(pts[1:] if pts[0] == spans[-1][-1] else pts[-2::-1])
        fragments = [
            part
            for span in spans
            for part in get_parts(LineString(span).intersection(box(*BOUNDS)))
            if part.geom_type == "LineString"
        ]
        if not fragments:
            continue
        chosen = max(fragments, key=lambda s: s.length)
        print(name, len(spans), round(chosen.length), flush=True)
        if chosen.length < 900:
            continue
        tracks.append(chosen)
        routes.append(
            [
                name,
                attrs.get("colour", "#963e23"),
                flat(
                    [(round(x, 1), round(y, 1)) for x, y in chosen.simplify(1.1).coords]
                ),
            ]
        )
    stations = []
    from shapely import Point

    for name, x, z in json.loads((cache / "stations.json").read_text()):
        if any(line.dwithin(Point(x, z), 68) for line in tracks) and not any(
            name == label and dist([x, z], [a, b]) < 180 for label, a, b in stations
        ):
            stations.append([name, x, z])
    return {
        "transit": routes,
        "stations": stations,
        "elevated": list(elevated.values()),
    }


def pack(cache):
    from bridges import clear_approaches, export
    from east_bay import add_east_bay
    from hills import add_hills

    records = json.loads((cache / "roads.json").read_text())
    records.update(services(cache))
    records["flyovers"] = [
        ["Alcatraz Island", *local(37.8267, -122.423)],
        ["Angel Island", *local(37.86, -122.4326)],
    ]
    # long motorway ways lack intersections mid-span. keep atlas pins on the road.
    pins = {
        "Golden Gate Bridge": [-1636, 7008],
        "Golden Gate south": [-3436, 7240],
        "Bay Bridge": [563, -815],
        "Bay Bridge west": [-3050, -5650],
        # start on the straight approach to the beach parking area.
        "Baker Beach": [316.7, 7607.9],
    }
    records["places"] = [[key, *value] for key, value in pins.items()] + [
        row for row in records["places"] if row[0] not in pins
    ]
    crossings = export(records["roads"])
    records["buildings"] = list(clear_approaches(records["buildings"], crossings))
    add_hills(cache, records)
    add_east_bay(cache, records, block)
    raw = json.dumps(
        records, separators=(",", ":"), ensure_ascii=False, allow_nan=False
    ).encode()
    (OUTPUT / "world.json.gz").write_bytes(gzip.compress(raw, compresslevel=7, mtime=0))


if __name__ == "__main__":
    cache = Path(sys.argv[1])
    if "--pack" not in sys.argv:
        assemble(cache)
    pack(cache)
