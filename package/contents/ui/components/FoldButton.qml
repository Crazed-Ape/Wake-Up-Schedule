import QtQuick
import "Icons.js" as Icons

// The small round button that folds the When to Sleep box to one row
// (`open` true: the box is open, the chevron points up) and opens it again.
Rectangle {
    id: fb
    required property var theme
    property bool open: true
    signal clicked()

    width: 22; height: 22; radius: 11
    color: fbArea.containsMouse ? Qt.rgba(1, 1, 1, 0.08) : "transparent"
    border.width: 1
    border.color: fbArea.containsMouse ? theme.accent : theme.line

    PathIcon {
        anchors.centerIn: parent
        width: 14; height: 14
        path: Icons.chevronDown
        rotation: fb.open ? 180 : 0
        color: fbArea.containsMouse ? fb.theme.accent : fb.theme.dim
    }
    MouseArea {
        id: fbArea
        anchors.fill: parent; anchors.margins: -5
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: fb.clicked()
    }
    Press {
        id: press
        theme: fb.theme; ringRadius: 14
        name: fb.open ? "Fold the sleep box to one row" : "Show the whole sleep box"
        onActivated: fb.clicked()
    }
    Tip { theme: fb.theme; shown: fbArea.containsMouse || press.activeFocus; text: fb.open ? "Fold to one row" : "Show the whole box" }
}
