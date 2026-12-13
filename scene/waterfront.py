"""toronto harbour, positioned from the december 2026 bbbike osm extract.

local x runs south, y east. heights along the shore are relative to the quay,
with the water surface at -1.22 metres. only vessels sit outside the play area.
"""

import math
import random

from shapely import Point, Polygon

POWER_PLANT = 35893777
HARBOURFRONT = 146040703
STAGE = 340533307
PAVILION = 1348621345
DOCK_BUILDINGS = {894051291, 894051293}
CUSTOM = {POWER_PLANT, HARBOURFRONT, STAGE, PAVILION, *DOCK_BUILDINGS}


class Berth:
    """a local frame along the keel or frontage of a dock building."""

    def __init__(self, g, origin, direction):
        self.g = g
        self.origin = g.point(origin)
        self.axis = g.point(direction).normalized()
        self.side = g.up.cross(self.axis)
        self.angle = math.atan2(self.axis.y, self.axis.x)

    def __call__(self, u, v, h):
        return self.origin + self.axis * u + self.side * v + self.g.up * h

    def slab(self, material, u, v, h, length, width, thickness):
        self.g.box(material, self(u, v, h), length, width, thickness, self.angle, 4)


def panel(g, index, centre, out, width, height):
    # eight rows in the harbourfront atlas. leave a guard band at each edge.
    across = g.up.cross(out) * width / 2
    half = g.up * height / 2
    top, bottom = 1 - (index + 0.025) / 8, 1 - (index + 0.975) / 8
    g.quad(
        "harbourPanels",
        centre - across - half,
        centre + across - half,
        centre + across + half,
        centre - across + half,
        uv=[(0, bottom), (1, bottom), (1, top), (0, top)],
    )


def flag(g, origin, scale):
    across = g.point((0.32, 0.947))
    normal = across.cross(g.up)
    mid = origin + (across - g.up * 0.5) * scale
    for a, b, mat in ((-1, -0.5, "red"), (-0.5, 0.5, "ivory"), (0.5, 1, "red")):
        left, right = mid + across * (a * scale), mid + across * (b * scale)
        half = g.up * (0.5 * scale)
        g.quad(mat, left - half, right - half, right + half, left + half)
    half_leaf = [
        (0, 0.426),
        (0.11, 0.26),
        (0.17, 0.3),
        (0.14, 0.02),
        (0.29, 0.19),
        (0.33, 0.11),
        (0.45, 0.14),
        (0.39, 0),
        (0.44, -0.03),
        (0.21, -0.19),
        (0.24, -0.26),
        (0.026, -0.22),
        (0.032, -0.4),
    ]
    outline = half_leaf + [(-x, y) for x, y in reversed(half_leaf[1:])]
    for offset in (-0.015, 0.015):
        centre = mid + normal * offset
        rim = [centre + (across * x + g.up * y) * scale for x, y in outline]
        for i, p in enumerate(rim):
            g.batches["red"].append(((centre, rim[i - 1], p), [(0, 0), (1, 0), (0, 1)]))


def hull(frame, length, width, height, material):
    # successive waterlines taper to a narrow bow. the ferry is double-ended.
    g = frame.g
    l, w = length / 2, width / 2
    stations = [(-1, 0.63), (-0.72, 0.97), (0.32, 1), (0.64, 0.77), (1, 0.02)]
    if length > 20:
        stations = [
            (-1, 0.55),
            (-0.91, 0.87),
            (-0.74, 1),
            (0.74, 1),
            (0.91, 0.87),
            (1, 0.55),
        ]
    outline = [(x * l, y * w) for x, y in stations] + [
        (x * l, -y * w) for x, y in reversed(stations)
    ]
    bottom = [frame(x * 0.95, y * 0.77, -1.32) for x, y in outline]
    top = [frame(x, y, height) for x, y in outline]
    for i, p in enumerate(top):
        g.quad(material, bottom[i - 1], bottom[i], p, top[i - 1])
    g.polygon("concrete", top, height)
    # a soft contact shadow seats the curved hull in the water.
    g.quad(
        "boatShadow",
        frame(-l * 1.45, -w * 2, -1.184),
        frame(l * 1.45, -w * 2, -1.184),
        frame(l * 1.45, w * 2, -1.184),
        frame(-l * 1.45, w * 2, -1.184),
        fit=True,
    )


