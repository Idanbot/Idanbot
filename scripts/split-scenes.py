#!/usr/bin/env python3
"""Split full-frame workstation scenes into 2 alpha-cutout room foregrounds
(room-dark.webp, room-light.webp at 1640x700) and right-sized window panoramas
(1128x408 WebP) matching GitHub's 2x Retina display resolution.

Also supports optimizing newly generated standalone window panoramas:
  python3 scripts/split-scenes.py --panorama input.png --out assets/scenes/kyoto-spring-light.webp
"""
import argparse
import glob
import json
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SCENES_DIR = ROOT / "assets" / "scenes"
MASKS_PATH = ROOT / "config" / "scene-masks.json"

# Window bounding box in 1640x700 SVG coordinates
WIN_X, WIN_Y, WIN_W, WIN_H = 256, 60, 1128, 408
ROOM_W, ROOM_H = 1640, 700


def remove_static_steam(rgb: np.ndarray, scale: int = 2) -> np.ndarray:
    """Cleanly remove baked-in static coffee steam above the mug (1640x700 coords:
    x: 1112..1149, y: 468..533) by copying clean unobstructed horizontal sill/wall/wood
    from x: 1045..1082 (no mullion, no steam, no rack) with soft edge feathering."""
    out = rgb.copy()
    x0, x1 = 1112 * scale, 1149 * scale
    y0, y1 = 468 * scale, 533 * scale
    width = x1 - x0
    src_x0 = 1045 * scale
    clean = rgb[y0:y1, src_x0:src_x0 + width, :].astype(np.float32)

    # Smooth horizontal + bottom feather so wood grain blends naturally without hard seams
    ramp_x = np.ones(width, dtype=np.float32)
    fx = 4 * scale
    ramp_x[:fx] = np.linspace(0.0, 1.0, fx)
    ramp_x[-2 * scale:] = np.linspace(1.0, 0.0, 2 * scale)

    ramp_y = np.ones(y1 - y0, dtype=np.float32)
    fy_top = 2 * scale
    fy_bot = 3 * scale
    ramp_y[:fy_top] = np.linspace(0.0, 1.0, fy_top)
    ramp_y[-fy_bot:] = np.linspace(1.0, 0.0, fy_bot)

    weight = (ramp_y[:, None] * ramp_x[None, :])[:, :, None]
    orig = out[y0:y1, x0:x1, :].astype(np.float32)
    out[y0:y1, x0:x1, :] = np.clip(orig * (1.0 - weight) + clean * weight, 0, 255).round().astype(np.uint8)
    return out


def extract_room(files: list[str], pane_mask: np.ndarray) -> tuple[Image.Image, np.ndarray]:
    """Compute denoised median RGB foreground and anti-aliased window alpha at 3280x1400,
    then downsample to 1640x700 RGBA."""
    stack = np.stack([np.array(Image.open(f).convert("RGB"), dtype=np.uint8) for f in files], axis=0)
    p95 = np.percentile(stack, 95, axis=0)
    p05 = np.percentile(stack, 5, axis=0)
    spread = (p95 - p05).max(axis=2)
    median_rgb = np.median(stack, axis=0).astype(np.uint8)
    median_rgb = remove_static_steam(median_rgb, scale=2)

    alpha = np.full(spread.shape, 255, dtype=np.uint8)
    window_t = np.clip((spread - 16.0) / (38.0 - 16.0), 0.0, 1.0)
    alpha_pane = ((1.0 - window_t) * 255.0).round().astype(np.uint8)
    alpha[pane_mask] = alpha_pane[pane_mask]

    rgba = np.dstack([median_rgb, alpha])
    room_1x = Image.fromarray(rgba, "RGBA").resize((ROOM_W, ROOM_H), Image.Resampling.LANCZOS)
    return room_1x, alpha


def erode_foreground_mask(alpha_2x: np.ndarray) -> np.ndarray:
    """Return a boolean mask in 1128x408 window coordinates of pixels that are strictly
    deep inside the opaque foreground (eroded 6px inward from any transparent glass pixel)
    so smoothing them never bleeds past anti-aliased foreground edges."""
    win_alpha = alpha_2x[WIN_Y * 2:(WIN_Y + WIN_H) * 2, WIN_X * 2:(WIN_X + WIN_W) * 2]
    # Opaque foreground is alpha == 255
    fg_img = Image.fromarray((win_alpha == 255).astype(np.uint8) * 255, "L")
    fg_1x = fg_img.resize((WIN_W, WIN_H), Image.Resampling.NEAREST)
    # Erode by 5px radius (11x11 MinFilter) so edge pixels keep true panorama colors
    eroded = fg_1x.filter(ImageFilter.MinFilter(11))
    return np.array(eroded) > 128


