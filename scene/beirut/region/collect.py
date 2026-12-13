# /// script
# requires-python = ">=3.12"
# dependencies = ["osmium==4.2.0", "numpy==2.5.5", "scipy==1.18.1", "shapely==2.2.0"]
# ///
"""derive a compact lebanon road network and scenery from a geofabrik pbf."""

import argparse
import gzip
import json
import math
import re
from pathlib import Path

import numpy as np
import osmium
import shapely as geo
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import KDTree

ROOT = Path(__file__).resolve().parent
DISTRICT = (-2700, -4000, 3750, 3500)
# widths are for one lane plus a shoulder on either side of each carriageway.
CLASSES = {
    "motorway": (3.6, 2.8, "Motorway"),
    "trunk": (3.5, 1.6, "Highway"),
    "primary": (3.4, 1, "Main road"),
    "secondary": (3.3, 0.7, "Main road"),
    "tertiary": (3.1, 0.5, "Local road"),
    "unclassified": (2.9, 0, "Local road"),
    "residential": (2.8, 0, "Local street"),
    "living_street": (2.4, 0, "Local street"),
    "service": (2.0, 0, "Access road"),
}
DESTINATIONS = (
    "Beirut",
    "Jounieh",
    "Byblos",
    "Batroun",
    "Tripoli",
    "Bsharri",
    "Cedars of God",
    "Faraya",
    "Dahr El Baidar",
    "Chtoura",
    "Zahle",
    "Anjar",
    "Baalbek",
    "Hermel",
    "Aley",
    "Sidon",
    "Jezzine",
    "Tyre",
    "Nabatieh",
    "Marjayoun",
)
# include explicitly selected civilian infrastructure only.
RUNWAYS = {515917550, 515917552, 515917553}
TERMINAL = 5037594
CEDARS = 243124726


def position(node):
    return (
        round((33.8938 - node.lat) * 111100, 1),
        round((35.5018 - node.lon) * 92350, 1),
    )


def metric(value):
    match = re.fullmatch(r"([0-9]+(?:[.,][0-9]+)?)\s*m?", value.strip())
    return float(match[1].replace(",", ".")) if match else 0.0


def name(tags):
    return next(
        (
            tags[k]
            for k in ("name:en", "name:fr", "int_name", "name", "ref")
            if k in tags and not re.search("[\u0600-\u06ff]", tags[k])
        ),
        tags.get("name", ""),
    )


def street(tags, points):
    kind = tags.get("highway", "")
    base = kind.removesuffix("_link")
    if base not in CLASSES or tags.get("area") == "yes":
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
    if access not in ("yes", "permissive", "designated", "destination", "public"):
        return
    if tags.get("oneway") == "-1":
        points.reverse()
    default = (
        "yes" if kind == "motorway" or tags.get("junction") == "roundabout" else "no"
    )
    one = tags.get("oneway", default) in ("yes", "1", "true", "-1")
    link = kind != base
    lanes = 1 if one and (link or base not in {"motorway", "trunk"}) else 2
    if tags.get("lanes", "").isdigit():
        lanes = min(6, max(1, int(tags["lanes"])))
    lane, shoulder, fallback = CLASSES[base]
    if link:
        shoulder, fallback = 1.4, "Ramp"
    width = metric(tags.get("width", "")) or lanes * lane + shoulder
    layer = 0
    if tags.get("tunnel", "no") != "no":
        layer = -1
    elif tags.get("bridge", "no") != "no":
        layer = 1
    return (
        name(tags) or fallback,
        round(min(25, max(3.9, width)), 1),
        layer,
        int(one),
        points,
    )


def bus_relations(path):
    routes = []
    for obj in osmium.FileProcessor(path, osmium.osm.RELATION):
        tags = obj.tags
        if tags.get("route") != "bus":
            continue
        color = tags.get("colour", tags.get("color", ""))
        color = {"gray": "#727782", "green": "#308858"}.get(color, color)
        if not re.fullmatch("#[A-Fa-f0-9]{6}", color):
            color = "#3879B8"
        label = tags.get("name:en") or tags.get("ref") or name(tags) or "Bus"
        if label.isdigit():
            label = "Bus " + label
        routes.append(
            (
                label,
                color,
                [
                    m.ref
                    for m in obj.members
                    if m.type == "w" and "platform" not in m.role
                ],
            )
        )
    return routes


