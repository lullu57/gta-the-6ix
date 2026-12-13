# /// script
# requires-python = ">=3.12"
# dependencies = ["numpy>=2","rasterio>=1.4","pillow>=11","scipy>=1.15"]
# ///
"""crop and align usgs bare terrain and sentinel reflectance in game space."""

import sys
from pathlib import Path

import numpy as np
import rasterio
from coordinates import BOUNDS, EAST, LAT, LON, SOUTH
from PIL import Image
from rasterio.enums import Resampling
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter

OUT = Path(__file__).parent
CACHE = Path(sys.argv[1])


def crop(name, n, pad):
    a, b, c, d = BOUNDS
    rect = (
        LON - (d + pad) / EAST,
        LAT - (c + pad) / SOUTH,
        LON - (b - pad) / EAST,
        LAT - (a - pad) / SOUTH,
    )
    with rasterio.open(CACHE / name) as source:
        return source.read(
            window=from_bounds(*rect, source.transform),
            out_shape=(source.count, n, n),
            out_dtype="float32",
            resampling=Resampling.bilinear,
        )


# 40 m spacing, including the boundary vertices. this is a ground model,
# so it retains hill crests without having to filter out downtown roofs.
dem = crop("n38w123.tif", 1025, 20)[0]
dem = gaussian_filter(np.clip(dem, 0, 1000), 0.54)
assert np.isfinite(dem).all() and 700 < dem.max() < 950
np.rint(dem).astype("<i2").tofile(OUT / "world.bin")
r, g, b, ir = crop("N37W123.tif", 4096, 0)
sea = np.clip((g - ir + 30) / 250, 0, 1) * np.clip((650 - ir) / 320, 0, 1)
sea[r == 0] = 1
depth = gaussian_filter(np.clip((g - 150) / 620, 0, 1), 1)
rgb = np.stack([r, g, b], axis=2)
rgb = np.clip((rgb - 80) / 3200, 0, 1) ** 0.61 * 250
water = np.array([22, 69, 93], dtype=np.float32) + depth[:, :, None] * np.array(
    [27, 66, 58], dtype=np.float32
)
rgb += (water - rgb) * sea[:, :, None]
Image.fromarray(rgb.astype("uint8")).save(OUT / "world.webp", quality=87, method=4)
print(dem.min(), dem.max(), rgb.mean(axis=(0, 1)))
