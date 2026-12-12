import QtQuick

// A small hover label for the item it belongs to (`target`, normally its parent).
//
// Where it goes: just ABOVE the item. Nothing inside a window can be drawn on
// top of the mouse pointer (the desktop always draws the pointer last), and
// the pointer hangs down and to the right of the spot it points at, so a
// label under the item ends up behind it. Above is always clear. Only when
// there is no room above, at the very top of the window, does the label go
// below, far enough down to clear the pointer.
//
// While it shows, the label is lifted out to the top of the window, so it is
// drawn over everything else on the card (sliders, rows, drawers), is never
// cut off by a part of the card that clips its contents, and is kept inside
// the window's edges.
Item {
    id: tip
    required property var theme
    property string text
    property bool shown: false
    property Item target: parent
    width: 0; height: 0

    // How far the pointer reaches below the spot it points at, at the usual cursor size.
    readonly property int pointerClearance: 26

    property bool up: false
    onShownChanged: { if (shown && text) wait.restart(); else { wait.stop(); up = false } }
    Timer { id: wait; interval: 600; onTriggered: { tip.place(); tip.up = true } }

    function topItem() { var item = tip; while (item.parent) item = item.parent; return item }
    // A long label wraps rather than running off the window's edges.
    property real maxWidth: 300
    function place() {
        if (!target) return
        var top = topItem(), at = target.mapToItem(top, 0, 0)
        maxWidth = Math.max(120, Math.min(300, top.width - 22))
        bubble.parent = top
        bubble.x = Math.max(4, Math.min(top.width - bubble.width - 4, at.x + target.width / 2 - bubble.width / 2))
        var above = at.y - bubble.height - 6
        bubble.y = above >= 4 ? above : at.y + target.height + pointerClearance
    }

    Rectangle {
        id: bubble
        z: 10000
        visible: opacity > 0
        opacity: tip.up ? 1 : 0
        Behavior on opacity { NumberAnimation { duration: 120 } }
        width: label.width + 14; height: label.implicitHeight + 8
        radius: 6
        color: "#0d0d15"
        border.width: 1; border.color: tip.theme.line
        Text {
            id: label
            textFormat: Text.PlainText
            anchors.centerIn: parent
            width: Math.min(Math.ceil(natural.advanceWidth) + 1, tip.maxWidth)
            wrapMode: Text.WordWrap
            lineHeight: 1.1
            text: tip.text
            color: tip.theme.label
            font.family: tip.theme.mono; font.pixelSize: tip.theme.fs(11)
        }
        TextMetrics { id: natural; font: label.font; text: tip.text }
    }
    // The label now belongs to the window, so it has to be removed by hand when this goes.
    Component.onDestruction: bubble.destroy()
}