def ferry(g, position, index):
    boat = Berth(g, position, (0.899, 0.438))
    slab = boat.slab
    hull(boat, 39, 10.6, 0.35, "dark")
    # enclosed passenger deck and open upper promenade under a long canopy.
    slab("ivory", 0, 0, 1.5, 33.9, 9.83, 2.42)
    slab("navy", 0, 0, 0.49, 34.25, 9.95, 0.28)
    slab("ivory", 0, 0, 2.84, 34.6, 10.3, 0.33)
    slab("navy", 0, 0, 3.23, 34.6, 10.23, 0.49)
    slab("roof", 0, 0, 5.62, 32.8, 10.44, 0.28)
    slab("ivory", 0, 0, 4.33, 9, 5.9, 2.48)
    for s in (-1, 1):
        out = boat.side * s
        for i in range(-10, 11):
            slab("glass", 1.54 * i, 4.93 * s, 1.76, 1.2, 0.045, 1.12)
            slab("dark", 1.54 * i, 4.96 * s, 2.11, 1.2, 0.04, 0.052)
            for h in (3.9, 6.22):
                g.tube(
                    "steel",
                    boat(1.54 * i, 5 * s, h - 0.57),
                    boat(1.54 * i, 5 * s, h + 0.48),
                    0.049,
                    5,
                )
        for i in range(-4, 5):
            g.tube(
                "ivory",
                boat(i * 3.79, 4.86 * s, 3),
                boat(i * 3.79, 4.86 * s, 5.57),
                0.081,
                6,
            )
        for h in (3.74, 4.29, 6.19, 6.65):
            g.tube("steel", boat(-15.6, 5 * s, h), boat(15.6, 5 * s, h), 0.049, 6)
        for i in range(-3, 4):
            slab("wood", i * 3.94, 4.18 * s, 3.47, 2.93, 0.58, 0.42)
        # pilothouses at each end have their own lookout, mast and life rings.
        slab("ivory", 12.63 * s, 0, 6.96, 4, 5.6, 2.47)
        slab("glass", 12.63 * s, 0, 7.42, 4.08, 5.67, 1.19)
        slab("roof", 12.63 * s, 0, 8.32, 4.63, 6.13, 0.28)
        for k in (-1, 0, 1):
            slab("ivory", 12.63 * s, k * 1.66, 7.48, 4.15, 0.096, 1.22)
        g.tube("steel", boat(10 * s, 0, 5.63), boat(10 * s, 0, 12.5), 0.079, 6)
        flag(g, boat(10 * s, 0, 12.4), 0.96)
        for i in range(-3, 4):
            slab("glass", 16.97 * s, i * 1.27, 1.74, 0.1, 0.99, 1.14)
        for y in (-4.2, 4.2):
            g.tube("dark", boat(17.86 * s, y, 0.35), boat(17.86 * s, y, 1), 0.21)
            g.tube("steel", boat(17.86 * s, y, 1), boat(17.86 * s, y, 1.11), 0.25)
        for end in (-1, 1):
            centre = boat(end * 13.3, s * 5.08, 6.26)
            for k in range(12):

                def rim(i, centre=centre):
                    a = i * math.tau / 12
                    return (
                        centre + (boat.axis * math.sin(a) + g.up * math.cos(a)) * 0.48
                    )

                g.tube("amber" if k % 3 else "ivory", rim(k), rim(k + 1), 0.107, 5)
        panel(g, index, boat(0, s * 5.15, 3.29), out, 6.9, 0.65)
    g.tube("ivory", boat(0, 0, 5.66), boat(0, 0, 8.68), 1.34, 16, 1.17)
    g.tube("navy", boat(0, 0, 8.68), boat(0, 0, 9.41), 1.18, 16, 1.12)
    for y in (-0.54, 0.54):
        g.tube("dark", boat(0, y, 9.3), boat(0, y, 9.95), 0.28, 8)


