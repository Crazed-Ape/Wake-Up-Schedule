import QtQuick
import "../../code/timeline.js" as TL
import "Icons.js" as Icons

// The colours, tucked under the title bar until the colours button opens
// them: the six built-in ones, your own, and a "+" that makes a new one
// from whatever is showing. A custom colour gets three sliders.
Item {
    id: drawer
    required property var theme
    required property var store
    readonly property bool open: store.pickingColor

    clip: true
    height: open ? body.implicitHeight + 22 : 0
    // No animation on the height: every step of one would resize the whole popup window.
    visible: height > 0
    // Its contents ease in instead (cheap: nothing outside the drawer moves).
    onOpenChanged: if (open && theme.fx) reveal.restart()

    function swatch(c) { return Qt.hsla(c.h / 360, c.s / 100, c.l / 100, 1) }
    function ring(c) { return Qt.hsla(c.h / 360, Math.min(1, c.s / 100 + 0.08), Math.min(1, c.l / 100 + 0.22), 1) }

    Rectangle {   // a shelf, set into the card
        anchors.fill: parent
        color: Qt.rgba(0, 0, 0, 0.22)
        Rectangle { width: parent.width; height: 6; gradient: Gradient { GradientStop { position: 0; color: drawer.theme.shade } GradientStop { position: 1; color: "transparent" } } }
        Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: drawer.theme.line }
    }

    Column {
        id: body
        x: 24; y: 12
        ParallelAnimation {
            id: reveal
            NumberAnimation { target: body; property: "opacity"; from: 0; to: 1; duration: 200; easing.type: Easing.OutCubic }
            NumberAnimation { target: body; property: "y"; from: 6; to: 12; duration: 240; easing.type: Easing.OutCubic }
        }
        width: parent.width - 48
        spacing: 12

        Flow {
            width: parent.width
            spacing: 10
            Repeater {
                model: drawer.store.presetCount + drawer.store.customColors.length
                Item {
                    id: orb
                    required property int index
                    readonly property var colour: TL.colorAt(index, drawer.store.customColors)
                    readonly property bool current: drawer.store.paletteIndex === index
                    width: 28; height: 28
                    Rectangle {
                        anchors.centerIn: parent
                        width: 28; height: 28; radius: 14
                        color: "transparent"
                        border.width: 1.5; border.color: drawer.ring(orb.colour)
                        opacity: orb.current ? 0.85 : 0
                    }
                    Rectangle { x: 4; y: 5.5; width: 20; height: 20; radius: 10; color: drawer.theme.shade }
                    Rectangle {
                        anchors.centerIn: parent
                        width: 20; height: 20; radius: 10
                        scale: orbArea.containsMouse ? 1.15 : 1
                        Behavior on scale { NumberAnimation { duration: 120 } }
                        border.width: 1.5; border.color: drawer.ring(orb.colour)
                        gradient: Gradient {
                            GradientStop { position: 0; color: drawer.theme.lift(drawer.swatch(orb.colour), 1.35) }
                            GradientStop { position: 1; color: drawer.theme.sink(drawer.swatch(orb.colour), 1.25) }
                        }
                        Rectangle { x: 4; y: 2.5; width: 9; height: 6; radius: 3; color: Qt.rgba(1, 1, 1, 0.3) }
                    }
                    MouseArea {
                        id: orbArea
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: drawer.store.setPalette(orb.index)
                    }
                    Press {
                        id: orbPress
                        theme: drawer.theme; ringInset: -1; ringRadius: 16
                        role: Accessible.RadioButton
                        name: orb.colour.name ? orb.colour.name : "Custom colour " + (orb.index - drawer.store.presetCount + 1)
                        checkable: true; checked: orb.current
                        onActivated: drawer.store.setPalette(orb.index)
                    }
                    Tip { theme: drawer.theme; shown: orbArea.containsMouse || orbPress.activeFocus; text: orb.colour.name ? orb.colour.name : "custom " + (orb.index - drawer.store.presetCount + 1) }
                }
            }
            Item {
                visible: drawer.store.canAddColor
                width: 28; height: 28
                Rectangle {
                    anchors.centerIn: parent
                    width: 20; height: 20; radius: 10
                    color: addArea.containsMouse ? drawer.theme.fieldBg : "transparent"
                    border.width: 1; border.color: addArea.containsMouse ? drawer.theme.glowEdge : drawer.theme.bright
                    PathIcon { anchors.centerIn: parent; width: 10; height: 10; path: Icons.plus; color: parent.border.color }
                }
                MouseArea {
                    id: addArea
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onClicked: drawer.store.addCustomColor()
                }
                Press {
                    id: addPress
                    theme: drawer.theme; ringInset: 1; ringRadius: 14
                    name: "New colour, starting from this one"
                    onActivated: drawer.store.addCustomColor()
                }
                Tip { theme: drawer.theme; shown: addArea.containsMouse || addPress.activeFocus; text: "New colour, starting from this one" }
            }
        }

        Column {
            visible: drawer.store.colorIsCustom
            width: parent.width
            spacing: 9
            readonly property var c: drawer.store.colors
            HslSlider {
                width: parent.width; theme: drawer.theme
                label: "Hue"; from: TL.COLOR_LIMITS.h[0]; to: TL.COLOR_LIMITS.h[1]; value: parent.c.h
                stops: [0, 60, 120, 180, 240, 300, 359].map(h => Qt.hsla(h / 360, parent.c.s / 100, parent.c.l / 100, 1))
                onMoved: v => drawer.store.tuneCustomColor("h", v)
            }
            HslSlider {
                width: parent.width; theme: drawer.theme
                label: "Strength"; from: TL.COLOR_LIMITS.s[0]; to: TL.COLOR_LIMITS.s[1]; value: parent.c.s
                stops: [from, to].map(s => Qt.hsla(parent.c.h / 360, s / 100, parent.c.l / 100, 1))
                onMoved: v => drawer.store.tuneCustomColor("s", v)
            }
            HslSlider {
                width: parent.width; theme: drawer.theme
                label: "Brightness"; from: TL.COLOR_LIMITS.l[0]; to: TL.COLOR_LIMITS.l[1]; value: parent.c.l
                stops: [from, to].map(l => Qt.hsla(parent.c.h / 360, parent.c.s / 100, l / 100, 1))
                onMoved: v => drawer.store.tuneCustomColor("l", v)
            }
            Text {
                anchors.right: parent.right
                text: "remove this colour"
                color: removeArea.containsMouse ? drawer.theme.danger : drawer.theme.dim
                font.family: drawer.theme.mono; font.pixelSize: drawer.theme.fs(10); font.underline: true
                MouseArea {
                    id: removeArea
                    anchors.fill: parent; anchors.margins: -5
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onClicked: drawer.store.removeCustomColor()
                }
                Press { theme: drawer.theme; ringInset: -5; name: "Remove this colour"; onActivated: drawer.store.removeCustomColor() }
            }
        }
        Text {
            visible: !drawer.store.colorIsCustom
            text: "+ makes your own colour, with sliders"
            color: drawer.theme.dim
            font.family: drawer.theme.mono; font.pixelSize: drawer.theme.fs(10)
        }
    }
}
