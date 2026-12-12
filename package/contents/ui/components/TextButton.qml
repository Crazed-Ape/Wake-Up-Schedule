import QtQuick

// A small raised button with words on it.
Item {
    id: button
    required property var theme
    property string text
    property bool strong: false
    // What a screen reader says, when the words on the button aren't enough alone.
    property string name: text
    signal clicked()

    width: label.implicitWidth + 22; height: 25

    Rectangle { y: 2; width: parent.width; height: 23; radius: 7; color: button.theme.fx ? Qt.darker(button.theme.fieldBg, 1.6) : "transparent" }
    Rectangle {
        id: key
        y: area.pressed ? 2 : 0
        width: parent.width; height: 23; radius: 7
        border.width: 1
        border.color: area.containsMouse ? button.theme.glowEdge : button.strong ? button.theme.bright : button.theme.line
        readonly property color face: button.strong ? button.theme.buttonBg : button.theme.fieldBg
        gradient: Gradient {
            GradientStop { position: 0; color: button.theme.lift(key.face, area.pressed ? 1.0 : 1.4) }
            GradientStop { position: 1; color: key.face }
        }
        Text {
            id: label
            anchors.centerIn: parent
            text: button.text
            color: area.containsMouse || button.strong ? button.theme.text : button.theme.label
            font.family: button.theme.mono; font.pixelSize: button.theme.fs(10); font.weight: Font.Medium
        }
    }
    MouseArea {
        id: area
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: button.clicked()
    }
    Press { theme: button.theme; name: button.name; ringRadius: 9; onActivated: button.clicked() }
}