def terminal(g, city):
    # jack layton ticket canopy, osm 894051292. leave the gaps between booths open.
    gate = Berth(g, (33.08, 1273.82), (23.82, -7.78))
    forecourt = Polygon(
        [
            gate(x, y, 0)[:2]
            for x, y in ((-13, -9), (-8, -15), (8, -15), (14, -8), (14, 8), (-13, 8))
        ]
    )
    g.surface(
        "path", forecourt.difference(city.structures).difference(city.lake), 0.059, 3.2
    )
    gate.slab("roofedge", 0, 0, 5.22, 26.6, 7.42, 0.28)
    gate.slab("navy", 0, -3.57, 4.63, 26.55, 0.31, 1.13)
    panel(g, 0, gate(0, -3.745, 4.66), -gate.side, 15.8, 1.08)
    for x in (-12.48, -7.48, -2.48, 2.48, 7.48, 12.48):
        gate.slab("steel", x, 0, 5, 0.18, 6.92, 0.36)
        for y in (-3, 3):
            g.tube("steel", gate(x, y, 0), gate(x, y, 5.04), 0.116)
            g.add_obstacle(gate(x, y, 0), 0.16)
    for i in range(5):
        x = (i - 2) * 5
        centre = gate(x, -0.4, 0)
        g.revolved(
            centre,
            [
                (0, 1.32, "rim"),
                (1, 1.32, "glass"),
                (2.98, 1.32, "steel"),
                (3.02, 1.44, "rim"),
                (3.75, 1.44, "roof"),
                (3.76, 0.02, "roof"),
            ],
            20,
        )
        for angle in range(0, 360, 45):
            p = centre + g.radial(math.radians(angle)) * 1.325
            g.tube("steel", p + g.up, p + g.up * 3, 0.043, 5)
        panel(g, (2, 1, 1, 1, 3)[i], gate(x, -1.865, 3.38), -gate.side, 2.52, 0.48)
        gate.slab("steel", x, -1.72, 1.08, 1.68, 0.52, 0.11)
        gate.slab("entryglass", x, -1.67, 1.92, 1.24, 0.14, 1.59)
        gate.slab("sankofalight", x, -2.5, 5.036, 3.9, 0.12, 0.086)
        g.add_obstacle(centre, 1.32)

    # mainland docks, from east to west. the ferry route already has its own
    # boarding interaction on shore, so these vessels stay tied up in harbour.
    ferry(g, (80.4, 1327.4), 4)
    ferry(g, (61.4, 1366.6), 5)
    for i, pos in enumerate(((52.95, 1334.68), (60.65, 1319.12), (68.6, 1303.1))):
        frame = Berth(g, pos, (-0.438, 0.899))
        for x in (-4.2, 4.2):
            g.tube("steel", frame(x, -1.4, 0), frame(x, -1.4, 4.67), 0.134)
            g.add_obstacle(frame(x, -1.4, 0), 0.15)
        frame.slab("navy", 0, -1.4, 4.21, 8.7, 0.3, 1.16)
        panel(g, i + 1, frame(0, -1.58, 4.21), -frame.side, 8.48, 1.04)


