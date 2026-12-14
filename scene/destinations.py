"""campuses, public gardens and the quay. local survey coordinates run south, east."""

import math
from itertools import pairwise

from shapely import LineString, Point, Polygon
from waterfront import flag

COLLEGE = 8032167
SLC = 298926536
KERR = {20061267, 23447474, 23447476, 23447478}
PALM = 33405981
CUSTOM = {COLLEGE, SLC, PALM, *KERR}
BEARING = 0.29


def sign(g, index, centre, out, width, height):
    # one atlas, with a narrow gutter to stop colour bleed at a distance.
    across = g.up.cross(out) * width / 2
    half = g.up * height / 2
    lo, hi = 1 - (index + 0.97) / 8, 1 - (index + 0.03) / 8
    g.quad(
        "cityPlaques",
        centre - across - half,
        centre + across - half,
        centre + across + half,
        centre - across + half,
        uv=[(0, lo), (1, lo), (1, hi), (0, hi)],
    )


def monument(g, index, xy, angle, width=6):
    p = g.point(xy)
    out = g.radial(angle)
    axis = g.up.cross(out)
    g.box("stone", p + g.up * 0.42, 0.68, width + 0.25, 0.84, angle)
    g.box("dark", p + g.up * 1.39, 0.38, width, 1.55, angle)
    for side in (1, -1):
        sign(g, index, p + out * (side * 0.21) + g.up * 1.39, out * side, width, 1.54)
    n = math.ceil(width / 0.6)
    for j in range(n):
        g.add_obstacle(p + axis * width * ((j + 0.5) / n - 0.5), 0.41)


def path(g, coords, width=2.4):
    g.surface("path", LineString(coords).buffer(width / 2), 0.042, 3)


def college(g, shape):
    out = g.radial(BEARING)
    axis = g.up.cross(out)
    base = g.point((-2425.3, -319.9))

    def at(u, d, h):
        return base + axis * u + out * d + g.up * h

    g.edges("buffstone", shape, 0, 15.2, 3.4)
    g.surface("dark", shape, 15.2)
    g.stone_course(shape, 15.2)
    for a, along, normal, length in g.masonry_faces(shape):
        count = max(1, round(length / 3.7))
        for i in range(count):
            mid = a + along * (i + 0.5) * length / count
            for h in (1.65, 8.25):
                g.lancet(mid, along, normal, 1.67, h, h + 4.66)
        for h in (1.1, 7.4, 14.6):
            g.wall(
                "limestone",
                a + normal * 0.1,
                a + along * length + normal * 0.1,
                h,
                h + 0.32,
            )

    # pitched slate roofs over the south range, and the square central tower
    for u, length, depth in [(-26, 39, -9), (22, 31, -10)]:
        for side in (-1, 1):
            g.quad(
                "dark",
                at(u - length / 2, depth + side * 7, 15),
                at(u + length / 2, depth + side * 7, 15),
                at(u + length / 2, depth, 21.5),
                at(u - length / 2, depth, 21.5),
            )
        for end in (u - length / 2, u + length / 2):
            g.quad(
                "buffstone",
                at(end, depth - 7, 15),
                at(end, depth + 7, 15),
                at(end, depth + 0.1, 21.5),
                at(end, depth - 0.1, 21.5),
                3,
            )
    g.box("buffstone", at(0, -4.9, 16), 12.4, 12.4, 32, BEARING, 3.3)
    for h in (7.6, 15.6, 23.4, 30.9, 32):
        g.box("limestone", at(0, -4.9, h), 13.1, 13.1, 0.48, BEARING)
    for side in range(4):
        normal = g.radial(BEARING + side * math.pi / 2)
        across = g.up.cross(normal)
        face = at(0, -4.9, 0) + normal * 6.22
        for i in (-1, 0, 1):
            for h in (9, 17, 24.3):
                g.lancet(face + across * (i * 3), across, normal, 1.85, h, h + 5.4)
        for i in range(-3, 4):
            g.box(
                "buffstone",
                face + across * (i * 1.76) + g.up * 32.72,
                0.92,
                0.92,
                1.32,
                BEARING,
            )
        corner = face + across * 6
        g.tube("buffstone", corner, corner + g.up * 33.6, 1.06, 8)
        g.tube("dark", corner + g.up * 33.6, corner + g.up * 38.6, 1.29, 8, 0.04)
    for i in (-1, 0, 1):
        g.lancet(at(i * 3.2, 1.35, 0), axis, out, 2.6, 0.1, 6.55)
    sign(g, 0, at(0, 1.64, 7.35), out, 10.1, 1.65)
    # front campus and the pedestrian ring of king's college circle
    lawn = Polygon(
        [
            (-2390.7, -347.2),
            (-2409.2, -313),
            (-2412, -286.9),
            (-2405.5, -254.9),
            (-2388.1, -233.5),
            (-2363.3, -220.7),
            (-2331.7, -218.6),
            (-2306, -227.8),
            (-2274.9, -254.4),
            (-2263.9, -276.1),
            (-2265.6, -309),
            (-2276.4, -334.1),
            (-2295.1, -354.4),
            (-2317.6, -366.9),
            (-2348.7, -370.6),
            (-2368.8, -365.1),
        ]
    )
    g.surface("grass", lawn, 0.029, 6)
    g.surface("path", lawn.buffer(5).difference(lawn), 0.044, 3)
    path(g, [(-2402, -313), (-2419, -318)], 5)
    monument(g, 0, (-2395.9, -319.4), BEARING, 8.5)


