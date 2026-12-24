#!/usr/bin/env python3
"""Regenerate Android and iOS icons from src-tauri/icons/app-icon.png."""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ICONS = ROOT / "src-tauri" / "icons"
SOURCE = Image.open(ICONS / "app-icon.png").convert("RGBA")
NAVY = (15, 22, 51)
NAVY_HEX = "#0f1633"

ANDROID_SIZES = {
    "mdpi": (48, 108),
    "hdpi": (49, 162),
    "xhdpi": (96, 216),
    "xxhdpi": (144, 324),
    "xxxhdpi": (192, 432),
}


def resized(size: int) -> Image.Image:
    return SOURCE.resize((size, size), Image.Resampling.LANCZOS)


def android_legacy(size: int) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    inner = max(1, round(size * 0.83))
    icon = resized(inner)
    off = (size - inner) // 2
    canvas.alpha_composite(icon, (off, off))
    return canvas


def android_round(size: int) -> Image.Image:
    diameter = max(1, round(size * 0.92))
    icon = resized(diameter)
    mask = Image.new("L", (diameter, diameter), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, diameter - 1, diameter - 1), fill=255)
    icon.putalpha(mask)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    off = (size - diameter) // 2
    canvas.alpha_composite(icon, (off, off))
    return canvas


def android_foreground(size: int) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    inner = max(1, round(size * 0.66))
    icon = resized(inner)
    off = (size - inner) // 2
    canvas.alpha_composite(icon, (off, off))
    return canvas


def main() -> None:
    for density, (legacy_size, fg_size) in ANDROID_SIZES.items():
        folder = ICONS / "android" / f"mipmap-{density}"
        android_legacy(legacy_size).save(folder / "ic_launcher.png")
        android_round(legacy_size).save(folder / "ic_launcher_round.png")
        android_foreground(fg_size).save(folder / "ic_launcher_foreground.png")

    background = ICONS / "android" / "values" / "ic_launcher_background.xml"
    background.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        f'  <color name="ic_launcher_background">{NAVY_HEX}</color>\n'
        "</resources>\n"
    )

    flat = Image.new("RGBA", SOURCE.size, NAVY + (255,))
    flat.alpha_composite(SOURCE)
    flat = flat.convert("RGB")
    for path in sorted((ICONS / "ios").glob("*.png")):
        with Image.open(path) as old:
            size = old.size
        flat.resize(size, Image.Resampling.LANCZOS).save(path)


if __name__ == "__main__":
    main()