def marina(g, city):
    # marina four is delimited by mapped finger piers. reject a berth when a
    # dock or the shore would cut through any part of the hull.
    from shapely import LineString, STRtree

    docks = STRtree([LineString(p) for p in city.data["piers"]])
    rng = random.Random(617)
    for anchor, spacings in [
        ((294.77, 606.11), [9.28, 9.48, 9.26, 9.78]),
        ((265.88, 599.61), [8.3, 9.04, 8.72, 8.78, 9.05]),
        ((224, 582.72), [12.05, 11.9, 10.68]),
    ]:
        pier = Berth(g, anchor, (0.956, 0.293))
        step = 0
        for gap in spacings:
            for side in (-1, 1):
                if rng.random() < 0.16:
                    continue
                length = rng.uniform(8.85, 12.31)
                centre = pier(side * (length / 2 + 1.55), -step - gap / 2, 0)
                at = Berth(g, centre, pier.axis * side)
                l = length / 2
                outline = Polygon(
                    [
                        at(x, y, 0)[:2]
                        for x, y in ((-l, -1.74), (l, -1.74), (l, 1.74), (-l, 1.74))
                    ]
                )
                if not city.lake.contains(outline) or len(
                    docks.query(outline, predicate="dwithin", distance=0.8)
                ):
                    continue
                hull(
                    at,
                    length,
                    3.4,
                    -0.27,
                    rng.choice(("navy", "ivory", "ivory", "rim")),
                )
                at.slab("roof", -0.62, 0, 0.04, 4.2, 2.47, 0.62)
                at.slab("glass", -0.62, 0, 0.36, 3.98, 2.34, 0.38)
                at.slab("ivory", -0.62, 0, 0.62, 4.16, 2.43, 0.17)
                mast = at(0.42, 0, length + 0.6)
                g.tube("steel", at(0.42, 0, 0.65), mast, 0.073, 6, 0.045)
                g.tube("roofedge", at(0.42, 0, 1.64), at(-l + 0.21, 0, 1.64), 0.11, 6)
                for end in (-1, 1):
                    g.tube("steel", at(end * (l - 0.32), 0, -0.24), mast, 0.027, 4)
                    g.tube("steel", at(0.42, end * 1.54, -0.24), mast, 0.022, 4)
                flag(g, mast, 0.57)
            step += gap


# openstreetmap ways 172728993 and 189306980. the land behind the sand
# remains a park, with the waterfront walking trail outside the beach.
SUGAR = [
    (-270.6, 1910.31),
    (-334.6, 1879.03),
    (-329.38, 1886.03),
    (-316.2, 1900.57),
    (-297.6, 1917.83),
    (-296.46, 1912.81),
    (-293.89, 1911.59),
    (-290.58, 1914.16),
    (-291.35, 1916.66),
    (-288.3, 1919.44),
    (-287.35, 1926.51),
    (-279.77, 1936.85),
    (-271.94, 1929.28),
    (-269.73, 1932.06),
    (-277.54, 1939.86),
    (-276.06, 1942.62),
    (-266.21, 1947.34),
    (-252.9, 1954.19),
    (-242.68, 1976.51),
    (-236.81, 1983.68),
    (-212.13, 1937.61),
]
HTO = [
    (378.94, 234.45),
    (360.83, 339.92),
    (344.48, 335.18),
    (350.38, 315.62),
    (347.47, 314.64),
    (366.81, 250.11),
    (369.66, 251.02),
    (375.11, 233.27),
]


def chair(g, centre, angle, mat):
    # sloping adirondack back and broad horizontal arms, open under the seat.
    front = g.radial(angle)
    side = g.up.cross(front)

    def at(x, y, h):
        return centre + front * x + side * y + g.up * h

    g.quad(
        mat,
        at(-0.28, -0.36, 0.34),
        at(0.35, -0.36, 0.47),
        at(0.35, 0.36, 0.47),
        at(-0.28, 0.36, 0.34),
    )
    for i in range(-2, 3):
        a = i * 0.138
        b = i * 0.16
        top = 1.21 - 0.018 * i * i
        g.quad(
            mat,
            at(-0.27, a - 0.06, 0.32),
            at(-0.27, a + 0.06, 0.32),
            at(-0.55, b + 0.074, top),
            at(-0.55, b - 0.074, top),
        )
    for s in (-1, 1):
        y = s * 0.35
        g.quad(
            mat,
            at(-0.53, y, 0.06),
            at(0.31, y, 0.37),
            at(0.31, y, 0.5),
            at(-0.53, y, 0.17),
        )
        g.box(mat, at(0.25, y, 0.38), 0.14, 0.075, 0.66, angle)
        g.box(mat, at(0, y, 0.72), 0.88, 0.17, 0.05, angle)
    g.box(mat, at(-0.4, 0, 0.68), 0.065, 0.86, 0.086, angle)
    g.add_obstacle(centre, 0.41)


