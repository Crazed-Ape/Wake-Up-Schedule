import QtQuick

// A soft shadow (and a faint coloured glow) behind a rounded box.
// Make it `spread` bigger than the box on every side.
//
// It is built from a stack of see-through rounded rectangles, each a little
// larger than the last, so the edges fade out. Nothing is painted or blurred:
// resizing it costs nothing, which matters because the card changes height
// whenever a row is opened. (An earlier version painted a blurred shadow on a
// Canvas and froze the card for a moment on every resize.)
Item {
    id: shadow
    property real spread: 26
    property real radius: 20
    property color glow: "transparent"
    // 0 to 1: how dark the shadow is, and how strong the coloured glow.
    property real darkness: 0.6
    property real glowStrength: 0.5
    readonly property int layers: 12

    Repeater {   // the coloured glow, even all round
        model: shadow.glowStrength > 0 ? 6 : 0
        Rectangle {
            required property int index
            readonly property real grow: shadow.spread * 0.9 * (index + 1) / 6
            x: shadow.spread - grow; y: shadow.spread - grow
            width: shadow.width - 2 * x; height: shadow.height - 2 * y
            radius: shadow.radius + grow
            color: Qt.rgba(shadow.glow.r, shadow.glow.g, shadow.glow.b, 0.044 * shadow.glowStrength)
        }
    }
    Repeater {   // the shadow, falling a little below the box
        model: shadow.darkness > 0 ? shadow.layers : 0
        Rectangle {
            required property int index
            readonly property real grow: shadow.spread * 0.75 * (index + 1) / shadow.layers
            x: shadow.spread - grow; y: shadow.spread - grow + shadow.spread * 0.22
            width: shadow.width - 2 * x; height: shadow.height - 2 * (shadow.spread - grow)
            radius: shadow.radius + grow
            color: Qt.rgba(0, 0, 0, 0.083 * shadow.darkness)
        }
    }
}
