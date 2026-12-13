# /// script
# requires-python = ">=3.12"
# dependencies = ["shapely==2.2.0"]
# ///
"""derive connected flyover profiles from the same osm snapshot as world.json.gz."""

import gzip
import heapq
import json
import math
import struct
import sys
from collections import Counter, defaultdict
from itertools import pairwise
from pathlib import Path

from build import street

ROOT = Path(__file__).parent
TILE = 128
GRADE = 0.066
# design clearance per mapped layer. these are relative levels, not surveyed heights.
LEVEL = 7.2
ROUTES = ("E11", "E44", "E311", "D61", "D63", "D59", "D69", "D94")


def network(source):
    roads = json.loads(gzip.decompress((ROOT / "world.json.gz").read_bytes()))["roads"]
    lookup = defaultdict(list)
    for r, (name, width, layer, one, p) in enumerate(roads):
        lookup[name, *p[:2], *p[-2:]].append(r)
    # keep the coastal expressways, their feeders and the crossing arterials.
    # the separate downtown mesh and its flat race grids take precedence.
    rows = {}
    with source.open() as f:
        for line in f:
            _, tags, path = json.loads(line)
            kind = tags.get("highway", "")
            ref = tags.get("ref", "").replace(" ", "")
            if not (
                kind.startswith(("motorway", "trunk"))
                or ref in ROUTES
                or kind.startswith("primary")
                and tags.get("bridge") == "yes"
            ):
                continue
            for name, width, layer, one, points in street(tags, path):
                if not one or layer < 0:
                    continue
                if not all(
                    x > 1920 and z > -1800 and abs(x - z) < 9800 for x, z in points
                ):
                    continue
                match = lookup[name, *points[0], *points[-1]]
                if len(match) != 1:
                    continue
                r = match[0]
                route = ROUTES.index(ref) + 1 if ref in ROUTES else 0
                lanes = max(1, min(8, round((width - 1.8) / 3.5)))
                flags = lanes + 16 * int(kind.endswith("_link")) + 32 * route
                level = max(layer, min(3, int(tags.get("layer", 0))))
                rows[r] = (level, flags)
    return roads, rows


def elevations(roads, rows):
    links = defaultdict(list)
    heights = defaultdict(float)
    segments = []
    for r, (layer, flags) in sorted(rows.items()):
        _, width, _, _, path = roads[r]
        for k in range(0, len(path) - 2, 2):
            x, z, u, v = path[k : k + 4]
            count = math.ceil(math.hypot(u - x, v - z) / 15)
            if not count:
                continue
            knots = [
                (x + (u - x) * j / count, z + (v - z) * j / count) for j in range(count)
            ]
            knots.append((u, v))
            for a, b in pairwise(knots):
                distance = math.dist(a, b)
                for p, q in ((a, b), (b, a)):
                    links[p].append((q, distance))
                    heights[p] = max(heights[p], LEVEL * layer)
                segments.append((a, b, width, flags, r, k))

    # a bridge often spans a dozen osm ways. propagate the highest required
    # clearance in both directions along shared nodes, never across an overpass.
    heap = [(-h, p) for p, h in heights.items() if h]
    heapq.heapify(heap)
    while heap:
        neg, p = heapq.heappop(heap)
        if -neg < heights[p]:
            continue
        for q, d in links[p]:
            h = -neg - GRADE * d
            if h > heights[q]:
                heights[q] = h
                heapq.heappush(heap, (-h, q))

    # constrain joins to streets outside the elevated network to ground level.
    # otherwise a short tagged bridge can end in mid-air at an ordinary road.
    heap = [(0.0, p) for p, edges in links.items() if len(edges) == 1]
    heapq.heapify(heap)
    while heap:
        height, p = heapq.heappop(heap)
        if height >= heights[p]:
            continue
        heights[p] = height
        for q, distance in links[p]:
            limit = height + GRADE * distance
            if limit < heights[q]:
                heapq.heappush(heap, (limit, q))

    # round off the crests and toes while preserving common merge elevations.
    for _ in range(3):
        smooth = heights.copy()
        for p, links_at_p in links.items():
            if len(links_at_p) == 1:
                continue
            total = sum(1 / d for _, d in links_at_p)
            mean = sum(heights[q] / d for q, d in links_at_p) / total
            smooth[p] = (heights[p] + mean) / 2
        heights = smooth
    return [
        (*a, *b, heights[a], heights[b], width, flags, r, k)
        for a, b, width, flags, r, k in segments
    ]


def save(rows):
    # fixed-size float records are shared by three.js and exact. a compact
    # spatial index lets the physics tick read only the current 128 m cell.
    cells = defaultdict(list)
    for i, (x, z, u, v, _, _, width, *_) in enumerate(rows):
        margin = width / 2 + 5
        for a in range(
            int((min(x, u) - margin) // TILE), int((max(x, u) + margin) // TILE) + 1
        ):
            for b in range(
                int((min(z, v) - margin) // TILE), int((max(z, v) + margin) // TILE) + 1
            ):
                cells[a, b].append(i)
    xs, zs = zip(*cells)
    offsets = [0]
    indices = []
    for a in range(min(xs), max(xs) + 1):
        for b in range(min(zs), max(zs) + 1):
            indices.extend(cells[a, b])
            offsets.append(len(indices))
    out = ROOT.parent / "deck/motorways.bin"
    with out.open("wb") as f:
        f.write(
            struct.pack(
                "<4s7i",
                b"DXB1",
                len(rows),
                TILE,
                min(xs),
                min(zs),
                max(xs) - min(xs) + 1,
                max(zs) - min(zs) + 1,
                len(offsets),
            )
        )
        for row in rows:
            f.write(struct.pack("<10f", *row))
        for items in (offsets, indices):
            f.write(struct.pack(f"<{len(items)}I", *items))
    print(
        len(rows),
        "segments",
        round(sum(math.hypot(x - u, z - v) for x, z, u, v, *_ in rows) / 1000, 1),
        "km",
    )
    print(Counter(round(row[4] / LEVEL) for row in rows), "levels")


if __name__ == "__main__":
    roads, rows = network(Path(sys.argv[1]) / "features.jsonl")
    print(
        len(rows), "ways", sum(bool(flags & 16) for _, flags in rows.values()), "links"
    )
    save(elevations(roads, rows))
