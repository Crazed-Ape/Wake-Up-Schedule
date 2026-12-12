import QtQuick
import "../../code/timeline.js" as TL
import "Icons.js" as Icons

// The saved schedules, tucked under the title until its "schedules" line is
// clicked. Click one to switch to it. Each can claim days of the week: it
// then switches itself on for those days. "Save a copy" makes a new one from
// whatever is showing.
Item {
    id: drawer
    required property var theme
    required property var store
    readonly property bool open: store.managingSchedules

    clip: true
    height: open ? body.implicitHeight + 22 : 0
    visible: height > 0
    // Its contents ease in instead (cheap: nothing outside the drawer moves).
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
        x: 14; y: 11
        ParallelAnimation {
            id: reveal
            NumberAnimation { target: body; property: "opacity"; from: 0; to: 1; duration: 200; easing.type: Easing.OutCubic }
            NumberAnimation { target: body; property: "y"; from: 5; to: 11; duration: 240; easing.type: Easing.OutCubic }
        }
        width: parent.width - 28
        spacing: 3

        Repeater {
            // The active one is read live, so its title and time follow what's on the card.
            model: drawer.store.schedules.length
            Rectangle {
                id: entry
                required property int index
                readonly property bool current: index === drawer.store.activeIndex
                readonly property var item: { drawer.store.revision; return current ? drawer.store.snapshot() : drawer.store.schedules[index] }
                readonly property var colour: TL.colorAt(item.color, drawer.store.customColors)
                width: parent.width; height: 52; radius: 9
                color: current ? drawer.theme.rowSelected : entryArea.containsMouse ? drawer.theme.rowHover : "transparent"
                border.width: 1; border.color: current ? drawer.theme.line : "transparent"

                MouseArea {
                    id: entryArea
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: entry.current ? Qt.ArrowCursor : Qt.PointingHandCursor
                    onClicked: drawer.store.switchTo(entry.index)
                }
                Press {
                    theme: drawer.theme; ringInset: 1; ringRadius: 9
                    readonly property string title: entry.item.title.replace(/\n/g, " ") || "(no title)"
                    name: title + ", " + drawer.store.clockLine(entry.item.eventMin)
                    description: entry.current ? "Showing now" : "Switch to it"
                    checkable: true; checked: entry.current
                    onActivated: drawer.store.switchTo(entry.index)
                }
                Rectangle {
                    x: 10; y: 9; width: 10; height: 10; radius: 5
                    color: Qt.hsla(entry.colour.h / 360, entry.colour.s / 100, entry.colour.l / 100, 1)
                    border.width: 1; border.color: Qt.hsla(entry.colour.h / 360, entry.colour.s / 100, Math.min(1, entry.colour.l / 100 + 0.25), 1)
                }
                Text {
                    x: 28; y: 5
                    width: time.x - x - 8
                    text: entry.item.title.replace(/\n/g, " ") || "(no title)"
                    elide: Text.ElideRight
                    color: entry.current ? drawer.theme.text : drawer.theme.label
                    font.family: drawer.theme.mono; font.pixelSize: drawer.theme.fs(12); font.weight: entry.current ? Font.Medium : Font.Normal
                }
                Text {
                    id: time
                    anchors.right: remove.visible ? remove.left : parent.right; anchors.rightMargin: 10
                    y: 5
                    text: drawer.store.clockLine(entry.item.eventMin)
                    color: drawer.theme.caption
                    font.family: drawer.theme.mono; font.pixelSize: drawer.theme.fs(11)
                }
                Item {
                    id: remove
                    visible: drawer.store.schedules.length > 1
                    anchors.right: parent.right; anchors.rightMargin: 6
                    y: 4; width: 18; height: 18
                    PathIcon { anchors.centerIn: parent; width: 9; height: 9; path: Icons.cross; color: removeArea.containsMouse ? drawer.theme.danger : drawer.theme.dim }
                    MouseArea {
                        id: removeArea
                        anchors.fill: parent
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: drawer.store.removeSchedule(entry.index)
                    }
                    Press {
                        id: removePress
                        theme: drawer.theme; ringRadius: 11
                        name: "Remove schedule " + (entry.item.title.replace(/\n/g, " ") || "(no title)")
                        onActivated: drawer.store.removeSchedule(entry.index)
                    }
                    Tip { theme: drawer.theme; shown: removeArea.containsMouse || removePress.activeFocus; text: "Remove this schedule" }
                }
                // The days it switches itself on for.
                Row {
                    x: 28; y: 26
                    spacing: 3
                    Repeater {
                        model: 7
                        Rectangle {
                            id: chip
                            required property int index
                            readonly property bool on: entry.item.days.indexOf(index) >= 0
                            // 22 by 20, 25 apart: big enough to hit, and no 24-pixel target overlaps the next.
                            width: 22; height: 20; radius: 5
                            color: on ? drawer.theme.buttonBg : "transparent"
                            border.width: 1; border.color: on ? drawer.theme.bright : chipArea.containsMouse ? drawer.theme.caption : drawer.theme.line
                            Text {
                                anchors.centerIn: parent
                                text: TL.DAY_LETTERS[chip.index]
                                color: chip.on ? drawer.theme.text : drawer.theme.dim
                                font.family: drawer.theme.mono; font.pixelSize: drawer.theme.fs(9); font.weight: chip.on ? Font.Medium : Font.Normal
                            }
                            MouseArea {
                                id: chipArea
                                anchors.fill: parent
                                hoverEnabled: true
                                cursorShape: Qt.PointingHandCursor
                                onClicked: drawer.store.toggleDay(entry.index, chip.index)
                            }
                            Press {
                                id: chipPress
                                theme: drawer.theme; ringInset: -2; ringRadius: 6
                                role: Accessible.CheckBox
                                name: TL.DAY_NAMES[chip.index] + ", " + (entry.item.title.replace(/\n/g, " ") || "(no title)")
                                description: "Switches this schedule on by itself"
                                checkable: true; checked: chip.on
                                onActivated: drawer.store.toggleDay(entry.index, chip.index)
                            }
                            Tip { theme: drawer.theme; shown: chipArea.containsMouse || chipPress.activeFocus; text: (chip.on ? "Switches on for " : "Switch on for ") + TL.DAY_NAMES[chip.index] }
                        }
                    }
                }
            }
        }

        // Weekdays that never need a schedule.
        Rectangle {
            width: parent.width; height: offRow.implicitHeight + 14; radius: 9
            color: "transparent"
            border.width: 1; border.color: drawer.theme.line
            Row {
                id: offRow
                x: 10; anchors.verticalCenter: parent.verticalCenter
                spacing: 8
                Text {
                    anchors.verticalCenter: parent.verticalCenter
                    text: "Nights off"
                    color: drawer.theme.label
                    font.family: drawer.theme.mono; font.pixelSize: drawer.theme.fs(12)
                }
                Row {
                    anchors.verticalCenter: parent.verticalCenter
                    spacing: 3
                    Repeater {
                        model: 7
                        Rectangle {
                            id: offChip
                            required property int index
                            readonly property bool on: drawer.store.offDays.indexOf(index) >= 0
                            width: 22; height: 20; radius: 5
                            color: on ? Qt.rgba(1, 1, 1, 0.1) : "transparent"
                            border.width: 1; border.color: on || offArea.containsMouse ? drawer.theme.caption : drawer.theme.line
                            Text {
                                anchors.centerIn: parent
                                text: TL.DAY_LETTERS[offChip.index]
                                color: offChip.on ? drawer.theme.text : drawer.theme.dim
                                font.family: drawer.theme.mono; font.pixelSize: drawer.theme.fs(9); font.weight: offChip.on ? Font.Medium : Font.Normal
                            }
                            MouseArea {
                                id: offArea
                                anchors.fill: parent
                                hoverEnabled: true
                                cursorShape: Qt.PointingHandCursor
                                onClicked: drawer.store.toggleOffDay(offChip.index)
                            }
                            Press {
                                id: offPress
                                theme: drawer.theme; ringInset: -2; ringRadius: 6
                                role: Accessible.CheckBox
                                name: "Night off every " + TL.DAY_NAMES[offChip.index]
                                checkable: true; checked: offChip.on
                                onActivated: drawer.store.toggleOffDay(offChip.index)
                            }
                            Tip { theme: drawer.theme; shown: offArea.containsMouse || offPress.activeFocus; text: (offChip.on ? "Every " : "Make every ") + TL.DAY_NAMES[offChip.index] + "'s event a night off" }
                        }
                    }
                }
            }
        }

        Item { width: 1; height: 5 }
        Row {
            anchors.horizontalCenter: parent.horizontalCenter
            spacing: 8
            TextButton {
                theme: drawer.theme; strong: true
                visible: drawer.store.canAddSchedule
                text: "Save a copy as new"
                onClicked: drawer.store.saveAsNew()
            }
            TextButton {
                theme: drawer.theme
                text: "Reset this one"
                onClicked: drawer.store.resetSchedule()
            }
        }
        Item { width: 1; height: 2 }
        Text {
            width: parent.width
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.WordWrap
            color: drawer.theme.dim
            font.family: drawer.theme.mono; font.pixelSize: drawer.theme.fs(10)
            text: "Tick days and a schedule switches on by itself: at noon, for the next day. Changes to the card save into the schedule that's showing."
        }
    }
}
