# /// script
# requires-python = "==3.13.*"
# dependencies = ["bpy==5.3.1", "mapbox-earcut==2.0.0", "numpy", "shapely==2.2.0"]
# ///
"""build the local bremner meshes in blender. x is south, y east and z up."""

import itertools
import json
import math
import random
from collections import defaultdict

import bpy
import district as city
import mapbox_earcut
import numpy as np
from district import ROOT, add_obstacle, features, parts, pose
from mathutils import Vector
from shapely import (
    LineString,
    MultiLineString,
    Point,
    Polygon,
    line_merge,
    union_all,
)
from shapely import box as rectangle
from shapely.ops import substring

rng = random.Random(647)
tau = math.tau
up = Vector((0, 0, 1))
batches = defaultdict(list)


def point(xy, h=0):
    return Vector((xy[0], xy[1], h))


def radial(a):
    return Vector((math.cos(a), math.sin(a), 0))


def quad(mat, a, b, c, d, scale=1, fit=False, uv=None):
    if uv is None:
        u = 1 if fit else (b - a).length / scale
        v = 1 if fit else (d - a).length / scale
        uv = [(0, 0), (u, 0), (u, v), (0, v)]
    batches[mat].append(((a, b, c, d), uv))


def wall(mat, a, b, low, high, scale=1, fit=False):
    quad(mat, point(a, low), point(b, low), point(b, high), point(a, high), scale, fit)


def box(mat, centre, width, depth, height, angle=0, scale=1):
    x = radial(angle) * (width / 2)
    y = radial(angle + tau / 4) * (depth / 2)
    z = up * (height / 2)
    o = Vector(centre)
    corners = [o - x - y, o + x - y, o + x + y, o - x + y]
    for a, b in zip(corners, corners[1:] + corners[:1]):
        quad(mat, a - z, b - z, b + z, a + z, scale)
    quad(mat, *(p + z for p in corners), scale=scale)
    quad(mat, *(p - z for p in reversed(corners)), scale=scale)


def tube(mat, start, end, radius, count=8, top=None):
    a, b = Vector(start), Vector(end)
    axis = (b - a).normalized()
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    r = radius if top is None else top
    last = u
    for i in range(1, count + 1):
        angle = tau * i / count
        new = u * math.cos(angle) + v * math.sin(angle)
        quad(mat, a + last * radius, a + new * radius, b + new * r, b + last * r)
        last = new


def revolved(centre, profile, steps=80):
    for (z, radius, mat), (end, r, _) in itertools.pairwise(profile):
        for i in range(steps):
            a, b = radial(tau * i / steps), radial(tau * (i + 1) / steps)
            quad(
                mat,
                centre + a * radius + up * z,
                centre + b * radius + up * z,
                centre + b * r + up * end,
                centre + a * r + up * end,
                4,
            )


def surface(mat, shape, height, scale=4):
    # triangulate with interior rings, so streets, traffic islands and water never overlap
    for poly in parts(shape):
        rings = [list(loop.coords)[:-1] for loop in [poly.exterior, *poly.interiors]]
        points = np.array(list(itertools.chain.from_iterable(rings)), dtype=np.float64)
        ends = np.cumsum([len(r) for r in rings], dtype=np.uint32)
        indices = mapbox_earcut.triangulate_float64(points, ends)
        vertices = [point(p, height) for p in points]
        uv = [(p.x / scale, p.y / scale) for p in vertices]
        for tri in indices.reshape((-1, 3)):
            batches[mat].append((tuple(vertices[i] for i in tri), [uv[i] for i in tri]))


def edges(mat, shape, bottom, top, scale=3):
    for poly in parts(shape):
        for ring in (poly.exterior, *poly.interiors):
            for a, b in itertools.pairwise(ring.coords):
                wall(mat, a, b, bottom, top, scale)


def polygon(mat, pts, height, scale=4):
    surface(mat, Polygon([p[:2] for p in pts]), height, scale)


def footprint(key):
    return [point(p) for p in features[str(key)][:-1]]


def extrude(pts, mat, height, scale=4, bottom=0, roof="stone"):
    for a, b in zip(pts, pts[1:] + pts[:1]):
        wall(mat, a, b, bottom, height, scale)
    polygon(roof, pts, height)


