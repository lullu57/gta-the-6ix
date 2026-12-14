"""metres south and west of downtown calgary."""

LAT, LON = 51.047, -114.064
SOUTH, EAST = 111200, 70000
BOUNDS = (-22000, -24000, 27152, 25152)
CORE = (-1210, -1210, 1160, 1710)


def local(lat, lon):
    return round((LAT - lat) * SOUTH, 1), round((LON - lon) * EAST, 1)
