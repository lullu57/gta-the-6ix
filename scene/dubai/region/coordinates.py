"""local metres south and west of downtown dubai, shared with the detailed mesh."""

LAT, LON = 25.1972, 55.2744
SOUTH, EAST = 110780, 100800
BOUNDS = (-17300, -26000, 38300, 27400)


def local(lat, lon):
    return round((LAT - lat) * SOUTH, 1), round((LON - lon) * EAST, 1)
