import QtQuick
import "../../code/timeline.js" as TL

// The bar of eight cells in the sleep panel. Click or drag along it to pick
// how many hours of sleep to plan for (`hours`, marked by the bright number).
// `fill` is how many cells are lit: normally the same as `hours`, but in live
// mode it's the sleep still on offer, so the last lit cell can be part-full.
Item {
    id: selector
    required property var theme
    property int hours: 8
    property real fill: hours
    property color color: "white"
    signal picked(int hours)

    readonly property int count: TL.MAX_SLEEP - TL.MIN_SLEEP + 1
    implicitHeight: 24

    Row {
        id: cells
        anchors.fill: parent
        spacing: 4
        Repeater {
            model: selector.count
            Item {
                id: cell
                required property int index
                readonly property int value: TL.MIN_SLEEP + index
                // 0 empty, 1 full, in between for the cell the fill ends in.
                readonly property real part: Math.max(0, Math.min(1, selector.fill - (value - 1)))
                width: (cells.width - cells.spacing * (selector.count - 1)) / selector.count
                height: cells.height
                Rectangle {
                    width: parent.width; height: 6; radius: 3
                    color: selector.theme.sleepTrack
                    Rectangle {
                        width: Math.max(cell.part > 0 ? 6 : 0, parent.width * cell.part); height: 6; radius: 3
                        visible: cell.part > 0
                        color: selector.color
                        Behavior on color { ColorAnimation { duration: 160 } }
                        Rectangle {
                            visible: selector.theme.fx && parent.width > 8
                            x: 2; y: 1; width: parent.width - 4; height: 2; radius: 1
                            color: Qt.rgba(1, 1, 1, 0.35)
                        }
                    }
                }
                Text {
                    anchors.horizontalCenter: parent.horizontalCenter
                    y: 10
                    text: cell.value
                    color: cell.value === selector.hours ? selector.theme.text : selector.theme.dim
                    font.family: selector.theme.mono; font.pixelSize: selector.theme.fs(10)
                    font.weight: cell.value === selector.hours ? Font.Medium : Font.Normal
                }
            }
        }
    }
    // From the keyboard: Left and Right (or Down and Up) take an hour off or add one; Home and End go
    // to the least and the most.
    function step(by) { var value = TL.clamp(selector.hours + by, TL.MIN_SLEEP, TL.MAX_SLEEP); if (value !== selector.hours) selector.picked(value) }
    Press {
        id: press
        theme: selector.theme; ringInset: -4
        role: Accessible.Slider
        pressKeys: false
        name: "Hours of sleep"
        description: selector.hours + " hours planned. Left and Right change it."
        value: selector.hours; from: TL.MIN_SLEEP; to: TL.MAX_SLEEP
        Keys.onLeftPressed: selector.step(-1)
        Keys.onDownPressed: selector.step(-1)
        Keys.onRightPressed: selector.step(1)
        Keys.onUpPressed: selector.step(1)
        Keys.onPressed: event => {
            if (event.key === Qt.Key_Home) { selector.step(TL.MIN_SLEEP - selector.hours); event.accepted = true }
            else if (event.key === Qt.Key_End) { selector.step(TL.MAX_SLEEP - selector.hours); event.accepted = true }
        }
        Accessible.onIncreaseAction: selector.step(1)
        Accessible.onDecreaseAction: selector.step(-1)
    }
    MouseArea {
        anchors.fill: parent
        anchors.margins: -4
        cursorShape: Qt.PointingHandCursor
        function pick(x) {
            var value = TL.MIN_SLEEP + Math.floor((x - 4) / cells.width * selector.count)
            value = TL.clamp(value, TL.MIN_SLEEP, TL.MAX_SLEEP)
            if (value !== selector.hours) selector.picked(value)
        }
        onPressed: mouse => pick(mouse.x)
        onPositionChanged: mouse => { if (pressed) pick(mouse.x) }
    }
}
