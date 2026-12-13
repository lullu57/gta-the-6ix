# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.2.0", "shapely==2.2.0"]
# ///
"""extract downtown dubai in metres south and east of the burj khalifa.

uv run scene/dubai/collect.py /path/to/core.osm
uv run scene/dubai/collect.py /path/to/tiles

the source snapshot combines four openstreetmap api 0.6 map extracts.
download each as https://api.openstreetmap.org/api/0.6/map?bbox=<box>
and save it in the tile directory as <box>.osm. the street graph keeps
surface roads and bridge connections, with all decks at ground level.
"""

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

import osmium
from shapely import LineString, Polygon, STRtree, box

TILES = (
    "55.2514,25.1763,55.2713,25.1951",
    "55.2514,25.1951,55.2713,25.2134",
    "55.2713,25.1763,55.2931,25.1951",
    "55.2713,25.1951,55.2931,25.2134",
)
ORIGIN = (25.1972, 55.2744)
BOUNDS = (-1450, -1930, 1910, 1530)
MARGIN = 320
AREA = box(*BOUNDS)
EXTENT = AREA.buffer(MARGIN, join_style="mitre")
STREETS = {
    "primary",
    "motorway",
    "motorway_link",
    "primary_link",
    "trunk_link",
    "secondary_link",
    "tertiary_link",
    "secondary",
    "tertiary",
    "trunk",
    "unclassified",
    "residential",
    "living_street",
}
NORTH, WEST, SOUTH, EAST = EXTENT.bounds
LAT_MIN = ORIGIN[0] - SOUTH / 110780
LAT_MAX = ORIGIN[0] - NORTH / 110780
LON_MIN = ORIGIN[1] + WEST / 100800
LON_MAX = ORIGIN[1] + EAST / 100800


def extract(source):
    if source.is_file():
        return collect(str(source))
    # ways straddling two tiles share node references. osmium expects a single
    # ordered list so that all reference nodes are loaded before their ways.
    groups = {kind: {} for kind in ("node", "way", "relation")}
    for tile in TILES:
        for obj in ElementTree.parse(source / (tile + ".osm")).getroot():
            if obj.tag in groups:
                groups[obj.tag][int(obj.attrib["id"])] = obj
    root = ElementTree.Element("osm", version="0.6")
    for group in groups.values():
        root.extend(group[key] for key in sorted(group))
    with TemporaryDirectory() as work:
        path = Path(work) / "downtown.osm"
        ElementTree.ElementTree(root).write(
            path, encoding="utf-8", xml_declaration=True
        )
        return collect(str(path))


def inside(loc):
    return (
        loc.valid() and LAT_MIN <= loc.lat <= LAT_MAX and LON_MIN <= loc.lon <= LON_MAX
    )


def position(loc):
    return (
        round((ORIGIN[0] - loc.lat) * 110780, 2),
        round((loc.lon - ORIGIN[1]) * 100800, 2),
    )


def number(value):
    if not value:
        return 0
    match = re.match(r"\s*([0-9]+(?:\.[0-9]+)?)\s*(.*)", value)
    if not match:
        return 0
    amount, unit = match.groups()
    if unit.lower().startswith(("ft", "feet", "'")):
        return float(amount) * 0.3048
    return float(amount)


