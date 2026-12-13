"""sankofa square, between yonge street and victoria street."""

import itertools
import math

from shapely import Polygon


def build(g, city):
    # coordinates in metres east of yonge and north of the mall's queen street datum.
    origin = g.point((-1301.68, 987.07))
    north = g.point((-0.957, -0.29)).normalized()
    east = north.cross(g.up)
    angle = math.atan2(east.y, east.x)

    def at(x, y, h=0):
        return origin + east * x + north * y + g.up * h

    def slab(mat, x, y, h, w, d, t):
        g.box(mat, at(x, y, h), w, d, t, angle, 3)

    def beam(a, b, radius=0.058, mat="steel"):
        g.tube(mat, at(*a), at(*b), radius, 6)

    def footprint(points):
        return Polygon([at(x, y)[:2] for x, y in points])

    def truss(a, b, height, sections, mat="steel"):
        low = g.up * height
        g.tube(mat, a, b, 0.078, 6)
        g.tube(mat, a - low, b - low, 0.078, 6)
        for i in range(sections):
            p = a.lerp(b, i / sections)
            q = a.lerp(b, (i + 1) / sections)
            g.tube(mat, p - low * (i % 2), q - low * (1 - i % 2), 0.044, 5)

    # the square is paved in dark granite. the adjacent sidewalk rises to 0.145 m.
    area = footprint(
        [(10.8, 388), (68, 388), (89, 390), (91, 414), (49, 443), (24, 444), (11, 433)]
    )
    g.surface("granite", area.difference(city.asphalt), 0.17, 3.6)
    for x in range(14, 61, 5):
        slab("seam", x, 407, 0.178, 0.055, 36, 0.01)
    for y in (396.8, 401.4, 406, 410.6, 415.2, 419.8):
        slab("stone", 38, y, 0.188, 52, 0.19, 0.014)

    # the two staggered rows are the twenty mapped flush fountains.
    rows = [
        (399.1, [17, 21.5, 26, 30.5, 34.9, 39.5, 44, 48.9, 53.3, 58]),
        (403.7, [15.2, 19.9, 24.3, 28.7, 33.4, 38.2, 42.7, 46.8, 51.3, 56]),
    ]
    for y, xs in rows:
        slab("seam", 37, y, 0.188, 48, 1.68, 0.022)
        for i, x in enumerate(xs):
            slab("steel", x, y, 0.203, 1.54, 1.54, 0.024)
            slab("drain", x, y, 0.217, 1.42, 1.42, 0.013)
            for j in range(-4, 5):
                slab("steel", x + j * 0.15, y, 0.223, 0.038, 1.42, 0.015)
            height = 0.82 + 0.53 * math.cos(i * 1.43 + y)
            for j in range(6):
                v = math.tau * j / 6
                r = 0.44 if j % 2 else 0.24
                a = at(x + r * math.cos(v), y + r * math.sin(v), 0.23)
                drift = g.radial(v) * 0.1
                b = a + g.up * height * (0.86 + 0.14 * math.cos(j * 5)) + drift
                g.tube("sankofawater", a, b, 0.019, 5, 0.039)
                for side in (-1, 1):
                    tip = b + drift * 1.44 + drift.cross(g.up) * side * 0.73
                    g.tube("sankofawater", b, tip + g.up * 0.07, 0.032, 4, 0.018)
                    g.tube(
                        "sankofawater", tip, tip + drift - g.up * 0.13, 0.013, 4, 0.006
                    )

    for y in (391.6, 398.1, 401.9, 405.1, 422.1, 425.6):
        slab("dark", 11.8, y, 0.36, 0.48, 1.94, 0.37)
        slab("stone", 11.8, y, 0.57, 0.68, 2.32, 0.18)
        city.add_obstacle(at(11.8, y), 0.62)

    # stage perimeter from osm way 1317041396, with the opening facing yonge.
    stage = footprint(
        [
            (84.2, 395.3),
            (85.5, 404),
            (85.6, 406.4),
            (76.9, 407.7),
            (66.3, 408.4),
            (63.5, 408.4),
            (63.5, 407.3),
            (64.8, 407.3),
            (64.8, 395),
            (66.8, 395),
            (66.9, 395.6),
        ]
    )
    g.edges("dark", stage, 0, 1.18)
    g.edges("steel", stage, 1.18, 1.29)
    g.surface("seam", stage, 1.29, 2)
    for x in (67, 71, 75, 79, 83):
        for y in (397.5, 401.5, 405.5):
            city.add_obstacle(at(x, y), 2.15)
    for i in range(6):
        slab("stone", 62.85 + i * 0.35, 401.5, 0.25 + i * 0.18, 0.36, 10, 0.18)
    for y in (394.7, 408.3):
        for x in (66, 80):
            slab("rim", x, y, 5.7, 0.58, 0.56, 11.4)
            beam((x, y, 8.4), (x + 2, y, 11.1), 0.17, "rim")
            beam((x, y, 8.4), (x - 2, y, 11.1), 0.17, "rim")
        truss(at(62, y, 11.72), at(83, y, 11.72), 0.78, 20)
    for x in (62, 67, 72, 77, 82):
        truss(at(x, 393.7, 11.77), at(x, 409.3, 11.77), 0.78, 20)
    slab("rim", 72.5, 401.5, 11.88, 21.4, 15.9, 0.18)
    slab("dark", 72.5, 401.5, 11.74, 20.7, 15.3, 0.12)
    for x in (65, 76):
        truss(at(x, 395, 10.55), at(x, 408, 10.55), 0.46, 24, "dark")
        for y in range(396, 408):
            beam((x, y, 10.1), (x - 0.21, y, 9.64), 0.215, "dark")
            beam((x - 0.21, y, 9.64), (x - 0.23, y, 9.59), 0.17, "sankofalight")
    g.lightbox("led", at(79.8, 401.5, 5.67), -east, 12.6, 7.09)
    g.lightbox("square", at(61.85, 401.5, 11.52), -east, 10.6, 1.35)

    # black lattice delay towers, with event posters and a bank of floodlights.
    for y in (392.4, 410.6):
        slab("dark", 62.8, y, 0.56, 3.75, 3.65, 0.86)
        city.add_obstacle(at(62.8, y), 1.85)
        for dx in (-1.32, 1.32):
            for dy in (-1.36, 1.36):
                beam((62.8 + dx, y + dy, 0.9), (62.8 + dx, y + dy, 8.7), 0.099, "dark")
            for i in range(5):
                x = 62.8 + (dx if i % 2 else -dx)
                beam(
                    (x, y - 1.36, 1 + i * 1.5),
                    (125.6 - x, y - 1.36, 2.5 + i * 1.5),
                    0.054,
                    "dark",
                )
        for h in (1.1, 4.82, 8.55):
            slab("dark", 62.8, y, h, 2.88, 2.94, 0.18)
        g.lightbox("ledportrait", at(61.24, y, 4.84), -east, 2.9, 6.94)
        for j in range(-2, 3):
            u = y + j * 0.57
            slab("dark", 62, u, 8.95, 0.61, 0.51, 0.55)
            slab("sankofalight", 61.68, u, 8.95, 0.028, 0.43, 0.38)

    # service building at stage right and glazed pavilion on the north side.
    for x, y, w, d in ((63.2, 391.35, 6.9, 7.05), (38.8, 439.4, 17.3, 9.45)):
        slab("glass", x, y, 1.98, w, d, 3.96)
        for side in (-1, 1):
            for i in range(round(w / 1.5) + 1):
                u = x - w / 2 + i * w / round(w / 1.5)
                slab("steel", u, y + side * d / 2, 2, 0.11, 0.19, 4)
            slab("steel", x, y + side * d / 2, 3, w, 0.22, 0.16)
        slab("cladding", x, y, 4.07, w + 0.48, d + 0.48, 0.36)
        slab("rim", x, y, 4.29, w + 0.58, d + 0.58, 0.09)
    g.lightbox("square", at(38.8, 434.37, 3.49), -north, 6.25, 0.97)
    g.lightbox("parking", at(59.51, 391.5, 2.2), -east, 1.22, 1.72)

    # the sweeping diagonal canopy narrows towards victoria. ribbed vaults
    # follow the north and south edges of osm roof 61014138.
    def vault(x, lo, hi, rise, t):
        return at(x, lo + (hi - lo) * t, 6.2 + rise * 4 * t * (1 - t))

    stations = [
        (21, 435.9, 443, 1.22),
        (29, 433.5, 445.1, 1.85),
        (47.6, 427.6, 435.9, 1.44),
        (63.4, 422.5, 428.1, 1.16),
        (90.5, 409.2, 414.3, 1.02),
    ]
    for a, b in itertools.pairwise(stations):
        for j in range(10):
            t, u = j / 10, (j + 1) / 10
            p, q = vault(*a, t), vault(*b, t)
            g.quad("rim", p, q, vault(*b, u), vault(*a, u))
            g.tube("cladding", p, q, 0.054, 5)
        count = round((b[0] - a[0]) / 2.3)
        for j in range(count):
            section = [v + (w - v) * j / count for v, w in zip(a, b)]
            for k in range(8):
                g.tube(
                    "steel",
                    vault(*section, k / 8),
                    vault(*section, (k + 1) / 8),
                    0.09,
                    5,
                )
    for x, lo, hi, rise in stations:
        y = (lo + hi) / 2
        beam((x, y, 0), (x, y, 6.2 + rise), 0.205)
        for v in (lo, hi):
            beam((x, y, 4.5), (x, v, 6.2), 0.11)
        city.add_obstacle(at(x, y), 0.29)
