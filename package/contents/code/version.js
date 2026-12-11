.pragma library

// Where the widget lives, and how to compare version numbers.
var REPO = "Crazed-Ape/Wake-Up-Schedule";
var BRANCH = "main";
var PAGE_URL = "https://github.com/" + REPO;
// The newest version number is read from the repo's own metadata.json.
var METADATA_URL = "https://raw.githubusercontent.com/" + REPO + "/" + BRANCH + "/package/metadata.json";
var ARCHIVE_URL = PAGE_URL + "/archive/refs/heads/" + BRANCH + ".tar.gz";
var CHECK_EVERY_MS = 24 * 60 * 60 * 1000;

// "1.2.0" -> [1, 2, 0]. Null when it isn't a version number.
function parse(text) {
    var m = /^\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?\s*$/.exec(String(text));
    return m ? [parseInt(m[1], 10), parseInt(m[2] || "0", 10), parseInt(m[3] || "0", 10)] : null;
}
// -1 when a is older than b, 0 when equal (or either isn't a version), 1 when newer.
function compare(a, b) {
    var x = parse(a), y = parse(b);
    if (!x || !y) return 0;
    for (var i = 0; i < 3; i++)
        if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
}
function isNewer(candidate, installed) { return compare(candidate, installed) > 0; }

// Reads the version out of a metadata.json's text. "" when it has none.
function versionIn(metadataText) {
    try {
        var v = JSON.parse(metadataText).KPlugin.Version;
        return parse(v) ? String(v).trim().replace(/^v/, "") : "";
    } catch (e) { return ""; }
}
function dueForCheck(lastCheckMs, nowMs) {
    var last = Number(lastCheckMs);
    return !isFinite(last) || last <= 0 || nowMs - last >= CHECK_EVERY_MS || nowMs < last;
}