def street(way):
    tags = way.tags
    kind = tags.get("highway")
    name = tags.get("name:en") or tags.get("name") or tags.get("ref")
    if not name:
        name = "Interchange" if kind.endswith("_link") else "Access Road"
    name = name.replace("Sheikh Zayed Road (south)", "Sheikh Zayed Road").replace(
        "Sheikh Zayed Road (north)", "Sheikh Zayed Road"
    )
    if name == "Financial Center Road (Upper Level)":
        return
    if not name or kind not in STREETS or tags.get("area") == "yes":
        return
    if tags.get("tunnel", "no") != "no":
        return
    if tags.get("layer", "0").startswith("-") or tags.get("location") == "underground":
        return
    access = next(
        (
            tags[k]
            for k in ("motorcar", "motor_vehicle", "vehicle", "access")
            if k in tags
        ),
        "yes",
    )
    if access in ("private", "no", "emergency", "delivery", "permit", "customers"):
        return
    points = [position(n.location) for n in way.nodes if n.location.valid()]
    if len(points) < 2 or not AREA.intersects(LineString(points)):
        return
    one = tags.get("oneway") in ("yes", "1", "true", "-1")
    if tags.get("oneway") == "-1":
        points.reverse()
    lanes = int(number(tags.get("lanes"))) or (1 if one else 2)
    width = number(tags.get("width"))
    if not (4.6 <= width <= 26):
        width = 3.5 * min(lanes, 7) + (2.3 if lanes <= 2 else 1.8)
    return {
        "width": round(width, 2),
        "id": way.id,
        "name": name,
        "lanes": lanes,
        "one": one,
        "points": points,
    }


def connected(roads):
    # test connectivity in the playable rectangle, before retaining exterior stubs.
    at = defaultdict(list)
    for i, road in enumerate(roads):
        for x, y in road["points"]:
            if BOUNDS[0] <= x <= BOUNDS[2] and BOUNDS[1] <= y <= BOUNDS[3]:
                at[x, y].append(i)
    seed = next(
        p
        for r in roads
        if r["name"] == "Sheikh Mohammed bin Rashid Boulevard"
        for p in r["points"]
        if p in at
    )
    queue = list(at[seed])
    seen = set()
    while queue:
        i = queue.pop()
        if i in seen:
            continue
        seen.add(i)
        for p in roads[i]["points"]:
            queue.extend(at.pop(p, ()))
    return [roads[i] for i in sorted(seen)]


