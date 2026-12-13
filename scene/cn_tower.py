"""toronto's concrete tripod, observation decks and broadcast mast, in metres."""

from itertools import pairwise
from math import cos, pi, sin, tau

from shapely import Point, Polygon, union_all

# the glb carries these surface roles in uv.x for deck/cn-tower.js.
CONCRETE, TRIM, ELEVATOR, RADOME, STEEL, WINDOW = range(1, 7)
RIM, GANTRY, FLOOD, SHAFT, MAST, BEACON = range(7, 13)
AXIS = -0.140904  # direction of the south leg in local x/z
CENTRE = (-209, 357)
ENTRANCE = 24
BASE_RADIUS = 28.2
BASE_HALF_WIDTH = 4.94


def offset_point(angle, radius, offset=0):
    x = radius * cos(angle) - offset * sin(angle)
    z = radius * sin(angle) + offset * cos(angle)
    return (CENTRE[0] + x, CENTRE[1] - z)


def footprint():
    # use the outer concrete faces, leaving the paths under the canopy accessible.
    shapes = [Point(CENTRE).buffer(ENTRANCE, quad_segs=12)]
    for i in range(3):
        angle = AXIS + tau * i / 3
        shapes.append(
            Polygon(
                [
                    offset_point(angle, radius, sign * BASE_HALF_WIDTH)
                    for radius, sign in [(16, -1), (BASE_RADIUS, -1), (BASE_RADIUS, 1), (16, 1)]
                ]
            )
        )
    return union_all(shapes)


