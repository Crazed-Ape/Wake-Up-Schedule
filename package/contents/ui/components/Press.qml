import QtQuick

// The keyboard and screen-reader half of a clickable part. Put one beside the part's MouseArea and
// connect `activated` to what a click does: Tab then reaches the part, Space or Enter presses it, a
// ring shows where the keyboard is, and a screen reader hears its name and role.
//
// It fills its parent by default and takes no mouse input, so the MouseArea keeps working as before.
Item {
    id: press
    required property var theme
    property string name
    property string description: ""
    property int role: Accessible.Button
    property bool checkable: false
    property bool checked: false
    // The ring: how far outside the part it sits (negative is outside) and how round it is.
    property real ringInset: -3
    property real ringRadius: 6
    signal activated()

    anchors.fill: parent
    activeFocusOnTab: enabled && visible
    // Space and Enter press it; a part that does something else with keys (a slider) sets this false.
    property bool pressKeys: true
    // For a slider: where it is and how far it goes, read out by a screen reader.
    property real value: 0
    property real from: 0
    property real to: 0

    Accessible.role: role
    Accessible.name: name
    Accessible.description: description
    Accessible.focusable: true
    Accessible.focused: activeFocus
    Accessible.checkable: checkable
    Accessible.checked: checked
    Accessible.onPressAction: activated()
    Accessible.onToggleAction: activated()

    Keys.onSpacePressed: event => { if (pressKeys) { activated(); event.accepted = true } else event.accepted = false }
    Keys.onReturnPressed: event => { if (pressKeys) { activated(); event.accepted = true } else event.accepted = false }
    Keys.onEnterPressed: event => { if (pressKeys) { activated(); event.accepted = true } else event.accepted = false }

    Rectangle {
        objectName: "focusRing"
        anchors.fill: parent; anchors.margins: press.ringInset
        radius: press.ringRadius
        color: "transparent"
        border.width: 2; border.color: press.theme.focusRing
        visible: press.activeFocus
        // A dark line outside the light one, so the ring shows on a light background too.
        Rectangle {
            anchors.fill: parent; anchors.margins: -1
            radius: parent.radius + 1
            color: "transparent"
            border.width: 1; border.color: press.theme.focusHalo
        }
    }
}
