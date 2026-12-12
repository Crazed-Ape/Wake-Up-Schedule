import QtQuick
import "components"
import "components/Icons.js" as Icons
import "../code/timeline.js" as TL

// What sits in the panel. Nine layouts (Settings > Panel icon):
//   0  moon + words          "Sleep 9:50 PM"
//   1  moon + time           "9:50 PM"                       (the default)
//   2  big moon behind time  the time sits over the moon's lower third: the narrowest with a time
//   3  time only             "9:50 PM"
//   4  moon only
//   5  bedtime over alarm    two short lines, each with its own small icon
//   6  time over countdown   big moon, then "9:50 PM" above "in 2h 10m"
//   7  bed, alarm, event     all three times in a row; the one that's next is lit
//   8  sleep meter           big moon behind the hours of sleep, then bedtime above alarm
// The two-line layouts need a panel at least 30 pixels thick; thinner than
// that they fall back to layout 1.
//
// Two rules hold in every layout, whatever the spacing settings are:
//   - the moon is drawn underneath any text that reaches it;
//   - pieces of text are laid out one after another, so they never cover each other.
//
// Its colour follows the night: calm until bedtime, the sleep colours once
// bedtime has passed, bright during the morning routine.
Item {
    id: compact
    required property var theme
    required property var store
    property int layout: 1
    property bool vertical: false     // true in a panel on the left or right edge
    property bool tint: true
    property bool bold: true
    property int fontSize: 0          // 0: fit the panel
    property int moonScale: 80        // the moon's size, as a percentage of the panel's thickness
    property int moonShadow: 45       // how dark the shadow under the moon is, 0 to 100
    property int moonGap: 5           // pixels between the moon and the text beside it; below zero the text moves over the moon
    property int textGap: 4           // pixels between separate pieces of text; never below zero, so text can't cover text
    property int textOnMoon: 74       // where text that sits on the moon goes, as a percentage of the way down it
    property string systemFont: ""    // set to use the desktop's font instead of the widget's
    property color textColor: "white"
    property color panelColor: "#31363b"   // the panel behind the icon (the desktop theme's background colour)
    property bool updateWaiting: false
    property bool middleClickSwitches: true
    property bool wheelSwitches: false
    signal clicked()

    readonly property var headline: store.headline
    // The alert (Settings > Panel icon > Alert): red, a slow pulse, or both, while the night needs attention.
    property bool alert: false
    property bool alertRed: false
    property bool alertPulse: false
    readonly property color alertColor: "#ff6b6b"
    property real pulse: 1
    opacity: alert && alertPulse ? pulse : 1
    SequentialAnimation on pulse {
        running: compact.alert && compact.alertPulse
        loops: Animation.Infinite
        onRunningChanged: if (!running) compact.pulse = 1
        NumberAnimation { to: 0.35; duration: 900; easing.type: Easing.InOutSine }
        NumberAnimation { to: 1; duration: 900; easing.type: Easing.InOutSine }
    }
    readonly property color tone: readable(alert && alertRed ? alertColor
                                : headline.tone === "off" ? Qt.alpha(textColor, 0.55)
                                : !tint ? textColor
                                : headline.tone === "sleep" ? Qt.lighter(TL.sleepLook(headline.hours).color, 1.3)
                                : headline.tone === "go" ? theme.alarm : textColor, 4.5)
    readonly property color moonColor: readable(alert && alertRed ? alertColor
                                     : headline.tone === "off" ? Qt.alpha(textColor, 0.4)
                                     : tint && headline.tone === "calm" ? "#f5d97a" : tone, 3)
    // A colour that would be hard to read on this panel is made darker (on a light panel) or lighter (on a
    // dark one), keeping its hue and saturation, until it reaches `ratio` against the panel: 4.5 to 1 for
    // text and 3 to 1 for the moon (WCAG AA). Pale greens and yellow on a light panel read at about 1.2 to 1
    // otherwise, and the short-sleep reds on a dark one at under 3 to 1. Colours that already read stay
    // exactly as they are, and faded ones (a night off) are left faded on purpose.
    function luminance(c) {
        function ch(v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }
        return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b)
    }
    function contrast(a, b) {
        var x = luminance(a), y = luminance(b)
        return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    function readable(c, ratio) {
        if (typeof c === "string") c = Qt.color(c)   // a colour written as text ("#f5d97a") has no r, g, b to read
        if (c.a < 0.99 || contrast(c, panelColor) >= ratio) return c
        var darker = luminance(textColor) < 0.5, h = Math.max(0, c.hslHue), sat = c.hslSaturation
        for (var l = c.hslLightness; l >= 0 && l <= 1; l += darker ? -0.02 : 0.02) {
            var m = Qt.hsla(h, sat, l, 1)
            if (contrast(m, panelColor) >= ratio) return m
        }
        return textColor
    }
    // The outline that keeps text readable where it sits on the moon: dark around light text, light around dark text.
    readonly property color halo: luminance(textColor) > 0.5 ? Qt.rgba(0, 0, 0, 0.85) : Qt.rgba(1, 1, 1, 0.85)
    readonly property color quiet: Qt.alpha(textColor, 0.72)

    // The short side of the panel decides what fits.
    readonly property real thickness: vertical ? width : height
    readonly property bool roomy: thickness >= 30
    readonly property bool off: headline.tone === "off"
    // The layout you picked, before the side-panel rule below.
    readonly property string wanted: {
        if (off) return "row"     // a night off is one short word, whatever the layout
        var w = ["row", "row", "stack", "row", "row", "lines", "moonLines", "strip", "moonLines"][layout] || "row"
        return !roomy && w !== "row" && w !== "strip" ? "row" : w
    }
    // In a narrow panel on a side edge, anything wider than the panel becomes the stacked moon.
    // The width comes from `measure`, a hidden copy of the picked layout, never from what is shown:
    // reading the shown one made a loop (stack fits, so the row comes back, which doesn't fit...).
    readonly property string kind: vertical && wanted !== "stack" && measure.item && measure.item.implicitWidth > width ? "stack" : wanted
    readonly property real textSize: fontSize > 0 ? fontSize : Math.max(10, Math.min(14, thickness * 0.4))
    readonly property real smallText: fontSize > 0 ? Math.max(8, fontSize - 2) : Math.max(9, Math.min(12, thickness * 0.25))
    readonly property real moonSize: Math.max(12, Math.min(thickness - 2, thickness * moonScale / 100))
    readonly property real bigMoon: Math.max(moonSize, Math.min(thickness - 2, 46))
    readonly property int pieceGap: Math.max(0, textGap)
    readonly property int lineGap: Math.max(0, textGap - 3)
    // Text that has slid over the moon gets the outline that keeps it readable there.
    readonly property bool overlapping: moonGap < 0

    // How much room to ask the panel for, along it.
    readonly property real wantedLength: content.item ? (vertical ? content.item.implicitHeight : content.item.implicitWidth) + 8 : thickness

    // ---- the pieces every layout is made of ----
    component Moon: Item {
        property real size: compact.moonSize
        property bool badge: true
        implicitWidth: size; implicitHeight: size
        PathIcon {   // a soft shadow under the moon gives it a little depth
            visible: compact.theme.fx && compact.moonShadow > 0
            x: size * 0.03; y: size * 0.06
            width: parent.size; height: parent.size
            boxWidth: 24
            path: Icons.moon; filled: true
            color: Qt.rgba(0, 0, 0, compact.moonShadow / 100)
        }
        PathIcon {
            width: parent.size; height: parent.size
            boxWidth: 24
            path: Icons.moon; filled: true
            color: compact.moonColor
        }
        Rectangle {   // a newer version is waiting
            visible: compact.updateWaiting && parent.badge
            anchors.right: parent.right; anchors.top: parent.top
            width: 6; height: 6; radius: 3
            color: compact.theme.alarmDot
            border.width: 1; border.color: Qt.rgba(0, 0, 0, 0.5)
        }
    }
    component Words: Text {
        textFormat: Text.PlainText
        property real size: compact.textSize
        property bool strong: compact.bold
        // Set on text that sits beside the moon, so it gets an outline when the gap is below zero.
        property bool besideMoon: false
        style: besideMoon && compact.overlapping ? Text.Outline : Text.Normal
        styleColor: compact.halo
        color: compact.tone
        font.family: compact.systemFont !== "" ? compact.systemFont : compact.theme.mono
        font.pixelSize: size
        font.weight: strong ? Font.Medium : Font.Normal
        font.bold: strong && compact.systemFont !== ""
    }
    // Words that sit on top of the moon: outlined, so they read against it.
    component OverWords: Words {
        color: compact.textColor     // the moon behind carries the colour; the words stay readable
        strong: true
        style: Text.Outline
        styleColor: compact.halo
    }
    component Glyph: PathIcon {
        property real size: compact.smallText
        width: size; height: size
        stroke: 1.6
        color: compact.quiet
    }

    Loader {
        id: measure
        active: compact.vertical && compact.wanted !== "stack"
        visible: false
        sourceComponent: compact.wanted === "lines" ? lines
                       : compact.wanted === "moonLines" ? moonLines
                       : compact.wanted === "strip" ? strip : row
    }
    Loader {
        id: content
        anchors.centerIn: parent
        sourceComponent: compact.kind === "stack" ? stack
                       : compact.kind === "lines" ? lines
                       : compact.kind === "moonLines" ? moonLines
                       : compact.kind === "strip" ? strip : row
    }

    // 0, 1, 3, 4: moon and/or one piece of text, side by side.
    Component {
        id: row
        Item {
            readonly property bool moonShown: compact.layout !== 3
            readonly property bool wordsShown: compact.layout !== 4
            // The text starts `moonGap` after the moon; below zero it slides over it, but never past its left edge.
            readonly property real wordsX: moonShown ? Math.max(0, compact.moonSize + compact.moonGap) : 0
            implicitWidth: wordsShown ? Math.max(moonShown ? compact.moonSize : 0, wordsX + words.implicitWidth) : compact.moonSize
            implicitHeight: Math.max(moonShown ? compact.moonSize : 0, wordsShown ? words.implicitHeight : 0)
            Moon { visible: parent.moonShown; anchors.verticalCenter: parent.verticalCenter }
            Words {
                id: words
                visible: parent.wordsShown
                x: parent.wordsX
                anchors.verticalCenter: parent.verticalCenter
                besideMoon: parent.moonShown
                text: compact.layout === 0 ? compact.headline.full : compact.headline.brief
            }
        }
    }
    // 2: a big moon with the time over its lower third.
    Component {
        id: stack
        Item {
            readonly property real moon: compact.bigMoon
            // In a side panel the time never runs past the panel's edges: it breaks onto two lines instead (9:50 / PM).
            readonly property real room: compact.vertical ? compact.width - 2 : Infinity
            implicitWidth: Math.min(Math.max(moon, words.implicitWidth), room) + 2
            implicitHeight: compact.vertical ? Math.max(moon, words.height) + 2 : compact.thickness
            Moon { size: parent.moon; anchors.horizontalCenter: parent.horizontalCenter; y: (parent.height - size) / 2 - size * 0.06 }
            OverWords {
                id: words
                anchors.horizontalCenter: parent.horizontalCenter
                width: Math.min(implicitWidth, parent.room)
                wrapMode: Text.WordWrap
                horizontalAlignment: Text.AlignHCenter
                // Its middle sits `textOnMoon` percent of the way down the moon (74: over the lower third).
                y: Math.max(0, Math.min(parent.height - height, (parent.height - parent.moon) / 2 + parent.moon * compact.textOnMoon / 100 - height / 2))   // kept inside the panel
                size: compact.fontSize > 0 ? compact.fontSize : Math.max(9, Math.min(13, compact.thickness * 0.27))
                text: compact.headline.brief
            }
        }
    }
    // 5: two short lines, each with a small icon.
    Component {
        id: lines
        Column {
            spacing: compact.lineGap
            Row {
                spacing: 4
                PathIcon { anchors.verticalCenter: parent.verticalCenter; width: compact.smallText + 1; height: width; boxWidth: 24; path: Icons.moon; filled: true; color: compact.moonColor }
                Words { size: compact.smallText + 1; text: compact.headline.brief }
            }
            Row {
                spacing: 4
                Glyph { anchors.verticalCenter: parent.verticalCenter; size: compact.smallText + 1; path: compact.headline.stage === 2 ? Icons.flag : Icons.bell }
                Words { size: compact.smallText + 1; strong: false; color: compact.quiet; text: compact.headline.stage === 2 ? compact.headline.event : compact.headline.alarm }
            }
        }
    }
    // 6 and 8: a big moon, then two lines. In 8 the hours of sleep sit on the moon.
    Component {
        id: moonLines
        Item {
            id: box
            readonly property bool meter: compact.layout === 8
            readonly property real moonBox: Math.max(compact.bigMoon, meter ? hours.implicitWidth : 0)
            // The two lines start `moonGap` after the moon. Below zero they slide over it, but they stop
            // short of the hours written on the moon, so text never covers text.
            readonly property real linesX: Math.max(meter ? hours.x + hours.implicitWidth + compact.pieceGap : 0, moonBox + compact.moonGap)
            implicitWidth: Math.max(moonBox, linesX + lines.implicitWidth)
            implicitHeight: compact.vertical ? Math.max(compact.bigMoon, lines.implicitHeight) : compact.thickness
            Moon { size: compact.bigMoon; x: (box.moonBox - size) / 2; anchors.verticalCenter: parent.verticalCenter }
            OverWords {
                id: hours
                visible: box.meter
                x: (box.moonBox - implicitWidth) / 2
                y: Math.max(0, Math.min(box.height - height, (box.height - compact.bigMoon) / 2 + compact.bigMoon * compact.textOnMoon / 100 - height / 2))
                size: Math.max(9, Math.min(13, compact.thickness * 0.27))
                // Before bedtime: the hours you're aiming for. After it: what's left. After the alarm: time to the next step.
                text: compact.headline.stage === 0 ? compact.store.sleepHours + "h"
                    : compact.headline.stage === 1 ? compact.headline.sleepNow.replace(" ", "") : compact.headline.brief
            }
            Column {
                id: lines
                x: box.linesX
                anchors.verticalCenter: parent.verticalCenter
                spacing: compact.lineGap
                Words {
                    besideMoon: true
                    size: box.meter ? compact.smallText + 1 : compact.textSize
                    text: box.meter ? (compact.headline.stage === 2 ? compact.headline.second : "bed " + compact.headline.bed) : compact.headline.brief
                    elide: Text.ElideRight
                    width: Math.min(implicitWidth, 140)
                }
                Words {
                    besideMoon: true
                    size: compact.smallText + (box.meter ? 1 : 0); strong: false; color: compact.quiet
                    text: box.meter ? (compact.headline.stage === 2 ? "event " + compact.headline.event : "alarm " + compact.headline.alarm) : compact.headline.second
                    elide: Text.ElideRight
                    width: Math.min(implicitWidth, 140)
                }
            }
        }
    }
    // 7: bedtime, alarm and event in a row. The one that's next is lit.
    Component {
        id: strip
        Row {
            spacing: compact.pieceGap
            readonly property int stage: compact.headline.stage
            PathIcon { anchors.verticalCenter: parent.verticalCenter; width: compact.textSize + 2; height: width; boxWidth: 24; path: Icons.moon; filled: true; color: parent.stage === 0 ? compact.moonColor : compact.quiet }
            Words { anchors.verticalCenter: parent.verticalCenter; text: compact.headline.bed; strong: parent.stage === 0 && compact.bold; color: parent.stage === 0 ? compact.tone : compact.quiet }
            Words { anchors.verticalCenter: parent.verticalCenter; text: "›"; color: compact.quiet; strong: false }
            Glyph { anchors.verticalCenter: parent.verticalCenter; size: compact.textSize; path: Icons.bell; color: parent.stage === 1 ? compact.tone : compact.quiet }
            Words { anchors.verticalCenter: parent.verticalCenter; text: compact.headline.alarm; strong: parent.stage === 1 && compact.bold; color: parent.stage === 1 ? compact.tone : compact.quiet }
            Words { anchors.verticalCenter: parent.verticalCenter; text: "›"; color: compact.quiet; strong: false }
            Glyph { anchors.verticalCenter: parent.verticalCenter; size: compact.textSize; path: Icons.flag; color: parent.stage === 2 ? compact.tone : compact.quiet }
            Words { anchors.verticalCenter: parent.verticalCenter; text: compact.headline.event; strong: parent.stage === 2 && compact.bold; color: parent.stage === 2 ? compact.tone : compact.quiet }
        }
    }

    MouseArea {
        anchors.fill: parent
        acceptedButtons: Qt.LeftButton | Qt.MiddleButton
        onClicked: mouse => {
            if (mouse.button === Qt.MiddleButton) { if (compact.middleClickSwitches) compact.store.cycle(1) }
            else compact.clicked()
        }
        onWheel: wheel => {
            if (!compact.wheelSwitches) { wheel.accepted = false; return }
            compact.store.cycle(wheel.angleDelta.y > 0 ? -1 : 1)
        }
    }
}
