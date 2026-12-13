# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy","osmium","shapely"]
# ///
"""select representative building footprints from the regional extract."""

import argparse
import json
import math
import re

import numpy as np
import osmium
import shapely
from projection import BOUNDS, LAT, LON


def metres(value):
    if not value:
        return 0
    match = re.match(r"\s*([\d.]+)\s*(.*)", value)
    if not match:
        return 0
    try:
        return float(match[1]) * (
            0.3048 if match[2].lower().startswith(("ft", "feet", "'")) else 1
        )
    except ValueError:
        return 0


def dimensioned(batch):
    # fit each building to its own orientation, not the axes of the district.
    geoms = shapely.from_wkb([b[0] for b in batch], on_invalid="ignore")
    points = shapely.get_coordinates(geoms)
    px, py = points.T
    points = np.stack([(LAT - py) * 111100, (LON - px) * 84440], axis=1)
    geoms = shapely.set_coordinates(geoms, points)
    counts = shapely.get_num_coordinates(geoms)
    good = np.flatnonzero((counts >= 4) & shapely.is_closed(geoms))
    vertices, index = shapely.get_coordinates(geoms[good], return_index=True)
    polygons = shapely.polygons(shapely.linearrings(vertices, indices=index))
    areas = shapely.area(polygons)
    valid = (areas > 24) & shapely.is_valid(polygons)
    areas = areas[valid]
    good = good[valid]
    # geos divides by edge components while rotating axis-aligned rectangles.
    with np.errstate(divide="ignore", invalid="ignore"):
        boxes = shapely.oriented_envelope(polygons[valid])
    valid = shapely.get_num_coordinates(boxes) == 5
    xy = shapely.get_coordinates(boxes[valid]).reshape((-1, 5, 2))
    if not np.isfinite(xy).all():
        raise ValueError("invalid building envelope")
    edges = np.diff(xy, axis=1)[:, :2]
    sizes = np.linalg.norm(edges, axis=2)
    # taper box widths for irregular footprints to limit corner overhang.
    factor = (
        np.sqrt(np.minimum(1, areas[valid] / np.maximum(1, sizes.prod(axis=1)))) * 0.95
    )
    centres = (xy[:, 0] + xy[:, 2]) * 0.5
    angles = np.arctan2(edges[:, 0, 1], edges[:, 0, 0])
    for index, (x, z), (w, d), a in zip(
        good[valid], centres, sizes * factor[:, None], angles
    ):
        if min(w, d) < 3.3 or max(w, d) > 400:
            continue
        _, h = batch[index]
        if not h:
            h = 12 if w * d > 700 else 8
        if not (3 < h < 560):
            continue
        radius = math.hypot(x, z)
        # sample at finer density near the skyline, keeping landmark towers at all distances.
        size = 26 if radius < 7000 else 68 if radius < 13000 else 124
        yield (
            (size, int(x // size), int(z // size)),
            h * math.log(w * d + 1),
            [
                round(float(x), 1),
                round(float(z), 1),
                round(float(w), 1),
                round(float(d), 1),
                round(h, 1),
                round(float(a), 4),
            ],
        )


def collect(path):
    factory = osmium.geom.WKBFactory()
    source = (
        osmium.FileProcessor(path)
        .with_locations("flex_mem")
        .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
        .with_filter(osmium.filter.KeyFilter("building"))
    )
    best = {}
    batch = []
    count = 0

    def flush():
        for key, score, box in dimensioned(batch):
            if key not in best or best[key][0] < score:
                best[key] = (score, box)
        batch.clear()

    for way in source:
        if len(way.nodes) < 4 or not way.is_closed():
            continue
        loc = way.nodes[0].location
        if not loc.valid():
            continue
        x, z = (LAT - loc.lat) * 111100, (LON - loc.lon) * 84440
        if not (
            BOUNDS[0] + 20 < x < BOUNDS[2] - 20 and BOUNDS[1] + 20 < z < BOUNDS[3] - 20
        ):
            continue
        tags = way.tags
        if tags["building"] in {
            "shed",
            "garage",
            "garages",
            "roof",
            "no",
            "hut",
            "greenhouse",
            "construction",
        }:
            continue
        height = metres(tags.get("height")) or 3.2 * metres(tags.get("building:levels"))
        try:
            line = bytes.fromhex(factory.create_linestring(way))
        except RuntimeError:
            continue
        count += 1
        batch.append((line, height))
        if len(batch) >= 25000:
            flush()
        if count % 100000 == 0:
            print(count, len(best), flush=True)
    if batch:
        flush()
    print("processed", count, "buildings; selected", len(best), flush=True)
    return [
        box
        for _, box in best.values()
        if BOUNDS[0] <= box[0] <= BOUNDS[2] and BOUNDS[1] <= box[1] <= BOUNDS[3]
    ]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf")
    parser.add_argument("out")
    args = parser.parse_args()
    buildings = collect(args.pbf)
    with open(args.out, "w") as f:
        json.dump(buildings, f, separators=(",", ":"))
