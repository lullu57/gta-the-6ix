"""nathan phillips square, in the toronto snapshot's south/east metre grid."""

import itertools
import math

from shapely import Point, Polygon, box, constrained_delaunay_triangles, union_all

# osm pool 25795356 and art installation 851806479, looking from queen street.
POOL = [(-1290.77, 627.11), (-1306.42, 679.48), (-1277.64, 688.11), (-1261.98, 635.73)]
ARCHES = [
    ((-1302.36, 656.82), (-1268.18, 666.52)),
    ((-1304.49, 665.16), (-1271.76, 674.73)),
    ((-1306.49, 673.62), (-1274.28, 682.79)),
]


def lettering(g):
    # toronto.ca/city-government/awards-tributes/tributes/toronto-sign/
    # the word spans 22 m. the medicine wheel and leaf flank the seven letters.
    origin = g.point((-1297.45, 640.4), 0.35)
    east = g.point((-7.15, 25.32)).normalized()
    front = east.cross(g.up)

    def at(x, y, d=0):
        return origin + east * x + g.up * y + front * d

    def face(shape, centre, colour):
        uv = ((colour + 0.5) / 12, 0.5)
        for tri in constrained_delaunay_triangles(shape).geoms:
            for depth in (-0.5, 0.5):
                verts = tuple(
                    at(centre + x, y, depth) for x, y in tri.exterior.coords[:3]
                )
                g.batches["nathanLights"].append((verts, [uv] * 3))
        for ring in (shape.exterior, *shape.interiors):
            pts = list(ring.coords)
            for (x, y), (u, v) in itertools.pairwise(pts):
                g.quad(
                    "navy",
                    at(centre + x, y, -0.5),
                    at(centre + u, v, -0.5),
                    at(centre + u, v, 0.5),
                    at(centre + x, y, 0.5),
                )

    # proper counters through the full metre of the o's and the bowl of the r.
    disc = Point(0, 1.5).buffer(1.5, quad_segs=14)
    letters = {
        "T": box(-1.33, 2.28, 1.33, 3).union(box(-0.41, 0, 0.41, 2.28)),
        "O": disc.difference(Point(0, 1.5).buffer(0.75, quad_segs=12)),
        "N": Polygon(
            [
                (-1.37, 0),
                (-1.37, 3),
                (-0.59, 3),
                (0.6, 1.3),
                (0.6, 3),
                (1.37, 3),
                (1.37, 0),
                (0.6, 0),
                (-0.6, 1.72),
                (-0.6, 0),
            ]
        ),
        "R": union_all(
            [
                box(-1.28, 0, -0.49, 3),
                box(-0.5, 1, 0.23, 3),
                Point(0.23, 2).buffer(1, quad_segs=10),
                Polygon([(-0.38, 1.18), (0.48, 1.18), (1.37, 0), (0.41, 0)]),
            ]
        ).difference(box(-0.49, 1.66, 0.21, 2.34).union(Point(0.21, 2).buffer(0.34))),
    }
    for i, c in enumerate("TORONTO"):
        face(letters[c], (i - 3) * 3.16, i)
    half = [
        (0, 3),
        (0.33, 2.4),
        (0.61, 2.57),
        (0.47, 1.59),
        (0.98, 2.07),
        (1.06, 1.81),
        (1.54, 1.9),
        (1.38, 1.42),
        (1.63, 1.34),
        (0.79, 0.68),
        (0.9, 0.43),
        (0.075, 0.54),
        (0.09, 0),
    ]
    face(Polygon(half + [(-x, y) for x, y in reversed(half[1:])]), 12.73, 7)
    wheel = Point(0, 1.5).buffer(1.43, quad_segs=12)
    for i, colour in enumerate((8, 9, 10, 11)):
        x, y = (-1.5 if i % 2 == 0 else 0), (1.5 if i < 2 else 0)
        face(wheel.intersection(box(x, y, x + 1.5, y + 1.5)), -12.64, colour)
    g.box("dark", at(0, -0.17), 28.9, 1.72, 0.34, math.atan2(east.y, east.x), 4)
    for i in range(-8, 9):
        g.add_obstacle(at(i * 1.68, 0), 0.87)


def city_hall(g, city):
    # the two concave glazed elevations meet fluted concrete outer walls.
    centre = g.point((-1420.6, 608.67))
    for p in city.data["details"]:
        if p["landmark"] != "city_hall" or p["height"] < 30:
            continue
        poly = Polygon(p["points"])
        top = p["height"]
        glass = p["material"] == "glass"
        g.edges("slate" if glass else "concrete", poly, 8, top, 30 if glass else 6)
        g.surface("stone", poly, top)
        points = [g.point(x) for x in p["points"]]
        for a, b in zip(points, points[1:] + points[:1]):
            axis = (b - a).normalized()
            out = axis.cross(g.up) if poly.exterior.is_ccw else g.up.cross(axis)
            if ((a - centre).dot(out) < 0) != glass:
                continue
            if glass:
                floors = round((top - 8) / 3.42)
                for i in range(1, floors + 1):
                    h = 8 + (top - 8) * i / floors
                    g.wall("rim", a + out * 0.16, b + out * 0.16, h - 0.4, h)
            else:
                count = max(1, round((b - a).length / 1.48))
                for i in range(count):
                    mid = a.lerp(b, (i + 0.5) / count) + out * 0.16
                    g.box(
                        "tower",
                        mid + g.up * ((top + 8) / 2),
                        0.39,
                        0.45,
                        top - 8,
                        math.atan2(axis.y, axis.x),
                        6,
                    )
    # the council chamber floats on a narrower, glazed drum.
    g.revolved(
        centre,
        [
            (8, 13, "glass"),
            (13, 13, "stone"),
            (15.9, 22.4, "tower"),
            (17.6, 23.7, "steel"),
            (18, 23.7, "rim"),
            *[
                (
                    18 + 7 * math.sin(i * math.pi / 20),
                    23.7 * math.cos(i * math.pi / 20),
                    "rim",
                )
                for i in range(1, 11)
            ],
        ],
        64,
    )


