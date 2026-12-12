import QtQuick

// A short message over the bottom of the card. It can carry one button
// (Undo, Restart...), and stays longer when it does.
Rectangle {
    id: toast
    required property var theme
    property var action: null
    // Never wider than the card: longer messages wrap, and stay up long enough to read.
    readonly property real maxWidth: parent ? parent.width - 24 : 400

    function show(message, actionLabel, action) {
        label.text = message
        button.text = actionLabel || ""
        toast.action = action || null
        stay.duration = Math.max(actionLabel ? 7000 : 3200, Math.min(9000, message.length * 55))
        life.restart()
    }
    function dismiss() { life.stop(); opacity = 0 }
    // Its button, from the keyboard (Ctrl+Z on the card) as from a click.
    readonly property bool canAct: visible && action !== null && button.text !== ""
    function act() { var run = toast.action; toast.dismiss(); if (run) run() }

    // A screen reader reads it out when it shows.
    Accessible.role: Accessible.AlertMessage
    Accessible.name: label.text + (button.text ? ". " + button.text + " with Ctrl+Z" : "")

    width: row.implicitWidth + 24; height: row.implicitHeight + 14
    radius: 9
    color: "#0d0d15"
    border.width: 1; border.color: theme.bright
    opacity: 0
    visible: opacity > 0

    Row {
        id: row
        anchors.centerIn: parent
        spacing: 10
        Text {
            id: label
            anchors.verticalCenter: parent.verticalCenter
            width: Math.min(implicitWidth, toast.maxWidth - 24 - (button.visible ? button.implicitWidth + row.spacing : 0))
            wrapMode: Text.WordWrap
            color: toast.theme.text
            font.family: toast.theme.mono; font.pixelSize: toast.theme.fs(11)
        }
        Text {
            id: button
            visible: text !== ""
            anchors.verticalCenter: parent.verticalCenter
            color: buttonArea.containsMouse ? toast.theme.text : toast.theme.alarm
            font.family: toast.theme.mono; font.pixelSize: toast.theme.fs(11); font.weight: Font.Medium; font.underline: true
            MouseArea {
                id: buttonArea
                anchors.fill: parent; anchors.margins: -6
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: toast.act()
            }
            Press {
                id: buttonPress
                theme: toast.theme; ringInset: -5; ringRadius: 6
                enabled: button.visible
                name: button.text
                onActivated: toast.act()
            }
        }
    }
    SequentialAnimation {
        id: life
        // It waits while the pointer or the keyboard is on its button, so there's time to use it.
        paused: running && (buttonArea.containsMouse || buttonPress.activeFocus)
        NumberAnimation { target: toast; property: "opacity"; to: 1; duration: 150 }
        PauseAnimation { id: stay; duration: 3200 }
        NumberAnimation { target: toast; property: "opacity"; to: 0; duration: 400 }
    }
}
