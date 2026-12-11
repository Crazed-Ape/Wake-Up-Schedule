#!/usr/bin/env python3
"""Draws the app icon in every size and format, from one drawing.

The icon is a gold crescent moon inside a ring that runs round like a clock and ends in an arrowhead: the
night, counted back from the morning. One drawing makes every file, so they always match:

  docs/icons/icon.svg              the browser tab icon, and the icon beside the name on the front page
  docs/icons/apple-touch-icon.png  180 px, square (iPhone rounds the corners itself)
  docs/icons/icon-192.png          192 px, rounded, for Android's "Install app"
  docs/icons/icon-512.png          512 px, rounded
  docs/icons/icon-maskable-512.png 512 px, full bleed, with the drawing inside the middle 80%,
                                   so Android can cut it to a circle or a squircle without clipping
  windows/icons/app.ico            the Windows program's icon, 16 to 256 pixels
  windows/icons/app-256.png        the same, as a picture

At 32 pixels and under, the ring and the moon are drawn a little larger and heavier, so they still read.

Needs Pillow (python3 -m pip install pillow). Run from anywhere:
  python3 tools/make_web_icons.py
"""
import io
import math
import struct
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "docs" / "icons"
WIN = ROOT / "windows" / "icons"

# The drawing, on a 512-unit square.
SKY_TOP, SKY_BOTTOM = (0x1B, 0x25, 0x68), (0x06, 0x06, 0x0F)
GOLD_LIGHT, GOLD_DEEP = (0xFF, 0xF3, 0xC4), (0xEA, 0xB5, 0x4A)   # the moon, lighter at the top left
RING = (0xC7, 0xCE, 0xFF)                                         # the ring's bright end, and the arrowhead
RING_FAINT, RING_FAINT_OPACITY = (0x8F, 0x9C, 0xF0), 0.35         # the ring's faint start
CENTRE, RING_R, RING_W = 256, 172, 24
GAP = 42                                    # the ring is open this many degrees either side of 3 o'clock
HEAD = [(413.3, 338.4), (409.1, 393.8), (358.6, 348.3)]           # the arrowhead
HEAD_EDGE = 10                              # its rounded outline
MOON_DISC, MOON_BITE = (252, 260, 92), (296, 228, 80)             # (x, y, r) circles
CORNER = 114                                # the rounded square's corner radius
SUPER = 4                                   # drawn this many times larger, then shrunk, for smooth edges
SMALL = 32                                  # at this size and under: the drawing 12% larger, the ring heavier
SMALL_SCALE, SMALL_RING_W = 1.12, 36
BIG = 512 * SUPER


def blend(t_at, start, end, start_opacity=1.0, end_opacity=1.0):
    """A BIG square that runs from one colour to another. t_at(x, y) says how far along (0 to 1, held at the
    ends) the blend is at a point of the 512-unit square; it must be a straight-line ramp."""
    corners = Image.new("F", (2, 2))
    corners.putdata([float(t_at(x, y)) * 255 for y in (0, 512) for x in (0, 512)])
    t = corners.resize((BIG, BIG), Image.BILINEAR, box=(0.5, 0.5, 1.5, 1.5)).convert("L")   # clips to 0..255
    channels = list(zip(start, end)) + [(255 * start_opacity, 255 * end_opacity)]
    return Image.merge("RGBA", [t.point([round(a + (b - a) * i / 255) for i in range(256)]) for a, b in channels])


def master(scale=1.0, ring_w=RING_W):
    """The whole square, BIG pixels a side: the sky with the ring, the arrowhead and the moon. scale sizes the
    drawing about the centre; the sky always fills the square."""
    k = SUPER

    def at(x, y):   # a point of the drawing, in pixels
        return ((CENTRE + (x - CENTRE) * scale) * k, (CENTRE + (y - CENTRE) * scale) * k)

    def back(x, y):   # a point of the square, in the drawing's own units
        return (CENTRE + (x - CENTRE) / scale, CENTRE + (y - CENTRE) / scale)

    def disc(d, x, y, r, fill):
        cx, cy = at(x, y)
        r = r * scale * k
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill)

    img = blend(lambda x, y: y / 512, SKY_TOP, SKY_BOTTOM)

    # The ring: everything but the gap on the right, with round ends. It is bright at the bottom left and
    # fades toward the top right, across its own box.
    shape = Image.new("L", (BIG, BIG), 0)
    d = ImageDraw.Draw(shape)
    r, w = RING_R * scale * k, ring_w * scale * k
    cx, cy = at(CENTRE, CENTRE)
    d.arc([cx - r - w / 2, cy - r - w / 2, cx + r + w / 2, cy + r + w / 2], GAP, 360 - GAP, fill=255, width=round(w))
    for a in (GAP, -GAP):
        disc(d, CENTRE + RING_R * math.cos(math.radians(a)), CENTRE + RING_R * math.sin(math.radians(a)), ring_w / 2, 255)
    left, top, bottom = CENTRE - RING_R, CENTRE - RING_R, CENTRE + RING_R
    right = CENTRE + RING_R * math.cos(math.radians(GAP))

    def along_ring(x, y):
        x, y = back(x, y)
        return ((1 - (x - left) / (right - left)) + (y - top) / (bottom - top)) / 2

    ring = blend(along_ring, RING_FAINT, RING, RING_FAINT_OPACITY, 1.0)
    ring.putalpha(Image.composite(ring.getchannel("A"), Image.new("L", (BIG, BIG), 0), shape))
    img.alpha_composite(ring)

    # The arrowhead, with a rounded edge.
    d = ImageDraw.Draw(img)
    pts = [at(x, y) for x, y in HEAD]
    e = HEAD_EDGE * scale * k
    d.polygon(pts, fill=RING + (255,))
    d.line(pts + [pts[0]], fill=RING + (255,), width=round(e))
    for x, y in pts:
        d.ellipse([x - e / 2, y - e / 2, x + e / 2, y + e / 2], fill=RING + (255,))

    # The moon: a disc with a bite out of it, gold, lighter at the top left.
    moon = Image.new("L", (BIG, BIG), 0)
    md = ImageDraw.Draw(moon)
    disc(md, *MOON_DISC, 255)
    disc(md, *MOON_BITE, 0)

    def across(x, y):
        x, y = back(x, y)
        return (x + y) / 1024

    img.paste(blend(across, GOLD_LIGHT, GOLD_DEEP), (0, 0), moon)
    return img


