import QtQuick

// A timeline dot: a little bead, with a halo when it's the next thing to do.
Item {
    id: dot
    required property var theme
    property color color: "white"
    property color edge: "white"
    property bool halo: false
    width: 8; height: 8

    Rectangle {
        visible: dot.halo
        anchors.centerIn: parent
        width: 18; height: 18; radius: 9
        color: dot.color
        opacity: 0.22
    }
    Rectangle {
        anchors.fill: parent
        radius: 4
        border.width: 1.5; border.color: dot.edge
        gradient: Gradient {
            GradientStop { position: 0; color: dot.theme.lift(dot.color, 1.3) }
            GradientStop { position: 1; color: dot.theme.sink(dot.color, 1.25) }
        }
    }
}
