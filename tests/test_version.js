// Run: node tests/test_version.js   (from the project folder)
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "../package/contents/code/version.js"), "utf8").replace(/^\.pragma library/m, "");
const names = [...src.matchAll(/^(?:function|var) (\w+)/gm)].map(m => m[1]);
const V = new Function(src + "\nreturn {" + names.join(",") + "};")();

assert.deepStrictEqual(V.parse("1.2.3"), [1, 2, 3]);
assert.deepStrictEqual(V.parse(" v2.0 "), [2, 0, 0]);
assert.strictEqual(V.parse("1.2.3-beta"), null);
assert.strictEqual(V.parse(""), null);
assert.strictEqual(V.compare("1.10.0", "1.9.9"), 1);   // numbers, not text
assert.strictEqual(V.compare("1.0", "1.0.0"), 0);
assert.strictEqual(V.compare("0.9.9", "1.0.0"), -1);
assert.strictEqual(V.compare("junk", "1.0.0"), 0);     // never claims an update it can't read
assert(V.isNewer("1.1.1", "1.1.0")); assert(!V.isNewer("1.1.0", "1.1.0")); assert(!V.isNewer("", "1.1.0")); assert(!V.isNewer("1.2.0", ""));
assert.strictEqual(V.versionIn('{"KPlugin":{"Version":"1.4.0"}}'), "1.4.0");
assert.strictEqual(V.versionIn('{"KPlugin":{}}'), ""); assert.strictEqual(V.versionIn("<html>404</html>"), "");
const day = 86400000;
assert(V.dueForCheck("", 5 * day)); assert(V.dueForCheck("oops", 5 * day)); assert(V.dueForCheck(String(3 * day), 5 * day));
assert(!V.dueForCheck(String(5 * day - 1000), 5 * day)); assert(V.dueForCheck(String(9 * day), 5 * day)); // clock went backwards
// The version in metadata.json is one this code can read, and the repo URLs agree with each other.
const meta = fs.readFileSync(path.join(__dirname, "../package/metadata.json"), "utf8");
assert(V.versionIn(meta), "metadata.json has a readable version");
assert(V.METADATA_URL.includes(V.REPO) && V.ARCHIVE_URL.includes(V.REPO));
console.log("version checks passed (" + V.versionIn(meta) + ")");
