# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.2.0", "shapely==2.2.0", "pyogrio==0.13.0", "pyproj==3.7.2"]
# ///
"""join downtown streets and footprints to the city's lidar roof survey."""

import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from statistics import median

import osmium
from pyogrio.raw import read
from pyproj import Transformer
from region.coordinates import CORE, EAST, LAT, LON, SOUTH, local
from shapely import (
    LineString,
    Point,
    Polygon,
    STRtree,
    box,
    from_wkb,
    get_parts,
    union_all,
)

n, e, s, w = CORE
bounds = (n, -w, s, -e)
district = box(*bounds)
# the bespoke meshes use their own crown heights. keep adjacent podiums below them.
landmarks = {
    25719793: 190.8,
    259692476: 16,
    127741496: 17,
    127741499: 236,
    252560101: 242,
    500294061: 222,
    4397328: 40,
    127741493: 130,
    505391964: 215,
    448360657: 212,
    448360660: 177,
    496824026: 20.4,
}


def xy(node):
    x, z = local(node.lat, node.lon)
    return x, -z


def number(tags, key):
    raw = tags.get(key, "")
    match = re.match(r"\d+(?:\.\d+)?", raw)
    return (
        float(match[0]) * (0.3048 if "'" in raw or "ft" in raw else 1) if match else 0
    )


def roof_index(database):
    # the file geodatabase includes every roof plane, wall and basement floor.
    # discard vertical faces in projection and the underside below ground datum.
    project = Transformer.from_crs(4326, 3776, always_xy=True)
    bbox = project.transform_bounds(
        LON - w / EAST, LAT - s / SOUTH, LON - e / EAST, LAT - n / SOUTH
    )
    _, _, meshes, (ground,) = read(database, bbox=bbox, columns=["GRD_ELEV_MIN_Z"])
    earth = Transformer.from_crs(3776, 4326, always_xy=True)
    shapes, heights = [], []
    for mesh, base in zip(meshes, ground):
        # two mixed tin collections cannot be decoded by geos. their
        # buildings still use the footprint and height rules below.
        surfaces = from_wkb(mesh, on_invalid="ignore")
        if surfaces is None:
            continue
        for face in surfaces.geoms:
            if face.area < 8:
                continue
            xx, yy, zz = zip(*face.exterior.coords)
            height = median(zz[:-1]) - base
            if height < 2.4:
                continue
            lon, lat = earth.transform(xx, yy)
            points = [local(a, b) for a, b in zip(lat, lon)]
            # the game map is south/west, but blender is south/east.
            shape = Polygon([(x, -z) for x, z in points]).buffer(0)
            if shape.area >= 8:
                shapes.append(shape)
                heights.append(float(height))
    print(len(shapes), "surveyed roof planes", flush=True)
    return STRtree(shapes), heights


def profiles(index, shell, key, tags):
    if key in landmarks:
        return landmarks[key], []
    tree, heights = index
    levels = defaultdict(list)
    for i in sorted(tree.query(shell, predicate="intersects")):
        section = tree.geometries[i].intersection(shell)
        if section.area >= 7:
            levels[round(heights[i])].append(section)
    measured = number(tags, "height")
    if sum(p.area for group in levels.values() for p in group) < shell.area * 0.4:
        # fill gaps and newer developments with local storey counts first.
        guess = 5 if shell.area < 90 else 12 if shell.area < 450 else 19
        return measured or 3.4 * number(tags, "building:levels") or guess, []

    # the upper fifth of the footprint excludes rooftop antennas, machinery
    # and incidental slivers from neighbouring towers. group similar levels.
    footprint = 0
    for h in sorted(levels, reverse=True):
        footprint += sum(p.area for p in levels[h])
        if footprint >= 0.2 * shell.area:
            break
    height = measured or h
    parts = []
    if height >= 45 and not shell.dwithin(Point(0, 0), 215):
        for top, shapes in sorted(levels.items()):
            if top > height + 10 or top < 5:
                continue
            for p in get_parts(union_all(shapes).simplify(0.35)):
                if not isinstance(p, Polygon) or p.area < max(10, shell.area * 0.01):
                    continue
                points = [(round(x, 2), round(y, 2)) for x, y in p.exterior.coords[:-1]]
                if Polygon(points).is_valid:
                    parts.append(
                        {"parent": key, "base": 0, "height": top, "points": points}
                    )
    return height, parts


def shop(survey, tags, pt):
    if tags.get("amenity") in (
        "restaurant",
        "cafe",
        "bar",
        "fast_food",
        "pub",
        "ice_cream",
    ):
        survey["retail"].append([*pt, "food"])
    elif tags.get("shop") not in (None, "no", "vacant"):
        survey["retail"].append([*pt, "shop"])