def metropolitan(g, shape):
    g.edges("glass", shape, 0, 7)
    g.surface("roof", shape, 32.6)
    for a, along, out, length in g.masonry_faces(shape):
        g.wall("learningCentre", a, a + along * length, 7, 32.6, fit=True)
        for h in (7, 32.45):
            g.wall("ivory", a + out * 0.09, a + along * length + out * 0.09, h, h + 0.2)
        for i in range(1, round(length / 5)):
            p = a + along * i * 5 + out * 0.26
            g.tube(
                "concrete",
                p,
                p + along * (-1 if i % 2 else 1) * 1.45 + g.up * 7.1,
                0.42,
                6,
            )
    # folded blue canopy wrapping the corner of yonge and gould
    corner = g.point((-1873.4, 825.6))
    south, east = g.radial(BEARING), g.radial(BEARING + math.pi / 2)
    for axis, out, span in ((east, south, 33), (-south, -east, 42)):
        for i in range(6):
            a = corner + axis * (span * i / 6)
            b = a + axis * (span / 6)
            g.quad(
                "tmuBlue",
                a + g.up * 8,
                b + g.up * 8,
                b + out * 3.6 + g.up * (5.6 + i % 2),
                a + out * 3.6 + g.up * (6.6 - i % 2),
            )
            g.quad(
                "tmuBlue",
                a + g.up * 8,
                b + g.up * 8,
                b + out * 3.6 + g.up * 8,
                a + out * 3.6 + g.up * 8,
            )
        sign(g, 1, corner + axis * 12 + out * 3.7 + g.up * 6.87, out, 14.8, 2.36)
    for i in range(6):
        g.box(
            "stone",
            corner + east * 14 + south * (3.3 - i * 0.52) + g.up * (0.1 + i * 0.14),
            0.69,
            22,
            0.2,
            BEARING,
        )
    for i in range(2, 28, 3):
        g.box(
            "steel",
            corner + east * i + south * 1.9 + g.up * 1.34,
            3.5,
            0.08,
            0.08,
            BEARING,
        )


def kerr(g, shape, key):
    g.edges("brick", shape, 0, 16, 4.6)
    g.surface("stone", shape, 16)
    for a, axis, out, length in g.masonry_faces(shape):
        if length < 9:
            continue
        b = a + axis * length
        for h in (1.4, 5.3, 9.2, 13.1):
            g.wall("campusWindows", a + out * 0.1, b + out * 0.1, h, h + 2.35, 2.35)
            g.wall("limestone", a + out * 0.15, b + out * 0.15, h - 0.21, h)
    if key != 23447478:
        return
    south, east = g.radial(BEARING), g.radial(BEARING + math.pi / 2)
    p = g.point((-1928.7, 1004))
    g.box("brick", p - south * 6 + g.up * 13, 14, 13, 26, BEARING, 4)
    g.box("limestone", p - south * 6 + g.up * 26.1, 15, 14, 0.65, BEARING)
    g.box("glass", p + south * 1.1 + g.up * 3.5, 0.3, 10, 7, BEARING)
    sign(g, 2, p + south * 1.4 + g.up * 8, south, 13, 2.3)
    for j in range(-3, 4):
        a = p + south * 1.15 + east * j * 1.52
        g.wall("dark", a - east * 0.46, a + east * 0.46, 17.1, 24.1)
    # lake devo, a shallow reflecting pool with a granite edge
    pond = Polygon(
        [
            (-1887, 945.4),
            (-1885.1, 957.6),
            (-1874.9, 965.4),
            (-1859.9, 966.9),
            (-1852.3, 958.3),
            (-1850.5, 944.2),
            (-1863.3, 932.1),
            (-1875.4, 932),
        ]
    )
    g.surface("pond", pond, 0.087)
    g.surface("granite", pond.buffer(0.86).difference(pond), 0.12)
    for x, y, size in [
        (-1882, 948, 2.3),
        (-1879, 944, 1.5),
        (-1871, 961, 1.9),
        (-1856, 953, 2.3),
    ]:
        base = g.point((x, y))
        g.tube("granite", base, base + g.up * size + east * 0.55, size, 6, size * 0.73)
        g.add_obstacle(base, size)
    monument(g, 2, (-1893, 943), BEARING, 7.6)


