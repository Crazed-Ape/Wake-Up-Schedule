import QtQuick

// The round buttons in the title bar: lit from above, and they sink a
// little when pressed.
Item {
    id: button
    required property var theme
    property string iconPath
    property string tip
    property bool on: false
    // A filled dot of this colour instead of the icon (the colours button).
    property color dot: "transparent"
    // A button that stays on or off (the pin): a screen reader hears it as a toggle.
    property bool toggle: false
    // What a screen reader says: the tip, unless the tip changes with the state (the pin's does).
    property string name: tip
    signal clicked()

    width: 26; height: 26
    readonly property bool lit: area.containsMouse || on
    readonly property color face: lit ? theme.buttonHoverBg : theme.buttonBg
    readonly property color ink: lit ? theme.buttonHoverFg : theme.bright

    Rectangle {   // the shadow it casts on the bar
        y: 1.5; width: 26; height: 26; radius: 13
        color: button.theme.shade
        visible: !area.pressed
    }
    Rectangle {
        id: body
        y: area.pressed ? 1 : 0
        width: 26; height: 26; radius: 13
        border.width: 1; border.color: button.ink
        gradient: Gradient {
            GradientStop { position: 0; color: area.pressed ? button.theme.sink(button.face, 1.25) : button.theme.lift(button.face, 1.3) }
            GradientStop { position: 1; color: area.pressed ? button.face : button.theme.sink(button.face, 1.2) }
        }
        PathIcon {
            visible: button.dot.a === 0
            anchors.centerIn: parent
            width: 13; height: 13
            path: button.iconPath
            color: button.ink
        }
        Rectangle {
            visible: button.dot.a > 0
            anchors.centerIn: parent
            width: 12; height: 12; radius: 6
            color: button.dot
            border.width: 1; border.color: button.ink
        }
    }
    MouseArea {
        id: area
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: button.clicked()
    }
    Press {
        id: press
        theme: button.theme; name: button.name
        ringInset: -3; ringRadius: 16
        checkable: button.toggle; checked: button.on
        onActivated: button.clicked()
    }
    Tip { theme: button.theme; text: button.tip; shown: (area.containsMouse && !area.pressed) || press.activeFocus }
}
