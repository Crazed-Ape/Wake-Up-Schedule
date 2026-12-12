import QtQuick
import "../../code/timeline.js" as TL

// The Angle control: a dial for the direction the background flows in, 0 to 359 degrees.
// The knob on the ring sits where a positive Flow goes (0 degrees: straight down, turning
// clockwise); the arrow in the middle shows where the background is actually heading now, and
// grows with its speed. Drag round the ring (it clicks to every 45 degrees; hold Shift to move
// freely), scroll over it, or use the arrow keys once it's clicked. Double-click: back to 0.
Item {
    id: dial
    required property var theme
    property real angle: 0
    property real flow: 0
    signal moved(real angle)
    readonly property bool hovered: area.containsMouse && !area.pressed

    implicitWidth: 60; implicitHeight: 60
    activeFocusOnTab: true
    Accessible.role: Accessible.Dial
    Accessible.name: "Angle, " + Math.round(angle) + " degrees"
    Accessible.focusable: true
    Accessible.onIncreaseAction: set(angle + 1)
    Accessible.onDecreaseAction: set(angle - 1)

    readonly property real r: Math.min(width, height) / 2
    readonly property real ringR: r - 7
    // Where the knob sits: the direction a positive flow heads in.
    readonly property var at: TL.flowHeading(angle)
    readonly property real heading: angle + (flow < 0 ? 180 : 0)

    function set(a) { a = TL.cleanAngle(a); if (a !== angle) moved(a) }
    Keys.onLeftPressed: event => set(angle - (event.modifiers & Qt.ShiftModifier ? 15 : 1))
    Keys.onRightPressed: event => set(angle + (event.modifiers & Qt.ShiftModifier ? 15 : 1))
    Keys.onDownPressed: event => set(angle - (event.modifiers & Qt.ShiftModifier ? 15 : 1))
    Keys.onUpPressed: event => set(angle + (event.modifiers & Qt.ShiftModifier ? 15 : 1))

    Rectangle {   // the dish, set into the drawer
        anchors.centerIn: parent
        width: dial.r * 2; height: width; radius: width / 2
        border.width: 1; border.color: Qt.rgba(0, 0, 0, 0.5)
        gradient: Gradient {
            GradientStop { position: 0; color: dial.theme.sink(dial.theme.fieldBg, 1.25) }
            GradientStop { position: 1; color: dial.theme.lift(dial.theme.fieldBg, 1.15) }
        }
    }
    Rectangle {   // a glow round the rim while it's held or focused
        anchors.centerIn: parent
        width: dial.r * 2 + 4; height: width; radius: width / 2
        color: "transparent"
        border.width: 2; border.color: dial.theme.glow
        opacity: area.pressed ? 0.45 : dial.activeFocus ? 0.25 : 0
        Behavior on opacity { NumberAnimation { duration: 120 } }
    }
    Canvas {   // the ticks: every 30 degrees, longer every 90
        id: ticks
        anchors.fill: parent
        property color ink: dial.theme.bright
        onInkChanged: requestPaint()
        onPaint: {
            var c = getContext("2d"); c.reset()
            var cx = width / 2, cy = height / 2
            c.strokeStyle = ink; c.lineCap = "round"
            for (var i = 0; i < 12; i++) {
                var a = i * Math.PI / 6, major = i % 3 === 0
                var r1 = dial.ringR + (major ? 3.5 : 2.5), r0 = dial.ringR - (major ? 2.5 : 1)
                c.globalAlpha = major ? 0.55 : 0.28; c.lineWidth = major ? 1.4 : 1
                c.beginPath()
                c.moveTo(cx - Math.sin(a) * r0, cy + Math.cos(a) * r0)
                c.lineTo(cx - Math.sin(a) * r1, cy + Math.cos(a) * r1)
                c.stroke()
            }
        }
    }
    Item {   // the arrow: where the background is heading, as long as it's fast
        anchors.centerIn: parent
        width: 2; height: 2
        rotation: dial.heading
        Behavior on rotation { enabled: !area.pressed; RotationAnimation { duration: 160; direction: RotationAnimation.Shortest } }
        readonly property real len: dial.flow === 0 ? 0 : 7 + (dial.ringR - 13) * Math.min(1, Math.abs(dial.flow) / 100)
        Rectangle {
            x: 0; y: 0
            width: 2; height: parent.len; radius: 1
            color: dial.theme.glowEdge
            antialiasing: true
        }
        PathIcon {   // the head
            x: -3; y: parent.len - 5
            width: 8; height: 7; boxWidth: 8; boxHeight: 7
            visible: parent.len > 0
            path: "M0 0L8 0L4 7Z"; filled: true
            color: dial.theme.glowEdge
        }
    }
    Rectangle {   // the hub
        anchors.centerIn: parent
        width: 6; height: 6; radius: 3
        color: dial.flow === 0 ? dial.theme.bright : dial.theme.glowEdge
    }
    Rectangle {   // the knob on the ring
        x: dial.width / 2 + dial.at.x * dial.ringR - width / 2
        y: dial.height / 2 + dial.at.y * dial.ringR - height / 2
        width: 12; height: 12; radius: 6
        scale: area.pressed ? 1.15 : area.containsMouse ? 1.07 : 1
        Behavior on scale { NumberAnimation { duration: 110 } }
        border.width: 1; border.color: area.containsMouse || area.pressed ? dial.theme.glowEdge : Qt.rgba(0, 0, 0, 0.55)
        gradient: Gradient {
            GradientStop { position: 0; color: "#ffffff" }
            GradientStop { position: 1; color: "#cfd5e3" }
        }
    }
    MouseArea {
        id: area
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        preventStealing: true
        function pick(mouse) {
            var dx = mouse.x - width / 2, dy = mouse.y - height / 2
            if (dx * dx + dy * dy < 9) return   // too near the middle to tell a direction
            var a = Math.atan2(-dx, dy) * 180 / Math.PI
            if (!(mouse.modifiers & Qt.ShiftModifier)) {
                var snap = Math.round(a / 45) * 45
                if (Math.abs(a - snap) < 6) a = snap
            }
            dial.set(Math.round(a))
        }
        onPressed: mouse => { dial.forceActiveFocus(); pick(mouse) }
        onPositionChanged: mouse => { if (pressed) pick(mouse) }
        onDoubleClicked: dial.moved(0)
        onWheel: wheel => dial.set(dial.angle + (wheel.angleDelta.y + wheel.angleDelta.x > 0 ? 5 : -5))
    }
}