_masters = {}


def icon(size, rounded, scale=1.0):
    small = size <= SMALL and scale == 1.0
    key = (SMALL_SCALE, SMALL_RING_W / SMALL_SCALE) if small else (scale, RING_W)
    if key not in _masters:
        _masters[key] = master(*key)
    img = _masters[key].copy()
    if rounded:
        mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, BIG - 1, BIG - 1], radius=CORNER * SUPER, fill=255)
        img.putalpha(mask)
    return img.resize((size, size), Image.LANCZOS)


def svg():
    hexes = lambda rgb: "#%02x%02x%02x" % tuple(rgb)
    a = math.radians(GAP)
    x, top, bottom = CENTRE + RING_R * math.cos(a), CENTRE - RING_R * math.sin(a), CENTRE + RING_R * math.sin(a)
    head = "".join(("M" if i == 0 else "L") + "%g %g" % p for i, p in enumerate(HEAD)) + "Z"
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>'
        '<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{hexes(SKY_TOP)}"/><stop offset="1" stop-color="{hexes(SKY_BOTTOM)}"/></linearGradient>'
        f'<clipPath id="tile"><rect width="512" height="512" rx="{CORNER}"/></clipPath>'
        '<mask id="crescent"><rect width="512" height="512" fill="#000"/>'
        f'<circle cx="{MOON_DISC[0]}" cy="{MOON_DISC[1]}" r="{MOON_DISC[2]}" fill="#fff"/>'
        f'<circle cx="{MOON_BITE[0]}" cy="{MOON_BITE[1]}" r="{MOON_BITE[2]}" fill="#000"/></mask>'
        '<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">'
        f'<stop offset="0" stop-color="{hexes(GOLD_LIGHT)}"/><stop offset="1" stop-color="{hexes(GOLD_DEEP)}"/></linearGradient>'
        '<linearGradient id="ring" x1="1" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{hexes(RING_FAINT)}" stop-opacity="{RING_FAINT_OPACITY:g}"/><stop offset="1" stop-color="{hexes(RING)}"/></linearGradient>'
        '</defs><g clip-path="url(#tile)"><rect width="512" height="512" fill="url(#sky)"/>'
        f'<path d="M{x:.1f} {top:.1f}A{RING_R} {RING_R} 0 1 0 {x:.1f} {bottom:.1f}" fill="none" stroke="url(#ring)" stroke-width="{RING_W}" stroke-linecap="round"/>'
        f'<path d="{head}" fill="{hexes(RING)}" stroke="{hexes(RING)}" stroke-width="{HEAD_EDGE}" stroke-linejoin="round"/>'
        '<rect width="512" height="512" fill="url(#gold)" mask="url(#crescent)"/></g></svg>\n'
    )


def png(img):
    out = io.BytesIO()
    img.save(out, "PNG", optimize=True)
    return out.getvalue()


def ico(sizes):
    """An .ico file is a small directory followed by the pictures, each one stored as a PNG."""
    pngs = [png(icon(s, rounded=True)) for s in sizes]
    head = struct.pack("<HHH", 0, 1, len(sizes))
    offset = 6 + 16 * len(sizes)
    entries = b""
    for s, data in zip(sizes, pngs):
        entries += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
    return head + entries + b"".join(pngs)


def main():
    WEB.mkdir(parents=True, exist_ok=True)
    WIN.mkdir(parents=True, exist_ok=True)
    (WEB / "icon.svg").write_text(svg(), encoding="utf-8")
    icon(180, rounded=False).convert("RGB").save(WEB / "apple-touch-icon.png", optimize=True)
    icon(192, rounded=True).save(WEB / "icon-192.png", optimize=True)
    icon(512, rounded=True).save(WEB / "icon-512.png", optimize=True)
    icon(512, rounded=False, scale=0.8).convert("RGB").save(WEB / "icon-maskable-512.png", optimize=True)
    (WIN / "app.ico").write_bytes(ico([16, 24, 32, 48, 64, 128, 256]))
    (WIN / "app-256.png").write_bytes(png(icon(256, rounded=True)))
    for f in sorted(WEB.iterdir()) + [WIN / "app.ico", WIN / "app-256.png"]:
        print(f.relative_to(ROOT), f.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
