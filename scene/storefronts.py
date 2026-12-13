"""project street-level commerce onto the road-facing bays of its building."""

from collections import defaultdict

from shapely import LineString, Point, STRtree, prepare


def build(g, city, *, exclude=None):
    if exclude is None:
        exclude = set(g.landmark_bases) | {4321312, 14744491}
    sites = city.data.get("retail", [])
    index = STRtree([Point(x, y) for x, y, _ in sites])
    prepare(city.structures)
    # one mapped business gets at most one sign, even at a corner or where
    # the survey has overlapping footprints for a tower and its podium.
    matches = {}
    for shape, height, key in city.buildings:
        if height < 4.6 or key in exclude:
            continue
        nearby = index.query(shape, predicate="dwithin", distance=1.6)
        if not len(nearby):
            continue
        for a, axis, out, length in g.masonry_faces(shape):
            if length < 6.8:
                continue
            count = max(1, round(length / 10))
            width = length / count
            for site in nearby:
                x, y, _ = sites[site]
                pos = g.point((x, y))
                along = (pos - a).dot(axis)
                if not -1 < along < length + 1:
                    continue
                bay = min(count - 1, max(0, int(along / width)))
                centre = a + axis * ((bay + 0.5) * width)
                distance = (pos - centre).length
                if distance > 17 or site in matches and distance >= matches[site][0]:
                    continue
                # reject party walls, courtyards and façades facing away from the street.
                if city.structures.intersects(Point((centre + out * 1.2)[:2])):
                    continue
                ray = LineString([centre[:2], (centre + out * 20)[:2]])
                if city.roadway.intersects(ray):
                    matches[site] = (distance, centre, out, width)

    # reserve the nearest bay first. avoid repeated names within a block and
    # use unlettered displays for additional businesses of the same kind.
    seen = defaultdict(list)
    occupied = set()
    for site in sorted(matches, key=lambda i: (matches[i][0], i)):
        _, centre, out, width = matches[site]
        slot = tuple(round(v) for v in centre[:2])
        if slot in occupied:
            continue
        occupied.add(slot)
        start = 0 if sites[site][2] == "food" else 6
        seed = slot[0] * 17 + slot[1] * 31
        for i in range(6):
            tile = start + (seed + i) % 6
            if all((v - centre).length > 75 for v in seen[tile]):
                seen[tile].append(centre)
                break
        else:
            tile = 12 + seed % 4
        front(g, centre, out, width - 0.24, tile)
    print(f"{len(occupied)} storefronts from {len(sites)} mapped businesses")


def front(g, centre, out, width, tile):
    # use the outward normal, independent of winding, so letters read left to right.
    axis = g.up.cross(out)
    a = centre - axis * (width / 2)
    b = centre + axis * (width / 2)
    x, y = tile % 4, tile // 4
    u, v = (x + 0.004) / 4, 1 - (y + 0.008) / 4
    right, bottom = (x + 0.996) / 4, 1 - (y + 0.992) / 4
    seam = 1 - (y + 68 / 320) / 4
    for depth, lo, hi, low, high in (
        (0.38, 0.12, 3.43, bottom, seam),
        (0.62, 3.43, 4.32, seam, v),
    ):
        p, q = a + out * depth, b + out * depth
        g.quad(
            "shopfront",
            g.point(p, lo),
            g.point(q, lo),
            g.point(q, hi),
            g.point(p, hi),
            uv=[(u, low), (right, low), (right, high), (u, high)],
        )
        for edge in (a, b):
            g.wall("dark", edge, edge + out * depth, lo, hi)
        if depth > 0.5:
            for z in (lo, hi):
                g.quad(
                    "dark", g.point(a, z), g.point(b, z), g.point(q, z), g.point(p, z)
                )
