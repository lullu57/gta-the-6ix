"""gooderham & worts. metre offsets from the trinity / tank house crossing.

plan and tenants: thedistillerydistrict.com/wp-content/uploads/2025/08/The-Distillery-Historic-District-Site-Map.pdf
footprints, elevated links, gatehouse and two stacks: local toronto osm extract.
"""

import math

from shapely import LineString, Point, Polygon

SPIRIT = 43806108
RACK = 43807812
LOCKS = 43812197
KILN = 205006662
COOPERAGE = 205006663
GATE = 205006668
# osm layer 1 with building:min_level=1. these are above the walking surface.
OVERHEAD = {945953414, 945953419, 945957539}
# eave height and window tiers. the tall distilling halls have high single storeys.
HALLS = {
    SPIRIT: (12.2, 3),
    RACK: (15.8, 4),
    LOCKS: (6.3, 1),
    KILN: (10.4, 2),
    COOPERAGE: (8.3, 2),
    327171381: (5.4, 1),
    1040906356: (5.2, 1),
    43805649: (7.5, 2),
    192836912: (14.8, 4),
    192836911: (9.2, 2),
    178676583: (6.9, 1),
    205006666: (7.5, 2),
}
CUSTOM = {GATE, *HALLS}
ANGLE = math.atan2(0.952, -0.306)
EAST, SOUTH = math.cos(ANGLE), math.sin(ANGLE)


def xy(east, south):
    return (
        -1065.26 + EAST * east + SOUTH * south,
        2574.66 + SOUTH * east - EAST * south,
    )


def promenades():
    for points in (
        [(-4, -49), (-4, -14), (-2, 4), (-3, 33), (-1, 68)],
        [(4, -49), (3, -30), (5, -8), (4, 65)],
        [(-8, 0), (32, 0), (61, -1), (113, 0)],
        [(75, -15), (75, 49), (69, 54), (14, 54)],
        [(7, 52), (1, 40), (-10, 39), (-19, 33), (-35, 22), (-75, 8)],
        [(8, -32), (8, -18), (30, -19), (52, -14), (53, -2)],
    ):
        yield LineString([xy(*p) for p in points])


def panel(g, mat, centre, out, width, height, index=0, columns=1, rows=1):
    u, v = index % columns, index // columns
    l, r = (u + 0.005) / columns, (u + 0.995) / columns
    top, bottom = 1 - (v + 0.008) / rows, 1 - (v + 0.992) / rows
    a, b = g.up.cross(out) * (width / 2), g.up * (height / 2)
    g.quad(
        mat,
        centre - a - b,
        centre + a - b,
        centre + a + b,
        centre - a + b,
        uv=[(l, bottom), (r, bottom), (r, top), (l, top)],
    )


class Yard:
    def __init__(self, g):
        self.g = g
        self.east = g.radial(ANGLE)
        self.south = self.east.cross(g.up)

    def __call__(self, x, y, h=0):
        return self.g.point(xy(x, y), h)

    def box(self, mat, x, y, h, w, d, t):
        self.g.box(mat, self(x, y, h), w, d, t, ANGLE, 1.96)

    def block(self, x, y, r):
        self.g.add_obstacle(self(x, y), r)

    def board(self, x, y, h, out, w, index):
        p = self(x, y, h)
        self.plaque(p, out, w, index)

    def plaque(self, p, out, w, index):
        d = w / 8.8
        a = math.atan2(out.y, out.x) + math.pi / 2
        self.g.box("drain", p, w + 0.1, 0.13, d + 0.1, a)
        panel(self.g, "millSigns", p + out * 0.076, out, w, d, index, 1, 16)


