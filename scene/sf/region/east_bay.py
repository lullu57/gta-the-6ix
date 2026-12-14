"""restore individual east bay street fronts and align the atlas with their approaches."""

import json
from itertools import pairwise
from math import atan2, dist, pi

from hills import shape
from shapely import LineString, Point, STRtree

# two consecutive road vertices in driving order. a negative offset starts
# before the second vertex, a positive one starts beyond the first.
STARTS = {
    "Oakland": ((-1093.1, -11187.7), (-1145.5, -11081.4), -23),
    "Fox Theater": ((-1728.0, -11221.9), (-1658.5, -11207.6), -28),
    "Lake Merritt": ((-800.1, -11816.5), (-1052.1, -11940.7), -54),
    "Jack London Square": ((-275.1, -10513.3), (-236.6, -10495.2), -16),
    "Berkeley": ((-8477.3, -11394.0), (-8501.8, -11543.1), 15),
    "Telegraph Avenue": ((-7995.2, -12186.9), (-8094.3, -12171.0), 14),
    "UC Berkeley": ((-8193.3, -12154.6), (-8292.3, -12138.6), -18),
    "Campanile View": ((-8125.9, -12370.9), (-8225.4, -12354.7), -33),
    "Sather Tower": ((-8788.4, -12173.1), (-8765.9, -12179.8), 5),
}

# collision envelopes for the bespoke meshes, including the library multipolygon.
LANDMARKS = {
    36977855: [-1256.7, -10956.9, 48, 57, 98, 2.0312],
    31149191: [-1561.3, -11139, 77, 66, 20, 1.7645],
    24025028: [-8390.9, -12171.3, 72, 34.7, 17, 2.98],
    24025428: [-8335.7, -12094.4, 62.3, 47.9, 18, 2.9629],
    1410826203: [-8581.2, -12140.3, 56.3, 48.5, 18, 1.2914],
    21101411: [-8678.3, -12111.5, 78, 65, 20, 2.8545],
    24024507: [-8664.7, -12257.9, 9.1, 8.9, 93.6, 1.3029],
}


def inside(x, z, pad=0):
    return (
        -2150 - pad < x < 50 + pad
        and -13100 - pad < z < -10200 + pad
        or -9220 - pad < x < -7720 + pad
        and -12770 - pad < z < -11050 + pad
    )


def envelope(lot):
    x, z, w, d, _, a = lot[:6]
    return shape(x, z, w / 2, d / 2, a)


def frontage(lot, tags, index, widths):
    x, z, w, d, h, angle = lot
    center = Point(x, z)
    near = index.query(center, predicate="dwithin", distance=max(w, d) + 26)
    line = min((index.geometries[i] for i in near), key=center.distance, default=None)
    # rotate the local axes until the positive depth side faces the street.
    if line is not None:
        target = line.interpolate(line.project(center))
        normal = atan2(target.y - z, target.x - x)
        turns = round((normal - angle - pi / 2) / (pi / 2))
        if turns % 2:
            w, d = d, w
        angle += turns * pi / 2
    kind = tags["building"]
    campus = kind == "university" or -9040 < x < -8310 and z < -11560
    home = kind in ("house", "detached", "apartments", "residential")
    style = "hall" if campus else "home" if home else "tower" if h > 32 else "shop"
    for scale in (1, 0.91, 0.8, 0.68):
        b = [x, z, round(w * scale, 1), round(d * scale, 1), h, round(angle, 4), style]
        rect = envelope(b)
        if all(rect.distance(index.geometries[i]) > widths[i] + 1.4 for i in near):
            return b, rect


def add_east_bay(cache, records, block):
    detail = json.loads((cache / "east-bay-paths.json").read_text())
    lines, widths, links = [], [], []
    for r, (name, width, layer, _, points) in enumerate(records["roads"]):
        if layer or not any(
            inside(x, z, 180) for x, z in zip(points[::2], points[1::2])
        ):
            continue
        for j, (a, b) in enumerate(pairwise(zip(points[::2], points[1::2]))):
            lines.append(LineString([a, b]))
            widths.append(width / 2)
            if (
                name != "Access Road"
                and width <= 20
                and inside((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            ):
                links.append([r, j * 2])
    index = STRtree(lines)
    candidates = []
    for line in (cache / "features.jsonl").open():
        if '"building"' not in line:
            continue
        key, tags, path = json.loads(line)
        if key in LANDMARKS or not inside(*path[0], 410):
            continue
        if tags["building"] in ("garage", "garages", "shed", "carport"):
            continue
        item = block(tags, path)
        if not item or not inside(*item[1][:2]):
            continue
        result = frontage(item[1], tags, index, widths)
        if result:
            candidates.append(result)

    # add the two entrance signs, ludwig's fountain and the sather gate piers.
    landmarks = list(LANDMARKS.values())
    landmarks.append([-1207.29, -11027.27, 19.3, 2.2, 5.25, 0.74])
    landmarks.append([-8306.1, -12146.5, 9, 1.4, 2.38, 1.4056])
    landmarks.append([-8388, -12112.3, 6.4, 6.4, 0.87, 0])
    for u in (-10, -6, 6, 10):
        landmarks.append(
            [-8462.7 - 0.1644 * u, -12110.2 - 0.9864 * u, 1.35, 1.35, 6, 1.4057]
        )
    # keep the largest volume when overlapping ways describe the same building.
    candidates.sort(key=lambda item: item[0][4] * item[1].area, reverse=True)
    footprints = [envelope(b) for b in landmarks] + [p for _, p in candidates]
    tree = STRtree(footprints)
    keep = set(range(len(landmarks)))
    lots = landmarks.copy()
    for i, (b, rect) in enumerate(candidates, len(landmarks)):
        if any(
            j in keep and rect.intersection(footprints[j]).area > 0.05 * rect.area
            for j in tree.query(rect)
        ):
            continue
        keep.add(i)
        lots.append(b)
    records["buildings"] = [b for b in records["buildings"] if not inside(*b[:2])]
    records["places"] = [p for p in records["places"] if p[0] not in STARTS]
    for name, (a, b, along) in STARTS.items():
        origin = a if along >= 0 else b
        records["places"].append([name, *origin])
        length = dist(a, b)
        dx, dz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        records["driveStarts"][name] = [
            round(origin[0] + along * dx - 1.68 * dz, 2),
            round(origin[1] + along * dz + 1.68 * dx, 2),
            round(atan2(dx, -dz), 6),
        ]
    buildings = STRtree([footprints[i] for i in keep])
    detail["trees"] = [
        p
        for p in detail["trees"]
        if not buildings.query(Point(p), predicate="dwithin", distance=2.5).size
    ]
    records["eastBay"] = dict(detail, lots=lots, links=links)
    print("east bay lots", len(lots), "street segments", len(links))
