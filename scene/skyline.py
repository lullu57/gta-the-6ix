"""the financial district, in the same south/east metres as the street survey."""

import itertools
import math

from shapely import Polygon, union_all

FIRST = 27767627
SCOTIA = 366234303
OLD_BANK = 43417401
TD_BANK, TD_NORTH, TD_SOUTH = 141693728, 141693739, 27767631
COMMERCE = 27767628
ROYAL_NORTH, ROYAL_SOUTH, ROYAL_ATRIUM = 27767624, 27767625, 151519194
CANADA_TRUST, BAY_WELLINGTON, BROOKFIELD = 34111207, 286525278, 34111206

CUSTOM = {
    FIRST,
    SCOTIA,
    OLD_BANK,
    TD_BANK,
    TD_NORTH,
    TD_SOUTH,
    COMMERCE,
    ROYAL_NORTH,
    ROYAL_SOUTH,
    ROYAL_ATRIUM,
    CANADA_TRUST,
    BAY_WELLINGTON,
    BROOKFIELD,
}


def tiers(parts, bottom):
    # cut horizontal sections through the surveyed volumes. the smaller parts
    # often start at ground level inside the main shaft, not at its roof.
    heights = {h for p in parts for h in (p["base"], p["height"]) if h > bottom}
    for low, high in itertools.pairwise([bottom, *sorted(heights)]):
        plates = [
            Polygon(p["points"])
            for p in parts
            if p["base"] <= low and high <= p["height"]
        ]
        if plates:
            yield union_all(plates).simplify(0.13), low, high


def curtain(g, shape, material, low, high, bay, floor, datum=0):
    # a texture covers eight bays and eight floors. keep the courses level
    # across setbacks, and end every wall on a mullion, even on folded glass.
    v, top = (low - datum) / (8 * floor), (high - datum) / (8 * floor)
    for poly in g.parts(shape):
        for a, b in itertools.pairwise(poly.exterior.coords):
            u = max(1, round(math.dist(a, b) / bay)) / 8
            g.quad(
                material,
                g.point(a, low),
                g.point(b, low),
                g.point(b, high),
                g.point(a, high),
                uv=[(0, v), (u, v), (u, top), (0, top)],
            )


def lobby(g, shape, height, trim, spacing=7):
    # this glass stays in the core when distant storefronts are unloaded.
    g.edges("stadiumglass", shape, 0, height - 0.75, 6)
    g.edges(trim, shape, height - 0.75, height)
    g.surface(trim, shape, height)
    for a, axis, out, width in g.masonry_faces(shape):
        count = max(1, round(width / spacing))
        angle = math.atan2(axis.y, axis.x)
        for i in range(count):
            p = a + axis * ((i + 0.5) * width / count)
            g.box(trim, p + g.up * (height - 0.1) / 2, 0.52, 0.62, height - 0.1, angle)
        if width > 18:
            # doors and a slim canopy over the central bays.
            mid = a + axis * (width / 2) + out * 0.15
            g.box(trim, mid + out * 0.95 + g.up * 4.35, 12, 2.2, 0.32, angle)
            for j in range(-2, 2):
                g.wall(
                    "door",
                    mid + axis * (j * 2),
                    mid + axis * (j * 2 + 1.98),
                    0.06,
                    3.6,
                    fit=True,
                )


def sign(g, row, middle, out, width, height):
    # four rows of typeset rooftop signs, shared by every orientation.
    axis = g.up.cross(out) * (width / 2)
    centre = middle + out * 0.14
    half = g.up * (height / 2)
    v, top = 1 - (row + 0.99) / 4, 1 - (row + 0.01) / 4
    g.quad(
        "officeSigns",
        centre - axis - half,
        centre + axis - half,
        centre + axis + half,
        centre - axis + half,
        uv=[(0, v), (1, v), (1, top), (0, top)],
    )


