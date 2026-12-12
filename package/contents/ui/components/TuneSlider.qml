import QtQuick
import "Icons.js" as Icons

// A slider for the background drawer: a label, a track that fills toward the knob, and the value.
// Drag or click the track, scroll over it, or use the arrow keys once it's clicked (Shift: bigger
// steps). Double-click puts it back to `resetTo`. With `centered`, the track fills from its middle
// and the knob clicks into place at 0.
Item {
    id: slider
    required property var theme
    property string label
    property real from: 0
    property real to: 100
    property real value: 0
    property real resetTo: 0
    property bool centered: false
    property string readout: Math.round(value)
    property string tip
    // When 0 or more: small arrows at each end show which way the low and high ends move the
    // background, turned by this many degrees (the Angle control).
    property real arrowAngle: -1
    // Keep the arrows' room even without arrows, so tracks line up with a slider that has them.
    property bool arrowRoom: arrowAngle >= 0
    signal moved(real value)

    implicitHeight: 22
    activeFocusOnTab: true
    Accessible.role: Accessible.Slider
    Accessible.name: label
    Accessible.focusable: true
    Accessible.onIncreaseAction: set(value + 1)
    Accessible.onDecreaseAction: set(value - 1)

    readonly property real span: to - from
    function set(v) {
        v = Math.max(from, Math.min(to, Math.round(v)))
        if (centered && Math.abs(v) <= span * 0.02) v = 0   // a soft detent at the middle
        if (v !== value) moved(v)
    }
    Keys.onLeftPressed: event => set(value - (event.modifiers & Qt.ShiftModifier ? 10 : 1))
    Keys.onRightPressed: event => set(value + (event.modifiers & Qt.ShiftModifier ? 10 : 1))
    Keys.onDownPressed: event => set(value - (event.modifiers & Qt.ShiftModifier ? 10 : 1))
    Keys.onUpPressed: event => set(value + (event.modifiers & Qt.ShiftModifier ? 10 : 1))

    Text {
        id: name
        anchors.verticalCenter: parent.verticalCenter
        width: 70
        text: slider.label
        color: slider.activeFocus || area.containsMouse ? slider.theme.label : slider.theme.caption
        font.family: slider.theme.mono; font.pixelSize: 10
    }
    PathIcon {
        id: lowArrow
        opacity: slider.arrowAngle >= 0 ? 1 : 0
        anchors.left: name.right; anchors.verticalCenter: parent.verticalCenter
        width: slider.arrowRoom ? 11 : 0; height: 11
        path: Icons.up; stroke: 1.6
        rotation: slider.arrowAngle
        color: slider.value < 0 ? slider.theme.glowEdge : slider.theme.dim
        Behavior on rotation { RotationAnimation { duration: 140; direction: RotationAnimation.Shortest } }
    }
    Item {
        id: lane
        anchors.left: lowArrow.right; anchors.leftMargin: slider.arrowRoom ? 5 : 0
        anchors.right: highArrow.left; anchors.rightMargin: slider.arrowRoom ? 5 : 0
        anchors.verticalCenter: parent.verticalCenter
        height: 22
        readonly property real knobX: (slider.value - slider.from) / slider.span * (width - 14)
        readonly property real zeroX: slider.centered ? (0 - slider.from) / slider.span * (width - 14) : 0

        Rectangle {   // the groove, set into the drawer
            id: groove
            x: 0; width: parent.width
            anchors.verticalCenter: parent.verticalCenter
            height: 6; radius: 3
            color: slider.theme.fieldBg
            border.width: 1; border.color: Qt.rgba(0, 0, 0, 0.45)
            Rectangle { x: 3; y: 1; width: parent.width - 6; height: 1; color: slider.theme.shade; opacity: 0.8 }
        }
        Rectangle {   // the fill, from the start (or the middle) to the knob
            anchors.verticalCenter: parent.verticalCenter
            x: Math.min(lane.zeroX, lane.knobX) + 7
            width: Math.abs(lane.knobX - lane.zeroX)
            height: 4; radius: 2
            gradient: Gradient {
                orientation: Gradient.Horizontal
                GradientStop { position: 0; color: slider.theme.tone(0, 20, 18) }
                GradientStop { position: 1; color: slider.theme.glowEdge }
            }
            opacity: 0.9
        }
        Rectangle {   // the middle mark
            visible: slider.centered
            x: lane.zeroX + 7 - 0.5; anchors.verticalCenter: parent.verticalCenter
            width: 1; height: 10
            color: slider.value === 0 ? slider.theme.glowEdge : slider.theme.bright
            opacity: 0.6
        }
        Rectangle {   // a soft halo while it's held or focused
            x: lane.knobX - 4; anchors.verticalCenter: parent.verticalCenter
            width: 22; height: 22; radius: 11
            color: slider.theme.glow
            opacity: area.pressed ? 0.35 : slider.activeFocus ? 0.18 : 0
            Behavior on opacity { NumberAnimation { duration: 120 } }
        }
        Rectangle {   // the knob, lit from above
            x: lane.knobX; anchors.verticalCenter: parent.verticalCenter
            width: 14; height: 14; radius: 7
            scale: area.pressed ? 1.12 : area.containsMouse ? 1.06 : 1
            Behavior on scale { NumberAnimation { duration: 110 } }
            border.width: 1; border.color: area.containsMouse || area.pressed ? slider.theme.glowEdge : Qt.rgba(0, 0, 0, 0.55)
            gradient: Gradient {
                GradientStop { position: 0; color: "#ffffff" }
                GradientStop { position: 1; color: "#cfd5e3" }
            }
            Rectangle { x: 3; y: 2; width: 6; height: 4; radius: 2; color: "white"; opacity: slider.theme.fx ? 0.9 : 0 }
        }
        MouseArea {
            id: area
            anchors.fill: parent; anchors.topMargin: -4; anchors.bottomMargin: -4
            hoverEnabled: true
            cursorShape: Qt.PointingHandCursor
            preventStealing: true
            function pick(x) { slider.set(slider.from + Math.max(0, Math.min(1, (x - 7) / (lane.width - 14))) * slider.span) }
            onPressed: mouse => { slider.forceActiveFocus(); pick(mouse.x) }
            onPositionChanged: mouse => { if (pressed) pick(mouse.x) }
            onDoubleClicked: slider.moved(slider.resetTo)
            onWheel: wheel => slider.set(slider.value + (wheel.angleDelta.y + wheel.angleDelta.x > 0 ? 1 : -1) * Math.max(1, slider.span / 40))
        }
    }
    PathIcon {
        id: highArrow
        opacity: slider.arrowAngle >= 0 ? 1 : 0
        anchors.right: valueText.left; anchors.rightMargin: 6; anchors.verticalCenter: parent.verticalCenter
        width: slider.arrowRoom ? 11 : 0; height: 11
        path: Icons.up; stroke: 1.6
        rotation: slider.arrowAngle + 180
        color: slider.value > 0 ? slider.theme.glowEdge : slider.theme.dim
        Behavior on rotation { RotationAnimation { duration: 140; direction: RotationAnimation.Shortest } }
    }
    Text {
        id: valueText
        anchors.right: parent.right; anchors.verticalCenter: parent.verticalCenter
        width: 40
        horizontalAlignment: Text.AlignRight
        text: slider.readout
        color: slider.theme.label
        font.family: slider.theme.mono; font.pixelSize: 10
    }
    Tip { theme: slider.theme; target: name; shown: area.containsMouse && !area.pressed && slider.tip !== ""; text: slider.tip }
}
