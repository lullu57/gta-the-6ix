"""front street colonnade and great hall on the mapped station footprint."""

import math

from shapely import Polygon

STATION = 14744491


def build(g, city):
    # local coordinates run from york to bay, then out towards front street.
    # keep the portico inside the walkable plaza's existing collision boundary.
    origin = g.point((-521.4, 873.16))
    along = g.point((-0.281, 0.96)).normalized()
    out = g.up.cross(along)
    angle = math.atan2(along.y, along.x)

    def at(u, depth, height=0):
        return origin + along * u + out * depth + g.up * height

    def slab(mat, u, depth, h, w, d, t):
        g.box(mat, at(u, depth, h), w, d, t, angle, 4)

    def panel(u, depth, width, lo, hi, x, y, w, h):
        # one atlas for the carved lettering, art banners and entrance bays.
        a, b = u + width / 2, u - width / 2
        left, right = (x + 2) / 2048, (x + w - 2) / 2048
        top, bottom = 1 - (y + 2) / 1024, 1 - (y + h - 2) / 1024
        g.quad(
            "union",
            at(a, depth, lo),
            at(b, depth, lo),
            at(b, depth, hi),
            at(a, depth, hi),
            uv=[(left, bottom), (right, bottom), (right, top), (left, top)],
        )

    portico = Polygon(
        [at(u, v)[:2] for u, v in [(-43, -5), (42, -5), (42, 13), (-43, 13)]]
    )
    for shape, _, key in city.buildings:
        if key != STATION:
            continue
        body = shape.difference(portico)
        g.edges("limestone", body, 0, 17.4, 5)
        g.surface("roof", body, 17.4)
        for z in (1.1, 14.35, 17.4):
            g.stone_course(body, z)
        for wing in g.parts(body):
            for a, axis, normal, width in g.masonry_faces(wing):
                mid = a + axis * (width / 2)
                if (
                    abs((mid - origin).dot(along)) < 43.1
                    and (mid - origin).dot(out) > -10
                ):
                    continue
                bays = max(1, round(width / 4.05))
                for i in range(bays):
                    p = a + axis * ((i + 0.5) * width / bays) + normal * 0.08
                    span = axis * (width / bays * 0.25)
                    for z in (1.8, 5.95, 10.1):
                        g.wall("entryglass", p - span, p + span, z, z + 2.85, fit=True)
                        sill = p + normal * 0.13
                        g.wall("stone", sill - span, sill + span, z - 0.18, z, 3)

    # raised central attic and stepped cornice above the great hall.
    slab("limestone", 0, -26, 20.45, 50, 46, 5.95)
    slab("roof", 0, -26, 23.48, 50.6, 46.6, 0.28)
    for side in (-1, 1):
        slab("entryglass", side * 25.08, -26, 20.3, 0.2, 36, 4.9)
    slab("limestone", 0, -2.95, 16.01, 87, 7.3, 5.94)
    for z, thickness, depth in (
        (13.35, 0.32, 7.8),
        (14.7, 0.4, 8.1),
        (18.27, 0.22, 7.8),
        (18.88, 0.4, 8.4),
    ):
        slab("limestone", 0, -2.95, z, 87.6, depth, thickness)
    panel(0, 0.78, 41.2, 15, 18.1, 0, 0, 2048, 160)
    for side in (-1, 1):
        slab("limestone", side * 32, 1.08, 15.98, 15.2, 3.75, 5.92)
        for z in (13.4, 14.7, 18.85):
            slab("limestone", side * 32, 1.14, z, 15.75, 4.3, 0.36)

    # the city's station history records 22 limestone columns, 40 feet tall.
    for i in range(22):
        u = (i - 10.5) * 3.62
        depth = 1.14 if abs(u) > 25 else -1.17
        slab("stone", u, depth, 0.56, 2.08, 2.08, 1.12)
        g.revolved(
            at(u, depth),
            [
                (1.08, 1.02, "limestone"),
                (1.23, 1.02, "limestone"),
                (1.38, 0.9, "limestone"),
                (1.5, 0.92, "limestone"),
                (12.17, 0.77, "limestone"),
                (12.28, 0.87, "limestone"),
                (12.42, 0.87, "limestone"),
                (12.89, 1.07, "limestone"),
            ],
            16,
        )
        slab("limestone", u, depth, 13.01, 2.18, 2.18, 0.32)
    slab("stone", 0, -2.68, 0.16, 85, 5.06, 0.32)
    for side in (-1, 1):
        slab("stone", side * 32, 1.02, 0.16, 14.2, 2.52, 0.32)
    for i in range(-10, 11):
        panel(i * 3.62, -4.85, 3.52, 0.3, 12.76, 1536, 160, 512, 864)
        if -5 <= i <= 5:
            panel(
                i * 3.62, -2.16, 2.23, 3.46, 11.47, ((i + 5) % 6) * 256, 160, 256, 864
            )
            slab("steel", i * 3.62, -2.15, 11.54, 2.4, 0.1, 0.11)
