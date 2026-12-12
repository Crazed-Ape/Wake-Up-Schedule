"""Loads the real widget with stand-in Plasma modules (tests/stubs), drives it, and saves pictures.

Run from the project folder:  python3 tests/render.py OUTDIR
It copies the package to a temp folder first and drops the lines of main.qml marked "plasma-only",
which need the real Plasma. Everything else is the shipped code. Needs: pip install PySide6-Essentials
"""
import glob, json, os, shutil, sys, tempfile
os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
os.environ.setdefault("QT_QUICK_BACKEND", "software")
os.environ["QML_XHR_ALLOW_FILE_READ"] = "1"
import subprocess
from PySide6.QtCore import QUrl, QObject, QMetaObject, QPointF, Qt, Slot
from PySide6.QtGui import QColor, QGuiApplication, QImage, QPainter
from PySide6.QtQml import QQmlExpression
from PySide6.QtQuick import QQuickView
from PySide6.QtTest import QTest

here = os.path.dirname(os.path.abspath(__file__))
out = sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp()
os.makedirs(out, exist_ok=True)
work = tempfile.mkdtemp()
shutil.copytree(os.path.join(here, "..", "package"), os.path.join(work, "package"))
main = os.path.join(work, "package", "contents", "ui", "main.qml")
kept = [l for l in open(main).read().splitlines() if "// plasma-only" not in l]
open(main, "w").write("\n".join(kept) + "\n")

# A throwaway home folder, a clone of the repo in it, and a stand-in kpackagetool6 that copies
# the package into place, so the widget's own clone.sh can be run for real.
home = os.path.join(work, "home"); clone = os.path.join(home, "Wake-Up-Schedule")
installed = os.path.join(home, ".local", "share", "plasma", "plasmoids", "io.github.crazedape.wakeup")
record = os.path.join(home, ".config", "wake-up-schedule", "clone-path")
os.makedirs(os.path.join(work, "bin")); os.makedirs(os.path.dirname(record)); os.makedirs(os.path.dirname(installed))
shutil.copytree(os.path.join(here, "..", "package"), os.path.join(clone, "package"))
shutil.copytree(os.path.join(here, "..", "package"), installed)
tool = os.path.join(work, "bin", "kpackagetool6")
open(tool, "w").write('#!/bin/sh\nfor a in "$@"; do last="$a"; done\nrm -rf "%s" && cp -r "$last" "%s"\n' % (installed, installed)); os.chmod(tool, 0o755)

# A stand-in curl for the calendar download: it "downloads" https://example.invalid/NAME from
# work/feeds/NAME, and fails (as curl -f does) for anything not there.
feeds = os.path.join(work, "feeds"); os.makedirs(feeds)
fake_curl = os.path.join(work, "bin", "curl")
open(fake_curl, "w").write('#!/bin/sh\nout=""; url=""\nwhile [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2;; --max-time) shift 2;; -*) shift;; *) url="$1"; shift;; esac; done\n'
                           '[ -f "%s/${url##*/}" ] || exit 22\ncp "%s/${url##*/}" "$out"\n' % (feeds, feeds)); os.chmod(fake_curl, 0o755)
calendar_cache = os.path.join(home, ".cache", "wake-up-schedule")

class FakeShell(QObject):
    real_calendar = False   # set to run the calendar download for real, with the stand-in curl
    calendar_runs = 0
    @Slot(str, result="QVariant")
    def run(self, command):
        if "wakeup-calendar" in command: self.calendar_runs += 1
        if "clone.sh" not in command and not (self.real_calendar and "wakeup-calendar" in command):
            return {"code": 0, "out": "installed"}
        env = {"HOME": home, "PATH": os.path.join(work, "bin") + ":" + os.environ["PATH"]}
        r = subprocess.run(command, shell=True, env=env, capture_output=True, text=True)
        return {"code": r.returncode, "out": r.stdout}

app = QGuiApplication(sys.argv)
warnings, failures = [], []
view = QQuickView()
shell = FakeShell(); view.rootContext().setContextProperty("fakeShell", shell)
view.engine().addImportPath(os.path.join(here, "stubs"))
view.engine().warnings.connect(lambda ws: warnings.extend(w.toString() for w in ws))
view.setColor("#3a4046")
view.setSource(QUrl.fromLocalFile(main))
if view.status() != QQuickView.Ready:
    print("\n".join(e.toString() for e in view.errors())); sys.exit(1)
root = view.rootObject()
view.resize(440, 1010); root.setWidth(440); root.setHeight(1010)
view.show()

