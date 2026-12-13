"""align rows of individual frontages with surveyed streets and building outlines."""

import json
from itertools import pairwise
from math import atan2, cos, dist, sin

from editions.network import number
from shapely import LineString, Polygon, STRtree

# keep the four hillside streetscapes clear of the levelled downtown district.
# the same houses supply both the drawn facades and the collision rectangles.
AREAS = (
    (-1280, 1360, -340, 2360),  # russian hill
    (1600, 2800, 2380, 3450),  # alamo square
    (-510, 3120, 370, 3650),  # pacific heights
    (3280, -80, 4190, 725),  # potrero hill
)
# mapped footprints along postcard row, in descending street order.
SISTERS = [261412887, 261412899, 261412879, 261412894, 261412900, 261412895, 261412896]
# pin coordinates are shared vertices for routing. the next point gives the
# desired direction of travel when a driver chooses the scenic start.
STARTS = {
    "Filbert Street": ((-681.5, 1960.4), (-688.4, 1916.7)),
    "Hyde Street": ((-887.5, 1993.3), (-991.3, 2010.0)),
    "Pacific Heights": ((-31.2, 3341.6), (-136.4, 3358.6)),
    "Potrero Hill": ((3781.6, 193.6), (3648.9, 202.9)),
    "Painted Ladies": ((2038.2, 3158.9), (1935.0, 3175.4)),
    "Lombard Street": ((-880.3, 2045.0), (-887.5, 1993.3)),
}


def district(x, z, pad=0):
    return next(
        (
            i
            for i, (a, b, c, d) in enumerate(AREAS)
            if a - pad < x < c + pad and b - pad < z < d + pad
        ),
        None,
    )


def shape(x, z, w, d, angle):
    c, s = cos(angle), sin(angle)
    return Polygon(
        [
            (x + a * c - b * s, z + a * s + b * c)
            for a, b in ((-w, -d), (w, -d), (w, d), (-w, d))
        ]
    )


def streets(roads):
    lines, widths, links, axes = [], [], [], {}
    for r, (name, width, level, _, points) in enumerate(roads):
        if not name or level or width > 15 or width < 3:
            continue
        pts = list(zip(points[::2], points[1::2]))
        # plots on a crooked street line up with the block, not each hairpin.
        curve = (name == "Lombard Street" and len(pts) > 20) or (
            name == "Vermont Street" and len(pts) > 20
        )
        for j, (a, b) in enumerate(pairwise(pts)):
            if district(*a, 90) is None and district(*b, 90) is None:
                continue
            if dist(a, b) < 0.1:
                continue
            if curve:
                axes[len(lines)] = LineString([pts[0], pts[-1]])
            lines.append(LineString([a, b]))
            widths.append(width / 2)
            links.append([r, 2 * j])
    return lines, widths, links, axes


