import QtQuick
import "../../code/timeline.js" as TL
import "Icons.js" as Icons

// The backgrounds, tucked under the title bar until the backgrounds button opens them. It can be
// open together with the colours, so a colour can be tried against a background as it moves.
// A small live preview of each background, in the card's colour; then its direction (the dial
// and Flow), the pace of its own effect (Animation) and how strong it is.
Item {
    id: drawer
    required property var theme
    required property var store
    // The saved settings, and where changes go (main.qml writes them to the widget's settings).
    property bool shown: true
    property string kind: TL.DEFAULT_BACKGROUND
    property real strength: 35
    property real flow: 0
    property real angle: 0
    property real motion: TL.DEFAULT_MOTION
    property real boxes: 100
    signal edited(string key, var value)
    readonly property bool open: store.pickingBackground
    readonly property bool shaders: GraphicsInfo.api !== GraphicsInfo.Software

    clip: true
    height: open ? body.implicitHeight + 24 : 0
    // No animation on the height: every step of one would resize the whole popup window.
    visible: height > 0
    onOpenChanged: if (open && theme.fx) reveal.restart()

    Rectangle {   // a shelf, set into the card
        anchors.fill: parent
        color: Qt.rgba(0, 0, 0, 0.22)
        Rectangle { width: parent.width; height: 6; gradient: Gradient { GradientStop { position: 0; color: drawer.theme.shade } GradientStop { position: 1; color: "transparent" } } }
        Rectangle { width: parent.width; height: 1; color: drawer.theme.line }
        Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: drawer.theme.line }
    }

    Column {
        id: body
        x: 20; y: 12
        width: parent.width - 40
        spacing: 12
        ParallelAnimation {
            id: reveal
            NumberAnimation { target: body; property: "opacity"; from: 0; to: 1; duration: 200; easing.type: Easing.OutCubic }
            NumberAnimation { target: body; property: "y"; from: 6; to: 12; duration: 240; easing.type: Easing.OutCubic }
        }

        Item {   // heading: what this is, and where the background is heading
            width: parent.width; height: 14
            Text {
                text: "BACKGROUND"
                color: drawer.theme.accentSoft
                font.family: drawer.theme.mono; font.pixelSize: 10; font.letterSpacing: 1.2
            }
            Text {
                anchors.right: parent.right
                text: !drawer.shown ? "off" : TL.BACKGROUNDS[TL.backgroundIndex(drawer.kind)].name.toLowerCase() + " · " + TL.describeFlow(drawer.flow, drawer.angle)
                color: drawer.theme.caption
                font.family: drawer.theme.mono; font.pixelSize: 10
            }
        }

        Grid {
            id: tiles
            width: parent.width
            // Four across on a one-column card (six rows), eight across on a wide one (three rows).
            columns: width >= 560 ? 8 : 4
            spacing: 8
            readonly property real tileW: Math.floor((width - spacing * (columns - 1)) / columns)
            Repeater {
                model: TL.BACKGROUNDS.length + 1
                Item {
                    id: tile
                    required property int index
                    // The last tile turns the background off.
                    readonly property bool isOff: index === TL.BACKGROUNDS.length
                    readonly property var info: isOff ? { id: "", name: "Off", blurb: "No background: just the card's colour" } : TL.BACKGROUNDS[index]
                    readonly property bool current: isOff ? !drawer.shown : drawer.shown && TL.cleanBackground(drawer.kind) === info.id
                    width: tiles.tileW; height: 48
                    scale: tileArea.pressed ? 0.97 : tileArea.containsMouse ? 1.03 : 1
                    Behavior on scale { NumberAnimation { duration: 120; easing.type: Easing.OutCubic } }

                    Rectangle {   // what it sits on: the card's own colour
                        anchors.fill: parent
                        radius: 9
                        color: drawer.theme.cardBg
                    }
                    Loader {
                        anchors.fill: parent; anchors.margins: 1
                        // Without the graphics card the previews can't be drawn: the names stand alone.
                        active: !tile.isOff && drawer.open && drawer.shaders
                        sourceComponent: Backdrop {
                            theme: drawer.theme
                            kind: tile.info.id
                            // Full strength, and zoomed out to show more of the pattern (the stars
                            // less, since they're already tiny).
                            strength: 1
                            zoom: tile.info.id === "stars" ? 1.6 : 2.2
                            corner: 8
                            running: false
                            still: 9
                        }
                    }
                    PathIcon {   // the Off tile: a slashed circle
                        visible: tile.isOff
                        anchors.centerIn: parent; anchors.verticalCenterOffset: -7
                        width: 16; height: 16
                        path: "M7 1.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11ZM3.1 3.1l7.8 7.8"
                        color: tile.current ? drawer.theme.glowEdge : drawer.theme.bright
                        opacity: 0.8
                    }
                    Rectangle {   // a dark band under the name, so it reads on any background
                        anchors.bottom: parent.bottom; anchors.left: parent.left; anchors.right: parent.right; anchors.margins: 1
                        height: 22; radius: 8
                        gradient: Gradient {
                            GradientStop { position: 0; color: "transparent" }
                            GradientStop { position: 1; color: Qt.rgba(0, 0, 0, 0.7) }
                        }
                    }
                    Text {
                        anchors.bottom: parent.bottom; anchors.bottomMargin: 5
                        anchors.horizontalCenter: parent.horizontalCenter
                        width: parent.width - 8
                        horizontalAlignment: Text.AlignHCenter
                        elide: Text.ElideRight
                        // A long name shrinks a little to fit its tile rather than being cut off.
                        fontSizeMode: Text.HorizontalFit
                        minimumPixelSize: 7
                        text: tile.info.name
                        color: tile.current ? "#ffffff" : tileArea.containsMouse ? drawer.theme.text : drawer.theme.label
                        style: Text.Raised; styleColor: Qt.rgba(0, 0, 0, 0.6)
                        font.family: drawer.theme.mono; font.pixelSize: 9
                        font.weight: tile.current ? Font.Medium : Font.Normal
                    }
                    Rectangle {   // the frame: lit when chosen
                        anchors.fill: parent
                        radius: 9
                        color: "transparent"
                        border.width: tile.current ? 1.5 : 1
                        border.color: tile.current ? drawer.theme.glowEdge : tileArea.containsMouse ? drawer.theme.bright : drawer.theme.line
                    }
                    Rectangle {   // and a soft glow round it
                        visible: tile.current && drawer.theme.fx
                        anchors.fill: parent; anchors.margins: -3
                        radius: 12
                        color: "transparent"
                        border.width: 2; border.color: drawer.theme.glow
                        opacity: 0.35
                    }
                    MouseArea {
                        id: tileArea
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: {
                            if (tile.isOff) { drawer.edited("showStars", false); return }
                            if (!drawer.shown) drawer.edited("showStars", true)
                            drawer.edited("background", tile.info.id)
                        }
                    }
                    Press {
                        id: tilePress
                        theme: drawer.theme; ringInset: -4; ringRadius: 12
                        role: Accessible.RadioButton
                        name: tile.isOff ? "No background" : tile.info.name + " background"
                        description: tile.info.blurb
                        checkable: true; checked: tile.current
                        onActivated: {
                            if (tile.isOff) { drawer.edited("showStars", false); return }
                            if (!drawer.shown) drawer.edited("showStars", true)
                            drawer.edited("background", tile.info.id)
                        }
                    }
                    Tip { theme: drawer.theme; shown: tileArea.containsMouse || tilePress.activeFocus; text: tile.info.name + ": " + tile.info.blurb }
                }
            }
        }

        // Direction (the dial, and Flow), pace and strength.
        Row {
            width: parent.width
            spacing: 14
            opacity: drawer.shown ? 1 : 0.4
            Behavior on opacity { NumberAnimation { duration: 150 } }
            enabled: drawer.shown
            Column {
                spacing: 3
                AngleDial {
                    id: dial
                    width: 64; height: 64
                    theme: drawer.theme
                    angle: drawer.angle
                    flow: drawer.flow
                    onMoved: a => drawer.edited("backgroundAngle", a)
                    Tip { theme: drawer.theme; shown: dial.hovered; text: "Angle of the drift. Shift: no clicks. Double-click: 0°" }
                }
                Text {
                    anchors.horizontalCenter: dial.horizontalCenter
                    text: Math.round(drawer.angle) + "°"
                    color: drawer.theme.label
                    font.family: drawer.theme.mono; font.pixelSize: 10
                }
            }
            Column {
                width: parent.width - 64 - parent.spacing
                anchors.verticalCenter: parent.verticalCenter
                spacing: 6
                TuneSlider {
                    width: parent.width; theme: drawer.theme
                    label: "Flow"
                    from: -TL.FLOW_LIMIT; to: TL.FLOW_LIMIT; value: drawer.flow; resetTo: 0
                    centered: true
                    arrowAngle: drawer.angle
                    readout: value === 0 ? "still" : (value > 0 ? "+" : "") + Math.round(value)
                    tip: "Which way it drifts, and how fast. Double-click: still"
                    onMoved: v => drawer.edited("backgroundFlow", v)
                }
                TuneSlider {
                    width: parent.width; theme: drawer.theme
                    label: "Animation"
                    arrowRoom: true
                    from: 0; to: 100; value: drawer.motion; resetTo: TL.DEFAULT_MOTION
                    readout: value === 0 ? "paused" : TL.motionRate(value).toFixed(1) + "×"
                    tip: "The pace of the effect itself. Double-click: normal"
                    onMoved: v => drawer.edited("backgroundMotion", v)
                }
                TuneSlider {
                    width: parent.width; theme: drawer.theme
                    label: "Strength"
                    arrowRoom: true
                    from: 5; to: 100; value: drawer.strength; resetTo: 35
                    readout: Math.round(value) + "%"
                    tip: "How much of it shows. Double-click: 35%"
                    onMoved: v => drawer.edited("starStrength", v)
                }
                TuneSlider {
                    width: parent.width; theme: drawer.theme
                    label: "Text boxes"
                    arrowRoom: true
                    from: 0; to: 100; value: drawer.boxes; resetTo: 100
                    readout: Math.round(value) === 0 ? "off" : Math.round(value) + "%"
                    tip: "The dark boxes behind the words. Double-click: 100%"
                    onMoved: v => drawer.edited("textBoxes", v)
                }
            }
        }

        Text {
            visible: !drawer.shaders
            width: parent.width
            wrapMode: Text.WordWrap
            text: "Plasma is drawing without the graphics card here, so the night sky shows whichever you pick. The others appear once Plasma uses the graphics card."
            color: drawer.theme.dim
            font.family: drawer.theme.mono; font.pixelSize: 10
        }
    }
}