def bus_lines(routes, segments):
    # osm routes can have missing sections. never draw a chord across a gap.
    result = []
    for label, color, members in routes:
        pieces = []
        for key in members:
            pts = segments.get(key)
            if not pts:
                continue
            if pieces:
                prev = pieces[-1]
                if prev[-1] not in (pts[0], pts[-1]) and prev[0] in (pts[0], pts[-1]):
                    prev.reverse()
                if prev[-1] == pts[-1]:
                    pts = pts[::-1]
                if prev[-1] == pts[0]:
                    prev.extend(pts[1:])
                    continue
            pieces.append(pts.copy())
        for piece in pieces:
            line = geo.LineString(piece)
            if line.length >= 150:
                result.append(
                    [
                        label,
                        color,
                        geo.get_coordinates(line.simplify(3)).ravel().tolist(),
                    ]
                )
    return result


def runway(tags, points):
    # osm way order does not always agree with the ref order.
    (x, z), (u, v) = points[0], points[-1]
    a, b = tags["ref"].split("/")
    heading = math.radians(10 * int(a))
    if math.cos(heading) * (x - u) + math.sin(heading) * (z - v) < 0:
        x, z, u, v = u, v, x, z
    return [a, b, x, z, u, v, metric(tags["width"])]


def extract(path):
    routes = bus_relations(path)
    bus_ways = {w for _, _, members in routes for w in members}
    streets, places, runways, segments = [], {}, [], {}
    terminal = None
    stops = []
    source = osmium.FileProcessor(
        path, osmium.osm.NODE | osmium.osm.WAY
    ).with_locations("flex_mem")
    for obj in source.with_filter(
        osmium.filter.KeyFilter(
            "place", "highway", "aeroway", "name:en", "public_transport"
        )
    ):
        tags = obj.tags
        if obj.is_node():
            if (
                tags.get("highway") == "bus_stop"
                or (
                    tags.get("public_transport") in ("platform", "stop_position")
                    and tags.get("bus") == "yes"
                )
            ) and name(tags):
                stops.append([name(tags), *position(obj)])
            kind = tags.get("place")
            if kind in {"city", "town", "village"}:
                label = name(tags)
                if label and (kind != "village" or label in DESTINATIONS):
                    places[label] = position(obj)
            continue
        if not ("highway" in tags or obj.id in RUNWAYS or obj.id in (TERMINAL, CEDARS)):
            continue
        points = [position(n) for n in obj.nodes if n.location.valid()]
        if len(points) != len(obj.nodes) or len(points) < 2:
            continue
        if obj.id in RUNWAYS:
            runways.append(runway(tags, points))
        elif obj.id == TERMINAL:
            terminal = geo.Polygon(points).centroid.coords[0]
        elif obj.id == CEDARS:
            places["Cedars of God"] = geo.Polygon(points).centroid.coords[0]
        if obj.id in bus_ways:
            segments[obj.id] = points.copy()
        if info := street(tags, points):
            streets.append(info)
    if len(runways) != 3 or terminal is None:
        raise ValueError("civil aviation source changed, check the BEY way IDs")
    missing = set(DESTINATIONS).difference(places)
    if missing:
        raise ValueError(f"missing places: {missing}")
    lines = bus_lines(routes, segments)
    bus_index = geo.STRtree(
        [geo.LineString(np.reshape(line, (-1, 2))) for _, _, line in lines]
    )
    stations = [
        stop
        for stop in stops
        if len(bus_index.query(geo.Point(stop[1:]), predicate="dwithin", distance=160))
    ]
    return streets, places, runways, terminal, lines, stations


def mainland():
    lines = json.loads((ROOT.parents[1] / "lebanon/lebanon-border.json").read_text())
    coasts = [line for line in lines if line[0] != line[-1]]
    if (
        len(coasts) != 2
        or coasts[0][0] != coasts[1][0]
        or coasts[0][-1] != coasts[1][-1]
    ):
        raise ValueError("expected the two mainland polylines from terrain.py")
    # allow for the coastline and border simplification in the flight atlas.
    shape = geo.Polygon(coasts[0] + coasts[1][::-1]).buffer(150)
    geo.prepare(shape)
    return shape


