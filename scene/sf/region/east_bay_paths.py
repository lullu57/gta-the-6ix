# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.2.0", "shapely==2.2.0"]
# ///
"""extract east bay pedestrian and park detail from the regional osm snapshot."""

import json
import sys
from collections import defaultdict
from pathlib import Path

import osmium
from build import TARGETS
from coordinates import BOUNDS, local
from editions.network import flat, number, road_segments
from editions.survey import kinds
from shapely import (
    LineString,
    MultiLineString,
    Point,
    Polygon,
    STRtree,
    box,
    get_parts,
    line_merge,
    prepare,
    set_precision,
    union_all,
)
from shapely.ops import split

# downtown berkeley to memorial stadium, oakland city hall to lake merritt,
# and the jack london square waterfront, in metres south and west.
DISTRICTS = (
    (-9200, -13070, -8120, -11200),
    (-1980, -13150, -320, -10600),
    (-480, -11050, 100, -10250),
)
REGION = union_all([box(*b) for b in DISTRICTS])
# these walks get their own paving and gate in the campus model.
SPROUL = {109191197: 11, 428833984: 11, 188434142: 5}
WALKS = {"footway": 2.2, "path": 2.0, "pedestrian": 5.5, "cycleway": 3.0}
GREEN = (
    ("leisure", "park"),
    ("leisure", "garden"),
    ("natural", "wood"),
    ("natural", "grassland"),
    ("landuse", "grass"),
    ("landuse", "meadow"),
    ("landuse", "forest"),
)


def xy(node):
    return local(node.lat, node.lon)


def nearby(node, pad=200):
    x, z = xy(node)
    return any(
        a - pad < x < c + pad and b - pad < z < d + pad for a, b, c, d in DISTRICTS
    )


def open_air(tags):
    return (
        tags.get("foot", tags.get("access", "yes"))
        in ("yes", "permissive", "designated")
        and tags.get("area") != "yes"
        and tags.get("indoor", "no") == "no"
        and tags.get("level", "0") == "0"
        and tags.get("layer", "0") == "0"
        and tags.get("tunnel", "no") == "no"
        and tags.get("footway") in (None, "link")
    )


def rings(shape):
    # the renderer takes a single ring per patch. split around road islands
    # rather than painting grass across the roadway inside the outer ring.
    for part in get_parts(shape):
        if part.area < 24:
            continue
        if part.interiors:
            x = Polygon(part.interiors[0]).representative_point().x
            _, low, _, high = part.bounds
            yield from rings(split(part, LineString([(x, low - 1), (x, high + 1)])))
        else:
            yield flat(list(part.exterior.coords)[:-1])


def plantings(trees, clear):
    # some mapped trees stand less than a metre apart. keep one model there.
    prepare(clear)
    index = STRtree(trees)
    used = set()
    for i, tree in enumerate(trees):
        if i in used or not clear.contains(tree):
            continue
        yield list(tree.coords[0])
        used.update(index.query(tree, predicate="dwithin", distance=4))


def collect(source):
    lake = None
    trees, lawns, pavement = [], [], []
    walks = defaultdict(list)
    selection = (
        ("name", "Lake Merritt"),
        ("natural", "tree"),
        *GREEN,
        *(("highway", name) for name in (*kinds, *WALKS)),
    )
    features = (
        osmium.FileProcessor(source)
        .with_locations("flex_mem")
        .with_areas(osmium.filter.TagFilter(("name", "Lake Merritt"), *GREEN))
        .with_filter(osmium.filter.TagFilter(*selection))
    )
    for feature in features:
        t = feature.tags
        if feature.is_node():
            if t.get("natural") == "tree" and nearby(feature):
                trees.append(Point(xy(feature)))
        elif feature.is_area():
            for ring in feature.outer_rings():
                if not nearby(ring[0]):
                    continue
                outline = Polygon(
                    [xy(n) for n in ring],
                    [[xy(n) for n in hole] for hole in feature.inner_rings(ring)],
                ).buffer(0)
                if t.get("name") == "Lake Merritt" and t.get("natural") == "water":
                    lake = outline.simplify(1.0)
                elif any(t.get(k) == value for k, value in GREEN) and open_air(t):
                    lawns.append(outline)
        elif (
            feature.is_way()
            and len(feature.nodes) > 1
            and nearby(feature.nodes[0], 750)
        ):
            kind = t.get("highway")
            points = [xy(n) for n in feature.nodes]
            if feature.id in SPROUL:
                pavement.append(
                    LineString(points).buffer(SPROUL[feature.id], cap_style="flat")
                )
            elif kind in WALKS and open_air(t):
                width = number(t, "width", WALKS[kind])
                if "'" in t.get("width", "") or "ft" in t.get("width", ""):
                    width *= 0.3048
                walks[round(max(1.2, min(width, 8)), 1)].append(LineString(points))
            elif kind in kinds:
                for _, width, level, _, path in road_segments(
                    dict(t), points, BOUNDS, TARGETS
                ):
                    if not level:
                        pavement.append(LineString(path).buffer(width / 2, quad_segs=3))

    if lake is None or not 580000 < lake.area < 650000:
        raise ValueError("expected the lake merritt shoreline in the bay area extract")
    # the packer simplifies streets between junctions by up to 0.83 metres.
    # reserve that tolerance and half each path width at the kerb.
    streets = union_all(pavement).buffer(0.9, quad_segs=2)
    land = REGION.difference(streets).difference(lake)
    paths = []
    trails = []
    for width, lines in sorted(walks.items()):
        combined = line_merge(MultiLineString(lines)).simplify(0.55)
        # keep the rounded outer edge of each path on the shore.
        space = land.buffer(-width / 2 - 0.15, quad_segs=3)
        for path in get_parts(combined.intersection(space)):
            if path.length < 3:
                continue
            path = set_precision(path, 0.1)
            paths.append([width, flat(path.coords)])
            trails.append(path.buffer(width / 2 + 0.5, quad_segs=2))
    clear = land.difference(union_all(trails)).buffer(-0.65)
    grass = union_all(lawns).intersection(land).simplify(0.65)
    return {
        "paths": paths,
        "lawns": list(rings(set_precision(grass, 0.1))),
        "lake": flat(list(lake.exterior.coords)[:-1]),
        "trees": list(plantings(trees, clear)),
    }


if __name__ == "__main__":
    cache = Path(sys.argv[1])
    data = collect(cache / "bay.osm.pbf")
    (cache / "east-bay-paths.json").write_text(
        json.dumps(data, separators=(",", ":"), allow_nan=False)
    )
    print("east bay", {key: len(rows) for key, rows in data.items()})
