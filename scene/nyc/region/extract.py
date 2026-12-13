# /// script
# requires-python = ">=3.11"
# dependencies = ["osmium","shapely"]
# ///
"""read regional roads, airport ground access, runways and rail alignments."""

import argparse
import collections
import json
import math
import re

import osmium
from projection import BOUNDS, xy
from shapely import MultiLineString, box, line_merge

AIRPORTS = {
    "JFK": ("John F. Kennedy International", 40.6441, -73.7799, 4),
    "LGA": ("LaGuardia", 40.7724, -73.8734, 2),
    "EWR": ("Newark Liberty International", 40.6903, -74.1787, 3),
}
TERMINALS = {code: xy(lat, lon) for code, (_, lat, lon, _) in AIRPORTS.items()}
MAJOR = {"motorway", "trunk", "primary", "secondary", "tertiary"}
STREET = MAJOR | {"residential", "living_street", "unclassified", "service"}
AREA = box(*BOUNDS)


def lines(geom):
    return getattr(geom, "geoms", [geom])


def routes(pbf):
    # read track members in the subway, light rail and airport train route relations.
    selected = {}
    for rel in osmium.FileProcessor(pbf, osmium.osm.RELATION):
        tags = rel.tags
        if tags.get("route") not in ("subway", "light_rail", "monorail", "train"):
            continue
        network = tags.get("network") or ""
        name = tags.get("name", "")
        ref = tags.get("ref", "")
        if network == "NYC Subway":
            if not ref or ref.startswith("<"):
                continue
            label = ref + " train"
        elif network == "PATH" and "via" not in ref:
            label = "PATH " + ref
        elif "AirTrain" in network + name:
            label = "AirTrain JFK" if "JFK" in network + name else "AirTrain Newark"
        elif network == "Staten Island Railway":
            label = network
        elif (
            "Bergen Light Rail" in network + name
            or "Newark Light Rail" in network + name
        ):
            label = network or "Hudson–Bergen Light Rail"
        else:
            continue
        ids = {
            m.ref
            for m in rel.members
            if m.type == "w" and m.role in ("", "forward", "backward", "route")
        }
        color = tags.get("colour", "")
        if not re.fullmatch("#[a-fA-F0-9]{6}", color):
            color = "#598dcc"
        if ids and (label not in selected or len(ids) > len(selected[label][1])):
            stops = {
                m.ref
                for m in rel.members
                if m.type == "n" and m.role.startswith("stop")
            }
            selected[label] = (color, ids, stops)
    return selected


def transit(selected, tracks):
    output = []
    for name, (color, ids, _) in selected.items():
        parts = [tracks[k] for k in sorted(ids) if k in tracks]
        for chain in lines(line_merge(MultiLineString(parts)).intersection(AREA)):
            if chain.length < 350:
                continue
            points = [round(v, 1) for p in chain.simplify(3).coords for v in p]
            output.append([name, color, points])
    return output


def airports(runways):
    out = []
    for code, (name, lat, lon, count) in AIRPORTS.items():
        strips = []
        for ref, (width, parts) in runways[code].items():
            # some centerlines are split into several ways at taxiway crossings.
            ends = [v for part in parts for v in (part[0], part[-1])]
            dist, a, b = max((math.dist(a, b), a, b) for a in ends for b in ends)
            if dist < 1000:
                continue
            start, stop = ref.split("/")
            # refs are magnetic directions, so align the geometry to within half a turn.
            bearing = math.degrees(math.atan2(a[1] - b[1], a[0] - b[0]))
            if math.cos(math.radians(bearing - int(start[:2]) * 10)) < 0:
                a, b = b, a
            strips.append([start, stop, *a, *b, width])
        if len(strips) != count:
            raise ValueError((code, strips))
        out.append(
            {
                "id": code,
                "name": name,
                "runways": sorted(strips),
                "access": xy(lat, lon),
            }
        )
    return out


def restricted(tags):
    access = next(
        (
            tags[k]
            for k in ("motorcar", "motor_vehicle", "vehicle", "access")
            if k in tags
        ),
        "yes",
    )
    return (
        access
        in {
            "no",
            "private",
            "permit",
            "delivery",
            "emergency",
            "customers",
            "official",
            "agricultural",
        }
        or tags.get("area") == "yes"
    )