def halls(y, city):
    g = y.g
    for shape, _, key in city.buildings:
        if key not in HALLS:
            continue
        h, tiers = HALLS[key]
        g.edges("millBrick", shape, 0, h, 1.98)
        g.edges("stone", shape.buffer(0.055, join_style="mitre"), 0, 0.68, 2)
        eaves = shape.buffer(0.19, join_style="mitre")
        g.edges("millGreen", eaves, h - 0.22, h + 0.08)
        g.surface("seam", eaves, h + 0.08)
        for start, axis, out, length in g.masonry_faces(shape):
            width = length / max(1, round(length / 3.62))
            west = out.dot(y.east) < -0.9
            east = out.dot(y.east) > 0.9
            front = out.dot(y.south) > 0.9
            # the gabled centre bay, ventilator and barrel rack are built separately.
            spirit = key == SPIRIT and east
            glass = key == RACK and west
            love = key == LOCKS and front and length > 22
            for j in range(round(length / width)):
                p = start + axis * ((j + 0.5) * width)
                if city.structures.contains(Point((p + out * 0.45)[:2])):
                    continue
                if spirit and abs((p - y(0, -17)).dot(y.south)) < 3.1:
                    continue
                aim = math.atan2(axis.y, axis.x)
                if glass or spirit or length > 18 and j % 3 == 0:
                    g.box(
                        "millBrick",
                        p - axis * (width * 0.48) + out * 0.09 + g.up * h / 2,
                        0.49,
                        0.27,
                        h - 0.9,
                        aim,
                        1.98,
                    )
                if spirit or key in (COOPERAGE, KILN):
                    panel(
                        g,
                        "millArches",
                        p + out * 0.058 + g.up * (h - 0.69),
                        out,
                        width,
                        1.03,
                    )
                if love and 21 < (p - y(0, 0)).dot(y.east) < 37:
                    panel(
                        g,
                        "millWindows",
                        p + out * 0.09 + g.up * 4.16,
                        out,
                        1.05,
                        1.55,
                        0,
                        4,
                        2,
                    )
                    continue
                for k in range(tiers):
                    is_door = k == 0 and (j % 4 == 1 or length < 8)
                    w = min(width - 0.52, 2.82 if glass else 2.16 if is_door else 1.65)
                    z = 0.16 if is_door or glass else 0.84
                    if k:
                        z += k * h / tiers
                    tall = min(
                        (k + 1) * h / tiers - z - 0.28,
                        3.8 if is_door else 3.9 if glass else 2.6,
                    )
                    idx = (j + key + k * 5) % 3
                    if is_door:
                        idx = 6 + j % 2
                    elif glass:
                        idx = 4 + idx % 2
                    elif not k:
                        idx = 0 if j % 5 == 0 else 2 + idx % 2
                    elif idx == 2:
                        idx = 3
                    centre = p + out * 0.088 + g.up * (z + tall / 2)
                    panel(g, "millWindows", centre, out, w, tall, idx, 4, 2)
                    g.box(
                        "millGreen" if glass else "stone",
                        p + out * 0.096 + g.up * (z + 0.013),
                        w + 0.07,
                        0.25,
                        0.1,
                        aim,
                    )
                if glass:
                    for z in (4.04, 7.95, 11.9):
                        g.box(
                            "millGreen",
                            p + out * 0.103 + g.up * z,
                            width,
                            0.29,
                            0.38,
                            aim,
                        )
            if length > 8:
                g.box(
                    "millGreen",
                    start + axis * 0.27 + out * 0.18 + g.up * h * 0.49,
                    0.108,
                    0.15,
                    h * 0.98,
                    math.atan2(axis.y, axis.x),
                )


def pitched(y, x, z, h, w, d, rise, across=False):
    g = y.g
    p = y(x, z, h)
    a, b = (
        (y.south * w / 2, y.east * d / 2)
        if across
        else (y.east * w / 2, y.south * d / 2)
    )
    for s in (1, -1):
        base = p + s * b
        tip = base + g.up * rise
        g.batches["millBrick"].append(
            ((base - a, base + a, tip), [(0, 0), (w / 2, 0), (w / 4, rise / 2)])
        )
        g.quad(
            "seam",
            p - a * s - b,
            p - a * s + b,
            p + b + g.up * rise,
            p - b + g.up * rise,
        )
        g.tube("millGreen", tip, base + a, 0.15, 5)
        g.tube("millGreen", tip, base - a, 0.15, 5)


