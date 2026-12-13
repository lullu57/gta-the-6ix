static TERRAIN: &[u8] = include_bytes!("terrain.bin");
static OFFSETS: &[u8] = include_bytes!("cells.bin");
static BLOCKS: &[u8] = include_bytes!("blocks.bin");

fn height(r: usize, c: usize) -> f32 {
    let i = 2 * (r * (CELLS + 1) + c);
    i16::from_le_bytes([TERRAIN[i], TERRAIN[i + 1]]) as f32
}

pub fn terrain(x: f32, z: f32) -> f32 {
    let [north, west, dx, dz] = RASTER;
    let u = ((x - north) / dx).clamp(0., CELLS as f32);
    let v = ((west - z) / dz).clamp(0., CELLS as f32);
    let r = (u as usize).min(CELLS - 1);
    let c = (v as usize).min(CELLS - 1);
    let (a, b) = (u - r as f32, v - c as f32);
    if a + b <= 1. {
        (1. - a - b) * height(r, c) + a * height(r + 1, c) + b * height(r, c + 1)
    } else {
        (a + b - 1.) * height(r + 1, c + 1)
            + (1. - a) * height(r, c + 1)
            + (1. - b) * height(r + 1, c)
    }
}

pub fn nearby(x: f32, z: f32) -> impl Iterator<Item = [f32; 6]> {
    let [n, e, s, w] = BOUNDS;
    let index = ((x - n) / TILE) as usize * COLS + ((z - e) / TILE) as usize;
    let offset =
        |i: usize| u32::from_le_bytes(OFFSETS[4 * i..4 * i + 4].try_into().unwrap()) as usize * 24;
    let bytes = if (n..s).contains(&x) && (e..w).contains(&z) {
        &BLOCKS[offset(index)..offset(index + 1)]
    } else {
        &[]
    };
    bytes.chunks_exact(24).map(|b| {
        std::array::from_fn(|i| f32::from_le_bytes(b[4 * i..4 * i + 4].try_into().unwrap()))
    })
}

pub fn roof(x: f32, z: f32) -> f32 {
    let mut level = terrain(x, z);
    for [a, b, w, d, h, angle] in nearby(x, z) {
        let (u, v) = (x - a, z - b);
        if u.abs() + v.abs() > w + d {
            continue;
        }
        let (c, s) = (exact_game::math::cos(angle), exact_game::math::sin(angle));
        if (u * c + v * s).abs() <= w * 0.5 && (v * c - u * s).abs() <= d * 0.5 {
            level = level.max(terrain(a, b) + h);
        }
    }
    level
}
