"""extract the local, reproducible map input from openstreetmap map.json exports.

usage: uv run scene/collect.py <scene.json> <east.json> <west.json> <south.json>
the four api.openstreetmap.org/api/0.6/map.json?bbox= extents are recorded in
toronto.json. only geometry and tags used by the offline scene builder survive.
"""

import json
import sys
from pathlib import Path

ways, nodes = {}, {}
bounds = []
for filename in sys.argv[1:]:
    tile = json.loads(Path(filename).read_bytes())
    bounds.append([tile["bounds"][k] for k in ("minlon", "minlat", "maxlon", "maxlat")])
    for e in tile["elements"]:
        if e["type"] == "node":
            nodes[e["id"]] = e
        elif e["type"] == "way":
            ways[e["id"]] = e


def position(n):
    return [
        round((43.6407061 - n["lat"]) * 111100, 2),
        round((n["lon"] + 79.3915229) * 80500, 2),
    ]


def in_district(p, margin=0):
    x, y = p
    return -530 - margin <= x <= 380 + margin and -275 - margin <= y <= 960 + margin


def number(tag, fallback=0):
    try:
        return float(tag.split()[0])
    except (ValueError, IndexError, AttributeError):
        return fallback


roads, buildings, rails, paths, parks, piers, elevated = [], [], [], [], [], [], []
shore = []
lots, gardens, platforms, trails, aisles = [], [], [], [], []
connectors = {5103833: "Bremner Boulevard", 41363028: "Bremner Boulevard"}
for key, w in sorted(ways.items()):
    t = w.get("tags", {})
    h = t.get("highway")
    name = t.get("name", connectors.get(key))
    pts = [position(nodes[n]) for n in w["nodes"]]
    if not any(in_district(p, 360) for p in pts):
        continue
    if key == 22952597:  # mainland boundary of lake ontario, relation 1206310
        shore = pts
    elif (
        h in {"primary", "secondary", "tertiary", "residential", "unclassified"}
        and name
    ):
        if t.get("bicycle") == "designated" and t.get("width") == "2":
            continue
        one = t.get("oneway") == "yes" or key in connectors
        lanes = int(number(t.get("lanes"), 1 if one else 2))
        roads.append(
            {"id": key, "name": name, "lanes": lanes, "one": one, "points": pts}
        )
    elif (
        "building" in t
        and pts[0] == pts[-1]
        and t["building"] not in ("roof", "no", "construction", "bridge")
    ):
        if t.get("location") == "underground" or number(t.get("min_height")) > 2:
            continue
        height = number(t.get("height")) or number(t.get("building:levels")) * 3.25
        buildings.append({"id": key, "height": round(height, 1), "points": pts[:-1]})
    elif t.get("leisure") == "park" and pts[0] == pts[-1]:
        parks.append(pts)
    elif (
        t.get("amenity") == "parking"
        and t.get("parking") in (None, "surface")
        and t.get("location") != "underground"
        and pts[0] == pts[-1]
    ):
        lots.append(pts)
    elif t.get("service") == "parking_aisle":
        aisles.append(pts)
    elif (t.get("landuse") == "grass" or t.get("leisure") == "garden") and pts[
        0
    ] == pts[-1]:
        gardens.append(pts)
    elif (
        t.get("public_transport") == "platform"
        and t.get("tram") == "yes"
        and pts[0] == pts[-1]
    ):
        platforms.append(pts)
    elif (
        name == "Waterfront Recreational Trail"
        or h == "cycleway"
        and t.get("surface") == "asphalt"
    ):
        trails.append(pts)
    elif h == "motorway" and name and "Gardiner" in name:
        elevated.append(pts)
    elif (
        t.get("railway") in ("rail", "tram", "miniature", "preserved")
        and t.get("tunnel") != "yes"
    ):
        rails.append([t["railway"], pts])
    elif t.get("man_made") == "pier":
        piers.append(pts)
    elif (
        h in ("footway", "path", "pedestrian", "cycleway")
        and not t.get("indoor")
        and not t.get("footway") in ("sidewalk", "crossing")
        and not t.get("tunnel")
        and number(t.get("layer")) == 0
    ) and any(in_district(p, 20) for p in pts):
        paths.append(pts)

trees = [
    position(n)
    for _, n in sorted(nodes.items())
    if n.get("tags", {}).get("natural") == "tree" and in_district(position(n), 15)
]
result = {
    "source": "© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright",
    "origin": "metres south and east of 43.6407061,-79.3915229",
    "bounds": bounds,
    "roads": roads,
    "buildings": buildings,
    "trees": trees,
    "shore": shore,
    "rails": rails,
    "paths": paths,
    "parks": parks,
    "piers": piers,
    "elevated": elevated,
    "lots": lots,
    "aisles": aisles,
    "gardens": gardens,
    "platforms": platforms,
    "trails": trails,
}
if not all(result.values()):
    raise ValueError({key: len(val) for key, val in result.items()})
Path(__file__).with_name("toronto.json").write_text(
    json.dumps(result, separators=(",", ":"))
)
