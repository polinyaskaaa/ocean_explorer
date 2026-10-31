"""Текстури глобуса для стартового екрана.

    python client/scripts/generate-globe.py шлях/до/ne_50m_land.geojson

Контури суходолу — Natural Earth 1:50m (public domain):
https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson

Результат у client/public/textures/:
  globe-color.webp    рівнопроміжна (equirectangular) карта кольорів 2048×1024
  globe-regions.png   R — номер океану × 40 (0 — не океан), G — 255 там, де вода
  globe-clouds.webp   хмари для окремої напівпрозорої сфери
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

W, H = 2048, 1024
SUPERSAMPLE = 2
OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "textures"

# Порядок має збігатися з OCEAN_REGION_IDS у client/src/features/globe/regions.ts
REGION_IDS = {"pacific": 1, "atlantic": 2, "indian": 3, "southern": 4, "arctic": 5}
REGION_STEP = 40


def lonlat_grid(width: int, height: int):
    lon = (np.arange(width) + 0.5) / width * 360 - 180
    lat = 90 - (np.arange(height) + 0.5) / height * 180
    return np.meshgrid(lon, lat)


def land_mask(geojson_path: Path) -> np.ndarray:
    sw, sh = W * SUPERSAMPLE, H * SUPERSAMPLE
    image = Image.new("L", (sw, sh), 0)
    draw = ImageDraw.Draw(image)

    def project(ring):
        return [((lon + 180) / 360 * sw, (90 - lat) / 180 * sh) for lon, lat in ring]

    features = json.loads(geojson_path.read_text(encoding="utf-8"))["features"]
    for feature in features:
        geometry = feature["geometry"]
        polygons = geometry["coordinates"] if geometry["type"] == "MultiPolygon" else [geometry["coordinates"]]
        for polygon in polygons:
            exterior, *holes = polygon
            draw.polygon(project(exterior), fill=255)
            for hole in holes:
                draw.polygon(project(hole), fill=0)

    return np.asarray(image.resize((W, H), Image.Resampling.LANCZOS), dtype=np.float64) / 255


def periodic_noise(width: int, height: int, lattice_x: int, lattice_y: int, rng) -> np.ndarray:
    """Шум значень, замкнений по довготі, щоб на шві 180° не було стику."""
    grid = rng.random((lattice_y + 1, lattice_x))
    gx = np.arange(width) * lattice_x / width
    gy = np.arange(height) * lattice_y / height
    x0 = np.floor(gx).astype(int)
    y0 = np.floor(gy).astype(int)
    fx = gx - x0
    fy = gy - y0
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    x1 = (x0 + 1) % lattice_x
    y1 = np.minimum(y0 + 1, lattice_y)

    top = grid[np.ix_(y0, x0)] * (1 - fx) + grid[np.ix_(y0, x1)] * fx
    bottom = grid[np.ix_(y1, x0)] * (1 - fx) + grid[np.ix_(y1, x1)] * fx
    return top * (1 - fy[:, None]) + bottom * fy[:, None]


def fbm(width: int, height: int, base: int, octaves: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    total = np.zeros((height, width))
    amplitude, norm = 1.0, 0.0
    for octave in range(octaves):
        lx = base * 2**octave
        total += amplitude * periodic_noise(width, height, lx, max(1, lx // 2), rng)
        norm += amplitude
        amplitude *= 0.5
    total /= norm
    return (total - total.min()) / (total.max() - total.min())


def hex_rgb(value: str) -> np.ndarray:
    value = value.lstrip("#")
    return np.array([int(value[i : i + 2], 16) for i in (0, 2, 4)], dtype=np.float64)


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return a * (1 - t) + b * t


def smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0), 0, 1)
    return t * t * (3 - 2 * t)


def ocean_regions(lon: np.ndarray, lat: np.ndarray, water: np.ndarray) -> np.ndarray:
    """
    Межі океанів за спрощеною схемою Міжнародної гідрографічної організації:
    Південний — південніше 60° пд. ш., Північний Льодовитий — за полярним колом,
    Атлантичний з Індійським ділить меридіан мису Агульяс (20° сх. д.), Індійський
    з Тихим — лінія Суматра — Ява — Тимор — Тасманія (147° сх. д.), Тихий з
    Атлантичним — узбережжя Америк і меридіан мису Горн. Суходіл розділяє решту,
    тож точність правил потрібна лише у відкритій воді.
    """
    regions = np.full(lon.shape, REGION_IDS["pacific"], dtype=np.uint8)

    indian = ((lon >= 20) & (lon < 147) & (lat < -12)) | ((lon >= 30) & (lon < 100) & (lat < 31))
    regions[indian] = REGION_IDS["indian"]

    # Західна межа Атлантики: тихоокеанське узбережжя Америк, зведене до кількох смуг.
    west = np.select(
        [lat < -50, lat < -9, lat < 9, lat < 11, lat < 14, lat < 17, lat < 31],
        [-68, -70, -77, -84, -85.5, -90.5, -99],
        default=-100,
    )
    east = np.where(lat < 31, np.where(lat < 10, 20, 30), 60)
    atlantic = (lon > west) & (lon < east) & ~indian
    regions[atlantic] = REGION_IDS["atlantic"]

    regions[lat > 66] = REGION_IDS["arctic"]
    regions[lat < -60] = REGION_IDS["southern"]

    # Внутрішні водойми (Каспій, Чорне море тощо) не є частиною Світового океану.
    labels, count = ndimage.label(water)
    sizes = ndimage.sum(water, labels, range(1, count + 1))
    ocean_labels = [i + 1 for i, size in enumerate(sizes) if size > 5000]
    regions[~np.isin(labels, ocean_labels)] = 0
    return regions


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)

    land = land_mask(Path(sys.argv[1]))
    is_land = land > 0.5
    water = ~is_land
    lon, lat = lonlat_grid(W, H)
    abs_lat = np.abs(lat)

    noise = fbm(W, H, 8, 6, seed=11)
    detail = fbm(W, H, 32, 4, seed=23)

    # Відстань до берега у пікселях — замість батиметрії: світлий шельф, темна безодня.
    distance = ndimage.distance_transform_edt(water) * np.maximum(np.cos(np.radians(lat)), 0.25)
    shelf = np.exp(-distance / 3.5)
    slope = np.exp(-distance / 26)

    deep = hex_rgb("#0a2f5c")
    mid = hex_rgb("#11508a")
    shallow = hex_rgb("#2f93c2")
    lagoon = hex_rgb("#62c9d8")
    polar = hex_rgb("#2d5873")

    sea = mix(deep, mid, slope * 0.9 + (noise - 0.5) * 0.25)
    sea = mix(sea, shallow, shelf * 0.7)
    sea = mix(sea, lagoon, shelf**3 * smoothstep(40, 10, abs_lat) * 0.7)
    sea = mix(sea, polar, smoothstep(50, 75, abs_lat) * 0.55)

    # Морська крига: суцільна біля полюса й рвана на краях.
    ice_noise = noise * 0.7 + detail * 0.3
    arctic_ice = smoothstep(74, 84, lat + (ice_noise - 0.5) * 10)
    antarctic_ice = smoothstep(-64, -70, lat + (ice_noise - 0.5) * 8) * smoothstep(22, 2, distance) * 0.8
    sea_ice = np.clip(arctic_ice + antarctic_ice, 0, 1) * 0.9
    sea = mix(sea, hex_rgb("#d9ebf3"), sea_ice)

    # Суходіл: біоми за широтою з шумом, щоб межі не були лінійками.
    jitter = (noise - 0.5) * 14
    jlat = abs_lat + jitter
    tropical = hex_rgb("#2e7a45")
    temperate = hex_rgb("#4d8c4a")
    steppe = hex_rgb("#a59a5e")
    desert = hex_rgb("#d4bb84")
    tundra = hex_rgb("#86977c")
    ice = hex_rgb("#eef5f8")

    ground = mix(tropical, temperate, smoothstep(12, 30, jlat))
    dry_band = np.exp(-(((jlat - 24) / 9) ** 2)) * smoothstep(0.35, 0.6, noise)
    ground = mix(ground, steppe, dry_band * 0.9)
    ground = mix(ground, desert, dry_band * smoothstep(0.5, 0.7, noise))
    ground = mix(ground, tundra, smoothstep(55, 66, jlat))
    greenland = (lat > 59) & (lon > -74) & (lon < -11)
    ground = mix(ground, ice, smoothstep(70, 78, jlat) + greenland * smoothstep(0.2, 0.6, 1 - shelf))
    ground = mix(ground, ice, smoothstep(-58, -64, lat))
    ground *= (0.88 + detail * 0.24)[..., None]

    color = mix(sea, ground, land)

    coast = np.clip(shelf**8 * 1.4, 0, 1) * water
    color = mix(color, hex_rgb("#a6e3ef"), coast * 0.35)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(color, 0, 255).astype(np.uint8)).save(OUT_DIR / "globe-color.webp", quality=88, method=6)

    regions = ocean_regions(lon, lat, water)
    region_rgb = np.zeros((H, W, 3), dtype=np.uint8)
    region_rgb[..., 0] = regions * REGION_STEP
    region_rgb[..., 1] = np.where(water, 255, 0)
    Image.fromarray(region_rgb).save(OUT_DIR / "globe-regions.png", optimize=True)

    cw, ch = 1024, 512
    clouds = fbm(cw, ch, 6, 7, seed=5)
    _, clat = lonlat_grid(cw, ch)
    # Хмари гуще в поясах західних вітрів і в зоні конвергенції біля екватора.
    bands = 0.55 + 0.25 * np.exp(-((np.abs(clat) - 50) / 12) ** 2) + 0.15 * np.exp(-(clat / 8) ** 2)
    density = smoothstep(0.58, 0.86, clouds * bands + 0.18)
    cloud_image = Image.fromarray((density * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))
    cloud_image.save(OUT_DIR / "globe-clouds.webp", quality=80, method=6)

    for name in ("globe-color.webp", "globe-regions.png", "globe-clouds.webp"):
        print(f"{name}: {(OUT_DIR / name).stat().st_size // 1024} КБ")


if __name__ == "__main__":
    main()
