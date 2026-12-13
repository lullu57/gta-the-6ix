"""game metres south and west of times square."""

from pathlib import Path

ROOT = Path(__file__).resolve().parent
LAT, LON = 40.7579, -73.9855
BOUNDS = (-22300, -26400, 30948, 26848)


def xy(lat, lon):
    return round((LAT - lat) * 111100, 1), round((LON - lon) * 84440, 1)