def collect(path):
    roads, buildings, parts = [], [], []
    parks, trees, paths, water = [], [], [], []
    pedestrian, plazas, pois = [], [], []
    source = osmium.FileProcessor(path).with_locations("flex_mem").with_areas()
    source = source.with_filter(
        osmium.filter.KeyFilter(
            "natural",
            "highway",
            "building",
            "building:part",
            "leisure",
            "landuse",
            "tourism",
            "place",
            "area:highway",
        )
    )
    for obj in source:
        if obj.is_node():
            if inside(obj.location):
                if obj.tags.get("natural") == "tree":
                    trees.append(position(obj.location))
                elif obj.tags.get("name") and obj.tags.get("tourism") in (
                    "museum",
                    "attraction",
                    "viewpoint",
                ):
                    pois.append(
                        {"name": obj.tags["name"], "point": position(obj.location)}
                    )
        elif obj.is_way():
            if (
                not obj.nodes
                or "highway" not in obj.tags
                or not inside(obj.nodes[0].location)
            ):
                continue
            if (
                obj.tags["highway"] == "pedestrian"
                and obj.tags.get("name")
                and obj.tags.get("area") != "yes"
            ):
                pedestrian.append(
                    {
                        "id": obj.id,
                        "name": obj.tags["name"],
                        "points": [position(n.location) for n in obj.nodes],
                    }
                )
            elif (
                obj.tags["highway"] in ("path", "footway", "pedestrian")
                and obj.tags.get("footway") not in ("crossing", "sidewalk")
                and not obj.tags.get("indoor")
                and obj.tags.get("tunnel", "no") == "no"
                and obj.tags.get("layer", "0") == "0"
                and len(obj.nodes) >= 2
            ):
                paths.append([position(n.location) for n in obj.nodes])
            elif (road := street(obj)) is not None:
                roads.append(road)
        elif obj.is_area():
            for ring in obj.outer_rings():
                if not any(inside(n.location) for n in ring):
                    continue
                tags = obj.tags
                points = [position(n.location) for n in ring][:-1]
                if len(points) < 3:
                    continue
                name = tags.get("name:en") or tags.get("name", "")
                if tags.get("natural") == "water" and tags.get("water") not in (
                    "swimming_pool",
                    "basin",
                ):
                    poly = Polygon(points).buffer(0)
                    if poly.area > 100:
                        water.append(points + [points[0]])
                    continue
                if (
                    tags.get("leisure") in ("park", "garden")
                    or tags.get("landuse") == "grass"
                ):
                    parks.append(points)
                    if tags.get("leisure") == "park" and name:
                        pois.append({"name": name, "point": position(ring[0].location)})
                elif (
                    tags.get("place") == "square"
                    or tags.get("highway") == "pedestrian"
                    or tags.get("area:highway") == "pedestrian"
                ):
                    plazas.append(points)
                elif "building" in tags or "building:part" in tags:
                    if tags.get("location") == "underground" or tags.get(
                        "building"
                    ) in ("no", "bridge", "roof"):
                        continue
                    part = "building" not in tags
                    if not part and number(tags.get("min_height")) > 2:
                        continue
                    ident = obj.orig_id() if obj.from_way() else -obj.orig_id()
                    height = number(tags.get("height"))
                    levels = number(tags.get("building:levels"))
                    item = {"id": ident, "points": points, "height": round(height, 2)}
                    if not part or name:
                        item["name"] = name
                    if levels:
                        item["levels"] = levels
                    if part:
                        item["base"] = round(
                            number(tags.get("min_height"))
                            or number(tags.get("building:min_level")) * 3.25,
                            2,
                        )
                    for key, field in (
                        ("building:material", "material"),
                        ("building:colour", "colour"),
                        ("roof:shape", "roof"),
                        ("building", "type"),
                    ):
                        value = tags.get(key)
                        if value and value not in ("flat", "yes"):
                            item[field] = value
                    (parts if part else buildings).append(item)

    buildings = unique(buildings)
    parts = unique(parts)
    outlines = [Polygon(b["points"]).buffer(0) for b in buildings]
    index = STRtree(outlines)
    # process the podium before its crown. a cantilever can overhang another building.
    for part in sorted(parts, key=lambda p: p["base"]):
        if not part["height"] and part.get("levels"):
            part["height"] = round(3.25 * part["levels"], 1)
        point = Polygon(part["points"]).representative_point()
        candidates = index.query(point, predicate="within")
        if len(candidates):
            i = min(candidates, key=lambda i: outlines[i].area)
            parent = buildings[i]
            if parent["height"] and part["base"] > parent["height"] + 4:
                continue
            part["parent"] = parent["id"]
            if part["height"] > parent["height"]:
                parent["height"] = part["height"]
                parent["source"] = "part"
    for item, poly in zip(buildings, outlines):
        if not item["height"]:
            if "levels" in item:
                item.update(height=round(item["levels"] * 3.25, 1), source="levels")
            else:
                item.update(
                    height=5 if poly.area < 90 else 16 if poly.area < 450 else 26,
                    source="estimate",
                )
    for item in buildings:
        if item["id"] == 446646206:
            item.update(
                height=int(
                    max(
                        section["height"]
                        for section in parts
                        if section.get("parent") == item["id"]
                    )
                ),
                source="landmark",
            )
    parks_index = STRtree([Polygon(p) for p in parks])
    print("building heights", Counter(b.get("source", "tag") for b in buildings))
    return {
        "attribution": "© OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright",
        "origin": ORIGIN,
        "bounds": BOUNDS,
        "roads": connected(roads),
        "buildings": buildings,
        "water": water,
        "parks": parks,
        "trees": trees,
        "paths": [
            p
            for p in paths
            if len(parks_index.query(LineString(p), predicate="intersects"))
        ],
        "pedestrian": pedestrian,
        "plazas": plazas,
        "pois": pois,
        "parts": parts,
    }


def unique(items):
    # the same ring may be tagged both as a building way and as a multipolygon.
    seen = {}
    for item in sorted(items, key=lambda b: b["id"]):
        key = tuple(sorted(item["points"]))
        if key not in seen:
            seen[key] = item
    return list(seen.values())


if __name__ == "__main__":
    result = extract(Path(sys.argv[1]))
    print({k: len(v) for k, v in result.items() if isinstance(v, list)})
    Path(__file__).with_name("dubai.json").write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n"
    )
