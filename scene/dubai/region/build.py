# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0"]
# ///
"""assemble the regional navigation graph and low detail flight geometry."""

import gzip
import json
import re
import sys
from collections import Counter, defaultdict
from itertools import pairwise
from math import atan2, cos, dist, hypot, pi, sin
from pathlib import Path

from coordinates import BOUNDS
from shapely import LineString, Point, box, get_parts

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
AREA = box(*BOUNDS)
N, E, S, W = BOUNDS


def inside(pt):
    return N <= pt[0] <= S and E <= pt[1] <= W


def number(t, key, default=0):
    val = re.match(r"\d+(?:\.\d+)?", t.get(key, ""))
    return float(val[0]) if val else default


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
    kind = t["highway"]
    access = next(
        (t[k] for k in ("motorcar", "motor_vehicle", "access") if k in t), "yes"
    )
    if (
        access
        in ("private", "customers", "no", "military", "emergency", "delivery", "permit")
        or t.get("area") == "yes"
    ):
        return
    if kind == "service" and (
        t.get("service") or not any(dist(p[0], pt) < 850 for pt in LANDMARKS.values())
    ):
        return
    layer = (
        -1
        if t.get("tunnel", "no") != "no" or t.get("layer", "0").startswith("-")
        else 1
        if t.get("bridge", "no") != "no" or t.get("layer", "0") not in ("", "0")
        else 0
    )
    one = (
        t.get("oneway") in ("yes", "-1", "1", "true")
        or (kind == "motorway" or t.get("junction") == "roundabout")
        and t.get("oneway") != "no"
    )
    if t.get("oneway") == "-1":
        p.reverse()
    default = {
        "motorway": 5,
        "trunk": 4,
        "primary": 3,
        "secondary": 2,
        "tertiary": 2,
        "service": 1,
    }.get(kind, 1 if one else 2)
    lanes = min(8, number(t, "lanes", default))
    width = number(t, "width")
    if not 4.5 <= width <= 31:
        width = 3.5 * lanes + (2.3 if lanes <= 2 else 1.8)
    name = t.get("name:en") or t.get("ref") or t.get("name")
    if not name:
        name = (
            "Interchange"
            if kind.endswith("_link")
            else "Access Road"
            if kind == "service"
            else "Local Road"
        )
    name = re.sub(r"Sheikh Zayed Road \((north|south)\)", "Sheikh Zayed Road", name)
    paths = (
        [p]
        if all(map(inside, p))
        else [
            list(g.coords)
            for g in get_parts(AREA.intersection(LineString(p)))
            if g.geom_type == "LineString"
        ]
    )
    for path in paths:
        pts = []
        for x, z in path:
            xy = round(x, 1), round(z, 1)
            if not pts or pts[-1] != xy:
                pts.append(xy)
        if len(pts) > 1:
            yield [name, round(width, 1), layer, int(one), pts]


def reach(graph, start):
    seen = set()
    todo = [start]
    while todo:
        a = todo.pop()
        if a in seen:
            continue
        seen.add(a)
        todo.extend(graph.get(a, ()))
    return seen


def connected(roads):
    # simplify individual blocks, never the common vertex at a junction.
    counts = Counter(p for *_, pts in roads for p in pts)
    forward = defaultdict(list)
    back = defaultdict(list)
    for row in roads:
        *_, one, pts = row
        fixed = (
            [0]
            + [i for i, p in enumerate(pts[1:-1], 1) if counts[p] > 1]
            + [len(pts) - 1]
        )
        path = [pts[0]]
        for i, j in pairwise(fixed):
            part = pts[i : j + 1]
            if j - i > 2:
                part = list(
                    LineString(part).simplify(0.83, preserve_topology=False).coords
                )
            path.extend(part[1:])
        for a, b in pairwise(path):
            forward[a].append(b)
            back[b].append(a)
            if not one:
                forward[b].append(a)
                back[a].append(b)
        row[-1] = path
    start = min(forward, key=lambda p: dist(p, (-412, -281)))
    outbound = reach(forward, start)
    strong = outbound.intersection(reach(back, start))
    # keep roads connected in at least one direction all the way to map edges.
    both = defaultdict(list)
    for a, neighbors in forward.items():
        both[a].extend(neighbors)
        both[a].extend(back.get(a, ()))
    for b, neighbors in back.items():
        if b not in both:
            both[b].extend(neighbors)
    connected = reach(both, start)
    destinations = []
    for label, target in LANDMARKS.items():
        closest = min(strong, key=lambda p: (dist(p, target), p))
        print(label, closest, round(dist(closest, target)))
        destinations.append([label, *closest])
    return [
        [*row[:-1], flat(row[-1])] for row in roads if row[-1][0] in connected
    ], destinations


def flat(path):
    return [q for pt in path for q in pt]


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
    roads, places = connected(roads)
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
