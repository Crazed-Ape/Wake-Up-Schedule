"""Keyboard and screen-reader check of the card: runs the real widget (as render.py does) and uses it
with the keyboard only, reading what Qt's accessibility layer would tell a screen reader.

Run from the project folder:  python3 tests/a11y.py [OUTDIR]
It fails when a clickable part of the card can't be reached with Tab, has no name or role for a screen
reader, or doesn't do what a click does when Space or Enter is pressed on it. OUTDIR gets pictures of
the focus ring. Needs: pip install PySide6-Essentials
"""
import json, os, shutil, sys, tempfile
os.environ.setdefault("QT_QPA_PLATFORM", "offscreen")
os.environ.setdefault("QT_QUICK_BACKEND", "software")
from PySide6.QtCore import QUrl, QObject, Qt, Slot
from PySide6.QtGui import QAccessible, QGuiApplication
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

class FakeShell(QObject):
    @Slot(str, result="QVariant")
    def run(self, command):
        return {"code": 0, "out": "none"}

app = QGuiApplication(sys.argv)
QAccessible.setActive(True)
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
view.show(); view.requestActivate()

def wait(ms=200):
    for _ in range(max(1, ms // 25)):
        view.grabWindow(); QTest.qWait(25)
def shot(name):
    wait(300); view.grabWindow().save(os.path.join(out, name + ".png")); print("shot", name)
def walk(test, start=None):
    found, queue, steps = [], [start or root], 0
    while queue and steps < 40000:
        o = queue.pop(0); steps += 1
        try:
            if test(o): found.append(o)
        except Exception: pass
        queue += o.childItems() if hasattr(o, "childItems") else []
    return found
def find(name):
    hits = walk(lambda o: o.metaObject().className().startswith(name) or (name.startswith("has:") and o.metaObject().indexOfProperty(name[4:]) >= 0))
    if not hits: raise SystemExit("no " + name)
    return hits[0]
def js(obj, expr):
    e = QQmlExpression(view.engine().contextForObject(obj), obj, expr)
    v = e.evaluate()
    if e.hasError(): failures.append("JS ERROR %s: %s" % (expr, e.error().toString()))
    return v[0] if isinstance(v, tuple) else v
def check(what, got, want):
    ok = got == want
    print(("ok   " if ok else "FAIL ") + what + ("" if ok else "  got %r, wanted %r" % (got, want)))
    if not ok: failures.append(what)
def key(k, mod=Qt.NoModifier): QTest.keyClick(view, k, mod); wait(80)
def type_keys(text):
    for ch in text: QTest.keyClick(view, ch)
    wait(80)
def focused(): return view.activeFocusItem()
def acc(item):
    """What a screen reader gets for an item: (role name, name), or None when it isn't in the tree."""
    if item is None: return None
    i = QAccessible.queryAccessibleInterface(item)
    if i is None or not i.isValid(): return None
    return (str(i.role()).split(".")[-1], i.text(QAccessible.Name))
def showing(item):
    o = item
    while o is not None:
        if not o.isVisible() or o.opacity() < 0.05: return False
        o = o.parentItem()
    return True
def inside(item, outer):
    o = item
    while o is not None:
        if o == outer: return True
        o = o.parentItem()
    return False

store = find("Store")
S = lambda e: js(store, e)
R = lambda e: js(root, e)
def at(h, m): S("fixedNow = %d" % (h * 60 + m)); S("readClock()")

R("toggle()"); wait(1500)
card = find("has:shadowRoom")
card.setProperty("screenHeight", 1400)
at(14, 0); wait(300)
# The card takes the keyboard when it opens (FullView has focus).
card.forceActiveFocus(); wait(100)

# ---- 1. every clickable part can be reached by keyboard ----
# A clickable part is a MouseArea showing the pointing hand. It counts as reachable when an item in its
# own part (its parent, or the parent's parent) is in the Tab chain and has a role and a name.
# (The enabled property, not isEnabled(): from PySide that call doesn't reflect a QML binding.)
def clickable(o):
    return o.metaObject().className().startswith("QQuickMouseArea") and o.property("cursorShape") == Qt.PointingHandCursor and o.property("enabled") and showing(o)
def reachable(area):
    for holder in [area.parentItem(), area.parentItem() and area.parentItem().parentItem()]:
        if holder is None: continue
        for o in [holder] + walk(lambda x: True, holder):
            if o.property("activeFocusOnTab") and (acc(o) or ("", ""))[1]: return True
    return False
def unreachable():
    return [a for a in walk(clickable) if not reachable(a)]
def describe(a):
    p = a.parentItem()
    return "%s in %s" % (a.metaObject().className(), p.metaObject().className() if p else "?")
S("pickingColor = true"); S("managingSchedules = true"); S("pickingBackground = true"); S("saveAsNew()"); wait(600)
missing = unreachable()
for a in missing: print("     unreachable by keyboard:", describe(a))
check("every clickable part on the card is in the Tab chain, with a name", len(missing), 0)
S("pickingColor = false"); S("managingSchedules = false"); S("pickingBackground = false"); wait(300)

# ---- 2. Tab walks the card, every stop has a role and a name, and it comes back round ----
card.forceActiveFocus(); wait(100)
stops = []
for _ in range(60):
    key(Qt.Key_Tab)
    item = focused()
    if item is None: break
    a = acc(item)
    stops.append((item, a))
    if len(stops) > 3 and item == stops[0][0]: break
names = [a[1] if a else "" for _, a in stops]
print("     Tab stops:", " | ".join(n or "(no name)" for n in names))
check("Tab moves through the card", len(stops) > 10, True)
check("every Tab stop has a name for a screen reader", [n for n in names if not n], [])
check("every Tab stop has a role", [str(i.metaObject().className()) for i, a in stops if not a or a[0] in ("NoRole", "Client")], [])
check("Tab comes back round (no trap)", len(stops) > 3 and stops[-1][0] == stops[0][0], True)
for want in ["Keep open", "Colours", "Settings", "Event time", "Hours of sleep", "Add a step"]:
    check("Tab reaches " + want, any(n.startswith(want) for n in names), True)
check("Tab reaches the night-off switch", any("night" in n.lower() or "schedule on" in n.lower() for n in names), True)

# A picture of the card after eleven presses of Tab (the event time, once every part is reachable),
# to compare with the same picture taken before the fix.
card.forceActiveFocus(); wait(100)
for _ in range(11): key(Qt.Key_Tab)
shot("a11y_eleven_tabs")

def tab_to(prefix, tries=70):
    for _ in range(tries):
        a = acc(focused())
        if a and a[1].startswith(prefix): return focused()
        key(Qt.Key_Tab)
    failures.append("couldn't Tab to " + prefix); print("FAIL couldn't Tab to", prefix)
    return None

# ---- 3. the focus ring shows where the keyboard is ----
pill = tab_to("Event time")
if pill is not None:
    rings = walk(lambda o: o.objectName() == "focusRing", pill)
    check("a focus ring shows on the focused part", any(r.isVisible() for r in rings), True)
    shot("a11y_focus_event_time")

# ---- 4. Space and Enter do what a click does ----
if pill is not None:
    key(Qt.Key_Space)
    check("Space on the event time opens its editor", S("editingEvent"), True)
    f = focused()
    check("the editor takes the keyboard, in the time field", f is not None and f.metaObject().className().startswith("QQuickTextInput"), True)
    check("the time field has a name", (acc(f) or ("", ""))[1], "Event time, type a time")
    shot("a11y_event_editor_open")
    key(Qt.Key_A, Qt.ControlModifier); type_keys("6:10"); key(Qt.Key_Return)
    check("typing a time and Enter sets it", S("eventMin"), 370)
    key(Qt.Key_Escape)
    check("Escape closes the editor", S("editingEvent"), False)
    check("focus goes back to the event time", acc(focused()) is not None and acc(focused())[1].startswith("Event time"), True)
    S("setEvent(450)")

card.forceActiveFocus(); wait(100)
night = None
for _ in range(70):
    key(Qt.Key_Tab); a = acc(focused())
    if a and ("night" in a[1].lower() or "schedule on" in a[1].lower()): night = focused(); break
if night is not None:
    check("the night switch is a check box for a screen reader", acc(night)[0], "CheckBox")
    before = S("nightOff")
    key(Qt.Key_Space)
    check("Space on the night switch takes the night off", S("nightOff"), not before)
    key(Qt.Key_Space); check("and Space again puts it back", S("nightOff"), before)

card.forceActiveFocus(); wait(100)
hours = tab_to("Hours of sleep")
if hours is not None:
    check("the hours bar is a slider", acc(hours)[0], "Slider")
    vi = QAccessible.queryAccessibleInterface(hours).valueInterface()
    check("a screen reader can read the hours bar's value", vi is not None and int(vi.currentValue()) == S("sleepHours"), True)
    S("setSleepHours(7)"); wait(100)
    key(Qt.Key_Left); check("Left takes an hour off", S("sleepHours"), 6)
    key(Qt.Key_Right); key(Qt.Key_Right); check("Right adds one", S("sleepHours"), 8)
    S("setSleepHours(8)")

card.forceActiveFocus(); wait(100)
steps_before = json.loads(S("JSON.stringify(stepArray().map(function (s) { return s.label }))"))
row = tab_to(steps_before[1])
if row is not None:
    key(Qt.Key_Return)
    check("Enter on a step opens its editor", S("selectedIndex"), 1)
    f = focused()
    check("the step editor takes the keyboard", f is not None and f.metaObject().className().startswith("QQuickTextInput"), True)
    key(Qt.Key_Escape)
    check("Escape closes the step editor", S("selectedIndex"), -1)
    check("focus goes back to the step", acc(focused()) is not None and acc(focused())[1].startswith(steps_before[1]), True)
    remove = tab_to("Remove " + steps_before[1])
    if remove is not None:
        check("the remove button shows while it has the keyboard", showing(remove), True)
        shot("a11y_remove_focused")
        key(Qt.Key_Space)
        now = json.loads(S("JSON.stringify(stepArray().map(function (s) { return s.label }))"))
        check("Space on remove removes the step", steps_before[1] in now, False)
        toast = find("has:action")
        check("the Undo message is announced", acc(toast)[0], "AlertMessage")
        key(Qt.Key_Z, Qt.ControlModifier)
        now = json.loads(S("JSON.stringify(stepArray().map(function (s) { return s.label }))"))
        check("Ctrl+Z undoes it while the message shows", now, steps_before)

# ---- 5. the remove button can't be clicked while it can't be seen ----
S("clearSelection()"); wait(200)
hidden = [a for a in walk(lambda o: o.metaObject().className().startswith("QQuickMouseArea") and o.property("enabled") and o.isVisible())
          if a.parentItem() is not None and a.parentItem().opacity() < 0.05 and a.parentItem().isVisible()]
for a in hidden: print("     clickable but invisible:", describe(a))
check("nothing invisible takes clicks", len(hidden), 0)

print()
real = [w for w in warnings if "wakeup" not in w.lower() or "warning" in w.lower()]
if real:
    print("QML warnings:"); print("\n".join(real)); failures.append("QML warnings")
else:
    print("no QML warnings")
if failures:
    print("FAILED:", len(failures)); sys.exit(1)
print("ALL CHECKS PASSED")