def spirit_of_york(y):
    g = y.g
    pitched(y, -21.75, -25.1, 12.26, 23.64, 43.85, 2.9)
    y.box("millBrick", -12.26, -17, 8.63, 5.3, 5.75, 16.96)
    pitched(y, -12.26, -17, 17.12, 6.34, 6.1, 1.57, True)
    for h in (6.27, 10.22, 14.2):
        panel(
            g,
            "millWindows",
            y(-9.55, -17, h),
            y.east,
            1.97,
            2.93,
            0 if h < 7 else 6,
            4,
            2,
        )
        for s in (-1, 1):
            g.tube(
                "patina",
                y(-9.53, -17 + s * 2.37, h),
                y(-9.45, -17 + s * 2.37, h),
                0.235,
                10,
            )
            g.box("patina", y(-9.44, -17 + s * 2.37, h), 0.038, 0.37, 0.37, ANGLE)
    panel(g, "millWindows", y(-9.57, -17, 1.83), y.east, 2.45, 3.37, 7, 4, 2)
    y.board(-9.31, -17, 4.25, y.east, 5.4, 2)
    y.board(-9.31, -17, 3.66, y.east, 3.65, 3)
    for h in (0.28, 1.01, 1.74, 2.47):
        y.box("dark", -9.64, -12.61, h, 1.15, 2.52, 0.08)
    for dy in (-0.84, 0.84):
        y.box("dark", -9.19, -12.61 + 1.42 * dy, 1.38, 0.1, 0.1, 2.33)
    for i in (-1, 0, 1):
        for j in range(3):
            z = -12.61 + i * 0.746
            h = 0.657 + 0.73 * j
            g.tube("wood", y(-10.1, z, h), y(-9.13, z, h), 0.33, 10)
            g.tube("dark", y(-9.17, z, h), y(-9.06, z, h), 0.346, 10)
            panel(g, "millCask", y(-9.047, z, h), y.east, 0.662, 0.662)
    y.box("millBrick", -16.6, -40.5, 9.19, 12.56, 12.68, 18.33)
    y.box("millGreen", -16.6, -40.5, 18.4, 13.02, 13.03, 0.35)
    pitched(y, -16.6, -40.5, 18.53, 12.99, 12.98, 2.28)
    y.box("patina", -16.6, -40.5, 21.4, 4.18, 4, 4.46)
    for a in (y.east, -y.east, y.south, -y.south):
        for s in (-1, 1):
            panel(
                g,
                "millWindows",
                y(-16.6, -40.5, 22.1) + a * 2.175 + g.up.cross(a) * 0.91,
                a,
                1.36,
                2.54,
                1,
                4,
                2,
            )
    y.box("millGreen", -16.6, -40.5, 23.74, 4.95, 4.77, 0.38)
    for sign in (-1, 1):
        y.box("millBrick", -14, -30 + sign * 2.6, 13.26, 3.6, 2.55, 2.32)
        pitched(y, -14, -30 + sign * 2.6, 14.4, 2.96, 4.04, 0.81, True)
        panel(
            g,
            "millWindows",
            y(-12.1, -30 + sign * 2.6, 13.47),
            y.east,
            1.22,
            1.78,
            0,
            4,
            2,
        )


def conveyors(y, city):
    g = y.g
    for entry in city.data["buildings"]:
        if entry["id"] in OVERHEAD:
            shape = Polygon(entry["points"])
            g.edges("millGreen", shape, 5.48, 7.06)
            g.surface("millGreen", shape, 5.48)
            g.surface("seam", shape, 7.09)
            g.edges("dark", shape.buffer(0.073, join_style="mitre"), 6.99, 7.18)
    # the two traces on the survey are slightly skewed against the trinity grid.
    for z, out in ((25.4, -y.south), (28.17, y.south)):
        for h, colour in (
            (5.38, "amber"),
            (5.62, "dark"),
            (6.32, "steel"),
            (6.61, "seam"),
        ):
            g.tube(colour, y(-12, z - 0.11, h), y(13, z + 0.22, h), 0.067, 6)
        for x in range(-10, 11, 4):
            y.box("millGreen", x, z, 6.17, 0.16, 0.46, 1.89)
        y.board(0, z + out.dot(y.south) * 0.31, 6.21, out, 10.5, 0)
    for x in (-9, 8):
        for h in (5.02, 5.25):
            y.box("dark", x, 26.85, h, 0.26, 3.14, 0.15)
        for s in (-1, 1):
            g.tube("dark", y(x, 26.85, 4.54), y(x, 26.85 + s * 1.35, 5.16), 0.102, 6)
        y.box("millGreen", x, 26.85, 2.66, 0.24, 0.29, 5.08)
        y.block(x, 26.85, 0.19)


