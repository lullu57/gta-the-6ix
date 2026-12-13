# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy","pillow","scipy","rasterio","requests"]
# ///
"""generate the metro area's north-up flight atlas and matching height vertices."""

import argparse
import gzip
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
import requests
from PIL import Image, ImageFilter
from projection import BOUNDS, LAT, LON, ROOT
from scipy import ndimage

NORTH, EAST, SOUTH, WEST = BOUNDS
SIZE = 4096
S2 = "https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/N40"
COVER = "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map"
DEM = "https://s3.amazonaws.com/elevation-tiles-prod/skadi/N40"


def download(url, path):
    if not path.exists():
        tmp = path.with_suffix(".part")
        with requests.get(url, timeout=90, stream=True) as response:
            response.raise_for_status()
            with tmp.open("wb") as fp:
                for chunk in response.iter_content(1024 * 512):
                    fp.write(chunk)
        tmp.replace(path)


def satellite(cache, j):
    tile = f"N40W{j:03}"
    dest = cache / f"{tile}.npy"
    if dest.exists():
        return
    # read just the native 10 m cloud-optimized image windows covering the city.
    window = rasterio.windows.Window(7800 if j == 75 else 0, 400, 4200, 6000)
    url = f"{S2}/ESA_WorldCover_10m_2021_v200_{tile}_S2RGBNIR.tif"
    with (
        rasterio.Env(
            GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR",
            GDAL_HTTP_TIMEOUT="60",
            GDAL_HTTP_MAX_RETRY="3",
            CPL_VSIL_CURL_ALLOWED_EXTENSIONS=".tif",
        ),
        rasterio.open(url) as src,
    ):
        rgb = src.read(window=window)
    np.save(dest, rgb)
    print(tile, rgb.shape, flush=True)


def fetch(cache):
    cache.mkdir(exist_ok=True, parents=True)
    with ThreadPoolExecutor(5) as pool:
        jobs = [pool.submit(satellite, cache, j) for j in (74, 75)]
        for tile in ("N40W074", "N40W075"):
            jobs.append(
                pool.submit(download, f"{DEM}/{tile}.hgt.gz", cache / f"{tile}.hgt.gz")
            )
        jobs.append(
            pool.submit(
                download,
                f"{COVER}/ESA_WorldCover_10m_2021_v200_N39W075_Map.tif",
                cache / "cover.tif",
            )
        )
        for job in jobs:
            job.result()


def pixel_grid(size, centres):
    t = (np.arange(size) + (0.5 if centres else 0)) / (size if centres else size - 1)
    lat = LAT - (NORTH + t * (SOUTH - NORTH)) / 111100
    lon = LON - (WEST - t * (WEST - EAST)) / 84440
    return lat, lon


def project(cache):
    lat, lon = pixel_grid(SIZE, True)
    rgb = np.zeros((4, SIZE, SIZE), np.float32)
    for j in (74, 75):
        data = np.load(cache / f"N40W{j:03}.npy", mmap_mode="r")
        cols = np.flatnonzero(np.floor(lon) == -j)
        y = (41 - lat) * 12000 - 400.5
        x = (lon[cols] + j) * 12000 - (7800 if j == 75 else 0) - 0.5
        if y.min() < 0 or y.max() >= 6000 or x.min() < -0.5 or x.max() >= 4200:
            raise ValueError("city outside satellite windows")
        for k in range(0, SIZE, 256):
            coords = np.meshgrid(y[k : k + 256], x, indexing="ij")
            for out, band in zip(rgb, data):
                out[k : k + 256, cols[0] : cols[-1] + 1] = ndimage.map_coordinates(
                    band, coords, order=1, mode="nearest"
                )
    yy = ((42 - lat) * 12000).astype(int)
    xx = ((lon + 75) * 12000).astype(int)
    window = rasterio.windows.Window(xx.min(), yy.min(), np.ptp(xx) + 1, np.ptp(yy) + 1)
    with rasterio.open(cache / "cover.tif") as src:
        cover = src.read(1, window=window)[np.ix_(yy - yy.min(), xx - xx.min())]
    return rgb, cover


def elevations(cache, water):
    lat, lon = pixel_grid(513, False)
    grid = np.empty((513, 513), np.float32)
    for j in (74, 75):
        with gzip.open(cache / f"N40W{j:03}.hgt.gz") as fp:
            data = np.frombuffer(fp.read(), dtype=">i2").reshape(3601, 3601)
        cols = np.flatnonzero(np.floor(lon) == -j)
        coord = np.meshgrid((41 - lat) * 3600, (lon[cols] + j) * 3600, indexing="ij")
        grid[:, cols] = ndimage.map_coordinates(data, coord, order=1)
    # filter stray above-ground features from the coarse terrain and level water.
    grid = ndimage.median_filter(np.maximum(0, grid), size=3)
    y, x = np.meshgrid(np.arange(513) * 8, np.arange(513) * 8, indexing="ij")
    grid[water[np.minimum(4095, y), np.minimum(4095, x)]] = 0
    np.rint(grid).astype("<i2").tofile(ROOT / "world.bin")
    print("height range", grid.min(), grid.max(), flush=True)


def colorize(rgb, cover, water):
    image = np.empty((SIZE, SIZE, 3), np.uint8)
    shore = np.exp(-ndimage.distance_transform_edt(water) / 38).astype(np.float32)
    for row in range(0, SIZE, 256):
        part = np.s_[row : row + 256, :]
        red, green, blue, nir = rgb[:, part[0], :]
        density = np.clip(((nir - red) / (nir + red + 1) - 0.23) * 2.3, 0, 1)
        urban = cover[part] == 50
        for k, band in enumerate([red, green, blue]):
            tone = (
                np.power(band / 3450, 0.62) * 245
                + (11, 13, 17)[k]
                + density * (-4, 19, -2)[k]
            )
            tone += urban * (17, 15, 12)[k]
            reflectance = np.clip((band - (250, 390, 370)[k]) * 0.08, -17, 29)
            sea = (22, 69, 97)[k] + shore[part] * (
                (3, 13, 18)[k] + np.where(band > 0, reflectance, 0)
            )
            image[part[0], :, k] = np.clip(np.where(water[part], sea, tone), 0, 255)
    photo = Image.fromarray(image).filter(
        ImageFilter.UnsharpMask(radius=1.15, percent=78, threshold=4)
    )
    photo.save(ROOT / "world.webp", quality=86, method=4)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    cache = parser.parse_args().cache
    fetch(cache)
    rgb, cover = project(cache)
    water = (cover == 80) | ((rgb[3] < 245) & (rgb[1] > rgb[3] * 1.4))
    elevations(cache, water)
    colorize(rgb, cover, water)
