"""turn mapped roof elevations into a podium and disjoint upper tower volumes."""

from collections import Counter, defaultdict

from shapely import Point, Polygon, get_parts, union_all

from .landmarks import custom_ids


def massing(shell, height, parts):
    # only large occupied floor plates should affect the skyline. a mast, light
    # fixture or rooftop shaft can be tagged with the full antenna-tip height.
    levels = defaultdict(list)
    for part in parts:
        if part["height"] < 5 or part["height"] <= part["base"]:
            continue
        footprint = Polygon(part["points"]).intersection(shell)
        if footprint.area >= max(7, shell.area * 0.005):
            levels[part["height"]].append(footprint)
    if len(levels) < 2:
        return

    # walk down through roof elevations. the first section spanning at least
    # 75% of the footprint becomes the full podium. isolated upper parts with
    # no substantial surveyed base stay with the standard building renderer.
    upper = []
    occupied = Polygon()
    for top in sorted(levels, reverse=True):
        plate = union_all(levels[top]).simplify(0.22).intersection(shell)
        if upper and occupied.union(plate).area >= shell.area * 0.75:
            if (
                upper[0][1] >= max(top + 5, height * 0.55)
                and occupied.area >= shell.area * 0.08
            ):
                yield shell, top
                yield from reversed(upper)
            return
        # separate touching walls by two centimetres. unlike stacked full-height
        # prisms, adjacent tiers can never expose two faces in the same plane.
        if upper:
            plate = plate.difference(occupied.buffer(0.02, join_style="mitre"))
        for piece in get_parts(plate):
            if (
                isinstance(piece, Polygon)
                and piece.area >= 7
                and piece.area / piece.length > 0.5
            ):
                upper.append((piece, top))
                occupied = occupied.union(piece)


def towers(data):
    """return a full footprint and base height followed by the raised sections.

    extrude each subsequent polygon from the base height to its listed top.
    """
    grouped = defaultdict(list)
    for part in data["parts"]:
        if "parent" in part:
            grouped[part["parent"]].append(part)
    counts = Counter(b["id"] for b in data["buildings"])
    special = custom_ids(data)
    square = Point(0, 0)
    result = {}
    for building in data["buildings"]:
        key = building["id"]
        if (
            key in special
            or counts[key] != 1
            or key not in grouped
            or building["height"] < 45
        ):
            continue
        shell = Polygon(building["points"])
        if shell.dwithin(square, 215):
            continue
        volumes = list(massing(shell, building["height"], grouped[key]))
        if volumes:
            result[key] = volumes
    return result