def tower():
    centre = point((-209, 357))
    # tapered concrete buttresses around a narrower central core
    revolved(
        centre,
        [(0, 12, "tower"), (163, 9, "tower"), (333, 8, "tower"), (338, 8, "tower")],
        36,
    )
    for key in [288273458, 288273459, 288273460]:
        pts = footprint(key)
        direction = (max(pts, key=lambda v: (v - centre).length) - centre).normalized()
        across = Vector((-direction.y, direction.x, 0))

        def corner(distance, width, height, direction=direction, across=across):
            return centre + direction * distance + across * width + up * height

        levels = [
            (0, 28, 4.9),
            (35, 24, 4.6),
            (110, 17.4, 4.1),
            (180, 13.6, 3.9),
            (275, 11.1, 3.7),
            (329, 10.8, 3.5),
        ]
        for (h, r, s), (h2, r2, s2) in itertools.pairwise(levels):
            for sign in (-1, 1):
                quad(
                    "tower",
                    corner(5, s * sign, h),
                    corner(r, s * sign, h),
                    corner(r2, s2 * sign, h2),
                    corner(5, s2 * sign, h2),
                    9,
                )
            quad(
                "tower",
                corner(r, -s, h),
                corner(r, s, h),
                corner(r2, s2, h2),
                corner(r2, -s2, h2),
                7,
            )
            for offset in [-0.95, 0, 0.95]:
                tube(
                    "seam",
                    corner(r, s * offset, h),
                    corner(r2, s2 * offset, h2),
                    0.07,
                    4,
                )
        gap = math.atan2(direction.y, direction.x) + tau / 6
        for k in [-1.6, 0, 1.6]:
            normal = radial(gap)
            offset = radial(gap + tau / 4) * k
            tube(
                "lift",
                centre + normal * 12 + offset,
                centre + normal * 8.15 + offset + up * 335,
                0.88,
                6,
            )
    revolved(
        centre,
        [
            (326, 10, "tower"),
            (331, 14, "stone"),
            (337, 20, "steel"),
            (338, 21, "rim"),
            (339, 21.4, "dark"),
            (341, 21.4, "rim"),
            (342, 22, "glass"),
            (346, 22.2, "rim"),
            (347, 22.3, "dark"),
            (349, 22.4, "glass"),
            (351, 22, "rim"),
            (352, 22, "steel"),
            (353, 20.5, "rim"),
            (355, 20.5, "dark"),
            (357, 19.6, "rim"),
            (358, 19.6, "rim"),
            (361, 16, "stone"),
            (366, 10, "rim"),
            (367, 8, "steel"),
            (371, 7.8, "tower"),
            (440, 6.2, "rim"),
            (443, 11, "dark"),
            (446, 11, "glass"),
            (448, 11, "rim"),
            (450, 9.5, "stone"),
            (455, 6.5, "rim"),
            (457, 5, "rim"),
            (457, 0.05, "rim"),
        ],
    )
    for i in range(88):
        n = radial(tau * i / 88)
        tube(
            "steel",
            centre + n * 22.22 + up * 342,
            centre + n * 22.4 + up * 351,
            0.093,
            4,
        )
    for i in range(15):
        z = 457 + i * 6.4
        tube(
            "red" if i % 2 else "ivory",
            centre + up * z,
            centre + up * (z + 6.4),
            4.5 - i * 0.275,
            16,
            4.24 - i * 0.275,
        )
    for i in range(6):
        a = radial(i * tau / 6)
        tube("beacon", centre + a * 20 + up * 356, centre + a * 20 + up * 357, 0.46)
    # lower entrance pavilion and sweeping canopy
    revolved(
        centre,
        [
            (0, 24, "entryglass"),
            (6, 24, "stone"),
            (6, 29, "rim"),
            (7.2, 29, "rim"),
            (8, 18, "steel"),
        ],
        48,
    )
    for i in range(18):
        axis = radial(i * tau / 18)
        tube("rim", centre + axis * 25, centre + axis * 28 + up * 6, 0.24)


def stadium():
    centre = point((-92, 192))
    # closed roof with longitudinal metal ribs and the sliding panel seams
    for i in range(120):
        a, b = radial(tau * i / 120), radial(tau * (i + 1) / 120)
        for j in range(18):

            def dome(dir, step):
                theta = (step + 0.1) / 18.1 * math.pi / 2
                return (
                    centre
                    + Vector((dir.x * 98, dir.y * 113, 0)) * math.sin(theta)
                    + up * (32 + 53 * math.cos(theta))
                )

            quad("roof", dome(a, j + 1), dome(b, j + 1), dome(b, j), dome(a, j), 6)
            if i % 3 == 0:
                tube("roofedge", dome(a, j), dome(a, j + 1), 0.13, 5)
    for x in [-58, -22, 18, 52]:
        s = math.sqrt(1 - (x / 98) ** 2)

        def rail(i, x=x, s=s):
            return centre + Vector(
                (
                    x,
                    113 * s * math.sin(i * tau / 96),
                    32.2 + 53 * s * math.cos(i * tau / 96),
                )
            )

        for i in range(-24, 24):
            tube("rim", rail(i), rail(i + 1), 0.72, 6)
    for i in range(88):
        a, b = i * tau / 88, (i + 1) * tau / 88

        def rim(angle, extra=0):
            return centre + Vector(
                ((104 + extra) * math.cos(angle), (117 + extra) * math.sin(angle), 0)
            )

        for low, high, mat, offset in [
            (0, 5.8, "entryglass", 0),
            (5.8, 8.5, "concrete", 0),
            (8.5, 9.1, "navy", 0.15),
            (9.1, 18.8, "stadiumglass", 0),
            (18.8, 20.2, "stone", 0.15),
            (20.2, 21.4, "dark", 0),
            (21.4, 25, "concrete", 0.4),
            (25, 26.3, "dark", 0),
            (26.3, 32.4, "concrete", 0.4),
            (32.4, 33.2, "rim", 0.65),
        ]:
            wall(mat, rim(a, offset), rim(b, offset), low, high, 5)
        p = rim(a, 0.7)
        box("stone", p + up * 15.5, 1.3, 0.72, 31, a, 4)
        if i % 2 == 0:
            box("steel", p + up * 4.75, 6.6, 1, 0.36, a)
        for h in (10, 14.2, 18.7, 23.8):
            wall("steel", rim(a, 0.18), rim(b, 0.18), h, h + 0.18)
        for h in (2, 4, 6):
            quad(
                "navy",
                rim(a, h) + up * 5.2,
                rim(b, h) + up * 5.2,
                rim(b, h + 1.9) + up * 5.2,
                rim(a, h + 1.9) + up * 5.2,
            )
        wall("rim", rim(a, 7.9), rim(b, 7.9), 4.7, 5.2)
        for j in range(4):
            p1 = rim(a + (b - a) * (j + 0.5) / 4, 0.16)
            box("steel", p1 + up * 13.8, 0.17, 0.09, 9.8, a)
            box("steel", p1 + up * 2.4, 0.17, 0.09, 4.8, a)
        if i % 2:
            c = rim(a, 6.25)
            tube("steel", c, c + up * 5.23, 0.19, 12)
            tube(
                "steel", c + up * 3.4, c + up * 5.2 + radial(a + tau / 4) * 1.85, 0.1, 8
            )
            tube(
                "steel", c + up * 3.4, c + up * 5.2 - radial(a + tau / 4) * 1.85, 0.1, 8
            )
        for j in range(3):
            v = a + (b - a) * (j + 0.5) / 3
            p1, tan = rim(v, 0.22), radial(v + tau / 4)
            wall("door", p1 - tan * 1.17, p1 + tan * 1.17, 0.04, 2.8, fit=True)
            for sign in [-1, 1]:
                handle = p1 + tan * sign * 0.13 + radial(v) * 0.067
                tube("rim", handle + up * 0.8, handle + up * 1.49, 0.027, 6)
    for key in [1104121988, 1104121989, 1104121990]:
        pts = footprint(key)
        extrude(pts, "concrete", 21)
        for a, b in zip(pts, pts[1:] + pts[:1]):
            if (a - b).length > 8:
                v = (b - a).normalized()
                for h in [3.5, 8.5, 13.5, 18.5]:
                    wall("vent", a + v, b - v, h, h + 1.4, 2)
    for a in [-0.23, 0.72, 1.47]:
        for j in range(18):
            start, end = j / 18, (j + 1) / 18
            v1, v2 = (
                rim(a + (start - 0.5) * 0.348, 1.6),
                rim(a + (end - 0.5) * 0.348, 1.6),
            )
            quad(
                "rogers",
                v1 + up * 26.5,
                v2 + up * 26.5,
                v2 + up * 32,
                v1 + up * 32,
                uv=[(start, 0), (end, 0), (end, 1), (start, 1)],
            )
            for h in (26.44, 32.06):
                tube("steel", v1 + up * h, v2 + up * h, 0.075, 4)
    for i, a in enumerate([1.1, 0.72, 0.33, -0.09, -0.46]):
        p = rim(a, 2.1)
        t = radial(a + tau / 4)
        wall("gate" + str(5 + i), p - t * 5.7, p + t * 5.7, 5.7, 8.2, fit=True)


