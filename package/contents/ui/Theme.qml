import QtQuick

// Every colour and font in the widget comes from here.
// The card's colours are all worked out from one hue, saturation and
// lightness (the title-bar colour), so a palette is just three numbers.
QtObject {
    id: theme

    property real h: 232
    property real s: 64
    property real l: 39
    // Lighting on or off (gradients, raised buttons, shadows). Off: flat colours.
    property bool fx: true
    // How strong the lighting is, 0 to 1 and beyond. 0.6 is the standard look.
    property real light: 0.6
    // Larger, brighter small print (Settings > Card > Reading): notes, gaps, captions and AM/PM.
    // The big times are left as they are. Without it the small print is already bright enough to
    // read at 4.5:1 on every preset card colour; with it, a step bigger and a step brighter still.
    property bool largePrint: false
    // A moving background is on behind the card. Its panels stay faint at the usual Strength, so the
    // small print and the soft accent are lifted to at least the captions' luminance (0.5) over it.
    property bool overMotion: false
    readonly property real printFloor: overMotion ? 0.5 : 0

    // A text size on the card, in pixels: as designed, or with large print, the small sizes a step up
    // (up to 12 pixels: 2 more; 13 and 14: 1 more).
    function fs(px) { return !largePrint ? px : px <= 12 ? px + 2 : px <= 14 ? px + 1 : px }

    // A lighter or darker shade of a colour, for the lit and shaded sides of raised things.
    // `amount` is how much at the standard strength (1.3 = 30% lighter).
    function lift(color, amount) { return fx ? Qt.lighter(color, 1 + (amount - 1) * light / 0.6) : color }
    function sink(color, amount) { return fx ? Qt.darker(color, 1 + (amount - 1) * light / 0.6) : color }
    // Light falling from above, for the top edge of raised things; and the shadow under them.
    readonly property color shine: fx ? Qt.rgba(1, 1, 1, Math.min(0.6, 0.16 * light / 0.6)) : "transparent"
    readonly property color shade: fx ? Qt.rgba(0, 0, 0, Math.min(0.8, 0.35 * light / 0.6)) : "transparent"

    // The title-bar colour, shifted: tone(hue shift, saturation shift, lightness shift, alpha)
    function tone(dh, ds, dl, a) {
        return Qt.hsla((((h + dh) % 360) + 360) % 360 / 360,
                       Math.max(0, Math.min(1, (s + ds) / 100)),
                       Math.max(0, Math.min(1, (l + dl) / 100)),
                       a === undefined ? 1 : a)
    }
    // The title-bar hue with its own saturation and lightness.
    function tint(sat, light, a) {
        return Qt.hsla(h / 360, sat / 100, light / 100, a === undefined ? 1 : a)
    }

    // Card
    readonly property color pageBg: "#06060f"
    readonly property color cardBg: tone(0, -9, -25)
    readonly property color line: tone(0, -5, -12)
    readonly property color titleBar: tone(0, 0, 0)
    readonly property color titleBarLine: tone(0, -4, 10)
    readonly property color bright: tone(-1, 17, 51)
    // Words on the title bar: the pale tint of its colour, or white, or near-black on the light bars
    // (yellow, green), whichever is the first to read at 4.5:1.
    readonly property color barInk: contrast(bright, titleBar) >= 4.5 ? bright
                                  : contrast("#ffffff", titleBar) >= contrast(pageBg, titleBar) ? "#ffffff" : pageBg
    readonly property bool barInkDark: barInk.hslLightness < 0.5
    // How strongly the plan shows on a night off: quieter, but still a working card, so it stays readable.
    readonly property real quiet: 0.72
    readonly property color glow: tone(-1, 58, 56)
    readonly property color glowEdge: tone(-6, 65, 63)

    // Behind the text over a moving background (TextBed, and the glow round the letters): the card's
    // colour darkened, keeping its hue, until its luminance is at most 0.02. The small print reads at
    // 5.9:1 or better on it, whatever the card's colour.
    readonly property color bed: darken(cardBg, 0.02)
    readonly property color textGlow: Qt.rgba(bed.r * 0.6, bed.g * 0.6, bed.b * 0.6, 1)
    // A colour with its light scaled down, in linear light so the hue holds, until its relative
    // luminance (as contrast ratios count it) is at most `most`. Darker colours come back as they are.
    function darken(c, most) {
        function lin(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
        function enc(v) { return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055 }
        var r = lin(c.r), g = lin(c.g), b = lin(c.b)
        var y = 0.2126 * r + 0.7152 * g + 0.0722 * b
        var k = y > most ? most / y : 1
        return Qt.rgba(enc(r * k), enc(g * k), enc(b * k), c.a)
    }
    // How far apart two colours are in brightness, as WCAG counts it: 1 (the same) to 21.
    function contrast(a, b) {
        function lin(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
        function lum(c) { c = Qt.color(c); return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b) }
        var x = lum(a), y = lum(b)
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    // The other way: a colour mixed toward white, in linear light, until its relative luminance is at
    // least `least`. Lighter colours come back as they are.
    function atLeast(c, least) {
        function lin(v) { return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
        function enc(v) { return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055 }
        var r = lin(c.r), g = lin(c.g), b = lin(c.b)
        var y = 0.2126 * r + 0.7152 * g + 0.0722 * b
        var k = y < least ? (least - y) / (1 - y) : 0
        return Qt.rgba(enc(r + (1 - r) * k), enc(g + (1 - g) * k), enc(b + (1 - b) * k), c.a)
    }

    // Controls
    readonly property color buttonBg: tone(0, 0, -11)
    readonly property color buttonHoverBg: tone(0, -18, 7)
    readonly property color buttonHoverFg: tint(92, 93)
    readonly property color fieldBg: tone(0, -5, -20)
    readonly property color fieldEdge: tone(-1, 58, 40)
    readonly property color rowSelected: tone(0, -5, 30, 0.07)
    readonly property color rowHover: tone(0, -5, 30, 0.035)

    // Text
    readonly property color text: "#f0f0f8"
    readonly property color label: "#c4cde0"
    readonly property color time: "#e5e7eb"
    readonly property color caption: largePrint ? "#c0c6d1" : "#b8bfcc"
    readonly property color dimBase: largePrint ? "#a8b1c2" : "#98a3b8"
    readonly property color dim: atLeast(dimBase, printFloor)
    // AM and PM beside a time.
    readonly property color periodBase: largePrint ? "#b0b7c3" : "#a3abba"
    readonly property color period: atLeast(periodBase, printFloor)
    readonly property color accent: tint(72, 67)
    // Labels and links in the card's hue. Blue and violet hues are darker than the rest at the same
    // lightness, so it is lifted to a luminance of at least 0.33 (5:1 or better on the sleep panel),
    // and over a moving background to the small print's floor.
    readonly property color accentSoft: atLeast(tint(34, 62), Math.max(0.33, printFloor))

    // Timeline
    readonly property color dot: tone(0, -8, 30)
    readonly property color dotEdge: tone(0, -6, 42)
    readonly property color alarm: "#6ee7b7"
    readonly property color alarmLabel: "#86efca"
    readonly property color alarmDot: "#34d399"
    readonly property color alarmDim: "#4aaa7a"
    readonly property color danger: "#ef4444"
    readonly property color bannerBase: "#0d0d15"
    readonly property color sleepTrack: "#1a3028"

    // Fonts ship inside the widget (contents/fonts), so it looks the same
    // whether or not they are installed on the system.
    readonly property FontLoader monoLoader: FontLoader { source: "../fonts/DMMono-Regular.ttf" }
    readonly property FontLoader monoMediumLoader: FontLoader { source: "../fonts/DMMono-Medium.ttf" }
    readonly property FontLoader titleLoader: FontLoader { source: "../fonts/Outfit.ttf" }
    readonly property FontLoader numberLoader: FontLoader { source: "../fonts/Nunito.ttf" }
    readonly property FontLoader bigLoader: FontLoader { source: "../fonts/Poppins-Bold.ttf" }

    readonly property string mono: monoLoader.status === FontLoader.Ready ? monoLoader.font.family : "monospace"
    readonly property string titleFont: titleLoader.status === FontLoader.Ready ? titleLoader.font.family : "sans-serif"
    readonly property string numberFont: numberLoader.status === FontLoader.Ready ? numberLoader.font.family : "sans-serif"
    readonly property string bigFont: bigLoader.status === FontLoader.Ready ? bigLoader.font.family : "sans-serif"
}
