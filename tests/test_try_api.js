// Run: node tests/test_try_api.js   (from the project folder)
// The browser try-out (docs/try/app.js and backdrop.js) calls the shared logic by name, as TL.<name>. This checks that every
// name it calls is in the shared core and in the try-out's built copy of it, so a rename in timeline.js fails
// here instead of leaving the try-out page blank.
const fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..");
const read = p => fs.readFileSync(path.join(root, p), "utf8");

// app.js, and backdrop.js (the card's background), which takes its speeds from the same logic.
const app = read("docs/try/app.js") + "\n" + read("docs/try/backdrop.js");
const used = [...new Set([...app.matchAll(/\bTL\.(\w+)/g)].map(m => m[1]))].sort();
assert(used.length >= 10, "found the try-out's calls to the shared logic (" + used.length + ")");

// The core itself, loaded the way tests/test_timeline.js loads it.
const src = read("package/contents/code/timeline.js").replace(/^\.pragma library/m, "");
const names = [...src.matchAll(/^(?:function|var) (\w+)/gm)].map(m => m[1]);
const core = new Function(src + "\nreturn {" + names.join(",") + "};")();

// The copy the try-out loads, which tools/build_docs.py makes from the core.
const built = new Function(read("docs/try/timeline.js") + "\nreturn TL;")();

const missingCore = used.filter(n => !(n in core));
const missingBuilt = used.filter(n => !(n in built));
assert.deepStrictEqual(missingCore, [], "the try-out calls names the shared core doesn't have: " + missingCore.join(", "));
assert.deepStrictEqual(missingBuilt, [], "docs/try/timeline.js lacks names the try-out calls (run tools/build_docs.py): " + missingBuilt.join(", "));
for (const n of used) assert.strictEqual(typeof built[n], typeof core[n], n + " is a " + typeof core[n] + " in the core but a " + typeof built[n] + " in the built copy");

// The card's top row is pinned (position: sticky), which stops working without a word if anything round it
// becomes a scroll box: the card must clip rather than hide, and the front page phone's body must not hide.
const css = read("docs/try/card.css"), embed = read("docs/try/embed.html");
assert(/\.bar \{[^}]*position: sticky/.test(css), "the card's top row is pinned");
assert(/\.card \{[^}]*overflow: hidden; overflow: clip;/.test(css), "the card clips its corners without becoming a scroll box");
assert(!/(^|[,}\s])body\s*(,[^{}]*)?\{[^}]*overflow/m.test(embed), "embed.html hides the scrollbar on html only, not on body");

console.log("try-out checks passed (" + used.length + " shared names)");