def beach(g, city, shape, colour, count, heading):
    # best-candidate sampling spreads seats evenly without a rigid grid,
    # leaving space around the trees in the original survey.
    rng = random.Random(count)
    sand = Polygon(shape)
    g.surface("beach", sand, 0.053, 4.5)
    inside = sand.buffer(-2.28).difference(city.asphalt)
    x0, y0, x1, y1 = inside.bounds
    centres = []
    for n in range(count):
        options = []
        while len(options) < 100:
            p = Point(rng.uniform(x0, x1), rng.uniform(y0, y1))
            if inside.contains(p):
                options.append(p)
        chosen = max(
            options, key=lambda p: min((p.distance(q) for q in centres), default=0)
        )
        centres.append(chosen)
        centre = g.point(chosen.coords[0])
        g.tube("steel", centre, centre + g.up * 3.11, 0.055, 6)
        g.add_obstacle(centre, 0.1)
        # curved aluminium panels with a slim metal rib below each seam.
        for i in range(12):
            a, b = g.radial(i * math.tau / 12), g.radial((i + 1) * math.tau / 12)

            def edge(axis, r, centre=centre):
                return centre + axis * r + g.up * (3.04 - 0.129 * r * r)

            for r, s in ((0.03, 0.95), (0.95, 1.94)):
                g.quad(colour, edge(a, r), edge(a, s), edge(b, s), edge(b, r))
            if i % 2 == 0:
                g.tube("steel", centre + g.up * 2.73, edge(a, 1.92), 0.022, 4)

        # waterfront toronto specifies 150 white chairs under 36 pink umbrellas.
        seats = 5 if count == 36 and n < 6 else 4
        phase = rng.random() * math.tau
        for k in range(seats):
            pos = centre + g.radial(phase + k * math.tau / seats) * rng.uniform(
                1.08, 1.41
            )
            mat = (
                "ivory"
                if count == 36
                else rng.choice(
                    ("ivory", "parasolPink", "parasolYellow", "red", "navy")
                )
            )
            chair(g, pos, heading + rng.uniform(-0.72, 0.72), mat)


def granite(g):
    # candy-striped glacial boulders between the sand and the promenade.
    for x, y, radius in [
        (-293.6, 1916.1, 2.85),
        (-279.8, 1942.1, 3.25),
        (-282.9, 1944.9, 1.8),
    ]:
        centre = g.point((x, y))
        points = [
            g.radial(i * math.tau / 8) * radius * (0.92 + 0.13 * math.sin(i * 15.7))
            for i in range(8)
        ]
        last = None
        for height, scale, mat in (
            (0, 0.78, "granite"),
            (0.47, 1, "granite"),
            (0.91, 0.96, "red"),
            (1.02, 0.94, "ivory"),
            (1.13, 0.92, "red"),
            (1.24, 0.9, "granite"),
            (1.67, 0.67, "granite"),
        ):
            row = [centre + p * scale + g.up * (height + p.x * 0.074) for p in points]
            if last:
                for i, pt in enumerate(row):
                    g.quad(mat, last[i - 1], last[i], pt, row[i - 1], 3)
            last = row
        for i, p in enumerate(last):
            g.batches["granite"].append(
                ((last[i - 1], p, centre + g.up * 1.94), [(0, 0), (1, 0), (0.5, 1)])
            )
        g.add_obstacle(centre, radius * 0.92)


