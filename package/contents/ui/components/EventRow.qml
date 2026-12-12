import QtQuick

// The last row: the event itself. Its name can be changed here; its time is
// the event time at the top of the card.
Item {
    id: row
    required property var theme
    required property var store
    property bool readOnly: false

    width: parent ? parent.width : 0
    implicitHeight: Math.max(36, name.height + 16)

    GlossDot {
        x: 28
        anchors.verticalCenter: parent.verticalCenter
        theme: row.theme
        color: row.theme.alarmDot; edge: "#5eedb5"
    }
    RowLabel {
        id: name
        x: 48
        width: clock.x - x - 10
        anchors.verticalCenter: parent.verticalCenter
        theme: row.theme
        strong: true
        readOnly: row.readOnly
        name: "Rename the event (" + row.store.liveEventLabel + ")"
        value: row.store.liveEventLabel
        onEdited: text => row.store.setEventLabel(text)
    }
    ClockText {
        id: clock
        anchors.right: parent.right; anchors.rightMargin: 28
        anchors.verticalCenter: parent.verticalCenter
        theme: row.theme; store: row.store
        minutes: row.store.liveEventMin
        color: row.theme.alarm; periodColor: row.theme.alarmDot
    }
}
