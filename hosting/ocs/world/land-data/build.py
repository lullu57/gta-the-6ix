# /// script
# requires-python = ">=3.10"
# dependencies = ["shapely==2.1.2"]
# ///
"""build the globe's indexed surface with uv run hosting/ocs/world/land-data/build.py"""

import hashlib
import json
from itertools import pairwise
from pathlib import Path
from urllib.request import urlopen

from shapely import box, constrained_delaunay_triangles, orient_polygons, set_precision, union_all
from shapely.affinity import translate
from shapely.geometry import Polygon, shape

SOURCE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/"
DIGEST = {
    "land": "9e0729ee253ca7d7a5c4ae9395fb1902264c5377c52e224d13dd85010e2835d9",
    "lakes": "eb02ecc86c82004fccbf979058bfabbbd6c2d07968c7844d38eb1c9152d2ffc9",
}


def layer(name):
    with urlopen(f"{SOURCE}ne_110m_{name}.geojson", timeout=30) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != DIGEST[name]:
        raise ValueError(f"unexpected natural earth source for {name}")
    return union_all([shape(f["geometry"]) for f in json.loads(data)["features"]])


def surface():
    # slightly widen lakes so the shore bevel leaves visible water.
    land = layer("land").difference(layer("lakes").buffer(0.105))
    # the copies keep the date line inside polygons as we soften the coastline.
    world = union_all([translate(land, xoff=offset) for offset in (-360, 0, 360)])
    world = world.buffer(0.26).buffer(-0.50).buffer(0.24).simplify(0.22)

    # round corners before cutting the grid so adjacent patches still fit.
    def smooth(ring):
        points = []
        for a, b in pairwise(ring.coords):
            for t in (0.25, 0.75):
                points.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
        return points

    rounded = [
        Polygon(smooth(p.exterior), [smooth(h) for h in p.interiors]).buffer(0)
        for p in world.geoms
    ]
    return set_precision(union_all(rounded), 0.01)


def build():
    world = surface()
    vertices = {}
    triangles = []
    edges = set()

    def vertex(lon, lat):
        # the two sides of the date line and all meridians at the pole meet.
        x, y = round(lon * 100), round(lat * 100)
        if x == 18000:
            x = -18000
        if y == -9000:
            x = 0
        return vertices.setdefault((x, y), len(vertices))

    # triangulate small patches so long edges never dip below the sea.
    cell = 5
    for lat in range(-90, 90, cell):
        for lon in range(-180, 180, cell):
            area = world.intersection(box(lon, lat, lon + cell, lat + cell))
            faces = orient_polygons(constrained_delaunay_triangles(area))
            for face in faces.geoms:
                a, b, c = [vertex(*p) for p in face.exterior.coords[:-1]]
                if len({a, b, c}) < 3:
                    continue
                triangles.extend((a, b, c))
                for u, v in ((a, b), (b, c), (c, a)):
                    if (v, u) in edges:
                        edges.remove((v, u))
                    else:
                        edges.add((u, v))

    # only the coast has no adjacent triangle. keep the land to the left.
    coast = dict(sorted(edges))
    assert len(coast) == len(edges) and set(coast) == set(coast.values())
    rings = []
    while coast:
        first = next(iter(coast))
        ring = [first]
        while (next_vertex := coast.pop(ring[-1])) != first:
            ring.append(next_vertex)
        rings.append(ring)

    data = dict(coordinates=[n for pair in vertices for n in pair], triangles=triangles, rings=rings)
    output = Path(__file__).with_name("earth.json")
    output.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"{len(vertices)} vertices, {len(triangles) // 3} triangles, {len(edges)} coast edges")


if __name__ == "__main__":
    build()