def crop_panorama(src_path: Path, out_path: Path, deep_fg_mask: np.ndarray | None, quality: int = 85) -> int:
    im = Image.open(src_path).convert("RGB")
    w, h = im.size
    if (w, h) == (3280, 1400):
        crop = im.crop((WIN_X * 2, WIN_Y * 2, (WIN_X + WIN_W) * 2, (WIN_Y + WIN_H) * 2))
        pano = crop.resize((WIN_W, WIN_H), Image.Resampling.LANCZOS)
    elif (w, h) == (1640, 700):
        pano = im.crop((WIN_X, WIN_Y, WIN_X + WIN_W, WIN_Y + WIN_H))
    else:
        pano = im.resize((WIN_W, WIN_H), Image.Resampling.LANCZOS)

    if deep_fg_mask is not None:
        arr = np.array(pano, dtype=np.uint8)
        # Fill strictly occluded interior with mean panorama color so WebP spends 0 bits there
        fill = arr[~deep_fg_mask].mean(axis=0).round().astype(np.uint8)
        arr[deep_fg_mask] = fill
        pano = Image.fromarray(arr, "RGB")

    pano.save(out_path, format="WEBP", quality=quality, method=6)
    return out_path.stat().st_size


def main():
    parser = argparse.ArgumentParser(description="Split/optimize workstation scene assets.")
    parser.add_argument("--dry-run", type=Path, help="Write test outputs to this dir without modifying assets/scenes")
    parser.add_argument("--panorama", type=Path, help="Optimize a single standalone window panorama image")
    parser.add_argument("--out", type=Path, help="Output path when using --panorama")
    parser.add_argument("--quality", type=int, default=85, help="WebP quality for window panoramas (default: 85)")
    args = parser.parse_args()

    if args.panorama:
        if not args.out:
            raise SystemExit("--out is required with --panorama")
        size = crop_panorama(args.panorama, args.out, None, quality=args.quality)
        print(f"Wrote {args.out} ({size / 1024:.1f} KB)")
        return

    with open(MASKS_PATH) as f:
        masks = json.load(f)

    pane_mask = np.zeros((1400, 3280), dtype=bool)
    for p in masks["windowPanes"]:
        pane_mask[p["y"] * 2:(p["y"] + p["height"]) * 2, p["x"] * 2:(p["x"] + p["width"]) * 2] = True

    all_scenes = sorted(
        Path(p) for p in glob.glob(str(SCENES_DIR / "*-*.webp"))
        if not Path(p).name.startswith("room-")
    )
    dark_files = [str(p) for p in all_scenes if p.name.endswith(("-dark.webp", "-dusk.webp"))]
    light_files = [str(p) for p in all_scenes if p.name.endswith(("-light.webp", "-sunrise.webp"))]

    sample_dark = dark_files[::max(1, len(dark_files) // 24)][:24]
    sample_light = light_files[::max(1, len(light_files) // 24)][:24]

    out_dir = args.dry_run if args.dry_run else SCENES_DIR
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"Extracting master room-dark.webp from {len(sample_dark)} scenes...")
    room_dark, alpha_dark = extract_room(sample_dark, pane_mask)
    room_dark_path = out_dir / "room-dark.webp"
    room_dark.save(room_dark_path, format="WEBP", quality=90, alpha_quality=100, method=6)
    print(f"  room-dark.webp: {room_dark_path.stat().st_size / 1024:.1f} KB")

    print(f"Extracting master room-light.webp from {len(sample_light)} scenes...")
    room_light, alpha_light = extract_room(sample_light, pane_mask)
    room_light_path = out_dir / "room-light.webp"
    room_light.save(room_light_path, format="WEBP", quality=90, alpha_quality=100, method=6)
    print(f"  room-light.webp: {room_light_path.stat().st_size / 1024:.1f} KB")

    # Intersect foreground masks from both modes so occluded fill is ultra-safe
    deep_fg = erode_foreground_mask(alpha_dark) & erode_foreground_mask(alpha_light)

    targets = all_scenes[:4] if args.dry_run else all_scenes
    sizes = []
    for src in targets:
        sz = crop_panorama(src, out_dir / src.name, deep_fg, quality=args.quality)
        sizes.append(sz)

    print(
        f"Processed {len(sizes)} panoramas: min={min(sizes)/1024:.1f} KB, "
        f"avg={sum(sizes)/len(sizes)/1024:.1f} KB, max={max(sizes)/1024:.1f} KB, "
        f"total={(sum(sizes) + room_dark_path.stat().st_size + room_light_path.stat().st_size)/(1024*1024):.2f} MB"
    )


if __name__ == "__main__":
    main()