def district():
    # a stable per-building palette keeps the view deterministic after extending the map
    for shape, h, key in city.buildings:
        pts = [point(p) for p in shape.exterior.coords[:-1]]
        kind = random.Random(key).choice(
            ["facade", "slate", "balcony", "sand", "slate"]
        )
        if h < 6:
            kind = "brick"
        extrude(pts, kind, h, 5 if kind == "brick" else 30)
        if h < 9 or not city.extent.intersects(shape):
            continue
        centre = point(shape.representative_point().coords[0])
        detail = h > 40 and (centre - point((-95, 408))).length < 425
        for a, b in zip(pts, pts[1:] + pts[:1]):
            length = (b - a).length
            if length < 7:
                continue
            n = (b - a).normalized()
            out = Vector((n.y, -n.x, 0))
            if not shape.exterior.is_ccw:
                out = -out
            near_street = LineString([a[:2], b[:2]]).dwithin(city.roadway, 26)
            if detail and near_street:
                # projecting slab edges and setbacks on the closest towers
                depth = {"balcony": 1.5, "slate": 0.35, "facade": 0.72, "sand": 0.9}[
                    kind
                ]
                interval = (
                    10 if kind == "slate" else 20 / 3 if kind == "facade" else 10 / 3
                )
                for level in range(3, int(h / interval) + 1):
                    y = level * interval
                    v1, v2 = a + out * depth, b + out * depth
                    wall(
                        "rim" if kind in ("balcony", "sand") else "steel",
                        v1,
                        v2,
                        y - 0.26,
                        y,
                    )
                    quad(
                        "dark",
                        point(a, y - 0.26),
                        point(b, y - 0.26),
                        point(v2, y - 0.26),
                        point(v1, y - 0.26),
                    )
            if near_street:
                for j in range(min(12, int(length / 7))):
                    pos = a + n * (j + 0.3) * 7 + out * 0.31
                    wall("steel", pos - n * 0.2, pos + n * 0.2, 0, 7.5)
                wall("entryglass", a + out * 0.21, b + out * 0.21, 0.3, 7.5, 5)
                quad(
                    "dark",
                    a + up * 6,
                    b + up * 6,
                    b + up * 6 + out * 2,
                    a + up * 6 + out * 2,
                )
                wall("rim", a + out * 2, b + out * 2, 6, 6.4)
        if h > 40:
            inner = [centre + (p - centre) * 0.54 for p in pts]
            extrude(inner, "stone", h + 5, 4, h)
            for v in pts:
                if detail and (v - centre).length > 12:
                    box("steel", v + up * h * 0.5, 0.38, 0.38, h)
    # roundhouse brickwork and the sand and coaling tower
    pts = footprint(24008403)
    extrude(pts, "brick", 8, 5, roof="dark")
    for a, b in zip(pts, pts[1:] + pts[:1]):
        axis = (b - a).normalized()
        for k in range(int((b - a).length / 4)):
            middle = a + axis * (k + 0.5) * 4
            for side in [-1, 1]:
                p = middle + Vector((axis.y, -axis.x, 0)) * side * 0.12
                wall("entryglass", p - axis * 1.48, p + axis * 1.48, 1.4, 5.6, 3)
        wall("dark", a, b, 8, 8.5)
    extrude(footprint(33296458), "brick", 6, 5)
    centre = point((-72, 398))
    a = -0.55
    u, v = radial(a), radial(a + tau / 4)
    for i in (-1, 1):
        for j in (-1, 1):
            p = centre + u * i * 3.1 + v * j * 6.2
            box("concrete", p + up * 6, 1.1, 1.2, 12, a, 4)
    for z, w, d, h, mat in [
        (11, 8, 14, 2, "stone"),
        (15, 8.2, 14.2, 7, "brick"),
        (19, 9, 15, 1, "rim"),
        (21, 5, 11, 3.5, "brick"),
        (23, 5.8, 11.7, 0.55, "dark"),
    ]:
        box(mat, centre + up * z, w, d, h, a, 4)
    for side in (-1, 1):
        for k in (-1, 0, 1):
            box(
                "vent",
                centre + up * 21 + v * k * 3 + u * 2.53 * side,
                0.12,
                1.9,
                1.6,
                a,
            )
    # ripley's aquarium, folded zinc cladding over sloping glass
    pts = footprint(197447638)
    extrude(pts, "cladding", 12, 5)
    for a, b in zip(pts, pts[1:] + pts[:1]):
        n = (b - a).normalized()
        out = Vector((n.y, -n.x, 0))
        for side in (-1, 1):
            wall("entryglass", a + out * side * 0.2, b + out * side * 0.2, 0.45, 5.6, 5)
            wall("rim", a + out * side * 0.27, b + out * side * 0.27, 5.6, 6)
    a, b = point((-163, 380)), point((-146, 396))
    quad("cladding", a + up * 6, b + up * 6, b + up * 14.5, a + up * 18, 5)
    wall(
        "aquarium",
        a + Vector((0.2, -0.2, 0)),
        b + Vector((0.2, -0.2, 0)),
        8,
        12,
        fit=True,
    )
    for j in range(7):
        base = point((-156 - j * 2.8, 421 + j * 8))
        box("steel", base + up * 4, 1.1, 1.1, 8, 0.26)
    extrude(footprint(34320520), "entryglass", 14, 6)


