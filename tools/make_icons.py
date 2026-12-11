#!/usr/bin/env python3
"""Draws the Windows tray's moons from the moon the Plasma widget draws (Icons.moon in
package/contents/ui/components/Icons.js), so every version shows the same moon.

windows/icons/tray-<state>.png   the Windows tray moon in each colour the panel moon takes: gold before
                                 bedtime (calm), green to red by hours of sleep left (sleep1 to sleep8), mint
                                 in the morning (go), grey on a night off (off), and the alert red (alert).

The program's own icon (app.ico and app-256.png) is the app icon, which tools/make_web_icons.py draws with
the web icons, so every version shows the same one.

The results are committed, so building needs none of this. Run it again after changing the moon or its
colours:  python3 tools/make_icons.py   (needs: pip install PySide6-Essentials)
"""
import os, re, subprocess, sys
os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
from PySide6.QtCore import QBuffer, QByteArray, QIODevice, QRectF, Qt
from PySide6.QtGui import QColor, QGuiApplication, QImage, QPainter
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
