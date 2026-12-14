"""11 clinton street, south-east corner of henderson avenue."""

import math

SHOP = 804689038


def build(g, city):
    shape = next(s for s, _, key in city.buildings if key == SHOP)
    g.edges("clintonBrick", shape, 0, 7.55, 3)
    g.surface("seam", shape, 7.55)
    # local right runs south along the clinton facade. depth points out to the street.
    a, b = g.point((-1494.29, -1755.51)), g.point((-1486.26, -1753.18))
    right = (b - a).normalized()
    out = right.cross(g.up)
    angle = math.atan2(right.y, right.x)

    def at(x, depth, h=0):
        return (a + b) / 2 + right * x + out * depth + g.up * h

    def box(mat, x, depth, h, width, thickness, height):
        g.box(mat, at(x, depth, h), width, thickness, height, angle)

    # the lightbox, awning, shop glass and hanging sign share one texture.
    def face(centre, normal, w, h, rect):
        x, y, width, height = rect
        l, r = (x + 1) / 1536, (x + width - 1) / 1536
        t, bot = 1 - (y + 1) / 768, 1 - (y + height - 1) / 768
        u, v = g.up.cross(normal) * (w / 2), g.up * (h / 2)
        g.quad("bitondos", centre - u - v, centre + u - v, centre + u + v, centre - u + v,
               uv=[(l, bot), (r, bot), (r, t), (l, t)])

    # three sash windows, raised lintels, dark parapet and the henderson return
    for x in (-2.73, 0, 2.73):
        box("dark", x, 0.055, 5.65, 1.16, 0.14, 1.94)
        box("glass", x, 0.137, 5.65, 1, 0.03, 1.78)
        box("steel", x, 0.17, 5.42, 1, 0.05, 0.05)
        box("stone", x, 0.1, 4.64, 1.34, 0.36, 0.12)
        box("stone", x, 0.08, 6.67, 1.28, 0.22, 0.1)
    for depth in (-2.4, -5.2, -8, -10.8, -13.6):
        box("dark", -4.07, depth, 5.65, 0.35, 1.02, 1.81)
        box("glass", -4.26, depth, 5.65, 0.04, 0.86, 1.65)
        box("stone", -4.21, depth, 4.69, 0.3, 1.18, 0.12)
    box("dark", 0, 0.08, 7.48, 8.58, 0.55, 0.26)
    box("seam", 0, 0.08, 7.28, 8.49, 0.38, 0.14)
    box("dark", -4.1, -7.5, 7.48, 0.4, 15.4, 0.26)
    box("steel", 1.3, -6, 7.97, 1.72, 1.24, 0.86)
    box("dark", 1.3, -6, 8.41, 1.8, 1.32, 0.08)

    box("steel", 0, 0.18, 4.08, 8.51, 0.46, 0.92)
    face(at(0, 0.43, 4.08), out, 8.43, 0.85, (0, 0, 1536, 160))
    g.quad("dark", at(-4.13, 0, 3.61), at(4.13, 0, 3.61),
           at(4.13, 1.16, 3.32), at(-4.13, 1.16, 3.32))
    face(at(0, 1.16, 3.17), out, 8.26, 0.31, (0, 160, 1536, 64))
    box("dark", 3.94, 1.02, 4.99, 0.09, 2.09, 0.09)
    box("red", 3.94, 1.29, 4.42, 0.16, 1.38, 1.02)
    for side in (-1, 1):
        face(at(3.94 + side * 0.095, 1.29, 4.42), right * side, 1.35, 0.99, (1280, 224, 256, 192))

    # tile kick plates, aluminium glazing bars and recessed door
    face(at(0, 0.065, 1.82), out, 7.86, 3.42, (0, 224, 1280, 544))
    for side in (-1, 1):
        box("ivory", side * 4.03, 0.1, 1.82, 0.26, 0.25, 3.6)
        box("concrete", side * 2.22, 0.09, 0.47, 3.38, 0.22, 0.77)
        box("steel", side * 2.22, 0.19, 0.87, 3.38, 0.13, 0.09)
        box("steel", side * 0.53, 0.14, 1.82, 0.07, 0.18, 3.45)
    for x in (-2.75, -1.65):
        box("steel", x, 0.12, 2.18, 0.045, 0.12, 2.62)
    box("steel", 0, 0.14, 2.58, 1.06, 0.18, 0.07)
    box("steel", 0.41, 0.22, 1.22, 0.035, 0.06, 0.48)
    box("stone", 0, 0.25, 0.11, 1.17, 0.51, 0.13)
    # bench and two wheelie bins leave a clear path to the door
    for h in (0.55, 0.89):
        box("wood", -2.48, 0.8 if h < 0.6 else 0.61, h, 2.58, 0.43 if h < 0.6 else 0.05, 0.09)
    for x in (-3.56, -1.4):
        box("dark", x, 0.63, 0.56, 0.055, 0.055, 0.97)
        box("dark", x, 0.96, 0.34, 0.055, 0.055, 0.52)
    for i in range(5):
        g.add_obstacle(at(-3.53 + 0.53 * i, 0.81), 0.32)
    for mat, x in (("dark", 2.35), ("clintonBlue", 3.17)):
        box(mat, x, 0.82, 0.65, 0.66, 0.65, 1.01)
        box(mat, x, 0.82, 1.19, 0.75, 0.77, 0.11)
        box("dark", x, 1.18, 1.1, 0.28, 0.065, 0.06)
        for dx in (-0.26, 0.26):
            box("dark", x + dx, 0.62, 0.19, 0.1, 0.19, 0.18)
        g.add_obstacle(at(x, 0.82), 0.41)