def at(s, offset=0, z=0):
    return point(pose(city.bremner, s, offset, 9)[0], z)


def bearing(s):
    return pose(city.bremner, s, span=9)[1]


def strip(mat, start, end, left, right, z, scale=4, drop=0):
    # shared positions between adjacent strips prevent cracks around the bends
    a = start
    while a < end:
        b = min(a + 2, end)
        quad(
            mat,
            at(a, left, z),
            at(a, right, z + drop),
            at(b, right, z + drop),
            at(b, left, z),
            uv=[
                (left / scale, a / scale),
                (right / scale, a / scale),
                (right / scale, b / scale),
                (left / scale, b / scale),
            ],
        )
        a = b


def lamp(p, angle, side, detailed=False):
    if not city.clear(p, 0.28):
        return
    add_obstacle(p, 0.19)
    axis = radial(angle) * -side
    if not detailed:
        tube("steel", p, p + up * 9.4, 0.12, 5, 0.075)
        tube("steel", p + up * 9.12, p + up * 9.73 + axis * 3.32, 0.07, 4)
        box("steel", p + up * 9.71 + axis * 3.36, 1.15, 0.42, 0.18, angle)
        return
    tube("steel", p, p + up * 9.4, 0.115, 10, 0.067)
    tube("dark", p, p + up * 0.48, 0.205)
    tube("steel", p + up * 8.15, p + up * 9.64 + axis * 2.1, 0.058)
    tube("steel", p + up * 9.25, p + up * 9.74 + axis * 3.32, 0.064)
    box("steel", p + up * 9.71 + axis * 3.36, 1.15, 0.42, 0.18, angle)
    box("ivory", p + up * 9.61 + axis * 3.36, 1, 0.38, 0.04, angle)
    for h in (4.55, 6.55):
        tube("dark", p + up * h, p - axis * 0.96 + up * h, 0.036, 6)
    centre = p - axis * 0.52
    across = radial(angle) * 0.39
    wall("banner", centre - across, centre + across, 4.56, 6.54, fit=True)


def signals(base, angle, street):
    if not city.clear(base, 0.3):
        return
    add_obstacle(base, 0.2)
    across = -radial(angle)
    forward = radial(angle + tau / 4)
    tube("steel", base, base + up * 7.45, 0.145, 10, 0.08)
    tube("steel", base + up * 6.1, base + up * 7.18 + across * 4.5, 0.075)
    tube("steel", base + up * 7.32, base + up * 7.1 + across * 7.3, 0.11, 10, 0.065)
    for d, h in [(0, 4.6), (6.6, 6.25)]:
        p = base + across * d + up * h - forward * 0.22
        box("dark", p, 0.74, 0.26, 1.69, angle)
        box("amber", p - forward * 0.16, 0.43, 0.12, 1.33, angle)
        for j in range(3):
            c = p + up * (0.43 - j * 0.43) - forward * 0.24
            tube("dark", c, c - forward * 0.18, 0.194, 8)
            tube(
                "green" if j == 2 else "dark",
                c - forward * 0.18,
                c - forward * 0.19,
                0.149,
                8,
                0.002,
            )
    p = base - forward * 0.25
    u = radial(angle)
    # solid aluminium panel behind the face prevents mirror lettering from the back
    box("steel", p + forward * 0.043 + up * 5.92, 2.81, 0.065, 0.65, angle)
    wall(street, p - u * 1.38, p + u * 1.38, 5.62, 6.22, fit=True)