def stage(g):
    # the roof is a sector, curving from the lake to the marina. the outer
    # shell hangs in scallops between pairs of stays on six perimeter masts.
    centre = g.point((280.9, 660.5))

    def at(f, r, h):
        return centre + g.radial(-1.29 + 1.595 * f) * r + g.up * h

    steps = 30
    for i in range(steps):
        a, b = i / steps, (i + 1) / steps
        for r, s in ((5, 14), (14, 23), (23, 32)):
            g.quad(
                "roof",
                at(a, r, 11.65),
                at(b, r, 11.65),
                at(b, s, 11.65),
                at(a, s, 11.65),
            )
            for h in (10.42, 11.38):
                g.tube("rim", at(a, r, h), at(a, s, h), 0.071, 4)
                g.tube("rim", at(a, s, h), at(b, s, h), 0.071, 4)
            g.tube("steel", at(a, s, 10.42), at(b, s, 11.38), 0.061, 4)
        ha = 5.8 + 1.55 * math.sin(math.pi * (i % 6) / 6)
        hb = 5.8 + 1.55 * math.sin(math.pi * ((i + 1) % 6) / 6)
        g.quad(
            "ivory", at(a, 32, 11.65), at(b, 32, 11.65), at(b, 36, hb), at(a, 36, ha)
        )
        g.tube("steel", at(a, 36, ha), at(b, 36, hb), 0.09, 5)
        # shallow tiered rows, broken into sections by radial aisles.
        if i % 10 not in (0, 9):
            for level in range(7):
                r = 13 + level * 2.26
                h = 0.58 + level * 0.14
                g.quad(
                    "navy",
                    at(a, r, h),
                    at(b, r, h),
                    at(b, r + 0.8, h),
                    at(a, r + 0.8, h),
                )
                g.quad(
                    "dark",
                    at(a, r + 0.8, 0.04),
                    at(b, r + 0.8, 0.04),
                    at(b, r + 0.8, h + 0.72),
                    at(a, r + 0.8, h + 0.72),
                )
                if i % 2 == 1:
                    g.add_obstacle(at(a, r + 0.75, 0), 0.74)
    for i in range(6):
        f = i / 5
        foot = at(f, 34, 0)
        tip = at(f, 34, 18.7)
        g.tube("tower", foot, tip, 0.29, 8, 0.16)
        g.add_obstacle(foot, 0.29)
        flag(g, tip, 1.25)
        for delta in (-0.1, 0.1):
            g.tube("steel", tip, at(f + delta, 31.6, 11.65), 0.045, 5)
            g.tube("rim", at(f, 34, 3.8), at(f + delta * 0.46, 32, 10.4), 0.114, 6)
    direction = g.radial(-0.5)
    screen = Berth(g, centre, direction)
    screen.slab("dark", 1.9, 0, 5, 1.1, 16, 9.5)
    panel(g, 7, screen(2.48, 0, 6.5), direction, 13, 2)
    for side in (-1, 1):
        screen.slab("dark", 3.1, 7 * side, 7.15, 1, 1.4, 4.35)
        for i in range(5):
            screen.slab("steel", 3.62, 7 * side, 5.6 + i * 0.83, 0.06, 1.18, 0.07)


