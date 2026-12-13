# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.2.0", "shapely==2.2.0"]
# ///
"""extract the embarcadero, financial district and northern soma in blender axes."""

import json
import re
import sys
from pathlib import Path

import osmium
from region.coordinates import CORE, LAT, LON, local
from shapely import LineString, Point, Polygon, box, get_parts, union_all
from shapely.ops import polygonize

N, E, S, W = CORE
bounds = (N, -W, S, -E)
area = box(*bounds)
margin = area.buffer(40, join_style="mitre")
roads, buildings, parks, paths, plazas, shops, trees, coast = (
    [],
    [],
    [],
    [],
    [],
    [],
    [],
    [],
)
towers = {24222973: 260, 431972186: 326, 558731934: 74}


def number(t, key):
    n = re.match(r"[\d.]+", t.get(key, ""))
    if not n:
        return 0
    return float(n[0]) * (0.3048 if "'" in t[key] or "ft" in t[key] else 1)


def xy(node):
    x, z = local(node.lat, node.lon)
    return (x, -z)


def retail(t, pt):
    if t.get("amenity") in (
        "restaurant",
        "cafe",
        "bar",
        "fast_food",
        "pub",
        "ice_cream",
    ):
        shops.append([*pt, "food"])
    elif t.get("shop") not in (None, "no", "vacant"):
        shops.append([*pt, "shop"])


def street(t, p, i):
    h = t["highway"]
    if h in ("footway", "path", "pedestrian") and "indoor" not in t:
        if t.get("area") == "yes" and len(p) > 3:
            plazas.append(p)
        elif t.get("footway") != "sidewalk":
            paths.append(p)
    if h not in (
        "trunk",
        "primary",
        "secondary",
        "tertiary",
        "unclassified",
        "residential",
        "living_street",
        "primary_link",
        "secondary_link",
        "tertiary_link",
        "trunk_link",
    ):
        return
    if (
        t.get("motor_vehicle", t.get("access")) in ("private", "no")
        or t.get("tunnel", "no") != "no"
        or t.get("area") == "yes"
    ):
        return
    one = t.get("oneway") in ("yes", "true", "1", "-1")
    lanes = min(6, number(t, "lanes") or (1 if one else 2))
    width = round(lanes * 3.4 + 2.2, 1)
    roads.append(
        {
            "id": i,
            "name": t.get("name", t.get("ref", "Access Road")),
            "one": one,
            "lanes": lanes,
            "width": width,
            "points": p[::-1] if t.get("oneway") == "-1" else p,
        }
    )


def collect(source):
    for obj in (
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
    ):
        t = obj.tags
        if obj.is_node():
            p = xy(obj)
            if area.contains(Point(p)):
                retail(t, p)
                if t.get("natural") == "tree":
                    trees.append(p)
        elif obj.is_way():
            if len(obj.nodes) < 2:
                continue
            if t.get("natural") == "coastline":
                coast.append(LineString([xy(n) for n in obj.nodes]))
            elif "highway" in t and margin.distance(Point(xy(obj.nodes[0]))) < 600:
                p = [xy(n) for n in obj.nodes]
                if area.intersects(LineString(p)):
                    street(t, p, obj.id)
        elif obj.is_area():
            for ring in obj.outer_rings():
                if margin.distance(Point(xy(ring[0]))) > 250:
                    continue
                shape = Polygon([xy(n) for n in ring]).buffer(0)
                if not area.intersects(shape):
                    continue
                for part in get_parts(shape):
                    if part.area < 4:
                        continue
                    p = list(part.exterior.coords)[:-1]
                    retail(t, part.representative_point().coords[0])
                    if (
                        t.get("building") not in (None, "no", "roof", "bridge")
                        and t.get("location") != "underground"
                    ):
                        i = obj.orig_id() if obj.from_way() else -obj.orig_id()
                        # the low anchorage under the elevated i-80 approach would
                        # obscure the lower lanes in the levelled district mesh.
                        if i == 192328863:
                            continue
                        h = (
                            number(t, "height")
                            or 3.5 * number(t, "building:levels")
                            or (5 if part.area < 90 else 16 if part.area < 400 else 24)
                        )
                        buildings.append(
                            {
                                "id": i,
                                "name": t.get("name", ""),
                                "height": round(towers.get(i, h), 1),
                                "points": p,
                            }
                        )
                    elif (
                        t.get("leisure") in ("park", "garden")
                        or t.get("landuse") == "grass"
                    ):
                        parks.append(p)
                    elif t.get("place") == "square":
                        plazas.append(p)
    # split the eastern edge along the actual seawall and keep all piers on land.
    clip = area.buffer(520, join_style="mitre")
    boundary = union_all([clip.boundary, union_all(coast).intersection(clip)])
    ocean = next(poly for poly in polygonize(boundary) if poly.contains(Point(0, 1100)))
    assert ocean.area < clip.area * 0.55 and not ocean.contains(Point(0, 0))
    survey = {
        "attribution": "© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright",
        "origin": [LAT, LON],
        "bounds": bounds,
        "roads": roads,
        "buildings": buildings,
        "water": [list(ocean.exterior.coords)],
        "parks": parks,
        "trees": trees,
        "paths": paths,
        "plazas": plazas,
        "retail": shops,
        "parts": [],
        "pedestrian": [],
        "pois": [],
    }
    print({k: len(v) for k, v in survey.items()})
    Path(__file__).with_name("sf.json").write_text(
        json.dumps(survey, separators=(",", ":"))
    )


if __name__ == "__main__":
    collect(sys.argv[1])
