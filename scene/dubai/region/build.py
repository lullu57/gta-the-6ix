# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0"]
# ///
"""assemble the regional navigation graph and low detail flight geometry."""

import gzip
import json
import re
import sys
from collections import defaultdict
from itertools import pairwise
from math import atan2, cos, dist, hypot, pi, sin
from pathlib import Path

from coordinates import BOUNDS
from shapely import LineString, Point

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from editions.network import connected, flat, number, road_segments

# all destinations snap to round-trip nodes on the public road network.
LANDMARKS = {
    "Burj Khalifa": (-245, 26),
    "Dubai Mall": (-310, -194),
    "Dubai Opera": (210, 462),
    "Business Bay": (1251, 59),
    "Dubai Canal": (1448, 612),
    "Dubai Frame": (-4215, -2790),
    "Dubai Creek": (-6740, -2550),
    "Al Fahidi": (-7332, -2320),
    "Deira Gold Souk": (-8260, -2308),
    "Port Rashid": (-6640, -180),
    "Dubai Festival City": (-3310, -7600),
    "Dubai International": (-5266, -8663),
    "Jumeirah Beach": (456, 3991),
    "Burj Al Arab": (6192, 8960),
    "Mall of the Emirates": (8575, 7290),
    "Palm Jumeirah": (9128, 13628),
    "Atlantis, The Palm": (7397, 15812),
    "Dubai Marina": (13052, 13713),
    "Bluewaters Island": (14226, 15810),
    "Jebel Ali Port": (23018, 23030),
    "Expo City Dubai": (25914, 12989),
    "Al Maktoum International": (34770, 11560),
    "Global Village": (13728, -3142),
    "Dubai Autodrome": (16624, 3591),
    "Desert Road": (27812, -22250),
}
# near the passenger entrances of dxb terminal 3 and dwc.
SITES = {
    "DXB": ("Dubai International", ("12L/30R", "12R/30L")),
    "DWC": ("Al Maktoum International", ("12/30", "13/31")),
}
LINES = {
    420297: ("Red Line · Expo City", "#ea3643"),
    12820285: ("Red Line · UAE Exchange", "#ea3643"),
    2767663: ("Green Line", "#38af62"),
    7825237: ("Palm Monorail", "#318bd6"),
    7826083: ("Dubai Tram", "#ffab30"),
}
N, E, S, W = BOUNDS


def inside(pt):
    return N <= pt[0] <= S and E <= pt[1] <= W


def block(tags, points):
    if (
        len(points) < 4
        or points[0] != points[-1]
        or tags.get("building") in ("roof", "bridge", "no")
        or tags.get("location") == "underground"
    ):
        return
    a, b = max(pairwise(points), key=lambda q: dist(*q))
    angle = atan2(b[1] - a[1], b[0] - a[0]) % pi
    c, s = cos(angle), sin(angle)
    xs, zs = zip(*((x * c + z * s, z * c - x * s) for x, z in points))
    width, depth = max(xs) - min(xs), max(zs) - min(zs)
    if min(width, depth) < 3.5 or max(width, depth) > 570:
        return
    area = width * depth
    height = number(tags, "height") or number(tags, "building:levels") * 3.4
    if area < 530 and height < 13:
        return
    u, v = (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2
    x, z = u * c - v * s, u * s + v * c
    if not inside((x, z)) or -1450 < x < 1910 and -1530 < z < 1930:
        return
    if not height:
        height = 7.8 if area < 1000 else 12 if area < 1800 else 16
    return [
        round(x, 1),
        round(z, 1),
        round(width * 0.9, 1),
        round(depth * 0.9, 1),
        round(min(450, height), 1),
        round(angle, 4),
    ]


def street(t, p):
    for row in road_segments(t, p, BOUNDS, LANDMARKS):
        row[0] = re.sub(
            r"Sheikh Zayed Road \((north|south)\)", "Sheikh Zayed Road", row[0]
        )
        yield row


def transit(cache, rails):
    relations = json.loads((cache / "metro.json").read_text())
    elevated = {}
    transit = []
    for relation, (name, colour) in LINES.items():
        ids = relations[str(relation)][1]
        path = []
        for i, way in enumerate(ids):
            if relation == 7826083 and way == 1317895595:
                continue  # tram crossover outside the passenger route
            t, pts = rails[way]
            if t.get("bridge", "no") != "no":
                elevated[way] = flat(pts)
            if not i:
                following = rails[ids[1]][1]
                if pts[0] in (following[0], following[-1]):
                    pts = pts[::-1]
                path.extend(pts)
            elif pts[0] == path[-1]:
                path.extend(pts[1:])
            elif pts[-1] == path[-1]:
                path.extend(pts[-2::-1])
            else:
                raise ValueError((relation, way, path[-1], pts[0], pts[-1]))
        transit.append([name, colour, flat(path)])
    lines = [LineString(list(zip(p[::2], p[1::2]))) for _, _, p in transit]
    stations = []
    for name, x, z in json.loads((cache / "stations.json").read_text()):
        if any(n == name and hypot(x - a, z - b) < 225 for n, a, b in stations):
            continue
        if any(line.dwithin(Point(x, z), 115) for line in lines):
            stations.append([name, x, z])
    return transit, stations, list(elevated.values())


def build(cache):
    roads = []
    buildings = []
    rails = {}
    strips = defaultdict(list)
    for line in (cache / "features.jsonl").open():
        i, t, pts = json.loads(line)
        if "highway" in t:
            roads.extend(street(t, pts))
        if "railway" in t:
            rails[i] = (t, pts)
        if "building" in t and (item := block(t, pts)):
            buildings.append(item)
        if t.get("aeroway") == "runway":
            for code, (name, refs) in SITES.items():
                ref = t.get("ref")
                if ref in refs and dist(pts[0], LANDMARKS[name]) < 5500:
                    strips[ref].extend(pts)
    print("collected", len(roads), len(buildings), flush=True)
    roads, places = connected(roads, (-412, -281), LANDMARKS)
    airports = []
    for code, (name, refs) in SITES.items():
        runways = []
        for ref in refs:
            # include threshold extensions at both ends. 12 and 13 face southeast.
            path = sorted(strips[ref])
            a, b = ref.split("/")
            runways.append([a, b, *path[0], *path[-1], 30 if a == "13" else 60])
        access = next(p[1:] for p in places if p[0] == name)
        airports.append(
            {"id": code, "name": name, "runways": runways, "access": access}
        )
    tracks, stations, raised = transit(cache, rails)
    data = {
        "bounds": BOUNDS,
        "roads": roads,
        "buildings": buildings,
        "airports": airports,
        "places": places,
        "transit": tracks,
        "stations": stations,
        "elevated": raised,
    }
    print({key: len(value) for key, value in data.items()}, flush=True)
    out = Path(__file__).parent / "world.json.gz"
    payload = json.dumps(
        data, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode()
    out.write_bytes(gzip.compress(payload, compresslevel=7, mtime=0))


if __name__ == "__main__":
    build(Path(sys.argv[1]))
