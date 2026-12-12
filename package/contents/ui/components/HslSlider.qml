import QtQuick

// A slider whose track shows what each position would give you.
Item {
    id: slider
    required property var theme
    property string label
    property real from: 0
    property real to: 100
    property real value: 0
    // Colours along the track, left to right.
    property var stops: ["black", "white"]
    signal moved(real value)

    implicitHeight: 18

    // From the keyboard: Left and Right move it one step, Shift ten.
    function step(by) { var v = Math.max(from, Math.min(to, Math.round(value + by))); if (v !== value) moved(v) }

    Text {
        id: name
        anchors.verticalCenter: parent.verticalCenter
        width: 70
        text: slider.label
        color: slider.theme.caption
        font.family: slider.theme.mono; font.pixelSize: slider.theme.fs(10)
    }
    Rectangle {
        id: track
        anchors.left: name.right; anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter
        height: 8; radius: 4
        border.width: 1; border.color: Qt.rgba(0, 0, 0, 0.4)
        color: "transparent"
        Canvas {
            anchors.fill: parent; anchors.margins: 1
            property var stops: slider.stops
            onStopsChanged: requestPaint()
            onWidthChanged: requestPaint()
            onPaint: {
                var ctx = getContext("2d")
                ctx.reset()
                var g = ctx.createLinearGradient(0, 0, width, 0)
                for (var i = 0; i < stops.length; i++)
                    g.addColorStop(i / (stops.length - 1), stops[i])
                ctx.fillStyle = g
                ctx.beginPath()
                ctx.roundedRect(0, 0, width, height, height / 2, height / 2)
                ctx.fill()
            }
        }

        Rectangle {
            x: (slider.value - slider.from) / (slider.to - slider.from) * (track.width - width)
            anchors.verticalCenter: parent.verticalCenter
            width: 14; height: 14; radius: 7
            color: "#f0f0f8"
            border.width: 1; border.color: Qt.rgba(0, 0, 0, 0.5)
            Rectangle { x: 3; y: 2; width: 6; height: 4; radius: 2; color: "white"; opacity: slider.theme.fx ? 0.9 : 0 }
        }
        Press {
            theme: slider.theme; ringInset: -4
            role: Accessible.Slider
            pressKeys: false
            name: slider.label
            value: slider.value; from: slider.from; to: slider.to
            Keys.onLeftPressed: event => slider.step(event.modifiers & Qt.ShiftModifier ? -10 : -1)
            Keys.onDownPressed: event => slider.step(event.modifiers & Qt.ShiftModifier ? -10 : -1)
            Keys.onRightPressed: event => slider.step(event.modifiers & Qt.ShiftModifier ? 10 : 1)
            Keys.onUpPressed: event => slider.step(event.modifiers & Qt.ShiftModifier ? 10 : 1)
            Accessible.onIncreaseAction: slider.step(1)
            Accessible.onDecreaseAction: slider.step(-1)
        }
        MouseArea {
            anchors.fill: parent; anchors.margins: -6
            cursorShape: Qt.PointingHandCursor
            function pick(x) {
                var t = Math.max(0, Math.min(1, (x - 6 - 7) / (track.width - 14)))
                slider.moved(Math.round(slider.from + t * (slider.to - slider.from)))
            }
            onPressed: mouse => pick(mouse.x)
            onPositionChanged: mouse => { if (pressed) pick(mouse.x) }
        }
    }
}
