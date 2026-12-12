import QtQuick

// The stretch between two rows: how long it lasts, and a "now" marker when
// the current time falls inside it.
Item {
    id: connector
    required property var theme
    required property var store
    property int gap: 0
    property bool holdsNow: false
    property bool past: false

    implicitHeight: 18

    Rectangle {
        x: 32; width: 1
        y: 1; height: parent.height - 2
        color: connector.theme.dotEdge
        opacity: connector.past ? 0.2 : 0.4
    }
    Rectangle {
        id: nowDot
        visible: connector.holdsNow
        x: 28; width: 8; height: 8; radius: 4
        anchors.verticalCenter: parent.verticalCenter
        color: connector.theme.glow
        SequentialAnimation on opacity {
            running: nowDot.visible && connector.theme.fx
            loops: Animation.Infinite
            NumberAnimation { to: 0.35; duration: 900; easing.type: Easing.InOutSine }
            NumberAnimation { to: 1; duration: 900; easing.type: Easing.InOutSine }
        }
    }
    Text {
        textFormat: Text.PlainText
        x: 48
        anchors.verticalCenter: parent.verticalCenter
        text: connector.holdsNow
              ? "now · " + connector.store.clockLine(connector.store.nowMin) + " · " + connector.store.duration(connector.store.status.untilNext) + " to go"
              : connector.store.duration(connector.gap)
        color: connector.holdsNow ? connector.theme.glow : connector.theme.dim
        opacity: connector.past && !connector.holdsNow ? 0.5 : 1
        font.family: connector.theme.mono; font.pixelSize: connector.theme.fs(10); font.weight: connector.holdsNow ? Font.Medium : Font.Normal
    }
}
