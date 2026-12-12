import QtQuick

// One of the "-5" / "+1" keys. Hold it down and it keeps going.
Item {
    id: button
    required property var theme
    property int amount: 1
    signal nudged(int amount)

    width: 40; height: 31

    Rectangle {   // the key's side, which shows until it's pressed down
        y: 2; width: parent.width; height: 29; radius: 8
        color: button.theme.fx ? Qt.darker(button.theme.fieldBg, 1.6) : "transparent"
    }
    Rectangle {
        id: key
        y: area.pressed ? 2 : 0
        width: parent.width; height: 29; radius: 8
        border.width: 1
        border.color: area.containsMouse ? button.theme.bright : button.theme.line
        readonly property color face: area.containsMouse ? button.theme.buttonBg : button.theme.fieldBg
        gradient: Gradient {
            GradientStop { position: 0; color: button.theme.lift(key.face, area.pressed ? 1.0 : 1.35) }
            GradientStop { position: 1; color: key.face }
        }
        Text {
            anchors.centerIn: parent
            text: (button.amount < 0 ? "−" : "+") + Math.abs(button.amount)
            color: area.containsMouse ? button.theme.text : button.theme.label
            font.family: button.theme.mono; font.pixelSize: button.theme.fs(12); font.weight: Font.Medium
        }
    }
    Press {
        theme: button.theme
        name: (button.amount < 0 ? "Earlier " : "Later ") + Math.abs(button.amount) + (Math.abs(button.amount) === 1 ? " minute" : " minutes")
        ringRadius: 10
        onActivated: button.nudged(button.amount)
    }
    MouseArea {
        id: area
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onPressed: { button.nudged(button.amount); hold.interval = 380; hold.start() }
        onReleased: hold.stop()
        onCanceled: hold.stop()
        onExited: hold.stop()
    }
    Timer {
        id: hold
        repeat: true
        onTriggered: { interval = 110; button.nudged(button.amount) }
    }
}