def first_canadian(g, shape, penthouse):
    lobby(g, shape, 9, "roof")
    # horizontal white ribbons stop at the recessed dark corner glazing.
    for a, b in itertools.pairwise(shape.exterior.coords):
        if math.dist(a, b) < 8:
            g.wall("glass", a, b, 9, 292)
            continue
        start, end = g.point(a), g.point(b)
        axis = (end - start).normalized()
        out = axis.cross(g.up) if shape.exterior.is_ccw else g.up.cross(axis)
        inset = axis * 1.8
        g.wall("roof", start, start + inset, 9, 281)
        g.wall("roof", end - inset, end, 9, 281)
        g.quad(
            "firstCanadian",
            g.point(start + inset, 9),
            g.point(end - inset, 9),
            g.point(end - inset, 281),
            g.point(start + inset, 281),
            uv=[(0, 0), (3, 0), (3, 8.5), (0, 8.5)],
        )
        g.wall("roof", a, b, 281, 292)
        sign(g, 0, (start + end) / 2 - g.up.cross(out) * 11 + g.up * 286.5, out, 15, 6)
    g.surface("roof", shape, 292)
    cap = Polygon(penthouse["points"])
    g.edges("roof", cap, 292, penthouse["height"])
    g.surface("roof", cap, penthouse["height"])
    centre = g.point(cap.centroid.coords[0], penthouse["height"])
    # tapered latticework and red beacons above the communications roof.
    for offset, height in ((-10, 57), (10, 48), (0, 22)):
        base = centre + g.radial(math.radians(107)) * offset
        for j in range(3):
            a, b = (g.radial(math.tau * n / 3) for n in (j, j + 1))
            for i in range(8):
                lo = base + g.up * (height * i / 10)
                hi = lo + g.up * (height / 10)
                r = 1.35 - i * 0.12
                g.tube("cladding", lo + a * r, hi + a * (r - 0.12), 0.16, 4)
                g.tube("cladding", lo + a * r, hi + b * (r - 0.12), 0.09, 4)
        tip = base + g.up * height
        g.tube("cladding", base + g.up * (height * 0.77), tip, 0.55, 6, 0.2)
        g.tube("beacon", tip - g.up * 0.9, tip, 0.36, 6)


def mechanical_roof(g, shape, height, trim):
    # recess the equipment below the parapet to keep the surveyed height.
    deck = shape.buffer(-0.7, join_style="mitre")
    g.surface(trim, shape.difference(deck), height)
    g.edges(trim, deck, height - 2.4, height)
    g.surface("vent", deck, height - 2.4)
    centre = g.point(shape.centroid.coords[0], height - 1.4)
    angle = math.radians(17)
    for i in (-1, 1):
        p = centre + g.radial(angle) * (i * 4)
        g.box("cladding", p, 5, 12, 2, angle)
        for j in (-1, 0, 1):
            vent = p + g.radial(angle + math.pi / 2) * (j * 3.8)
            g.box("vent", vent + g.up * 1.08, 3.4, 3.4, 0.18, angle)
            for k in (-1, 0, 1):
                g.box(
                    trim, vent + g.radial(angle) * k + g.up * 1.2, 0.14, 3.4, 0.1, angle
                )


def modernist(g, shape, height, *, silver=False, base=None):
    trim = "stainless" if silver else "blackSteel"
    glass = "commerceWest" if silver else "tdCentre"
    lobby(g, shape if base is None else base, 8, trim, 9)
    cap = height - (10 if silver else 6)
    floors = round((cap - 8) / 4)
    curtain(g, shape, glass, 8, cap, 2.4 if silver else 1.55, (cap - 8) / floors, 8)
    g.edges(trim, shape, cap, height)
    mechanical_roof(g, shape, height, trim)
    for a, axis, out, width in g.masonry_faces(shape):
        # the black towers have projecting vertical steel fins. the stainless
        # steel tower has broader piers and deeply divided horizontal bays.
        count = max(1, round(width / (11.4 if silver else 3.1)))
        for i in range(count):
            p = a + axis * (i * width / count) + out * 0.11
            g.box(
                trim,
                p + g.up * ((8 + cap) / 2),
                1.35 if silver else 0.17,
                0.35,
                cap - 8,
                math.atan2(axis.y, axis.x),
            )
        for fraction in (0.33, 0.67):
            z = 8 + round(floors * fraction) * (cap - 8) / floors
            p = a + out * 0.12
            g.wall(trim, p, p + axis * width, z, z + (1.8 if silver else 2.6))
        if width > 43:
            position = a + axis * (width / 2) + g.up.cross(out) * (width / 2 - 8)
            sign(
                g,
                2 if silver else 1,
                position + g.up * ((height + cap) / 2),
                out,
                11 if silver else 6,
                5.4,
            )


