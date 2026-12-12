import QtQuick
import "Icons.js" as Icons

// One step of the timeline: its name, its time, and (when selected) the
// editor for moving it. The stretch to the next row is drawn underneath.
Item {
    id: row
    required property int index
    required property string label
    required property int before
    required property var theme
    required property var store
    property bool exporting: false

    readonly property bool isAlarm: index === 0
    readonly property bool selected: store.selectedIndex === index && !exporting
    readonly property bool inRoutine: store.status.phase === "routine" && !store.nightOff && !exporting
    readonly property bool past: inRoutine && index < store.status.nextIndex
    readonly property bool isNext: inRoutine && index === store.status.nextIndex
    // Lit while the pointer is on it, it's open, or the keyboard is on it or one of its parts.
    readonly property bool lit: hover.hovered || selected || rowPress.activeFocus || removePress.activeFocus || name.activeFocus
    // The editor was opened from the keyboard: it takes the keyboard, and gives it back when it closes.
    property bool byKeyboard: false

    width: parent ? parent.width : 0
    implicitHeight: column.implicitHeight

    Column {
        id: column
        width: parent.width

        Item {
            id: line
            width: parent.width
            height: Math.max(36, name.height + 16)

            Rectangle {
                anchors.fill: parent
                color: row.selected ? row.theme.rowSelected : hover.hovered && !row.exporting ? row.theme.rowHover : "transparent"
            }
            HoverHandler { id: hover }
            MouseArea {
                anchors.fill: parent
                enabled: !row.exporting
                cursorShape: Qt.PointingHandCursor
                onClicked: { row.byKeyboard = false; row.forceActiveFocus(); row.store.select(row.index) }
            }
            Press {
                id: rowPress
                enabled: !row.exporting
                theme: row.theme; ringInset: 2; ringRadius: 6
                name: row.label + ", " + row.store.clockLine(row.store.clockBefore(row.before))
                description: (row.isAlarm ? "The alarm. " : "") + (row.selected ? "Closes its editor" : "Opens its editor to move it")
                checkable: true; checked: row.selected
                onActivated: { row.byKeyboard = true; row.store.select(row.index); if (!row.selected) rowPress.forceActiveFocus() }
            }

            GlossDot {
                x: 28
                anchors.verticalCenter: parent.verticalCenter
                theme: row.theme
                color: row.isAlarm ? row.theme.alarmDot : row.isNext ? row.theme.glow : row.theme.dot
                edge: row.isAlarm ? "#5eedb5" : row.isNext ? row.theme.glowEdge : row.theme.dotEdge
                halo: row.isNext
                opacity: row.past ? 0.4 : 1
            }

            RowLabel {
                id: name
                x: 48
                width: right.x - x - 10
                anchors.verticalCenter: parent.verticalCenter
                theme: row.theme
                strong: row.isAlarm
                readOnly: row.exporting
                name: "Rename " + row.label
                value: row.label
                opacity: row.past ? 0.45 : 1
                onEdited: text => row.store.setStepLabel(row.index, text)
            }

            Row {
                id: right
                anchors.right: parent.right; anchors.rightMargin: 28
                anchors.verticalCenter: parent.verticalCenter
                spacing: 8

                Rectangle {
                    id: remove
                    visible: !row.isAlarm && !row.exporting
                    opacity: row.lit ? 1 : 0
                    Behavior on opacity { NumberAnimation { duration: 120 } }
                    anchors.verticalCenter: parent.verticalCenter
                    width: 17; height: 17; radius: 8.5
                    color: removeArea.containsMouse ? Qt.rgba(0.94, 0.27, 0.27, 0.12) : "transparent"
                    border.width: 1
                    border.color: removeArea.containsMouse ? row.theme.danger : "#3a3a58"
                    PathIcon {
                        anchors.centerIn: parent
                        width: 9; height: 9
                        path: Icons.cross
                        color: removeArea.containsMouse ? row.theme.danger : row.theme.dim
                    }
                    MouseArea {
                        id: removeArea
                        anchors.fill: parent; anchors.margins: -4
                        // Only while it can be seen: an unseen button mustn't take a click.
                        enabled: row.lit
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: row.store.removeStep(row.index)
                    }
                    Press {
                        id: removePress
                        theme: row.theme; ringInset: -4; ringRadius: 12
                        name: "Remove " + row.label
                        onActivated: { var holder = row.parent; row.store.removeStep(row.index); if (holder) holder.forceActiveFocus() }
                    }
                    Tip { theme: row.theme; text: "Remove this step"; shown: removeArea.containsMouse || removePress.activeFocus }
                }
                ClockText {
                    theme: row.theme; store: row.store
                    minutes: row.store.clockBefore(row.before)
                    color: row.isAlarm ? row.theme.alarm : row.theme.time
                    periodColor: row.isAlarm ? row.theme.alarmDot : row.theme.period
                    opacity: row.past ? 0.45 : 1
                }
            }
        }

        // The editor: only built while the row is selected.
        Loader {
            width: parent.width
            active: row.selected
            visible: active
            sourceComponent: Rectangle {
                color: row.theme.rowSelected
                implicitHeight: body.implicitHeight + 16
                Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 5; gradient: Gradient { GradientStop { position: 0; color: "transparent" } GradientStop { position: 1; color: Qt.rgba(0, 0, 0, row.theme.fx ? 0.16 : 0) } } }
                Column {
                    id: body
                    y: 4
                    width: parent.width
                    spacing: 8
                    TimeEditor {
                        id: editor
                        anchors.horizontalCenter: parent.horizontalCenter
                        theme: row.theme; store: row.store
                        minutes: row.store.clockBefore(row.before)
                        bigStep: row.store.rowSteps[0]; smallStep: row.store.rowSteps[1]
                        onNudged: delta => { if (!row.store.nudgeStep(row.index, delta)) editor.refuse() }
                        onTyped: minutes => { if (!row.store.setStepClock(row.index, minutes)) editor.refuse() }
                        name: row.label
                        takeFocus: row.byKeyboard
                        onEscaped: { row.store.clearSelection(); rowPress.forceActiveFocus() }
                    }
                    Item {
                        width: parent.width
                        height: 20
                        Text {
                            x: 48
                            anchors.verticalCenter: parent.verticalCenter
                            text: row.store.duration(row.before) + " before the event"
                            color: row.theme.caption
                            font.family: row.theme.mono; font.pixelSize: row.theme.fs(11)
                        }
                        // Should the steps before this one move along with it?
                        Rectangle {
                            id: follow
                            visible: !row.isAlarm
                            anchors.right: parent.right; anchors.rightMargin: 28
                            anchors.verticalCenter: parent.verticalCenter
                            width: followRow.implicitWidth + 14; height: 20; radius: 10
                            readonly property bool on: row.store.ripple
                            color: on ? row.theme.buttonBg : "transparent"
                            border.width: 1
                            border.color: on ? row.theme.bright : row.theme.line
                            Row {
                                id: followRow
                                anchors.centerIn: parent
                                spacing: 4
                                PathIcon {
                                    anchors.verticalCenter: parent.verticalCenter
                                    width: 11; height: 11
                                    path: Icons.link; stroke: 1.4
                                    color: follow.on ? row.theme.bright : row.theme.dim
                                }
                                Text {
                                    text: follow.on ? "earlier steps follow" : "moves alone"
                                    color: follow.on ? row.theme.bright : row.theme.dim
                                    font.family: row.theme.mono; font.pixelSize: row.theme.fs(10)
                                }
                            }
                            MouseArea {
                                id: followArea
                                anchors.fill: parent
                                hoverEnabled: true
                                cursorShape: Qt.PointingHandCursor
                                onClicked: row.store.setRipple(!row.store.ripple)
                            }
                            Press {
                                id: followPress
                                theme: row.theme; ringRadius: 12
                                role: Accessible.CheckBox
                                name: "Earlier steps follow"
                                description: follow.on ? "On: the steps above keep their spacing" : "Off: only this step moves"
                                checkable: true; checked: follow.on
                                onActivated: row.store.setRipple(!row.store.ripple)
                            }
                            Tip {
                                theme: row.theme; shown: followArea.containsMouse || followPress.activeFocus
                                text: follow.on ? "On: the steps above keep their spacing" : "Off: only this step moves"
                            }
                        }
                    }
                }
            }
        }

        Connector {
            width: parent.width
            theme: row.theme; store: row.store
            gap: row.store.gapAfter(row.index)
            holdsNow: row.inRoutine && row.store.status.nowSlot === row.index
            past: row.inRoutine && row.index < row.store.status.nowSlot
        }
    }
}
