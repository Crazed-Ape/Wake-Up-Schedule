import QtQuick

// A row's name. Click to rename it; Enter or clicking away finishes.
InlineEdit {
    id: label
    required property var theme
    property bool strong: false

    color: activeFocus ? "#e8eaf6" : strong ? theme.alarmLabel : theme.label
    font.family: theme.mono
    font.pixelSize: theme.fs(strong ? 13.5 : 13)
    font.weight: strong ? Font.Bold : Font.Normal
    font.letterSpacing: 0.3
    selectionColor: theme.titleBar
    selectedTextColor: theme.text

    Rectangle {
        anchors.left: parent.left; anchors.right: parent.right; anchors.top: parent.bottom
        anchors.topMargin: 1
        height: 1
        color: Qt.rgba(1, 1, 1, 0.15)
        visible: label.activeFocus
    }
}