def promenade():
    def curb(s):
        return 5 + max(
            max(0, min(2.55, (s - a) * 0.72, (b - s) * 0.72)) for a, b in city.bays
        )

    for s in city.parking:
        for offset in [5.15, 7.27]:
            strip("white", s - 2.88, s - 2.8, offset - 0.08, offset + 0.08, 0.018)

    # recover the low, mountable traffic islands between the divided lanes
    for poly in parts(city.roadway):
        for ring in poly.interiors:
            p = Polygon(ring)
            if p.area < 35 or p.area / p.length > 1.8:
                continue
            island = p.buffer(-0.36, quad_segs=2).buffer(0.25, quad_segs=2)
            surface("path", island, 0.125, 2.5)
            edges("stone", island, 0, 0.125)
            surface("rim", island.difference(island.buffer(-0.15)), 0.129)
    # inset amber reflectors trace the centre curb without obstructing the driving lane
    for s in range(154, 310, 6):
        p = at(s, -5.45, 0.144)
        if city.roadway.distance(Point(p[:2])) > 0.24:
            box("amber", p, 0.11, 0.25, 0.046, bearing(s))
    for s in range(30, 581, 31):
        right = 270 if s == 278 else s
        lamp(at(right, curb(right) + 1.05), bearing(right), 1, True)
        lamp(at(s + 7, -18 if s < 346 else -6.1), bearing(s + 7), -1, True)
    for s in range(50, 580, 24):
        p = at(s, 4.57, 0.025)
        box("drain", p, 0.57, 0.86, 0.021, bearing(s))
        for k in range(8):
            box(
                "steel",
                at(s + k * 0.1 - 0.35, 4.57, 0.039),
                0.55,
                0.025,
                0.014,
                bearing(s),
            )
    for s in range(362, 542, 5):
        p = at(s, -5.83, 0.16)
        if not city.clear(p, 0.16):
            continue
        add_obstacle(p, 0.14)
        tube("steel", p, p + up * 0.9, 0.12)
        tube("rim", p + up * 0.84, p + up * 0.93, 0.126)
    for s in (223, 259, 287, 324, 390, 423, 459, 502, 553):
        p = at(s, curb(s) + 0.7, 0.15)
        if not city.clear(p, 0.12):
            continue
        add_obstacle(p, 0.08)
        tube("steel", p, p + up * 3.5, 0.047)
        right = radial(bearing(s))
        wall("parking", p - right * 0.23, p + right * 0.23, 2.78, 3.48, fit=True)
    for s in [203, 219, 267, 322, 338, 377, 422, 446, 471, 520, 566]:
        # slatted timber benches and waste bins
        angle = bearing(s)
        v = radial(angle)
        t = radial(angle + tau / 4)
        p = at(s, 9.38, 0.15)
        if not city.clear(p, 0.65):
            continue
        for k in (-0.58, 0, 0.58):
            add_obstacle(p + t * k, 0.38)
        for j in range(5):
            box("wood", p + v * (j - 2) * 0.107 + up * 0.462, 0.098, 1.92, 0.062, angle)
        for j in range(3):
            box(
                "wood",
                p + v * (0.22 + j * 0.022) + up * (0.64 + j * 0.12),
                0.06,
                1.92,
                0.104,
                angle,
            )
        for side in [-1, 1]:
            q = p + t * side * 0.7
            box("dark", q + up * 0.213, 0.44, 0.064, 0.42, angle)
            tube("dark", q + up * 0.37 + v * 0.17, q + up * 0.96 + v * 0.27, 0.029)
            box("dark", q + up * 0.65, 0.47, 0.045, 0.05, angle)
            tube("dark", q + up * 0.4 - v * 0.21, q + up * 0.65 - v * 0.21, 0.029)
        p = at(s + 2.2, 8.8, 0.15)
        if not city.clear(p, 0.52):
            continue
        add_obstacle(p, 0.5)
        box("dark", p + up * 0.51, 0.57, 0.95, 1.02, angle)
        box("steel", p + up * 1.04, 0.61, 1, 0.065, angle)
        for side in [-1, 1]:
            q = p - v * 0.293 + t * side * 0.226
            box(
                "steel" if side == -1 else "navy",
                q + up * 0.84,
                0.026,
                0.39,
                0.24,
                angle,
            )
            box("dark", q - v * 0.02 + up * 0.84, 0.026, 0.31, 0.15, angle)
    for s in [246, 266, 282, 299, 318, 334, 382, 401, 418, 439, 462, 485]:
        offset = -20 if s < 350 else -10.8
        angle = bearing(s)
        v = radial(angle)
        t = radial(angle + tau / 4)
        p = at(s, offset, 0.15)
        if not city.clear(p, 0.9):
            continue
        for k in (-1.15, 0, 1.15):
            add_obstacle(p + t * k, 0.65)
        box("concrete", p + up * 0.33, 1.1, 3.7, 0.66, angle, 3)
        box("stone", p + up * 0.685, 1.18, 3.76, 0.065, angle)
        box("grass", p + up * 0.74, 0.94, 3.5, 0.09, angle)
        for i in range(32):
            q = p + t * rng.uniform(-1.6, 1.6) + v * rng.uniform(-0.4, 0.4) + up * 0.78
            r = rng.uniform(0.17, 0.31)
            q.z += rng.uniform(0, 0.16)
            revolved(
                q,
                [
                    (-0.08, r * 0.5, "hedge"),
                    (0, r, "hedge"),
                    (r * 0.6, r * 0.85, "hedge"),
                    (r, 0.01, "hedge"),
                ],
                6,
            )
    # metal fencing on the park side
    for s in range(378, 550, 3):
        p = at(s, 10)
        for k in (0, 1, 2):
            add_obstacle(at(s + k, 10), 0.1)
        tube("dark", p, p + up * 1.14, 0.053, 6)
        for h in [0.28, 1.07]:
            tube("dark", p + up * h, at(s + 3, 10, h), 0.041, 6)
        for i in range(1, 15):
            p = at(s + i * 0.2, 10)
            tube("dark", p + up * 0.25, p + up * 1.08, 0.014, 4)