def scotia(g, shell, bank, parts):
    lobby(g, shell, 12, "redGranite")
    # the 22 narrow strips end at successively lower floors on each broad
    # face. the glass in the resulting v is set four metres behind the stone.
    shaft = parts[141694075]
    volumes = [shaft, *(parts[k] for k in range(951711673, 951711695))]
    for shape, low, high in tiers(volumes, 12):
        curtain(g, shape, "scotiaPlaza", low, high - 0.8, 2.85, 4, 11)
        g.edges("redGranite", shape, high - 0.8, high)
        g.surface("redGranite", shape, high)
    for a, axis, out, width in g.masonry_faces(Polygon(shaft["points"])):
        mid = a + axis * (width / 2)
        if width > 30:
            for i in range(11):
                p = a + axis * (width * i / 11) + out * 0.15
                low = 227 + 8 * abs(i - 5)
                end = p + axis * (width / 11)
                g.wall("glass", p, end, low, 274.1)
                g.tube("redGranite", g.point(p, low), g.point(p, 274.1), 0.12, 4)
                for z in range(low, 274, 4):
                    g.wall("redGranite", p + out * 0.06, end + out * 0.06, z, z + 0.23)
        elif 9 < width < 12:
            sign(g, 3, mid + g.up * 269, out, 9, 4.6)
    # the older limestone bank on king rises in three setbacks next door.
    lobby(g, bank, 25.6, "limestone", 4)
    for shape, low, high in tiers(
        [parts[k] for k in range(366234292, 366234295)], 25.6
    ):
        for wing in g.parts(shape):
            g.masonry_windows(wing, low, high, 3.3)
            g.stone_course(wing, high)
            g.surface("limestone", wing, high)


def royal_bank(g, shape, height):
    # keep the serrated survey edges: the glass changes reflection direction
    # on almost every bay around the two triangular floor plates.
    lobby(g, shape, 8, "gilt")
    curtain(
        g,
        shape,
        "royalBank",
        8,
        height - 4,
        2.1,
        (height - 12) / round((height - 12) / 4),
        8,
    )
    g.edges("gilt", shape, height - 4, height)
    mechanical_roof(g, shape, height, "gilt")
    for a, b in itertools.pairwise(shape.exterior.coords):
        if math.dist(a, b) > 1.4:
            g.tube("gilt", g.point(a, 8), g.point(a, height), 0.18, 4)


def brookfield(g, shells, parts):
    lobby(g, shells[BROOKFIELD], 17, "cladding")
    lobby(g, shells[CANADA_TRUST], 6.5, "cladding")
    for ids, podium, floor in (
        (range(340689673, 340689684), 6.5, 4.28),
        (range(340695621, 340695629), 17, 4.24),
    ):
        for shape, low, high in tiers([parts[k] for k in ids], podium):
            if low >= 239.68:
                g.edges("cladding", shape, low, high)
                if low == 253:
                    g.surface(
                        "stainless",
                        shape.difference(Polygon(parts[340689682]["points"])),
                        low,
                    )
                    for a, axis, out, width in g.masonry_faces(shape):
                        sign(g, 1, a + axis * (width / 2) + g.up * 255.5, out, width, 5)
            else:
                curtain(g, shape, "brookfield", low, high - 0.75, 2.45, floor)
                g.edges("stainless", shape, high - 0.75, high)
            g.surface("cladding", shape, high)
    # the long glazed roof of the galleria runs between the two office blocks.
    for k, low in ((205385072, 17), (949547300, 18)):
        wing = Polygon(parts[k]["points"])
        g.edges("stainless", wing, low, parts[k]["height"])
        g.surface("glass", wing, parts[k]["height"])
    a, b, c, d = [g.point(p, 19) for p in wing.simplify(0.3).exterior.coords[:-1]]
    for i in range(35):
        g.tube("stainless", a.lerp(b, i / 34), d.lerp(c, i / 34), 0.16, 5)


def build(g, city):
    rows = {
        key: (shape, height) for shape, height, key in city.buildings if key in CUSTOM
    }
    shells = {key: shape for key, (shape, _) in rows.items()}
    parts = {p["id"]: p for p in city.data["skyline"]}
    first_canadian(g, shells[FIRST], parts[289330446])
    scotia(g, shells[SCOTIA], shells[OLD_BANK], parts)
    modernist(g, *rows[COMMERCE], silver=True)
    for key in (TD_BANK, TD_SOUTH):
        modernist(g, *rows[key])
    north = parts[367642827]
    modernist(
        g,
        Polygon(north["points"]).simplify(0.15),
        north["height"],
        base=shells[TD_NORTH],
    )
    for key in (ROYAL_NORTH, ROYAL_SOUTH):
        royal_bank(g, *rows[key])
    lobby(g, shells[ROYAL_ATRIUM], rows[ROYAL_ATRIUM][1], "gilt")
    brookfield(g, shells, parts)