def wait(ms=250):
    # Animations here only advance when a frame is drawn, so keep drawing while waiting.
    for _ in range(max(1, ms // 25)):
        view.grabWindow(); QTest.qWait(25)
def shot(name):
    wait(350); view.grabWindow().save(os.path.join(out, name + ".png")); print("shot", name)
def find(name):
    queue, steps = [root], 0
    while queue and steps < 20000:
        o = queue.pop(0); steps += 1
        if o.metaObject().className().startswith(name) or (name.startswith("has:") and o.metaObject().indexOfProperty(name[4:]) >= 0): return o
        queue += o.childItems() if hasattr(o, "childItems") else o.children()
    raise SystemExit("no " + name)
def js(obj, expr):
    e = QQmlExpression(view.engine().contextForObject(obj), obj, expr)
    v = e.evaluate()
    if e.hasError(): failures.append("JS ERROR %s: %s" % (expr, e.error().toString()))
    return v[0] if isinstance(v, tuple) else v
def check(what, got, want):
    ok = got == want
    print(("ok   " if ok else "FAIL ") + what + ("" if ok else "  got %r, wanted %r" % (got, want)))
    if not ok: failures.append(what)

def find_all(test):
    out, queue, steps = [], [root], 0
    while queue and steps < 40000:
        o = queue.pop(0); steps += 1
        try:
            if test(o): out.append(o)
        except Exception: pass
        queue += o.childItems() if hasattr(o, "childItems") else o.children()
    return out
def has(o, name): return o.metaObject().indexOfProperty(name) >= 0
def bubbles():
    # tooltips lift themselves to the window's own top item, so look from there
    out, queue = [], [view.contentItem()]
    while queue:
        o = queue.pop(0)
        if o.property("z") == 10000 and o.property("opacity") > 0.9: out.append(o)
        queue += o.childItems()
    return out
def click(item, fx=0.5, fy=0.5):
    p = item.mapToScene(QPointF(item.width() * fx, item.height() * fy)).toPoint()
    QTest.mouseClick(view, Qt.LeftButton, Qt.NoModifier, p); wait(60)
def type_keys(text):
    for ch in text: QTest.keyClick(view, ch)
    wait(60)
def key(k, mod=Qt.NoModifier): QTest.keyClick(view, k, mod); wait(60)

store, updater = find("Store"), find("Updater")
S = lambda e: js(store, e)
U = lambda e: js(updater, e)
R = lambda e: js(root, e)
def at(h, m): S("fixedNow = %d" % (h * 60 + m)); S("readClock()")
steps = lambda: [s["before"] for s in json.loads(S("JSON.stringify(stepArray())"))]

# ---- opening in its own window ----
check("closed at start", R("open"), False)
R("toggle()"); wait(1600)
check("open after a click", R("open"), True)
popup = find("Dialog")
check("window asked for focus", popup.property("activations") >= 1, True)
card = find("has:shadowRoom")
card.setProperty("screenHeight", 1400); wait(100)   # a screen like the real one; the layout tests below shrink it
at(14, 0); shot("1_plan_afternoon")
at(23, 0); shot("2_late_11pm")
at(6, 30); shot("3_routine_630am")

# ---- editing ----
at(14, 0); S("select(2)"); shot("4_editing_step")
check("nudge with ripple", (S("nudgeStep(2, -10)"), steps()), (True, [110, 80, 50, 30]))
check("limit refuses", S("nudgeStep(2, 500)"), False); S("moveStepTo(2, 50)")
S("setRipple(false)"); check("moves alone", (S("nudgeStep(2, -5)"), steps()), (True, [110, 80, 55, 30])); S("setRipple(true)")
S("removeStep(1)"); check("removed", steps(), [110, 55, 30]); shot("5_undo_toast")
S("undo()"); check("undo brings it back", steps(), [110, 80, 55, 30])
S("resetSchedule()"); check("reset", steps(), [100, 70, 40, 30]); S("undo()"); check("undo of reset", steps(), [110, 80, 55, 30])
S("resetSchedule()"); S("undoState = null")

# ---- event time and recents ----
S("toggleEventEditor()"); S("setEvent(300)"); S("toggleEventEditor()"); S("toggleEventEditor()"); S("setEvent(540)")
check("recents", json.loads(S("JSON.stringify(otherRecentEvents)")), [300])
shot("6_event_editor_recents")
S("setEvent(450)"); S("clearSelection()")

# ---- colours ----
S("pickingColor = true"); shot("7_colours_open")
S("addCustomColor()"); S("tuneCustomColor('h', 320)"); S("tuneCustomColor('s', 55)"); S("tuneCustomColor('l', 30)")
check("custom colour", json.loads(S("JSON.stringify(customColors)")), [{"h": 320, "s": 55, "l": 30}])
check("limits hold", (S("tuneCustomColor('l', 99)"), json.loads(S("JSON.stringify(customColors)"))[0]["l"])[1], 48)
S("tuneCustomColor('l', 30)"); shot("8_custom_colour")
S("addCustomColor()"); S("tuneCustomColor('h', 180)"); S("removeCustomColor()")
check("remove falls back to the neighbour", (S("paletteIndex"), S("customColors.length")), (6, 1))
S("pickingColor = false")

# ---- backgrounds ----
cfgv = lambda k: js(root, "cfg." + k)
gpu = R("GraphicsInfo.api") != 0 and find("has:usingShader").property("usingShader")
print("backgrounds drawn with shaders:", bool(gpu))
check("background drawer closed at start", S("pickingBackground"), False)
bgButton = find_all(lambda o: has(o, "iconPath") and str(o.property("tip")).startswith("Background"))[0]
click(bgButton); wait(400)
check("the sparkle button opens the backgrounds", S("pickingBackground"), True)
S("pickingColor = true"); wait(300)
check("colours and backgrounds open together", (S("pickingColor"), S("pickingBackground")), (True, True))
shot("28_backgrounds_and_colours")
S("pickingColor = false"); wait(300)
tiles = {str(o.property("info").toVariant()["id"]) if hasattr(o.property("info"), "toVariant") else str(o.property("info")["id"]): o
         for o in find_all(lambda o: has(o, "isOff") and has(o, "info"))}
kinds = [k for k in tiles if k and k != "stars"] + ["stars"]
check("a tile for every background, and Off", len(tiles), 24)
for kind in kinds:
    click(tiles[kind]); wait(500 if gpu else 150)
    check("tile picks " + kind, cfgv("background"), kind)
    if kind != "stars": shot("29_background_" + kind)
click(tiles[""]); check("the Off tile turns it off", cfgv("showStars"), False)
click(tiles["lava"]); check("picking one turns it back on", (cfgv("showStars"), cfgv("background")), (True, "lava"))
sliders = {o.property("label"): o for o in find_all(lambda o: has(o, "centered") and has(o, "resetTo"))}
flow = sliders["Flow"]
click(flow, 0.62, 0.5); f1 = cfgv("backgroundFlow")
check("clicking right of the middle flows down", f1 > 0, True)
click(flow, 0.36, 0.5); check("left of the middle flows up", cfgv("backgroundFlow") < 0, True)
QTest.mouseDClick(view, Qt.LeftButton, Qt.NoModifier, flow.mapToScene(QPointF(flow.width() * 0.6, 11)).toPoint()); wait(80)
check("double-click: still", cfgv("backgroundFlow"), 0)
wait(700)   # so the next click isn't taken as part of a double-click
click(flow, 0.62, 0.5)
check("the slider takes the keys once clicked", flow.property("activeFocus"), True)
f1 = cfgv("backgroundFlow")
for _ in range(3): key(Qt.Key_Right)
check("arrow keys step it once clicked", cfgv("backgroundFlow"), f1 + 3)
dial = find("has:ringR")
click(dial, 0.5, 0.95); check("the dial's bottom is 0 degrees", cfgv("backgroundAngle"), 0)
click(dial, 0.05, 0.5); check("its left is 90 degrees (clockwise from straight down)", cfgv("backgroundAngle"), 90)
click(dial, 0.5, 0.05); check("its top is 180", cfgv("backgroundAngle"), 180)
key(Qt.Key_Left); check("keys turn it a degree", cfgv("backgroundAngle"), 179)
QTest.mouseDClick(view, Qt.LeftButton, Qt.NoModifier, dial.mapToScene(QPointF(dial.width() * 0.5, dial.height() * 0.95)).toPoint()); wait(80)
check("double-click: back to 0", cfgv("backgroundAngle"), 0)
wait(700)
click(dial, 0.95, 0.5); check("right is 270", cfgv("backgroundAngle"), 270)
anim = sliders["Animation"]
click(anim, 88 / anim.width(), 0.5); check("Animation at the far left pauses the effect", cfgv("backgroundMotion"), 0)
QTest.mouseDClick(view, Qt.LeftButton, Qt.NoModifier, anim.mapToScene(QPointF(anim.width() * 0.6, 11)).toPoint()); wait(80)
check("double-click: normal pace", cfgv("backgroundMotion"), 50)
wait(700)
back = find("has:usingShader")
if gpu:
    p0, x0 = back.property("phase"), back.property("travelX")
    wait(600)
    check("the effect plays while the card shows", back.property("phase") > p0, True)
    check("and it drifts the way Flow and Angle point (right, at 270)", back.property("travelX") > x0, True)
shot("30_lava_moving")
key(Qt.Key_Escape); check("Escape puts the drawer away", S("pickingBackground"), False)

# ---- the text over a background: a soft panel behind each block, and a glow round the letters ----
K = lambda e: js(card, e)
def contrast(a, b):
    def lum(h):
        c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        c = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    hi, lo = sorted((lum(a), lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)
small = lambda: [K("String(theme.%s)" % k) for k in ("caption", "dim", "period", "accentSoft")]
check("a panel behind the title, the event time, the steps and the version", len(find_all(lambda o: o.metaObject().className().startswith("TextBed"))), 4)
R("cfg.starStrength = 35"); wait(100)
check("the panels are faint at the usual Strength", round(K("bedStrength"), 2), 0.3)
R("cfg.starStrength = 100"); wait(100)
check("and nearly solid at full Strength", round(K("bedStrength"), 2), 0.85)
check("the glow is on wherever shaders run", K("glowOn"), bool(gpu))
shot("31_text_over_full_strength")
R("cfg.showStars = false"); wait(100)
check("with no background: no panels and no glow", (K("bedStrength"), K("glowOn")), (0, False))
check("and the small print isn't lifted", K("theme.printFloor"), 0)
worst_plain, was = 99, S("paletteIndex")
for i in range(6):
    S("setPalette(%d)" % i); wait(50)
    for back_colour in (K("String(theme.cardBg)"), K("String(theme.lift(theme.cardBg, 1.18))"), K("String(theme.bannerBase)")):
        worst_plain = min([worst_plain] + [contrast(t, back_colour) for t in small()])
check("with no background, the small print and soft accent read at 4.5:1 or better on every preset and the sleep panel", worst_plain >= 4.5, True)
R("cfg.showStars = true; cfg.starStrength = 35"); wait(100)
check("over a moving background the small print is lifted to the captions' luminance", K("theme.printFloor"), 0.5)
worst = 99
for i in range(6):
    S("setPalette(%d)" % i); wait(50)
    for back_colour in (K("String(theme.cardBg)"), K("String(theme.lift(theme.cardBg, 1.18))"), K("String(theme.bed)"), K("String(theme.bannerBase)")):
        worst = min([worst] + [contrast(t, back_colour) for t in small()])
check("the small print reads at 4.5:1 or better on every preset card colour and on the panels", worst >= 4.5, True)
S("setPalette(%d)" % was); wait(50)
R("cfg.background = 'stars'; cfg.backgroundFlow = 0; cfg.backgroundAngle = 0"); wait(200)

# ---- a colour's tooltip must be on top of the sliders under it ----
S("pickingColor = true"); S("setPalette(6)"); wait(300)
tips = find_all(lambda o: has(o, "shown") and has(o, "up") and o.property("text") == "orange")
tips[0].setProperty("shown", True); wait(900)
lifted = bubbles()
check("the tooltip is lifted to the top of the window", len(lifted) >= 1 and lifted[0].parentItem() == view.contentItem(), True)
shot("22_tooltip_over_sliders")
tips[0].setProperty("shown", False); S("pickingColor = false"); wait(300)

# ---- tooltips sit above what they belong to, clear of the pointer ----
saveBtn = find_all(lambda o: has(o, "iconPath") and o.property("tip") == "Save as a picture")[0]
rowTip = find_all(lambda o: has(o, "pointerClearance") and o.property("text") == "Remove this step")[0]
for t, owner in ((rowTip, rowTip.property("target")),):
    t.setProperty("shown", True); wait(900)
    b = bubbles()[0]
    top = owner.mapToScene(QPointF(0, 0)).y()
    check("a tooltip shows above its item", b.mapToScene(QPointF(0, 0)).y() + b.height() <= top, True)
    t.setProperty("shown", False); wait(300)
titleTip = find_all(lambda o: has(o, "pointerClearance") and o.property("text") == "Keep open")[0]
titleTip.setProperty("shown", True); wait(900)
b = bubbles()[0]
own = titleTip.property("target"); bottom = own.mapToScene(QPointF(0, own.height())).y()
top_ = own.mapToScene(QPointF(0, 0)).y(); by = b.mapToScene(QPointF(0, 0)).y()
check("title-bar tooltip is either above the button or below the pointer", by + b.height() <= top_ or by >= bottom + 20, True)
S("cfg.cardShadow = 0"); S("cfg.cardGlow = 0"); popup.setProperty("y", 0); wait(300)   # card at the window's very top, as in Plasma with no shadow
titleTip.setProperty("shown", False); wait(200); titleTip.setProperty("shown", True); wait(900)
b = bubbles()[0]; bottom = own.mapToScene(QPointF(0, own.height())).y()
check("with no room above, it goes below, clear of the pointer", b.mapToScene(QPointF(0, 0)).y() >= bottom + 20, True)
shot("25_tooltip_below_title_button")
titleTip.setProperty("shown", False); S("cfg.cardShadow = 60"); S("cfg.cardGlow = 50"); popup.setProperty("y", 60); wait(300)

# ---- a night off ----
S("fixedDay = 0"); S("fixedDate = 100"); at(14, 0)          # Sunday 2 PM; the 7:30 AM event is Monday
check("a normal night", (S("nightOff"), S("night.weekday")), (False, 1))
S("toggleNight()"); wait(200)
check("the switch takes this night off", (S("nightOff"), S("headline.full"), S("liveSleep")), (True, "Night off", False))
shot("27_night_off")
at(23, 0); check("still off at 11 PM, and not live", (S("nightOff"), S("liveSleep")), (True, False))
check("the panel says Off", root.property("compactItem").property("kind"), "row")
S("fixedDay = 1"); S("fixedDate = 101"); at(7, 40)          # Monday 7:40 AM: the next event is Tuesday's
check("it ends by itself once that event has passed", S("nightOff"), False)
S("toggleOffDay(2)"); check("Tuesdays always off", S("nightOff"), True)
S("toggleNight()"); check("but this Tuesday back on", (S("nightOff"), json.loads(S("JSON.stringify(nightOverride)"))), (False, {"day": 102, "off": False}))
S("saveNow()"); S("load()"); S("readClock()")
check("both survive a save and reload", (S("nightOff"), json.loads(S("JSON.stringify(offDays)"))), (False, [2]))
S("toggleNight()"); check("flipping back leaves nothing stored", S("nightOverride"), None)
S("toggleOffDay(2)"); S("fixedDay = -1"); S("fixedDate = -1"); at(14, 0); S("saveNow()")
check("back to normal", S("nightOff"), False)

# ---- the restart button asks first ----
restart = find_all(lambda o: has(o, "iconPath") and o.property("tip") == "Restart the Plasma shell")[0]
U("lastCommand = ''")
QMetaObject.invokeMethod(restart, "clicked"); wait(300)
check("one click only asks", U("lastCommand"), "")
shot("26_restart_asks")
act = find_all(lambda o: has(o, "action") and o.metaObject().indexOfMethod("dismiss()") >= 0)[0]
js(act, "action()"); wait(200)
check("confirming restarts the shell", U("lastCommand"), "systemctl --user restart plasma-plasmashell.service")
js(act, "dismiss()")

# ---- look sliders ----
S("cfg.cardShadow = 100"); S("cfg.cardGlow = 100"); S("cfg.cardShadowSize = 44"); S("cfg.lighting = 150"); at(14, 0); shot("23_look_strong")
check("a bigger shadow makes more room round the card", card.property("implicitWidth"), 380 + 88)
S("cfg.cardShadow = 0"); S("cfg.cardGlow = 0"); S("cfg.lighting = 0"); shot("24_look_flat")
check("no shadow and no glow: no room needed", card.property("implicitWidth"), 380)
S("cfg.cardShadow = 60"); S("cfg.cardGlow = 50"); S("cfg.cardShadowSize = 26"); S("cfg.lighting = 60"); wait(200)

# ---- the card's size: fitting itself, and set by hand ----
C = lambda expr: js(card, expr)
check("fits itself: one column on a tall screen", (C("wantedWidth"), C("twoColumns")), (380, False))
card.setProperty("screenHeight", 700); wait(300)
check("a short screen: two columns instead of scrolling", (C("wantedWidth"), C("twoColumns"), C("contentHeight < screenRoom")), (760, True, True))
vw = view.width(); view.setWidth(900); wait(400); shot("25_two_columns_fit")
card.setProperty("screenHeight", 1400); wait(300)
check("and back to one column", (C("wantedWidth"), C("twoColumns")), (380, False))
check("dragged widths snap out of the in-between", [C("snapWidth(%d)" % w) for w in (300, 400, 500, 600, 700, 2000)], [360, 400, 460, 680, 700, 1000])
C("resized(840, 600)"); wait(200)
check("a dragged corner sets the size by hand", (S("cfg.cardSize"), S("cfg.cardWidth"), S("cfg.cardHeight"), C("twoColumns"), C("implicitHeight") <= 600 + 2 * C("pad")), (1, 840, 600, True, True))
shot("26_two_columns_by_hand"); view.setWidth(vw)
S("cfg.cardWidth = 360"); wait(300); shot("27_narrowest_360")
S("cfg.cardWidth = 560"); wait(200)
check("an in-between width set in Settings snaps too", (C("wantedWidth"), C("twoColumns")), (460, False))
C("resized(-1, -1)"); wait(200)
check("double-click: fitting itself again", (S("cfg.cardSize"), C("wantedWidth")), (0, 380))
S("cfg.cardWidth = 380"); S("cfg.cardHeight = 860")

# ---- saving a picture must not move the card ----
S("select(1)"); wait(400)   # an editor is open: saving must leave that alone too
before = (card.property("implicitWidth"), card.property("implicitHeight"))
sizes = []
QMetaObject.invokeMethod(card, "saveImage")
for _ in range(12): wait(50); sizes.append((card.property("implicitWidth"), card.property("implicitHeight")))
wait(600)
check("card size never changed while saving", set(sizes), {before})
# Into Pictures, or the home folder where there's no Pictures folder (as in a bare test machine).
pics = glob.glob(os.path.expanduser("~/Pictures/wake-up-schedule-*.png")) + glob.glob(os.path.expanduser("~/wake-up-schedule-*.png"))
check("picture written", len(pics), 1)
check("selection untouched by saving", S("selectedIndex"), 1); S("clearSelection()")
for p in pics: shutil.move(p, os.path.join(out, "9_exported.png"))
shot("9b_after_export_toast")

# ---- settings button, saving, outside reset ----
QMetaObject.invokeMethod(card, "settingsClicked")
check("settings button reaches Plasma", R("Plasmoid.configureClicks"), 1)
S("saveNow()")
saved = json.loads(S("cfg.schedules"))
check("saved", (json.loads(S("cfg.customColors")), saved[0]["color"], saved[0]["eventMin"], len(saved)), ([{"h": 320, "s": 55, "l": 30}], 6, 450, 1))
other = json.dumps([{"title": "From elsewhere", "eventMin": 600, "steps": [{"label": "Only", "before": 45}]}])
S("cfg.schedules = '%s'" % other.replace("'", "\\'")); wait(200)
check("a change from outside is loaded", (steps(), S("title"), S("eventMin")), ([45], "From elsewhere", 600))
S("cfg.schedules = ''"); wait(200); check("emptied from outside: back to the built-in schedule", steps(), [100, 70, 40, 30])
S("resetSchedule()"); S("undoState = ''"); S("setPalette(4)"); S("saveNow()")

# ---- typing: the fields must leave what you type alone ----
title = find_all(lambda o: has(o, "maxLines") and o.property("maxLines") == 2)[0]
S("setTitle('Work')"); wait(100)
click(title, 0.5, 0.5); key(Qt.Key_End); type_keys(" day")
check("typing in the title", (title.property("text"), S("title")), ("Work day", "Work day"))
S("saveNow()"); S("readClock()"); wait(500)                      # a save and a clock tick land mid-typing
key(Qt.Key_Home); type_keys("My ")
check("title untouched by a save mid-typing, cursor where it was put", (title.property("text"), S("title")), ("My Work day", "My Work day"))
key(Qt.Key_Backspace); key(Qt.Key_Backspace); key(Qt.Key_Backspace)
check("deleting from the title", title.property("text"), "Work day")
key(Qt.Key_Return); wait(100)
check("Enter leaves the title", title.property("activeFocus"), False)
labels = [o for o in find_all(lambda o: has(o, "strong") and has(o, "maxLines"))]
bed = next(l for l in labels if l.property("text") == "Out of Bed")
click(bed); key(Qt.Key_End); type_keys("!")
check("typing in a row's name", S("steps.get(1).label"), "Out of Bed!")
key(Qt.Key_Backspace); key(Qt.Key_Escape)
S("select(1)"); wait(300)
field = find_all(lambda o: has(o, "typing") and has(o, "reading"))[0]
check("time field shows the time", field.property("text"), "6:20 AM")
click(field, 0.5, 0.5)
check("clicking the field selects nothing", field.property("selectedText"), "")
key(Qt.Key_A, Qt.ControlModifier); type_keys("61")
check("typed text is left as typed", (field.property("text"), field.property("typing")), ("61", True))
S("readClock()"); S("saveNow()"); wait(300)
check("still as typed after a tick and a save", field.property("text"), "61")
type_keys("5")
check("it says how it will be read", field.property("reading"), 375)
key(Qt.Key_Return); wait(150)
check("Enter sets the time", (S("stepClock(1)"), field.property("text")), (375, "6:15 AM"))
key(Qt.Key_A, Qt.ControlModifier); type_keys("banana"); key(Qt.Key_Return); wait(150)
check("nonsense is refused and the old time comes back", (S("stepClock(1)"), field.property("text")), (375, "6:15 AM"))
key(Qt.Key_A, Qt.ControlModifier); type_keys("7"); key(Qt.Key_Escape); wait(100)
check("Escape puts the old time back", (S("stepClock(1)"), field.property("typing")), (375, False))
check("the editor is still open", S("selectedIndex"), 1)
S("nudgeStep(1, 15)"); wait(100)
check("a button press shows in the field", field.property("text"), "6:30 AM")
check("buttons move by 30 and 15", (json.loads(S("JSON.stringify(rowSteps)")), json.loads(S("JSON.stringify(eventSteps)"))), ([30, 15], [30, 15]))
S("cfg.rowButtonSteps = 3"); check("and can be set back to 5 and 1", json.loads(S("JSON.stringify(rowSteps)")), [5, 1]); S("cfg.rowButtonSteps = 0")
S("clearSelection()"); S("setTitle('Pre-event Timeline')"); S("resetSchedule()"); S("undoState = ''")

# ---- schedules ----
S("setTitle('Opening shift')"); S("setEvent(300)"); S("setPalette(3)")
S("saveAsNew()")
check("a copy becomes the second schedule", (S("schedules.length"), S("activeIndex"), S("title"), S("eventMin")), (2, 1, "Opening shift 2", 300))
S("setTitle('Closing shift')"); S("setEvent(840)"); S("setPalette(0)"); S("setSleepHours(6)"); S("nudgeStep(3, -30)")
S("switchTo(0)")
check("the first is as it was left", (S("title"), S("eventMin"), S("paletteIndex"), S("sleepHours"), steps()), ("Opening shift", 300, 3, 8, [100, 70, 40, 30]))
S("cycle(1)")
check("and the second kept its own changes", (S("title"), S("eventMin"), S("paletteIndex"), S("sleepHours"), steps()), ("Closing shift", 840, 0, 6, [130, 100, 70, 60]))
S("managingSchedules = true"); at(14, 0); shot("14_schedules")
S("fixedDay = 0"); at(10, 0)                      # Sunday morning
S("toggleDay(0, 1)")                              # the first claims Monday
check("ticking a day doesn't switch on the spot", S("activeIndex"), 1)
at(11, 59); check("before noon: still planning for Sunday", S("activeIndex"), 1)
at(12, 0); check("at noon it switches to Monday's schedule", (S("activeIndex"), S("title")), (0, "Opening shift"))
S("switchTo(1)"); at(12, 30); check("switching back by hand sticks for the rest of the day", S("activeIndex"), 1)
S("toggleDay(1, 1)"); check("a day belongs to one schedule", json.loads(S("JSON.stringify(allSchedules().map(s => s.days))")), [[], [1]])
S("removeSchedule(1)"); check("removing the one showing falls back to its neighbour", (S("schedules.length"), S("title")), (1, "Opening shift"))
S("undo()"); check("undo brings the schedule back", (S("schedules.length"), S("activeIndex"), S("title")), (2, 1, "Closing shift"))
S("saveNow()"); S("load()"); wait(100)
check("both survive a save and reload", (S("schedules.length"), S("activeIndex"), S("title"), S("eventMin")), (2, 1, "Closing shift", 840))
S("managingSchedules = false"); S("fixedDay = -1")
S("cfg.schedules = ''"); S("cfg.title = 'From 1.1'"); S("cfg.eventMinutes = 500"); S("cfg.steps = '[{\"label\":\"Old\",\"before\":20}]'"); S("load()")
check("a version 1.1 schedule is carried over", (S("title"), S("eventMin"), steps(), S("schedules.length")), ("From 1.1", 500, [20], 1))
S("cfg.title = 'Pre-event Timeline'"); S("cfg.eventMinutes = 450"); S("cfg.steps = ''"); S("load()"); S("saveNow()")

# ---- the sleep panel going live ----
at(23, 0); wait(100)
check("11 PM, aiming for 8h: live", S("liveSleep"), True); shot("15_live_sleep_11pm")
S("setSleepHours(6)"); at(22, 30); check("10:30 PM, aiming for 6h: live, bedtime still ahead", (S("liveSleep"), S("status.phase")), (True, "plan")); shot("16_live_before_bedtime")
S("cfg.liveSleepMode = 2"); check("mode 2 waits for the bedtime", S("liveSleep"), False)
S("cfg.liveSleepMode = 0"); at(23, 55); check("mode 0 never goes live", S("liveSleep"), False)
S("cfg.liveSleepMode = 1"); at(5, 20); shot("17_live_30_minutes_left")
at(14, 0); check("2 PM: the plan", S("liveSleep"), False); S("setSleepHours(8)")

# ---- updates ----
# This copy's version, from metadata.json (the stand-in Plasmoid in tests/stubs must say the same), and one after it.
VER = json.load(open(os.path.join(here, "..", "package", "metadata.json")))["KPlugin"]["Version"]
NEXT = ".".join(VER.split(".")[:2] + [str(int(VER.split(".")[2]) + 1)])
fake = os.path.join(work, "remote.json")
check("version shown (tests/stubs/.../Plasmoid.qml matches metadata.json)", U("installed"), VER)
json.dump({"KPlugin": {"Version": VER}}, open(fake, "w"))
U("checkUrl = '%s'" % QUrl.fromLocalFile(fake).toString()); U("check()"); wait(400)
check("same version: current", U("state"), "current")
json.dump({"KPlugin": {"Version": "9.0.0"}}, open(fake, "w"))   # always newer than this copy
U("check()"); wait(400)
check("newer version: available", (U("state"), U("latest"), S("cfg.latestSeenVersion")), ("available", "9.0.0", "9.0.0"))
shot("10_update_available")
U("install()"); wait(400)
check("installed", U("state"), "updated")
check("ran the update script with the archive", "update.sh' 'https://github.com/Crazed-Ape/Wake-Up-Schedule/archive/refs/heads/main.tar.gz'" in U("lastCommand"), True)
shot("11_updated")
U("restartShell()"); wait(200)
check("restart command", U("lastCommand"), "systemctl --user restart plasma-plasmashell.service")
open(record, "w").write(clone + "\n"); U("state = 'idle'"); U("checkUrl = 'file:///nowhere/metadata.json'"); U("checkEverything()"); wait(500)
check("GitHub unreachable but the clone matches: says so", (U("state"), U("cloneState")), ("offline", "same")); shot("21_version_line_private_repo")
os.remove(record); U("checkClone()"); wait(300)
open(fake, "w").write("not json"); U("state = 'idle'"); U("check()"); wait(400)
check("bad answer: offline, nothing claimed", U("state"), "offline")
U("state = 'idle'"); U("latest = ''")

# ---- installing from your own clone ----
U("checkClone()"); wait(300)
check("no clone on record: nothing offered", (U("cloneState"), U("cloneReady")), ("none", False))
open(record, "w").write(clone + "\n")
U("checkClone()"); wait(300)
check("clone identical to the installed copy: nothing offered", (U("cloneState"), U("cloneVersion"), U("clonePath")), ("same", VER, clone))
meta = os.path.join(clone, "package", "metadata.json")
text = open(meta).read(); open(meta, "w").write(text.replace('"%s"' % VER, '"%s"' % NEXT))                           # as if a git pull brought a newer version
U("checkClone()"); wait(300)
check("after a pull: the clone is offered", (U("cloneState"), U("cloneVersion"), U("cloneReady")), ("differs", NEXT, True))
check("the panel icon shows the dot", root.property("compactItem").property("updateWaiting"), True)
shot("18_install_from_clone")
U("installFromClone()"); wait(400)
check("installed from the clone", (U("state"), U("installing"), U("cloneState")), ("updated", NEXT, "same"))
check("the installed copy now matches the clone", open(os.path.join(installed, "metadata.json")).read(), open(meta).read())
shot("19_installed_from_clone")
U("state = 'idle'"); U("checkClone()"); wait(300)
check("checked again: nothing more to install", (U("cloneState"), U("cloneReady")), ("same", False))
open(os.path.join(clone, "package", "contents", "ui", "Theme.qml"), "a").write("\n// a change without a new version number\n")
U("checkClone()"); wait(300)
check("a change with the same version number is still noticed", (U("cloneState"), U("cloneVersion")), ("differs", NEXT))
shutil.rmtree(clone); U("checkClone()"); wait(300)
check("clone folder gone: nothing offered, no error", (U("cloneState"), U("cloneReady")), ("missing", False))
os.remove(record); U("checkClone()"); wait(300); U("cloneState")

# ---- closing ----
S("select(1)"); R("toggle()"); wait(300)
check("closed", R("open"), False)
check("closing puts editing away", S("selectedIndex"), -1)

# ---- the panel icon, every layout at three times of night ----
compact = root.property("compactItem")
names = ["0 moon + words", "1 moon + time", "2 big moon behind time", "3 time only", "4 moon only", "5 bedtime over alarm", "6 time over countdown", "7 bed, alarm, event", "8 sleep meter"]
def layouts_sheet(name, sheet_bg, pen, panel_bg):
    sheet = QImage(1180, len(names) * 62 + 30, QImage.Format_RGB32); sheet.fill(sheet_bg)
    p = QPainter(sheet); p.setPen(pen); y = 24
    for i, t in enumerate(["", "2 PM (before bedtime)", "11 PM (past bedtime)", "6:30 AM (morning)", "thin panel, 2 PM"]): p.drawText([10, 190, 440, 690, 950][i], 15, t)
    for layout in range(9):
        S("cfg.panelStyle = %d" % layout); p.drawText(10, y + 30, names[layout])
        for col, (h, m, thick) in enumerate(((14, 0, 50), (23, 0, 50), (6, 30, 50), (14, 0, 28))):
            at(h, m); root.setProperty("panelThickness", thick); wait(150)
            w = int(compact.property("wantedLength")) + 2
            p.fillRect([190, 440, 690, 950][col] - 2, y, w + 4, thick, panel_bg)
            p.drawImage([190, 440, 690, 950][col], y, view.grabWindow().copy(0, 0, w, thick))
        y += 62
    p.end(); sheet.save(os.path.join(out, name + ".png")); print("shot", name)
layouts_sheet("12_panel_icon_layouts", 0x2a2e32, 0xffb0b6bd, 0xff1b1e20)
# Every colour the icon takes must read on the panel: 4.5 to 1 for its text, 3 to 1 for the moon (WCAG AA),
# before bedtime, past it, with little sleep left, in the morning, and in the red alert.
def ratio(a, b):
    def lum(c):
        ch = lambda v: v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
        return 0.2126 * ch(c.redF()) + 0.7152 * ch(c.greenF()) + 0.0722 * ch(c.blueF())
    x, y = sorted((lum(a), lum(b)), reverse=True); return (x + 0.05) / (y + 0.05)
def worst_contrast():
    panel = R("Kirigami.Theme.backgroundColor"); seen = []
    for h, m, alert in ((14, 0, 0), (23, 0, 0), (4, 0, 0), (6, 30, 0), (23, 0, 1)):
        S("cfg.panelAlert = %d" % alert); at(h, m); wait(50)
        seen.append((ratio(compact.property("tone"), panel), ratio(compact.property("moonColor"), panel)))
    S("cfg.panelAlert = 0"); at(14, 0)
    return round(min(t for t, _ in seen), 2) >= 4.5, round(min(m for _, m in seen), 2) >= 3
S("cfg.panelStyle = 1")
check("dark panel: the text and the moon read at every time of night", worst_contrast(), (True, True))
# The same on a light panel (Breeze): the desktop's dark text, on the light panel colour.
R("Kirigami.Theme.textColor = '#232629'"); R("Kirigami.Theme.backgroundColor = '#eff0f1'"); view.setColor("#eff0f1")
check("light panel: the text and the moon read at every time of night", worst_contrast(), (True, True))
at(14, 0); gold = compact.property("moonColor")
check("and the moon is a deeper gold there, not grey", (abs(gold.hslHueF() - QColor("#f5d97a").hslHueF()) < 0.02, gold.hslSaturationF() > 0.5), (True, True))
layouts_sheet("12b_panel_icon_layouts_light", 0xfcfcfc, 0xff4d4d4d, 0xffeff0f1)
R("Kirigami.Theme.textColor = '#fcfcfc'"); R("Kirigami.Theme.backgroundColor = '#31363b'"); view.setColor("#3a4046"); at(14, 0); root.setProperty("panelThickness", 50)
# ---- spacing settings: text never covers text, whatever the numbers ----
def boxes():
    # every visible piece of text in the panel icon, as (left, right, top, bottom) in window pixels
    out = []
    for t in find_all(lambda o: has(o, "besideMoon") and o.property("visible") and o.property("text") != ""):
        ok, node = True, t
        while node is not None and node is not compact:
            ok = ok and node.property("visible"); node = node.parentItem()
        if node is None or not ok: continue
        p = t.mapToScene(QPointF(0, 0)); out.append((p.x(), p.x() + t.width(), p.y(), p.y() + t.height(), t.property("text")))
    return out
def text_overlaps():
    b = boxes()
    return [(x[4], y[4]) for i, x in enumerate(b) for y in b[i + 1:] if x[0] < y[1] - 0.5 and y[0] < x[1] - 0.5 and x[2] < y[3] - 0.5 and y[2] < x[3] - 0.5]
root.setProperty("panelThickness", 50); bad = []
gaps = QImage(1180, 9 * 62 + 30, QImage.Format_RGB32); gaps.fill(0x2a2e32); p = QPainter(gaps); p.setPen(0xffb0b6bd); y = 24
settings = [(5, 4, 74, "default"), (-12, 4, 74, "moon to text -12"), (-40, 0, 74, "moon to text -40, text gap 0"), (16, 12, 50, "wide: 16 and 12, text mid-moon"), (0, 4, 110, "text below the moon's edge")]
for i, s_ in enumerate(settings): p.drawText(190 + i * 200, 15, s_[3])
for layout in range(9):
    S("cfg.panelStyle = %d" % layout); p.drawText(10, y + 30, names[layout])
    for i, (gap, tgap, onmoon, label) in enumerate(settings):
        S("cfg.panelGap = %d" % gap); S("cfg.panelTextGap = %d" % tgap); S("cfg.panelTextOnMoon = %d" % onmoon)
        for (h, m) in ((14, 0), (23, 0), (6, 30)):
            at(h, m); wait(60)
            if text_overlaps(): bad.append((layout, label, h, text_overlaps()))
        at(23, 0); wait(120)
        w = int(compact.property("wantedLength")) + 2
        p.fillRect(190 + i * 200 - 2, y, w + 4, 50, 0xff1b1e20); p.drawImage(190 + i * 200, y, view.grabWindow().copy(0, 0, w, 50))
    y += 62
p.end(); gaps.save(os.path.join(out, "20_panel_spacing.png")); print("shot 20_panel_spacing")
check("no text covers other text in any layout at any spacing", bad, [])
S("cfg.panelGap = 5"); S("cfg.panelTextGap = 4"); S("cfg.panelTextOnMoon = 74")
check("times spell out AM and PM", (S("headline.bed"), S("headline.alarm"), S("headline.event")), ("9:50 PM", "5:50 AM", "7:30 AM"))
root.setProperty("panelThickness", 50); S("cfg.panelStyle = 1"); at(14, 0)
check("middle-click setting is passed through", compact.property("middleClickSwitches"), True)

# ---- following a calendar ----
import datetime
feed = find("CalendarFeed")
F = lambda e: js(feed, e)
at(1, 41)
day = datetime.date(1970, 1, 1) + datetime.timedelta(days=int(S("todayNumber")))
stamp = lambda d, h, m: "%04d%02d%02dT%02d%02d00" % (d.year, d.month, d.day, h, m)
ics = "BEGIN:VCALENDAR\\nBEGIN:VEVENT\\nUID:1\\nSUMMARY:Dentist\\nDTSTART:%s\\nEND:VEVENT\\nBEGIN:VEVENT\\nUID:2\\nSUMMARY:Shift\\nDTSTART:%s\\nEND:VEVENT\\nEND:VCALENDAR" % (stamp(day, 9, 0), stamp(day, 12, 30))
S("cfg.calendarFollow = true"); S("cfg.calendarUrl = 'https://example.invalid/basic.ics'"); wait(100)
F("take('WUS-OK\\n" + ics + "')"); wait(100)
check("the calendar's next event sets the time", (S("liveEventMin"), S("liveEventLabel"), S("fromCalendar"), S("eventMin")), (540, "Dentist", True, 450))
S("cfg.calendarMatch = 'shift'"); wait(50)
check("only events named Shift", (S("liveEventMin"), S("liveEventLabel"), S("headline.alarm")), (750, "Shift", "10:50 AM"))
S("cfg.calendarEarly = 15"); wait(50)
check("be there 15 minutes early", S("liveEventMin"), 735)
S("cfg.calendarEarly = 0"); S("cfg.calendarUseTitle = false"); wait(50)
check("keep my own event name", S("liveEventLabel"), S("eventLabel"))
S("cfg.calendarUseTitle = true"); S("cfg.calendarLookahead = 6"); wait(50)
check("nothing within 6 hours: my own time", (S("fromCalendar"), S("liveEventMin"), S("nightOff")), (False, 450, False))
S("cfg.calendarMissing = 1"); wait(50)
check("or a night off, if set", S("nightOff"), True)
F("take('WUS-FAIL\\n')"); wait(50)
check("a failed read keeps the events and says so", (len(json.loads(F("JSON.stringify(events)"))), F("problem") != ""), (2, True))
R("toggle()"); wait(600); S("cfg.calendarLookahead = 24"); S("cfg.calendarMissing = 0"); wait(100)
shot("14_calendar_followed"); R("toggle()")
# the list of upcoming events, and a schedule picked by the event's title
check("upcoming: none after the followed Shift today", [e["title"] for e in json.loads(S("JSON.stringify(upcomingEvents)"))], [])
S("cfg.calendarUpcomingAll = true"); wait(50)
check("every event, when asked", [e["title"] for e in json.loads(S("JSON.stringify(upcomingEvents)"))], ["Dentist"])
S("cfg.calendarUpcoming = 0"); wait(50); check("none when set to 0", S("upcomingEvents.length"), 0)
S("cfg.calendarUpcoming = 3"); S("cfg.calendarUpcomingAll = false")
S("saveAsNew()"); S("setTitle('Work')"); S("switchTo(0)"); wait(50)
S("cfg.calendarSwitch = true"); S("cfg.calendarScheduleMap = 'shift = work'"); S("lastCalendarKey = ''"); S("readClock()"); wait(50)
check("the Shift event picks the Work schedule", S("title"), "Work")
S("switchTo(0)"); S("readClock()"); wait(50)
check("switching back by hand sticks for this event", S("title") != "Work", True)
S("cfg.calendarSwitch = false"); S("removeSchedule(1)"); wait(50)
# ---- your own time for one event while following (a day off with nothing on the calendar) ----
S("cfg.calendarMatch = 'nothing-matches'"); S("cfg.calendarMissing = 1"); wait(50)
check("calendar has nothing: night off", (S("nightOff"), S("calendarOff")), (True, True))
S("toggleNight()"); wait(50)
check("the night switch turns it on with my own time", (S("nightOff"), S("ownTime !== null"), S("liveEventMin"), S("fromCalendar")), (False, True, 450, False))
S("setEvent(720)"); wait(50)
check("set 12 PM: today, my name, eventMin untouched", (S("liveEventMin"), S("status.eventIsToday"), S("liveEventLabel"), S("eventMin")), (720, True, S("eventLabel"), 450))
S("saveNow()"); check("it's saved", json.loads(S("cfg.ownTime"))["min"], 720)
S("cfg.calendarMatch = 'shift'"); wait(50)
check("a calendar event after it waits its turn", (S("liveEventMin"), S("ownVsCalendar.after"), S("ownVsCalendar.first")), (720, True, False))
S("setEvent(780)"); wait(50)
check("a calendar event before it is named as skipped", (S("liveEventMin"), S("ownVsCalendar.first")), (780, True))
R("toggle()"); wait(600); shot("16_own_time_skips_calendar"); R("toggle()")
F("take('WUS-OK\\n" + ics + "')"); wait(50)
check("a fresh calendar read changes nothing", S("liveEventMin"), 780)
S("setEvent(105)"); S("nudgeEvent(-5)"); wait(50)
check("nudged into the past: tomorrow, never back and forth", (S("liveEventMin"), S("status.eventIsToday"), S("ownTime.at - nowMs > 23 * 3600000")), (100, False, True))
S("setEvent(720)"); at(11, 59); check("still mine a minute before", S("liveEventMin"), 720)
at(12, 0); check("gone once it starts: the calendar again", (S("ownTime"), S("ownTimeSet"), S("liveEventMin"), S("fromCalendar")), (None, None, 750, True))
at(12, 0); check("and it doesn't come back", S("liveEventMin"), 750)
at(1, 41); S("setEvent(600)"); S("toggleNight()"); wait(50)
check("the night switch drops my time", (S("ownTime"), S("liveEventMin")), (None, 750))
S("cfg.calendarEditOnce = false"); S("setEvent(500)"); wait(50)
check("set to change my own time instead", (S("ownTime"), S("eventMin"), S("liveEventMin")), (None, 500, 750))
S("setEvent(450)"); S("cfg.calendarEditOnce = true"); S("setEvent(600)"); S("cfg.calendarFollow = false"); wait(50)
check("not following: my time is ignored", (S("ownTime"), S("liveEventMin")), (None, 450))
S("readClock()"); check("and dropped", S("ownTimeSet"), None)
S("cfg.calendarFollow = true"); S("cfg.calendarMissing = 0"); wait(50)
S("cfg.calendarFollow = false"); S("cfg.calendarMatch = ''"); wait(100)
check("off again: my own time", (S("fromCalendar"), S("liveEventMin")), (False, 450))
at(14, 0)

# ---- the calendar's saved copy belongs to its link ----
cal_ics = lambda title, h: "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:%s\nSUMMARY:%s\nDTSTART:%s\nEND:VEVENT\nEND:VCALENDAR\n" % (title, title, stamp(day, h, 0))
for name, title, h in (("first.ics", "Opening", 9), ("third.ics", "Closing", 13)):
    open(os.path.join(feeds, name), "w").write(cal_ics(title, h))
cached = lambda: sorted(f for f in os.listdir(calendar_cache) if f.endswith(".ics")) if os.path.isdir(calendar_cache) else []
titles = lambda: [t for t in F("events.map(e => e.title).sort().join('|')").split("|") if t]
shell.real_calendar = True
at(1, 41); S("cfg.calendarUrl = 'https://example.invalid/first.ics'"); S("cfg.calendarFollow = true"); wait(200)
check("a calendar link downloads and is followed", (titles(), F("problem")), (["Opening"], ""))
check("and its copy is kept", len(cached()), 1)
S("cfg.calendarUrl = 'https://example.invalid/second.ics'"); wait(200)
check("a new link that can't be reached doesn't fall back on the old link's calendar", (titles(), F("problem")), ([], "Couldn't reach the calendar yet"))
check("and the old link's calendar isn't kept", cached(), [])
S("cfg.calendarUrl = 'https://example.invalid/first.ics'"); wait(200)
old = F("command()")
F("busy = true")    # as if that download were still running
S("cfg.calendarUrl = 'https://example.invalid/third.ics'"); wait(100)
js(feed, "finish(%s, %s)" % (json.dumps(old), json.dumps("WUS-OK\n" + cal_ics("Opening", 9))))
wait(200)
check("a download that ends after the link changed is set aside, and the new link is read", (titles(), F("busy")), (["Closing"], False))
runs = shell.calendar_runs; F("refresh()"); F("refresh()"); wait(200)
check("a read asked for during another isn't lost", (shell.calendar_runs - runs, F("busy")), (2, False))
S("cfg.calendarFollow = false"); wait(200)
check("turning following off deletes the saved calendar", cached(), [])
S("cfg.calendarFollow = true"); wait(200); S("cfg.calendarUrl = ''"); wait(200)
check("and so does clearing the link", cached(), [])
shell.real_calendar = False; S("cfg.calendarFollow = false"); at(14, 0)

# ---- the nights the clocks change (only where they change on US dates; run with TZ=America/Denver) ----
def banner_note():
    return " ".join(t.property("text") for t in find_all(lambda o: has(o, "text") and has(o, "wrapMode")
                    and "bedtime" in str(o.property("text")).lower()))
if S("new Date(2027, 2, 14, 12).getTimezoneOffset() - new Date(2027, 2, 13, 12).getTimezoneOffset()") == -60:
    S("fixedDay = 6"); S("fixedDate = 20883"); at(18, 0)           # an ordinary Saturday 6 PM
    usual = S("bedtimeMin")
    check("an ordinary night: no clock change", (S("status.clockChange"), "Clocks go" in banner_note()), (0, False))
    S("fixedDate = 20890"); at(18, 0)                               # Sat Mar 13 2027: clocks go forward at 2 AM
    check("clocks forward: bedtime an hour earlier on the clock", (S("status.clockChange"), S("bedtimeMin")), (60, usual - 60))
    check("and the card says why", "Clocks go forward an hour tonight." in banner_note(), True)
    opened = not R("open")
    if opened: R("toggle()"); wait(1600)
    shot("28_clocks_forward")
    if opened: R("toggle()"); wait(600)
    S("fixedDate = 21128"); at(18, 0)                               # Sat Nov 6 2027: clocks go back at 2 AM
    check("clocks back: bedtime an hour later on the clock", (S("status.clockChange"), S("bedtimeMin")), (-60, usual + 60))
    check("and the card says so", "Clocks go back an hour tonight." in banner_note(), True)
    S("fixedDay = -1"); S("fixedDate = -1"); at(14, 0)
else:
    print("skip the nights the clocks change (run with TZ=America/Denver to check them)")

# ---- a panel on a side edge: narrow, so wide layouts become the stacked moon, with no binding loop ----
compact = find("CompactView")
kept = R("Plasmoid.formFactor"), S("cfg.panelStyle")
R("panelThickness = 48"); R("Plasmoid.formFactor = 3"); wait(200)
check("in a side panel the icon knows it", compact.property("vertical"), True)
seen = []
for style in range(9):
    S("cfg.panelStyle = %d" % style); wait(150)
    seen.append(compact.property("kind"))
check("each layout settles: anything wider than the panel stacks, the moon alone stays a row",
      seen, ["stack", "stack", "stack", "stack", "row", "stack", "stack", "stack", "stack"])
S("cfg.panelStyle = 1"); wait(150); shot("29_side_panel")
words = [o for o in find_all(lambda o: has(o, "wrapMode") and has(o, "styleColor")) if o.property("visible") and compact.isAncestorOf(o)]
inside = all(o.mapToItem(compact, QPointF(0, 0)).x() >= -0.5 and o.mapToItem(compact, QPointF(o.width(), 0)).x() <= compact.width() + 0.5 for o in words)
check("the time stays inside the side panel, on two lines if it must", (bool(words), inside, max([o.property("lineCount") for o in words] or [0])), (True, True, 2))
R("Plasmoid.formFactor = %d" % kept[0]); R("panelThickness = 50"); S("cfg.panelStyle = %d" % kept[1]); wait(200)
check("back in a top or bottom panel", (compact.property("vertical"), compact.property("kind")), (False, "row"))

# ---- the panel alert and desktop reminders ----
compact = find("CompactView")
at(21, 0); check("before bedtime: no alert", (S("alert"), compact.property("alert")), (False, False))
at(23, 0); check("off by default: the old colours stay", (S("alert"), compact.property("alert")), (False, False))
S("cfg.panelAlert = 1"); wait(50); check("past bedtime: alert, red", (S("alert"), compact.property("alert"), compact.property("alertRed")), (True, True, True))
S("cfg.panelAlert = 3"); wait(50); check("red and pulsing", (compact.property("alertRed"), compact.property("alertPulse")), (True, True))
S("cfg.panelAlert = 0"); wait(50); check("alert off", S("alert"), False)
S("cfg.panelAlert = 1"); S("cfg.panelAlertLead = 90"); at(21, 0); check("90 minutes ahead", S("alert"), True)
S("cfg.panelAlertLead = 0")
S("firedNotices = ({})"); S("cfg.notifyOn = true"); at(21, 20)
check("Sleep soon is sent once", sorted(k.split("@")[0] for k in json.loads(S("JSON.stringify(Object.keys(firedNotices))"))), ["soon"])
at(21, 50); check("then bedtime", sorted(k.split("@")[0] for k in json.loads(S("JSON.stringify(Object.keys(firedNotices))"))), ["bed", "soon"])
S("cfg.notifyOn = false"); S("firedNotices = ({})"); at(14, 0)

# ---- larger, brighter small print (Settings > Card > Reading) ----
if not R("open"): R("toggle()"); wait(600)
card.setProperty("screenHeight", 1400); at(14, 0)
check("small print as designed", (C("theme.fs(10)"), C("theme.fs(13)"), C("theme.fs(28)")), (10, 13, 28))
S("cfg.largePrint = true"); wait(300)
check("large print: small sizes a step up, big ones the same", (C("theme.fs(10)"), C("theme.fs(13)"), C("theme.fs(28)")), (12, 14, 28))
check("large print keeps the card's width", C("wantedWidth"), 380)
shot("23_large_print")
S("cfg.largePrint = false"); R("toggle()"); wait(300)

# ---- Plasma's standard popup instead of the widget's own window ----
S("cfg.cardOnlyPopup = false"); wait(200); at(14, 0)
R("toggle()"); wait(500)
check("standard popup opens", (R("open"), R("expanded")), (True, True))
shot("13_standard_popup"); R("toggle()")

print("\nno QML warnings" if not warnings else "\nQML WARNINGS:\n" + "\n".join(warnings))
print("ALL CHECKS PASSED" if not failures and not warnings else "FAILED: %s" % failures)
sys.exit(1 if failures or warnings else 0)