def conservatory(g, shape):
    g.edges("concrete", shape, 0, 0.85)
    g.edges("palmGlass", shape, 0.85, 4.95, 4)
    g.surface("palmGlass", shape, 4.95)
    centre = g.point((-2337.8, 1346.6))
    along, out = g.radial(BEARING), g.radial(BEARING + math.pi / 2)
    for side in (-1, 1):
        for i in range(17):
            p = centre + along * (side * (9 + 2 * i)) + g.up * 4.9
            q = p + along * (2 * side)
            for e in (-1, 1):
                g.quad(
                    "palmGlass",
                    p + out * (e * 5.8),
                    q + out * (e * 5.8),
                    q + g.up * 3.8,
                    p + g.up * 3.8,
                    4,
                )
                g.tube("ivory", p + out * (e * 5.8), p + g.up * 3.8, 0.095, 4)
        g.tube(
            "ivory",
            centre + along * (side * 9) + g.up * 8.75,
            centre + along * (side * 43) + g.up * 8.75,
            0.17,
            6,
        )
    rings = [
        (0, 10),
        (6, 10),
        (8.7, 9.6),
        (12, 8.3),
        (14.8, 6.1),
        (16.5, 3.3),
        (17, 2.1),
        (19, 2),
        (20.5, 0.15),
    ]
    for (h, r), (top, end) in pairwise(rings):
        g.revolved(centre, [(h, r, "palmGlass"), (top, end, "palmGlass")], 24)
        for i in range(24):
            d = g.radial(i * math.tau / 24)
            g.tube(
                "ivory",
                centre + d * r + g.up * h,
                centre + d * end + g.up * top,
                0.09,
                4,
            )
        g.revolved(
            centre,
            [(top - 0.15, end + 0.19, "ivory"), (top + 0.12, end + 0.19, "ivory")],
            24,
        )
    g.add_obstacle(centre, 10)
    g.tube("bronze", centre + g.up * 20, centre + g.up * 23.6, 0.08)
    g.box("glass", centre + out * 10 + g.up * 2.2, 6.3, 0.5, 4.4, BEARING)
    sign(g, 3, centre + out * 10.45 + g.up * 5.2, out, 9.5, 1.85)
    path(g, [(-2341, 1357), (-2352, 1394), (-2373, 1463)], 5)
    for i in (-1, 1):
        p = centre + out * 23 + along * (i * 9)
        bed = Point(p[:2]).buffer(5, quad_segs=6)
        g.surface("hedge", bed, 0.42)
        g.edges("stone", bed, 0, 0.42)
        g.add_obstacle(p, 5)
        for j in range(15):
            q = p + g.radial(j * math.tau / 15) * 3.8
            g.tube(
                "red" if j % 2 else "yellow",
                q + g.up * 0.42,
                q + g.up * 0.78,
                0.55,
                5,
                0.25,
            )