def frontage(feature, streets, widths, index, axes):
    key, tags, points = feature
    if (
        len(points) < 4
        or points[0] != points[-1]
        or tags.get("building")
        in (
            "garage",
            "garages",
            "roof",
            "shed",
            "school",
            "church",
            "hospital",
            "office",
            "retail",
            "industrial",
        )
    ):
        return
    shape2 = Polygon(points)
    center = shape2.centroid
    x, z = center.coords[0]
    area = district(x, z)
    if area is None or not 37 < shape2.area < 690:
        return
    # at a corner prefer the street facing a short elevation of the building.
    best = 1e6
    result = None
    for i in index.query(center, predicate="dwithin", distance=31):
        line = axes.get(i, streets[i])
        (u, v), (a, b) = line.coords
        dx, dz = (a - u) / line.length, (b - v) / line.length
        t = (x - u) * dx + (z - v) * dz
        if not -3 <= t <= line.length + 3:
            continue
        side = (u - x) * dz - (v - z) * dx
        if side > 0:
            dx, dz = -dx, -dz
        distances = [
            ((a - x) * dx + (b - z) * dz, (a - x) * -dz + (b - z) * dx)
            for a, b in points
        ]
        across, along = zip(*distances)
        w = max(across) - min(across)
        depth = max(along) - min(along)
        if w < 4.2 or w > 25 or depth < 6:
            continue
        curb = 9.7 if i in axes else widths[i]
        near = abs(side) - max(along)
        if near > 15 or near < -3:
            continue
        score = abs(near - curb - 4) + max(0, w - depth) * 0.8 + max(0, w - 10) * 0.25
        if score >= best:
            continue
        best = score
        paint = SISTERS.index(key) + 1 if key in SISTERS else 0
        span = min(16, w - 0.28)
        deep = min(24, depth - 0.5)
        offset = (min(across) + max(across)) / 2
        front = max(curb + 3.9, near + 0.65)
        shift = abs(side) - front - deep / 2
        cx = x + offset * dx - shift * dz
        cz = z + offset * dz + shift * dx
        h = number(tags, "height") or 3.1 * number(tags, "building:levels", 3)
        h = 12 if paint else max(8, min(17, round(h)))
        result = [
            round(cx, 2),
            round(cz, 2),
            round(span, 2),
            round(deep, 2),
            h,
            round(atan2(dz, dx), 5),
            paint,
            area,
            round(front - curb, 2),
        ]
    if not result:
        return
    x, z, w, d, _, a, paint, _, _ = result
    envelope = shape(x, z, w / 2 + 0.1, d / 2 + 0.3, a)
    for i in index.query(envelope, predicate="dwithin", distance=9):
        if envelope.distance(streets[i]) < widths[i] + 1.05:
            return
    return result, envelope


def add_hills(cache, records):
    lines, widths, links, axes = streets(records["roads"])
    index = STRtree(lines)
    lots = []
    for line in (cache / "features.jsonl").open():
        if '"building"' not in line:
            continue
        row = json.loads(line)
        if district(*row[2][0], 40) is not None and (
            item := frontage(row, lines, widths, index, axes)
        ):
            lots.append(item)
    # discard overlapping wings of a footprint, keeping the primary volume.
    lots.sort(key=lambda o: (bool(o[0][6]), o[1].area), reverse=True)
    footprints = STRtree([polygon for _, polygon in lots])
    keep = set()
    houses = []
    for i, (home, polygon) in enumerate(lots):
        if any(
            j in keep and polygon.intersection(lots[j][1]).area > polygon.area * 0.025
            for j in footprints.query(polygon)
        ):
            continue
        keep.add(i)
        houses.append(home)
    assert sorted(h[6] for h in houses if h[6]) == list(range(1, 8))
    homes = STRtree([lots[i][1] for i in keep])

    def generic(b):
        x, z, w, d, _, a = b
        if district(x, z, 50) is None:
            return True
        rect = shape(x, z, w / 2, d / 2, a)
        return not homes.query(
            rect, predicate="dwithin", distance=0.6
        ).size and not any(
            rect.distance(lines[i]) < widths[i] + 1.2
            for i in index.query(rect, predicate="dwithin", distance=9)
        )

    records["buildings"] = [b for b in records["buildings"] if generic(b)]
    # retain street graph nodes for the atlas, separate from the actual start
    # poses. hyde launches north of the shared junction with lombard.
    pins = {k: list(a) for k, (a, b) in STARTS.items()}
    pins["Hyde Street"] = list(STARTS["Hyde Street"][1])
    records["places"] = [row for row in records["places"] if row[0] not in pins] + [
        [k, *p] for k, p in pins.items()
    ]
    arrivals = {}
    for name, (a, b) in STARTS.items():
        length = dist(a, b)
        dx, dz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        along = 31 if name == "Lombard Street" else 16
        arrivals[name] = [
            round(a[0] + dx * along - dz * 1.68, 2),
            round(a[1] + dz * along + dx * 1.68, 2),
            round(atan2(dx, -dz), 6),
        ]
    records["driveStarts"] = arrivals
    records["hills"] = {"homes": houses, "links": links}
    print(
        "homes",
        len(houses),
        "streets",
        len(links),
        "painted",
        [b[:4] for b in houses if b[6]],
    )
