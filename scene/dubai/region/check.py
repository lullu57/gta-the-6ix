# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0", "pillow>=11,<13"]
# ///
"""check the actual packaged graph and map together without a game build."""

import gzip
import json
import struct
from collections import defaultdict
from itertools import pairwise
from math import dist
from pathlib import Path

from coordinates import BOUNDS
from PIL import Image
from shapely import LineString, Point

root = Path(__file__).parent
world = json.loads(gzip.decompress((root / "world.json.gz").read_bytes()))
assert tuple(world["bounds"]) == BOUNDS
north, east, south, west = BOUNDS
assert (
    sum(
        (root / name).stat().st_size
        for name in ("world.json.gz", "world.bin", "world.webp")
    )
    < 25_000_000
)


def points(flat):
    assert len(flat) >= 4 and len(flat) % 2 == 0
    coords = list(zip(flat[::2], flat[1::2]))
    assert all(north <= x <= south and east <= z <= west for x, z in coords)
    assert all(q == round(q, 1) for q in flat)
    return coords


def traverse(graph, start):
    todo = [start]
    reached = {start}
    while todo:
        current = todo.pop()
        for node in graph[current]:
            if node not in reached:
                reached.add(node)
                todo.append(node)
    return reached


outgoing = defaultdict(list)
incoming = defaultdict(list)
for name, width, layer, one, flat in world["roads"]:
    assert name and 4.5 <= width <= 31 and layer in (-1, 0, 1) and one in (0, 1)
    for a, b in pairwise(points(flat)):
        assert a != b
        outgoing[a].append(b)
        incoming[b].append(a)
        if not one:
            outgoing[b].append(a)
            incoming[a].append(b)
# the exact start is on a straight segment between two graph nodes.
start = Point(-411.98, -280.62)
boulevard = min(
    (
        LineString(points(path))
        for name, *_, path in world["roads"]
        if name == "Sheikh Mohammed bin Rashid Boulevard"
    ),
    key=start.distance,
)
assert boulevard.distance(start) < 0.5
spawn = min(boulevard.coords, key=lambda q: dist(q, start.coords[0]))
reachable = traverse(outgoing, spawn) & traverse(incoming, spawn)
assert len(reachable) > 100000
for name, x, z in world["places"]:
    assert (x, z) in reachable, name
assert {
    "Palm Jumeirah",
    "Dubai Marina",
    "Dubai Creek",
    "Jebel Ali Port",
    "Desert Road",
} <= {a[0] for a in world["places"]}
assert {a["id"] for a in world["airports"]} == {"DXB", "DWC"}
for airport in world["airports"]:
    assert tuple(airport["access"]) in reachable
    assert len(airport["runways"]) == 2
    for end, opposite, x1, z1, x2, z2, width in airport["runways"]:
        assert width in (30, 60)
        assert 1800 < dist((x1, z1), (x2, z2)) < 4550
        assert 18 == int(opposite[:2]) - int(end[:2])
        assert x2 > x1 and z2 < z1
tracks = [LineString(points(path)) for name, colour, path in world["transit"]]
assert len(tracks) == 5 and len(world["stations"]) >= 60
for label, x, z in world["stations"]:
    assert any(track.dwithin(Point(x, z), 115) for track in tracks), label
for flat in world["elevated"]:
    points(flat)
dem = struct.unpack("<263169h", (root / "world.bin").read_bytes())
assert min(dem) == 0 and 100 <= max(dem) < 300
with Image.open(root / "world.webp") as img:
    assert img.size == (3934, 4096)
    assert all(c > 5 for c in img.getpixel((18, 40)))
    assert all(c > 70 for c in img.getpixel((img.width - 100, img.height - 100)))
print(
    len(reachable),
    "round-trip nodes,",
    len(world["places"]),
    "connected destinations, two airports and five transit routes passed",
)
