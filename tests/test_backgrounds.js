// Run: node tests/test_backgrounds.js   (from the project folder)
// The card's backgrounds reach the try-out and the iPhone as WebGL2 sources (docs/try/backgrounds.js, built
// by tools/build_docs.py from shaders/). This checks that every background the shared logic lists is there,
// in the same order, with the inputs backdrop.js sets; and, where glslangValidator is installed, that each
// one builds as GLSL ES 3.00, the language WebGL2 takes.
const fs = require("fs"), path = require("path"), assert = require("assert"), os = require("os");
const { spawnSync } = require("child_process");
const root = path.join(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

const src = read("package/contents/code/timeline.js").replace(/^\.pragma library/m, "");
const names = [...src.matchAll(/^(?:function|var) (\w+)/gm)].map(m => m[1]);
const core = new Function(src + "\nreturn {" + names.join(",") + "};")();
const BG = new Function(read("docs/try/backgrounds.js") + "\nreturn BG_SHADERS;")();

const ids = core.BACKGROUNDS.map(b => b.id);
assert.deepStrictEqual(BG.order, ids, "docs/try/backgrounds.js lists the backgrounds of timeline.js in its order (run tools/build_docs.py)");
for (const id of ids) {
  assert(typeof BG.kinds[id] === "string", "the try-out has the " + id + " background");
  assert(/vec4\s+paint\s*\(\s*vec2/.test(BG.kinds[id]), id + " defines vec4 paint(vec2 px)");
  assert(fs.existsSync(path.join(root, "package/contents/shaders", id + ".frag.qsb")), "the widget has " + id + ".frag.qsb too");
}
// Every input backdrop.js sets is one the shaders declare.
const given = new Set(BG.inputs.map(u => u[0]));
const set = [...read("docs/try/backdrop.js").matchAll(/\bat\.(\w+)\)/g)].map(m => m[1]);
for (const n of new Set(set)) assert(given.has(n), "backdrop.js sets " + n + ", which the shaders declare");
for (const n of given) assert(set.includes(n), "backdrop.js sets every input the shaders declare: " + n + " isn't set");
assert(/^#version 300 es/.test(BG.head) && /precision highp float/.test(BG.head), "the head starts as GLSL ES 3.00 with high precision");

// Each one built as WebGL2 would build it, where the validator is installed.
const which = spawnSync("glslangValidator", ["--version"], { encoding: "utf8" });
if (which.status === 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wakeup-bg-"));
  for (const id of ids) {
    const f = path.join(dir, id + ".frag");
    fs.writeFileSync(f, BG.head + BG.common + "\n" + BG.kinds[id] + "\n" + BG.foot);
    const r = spawnSync("glslangValidator", [f], { encoding: "utf8" });
    assert.strictEqual(r.status, 0, id + " builds as GLSL ES 3.00:\n" + r.stdout + r.stderr);
  }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("background checks passed (" + ids.length + " backgrounds, each built as GLSL ES 3.00)");
} else {
  console.log("background checks passed (" + ids.length + " backgrounds; glslangValidator isn't installed, so not built)");
}
