"""the mall rotunda and the three commercial corners facing sankofa square."""

import math

from shapely import Polygon


def build(g, city, at, north, west, curve):
    # use the same local axes as the mall, including the slight tilt of yonge.
    up = g.up
    east, south = -west, -north

    def block(mat, p, normal, width, depth, height):
        axis = up.cross(normal)
        g.box(mat, p, width, depth, height, math.atan2(axis.y, axis.x), 4)

    def face(mat, left, right, bottom, top, start=0, end=1):
        u0, u1, v0, v1 = 0, 1, 0, 1
        if isinstance(mat, int):
            # two columns of four landscape posters. inset the sampling rectangle
            # to keep neighbouring colours out of the edge at oblique angles.
            u0 = (mat % 2 + 0.005) / 2
            u1 = u0 + 0.495
            v1 = 1 - (mat // 2 + 0.008) / 4
            v0 = v1 - 0.246
            mat = "squarescreens"
        a, b = u0 + (u1 - u0) * start, u0 + (u1 - u0) * end
        g.quad(
            mat,
            left + up * bottom,
            right + up * bottom,
            right + up * top,
            left + up * top,
            uv=[(a, v0), (b, v0), (b, v1), (a, v1)],
        )

    def board(tile, centre, normal, width, height):
        normal = normal.normalized()
        block("dark", centre, normal, width + 0.52, 0.54, height + 0.52)
        across = up.cross(normal) * (width / 2)
        mid = centre + normal * 0.29
        face(tile, mid - across, mid + across, -height / 2, height / 2)

    def truss(p, normal, height, width):
        across = up.cross(normal)
        for side in (-1, 1):
            a = p + across * side * width * 0.5
            g.tube("steel", a, a + up * height, 0.15, 6)
        count = math.ceil(height / (width * 1.4))
        for i in range(count):
            a = p + up * (i * height / count)
            b = p + up * ((i + 1) * height / count)
            for side in (-1, 1):
                d = across * side * width * 0.5
                g.tube("rim", a + d, b - d, 0.065, 4)

    def frontage(p, normal, width, count):
        # articulated entrances, transoms and canopy beneath the sign supports.
        right = up.cross(normal)
        block("dark", p + up * 4.83, normal, width, 1.65, 0.43)
        block("sankofalight", p + normal * 0.81 + up * 4.8, normal, width, 0.06, 0.07)
        for i in range(count):
            mid = p + right * ((i + 0.5) / count - 0.5) * width
            edge = right * (width / count / 2)
            g.wall("door", mid - edge, mid + edge, 0.17, 4.65, fit=True)
            block("steel", mid - edge + up * 2.39, normal, 0.2, 0.28, 4.55)
            for side in (-1, 1):
                q = mid + right * side * 0.14 + normal * 0.1
                g.tube("rim", q + up, q + up * 1.73, 0.035, 4)

    # the wrapscreen follows the entrance instead of sitting flat behind the roof.
    centre = at(412, 31)
    normals = [(p - centre).normalized() for p in curve]
    for j in range(len(curve) - 1):
        a, b = curve[j], curve[j + 1]
        u, v = normals[j], normals[j + 1]
        for h, top, depth, mat in (
            (5.35, 6.57, 0.41, "mintglass"),
            (6.57, 13.52, 0.31, "rotunda"),
            (13.52, 14.38, 0.42, "ivory"),
            (14.38, 17.51, 0.47, "eaton"),
            (17.51, 20.42, 0.42, "ivory"),
            (20.42, 21.1, 1.24, "dark"),
            (21.1, 38.35, 1.27, "mallled"),
            (38.35, 38.81, 1.24, "dark"),
        ):
            face(mat, b + v * depth, a + u * depth, h, top, 1 - (j + 1) / 6, 1 - j / 6)
        for t in (0, 0.5):
            mullion = a.lerp(b, t) + u.lerp(v, t) * 0.35
            g.tube("steel", mullion + up * 5.42, mullion + up * 13.53, 0.062, 5)
        # dark steel backing, with end caps visible on the aerial approach.
        face("dark", b + v * 0.46, a + u * 0.46, 20.42, 38.81)
        for height in (20.42, 38.81):
            p, q = a + up * height, b + up * height
            g.quad("dark", p + u * 0.46, q + v * 0.46, q + v * 1.27, p + u * 1.27)
    for j in (0, -1):
        p, n = curve[j], normals[j]
        face("dark", p + n * 0.46, p + n * 1.27, 20.42, 38.81)
    # glass retail wing and red tenant lettering on the white north return.
    block("ivory", at(431.1, 18.55, 11.55), east, 11.7, 1.05, 13.35)
    board(4, at(431, 17.75, 11.65), east, 10.92, 7.65)
    g.lightbox("hm", at(434, 17.13, 6.33), east, 4.65, 2.07)
    g.lightbox("hm", at(437.52, 24.86, 14.7), north, 8.32, 3.9)
    g.lightbox("ledportrait", at(376, 12.93, 15.2), east, 10.2, 18.12)

    # the northwest corner has a low stone base and an exposed rooftop sign tower.
    block("limestone", at(478.9, 28, 8.4), east, 30.1, 31.7, 4.4)
    frontage(at(477.7, 11.38), east, 25.8, 9)
    frontage(at(463.5, 28), south, 28, 9)
    for p, normal in ((at(478.8, 11.34), east), (at(463.1, 27.9), south)):
        block("steel", p + up * 9.97, normal, 30.8, 0.83, 0.39)
        g.lightbox("retail", p + up * 6.99 + normal * 0.13, normal, 21.5, 3.15)
        board(1 if normal == east else 4, p + up * 15.41, normal, 25.68, 10.41)
        board(2 if normal == east else "led", p + up * 26.53, normal, 25.68, 11.02)
        for sign in (-1, 1):
            truss(p + up.cross(normal) * (13.78 * sign) + up * 10, normal, 22.19, 1.18)
    g.lightbox("ledportrait", at(463.6, 11.4, 27.75), east + south, 7.3, 13.1)

    # the tenor's rounded corner, glazed restaurant terrace and cinema drum.
    frontage(at(464.05, -35.1), south, 32.2, 10)
    frontage(at(489, -8.7), west, 25.5, 8)
    hub = at(475.85, -22.25)
    # set the square shell back behind the curved cinema. an uncut corner
    # obscures the middle of the wraparound screen from across the intersection.
    notch = Polygon([at(s, w)[:2] for s, w in ((450, 0), (491, 0), (450, -41))])
    for shape, h, key in city.buildings:
        if key == 366547307:
            shell = shape.difference(notch)
            g.edges("slate", shell, 0, h, 30)
            g.surface("roof", shell, h)

    def round_corner(i):
        theta = math.pi * (i / 20 - 0.05)
        return west * math.cos(theta) + south * math.sin(theta)

    for i in range(12):
        a, b = round_corner(i), round_corner(i + 1)
        for lo, hi, radius, mat in (
            (0.12, 5.1, 12.95, "entryglass"),
            (5.1, 8.21, 13.29, "cinema"),
            (8.21, 13.95, 13.07, "rotunda"),
            (13.95, 14.5, 13.51, "steel"),
            (14.5, 16.06, 13.2, "dark"),
            (16.06, 31.63, 13.3, 3),
            (31.63, 32.4, 13.56, "dark"),
        ):
            face(mat, hub + a * radius, hub + b * radius, lo, hi, i / 12, (i + 1) / 12)
        for z in (4.78, 8.18, 13.82):
            g.tube("rim", hub + a * 13.45 + up * z, hub + b * 13.45 + up * z, 0.11, 5)
        g.tube("steel", hub + a * 13.15 + up * 8.2, hub + a * 13.15 + up * 14, 0.088, 5)
    cap = [(hub + round_corner(i) * 13.56)[:2] for i in range(13)]
    g.surface("dark", Polygon([*cap, hub[:2]]), 32.4)
    for w in (-26, -19, -12):
        truss(at(468, w, 32.5), south, 13.5, 1.6)
    board(5, at(468, -19.5, 39.63), south, 24.5, 11.47)
    board(0, at(462.94, -39.8, 21.61), south, 25.25, 18.55)
    board(7, at(462.94, -39.8, 11.47), south, 25.25, 5.93)
    board(1, at(488.68, -8.93, 25.66), west, 23.26, 13.4)
    g.lightbox("tenor", at(462.2, -39.8, 6.64), south, 17.2, 3.18)
    for w in (-27.2, -53.11):
        truss(at(462.18, w, 7), south, 26.4, 0.81)
    angled = (south + west * 0.61).normalized()
    mid = at(452.83, -72.96)
    board(6, mid + up * 16.96, angled, 21.42, 11.34)
    board(2, mid + up * 28.32, angled, 21.42, 10.71)
    board(1, at(433.75, -109, 20), west, 21.7, 16.3)

    # the south side of the square faces the concert stage and the crowd.
    board(5, at(376.94, -27.5, 13.05), north, 27.7, 12.62)
    board(7, at(377.04, -27.5, 26), north, 27.7, 12.23)
    for w in (-39, -17):
        truss(at(375, w, 20), north, 12, 1.31)
    board(0, at(367.2, -9.57, 12.91), west, 15.5, 11.3)
    board(4, at(376.97, -73.13, 24.1), north, 29.5, 16)
