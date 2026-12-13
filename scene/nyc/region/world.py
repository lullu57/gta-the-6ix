# /// script
# requires-python = ">=3.11"
# dependencies = ["scipy","numpy","shapely"]
# ///
"""pack and verify the regional street graph, landmarks and map overlays."""

import argparse
import gzip
import itertools
import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
from projection import BOUNDS, ROOT, xy
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

# place pins are snapped to connected drivable approaches, not building centroids.
PLACES = [
    ("Times Square", 40.758, -73.9855),
    ("Central Park", 40.7680, -73.9818),
    ("Grand Central", 40.752, -73.977),
    ("Empire State", 40.7488, -73.9853),
    ("Hudson Yards", 40.754, -74.0015),
    ("Washington Square", 40.7312, -73.9987),
    ("World Trade Center", 40.71265, -74.0119),
    ("Battery Park", 40.7049, -74.0144),
    ("Chinatown", 40.7166, -73.998),
    ("Harlem", 40.8082, -73.9453),
    ("Yankee Stadium", 40.8294, -73.927),
    ("Bronx Zoo", 40.8509, -73.8825),
    ("Fordham", 40.8618, -73.8881),
    ("Orchard Beach", 40.8661, -73.7978),
    ("Astoria", 40.764, -73.923),
    ("Long Island City", 40.748, -73.939),
    ("Flushing Meadows", 40.7503, -73.8456),
    ("Citi Field", 40.7571, -73.8456),
    ("Flushing", 40.759, -73.83),
    ("Jamaica", 40.701, -73.808),
    ("Rockaway Beach", 40.584, -73.815),
    ("Williamsburg", 40.7142, -73.9612),
    ("Brooklyn Bridge", 40.702, -73.989),
    ("Downtown Brooklyn", 40.693, -73.9881),
    ("Prospect Park", 40.6734, -73.97),
    ("Coney Island", 40.5755, -73.98),
    ("Bay Ridge", 40.62, -74.0315),
    ("Staten Island Ferry", 40.6435, -74.0749),
    ("Fort Wadsworth", 40.606, -74.0601),
    ("Jersey City", 40.7176, -74.0432),
    ("Liberty State Park", 40.7023, -74.0522),
    ("Hoboken", 40.7413, -74.0288),
    ("Newark", 40.735, -74.1646),
    ("Meadowlands", 40.8135, -74.074),
    ("Fort Lee", 40.85, -73.972),
]


def within(p):
    return BOUNDS[0] <= p[0] <= BOUNDS[2] and BOUNDS[1] <= p[1] <= BOUNDS[3]


def simplify(points, tolerance):
    # reduce only the interior of a single span between protected junctions.
    if len(points) < 3:
        return points
    x, z = points[0]
    dx, dz = points[-1][0] - x, points[-1][1] - z
    scale = (dx * dx + dz * dz) or 1
    best = tolerance * tolerance
    split = 0
    for index in range(1, len(points) - 1):
        ax, az = points[index][0] - x, points[index][1] - z
        t = min(1, max(0, (ax * dx + az * dz) / scale))
        d = (ax - dx * t) ** 2 + (az - dz * t) ** 2
        if d > best:
            split = index
            best = d
    if not split:
        return [points[0], points[-1]]
    return simplify(points[: split + 1], tolerance)[:-1] + simplify(
        points[split:], tolerance
    )


def chunks(points, accept):
    chunk = []
    for p in points:
        if accept(p):
            chunk.append(p)
        else:
            if len(chunk) > 1:
                yield chunk
            chunk = []
    if len(chunk) > 1:
        yield chunk


def roads_in_bounds(raw):
    roads = []
    junctions = Counter()
    for name, width, layer, one, points, kind in raw:
        for section in chunks(map(tuple, points), within):
            junctions.update(section)
            roads.append((name, width, layer, one, section))
    for name, width, layer, one, points in roads:
        out = [points[0]]
        k = 0
        for i in range(1, len(points)):
            if i == len(points) - 1 or junctions[points[i]] > 1:
                out.extend(simplify(points[k : i + 1], 1.3 if width < 8 else 2.0)[1:])
                k = i
        yield (name, width, layer, one, out)


def graph(roads):
    index = {}
    rows, cols, weights = [], [], []
    for _, _, _, one, points in roads:
        for a, b in itertools.pairwise(points):
            u = index.setdefault(a, len(index))
            v = index.setdefault(b, len(index))
            d = math.dist(a, b)
            rows.append(u)
            cols.append(v)
            weights.append(d)
            if not one:
                rows.append(v)
                cols.append(u)
                weights.append(d)
    return index, csr_matrix((weights, (rows, cols)), shape=(len(index), len(index)))


def connected(roads):
    index, network = graph(roads)
    _, components = connected_components(network, directed=True, connection="strong")
    main = int(np.bincount(components).argmax())
    keep = {p for p, id in index.items() if components[id] == main}
    print(
        "bidirectional reachability",
        len(keep),
        "of",
        len(index),
        "road vertices",
        flush=True,
    )
    return [
        (name, width, layer, one, part)
        for name, width, layer, one, points in roads
        for part in chunks(points, keep.__contains__)
    ]


def verify_and_snap(roads, airports):
    index, network = graph(roads)
    street = {p for _, _, layer, _, points in roads if layer == 0 for p in points}
    ground = sorted(street)
    tree = cKDTree(ground)

    def snap(p):
        distance, k = tree.query(p)
        if distance > 450:
            raise ValueError(("missing road for", p, distance))
        return ground[k]

    places = [[name, *snap(xy(lat, lon))] for name, lat, lon in PLACES]
    for airport in airports:
        old = airport["access"]
        airport["access"] = snap(old)
        print(
            "airport",
            airport["id"],
            "access",
            airport["access"],
            "offset",
            round(math.dist(old, airport["access"])),
        )
        places.append([airport["id"], *airport["access"]])
    source = index[tuple(places[0][1:])]
    outward = dijkstra(network, indices=source)
    back = dijkstra(network.transpose().tocsr(), indices=source)
    if not np.isfinite(outward).all() or not np.isfinite(back).all():
        raise ValueError("a vertex in the retained travel network is disconnected")
    for name, x, z in places:
        node = index[x, z]
        print(name, round(outward[node] / 1000, 2), round(back[node] / 1000, 2), "km")
    return places


def main(cache):
    data = json.loads((cache / "roads.json").read_text())
    roads = connected(list(roads_in_bounds(data.pop("roads"))))
    data["places"] = verify_and_snap(roads, data["airports"])
    print(
        "roads",
        len(roads),
        "segments",
        sum(len(r[4]) - 1 for r in roads),
        "km",
        round(
            sum(math.dist(a, b) for r in roads for a, b in itertools.pairwise(r[4]))
            / 1000
        ),
    )
    print("layers", Counter(r[2] for r in roads))
    data["bounds"] = BOUNDS
    data["roads"] = [
        [name, w, layer, one, [v for point in points for v in point]]
        for name, w, layer, one, points in roads
    ]
    data["buildings"] = json.loads((cache / "buildings.json").read_text())
    print(
        len(data["buildings"]), "buildings", len(data["transit"]), "lines", flush=True
    )
    result = json.dumps(
        data, separators=(",", ":"), allow_nan=False, ensure_ascii=False
    ).encode("utf-8")
    (ROOT / "world.json.gz").write_bytes(
        gzip.compress(result, compresslevel=6, mtime=0)
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    main(parser.parse_args().cache)