def warehouses(g, city):
    # keep the exact collision outlines of the theatre, gallery and main building.
    for shape, _, key in city.buildings:
        if key not in CUSTOM:
            continue
        if key in DOCK_BUILDINGS:
            g.edges("brick", shape, 0, 3.24, 4)
            g.surface("roof", shape, 3.24)
            g.stone_course(shape, 3.21)
            for a, axis, out, length in g.masonry_faces(shape):
                count = max(1, round(length / 4))
                for i in range(count):
                    midpoint = a + axis * ((i + 0.5) * length / count) + out * 0.18
                    span = axis * length / count * 0.39
                    g.wall(
                        "entryglass", midpoint - span, midpoint + span, 0.38, 2.82, 4
                    )
            continue
        if key == STAGE:
            g.edges("dark", shape, 0, 1.2)
            g.surface("wood", shape, 1.2, 5)
            continue
        gallery = key == POWER_PLANT
        h = {POWER_PLANT: 13.6, HARBOURFRONT: 8.9, PAVILION: 4.6}[key]
        mat = "brick" if gallery else "concrete"
        g.edges(mat, shape, 0, h, 4)
        g.surface("stone", shape, h)
        g.stone_course(shape, h, 0.27)
        for a, axis, out, length in g.masonry_faces(shape):
            bays = max(1, round(length / 4.2))
            for n in range(bays):
                centre = a + axis * (length * (n + 0.5) / bays) + out * 0.1
                span = axis * (length / bays * (0.29 if gallery else 0.45))
                for floor in range(2 if h > 5 else 1):
                    lo = 0.35 + 4.34 * floor
                    g.wall("glass", centre - span, centre + span, lo, lo + 3.45)
                    p = centre + out * 0.05
                    g.wall("steel", p - axis * 0.05, p + axis * 0.05, lo, lo + 3.45)
                    g.wall("steel", p - span, p + span, lo + 2.44, lo + 2.53)
                if n:
                    pos = a + axis * (length * n / bays) + out * 0.11
                    g.box(
                        mat,
                        pos + g.up * (h / 2),
                        0.39,
                        0.47,
                        h,
                        math.atan2(axis.y, axis.x),
                        4,
                    )
            if gallery and length > 22 and (out.x > 0.8 or out.y > 0.8):
                panel(
                    g,
                    6,
                    a + axis * (length / 2) + out * 0.45 + g.up * 11.34,
                    out,
                    14.4,
                    1.99,
                )
            if key == HARBOURFRONT and length > 20:
                panel(
                    g,
                    7,
                    a + axis * (length / 2) + out * 0.45 + g.up * 5.02,
                    out,
                    14.1,
                    1.92,
                )
    # the gallery's tapered red brick stack, osm node 555405453.
    base = g.point((256.23, 778.86))
    g.revolved(
        base,
        [
            (0, 2.86, "brick"),
            (15, 2.62, "brick"),
            (37.6, 1.86, "dark"),
            (37.88, 1.88, "brick"),
            (45.5, 1.64, "brick"),
            (46.12, 1.86, "brick"),
            (46.38, 1.86, "dark"),
            (46.38, 1.33, "dark"),
            (44, 1.32, "dark"),
            (44, 0.001, "dark"),
        ],
        28,
    )
    # a monitor roof over the former boiler room and clerestory glazing.
    gallery = Berth(g, (245.7, 763.2), (0.958, 0.286))
    gallery.slab("brick", 0, 0, 16, 32, 18, 6.2)
    gallery.slab("glass", 0, 0, 18.6, 32.1, 18.2, 1.4)
    gallery.slab("roof", 0, 0, 19.4, 32.5, 18.6, 0.35)
    for i in range(-5, 6):
        gallery.slab("brick", i * 3, 0, 16.5, 0.38, 18.55, 5.7)
    # the main building has a long glazed entrance with a covered forecourt.
    for x, y in [(161.6, 682.5), (215.2, 700.2)]:
        frame = Berth(g, (x, y), (-0.289, 0.957))
        frame.slab("glass", 0, 0, 10.8, 20.6, 11.4, 3.82)
        frame.slab("roof", 0, 0, 12.75, 21.16, 11.9, 0.41)
        panel(g, 7, frame(0, 5.77, 10.77), frame.side, 17.8, 2.54)


def build(g, city):
    warehouses(g, city)
    stage(g)
    terminal(g, city)
    marina(g, city)
    beach(g, city, SUGAR, "parasolPink", 36, -1.12)
    beach(g, city, HTO, "parasolYellow", 18, 0.15)
    granite(g)
