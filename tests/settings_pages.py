# Loads every settings page offscreen with stand-ins for Kirigami and KCMUtils (Kirigami's FormData
# lines are taken out first, since the stand-ins can't hold them), and counts each page's settings.
# Run: python3 tests/settings_pages.py   (exit code 0 when every page loads)
import os, sys, re, glob, shutil
os.environ["QT_QPA_PLATFORM"]="offscreen"
from PySide6.QtGui import QGuiApplication
from PySide6.QtQml import QQmlEngine, QQmlComponent
from PySide6.QtCore import QUrl
app=QGuiApplication([])
here=os.path.dirname(os.path.abspath(__file__))
src=os.path.join(here, "../package/contents/ui/config")
import tempfile
work=tempfile.mkdtemp()
# Kept at the same depth as in the package, so a page's "../../code/..." import finds the real file.
dst=os.path.join(work, "ui", "config"); os.makedirs(dst)
shutil.copytree(os.path.join(here, "../package/contents/code"), os.path.join(work, "code"))
for f in glob.glob(src+"/*.qml"):
    t=open(f).read()
    t=re.sub(r'Kirigami\.FormData\.\w+:\s*("[^"]*"|true|false)\s*;?','',t)
    open(os.path.join(dst,os.path.basename(f)),'w').write(t)
e=QQmlEngine(); e.addImportPath(os.path.join(here, "stubs")); e.addImportPath(os.path.join(here, "settings_stubs"))
bad=0
for f in sorted(glob.glob(dst+"/Config*.qml")):
    c=QQmlComponent(e, QUrl.fromLocalFile(f)); o=c.create()
    errs=[x.toString() for x in c.errors()]
    props=[] if not o else [o.metaObject().property(i).name() for i in range(o.metaObject().propertyCount())]
    cfg=[p for p in props if p.startswith("cfg_")]
    print(os.path.basename(f), "OK" if o and not errs else "FAIL", len(cfg), "settings", errs[:3])
    bad+= (not o) or bool(errs)
sys.exit(bad)
