"""extract the local, reproducible map input from openstreetmap map.json exports.

usage: uv run scene/collect.py <scene.json> <east.json> <west.json> <south.json> <downtown.json>
the first four legacy exports are local files. use downtown.ql with overpass
for the new district. the compact extract in toronto.json builds fully offline.
"""

import json
import sys
from pathlib import Path

ways, nodes = {}, {}
bounds = []
for filename in sys.argv[1:]:
    tile = json.loads(Path(filename).read_bytes())
    if "bounds" in tile:
        bounds.append(
            [tile["bounds"][k] for k in ("minlon", "minlat", "maxlon", "maxlat")]
        )
    else:
        bounds.append([-79.396, 43.6368, -79.3688, 43.6594])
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
    return -1950 - margin <= x <= 380 + margin and -275 - margin <= y <= 1670 + margin


def number(tag, fallback=0):
    try:
        return float(tag.split()[0])
    except (ValueError, IndexError, AttributeError):
        return fallback


roads, buildings, rails, paths, parks, piers, elevated = [], [], [], [], [], [], []
shore = []
lots, gardens, platforms, trails, aisles = [], [], [], [], []
mall = {"towers": [], "entrances": []}
connectors = {5103833: "Bremner Boulevard", 41363028: "Bremner Boulevard"}
for key, w in sorted(ways.items()):
    t = w.get("tags", {})
    h = t.get("highway")
    name = t.get("name", connectors.get(key))
    pts = [position(nodes[n]) for n in w["nodes"]]
    if not any(in_district(p, 360) for p in pts):
        continue
    if key == 4321312:
        mall["outline"] = pts
        for node in w["nodes"][:-1]:
            tags = nodes[node].get("tags", {})
            if tags.get("entrance") and tags.get("name") == "CF Toronto Eaton Centre":
                mall["entrances"].append(position(nodes[node]))
    if key in (34545732, 54777875, 117894877):
        mall["towers"].append({"points": pts, "height": number(t["height"])})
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
# the queen subway works temporarily closed these mapped blocks. preserve the
# pre-construction alignment in the game, including the mall pedestrian bridge.
# source is the toronto osm extract from bbbike, december 5 2026.
mall["bridge"] = [[-1303.79, 922.29], [-1272.33, 924.38]]
for key, pts in [
    (
        339557020,
        [
            [-1242.45, 788.01],
            [-1248.53, 808.13],
            [-1265.03, 863.12],
            [-1267.27, 870.59],
        ],
    ),
    (446784161, [[-1267.27, 870.59], [-1284.52, 929.87]]),
    (33651798, [[-1284.52, 929.87], [-1299.26, 978.74], [-1301.68, 987.07]]),
    (
        4652077,
        [
            [-1301.68, 987.07],
            [-1304.17, 995.33],
            [-1327.47, 1074.58],
            [-1327.66, 1075.21],
            [-1329.57, 1081.86],
            [-1330, 1083.38],
        ],
    ),
]:
    if not any(r["id"] == key for r in roads):
        roads.append(
            {
                "id": key,
                "name": "Queen Street East" if key == 4652077 else "Queen Street West",
                "lanes": 4,
                "one": False,
                "points": pts,
            }
        )
result = {
    "source": "© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright",
    "origin": "metres south and east of 43.6407061,-79.3915229",
    "bounds": bounds,
    "mall": mall,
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