def build(builder):
    def point(angle, radius, height, offset=0):
        return builder.point(offset_point(angle, radius, offset), height)

    def face(role, a, b, c, d, gain=1):
        # blender flips v on gltf export. each face has constant role and light gain.
        uv = [(role, 1 - gain)] * 4
        builder.quad("cnTower", a, b, c, d, uv=uv)

    def rings(profile, sides, rotation=0):
        # a row describes the endpoint of the band rising from the preceding row.
        for start, end in pairwise(profile):
            low, inner = start[:2]
            high, outer, role, *gain = end
            for i in range(sides):
                a = rotation + tau * i / sides
                z = rotation + tau * (i + 1) / sides
                face(
                    role,
                    point(a, inner, low),
                    point(a, outer, high),
                    point(z, outer, high),
                    point(z, inner, low),
                    *gain,
                )

    def panel(angle, low, high, radius, end, width, top, role, gain=1, offset=0):
        face(
            role,
            point(angle, radius, low, offset - width),
            point(angle, end, high, offset - top),
            point(angle, end, high, offset + top),
            point(angle, radius, low, offset + width),
            gain,
        )

    # elevation, radius and half-width at the outer face of each buttress.
    legs = [
        (0, BASE_RADIUS, BASE_HALF_WIDTH),
        (22, 25.7, 4.85),
        (50, 22.7, 4.67),
        (90, 19.0, 4.42),
        (140, 15.53, 4.22),
        (185, 13.42, 4),
        (230, 12, 3.86),
        (278, 11.15, 3.77),
        (324, 10.84, 3.66),
        (335, 11.1, 3.78),
    ]
    rings([(0, 11.7), (110, 10.6, CONCRETE, 0.5), (335, 8.28, CONCRETE, 0.6)], 6, AXIS)
    for i in range(3):
        a = AXIS + tau * i / 3
        for (lo, r, w), (hi, end, top) in pairwise(legs):
            panel(a, lo, hi, r, end, w, top, CONCRETE)
            for sign in [-1, 1]:
                face(
                    CONCRETE,
                    point(a, r, lo, sign * w),
                    point(a, 4, lo, sign * w),
                    point(a, 4, hi, sign * top),
                    point(a, end, hi, sign * top),
                    0.53,
                )
                panel(a, lo, hi, r + 0.04, end + 0.04, 0.145, 0.145, TRIM, 0.72, sign * 3.36)

        gap = a + pi / 3
        panel(gap, 8, 334, 11.95, 8.34, 3.42, 2.87, TRIM)
        panel(gap, 8, 334, 12.07, 8.47, 2.66, 2.34, ELEVATOR)
        panel(gap, 8, 334, 12.2, 8.61, 0.135, 0.135, TRIM)
        for sign in [-1, 1]:
            panel(gap, 8, 334, 12.26, 8.65, 0.18, 0.18, CONCRETE, 0.94, sign * 2.62)

    # rounded radome, observation glazing, restaurant and maintenance gantry.
    rings(
        [
            (326, 9),
            (328, 11.6, CONCRETE),
            (330, 13.4, TRIM),
            (331, 15.8, TRIM),
            (331.4, 17.74, RADOME, 0.54),
            (332, 18.97, RADOME, 0.72),
            (333.2, 19.95, RADOME, 0.91),
            (335.4, 20.37, RADOME, 1.1),
            (337.4, 20.17, RADOME),
            (338.2, 19.34, RADOME, 0.75),
            (338.43, 19.12, TRIM),
            (339.18, 20, TRIM),
            (341.5, 21.17, ELEVATOR, 1.45),
            (342, 21.54, TRIM),
            (342.56, 21.77, STEEL, 0.82),
            (345.39, 22.1, WINDOW, 0.5),
            (345.98, 22.31, TRIM),
            (346.48, 22.47, RIM, 0.36),
            (349.43, 22.47, WINDOW, 0.93),
            (350, 22.46, TRIM),
            (350.35, 22.57, RIM, 1.2),
            (352.78, 22.51, WINDOW, 1.1),
            (353.3, 22.75, TRIM),
            (354.06, 22.75, RIM, 1.13),
            (354.75, 21.66, STEEL),
            (355.26, 20.63, TRIM),
            (355.65, 20.2, RIM, 0.39),
            (359.62, 19.6, GANTRY),
            (360.35, 19.39, RIM, 0.98),
            (360.51, 18.7, TRIM),
            (362.8, 13, STEEL, 0.5),
            (364, 8, TRIM),
            (364, 0, TRIM),
        ],
        160,
    )
    for i in range(40):
        a = i * tau / 40
        panel(a, 354, 360.65, 20.5, 19.58, 0.09, 0.09, STEEL, 0.6)
        panel(a, 360.36, 361.48, 19.4, 19.5, 0.385, 0.33, FLOOD, 1.6)
        if i % 4 == 0:
            panel(a, 361, 365.4, 15, 13, 0.41, 0.56, TRIM, 0.8)

    # the six flat faces continue above the roof to the upper lookout.
    rings([(357, 8.27), (371, 7.95, SHAFT, 0.61), (432, 6.96, SHAFT), (443, 6.55, SHAFT, 0.84)], 6, AXIS)
    for i in range(6):
        a = AXIS + (i + 0.5) * pi / 3
        panel(a, 367, 374, 6.95, 6.87, 0.5, 0.5, TRIM, 0.88)
        panel(a, 427, 432, 6.24, 6.12, 0.42, 0.42, TRIM, 0.81)
    rings(
        [
            (439.3, 6),
            (441.6, 9.7, STEEL),
            (442.1, 10.51, RIM, 0.9),
            (443.2, 10.74, RADOME, 0.96),
            (444.16, 10.61, TRIM),
            (446.91, 10.49, WINDOW, 0.8),
            (447.61, 10.24, RIM, 1.21),
            (448.36, 10.08, TRIM),
            (449.53, 8.7, STEEL, 0.7),
            (451, 7.12, SHAFT),
            (453, 6.01, STEEL, 0.67),
            (455.1, 5.88, TRIM),
            (456.3, 5.62, RIM, 0.38),
            (457.3, 4.7, STEEL),
        ],
        80,
    )
    rings(
        [
            (455, 4.85),
            (459, 4.78, MAST),
            (471.27, 4.65, MAST),
            (472.04, 4.9, STEEL),
            (472.48, 4.9, RADOME, 0.5),
            (473, 4.2, TRIM),
            (484.6, 4.14, MAST, 0.79),
            (485.1, 4.42, RIM, 0.51),
            (486.16, 4.4, TRIM),
            (487, 3.46, STEEL),
            (501.69, 3.28, MAST, 0.9),
            (502, 3.89, STEEL),
            (502.58, 3.8, RADOME, 0.67),
            (503, 2.68, TRIM),
            (517.6, 2.59, MAST, 0.88),
            (518.6, 2.88, STEEL),
            (519, 2.04, TRIM),
            (532.5, 1.84, MAST, 0.78),
            (533.14, 2.02, RADOME, 0.61),
            (533.41, 1.19, TRIM),
            (545, 1.08, MAST, 0.72),
            (546, 0.86, STEEL),
            (551.8, 0.61, MAST),
            (552, 0.97, BEACON),
            (553.33, 0.83, BEACON),
            (553.33, 0, BEACON),
        ],
        48,
    )
    for h, r in [(360.9, 19.48), (448.5, 9.7), (487, 3.88), (518.78, 2.92), (541, 1.28)]:
        for i in range(4):
            panel(i * pi / 2 + 0.53, h, h + 0.86, r, r, 0.47, 0.47, BEACON)

    # the entrance stays on its original 24 m collision footprint.
    rings(
        [
            (0, ENTRANCE),
            (5.8, ENTRANCE, WINDOW, 0.68),
            (5.93, 28.8, RIM, 0.63),
            (6.3, 29.07, RIM, 0.52),
            (7.34, 29.08, STEEL, 0.71),
            (7.62, 28, TRIM),
            (8.34, 17.5, STEEL, 0.44),
            (8.34, 0, TRIM),
        ],
        96,
    )
    for i in range(32):
        panel(i * tau / 32, 7.35, 8.03, 28.42, 28.42, 0.37, 0.37, FLOOD, 0.53)
    centre = builder.point(CENTRE)
    for i in range(18):
        # every sixth support would run through one of the concrete legs.
        if i % 6:
            axis = builder.radial(i * tau / 18 - AXIS)
            builder.tube("rim", centre + axis * 25, centre + axis * 28 + builder.up * 6, 0.24)
