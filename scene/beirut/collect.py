# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.2.0", "shapely==2.2.0", "text-unidecode==1.3"]
# ///
"""build the beirut driving map from a local bbbike pbf and cached aub pages."""

import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

import osmium
from shapely import (
    LineString,
    Point,
    Polygon,
    STRtree,
    box,
    get_parts,
    polygonize,
    union_all,
)
from shapely.ops import split
from text_unidecode import unidecode

ORIGIN = (33.8938, 35.5018)
BOUNDS = (-2700, -3500, 3750, 4000)
AREA = box(*BOUNDS)
EXTENT = AREA.buffer(550, join_style="mitre")
AUB = "https://services3.arcgis.com/tuNLpt6Wfhd22qmO/ArcGIS/rest/services/Building_2023_21022025/FeatureServer/0"
AUB_COUNT = 18070
ATTRIBUTION = (
    "The Beirut Built Environment Database, by the Beirut Urban Lab (American University of Beirut) "
    "and Lebanon's National Council for Scientific Research (CNRS). "
    "© OpenStreetMap contributors, https://www.openstreetmap.org/copyright. "
    "Open Database License 1.0, https://opendatacommons.org/licenses/odbl/1-0/"
)
MAJOR = {"motorway", "trunk", "primary", "secondary", "tertiary"}
MINOR = {"residential", "living_street", "unclassified", "service"}


def point(lon, lat):
    return (round((ORIGIN[0] - lat) * 111100, 2), round((lon - ORIGIN[1]) * 92350, 2))


def position(node):
    return point(node.location.lon, node.location.lat)


def coords(shape):
    return [(round(x, 2), round(y, 2)) for x, y in shape.coords]


def buildings(cache):
    result, seen = [], set()
    for offset in range(0, AUB_COUNT, 2000):
        page = cache / f"aub-{offset:05d}.geojson"
        if not page.exists():
            url = (
                f"{AUB}/query?where=1%3D1&outFields=OBJECTID%2CBuilding_Hight_m"
                "&returnGeometry=true&outSR=4326&geometryPrecision=7&orderByFields=OBJECTID"
                f"&resultOffset={offset}&resultRecordCount=2000&f=geojson"
            )
            with urlopen(url, timeout=60) as response:
                data = json.load(response)
            if not data.get("features"):
                raise ValueError(f"missing buildings on page {offset}")
            page.write_text(json.dumps(data))
        for feature in json.loads(page.read_text())["features"]:
            attrs = feature["properties"]
            ident = attrs["OBJECTID"]
            if ident in seen:
                raise ValueError(f"duplicate building in source pages: {ident}")
            seen.add(ident)
            geometry = feature["geometry"]
            polygons = geometry["coordinates"]
            if geometry["type"] == "Polygon":
                polygons = [polygons]
            piece = 0
            for rings in polygons:
                footprint = Polygon([point(*p) for p in rings[0]])
                if not footprint.is_valid:
                    footprint = footprint.buffer(0)
                for poly in get_parts(footprint):
                    if poly.area < 1 or not AREA.intersects(poly):
                        continue
                    height = attrs["Building_Hight_m"]
                    # preserve the object id on the first shell of multipart features.
                    item = {
                        "id": ident + piece * 100000,
                        "name": "",
                        "points": coords(poly.exterior)[:-1],
                        "height": height,
                    }
                    if height <= 0:
                        item.update(
                            height=6 if poly.area < 100 else 15, source="estimate"
                        )
                    result.append(item)
                    piece += 1
    ids = {b["id"] for b in result}
    if len(seen) != AUB_COUNT or len(ids) != len(result) or not ids.issuperset(seen):
        raise ValueError(f"incomplete building inventory, received {len(seen)} ids")
    return result


def label(tags):
    for key in ("name:en", "name:fr", "name", "ref"):
        text = tags.get(key, "")
        if text and not re.search("[\u0600-\u06ff]", text):
            return text
    return unidecode(tags.get("name", "")).strip()


def road(way, points):
    tags = way.tags
    kind = tags["highway"]
    base = kind.removesuffix("_link")
    if base not in MAJOR and kind not in MINOR:
        return
    if kind == "service" and tags.get("service") not in (None, "alley"):
        return
    access = next(
        (
            tags[k]
            for k in ("motorcar", "motor_vehicle", "vehicle", "access")
            if k in tags
        ),
        "yes",
    )
    if access not in ("yes", "designated", "permissive", "destination", "public"):
        return
    if not AREA.intersects(LineString(points)):
        return
    if tags.get("oneway") == "-1":
        points.reverse()
    one = tags.get(
        "oneway",
        "yes" if kind == "motorway" or tags.get("junction") == "roundabout" else "no",
    ) in ("yes", "1", "true", "-1")
    default = 1 if one or kind == "service" else 2
    lanes = max(
        1, min(6, int(tags["lanes"]) if tags.get("lanes", "").isdigit() else default)
    )
    wide = base in MAJOR
    width = max(4.3 if wide else 3.9, lanes * (3.35 if wide else 2.9))
    name = label(tags) or ("Ramp" if kind.endswith("_link") else "Local street")
    item = {
        "id": way.id,
        "name": name,
        "lanes": lanes,
        "one": one,
        "width": round(width, 2),
        "points": points,
    }
    for key in ("bridge", "tunnel"):
        if tags.get(key, "no") != "no":
            item[key] = True
    if tags.get("layer", "0") != "0":
        item["layer"] = int(tags["layer"])
    return item