def berczy(g):
    centre = g.point((-809.1, 1315.1))
    basin = Point(centre[:2]).buffer(6.25, quad_segs=12)
    g.surface("path", basin.buffer(4), 0.047, 3)
    g.surface("pond", basin, 0.39)
    g.edges("stone", basin, 0, 0.54)
    g.surface("limestone", basin.difference(basin.buffer(-0.4)), 0.54)
    g.add_obstacle(centre, 6.24)
    g.revolved(
        centre,
        [
            (0, 1.7, "dark"),
            (1, 1.2, "bronze"),
            (1.35, 0.62, "dark"),
            (2.55, 0.42, "bronze"),
            (3.2, 2.55, "dark"),
            (3.45, 2.55, "pond"),
            (3.46, 0.56, "dark"),
            (4.78, 0.37, "bronze"),
            (5.25, 1.43, "dark"),
            (5.42, 1.46, "pond"),
            (5.43, 0.34, "dark"),
            (6.65, 0.12, "bronze"),
        ],
        20,
    )
    # bronze dogs around the basin, spouting towards the bone on top
    for i in range(10):
        angle = math.tau * i / 10
        d = g.radial(angle)
        side = g.up.cross(d)
        p = centre + d * 5.98 + g.up * 0.55
        s = (0.76, 0.92, 1.12)[i % 3]

        def dog(x, y, z, p=p, d=d, side=side, s=s):
            return p + (d * x + side * y + g.up * z) * s

        g.tube("bronze", dog(0.3, 0, 0.45), dog(-0.29, 0, 0.68), 0.27 * s, 7, 0.19 * s)
        g.tube("dark", dog(-0.21, 0, 0.6), dog(-0.38, 0, 1.02), 0.17 * s, 6)
        g.tube(
            "bronze", dog(-0.25, 0, 1.04), dog(-0.68, 0, 1.13), 0.22 * s, 7, 0.09 * s
        )
        g.tube("bronze", dog(0.33, 0, 0.5), dog(0.71, 0, 0.87), 0.065 * s, 5, 0.032 * s)
        for j in (-1, 1):
            g.tube(
                "dark",
                dog(-0.31, j * 0.13, 1.13),
                dog(-0.23, j * 0.2, 1.38),
                0.094 * s,
                5,
                0.008,
            )
            for k in (-1, 1):
                g.tube(
                    "bronze",
                    dog(k * 0.25, j * 0.11, 0),
                    dog(k * 0.23, j * 0.11, 0.56),
                    0.087 * s,
                    5,
                )
        tip = dog(-0.68, 0, 1.13)
        for j in range(1, 10):
            t = j / 9
            q = dog(-0.68, 0, 1.13).lerp(centre + d * 2 + g.up * 0.37, t) + g.up * (
                5.5 * t * (1 - t)
            )
            g.tube("sankofawater", tip, q, 0.034, 4)
            tip = q
    p = centre + g.up * 6.7
    g.tube(
        "goldBone",
        p - g.up.cross(g.radial(BEARING)) * 0.77,
        p + g.up.cross(g.radial(BEARING)) * 0.77,
        0.14,
    )
    for side in (-1, 1):
        end = p + g.up.cross(g.radial(BEARING)) * side * 0.74
        g.tube("goldBone", end - g.up * 0.25, end + g.up * 0.25, 0.23)
    monument(g, 4, (-822, 1323), BEARING + math.pi, 5.65)


def quay(g):
    # queen's quay forecourt, flags and boardwalk lookouts
    north = g.radial(BEARING + math.pi)
    for x, y in [(152, 665), (143.7, 693.6), (140.9, 701.3)]:
        p = g.point((x, y))
        g.tube("steel", p, p + g.up * 12, 0.11, 7, 0.064)
        flag(g, p + g.up * 12, 1.36)
        g.add_obstacle(p, 0.14)
    monument(g, 5, (151, 672), BEARING + math.pi, 8)
    monument(g, 6, (317, 299), BEARING + math.pi, 5.9)
    for x, y in [
        (157, 658),
        (147, 689),
        (316, 261),
        (309, 284),
        (303, 303),
        (-832, 1304),
        (-818, 1295),
    ]:
        p = g.point((x, y))
        axis = g.up.cross(north)
        for i in range(4):
            g.box(
                "wood",
                p + north * (i * 0.14 - 0.2) + g.up * 0.58,
                0.125,
                2.7,
                0.07,
                BEARING,
            )
        for i in (-1, 1):
            g.box("dark", p + axis * i * 1.1 + g.up * 0.31, 0.44, 0.09, 0.58, BEARING)
        for i in range(-2, 3):
            g.add_obstacle(p + axis * i * 0.54, 0.32)
    path(g, [(259, 262), (297, 275), (331, 284), (354, 290)], 3.2)
    path(g, [(323, 235), (315, 266), (302, 311)], 3.2)


def trees(plant):
    for x, y in [(-2339, -294), (-2005, 986)]:
        r = 68 if x == -2339 else 41
        for j in range(32):
            a = j * math.tau / 32
            if x == -2339 and math.cos(a) < -0.58:
                continue
            plant((x + math.cos(a) * r, y + math.sin(a) * r), 5)
    for i in range(8):
        for side in (-1, 1):
            plant((-2342 - i * 3 + side * 24, 1367 + i * 10 + side * 7), 6)
    for i in range(8):
        plant((-843 + i * 2.8, 1358 - i * 9.5), 5)
    for i in range(9):
        plant((274 + i * 6, 227 + i * 2), 5)
        plant((259 + i * 8, 309 + i * 2.3), 5)


def build(g, city):
    for shape, _, key in city.buildings:
        if key == COLLEGE:
            college(g, shape)
        elif key == SLC:
            metropolitan(g, shape)
        elif key in KERR:
            kerr(g, shape, key)
        elif key == PALM:
            conservatory(g, shape)
    berczy(g)
    quay(g)