def build(g, city):
    city_hall(g, city)
    # low rink pavilion with a timber fascia and glazed frontage by the pool.
    for shape, _, key in city.buildings:
        if key != 25822671:
            continue
        g.edges("entryglass", shape, 0, 3.18, 5.2)
        roof = shape.buffer(1.25, join_style="mitre")
        g.surface("stone", roof, 3.6)
        g.surface("dark", roof.difference(shape), 3.18)
        g.edges("wood", roof, 3.18, 3.6, 2.5)
        for a, axis, out, length in g.masonry_faces(shape):
            count = round(length / 3)
            for i in range(count):
                p = a + axis * (length * i / count) + out * 0.11
                g.tube("concrete", p, p + g.up * 3.2, 0.15, 6)
            if out.y > 0.85:
                g.lightbox(
                    "skates",
                    a + axis * (length / 2) + out * 1.28 + g.up * 3.37,
                    out,
                    6.4,
                    0.71,
                )
    pool = Polygon(POOL)
    edge = pool.buffer(0.5, join_style="mitre")
    g.surface("nathanPool", pool, 0.195)
    g.edges("stone", edge, 0, 0.29)
    g.surface("concrete", edge.difference(pool), 0.29)
    g.edges("stone", pool, 0.18, 0.29)
    city.footprints.append(edge)
    lettering(g)
    # the surveyed arch feet straddle the pool, with splayed bases and slim crowns.
    for start, end in ARCHES:
        a, b = g.point(start), g.point(end)
        side = (b - a).normalized().cross(g.up)
        for foot in (a, b):
            g.add_obstacle(foot, 1.17)
        previous = None
        for i in range(37):
            s = i / 36
            u = 2 * s - 1
            h = 9.35 * (1 - u * u)
            p = a.lerp(b, s) + g.up * h
            normal = (
                g.up * (b - a).length + (b - a).normalized() * 37.4 * u
            ).normalized()
            beam = normal * (0.49 + 0.37 * u * u)
            current = [
                p + beam - side * 0.68,
                p + beam + side * 0.68,
                p - beam + side * 0.68,
                p - beam - side * 0.68,
            ]
            if previous:
                for j in range(4):
                    g.quad(
                        "tower",
                        previous[j - 1],
                        previous[j],
                        current[j],
                        current[j - 1],
                        4,
                    )
                g.quad(
                    "ivory",
                    previous[2] + g.up * -0.02,
                    previous[3] + g.up * -0.02,
                    current[3] + g.up * -0.02,
                    current[2] + g.up * -0.02,
                    3,
                )
            previous = current
    # broad paving grid, seating at the perimeter and the west-side stage.
    east = (g.point(POOL[1]) - g.point(POOL[0])).normalized()
    south = east.cross(g.up)
    angle = math.atan2(east.y, east.x)

    def at(x, y, h):
        return g.point(POOL[0], h) + east * x + south * y

    for i in range(-3, 14):
        g.box("stone", at(i * 4.25, -31, 0.032), 0.12, 59, 0.014, angle, 4)
    for j in range(1, 15):
        g.box("stone", at(21, -4.25 * j, 0.03), 67, 0.014 + 0.1, 0.014, angle, 4)
    for i in range(6):
        for x in (-5, 59):
            seat = at(x, 2 + 5.1 * i, 0.33)
            g.box("stone", seat, 1, 3.8, 0.65, angle, 3)
            g.box("wood", seat + g.up * 0.35, 1, 3.8, 0.1, angle, 3)
            for d in (-1.25, 0, 1.25):
                g.add_obstacle(seat + south * d, 0.56)
    stage = Polygon(
        [(-1334.33, 601.25), (-1317.46, 606.33), (-1311.28, 585.78), (-1328.16, 580.69)]
    )
    g.surface("stone", stage, 0.88)
    g.edges("stone", stage, 0, 0.88)
    g.edges("rim", stage, 8.4, 9.15)
    g.surface("grass", stage, 9.15)
    g.surface("dark", stage, 8.4)
    city.footprints.append(stage)
    for p in stage.exterior.coords[:-1]:
        g.tube("steel", g.point(p, 0.88), g.point(p, 8.4), 0.26)