def connected(roads):
    # crossing lines only connect at shared osm vertices, preserving underpasses.
    at = defaultdict(list)
    for i, item in enumerate(roads):
        for x, y in item["points"]:
            if BOUNDS[0] <= x <= BOUNDS[2] and BOUNDS[1] <= y <= BOUNDS[3]:
                at[x, y].append(i)
    queue = list(at[min(at, key=lambda p: p[0] ** 2 + p[1] ** 2)])
    seen = set()
    while queue:
        i = queue.pop()
        if i not in seen:
            seen.add(i)
            for p in roads[i]["points"]:
                queue.extend(at.pop(p, ()))
    return [roads[i] for i in sorted(seen)]


def water(lines):
    # polygonize with the rectangle, taking the component touching the open sea.
    edges = union_all([EXTENT.exterior, *lines]).intersection(EXTENT)
    north, west, _, east = EXTENT.bounds
    sea = next(
        p
        for p in get_parts(polygonize(get_parts(edges)))
        if p.covers(Point(north, west))
    )
    if sea.covers(AREA.centroid):
        raise ValueError("coastline did not separate beirut from the mediterranean")
    # split through offshore rocks so a simple-ring consumer keeps the islands dry.
    pieces = [sea]
    for ring in sea.interiors:
        x = Polygon(ring).representative_point().x
        cut = LineString([(x, west - 1), (x, east + 1)])
        pieces = [s for piece in pieces for s in split(piece, cut).geoms]
    return [coords(p.exterior)[:-1] for p in pieces]


def collect(path):
    parks, paths, trees, plazas = [], [], [], []
    pedestrian, pois, roads, coast = [], [], [], []
    source = osmium.FileProcessor(path).with_locations("flex_mem").with_areas()
    for obj in source.with_filter(
        osmium.filter.KeyFilter(
            "natural", "highway", "leisure", "landuse", "place", "tourism"
        )
    ):
        tags = obj.tags
        if obj.is_node():
            p = position(obj)
            if not (BOUNDS[0] <= p[0] <= BOUNDS[2] and BOUNDS[1] <= p[1] <= BOUNDS[3]):
                continue
            if tags.get("natural") == "tree":
                trees.append(p)
            elif tags.get("tourism") in ("attraction", "museum", "viewpoint") and label(
                tags
            ):
                pois.append({"name": label(tags), "point": p})
        elif obj.is_way():
            if "highway" not in tags and tags.get("natural") != "coastline":
                continue
            points = [position(n) for n in obj.nodes if n.location.valid()]
            if len(points) < 2:
                continue
            if tags.get("natural") == "coastline":
                coast.append(LineString(points))
            elif tags.get("area") != "yes":
                if tags.get("highway") in ("pedestrian", "footway", "path"):
                    if AREA.intersects(LineString(points)):
                        paths.append(points)
                        if tags["highway"] == "pedestrian" and label(tags):
                            pedestrian.append(
                                {"id": obj.id, "name": label(tags), "points": points}
                            )
                elif item := road(obj, points):
                    roads.append(item)
        elif obj.is_area():
            park = (
                tags.get("leisure") in ("park", "garden")
                or tags.get("landuse") in ("grass", "village_green", "forest")
                or tags.get("natural") == "wood"
            )
            if (
                not park
                and tags.get("place") != "square"
                and tags.get("highway") != "pedestrian"
            ):
                continue
            for ring in obj.outer_rings():
                points = [position(n) for n in ring][:-1]
                if len(points) >= 3 and AREA.intersects(Polygon(points)):
                    (parks if park else plazas).append(points)
                    if label(tags):
                        pois.append({"name": label(tags), "point": points[0]})
    park_index = STRtree([Polygon(p) for p in parks])
    return {
        "attribution": ATTRIBUTION,
        "origin": ORIGIN,
        "bounds": BOUNDS,
        "roads": connected(roads),
        "water": water(coast),
        "buildings": buildings(path.parent),
        "parks": parks,
        "trees": trees,
        "plazas": plazas,
        "pedestrian": pedestrian,
        "pois": pois,
        "parts": [],
        "paths": [
            p
            for p in paths
            if len(park_index.query(LineString(p), predicate="intersects"))
        ],
    }


if __name__ == "__main__":
    result = collect(Path(sys.argv[1]))
    print({k: len(v) for k, v in result.items() if isinstance(v, list)})
    Path(__file__).with_name("beirut.json").write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n"
    )
