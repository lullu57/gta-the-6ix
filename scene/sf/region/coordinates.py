"""local metres south and west of the financial district."""

LAT, LON = 37.794, -122.397
SOUTH, EAST = 111000, 88080
BOUNDS = (-18000, -23000, 22960, 17960)
CORE = (-730, -690, 800, 900)


def local(lat, lon):
    return round((LAT - lat) * SOUTH, 1), round((LON - lon) * EAST, 1)
