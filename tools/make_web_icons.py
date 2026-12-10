#!/usr/bin/env python3
"""Draws the try-out page's home-screen icons into docs/icons/.

The icon is the card's night sky: a crescent moon in the card's moon colour and the green
alarm dot from the step list. One drawing makes every file, so they always match:

  icon.svg              the browser tab icon
  apple-touch-icon.png  180 px, square (iPhone rounds the corners itself)
  icon-192.png          192 px, rounded, for Android's "Install app"
  icon-512.png          512 px, rounded
  icon-maskable-512.png 512 px, full bleed, with the moon inside the middle 80%,
                        so Android can cut it to a circle or a squircle without clipping

Needs Pillow (python3 -m pip install pillow). Run from anywhere:
  python3 tools/make_web_icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "docs" / "icons"
SKY_TOP, SKY_BOTTOM = (0x1B, 0x25, 0x68), (0x06, 0x06, 0x0F)
MOON, ALARM, STAR = (0xF5, 0xD9, 0x7A), (0x6E, 0xE7, 0xB7), (0xFF, 0xFF, 0xFF)
# The drawing, on a 512-unit square: (x, y, r) circles.
MOON_DISC, MOON_BITE = (236, 262, 150), (304, 212, 128)
DOT = (356, 338, 36)
STARS = [(392, 132, 9), (150, 118, 6), (420, 236, 5)]
CORNER = 112          # the rounded square's corner radius, for the rounded icons
SUPER = 4             # drawn this many times larger, then shrunk, for smooth edges


def sky(size):
    """A square of the card's sky, lighter at the top."""
    img = Image.new("RGBA", (size, size))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / max(1, size - 1)
        d.line([(0, y), (size, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(SKY_TOP, SKY_BOTTOM)) + (255,))
    return img


def picture(size, scale=1.0):
    """The moon, the dot and the stars, scaled about the centre (scale < 1 for the maskable icon)."""
    big = size * SUPER
    k = big / 512

    def box(c):
        x, y, r = c
        x = 256 + (x - 256) * scale
        y = 256 + (y - 256) * scale
        r = r * scale
        return [(x - r) * k, (y - r) * k, (x + r) * k, (y + r) * k]

    layer = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    moon = Image.new("L", (big, big), 0)
    md = ImageDraw.Draw(moon)
    md.ellipse(box(MOON_DISC), fill=255)
    md.ellipse(box(MOON_BITE), fill=0)
    layer.paste(Image.new("RGBA", (big, big), MOON + (255,)), (0, 0), moon)
    d = ImageDraw.Draw(layer)
    d.ellipse(box(DOT), fill=ALARM + (255,))
    for s in STARS:
        d.ellipse(box(s), fill=STAR + (230,))
    return layer.resize((size, size), Image.LANCZOS)


def icon(size, rounded, scale=1.0):
    img = sky(size)
    img.alpha_composite(picture(size, scale))
    if rounded:
        big = size * SUPER
        mask = Image.new("L", (big, big), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, big - 1, big - 1], radius=CORNER * big / 512, fill=255)
        img.putalpha(mask.resize((size, size), Image.LANCZOS))
    return img


def svg():
    def c(t, fill, extra=""):
        x, y, r = t
        return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}"{extra}/>'

    hexes = lambda rgb: "#%02x%02x%02x" % rgb
    stars = "".join(c(s, "#ffffff", ' fill-opacity=".9"') for s in STARS)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
        '<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{hexes(SKY_TOP)}"/><stop offset="1" stop-color="{hexes(SKY_BOTTOM)}"/>'
        '</linearGradient><mask id="crescent">'
        f'<rect width="512" height="512" fill="#000"/>{c(MOON_DISC, "#fff")}{c(MOON_BITE, "#000")}'
        '</mask></defs>'
        f'<rect width="512" height="512" rx="{CORNER}" fill="url(#sky)"/>'
        f'<rect width="512" height="512" fill="{hexes(MOON)}" mask="url(#crescent)"/>'
        f'{c(DOT, hexes(ALARM))}{stars}</svg>\n'
    )


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "icon.svg").write_text(svg(), encoding="utf-8")
    icon(180, rounded=False).convert("RGB").save(OUT / "apple-touch-icon.png", optimize=True)
    icon(192, rounded=True).save(OUT / "icon-192.png", optimize=True)
    icon(512, rounded=True).save(OUT / "icon-512.png", optimize=True)
    icon(512, rounded=False, scale=0.78).convert("RGB").save(OUT / "icon-maskable-512.png", optimize=True)
    for f in sorted(OUT.iterdir()):
        print(f.relative_to(OUT.parent.parent), f.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
