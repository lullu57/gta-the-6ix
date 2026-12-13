"""turn public street ways into a clipped, navigable regional road graph."""

import re
from collections import Counter, defaultdict
from itertools import pairwise
from math import dist

from shapely import LineString, box, get_parts


def number(t, key, default=0):
    val = re.match(r"\d+(?:\.\d+)?", t.get(key, ""))
    return float(val[0]) if val else default


def road_segments(t, p, bounds, landmarks):
    n, e, s, w = bounds

    def inside(pt):
        return n <= pt[0] <= s and e <= pt[1] <= w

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
        t.get("service") or not any(dist(p[0], pt) < 850 for pt in landmarks.values())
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
    paths = (
        [p]
        if all(map(inside, p))
        else [
            list(g.coords)
            for g in get_parts(box(*bounds).intersection(LineString(p)))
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


def connected(roads, origin, landmarks):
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
    start = min(forward, key=lambda p: dist(p, origin))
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
    for label, target in landmarks.items():
        closest = min(strong, key=lambda p: (dist(p, target), p))
        print(label, closest, round(dist(closest, target)))
        destinations.append([label, *closest])
    return [
        [*row[:-1], flat(row[-1])] for row in roads if row[-1][0] in connected
    ], destinations


def flat(path):
    return [q for pt in path for q in pt]