def road(tags, kind, points):
    key = kind.removesuffix("_link")
    link = key != kind
    if key == "service" and (
        tags.get("service") in {"driveway", "parking_aisle", "emergency_access"}
        or min(math.dist(points[0], p) for p in TERMINALS.values()) > 2300
    ):
        return
    if restricted(tags):
        return
    one = tags.get(
        "oneway",
        "yes" if key == "motorway" or tags.get("junction") == "roundabout" else "no",
    )
    if one == "-1":
        points.reverse()
    one = int(one in ("yes", "1", "true", "-1"))
    fallback = (
        1 if link else 3 if key == "motorway" else 2 if key in MAJOR or not one else 1
    )
    lanes = tags.get("lanes", "")
    n = max(1 if one else 2, min(8, int(lanes) if lanes.isdigit() else fallback))
    width = round(
        max(
            5.2,
            n * (3.6 if key == "motorway" else 3.2) + (2.5 if key in MAJOR else 1.6),
        ),
        1,
    )
    bridge = tags.get("bridge", "no") != "no"
    tunnel = tags.get("tunnel", "no") != "no" or tags.get("location") == "underground"
    layer = -1 if tunnel else 1 if bridge else 0
    name = tags.get("name") or tags.get("ref")
    if not name:
        name = (
            "Ramp to " + tags["destination:ref"]
            if link and "destination:ref" in tags
            else "Ramp"
            if link
            else "Airport access"
            if kind == "service"
            else "Local road"
        )
    return [name, width, layer, one, points, key]


def station_points(pbf, selected):
    served = collections.defaultdict(set)
    for label, (_, _, ids) in selected.items():
        for id in ids:
            served[id].add(label)
    source = osmium.FileProcessor(pbf, osmium.osm.NODE).with_filter(
        osmium.filter.IdFilter(sorted(served))
    )
    stops = collections.defaultdict(list)
    for node in source:
        name = node.tags.get("name:en") or node.tags.get("name")
        if not name:
            continue
        x, z = xy(node.lat, node.lon)
        if not (BOUNDS[0] <= x <= BOUNDS[2] and BOUNDS[1] <= z <= BOUNDS[3]):
            continue
        nearby = next((p for p in stops[name] if math.dist((x, z), p[:2]) <= 65), None)
        if nearby:
            nearby[2].update(served[node.id])
        else:
            stops[name].append((x, z, set(served[node.id])))
    points = [
        (name, x, z, sorted(routes))
        for name, pts in stops.items()
        for x, z, routes in pts
    ]
    return [p[:3] for p in points], [p[3] for p in points]


def bridges(paths):
    return [
        [round(v, 1) for p in chain.simplify(2).coords for v in p]
        for chain in lines(line_merge(MultiLineString(paths)).intersection(AREA))
        if chain.length > 40
    ]


def extract(pbf):
    selected = routes(pbf)
    included = set().union(*(ids for _, ids, _ in selected.values()))
    stations, memberships = station_points(pbf, selected)
    elevated = []
    tracks = {}
    runways = collections.defaultdict(dict)
    roads = []
    ways = (
        osmium.FileProcessor(pbf)
        .with_locations("flex_mem")
        .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
        .with_filter(osmium.filter.KeyFilter("highway", "railway", "aeroway"))
    )
    for w in ways:
        tags = w.tags
        kind = tags.get("highway", "")
        runway = tags.get("aeroway") == "runway"
        if not (runway or w.id in included or kind.removesuffix("_link") in STREET):
            continue
        points = []
        for n in w.nodes:
            if not n.location.valid():
                continue
            p = xy(n.lat, n.lon)
            if not points or p != points[-1]:
                points.append(p)
        if len(points) < 2:
            continue
        if runway:
            ref = tags.get("ref", "")
            if "/" not in ref:
                continue
            code = min(TERMINALS, key=lambda k: math.dist(points[0], TERMINALS[k]))
            if math.dist(points[0], TERMINALS[code]) > 3650:
                continue
            runways[code].setdefault(ref, (float(tags.get("width", "45")), []))[
                1
            ].append(points)
        elif w.id in included:
            tracks[w.id] = points
            if tags.get("bridge", "no") != "no" or tags.get("location") == "elevated":
                elevated.append(points)
        elif item := road(tags, kind, points):
            roads.append(item)
    print(
        "roads",
        collections.Counter(r[-1] for r in roads),
        "tracks",
        len(tracks),
        flush=True,
    )
    print("stations", len(stations), "elevated", len(elevated), flush=True)
    return {
        "stations": stations,
        "stationRoutes": memberships,
        "elevated": bridges(elevated),
        "roads": roads,
        "transit": transit(selected, tracks),
        "airports": airports(runways),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf")
    parser.add_argument("out")
    args = parser.parse_args()
    data = extract(args.pbf)
    with open(args.out, "w") as f:
        json.dump(data, f, separators=(",", ":"))
