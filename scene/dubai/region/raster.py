# /// script
# requires-python = ">=3.12"
# dependencies = ["rasterio>=1.4,<2", "pillow>=11,<13", "numpy>=2", "scipy>=1.15"]
# ///
"""sample open sentinel imagery and copernicus surface data in local game coordinates."""

import sys
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
import rasterio
from coordinates import BOUNDS, EAST, LAT, LON, SOUTH
from PIL import Image
from rasterio.enums import Resampling
from rasterio.windows import from_bounds
from scipy import ndimage

OUTPUT = Path(__file__).parent
NORTH, RIGHT, BOTTOM, WEST = BOUNDS
HEIGHT, WIDTH = 4096, 3934
SENTINEL = "https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021"
ELEVATION = "https://copernicus-dem-30m.s3.amazonaws.com"


def window(dataset, height, width, band_ids, vertices=False):
    # raster samples are pixel centres. expand the dem by half a sample on
    # each side so its outer vertex row falls exactly on the world bounds.
    dx = (BOTTOM - NORTH) / (height - int(vertices))
    dz = (WEST - RIGHT) / (width - int(vertices))
    offset = 0.5 if vertices else 0
    top = LAT - (NORTH - offset * dx) / SOUTH
    left = LON - (WEST + offset * dz) / EAST
    first = max(0, round((top - dataset.bounds.top) * SOUTH / dx))
    last = min(height, round((top - dataset.bounds.bottom) * SOUTH / dx))
    bounds = (
        left,
        top - last * dx / SOUTH,
        left + width * dz / EAST,
        top - first * dx / SOUTH,
    )
    chunk = dataset.read(
        band_ids,
        window=from_bounds(*bounds, dataset.transform),
        out_shape=(len(band_ids), last - first, width),
        resampling=Resampling.bilinear,
    )
    return slice(first, last), chunk


def composite(cache):
    # cache just the two cropped cloud-optimised geotiffs for repeat builds.
    data = np.empty((4, HEIGHT, WIDTH), dtype=np.uint16)
    for lat in (25, 24):
        tile = f"ESA_WorldCover_10m_2021_v200_N{lat}E055_S2RGBNIR.tif"
        cropped = cache / f"{tile}.{WIDTH}x{HEIGHT}.npz"
        if not cropped.exists():
            with rasterio.open(f"{SENTINEL}/N{lat}/{tile}") as dataset:
                rows, chunk = window(dataset, HEIGHT, WIDTH, [1, 2, 3, 4])
                np.savez(cropped, rows=(rows.start, rows.stop), data=chunk)
        with np.load(cropped) as f:
            data[:, slice(*f["rows"])] = f["data"]
        print("imagery", tile, flush=True)
    return data


def colour(data):
    # the source masks the open gulf and some small coastal areas. extend
    # nearby water hues over these pixels, feathering to deep water offshore.
    missing = data[0] == 0
    data[:, missing] = np.array([345, 500, 570, 226], dtype=np.uint16)[:, None]
    red, green, blue, nir = data.astype("float32")
    # soften the bright desert while preserving the contrast of the creek
    # and shallow water around the palm. vegetation has high near infrared.
    rgb = np.stack([red, green, blue], axis=-1)
    sea = np.clip((green - nir + 40) / 350, 0, 1) * np.clip((850 - nir) / 380, 0, 1)
    depth = np.clip((green - 250) / 900, 0, 1)
    cyan = np.array([26, 76, 97], dtype="float32") + depth[:, :, None] * np.array(
        [24, 104, 95], dtype="float32"
    )
    rgb = np.clip((rgb - 130) / 4400, 0, 1) ** 0.61 * 252
    rgb = rgb * (1 - sea[:, :, None]) + cyan * sea[:, :, None]
    sea[missing] = 1
    # smooth the boundary between the observed sea and the offshore fill.
    # use distance from the shoreline for the colour ramp so the rectangular
    # boundary of the data cannot be seen when crossing the gulf.
    deep = (nir[::8, ::8] < 685) & (green[::8, ::8] > nir[::8, ::8])
    distance = ndimage.distance_transform_edt(deep)
    colour = ndimage.zoom(np.clip(distance / 17, 0, 1).astype("float32"), 8, order=1)[
        :HEIGHT, :WIDTH
    ]
    mix = np.maximum(missing, colour * np.clip(sea * 1.5, 0, 1))
    ocean = np.array([28, 92, 111], dtype=np.float32)
    rgb += (ocean - rgb) * mix[:, :, None]
    return np.uint8(rgb), sea


def relief(cache, sea):
    dem = np.empty((513, 513), dtype="float32")
    for lat in (24, 25):
        name = f"Copernicus_DSM_COG_10_N{lat}_00_E055_00_DEM"
        path = cache / f"{name}.tif"
        if not path.exists():
            urlretrieve(f"{ELEVATION}/{name}/{path.name}", path)
        with rasterio.open(path) as dataset:
            rows, chunk = window(dataset, 513, 513, [1], vertices=True)
            dem[rows] = chunk[0]
    # reject building spikes from the surface model before smoothing terrain.
    dem = ndimage.percentile_filter(np.clip(dem, 0, 300), 30, size=5)
    dem = ndimage.gaussian_filter(dem, 1.45)
    water = ndimage.zoom(sea, (513 / HEIGHT, 513 / WIDTH), order=1)
    dem *= 1 - water
    assert np.all(np.isfinite(dem))
    np.rint(dem).astype("<i2").tofile(OUTPUT / "world.bin")
    print("terrain range", float(dem.min()), float(dem.max()))


def build(cache):
    cache.mkdir(parents=True, exist_ok=True)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY=3):
        data = composite(cache)
    print("bands", data.mean((1, 2)), flush=True)
    pixels, water = colour(data)
    relief(cache, water)
    Image.fromarray(pixels).save(OUTPUT / "world.webp", quality=84, method=4)


if __name__ == "__main__":
    build(Path(sys.argv[1]))
