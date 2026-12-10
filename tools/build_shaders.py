"""Compiles the card's backgrounds (shaders/*.frag) into package/contents/shaders/*.frag.qsb.

Run from the project folder after changing anything in shaders/:
    python3 tools/build_shaders.py           compile every background
    python3 tools/build_shaders.py --check   exit 1 if a compiled file doesn't match its source (compiles to a
                                             temporary folder and compares; qsb's output is the same every time)

Each background is the shared header below, then shaders/common.glsl, then its own file. The
effects in shaders/effects (the glow round the card's text) are whole shaders, compiled as they are
into package/contents/shaders/effects. qsb (Qt's
shader baker) turns that into one file holding the shader for every graphics API Plasma may use:
SPIR-V for Vulkan, GLSL for OpenGL and OpenGL ES, HLSL and Metal. It comes with Qt's Shader Tools,
or with PySide6 (pip install PySide6-Essentials PySide6-Addons); set QSB to its path if it isn't found.

A compiled file is four bytes giving its unpacked size, then a zlib stream (Qt's qCompress), and
compressed bytes can look like an e-mail address by chance, which the repo's safety scan
(.github/safety/privacy_scan.py) would rightly stop. So each file is repacked: the same contents,
compressed at the highest zlib level whose bytes pass that scan's own patterns. Qt unpacks any
level the same way.
"""
import glob, importlib.util, os, shutil, subprocess, sys, tempfile, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, "shaders")
OUT = os.path.join(ROOT, "package", "contents", "shaders")

# The inputs every background gets. Their names match Backdrop.qml's properties; Qt fills them by name.
HEADER = """#version 440
layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;
layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    float phase;
    float strength;
    float corner;
    float zoom;
    vec2 size;
    vec2 flow;
    vec4 tone;
};
"""

FOOTER = """
void main() {
    vec2 px = qt_TexCoord0 * size;
    vec4 c = paint(px);
    // A trace of noise breaks up banding in the dark, smooth gradients.
    c.rgb += (hash12(px + fract(phase * 7.13) * 91.0) - 0.5) / 255.0;
    float a = clamp(c.a, 0.0, 1.0) * cornerMask(px) * qt_Opacity;
    fragColor = vec4(max(c.rgb, 0.0) * a, a);
}
"""


def find_qsb():
    if os.environ.get("QSB"):
        return os.environ["QSB"]
    for name in ("qsb", "qsb6", "qsb-qt6", "pyside6-qsb"):
        if shutil.which(name):
            return shutil.which(name)
    try:
        import PySide6
        path = os.path.join(os.path.dirname(PySide6.__file__), "qsb")
        if os.path.exists(path):
            return path
    except ImportError:
        pass
    for path in ("/usr/lib/qt6/bin/qsb", "/usr/lib64/qt6/bin/qsb", "/usr/lib/x86_64-linux-gnu/qt6/bin/qsb"):
        if os.path.exists(path):
            return path
    sys.exit("qsb not found: install Qt 6 Shader Tools or PySide6-Addons, or set QSB to its path")


def sources():
    return sorted(glob.glob(os.path.join(SRC, "*.frag"))) + sorted(glob.glob(os.path.join(SRC, "effects", "*.frag")))


def is_effect(src):
    return os.path.basename(os.path.dirname(src)) == "effects"


def target(src, out_dir=OUT):
    return os.path.join(out_dir, "effects" if is_effect(src) else "", os.path.basename(src) + ".qsb")


def scan_patterns():
    """The safety scan's generic patterns, read from the scan itself so the two never drift apart."""
    spec = importlib.util.spec_from_file_location("privacy_scan", os.path.join(ROOT, ".github", "safety", "privacy_scan.py"))
    scan = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(scan)
    return lambda data: any(scan.scan_text(data.decode("utf-8", errors="replace"), [], True))


def repack(path, flagged):
    data = open(path, "rb").read()
    size, payload = int.from_bytes(data[:4], "big"), zlib.decompress(data[4:])
    assert len(payload) == size, path
    for level in range(9, 0, -1):
        for strategy in (zlib.Z_DEFAULT_STRATEGY, zlib.Z_FILTERED):
            packer = zlib.compressobj(level, zlib.DEFLATED, 15, 9, strategy)
            packed = data[:4] + packer.compress(payload) + packer.flush()
            if not flagged(packed):
                open(path, "wb").write(packed)
                return True
    return False


def compile_all(out_dir):
    qsb = find_qsb()
    common = open(os.path.join(SRC, "common.glsl")).read()
    flagged = scan_patterns()
    work = tempfile.mkdtemp()
    failed = 0
    for src in sources():
        full = open(src).read() if is_effect(src) else HEADER + common + "\n" + open(src).read() + FOOTER
        tmp = os.path.join(work, os.path.basename(src))
        open(tmp, "w").write(full)
        out = target(src, out_dir)
        os.makedirs(os.path.dirname(out), exist_ok=True)
        r = subprocess.run([qsb, "--glsl", "100es,120,150,300es,330", "--hlsl", "50", "--msl", "12",
                            "-o", out, tmp], capture_output=True, text=True)
        if r.returncode:
            failed += 1
            print("FAILED", os.path.basename(src), r.stdout + r.stderr)
        elif not repack(out, flagged):
            failed += 1
            print("FAILED", os.path.basename(src), "no zlib packing passes the safety scan")
    shutil.rmtree(work)
    return failed


def check():
    fresh = tempfile.mkdtemp()
    failed = compile_all(fresh)
    stale = []
    for src in sources():
        new = open(target(src, fresh), "rb").read() if not failed else None
        old = open(target(src), "rb").read() if os.path.exists(target(src)) else None
        if new != old:
            stale.append(target(src))
    shutil.rmtree(fresh)
    for t in stale:
        print("stale:", os.path.relpath(t, ROOT), "(run python3 tools/build_shaders.py)")
    if not stale:
        print("compiled shaders up to date")
    return 1 if stale or failed else 0


def build():
    os.makedirs(OUT, exist_ok=True)
    failed = compile_all(OUT)
    if not failed:
        for src in sources():
            print("built", os.path.relpath(target(src), ROOT))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(check() if "--check" in sys.argv else build())