def edges(roads):
    # packed points keep intersections exact to a decimetre across every source way.
    lengths = np.array([len(r[-1]) for r in roads])
    points = np.concatenate([r[-1] for r in roads])
    packed = np.rint(points * 10).astype(np.int64)
    unique, indices = np.unique(
        packed[:, 0] * 10000000 + packed[:, 1] + 5000000, return_inverse=True
    )
    coords = np.column_stack((unique // 10000000, unique % 10000000 - 5000000)) / 10
    starts = np.ones(len(points), dtype=bool)
    starts[np.cumsum(lengths) - 1] = False
    a = indices[starts]
    b = indices[1:][starts[:-1]]
    two = np.repeat([not r[3] for r in roads], lengths - 1)
    return coords, indices, np.r_[a, b[two]], np.r_[b, a[two]]


def connected(streets, country):
    coords, indices, a, b = edges(streets)
    inside = geo.contains_xy(country, coords[:, 0], coords[:, 1])
    mask = inside[a] & inside[b]
    graph = csr_matrix(
        (mask[mask], (a[mask], b[mask])), shape=(len(coords), len(coords))
    )
    _, component = connected_components(graph, connection="strong")
    keep = component == np.bincount(component).argmax()
    print(f"{keep.sum()} of {len(keep)} vertices on the main round-trip network")
    shared = np.bincount(indices) > 1
    offset = 0
    roads = []
    for label, width, layer, one, points in streets:
        ids = indices[offset : offset + len(points)]
        offset += len(points)
        # simplify only the spans between shared nodes, never across a turn.
        start, span = None, []
        for i, j in enumerate(ids):
            if keep[j] and start is None:
                start = i
            if start is None:
                continue
            end = i == len(ids) - 1 or not keep[ids[i + 1]]
            if shared[j] or end:
                section = points[start : i + 1]
                if len(section) > 2:
                    section = list(
                        geo.LineString(section)
                        .simplify(2.4, preserve_topology=False)
                        .coords
                    )
                for p in section:
                    if not span or p != span[-1]:
                        span.append(p)
                start = i
            if end:
                if len(span) > 1:
                    roads.append((label, width, layer, one, span))
                start, span = None, []
    return roads


def validate(roads, places, runways, terminal):
    coords, _, a, b = edges(roads)
    # compute shortest distances in both directions on the actual exported graph.
    dist = np.linalg.norm(coords[a] - coords[b], axis=1)
    if np.any(dist <= 0):
        raise ValueError("zero length edge")
    # some ways share a short section, count each directed edge once.
    ids = np.unique(a * len(coords) + b, return_index=True)[1]
    graph = csr_matrix((dist[ids], (a[ids], b[ids])), shape=(len(coords), len(coords)))
    tree = KDTree(coords)
    labels = list(dict.fromkeys([*DESTINATIONS, *sorted(places)]))
    offsets, destinations = tree.query([places[k] for k in labels] + [terminal])
    outward = dijkstra(graph, indices=destinations[0])
    returning = dijkstra(graph.T, indices=destinations[0])
    if not np.all(np.isfinite(outward + returning)):
        raise ValueError("not all road vertices have a return route to Beirut")
    result = []
    for label, offset, dest in zip([*labels, "BEY"], offsets, destinations):
        if label in DESTINATIONS or label == "BEY":
            if offset > 600:
                raise ValueError(
                    f"{label} too far from reachable network ({offset:.1f} m)"
                )
            print(
                f"{label:18s} {offset:4.0f}m away {outward[dest] / 1000:6.1f}km out {returning[dest] / 1000:6.1f}km back {coords[dest].tolist()}"
            )
        if label != "BEY" and offset < 600:
            result.append([label, *coords[dest].tolist()])
    airport = {
        "id": "BEY",
        "name": "Beirut-Rafic Hariri International Airport",
        "runways": sorted(runways),
        "access": coords[destinations[-1]].tolist(),
    }
    print(f"{len(roads)} roads, {len(coords)} unique points")
    return result, airport


def building_boxes(batch, country, avenues, towns, street_index, clearances):
    # form oriented boxes, scaling irregular footprints towards their original area.
    footprints, heights = zip(*batch)
    points = np.concatenate(footprints)
    polys = geo.polygons(
        geo.linearrings(
            points,
            indices=np.repeat(np.arange(len(footprints)), list(map(len, footprints))),
        )
    )
    areas = geo.area(polys)
    valid = (areas > 30) & (areas < 35000) & geo.is_valid(polys)
    if not valid.any():
        return []
    # geos can signal floating point division for parallel edges even when the
    # resulting rectangle is sound. explicitly check the returned coordinates.
    with np.errstate(divide="ignore", invalid="ignore"):
        rects = geo.oriented_envelope(polys[valid])
    corners = geo.get_coordinates(rects).reshape(-1, 5, 2)
    if not np.isfinite(corners).all() or len(corners) != len(rects):
        raise ValueError("invalid enclosing rectangle")
    centers = (corners[:, 0] + corners[:, 2]) / 2
    x, z = centers.T
    lengths = np.linalg.norm(np.diff(corners[:, :3], axis=1), axis=2)
    scale = np.minimum(0.97, np.sqrt(areas[valid] / lengths.prod(axis=1)))
    lengths *= scale[:, None]
    heights = np.array(heights)[valid]
    north, east, south, west = DISTRICT
    outside = (x < north) | (x > south) | (z < east) | (z > west)
    keep = outside & (lengths.min(axis=1) > 3.5) & geo.contains_xy(country, x, z)
    # prefer actual street frontage in towns and along arterial roads, with a hard
    # cap on total boxes so the pack is practical on phones.
    local = towns.query(centers)[0]
    arterial = avenues.query(centers)[0]
    score = (
        np.minimum(arterial, local / 12)
        - np.minimum(40, np.sqrt(areas[valid]) * 0.9)
        - np.minimum(30, heights)
    )
    candidates = np.flatnonzero(keep & (score < 165))
    if not len(candidates):
        return []
    footprints = (
        centers[:, None, :] + (corners - centers[:, None, :]) * scale[:, None, None]
    )
    boxes = geo.polygons(footprints[candidates])
    i, j = street_index.query(boxes, predicate="dwithin", distance=13)
    distance = geo.distance(boxes[i], street_index.geometries[j])
    keep[candidates[i[distance < clearances[j]]]] = False
    angle = np.arctan2(*(corners[:, 1] - corners[:, 0]).T[::-1])
    records = []
    for k in candidates[keep[candidates]]:
        h = heights[k]
        if not h:
            floors = (
                (1 if local[k] > 1000 else 2)
                + int((x[k] + z[k]) % 3)
                + int(lengths[k].prod() > 240)
            )
            h = floors * 3.2
        w, d = lengths[k]
        records.append(
            (
                float(score[k]),
                [
                    round(float(x[k]), 1),
                    round(float(z[k]), 1),
                    round(float(w), 1),
                    round(float(d), 1),
                    round(float(h), 1),
                    round(float(angle[k]), 3),
                ],
            )
        )
    return records


def scenery(path, country, roads, places):
    towns = KDTree([p[1:] for p in places])
    avenues = KDTree(
        np.concatenate(
            [
                r[-1]
                for r in roads
                if r[1] >= 6.6 or r[0] in {"Main road", "Highway", "Ramp"}
            ]
        )
    )
    surface = [r for r in roads if r[2] >= 0]
    street_index = geo.STRtree([geo.LineString(r[-1]) for r in surface])
    clearances = np.array([r[1] / 2 + 0.5 for r in surface])
    candidates, batch = [], []

    def flush():
        candidates.extend(
            building_boxes(batch, country, avenues, towns, street_index, clearances)
        )
        batch.clear()

    source = osmium.FileProcessor(
        path, osmium.osm.NODE | osmium.osm.WAY
    ).with_locations("flex_mem")
    for way in source.with_filter(osmium.filter.KeyFilter("building")):
        if not way.is_way() or not way.is_closed() or len(way.nodes) < 4:
            continue
        tags = way.tags
        kind = tags["building"]
        if (
            kind
            in ("no", "roof", "construction", "ruins", "shed", "greenhouse", "military")
            or "military" in tags
        ):
            continue
        height = (
            metric(tags.get("height", ""))
            or metric(tags.get("building:levels", "")) * 3.2
        )
        if not 2 < height < 250:
            height = {
                "warehouse": 8,
                "industrial": 8,
                "garage": 3.5,
                "house": 6.4,
                "apartments": 16,
            }.get(kind, 0)
        points = [position(n) for n in way.nodes if n.location.valid()]
        if len(points) != len(way.nodes):
            continue
        batch.append((points, height))
        if len(batch) == 16000:
            flush()
    if batch:
        flush()
    print(f"{len(candidates)} candidate boxes")
    boxes = [row for _, row in sorted(candidates)[:164000]]
    boxes.sort(key=lambda row: (row[0] // 256, row[1] // 256, row[0], row[1]))
    return boxes


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pbf", type=Path)
    parser.add_argument("--out", type=Path, default=ROOT / "world.json.gz")
    args = parser.parse_args()
    streets, places, runways, terminal, transit, stations = extract(args.pbf)
    print(
        f"{len(streets)} candidate roads, {len(places)} places, {len(transit)} bus lines"
    )
    country = mainland()
    roads = connected(streets, country)
    del streets
    places, airport = validate(roads, places, runways, terminal)
    buildings = scenery(args.pbf, country, roads, places)
    print(f"{len(buildings)} buildings, {len(stations)} stops")
    flat = [[*r[:-1], [v for p in r[-1] for v in p]] for r in roads]
    bounds = [round(n) for n in country.buffer(2000).bounds]
    data = {
        "bounds": bounds,
        "roads": flat,
        "buildings": buildings,
        "airports": [airport],
        "places": places,
        "transit": transit,
        "stations": stations,
    }
    raw = json.dumps(
        data, ensure_ascii=False, separators=(",", ":"), allow_nan=False
    ).encode()
    blob = gzip.compress(raw, compresslevel=6, mtime=0)
    print(f"{len(raw):,} bytes, {len(blob):,} gzipped")
    args.out.write_bytes(blob)


if __name__ == "__main__":
    main()
