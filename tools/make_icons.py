#!/usr/bin/env python3
"""Draws the Windows app's icons from the moon the Plasma widget draws (Icons.moon in
package/contents/ui/components/Icons.js), so every version shows the same moon.

1. windows/icons/tray-<state>.png   the Windows tray moon in each colour the panel moon takes: gold before
                                    bedtime (calm), green to red by hours of sleep left (sleep1 to sleep8), mint
                                    in the morning (go), grey on a night off (off), and the alert red (alert).
2. windows/icons/app.ico            the Windows program's icon: the gold moon on the card's blue, 16 to 256 pixels.
3. windows/icons/app-256.png        the same, as a picture.

The results are committed, so building needs none of this. Run it again after changing the moon or its
colours:  python3 tools/make_icons.py   (needs: pip install PySide6-Essentials)
"""
import os, re, struct, subprocess, sys
os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
from PySide6.QtCore import QBuffer, QByteArray, QIODevice, QRectF, Qt
from PySide6.QtGui import QColor, QGuiApplication, QImage, QLinearGradient, QPainter, QPainterPath
from PySide6.QtSvg import QSvgRenderer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "windows", "icons")
app = QGuiApplication(sys.argv)

icons = open(os.path.join(ROOT, "package/contents/ui/components/Icons.js")).read()
MOON = re.search(r'var moon = "([^"]+)"', icons).group(1)

# The sleep colours come from the shared logic itself, lightened the way the panel lightens them.
looks = subprocess.run(["node", "-e", """
const fs = require('fs'); const src = fs.readFileSync(process.argv[1], 'utf8').replace('.pragma library', '');
const TL = new Function(src + '; return { SLEEP_LOOK };')();
console.log(JSON.stringify(Object.fromEntries(Object.entries(TL.SLEEP_LOOK).map(([h, l]) => [h, l.color]))));
""", os.path.join(ROOT, "package/contents/code/timeline.js")], capture_output=True, text=True, check=True).stdout
import json
SLEEP = json.loads(looks)

COLORS = {"calm": "#f5d97a", "go": "#6ee7b7", "off": "#9aa0a6", "alert": "#ff6b6b"}
for hours, color in SLEEP.items():
    COLORS["sleep" + hours] = QColor(color).lighter(130).name()

def moon(size, color, outline):
    """The moon alone on a clear background. outline: a thin dark edge so it reads on a light taskbar too."""
    stroke = '<path d="%s" fill="none" stroke="#000000" stroke-opacity="0.75" stroke-width="2.6" stroke-linejoin="round"/>' % MOON if outline else ""
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="1.5 1.5 21 21">%s<path d="%s" fill="%s"/></svg>'
           % (stroke, MOON, color))
    img = QImage(size, size, QImage.Format_ARGB32_Premultiplied); img.fill(Qt.transparent)
    p = QPainter(img); p.setRenderHint(QPainter.Antialiasing)
    QSvgRenderer(QByteArray(svg.encode())).render(p, QRectF(0, 0, size, size)); p.end()
    return img

def app_icon(size, bleed=False):
    """The gold moon on the card's blue: a rounded square, or with bleed, the whole square filled."""
    img = QImage(size, size, QImage.Format_ARGB32_Premultiplied); img.fill(Qt.transparent)
    p = QPainter(img); p.setRenderHint(QPainter.Antialiasing)
    r = QRectF(0, 0, size, size) if bleed else QRectF(size * 0.03, size * 0.03, size * 0.94, size * 0.94)
    g = QLinearGradient(0, r.top(), 0, r.bottom())
    g.setColorAt(0, QColor.fromHslF(232 / 360, 0.64, 0.46)); g.setColorAt(1, QColor.fromHslF(232 / 360, 0.60, 0.22))
    path = QPainterPath()
    if bleed: path.addRect(r)
    else: path.addRoundedRect(r, size * 0.22, size * 0.22)
    p.fillPath(path, g)
    scale = 0.52 if bleed else 0.7
    m = moon(int(size * scale), "#f5d97a", False)
    p.drawImage(int(size * (1 - scale) / 2), int(size * (1 - scale) / 2 - size * 0.02), m); p.end()
    return img

def png_bytes(img):
    data = QByteArray(); buf = QBuffer(data); buf.open(QIODevice.WriteOnly); img.save(buf, "PNG")
    return bytes(data)

def put(name, data):
    path = os.path.join(OUT, name)
    if os.path.exists(path) and open(path, "rb").read() == data: return
    open(path, "wb").write(data); print("made", os.path.relpath(path, ROOT))

os.makedirs(OUT, exist_ok=True)
for state, color in sorted(COLORS.items()):
    put("tray-%s.png" % state, png_bytes(moon(64, color, True)))

# An .ico file is a small directory followed by the pictures, each one stored as a PNG.
sizes = [16, 24, 32, 48, 64, 128, 256]
pngs = [png_bytes(app_icon(s)) for s in sizes]
head = struct.pack("<HHH", 0, 1, len(sizes))
offset = 6 + 16 * len(sizes)
entries = b""
for s, data in zip(sizes, pngs):
    entries += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(data), offset)
    offset += len(data)
put("app.ico", head + entries + b"".join(pngs))
put("app-256.png", pngs[-1])