def stacks(y):
    g = y.g
    for x, z, h, r in ((36.7, -34.1, 35, 1.78), (-36.4, 30.7, 20, 1.24)):
        p = y(x, z)
        g.revolved(
            p,
            [
                (7, r * 1.34, "millBrick"),
                (h - 2, r * 0.67, "millBrick"),
                (h - 0.98, r * 0.82, "millBrick"),
                (h - 0.4, r * 0.82, "dark"),
                (h - 0.25, r * 0.88, "millBrick"),
                (h, r * 0.87, "dark"),
                (h, r * 0.59, "dark"),
                (h - 2.44, r * 0.56, None),
            ],
            20,
        )
        for i in range(1, 7):
            level = h - 2.06 - i * 3.26
            if level > 10:
                r0 = (0.67 + 0.67 * (h - 2 - level) / (h - 9)) * r + 0.045
                g.revolved(p, [(level, r0, "drain"), (level + 0.107, r0, None)], 16)
        y.box("millBrick", x, z, 8, r * 3.12, r * 3.12, 10)
        y.box("dark", x, z, 13.1, r * 3.28, r * 3.28, 0.23)


def trees(plant):
    for x, z in (
        (-6.7, -8),
        (6, -18),
        (-6, 17),
        (6, 36),
        (6, 44),
        (-6, 51),
        (6, 62),
        (-6, 69),
        (-18, 59),
        (-24, 36),
        (-31, 24),
        (34, -19),
        (50, -11),
        (77, -4),
        (77, 22),
    ):
        plant(xy(x, z), 5.2)


def gate(y):
    g = y.g
    y.box("millGreen", 0.1, -43.58, 1.62, 3.1, 3.88, 3.12)
    y.box("drain", 0.1, -43.58, 3.18, 3.65, 4.33, 0.28)
    for s in (-1, 1):
        panel(g, "millKiosk", y(0.1, -43.58 + 1.96 * s, 1.65), y.south * s, 2.93, 2.83)
        panel(
            g,
            "millWindows",
            y(0.1 + 1.57 * s, -43.58, 1.86),
            y.east * s,
            2.31,
            1.67,
            4,
            4,
            2,
        )
        for dx in (-0.52, 0.52):
            y.box(
                "millGreen", 0.1 + 1.57 * s, -43.58 + dx * 2.8, 1.62, 0.17, 0.15, 3.01
            )
        for x in (1.94, 7.27, 9.99):
            y.box("dark", s * x, -43, 1.47, 0.16, 0.16, 2.68)
            y.box("bronze", s * x, -43, 2.86, 0.25, 0.25, 0.14)
            y.block(s * x, -43, 0.15)
        for x in (7.91, 8.62, 9.31):
            y.block(s * x, -43, 0.16)
        for h in (0.33, 0.61, 2.34, 2.54):
            y.box("dark", 8.62 * s, -43, h, 2.78, 0.071, 0.08)
        for i in range(14):
            y.box("dark", (7.45 + 0.18 * i) * s, -43, 1.43, 0.042, 0.04, 2.42)
        for x in (2.6, 4.3, 6.13):
            y.box("dark", s * x, -44.11, 0.64, 0.14, 0.14, 0.99)
            y.box("amber", s * x, -44.11, 0.98, 0.152, 0.152, 0.088)
            y.block(s * x, -44.11, 0.12)
        y.board(8.6 * s, -43.15, 1.63, -y.south, 2.42, 12)
    y.board(0.1, -45.81, 3.14, -y.south, 3.54, 1)
    y.board(0.1, -41.32, 3.14, y.south, 3.54, 1)
    for x, z, r in (
        (-9.7, -17, 0.55),
        (-9.55, -12.61, 0.63),
        (-9.55, -11.8, 0.54),
        (-9.55, -13.43, 0.54),
    ):
        y.block(x, z, r)
    y.board(-16.3, -47.24, 4.38, -y.south, 6.21, 13)
    y.board(17.8, -47.04, 4.71, -y.south, 6.13, 4)