def export():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for name, faces in batches.items():
        mesh = bpy.data.meshes.new(name)
        verts, polys, coords = [], [], []
        for vs, uv in faces:
            polys.append(tuple(range(len(verts), len(verts) + len(vs))))
            verts.extend(vs)
            coords.extend(uv)
        mesh.from_pydata(verts, [], polys)
        layer = mesh.uv_layers.new(name="uv")
        layer.data.foreach_set("uv", np.asarray(coords, dtype=np.float32).ravel())
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        if name == "grass":
            obj["trees"] = json.dumps(trees)
            obj["parking"] = json.dumps(
                [[*city.local(p), angle] for p, angle in city.cars]
            )
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(bpy.data.materials.new(name))
    bpy.ops.export_scene.gltf(
        filepath=str(ROOT / "deck" / "bremner.glb"),
        export_format="GLB",
        export_extras=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
    )


signs = {
    "Bremner Boulevard": "bremner",
    "Lower Simcoe Street": "simcoe",
    "Rees Street": "rees",
    "Front Street West": "front",
    "Spadina Avenue": "spadina",
    "Lower Spadina Avenue": "spadina",
    "York Street": "york",
    "Queens Quay West": "quay",
    "Blue Jays Way": "bluejays",
    "Lake Shore Boulevard West": "lakeshore",
    "Navy Wharf Court": "navywharf",
    "Harbour Street": "harbour",
}


def paint(line, offset, width, mat, height, dashed=False):
    # take the offset once so the two ends of adjoining curve sections coincide
    centre = line.offset_curve(-offset, join_style="bevel") if offset else line
    for piece in parts(centre, LineString):
        lines = [piece]
        if dashed:
            lines = [
                substring(piece, s, s + 3.2)
                for s in range(0, int(piece.length) - 2, 10)
            ]
        for seg in lines:
            for a, b in itertools.pairwise(seg.coords):
                v = (point(b) - point(a)).normalized()
                d = Vector((v.y, -v.x, 0)) * (0.5 * width)
                p, q = point(a, height), point(b, height)
                quad(mat, p - d, p + d, q + d, q - d, 3)


def crosswalk(line, width, one, s, direction, street):
    p, angle = pose(line, s)
    angle += 0 if direction > 0 else math.pi
    across, toward = radial(angle), radial(angle + tau / 4)
    stripes = round(width)
    for i in range(stripes):
        middle = point(p, 0.02) + across * (
            (i + 0.5 - stripes / 2) * (width - 0.3) / stripes
        )
        u, v = across * 0.23, toward * 1.85
        quad("white", middle - u - v, middle + u - v, middle + u + v, middle - u + v, 2)
    if one and direction < 0:
        return
    left, right = (-width / 2 if one else 0) + 0.17, width / 2 - 0.17
    a, b = (point(p, 0.02) + across * x - toward * 3.0 for x in [left, right])
    quad("white", a, b, b + toward * 0.46, a + toward * 0.46)
    if street in signs:
        signals(point(p) + across * (width / 2 + 1.02), angle, signs[street])


