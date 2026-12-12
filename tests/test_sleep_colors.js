// Run: node tests/test_sleep_colors.js   (from the project folder)
//
// The short-sleep colours are words as well as glows: "3 hours of sleep" is the line that most
// needs reading. Each amount of sleep has a `color` (glows, borders, fills) and a `text` colour
// (words). This checks the words read on the dark sleep panel at 4.5:1 or better: on its plain
// base, at the brightest point of its coloured glow, and for AM or PM, which the panel draws at
// 85% opacity. The iPhone's own checks (its big number and its soft and grey words on every
// palette) are in iphone/test_widget.js.
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "../package/contents/code/timeline.js"), "utf8").replace(/^\.pragma library/m, "");
const TL = new Function(src + "\nreturn { SLEEP_LOOK, sleepLook, MIN_SLEEP, MAX_SLEEP };")();
const theme = fs.readFileSync(path.join(__dirname, "../package/contents/ui/Theme.qml"), "utf8");
const banner = fs.readFileSync(path.join(__dirname, "../package/contents/ui/components/SleepBanner.qml"), "utf8");

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
const lum = h => {
    const v = rgb(h).map(c => c / 255).map(c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const over = (fg, bg, a) => hex(rgb(fg).map((v, i) => v * a + rgb(bg)[i] * (1 - a)));

const base = (theme.match(/property color bannerBase: "(#[0-9a-f]{6})"/) || [])[1];
assert(base, "the sleep panel's base colour is in Theme.qml");
let n = 0;
for (let h = TL.MIN_SLEEP; h <= TL.MAX_SLEEP; h++) {
    const look = TL.SLEEP_LOOK[h];
    assert(/^#[0-9a-f]{6}$/.test(look.text), h + "h has a text colour");
    const g = look.border, glowA = (look.left || look.right).a;
    const glow = over(hex(g.slice(0, 3)), base, glowA);
    const words = [["on the base", contrast(look.text, base)],
                   ["at the glow's brightest", contrast(look.text, glow)],
                   ["AM or PM at 85%", contrast(over(look.text, base, 0.85), base)]];
    for (const [where, c] of words) {
        assert(c >= 4.5, h + "h words " + where + ": " + c.toFixed(2) + " to 1, needs 4.5");
        n++;
    }
    // AM or PM over the glow itself, at its brightest, which sits at the panel's edge: 4 to 1 or
    // better there (large-ish text, and nowhere near the words most of the time).
    const edge = contrast(over(look.text, glow, 0.85), glow);
    assert(edge >= 4, h + "h AM or PM at the glow's brightest: " + edge.toFixed(2)); n++;
}
assert.strictEqual(TL.sleepLook(0), TL.SLEEP_LOOK[TL.MIN_SLEEP], "under an hour uses the 1-hour look");

// The panel draws its words in the text colours, and keeps the deep colours for glows and fills:
// every Text and ClockText block that takes a colour from the look takes `text`.
const blocks = [];
for (const m of banner.matchAll(/\b(Text|ClockText) \{/g)) {
    let depth = 0, i = m.index + m[0].length - 1;
    for (; i < banner.length; i++) { if (banner[i] === "{") depth++; else if (banner[i] === "}" && --depth === 0) break; }
    blocks.push(banner.slice(m.index, i + 1));
}
const fromLook = blocks.filter(b => /banner\.look\./.test(b));
assert(fromLook.length >= 7, "the sleep panel's coloured words were found (" + fromLook.length + ")");
for (const b of fromLook)
    assert(!/banner\.look\.color/.test(b), "a word on the sleep panel uses the deep colour:\n" + b.split("\n").slice(0, 4).join("\n"));
assert(/periodColor: Qt\.alpha\(banner\.look\.text, 0\.85\)/.test(banner), "AM and PM use the text colour at 85%");
assert(/HoursSelector \{[^}]*color: banner\.look\.color/.test(banner), "the hours bar keeps the deep colour as a fill");
n += 3;
console.log("sleep colours: " + n + " checks passed");