def clock(y):
    g = y.g
    x, z = -11.3, 35.5
    for h, w, t, mat in (
        (0.24, 0.94, 0.17, "drain"),
        (0.45, 0.8, 0.25, "dark"),
        (1.11, 0.69, 1.17, "drain"),
        (1.78, 0.83, 0.19, "drain"),
        (3.87, 0.66, 0.18, "drain"),
        (4.49, 1.14, 1.14, "dark"),
        (5.13, 1.26, 0.14, "drain"),
        (5.22, 1.07, 0.126, "dark"),
    ):
        y.box(mat, x, z, h, w, w, t)
    g.revolved(
        y(x, z),
        [
            (1.86, 0.28, "dark"),
            (2.22, 0.151, "dark"),
            (3.63, 0.134, "dark"),
            (3.8, 0.26, "bronze"),
            (3.91, 0.28, None),
        ],
        12,
    )
    for a in (y.east, -y.east, y.south, -y.south):
        p = y(x, z, 4.5)
        g.tube("bronze", p + a * 0.54, p + a * 0.656, 0.562, 24)
        panel(g, "millClock", p + a * 0.662, a, 1.118, 1.118)
    for s in (-1, 1):
        for t in (-1, 1):
            g.tube(
                "bronze",
                y(x + s * 0.48, z + t * 0.48, 5.24),
                y(x + s * 0.48, z + t * 0.48, 5.52),
                0.058,
                7,
                0.006,
            )
    y.block(x, z, 0.54)
    shade(y, x, z, 3.12, 2.62)
    for i in range(3):
        y.box("dark", x - 1.25 + i * 1.22, z + 0.88, 0.53, 0.16, 0.16, 0.76)
        y.block(x - 1.25 + i * 1.22, z + 0.88, 0.13)


def lock_wall(y):
    g = y.g
    panel(g, "millLocks", y(29.5, -3.96, 1.93), y.south, 12.6, 3.31)
    for x in (23.26, 26.12, 28.13, 30.72, 33.34, 35.74):
        y.box("seam", x, -4.06, 1.81, 0.077, 0.097, 3.38)
        y.block(x, -4.06, 0.106)
    for x in range(24, 36):
        y.block(x, -4.06, 0.242)
    y.box("seam", 29.5, -4.06, 3.49, 12.63, 0.091, 0.084)
    for x in (24.35, 26.98, 29.5, 32.11, 34.8):
        g.tube("millGreen", y(x, -4.81, 5.05), y(x, -3.93, 5.27), 0.039, 5)
        g.tube("millGreen", y(x, -3.93, 5.27), y(x, -3.8, 4.91), 0.034, 5)
        g.tube("millGreen", y(x, -3.8, 4.96), y(x, -3.8, 4.77), 0.058, 9, 0.21)
        y.box("millBulb", x, -3.8, 4.76, 0.21, 0.21, 0.062)


