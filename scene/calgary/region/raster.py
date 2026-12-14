# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2", "rasterio>=1.4", "pillow>=11", "scipy>=1.15"]
# ///
"""build the shared flight/road elevation grid, aerial texture and distant front ranges."""

import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
import rasterio
from coordinates import BOUNDS, EAST, LAT, LON, SOUTH
from PIL import Image
from rasterio.merge import merge
from rasterio.windows import Window, from_bounds
from scipy.ndimage import gaussian_filter, grey_opening, map_coordinates, maximum_filter

ROOT = Path(__file__).parent
CACHE = Path(sys.argv[1])
CACHE.mkdir(exist_ok=True, parents=True)


def download(tile):
    lat, lon = tile
    name = f"Copernicus_DSM_COG_10_N{lat}_00_W{lon}_00_DEM"
    dest = CACHE / "dem" / f"N{lat}W{lon}.tif"
    dest.parent.mkdir(exist_ok=True)
    if not dest.exists():
        tmp = dest.with_suffix(".part")
        urlretrieve(
            f"https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif", tmp
        )
        tmp.replace(dest)
    return dest


def grid(dem, transform, x, z):
    row = ((LAT - x / SOUTH) - transform.f) / transform.e - 0.5
    col = ((LON - z / EAST) - transform.c) / transform.a - 0.5
    return map_coordinates(dem, np.broadcast_arrays(row, col), order=1, mode="nearest")


def elevation():
    with ThreadPoolExecutor(4) as pool:
        tiles = list(
            pool.map(download, [(y, x) for y in (50, 51) for x in range(114, 118)])
        )
    raster, transform = merge(tiles, indexes=[1])
    dem = raster[0]
    n, e, s, w = BOUNDS
    # remove trees, roofs and radar spikes, then sample at the shared 48 m vertices.
    bare = grey_opening(dem[:, -5000:], size=(7, 9))
    bare = gaussian_filter(bare, (1.25, 1.5))
    local = transform * rasterio.Affine.translation(dem.shape[1] - bare.shape[1], 0)
    city = grid(bare, local, np.linspace(n, s, 1025)[:, None], np.linspace(w, e, 1025))
    assert 900 < city.min() < 1050 and 1200 < city.max() < 1600
    # regional simulation levels the downtown and runway surfaces at zero.
    print("city heights", city.min(), city.max(), flush=True)
    np.rint(city - 1040).astype("<i2").tofile(ROOT / "world.bin")

    # a separate relief mesh begins outside the simulation. retain narrow crests
    # from the original radar data, even when a summit falls between samples.
    ridge = maximum_filter(dem, size=(5, 9))
    x = np.arange(-104000, 104001, 200)
    z = np.arange(180000, -68001, -250)[:, None]
    # behind the street map, retain the rolling farmland right up to its edge.
    relief = grid(dem, transform, x, z)
    relief += (grid(ridge, transform, x, z) - relief) * np.clip(
        (z - 38000) / 20000, 0, 0.68
    )
    assert 3250 < relief.max() < 4000 and relief.min() > 700
    print("rockies", relief.shape, relief.min(), relief.max())
    np.rint(relief).astype("<u2").tofile(ROOT.parent / "deck" / "rockies.bin")


def reflectance(tile, wide=False):
    y, x = tile
    prefix = "horizon" if wide else "composite"
    dest = CACHE / f"{prefix}-N{y}W{x}.tif"
    if dest.exists():
        return dest
    n, e, s, w = BOUNDS
    url = (
        f"/vsicurl/https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/N{y}/"
        f"ESA_WorldCover_10m_2021_v200_N{y}W{x}_S2RGBNIR.tif"
    )
    with (
        rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MAX_RETRY="3"),
        rasterio.open(url) as src,
    ):
        bounds = (
            src.bounds
            if wide
            else (
                max(-x, LON - w / EAST),
                max(y, LAT - s / SOUTH),
                min(1 - x, LON - e / EAST),
                min(y + 1, LAT - n / SOUTH),
            )
        )
        crop = from_bounds(*bounds, src.transform)
        window = Window(
            int(crop.col_off),
            int(crop.row_off),
            int(crop.width) + 2,
            int(crop.height) + 2,
        ).intersection(Window(0, 0, src.width, src.height))
        if wide:
            # use the source cloud-optimized tiff's fourfold overview.
            window = Window(0, 0, src.width, src.height)
            data = src.read(out_shape=(4, 3000, 3000))
            transform = src.transform * rasterio.Affine.scale(4)
        else:
            data = src.read(window=window)
            transform = src.window_transform(window)
        with rasterio.open(
            dest.with_suffix(".part"),
            "w",
            driver="GTiff",
            count=4,
            width=data.shape[2],
            height=data.shape[1],
            crs=src.crs,
            dtype=src.dtypes[0],
            transform=transform,
        ) as out:
            out.write(data)
    dest.with_suffix(".part").replace(dest)
    return dest


def imagery(wide=False):
    with ThreadPoolExecutor(4) as pool:
        tiles = list(
            pool.map(
                lambda tile: reflectance(tile, wide),
                [(y, x) for y in (50, 51) for x in range(114, 117 if wide else 116)],
            )
        )
    image, transform = merge(tiles)
    n, e, s, w = BOUNDS
    if wide:
        n, e, s, w = -100000, -68000, 100000, 132000
    half = (s - n) / 8192
    x = np.linspace(n + half, s - half, 4096)[:, None]
    z = np.linspace(w - half, e + half, 4096)
    r, g, b, ir = (
        grid(channel.astype("float32"), transform, x, z) for channel in image
    )
    assert (r == 0).mean() < 0.001
    # near-infrared distinguishes the bow and the reservoir from dark streets.
    water = np.clip((g - ir + 50) / 230, 0, 1) * np.clip((700 - ir) / 440, 0, 1)
    green = np.clip((ir - r - 700) / 2200, 0, 1)
    rgb = np.stack((r, g, b), axis=2)
    rgb = np.clip((rgb - [160, 150, 130]) / 3200, 0, 1) ** 0.68 * 253
    rgb += green[:, :, None] * [-10, 13, -9]
    rgb += ([32, 104, 119] - rgb) * water[:, :, None]
    rgb = np.clip(rgb, 0, 255).astype("uint8")
    dest = ROOT / ("foothills.webp" if wide else "world.webp")
    Image.fromarray(rgb).save(dest, quality=78 if wide else 88, method=5)
    print("rgb", rgb.mean(axis=(0, 1)), "water", water.mean())


if __name__ == "__main__":
    elevation()
    imagery()
    imagery(wide=True)