def rounded(line):
    # short quadratic corners keep the paint smooth on sparsely sampled bends
    pts = [point(p) for p in line.coords]
    result = [pts[0][:2]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        left, right = a - b, c - b
        d = min(6, 0.4 * left.length, 0.4 * right.length)
        if d < 0.5:
            result.append(b[:2])
            continue
        left, right = left.normalized() * d, right.normalized() * d
        result.extend(
            (b + left * (1 - t) ** 2 + right * t * t)[:2] for t in (0, 0.5, 1)
        )
    return LineString([*result, pts[-1][:2]])


def markings(name, width, one, line):
    gaps = []
    for xy in line.coords:
        if xy not in city.junctions:
            continue
        others = city.junctions[xy].copy()
        others.pop(name, None)
        street = max(others, key=others.get)
        centre = line.project(Point(xy))
        radius = others[street] / 2 + 3.4
        gaps.append((centre - radius, centre + radius, street))
    intervals = []
    start = 0
    for i, (a, b, street) in enumerate(gaps):
        prev = gaps[i - 1][1] if i else -10
        next_start = gaps[i + 1][0] if i + 1 < len(gaps) else line.length + 10
        if a >= 3.2 and a - prev > 9:
            crosswalk(line, width, one, a, 1, street)
        if b <= line.length - 3.2 and next_start - b > 9:
            crosswalk(line, width, one, b, -1, street)
        if a - 4.2 > start:
            intervals.append((start, a - 4.2))
        start = max(start, b + 4.2)
    if start < line.length:
        intervals.append((start, line.length))

    for start, end in intervals:
        if end - start < 1.5:
            continue
        part = substring(line, start, end)
        if name == "Bremner Boulevard":
            part = rounded(part)
        for side in [-1, 1]:
            mat = "yellow" if side < 0 and one else "white"
            paint(part, side * (width / 2 - 0.52), 0.105, mat, 0.016)
        if not one:
            for offset in (-0.11, 0.11):
                paint(part, offset, 0.105, "yellow", 0.019)
        lanes = round(width / 3.6) if one else (4 if width > 13 else 2)
        for lane in range(1, lanes):
            if not one and lane * 2 == lanes:
                continue
            paint(part, width * (lane / lanes - 0.5), 0.13, "white", 0.014, True)


def street_end(line, width, s):
    p, angle = pose(line, s)
    if not city.area.boundary.dwithin(Point(p), 0.02):
        return
    # construction markers at exits give the player a reason to turn
    u, v = radial(angle), radial(angle + tau / 4)
    centre = point(p) + v * (0.45 if s == 0 else -0.45)
    count = max(2, round(width / 2))
    for i in range(count):
        q = centre + u * ((i + 0.5 - count / 2) * width / count)
        box("concrete", q + up * 0.23, width / count - 0.04, 0.62, 0.46, angle)
        box(
            "ivory" if i % 2 else "red",
            q + up * 0.71,
            width / count - 0.04,
            0.27,
            0.5,
            angle,
        )
        if i % 2 == 0:
            tube("amber", q + up * 0.96, q + up * 1.15, 0.105)


def streets():
    road = city.asphalt
    surface("asphalt", road, 0, 8.2)
    surface("path", city.walk, 0.145, 3)
    edges("stone", road, -0.08, 0.145)
    surface("gutter", road.difference(road.buffer(-0.32, quad_segs=1)), 0.008, 1.6)
    surface("rim", road.buffer(0.105, quad_segs=1).difference(road), 0.149)
    for name, width, one, line in city.roads:
        markings(name, width, one, line)
        street_end(line, width, 0)
        street_end(line, width, line.length)
        for s in range(20, int(line.length) - 8, 35):
            if name == "Bremner Boulevard" and city.bremner.dwithin(
                line.interpolate(s), 20
            ):
                continue
            side = 1 if one or (s // 35) % 2 else -1
            p, angle = pose(line, s, side * (width / 2 + 1.08))
            if not any(Point(xy).dwithin(Point(p), 14) for xy in city.junctions):
                lamp(point(p), angle, side)
        for side in [-1, 1]:
            if one and side < 0:
                continue
            # expansion joints along each run of sidewalk, stopping at the crossing
            for s in range(5, int(line.length), 5):
                p, angle = pose(line, s, side * (width / 2 + 0.15))
                q = point(p, 0.152)
                axis = radial(angle) * side
                end = q + axis * 4.6
                if city.walk.contains(LineString([p, end[:2]])):
                    t = radial(angle + tau / 4) * 0.021
                    quad("seam", q, q + t, end + t, end)


def waterfront():
    ground = rectangle(-2200, -2000, 2100, 2400)
    surface("path", ground.difference(city.lake), -0.055, 3.5)
    surface("lake", ground.intersection(city.lake), -1.22)
    quay = LineString(city.shore).intersection(city.extent.buffer(60))
    surface("stone", quay.buffer(1.1, quad_segs=2), 0.067)
    for line in parts(quay, LineString):
        for a, b in itertools.pairwise(line.coords):
            wall("concrete", a, b, -1.25, 0.08)
        for s in range(8, int(line.length), 9):
            p = point(line.interpolate(s).coords[0])
            if (
                city.area.contains(Point(p[:2]))
                and city.roadway.distance(Point(p[:2])) > 6
            ):
                tube("dark", p, p + up * 0.72, 0.16)
                tube("steel", p + up * 0.72, p + up * 0.84, 0.2)
                add_obstacle(p, 0.2)
    docks = union_all(
        [LineString(p).buffer(0.72, cap_style="flat") for p in city.data["piers"]]
    )
    surface("wood", docks, -0.39, 4)
    edges("dark", docks, -0.87, -0.39)
    for line in city.data["piers"]:
        for p in (line[0], line[-1]):
            tube("wood", point(p, -1.25), point(p, 0.18), 0.15, 6)

    surface("grass", city.parks.difference(city.asphalt), 0.009, 6)
    paths = union_all(
        [LineString(p).buffer(1.22, quad_segs=2) for p in city.data["paths"]]
    )
    surface(
        "path",
        paths.intersection(city.parks).difference(city.asphalt).simplify(0.18),
        0.025,
        3,
    )


def parking_lots():
    # orient bays to each surveyed lot and leave its access aisles unstriped
    lots = union_all([Polygon(p).buffer(0) for p in city.data["lots"]])
    lots = (
        lots.intersection(city.area)
        .difference(city.structures)
        .difference(city.asphalt)
    )
    surface("asphalt", lots, 0.006, 5)
    aisles = MultiLineString(city.data["aisles"]).buffer(3.1, quad_segs=2)
    for lot in parts(lots):
        if lot.area < 120:
            continue
        perimeter = lot.minimum_rotated_rectangle.exterior.coords
        a, b, c = [point(p) for p in perimeter[:3]]
        u, v = b - a, c - b
        if u.length < v.length:
            u, v = v, u
        width, depth = u.length, v.length
        u, v = u.normalized(), v.normalized()
        cut = lot.buffer(-0.42).difference(aisles)
        strips = []
        rows = max(1, round(depth / 16.8))
        for row in range(rows):
            for side in [1, -1]:
                if side == -1 and depth < 13:
                    continue
                t = (
                    0.75 + row * depth / rows
                    if side > 0
                    else (row + 1) * depth / rows - 0.75
                )
                for bay in range(1, int(width / 2.67)):
                    p = a + u * bay * 2.67 + v * t
                    strips.append([p[:2], (p + v * side * 5.2)[:2]])
        if strips:
            for mark in parts(MultiLineString(strips).intersection(cut), LineString):
                if mark.length > 2.1:
                    paint(mark, 0, 0.095, "white", 0.022)


def waterfront_details():
    green = union_all([Polygon(p).buffer(0) for p in city.data["gardens"]])
    green = (
        green.intersection(city.extent)
        .difference(city.asphalt)
        .difference(city.structures)
    )
    surface("grass", green.simplify(0.15), 0.016, 5)
    trails = MultiLineString(city.data["trails"]).intersection(city.extent)
    pavement = (
        trails.buffer(1.35, quad_segs=2).difference(city.asphalt).difference(city.lake)
    )
    surface("asphalt", pavement, 0.151, 4)
    edges("gutter", pavement, -0.06, 0.151)
    for track in parts(trails.difference(city.asphalt), LineString):
        paint(track, 0, 0.08, "yellow", 0.157, True)
        for side in (-1, 1):
            paint(track, side * 1.22, 0.08, "white", 0.157)
    platforms = union_all([Polygon(p).buffer(0) for p in city.data["platforms"]])
    platforms = platforms.intersection(city.extent).difference(city.asphalt)
    surface("path", platforms, 0.215, 3)
    edges("stone", platforms, 0.03, 0.215)
    surface("yellow", platforms.difference(platforms.buffer(-0.13)), 0.223)


def railway():
    for kind in ("rail", "tram", "miniature"):
        raw = [p for r, p in city.data["rails"] if r == kind]
        tracks = MultiLineString(raw).intersection(city.extent)
        if kind == "tram":
            # the dedicated streetcar corridor is above the surrounding sidewalk
            bed = tracks.buffer(1.62, quad_segs=2).difference(city.asphalt)
            surface("concrete", bed, 0.153, 2.5)
            edges("stone", bed, -0.055, 0.153)
            for track in parts(tracks.difference(city.asphalt), LineString):
                for side in [-1, 1]:
                    paint(track, side * 0.746, 0.19, "dark", 0.161)
                    paint(track, side * 0.746, 0.085, "rim", 0.167)
            continue
        if kind == "rail":
            surface(
                "gutter",
                tracks.buffer(1.8, quad_segs=1).difference(city.asphalt).simplify(0.24),
                0.021,
            )
        # the physical play surface remains level at bridges and crossings
        for track in parts(tracks.difference(city.asphalt), LineString):
            for d in (-1, 1):
                paint(
                    track,
                    (0.19 if kind == "miniature" else 0.73) * d,
                    0.1,
                    "steel",
                    0.05,
                )


def gardiner():
    # keep the elevated expressway distinct from the surface streets below
    decks = line_merge(MultiLineString(city.data["elevated"])).intersection(city.extent)
    shape = decks.buffer(6.9, quad_segs=3).simplify(0.12)
    surface("asphalt", shape, 11.2, 8.2)
    surface("concrete", shape, 9.6)
    edges("concrete", shape, 9.6, 12.1)
    surface("stone", shape.difference(shape.buffer(-0.37)), 12.1)
    for line in parts(decks, LineString):
        for s in range(12, int(line.length), 32):
            p, angle = pose(line, s)
            box("stone", point(p, 8.9), 13.5, 2.8, 1.4, angle, 3)
            for offset in (-3.9, 3.9):
                q = point(p) + radial(angle) * offset
                if city.clear(q, 1.5):
                    box("concrete", q + up * 4.15, 1.85, 1.95, 8.3, angle, 4)
                    add_obstacle(q, 1.15)
        for d in [-1, 1]:
            paint(line, d * 2.05, 0.16, "white", 11.22, True)
            paint(line, d * 6.15, 0.12, "white", 11.22)


def tree_positions():
    # use mapped trees first, then fill the gaps along the signature promenade
    trees = []

    def plant(p, spacing):
        if not city.clear(p, 0.55):
            return
        x, z = city.local(p)
        if any(math.hypot(x - i, z - j) < spacing for i, j in trees):
            return
        if any(math.hypot(x - i, z - j) < r + 0.35 for i, j, r in city.obstacles):
            return
        trees.append([x, z])
        add_obstacle(p, 0.22)

    for p in city.data["trees"]:
        plant(p, 3.8)
    for s in range(156, 567, 9):
        plant(at(s, 9.1), 5)
    return trees


tower()
stadium()
district()
waterfront()
parking_lots()
waterfront_details()
railway()
gardiner()
streets()
promenade()
for p, angle in city.cars:
    for d in (-1.27, 0, 1.27):
        add_obstacle(point(p) + radial(angle + tau / 4) * d, 0.99)
trees = tree_positions()
print(f"{len(trees)} trees, {len(city.cars)} parked cars")
city.report()
city.write_map()
export()