def festoons(y):
    g = y.g

    def line(a, b, n):
        def at(t):
            return a + (b - a) * t - g.up * (4.27 * t * (1 - t))

        for i in range(n):
            p, q = at(i / n), at((i + 1) / n)
            g.tube("dark", p, q, 0.021, 3)
            if i:
                bulb = p - g.up * 0.12
                g.box("millBulb", bulb, 0.117, 0.119, 0.163, ANGLE)
                g.box("dark", p - g.up * 0.034, 0.071, 0.079, 0.093, ANGLE)
                for direction in (y.south, y.east):
                    panel(g, "millGlow", bulb, direction, 0.93, 0.93)

    for i in range(9):
        z = -39 + i * 6.49
        side = 1 if i % 2 else -1
        line(y(side * 10.66, z, 6.04), y(-side * 10.66, z + 6.49, 6.04), 18)
    for i in (8, 10, 12):
        x = 10.6 + i * 5.04
        y.box("millGreen", x, -6.65, 3.1, 0.126, 0.126, 5.97)
        y.block(x, -6.65, 0.126)

    def anchor(x, side):
        if side > 0:
            return y(x, 4.85, 5.93)
        if x < 49:
            return y(x, -5.11, 5.93)
        return y(x, -6.65, 5.93)

    for i in range(12):
        x = 10.6 + i * 5.04
        side = 1 if i % 2 else -1
        line(anchor(x, side), anchor(x + 5.04, -side), 11)


def shade(y, x, z, w, d):
    g = y.g
    p = y(x, z, 0.184)
    a, b = y.east * w / 2, y.south * d / 2
    g.quad("boatShadow", p - a - b, p - a + b, p + a + b, p + a - b, fit=True)


def furniture(y):
    g = y.g
    # café patios along trinity, the bistro and tank house lane.
    for x, z in (
        (7, -30),
        (7, -22),
        (7, 10),
        (7, 17),
        (7, 42),
        (-16, 33),
        (42, -2.64),
        (53, -6),
        (64, -6),
        (18, 55.6),
    ):
        p = y(x, z)
        shade(y, x, z, 5.2, 4.3)
        g.tube("dark", p, y(x, z, 3.4), 0.035, 6)
        g.tube("millGreen", p + g.up * 0.19, p + g.up * 0.92, 0.123, 6)
        g.tube("wood", p + g.up * 0.9, p + g.up * 0.997, 0.69, 8)
        for i in range(8):
            a, b = g.radial(i * math.pi / 4), g.radial((i + 1) * math.pi / 4)
            q = p + g.up * 3.32
            tint = "ivory" if x < 5 else "red" if x < 30 else "millGreen"
            r, s = p + a * 1.94 + g.up * 2.62, p + b * 1.94 + g.up * 2.62
            g.quad(tint, q + a * 0.02, q + b * 0.02, s, r)
            g.quad(tint, r, s, s - g.up * 0.14, r - g.up * 0.14)
            g.quad(
                "wood",
                p + g.up + a * 0.01,
                p + g.up + b * 0.01,
                p + g.up + b * 0.69,
                p + g.up + a * 0.69,
            )
        for side in (-1, 1):
            y.box("millGreen", x, z + side * 0.97, 0.65, 0.61, 0.56, 0.086)
            y.box("millGreen", x, z + side * 1.23, 0.87, 0.61, 0.08, 0.52)
            for dx in (-0.24, 0.24):
                y.box("drain", x + dx, z + side * 0.97, 0.412, 0.06, 0.39, 0.49)
            y.block(x, z + side * 0.96, 0.32)
        y.block(x, z, 0.6)
    for x, z in (
        (-12.6, 35),
        (-9.98, 35),
        (7.3, -38),
        (-7.51, -24),
        (-7.51, 2.2),
        (7.2, -12),
        (7.1, 6.2),
        (7.34, 23.1),
        (22, -3.9),
        (37, -3.88),
        (68, 3.05),
    ):
        shade(y, x, z, 2.4, 2.4)
        g.tube("millGreen", y(x, z, 0.132), y(x, z, 0.91), 0.47, 8, 0.65)
        g.tube("hedge", y(x, z, 0.82), y(x, z, 1.3), 0.77, 7, 0.44)
        for i in range(7):
            p = g.radial(i * 0.898)
            g.tube(
                "hedge",
                y(x, z, 1.28) + p * 0.45,
                y(x, z, 1.3) - p * 0.13,
                0.236,
                5,
                0.32,
            )
            g.box(
                ("red", "amber", "ivory")[i % 3],
                y(x, z, 1.483) + p * 0.43,
                0.096,
                0.096,
                0.083,
                i,
            )
        y.block(x, z, 0.642)
    for x, z in ((-6, -33), (-6, 13), (-6, 22), (6, 32), (6, 48), (-6, 45)):
        shade(y, x, z, 2.21, 4.3)
        for dx in (-0.2, 0, 0.2):
            y.box("wood", x + dx, z, 0.62, 0.174, 2.64, 0.088)
            y.box(
                "wood",
                x + math.copysign(0.26, x),
                z,
                0.99 + dx * 0.87,
                0.076,
                2.64,
                0.14,
            )
        for s in (-1, 1):
            y.box("dark", x, z + s * 0.96, 0.395, 0.49, 0.079, 0.43)
            y.box(
                "dark",
                x + math.copysign(0.26, x),
                z + s * 0.96,
                0.836,
                0.068,
                0.079,
                0.7,
            )
        for d in (-0.92, 0, 0.92):
            y.block(x, z + d, 0.386)