def street(data, obj):
    t = obj.tags
    if len(obj.nodes) < 2:
        return
    x, y = xy(obj.nodes[0])
    if not (n - 1500 < x < s + 1500 and -w - 1500 < y < -e + 1500):
        return
    points = [xy(node) for node in obj.nodes]
    line = LineString(points)
    if not district.intersects(line):
        return
    kind = t["highway"]
    if kind in ("footway", "path", "pedestrian", "cycleway"):
        if t.get("indoor") == "yes" or t.get("tunnel", "no") != "no":
            return
        if t.get("area") == "yes" and len(points) > 3:
            data["plazas"].append(points)
        elif t.get("footway") not in ("sidewalk", "crossing"):
            data["paths"].append(points)
            if t.get("bridge", "no") != "no":
                data["footbridges"].append(points)
            if kind == "pedestrian":
                data["plazas"].append(list(line.buffer(4.5).exterior.coords))
        return
    if kind.removesuffix("_link") not in (
        "trunk",
        "primary",
        "secondary",
        "tertiary",
        "unclassified",
        "residential",
        "living_street",
        "motorway",
    ):
        return
    if (
        t.get("motorcar", t.get("motor_vehicle", t.get("access"))) in ("private", "no")
        or t.get("area") == "yes"
        # retain the open rail underpasses between downtown and the beltline.
        # the street mesh is flat, so leave out the enclosed parkade ramp
        # and the lower deck directly beneath the centre street bridge.
        or (
            t.get("tunnel", "no") != "no"
            and t.get("name")
            not in (
                "Macleod Trail SE",
                "1 Street SE",
                "1 Street SW",
                "4 Street SW",
                "4 Street SE",
            )
        )
        or (t.get("covered") == "yes" and t.get("name", "").startswith("Centre Street"))
    ):
        return
    one = (
        t.get("oneway") in ("yes", "true", "1", "-1")
        or t.get("junction") == "roundabout"
    )
    lanes = min(7, number(t, "lanes") or (1 if one else 2))
    width = number(t, "width")
    if not 4.5 <= width <= 26:
        width = lanes * 3.3 + (2.2 if lanes <= 2 else 1.6)
    data["roads"].append(
        {
            "id": obj.id,
            "name": t.get("name", t.get("ref", "Access Road")),
            "one": one,
            "lanes": lanes,
            "width": round(width, 1),
            "points": points[::-1] if t.get("oneway") == "-1" else points,
        }
    )


def collect(source, database):
    index = roof_index(database)
    data = {
        "attribution": "© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright. Contains information licensed under the Open Government Licence – City of Calgary. https://data.calgary.ca/stories/s/Open-Calgary-Terms-of-Use/u45n-7awa",
        "origin": [LAT, LON],
        "bounds": bounds,
        "roads": [],
        "buildings": [],
        "water": [],
        "parks": [],
        "trees": [],
        "paths": [],
        "footbridges": [],
        "plazas": [],
        "retail": [],
        "parts": [],
        "pedestrian": [],
        "pois": [],
    }
    stream = (
        osmium.FileProcessor(source)
        .with_locations("flex_mem")
        .with_areas()
        .with_filter(
            osmium.filter.KeyFilter(
                "shop",
                "amenity",
                "building",
                "natural",
                "leisure",
                "landuse",
                "highway",
                "place",
            )
        )
    )
    for obj in stream:
        t = obj.tags
        if obj.is_node():
            p = xy(obj)
            if n < p[0] < s and -w < p[1] < -e:
                shop(data, t, p)
                if t.get("natural") == "tree":
                    data["trees"].append(p)
        elif obj.is_way() and "highway" in t:
            street(data, obj)
        elif obj.is_area():
            key = obj.orig_id() if obj.from_way() else -obj.orig_id()
            for ring in obj.outer_rings():
                x, y = xy(ring[0])
                padding = 4500 if t.get("natural") == "water" else 450
                if not (
                    n - padding < x < s + padding and -w - padding < y < -e + padding
                ):
                    continue
                shape = Polygon([xy(node) for node in ring]).buffer(0)
                if not district.intersects(shape):
                    continue
                for g in get_parts(shape):
                    if g.area < 4:
                        continue
                    p = list(g.exterior.coords)[:-1]
                    shop(data, t, g.representative_point().coords[0])
                    if key == 1313657677:
                        # midpoints of the narrow ends of the peace bridge.
                        sides = [LineString([a, b]) for a, b in zip(p, p[1:] + p[:1])]
                        rails = sorted(sides, key=lambda s: s.length)[-2:]
                        data["peace_bridge"] = [
                            LineString(
                                [rails[0].coords[i], rails[1].coords[1 - i]]
                            ).centroid.coords[0]
                            for i in (0, 1)
                        ]
                    elif (
                        t.get("building") not in (None, "no", "roof", "bridge")
                        and t.get("location") != "underground"
                        and not number(t, "min_height")
                    ):
                        height, parts = profiles(index, g, key, t)
                        data["buildings"].append(
                            {
                                "id": key,
                                "name": t.get("name", ""),
                                "height": round(height, 1),
                                "points": p,
                            }
                        )
                        data["parts"].extend(parts)
                    elif t.get("natural") == "water":
                        data["water"].append(list(g.exterior.coords))
                    elif (
                        t.get("leisure") in ("park", "garden")
                        or t.get("landuse") == "grass"
                    ):
                        data["parks"].append(p)
                    elif t.get("place") == "square":
                        data["plazas"].append(p)
    # the lowered water surface doubles as the collision boundary for walkers.
    bridge = LineString(data["peace_bridge"]).buffer(3.2)
    data["water"] = [
        list(piece.exterior.coords)
        for ring in data["water"]
        for piece in get_parts(Polygon(ring).difference(bridge))
    ]
    print({k: len(v) for k, v in data.items()})
    Path(__file__).with_name("calgary.json").write_text(
        json.dumps(data, separators=(",", ":"))
    )


if __name__ == "__main__":
    collect(*sys.argv[1:])