def paving(y, city):
    g = y.g
    court = Polygon(
        [
            xy(*p)
            for p in [
                (-123, -35),
                (-104, -46),
                (104, -46),
                (104, 62),
                (74, 65),
                (23, 76),
                (-12, 77),
                (-119, 36),
            ]
        ]
    )
    g.surface("millPavers", court.difference(city.asphalt), 0.164, 2.24)
    # stone gutters around the inlaid rail spurs.
    for x in (-5.34, 5.34):
        y.box("stone", x, 10.8, 0.17, 0.37, 112, 0.032)
    for x in (-0.733, 0.733):
        y.box("drain", x, 8.5, 0.17, 0.158, 105, 0.026)
        y.box("steel", x, 8.5, 0.196, 0.074, 105, 0.021)
    for z in (-2.75, 2.75):
        y.box("stone", 55, z, 0.173, 90, 0.26, 0.029)


def build(g, city):
    y = Yard(g)
    paving(y, city)
    halls(y, city)
    pitched(y, 27.83, -10.41, 6.36, 11.47, 35.66, 1.63, True)
    pitched(y, 16.5, 64.62, 6.98, 15.64, 13.97, 2.83)
    pitched(y, 91.26, 18.72, 7.58, 23.89, 28.03, 4.09)
    spirit_of_york(y)
    conveyors(y, city)
    stacks(y)
    gate(y)
    clock(y)
    lock_wall(y)
    festoons(y)
    furniture(y)
    walls = [
        face
        for shape, _, key in city.buildings
        if key in HALLS
        for face in g.masonry_faces(shape)
    ]

    def tenant(x, z, h, out, w, idx):
        # snap each marquee to its shop, including the oblique gristmill frontage.
        target = y(x, z)
        hits = []
        for start, axis, n, length in walls:
            delta = target - start
            if n.dot(out) < 0.8 or not w * 0.4 < delta.dot(axis) < length - w * 0.4:
                continue
            hits.append((abs(delta.dot(n)), start + axis * delta.dot(axis), n))
        distance, p, n = min(hits, key=lambda entry: entry[0])
        if distance > 4:
            raise ValueError(f"shop sign {idx} is {distance:.2f} m from its wall")
        y.plaque(p + n * 0.306 + g.up * h, n, w, idx)

    for x, z, w, idx in (
        (-10.27, 9.77, 5.49, 5),
        (-9.34, 0.02, 5.36, 6),
        (-20.36, 39.48, 4.97, 7),
    ):
        tenant(x, z, 4.11, y.east, w, idx)
    for x, z, w, idx in (
        (9.56, -27, 4.83, 8),
        (9.6, 12.25, 4.75, 9),
        (9.65, 20.18, 4.7, 10),
        (8.79, 64.19, 6.67, 11),
    ):
        tenant(x, z, 4.21, -y.east, w, idx)
    tenant(59.55, 4.25, 4.48, -y.south, 6.43, 14)
    tenant(91.2, 4.47, 4.33, -y.south, 8.02, 15)
