import QtQuick

// The event time at the top of the card. Click it to change it; times you
// have used before wait underneath as one-click chips.
Item {
    id: section
    required property var theme
    required property var store
    // Counts up from midnight the first time the popup opens.
    property real shownMinutes: store.liveEventMin
    // The editor was opened from the keyboard: it takes the keyboard, and gives it back to the
    // event time when it closes.
    property bool byKeyboard: false
    function openByKeyboard() { byKeyboard = true; store.toggleEventEditor(); if (!store.editingEvent) pillPress.forceActiveFocus() }
    function closeEditor() { if (store.editingEvent) store.toggleEventEditor(); pillPress.forceActiveFocus() }

    implicitHeight: column.implicitHeight + 30
    // Where the text sits, for the panel FullView puts behind it over a moving background.
    readonly property rect textArea: Qt.rect(column.x, column.y, column.width, column.height)

    function playIntro() { intro.restart() }
    NumberAnimation {
        id: intro
        target: section; property: "shownMinutes"
        from: 0; to: section.store.liveEventMin
        duration: 1100; easing.type: Easing.OutCubic
        onFinished: section.shownMinutes = Qt.binding(() => section.store.liveEventMin)
    }

    Column {
        id: column
        anchors.horizontalCenter: parent.horizontalCenter
        y: 14
        spacing: 7

        Item {
            id: pill
            anchors.horizontalCenter: parent.horizontalCenter
            width: pillClock.width + 28; height: 44
            readonly property bool lit: pillArea.containsMouse || section.store.editingEvent
            readonly property bool down: pillArea.pressed
            Rectangle {   // glow when hovered or open
                anchors.fill: face; anchors.margins: -3
                radius: 13
                color: "transparent"
                border.width: 3; border.color: section.theme.glow
                opacity: pill.lit ? 0.22 : 0
                Behavior on opacity { NumberAnimation { duration: 200 } }
            }
            Rectangle { y: 2; width: parent.width; height: 42; radius: 10; color: section.theme.shade; visible: !pill.down }
            Rectangle {
                id: face
                y: pill.down ? 1.5 : 0
                width: parent.width; height: 42; radius: 10
                border.width: 1
                border.color: pill.lit ? section.theme.glowEdge : section.theme.fieldEdge
                gradient: Gradient {
                    GradientStop { position: 0; color: section.theme.lift(section.theme.fieldBg, pill.down ? 1.0 : 1.5) }
                    GradientStop { position: 1; color: section.theme.fieldBg }
                }
                ClockText {
                    id: pillClock
                    anchors.centerIn: parent
                    theme: section.theme; store: section.store
                    minutes: Math.round(section.shownMinutes)
                    size: 22; color: section.theme.text; periodColor: section.theme.caption
                }
            }
            MouseArea {
                id: pillArea
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: { section.byKeyboard = false; section.store.toggleEventEditor() }
            }
            Press {
                id: pillPress
                theme: section.theme; ringRadius: 12
                name: "Event time: " + section.store.clockLine(section.store.liveEventMin) + (section.store.status.eventIsToday ? " today" : " tomorrow")
                description: section.store.editingEvent ? "Closes the editor" : "Opens the editor to change it"
                checkable: true; checked: section.store.editingEvent
                onActivated: section.openByKeyboard()
            }
        }

        Text {
            anchors.horizontalCenter: parent.horizontalCenter
            text: "EVENT TIME"
            color: section.theme.caption
            font.family: section.theme.mono; font.pixelSize: section.theme.fs(12); font.weight: Font.DemiBold; font.letterSpacing: 1.6
        }
        Text {
            anchors.horizontalCenter: parent.horizontalCenter
            text: (section.store.status.eventIsToday ? "today" : "tomorrow") + " · in " + section.store.duration(section.store.status.untilEvent)
            color: section.theme.accentSoft
            font.family: section.theme.mono; font.pixelSize: section.theme.fs(11)
        }
        // Where tonight's time comes from, while a calendar is followed (Settings > Calendar).
        Text {
            id: calLine
            anchors.horizontalCenter: parent.horizontalCenter
            visible: section.store.calendarWanted
            readonly property var ev: section.store.calEvent
            readonly property var own: section.store.ownTime
            readonly property bool skipped: own !== null && section.store.ownVsCalendar.first
            text: own ? (ev ? (skipped ? "Skips your calendar's " : "Then your calendar: ") + ev.title + " " + section.store.dayWord(ev.at) + " " + section.store.clockLine(ev.min)
                            : section.store.calendarEmpty ? "Then your calendar: nothing coming up" : "Then your calendar")
                : ev ? "Calendar: " + ev.title + (ev.at !== ev.start ? " at " + section.store.clockLine(new Date(ev.at).getHours() * 60 + new Date(ev.at).getMinutes()) + ", " + section.store.cfg.calendarEarly + " min early" : "")
                : section.store.calendarEmpty ? (section.store.cfg.calendarMissing === 1 ? "Calendar: nothing coming up, so no alarm" : "Calendar: nothing coming up, using your own time")
                : section.store.calendarProblem ? "Calendar: " + section.store.calendarProblem.toLowerCase()
                : "Calendar: loading"
            color: skipped ? "#fbbf24" : own ? section.theme.caption : ev ? section.theme.accentSoft : section.theme.caption
            font.family: section.theme.mono; font.pixelSize: section.theme.fs(10); font.weight: skipped ? Font.DemiBold : Font.Normal
            elide: Text.ElideRight
            width: Math.min(implicitWidth, 300)
            MouseArea { id: calArea; anchors.fill: parent; hoverEnabled: true }
            Tip {
                theme: section.theme; shown: calArea.containsMouse
                text: (section.store.calendarSynced > 0 ? "Last read " + section.store.clockLine(new Date(section.store.calendarSynced).getHours() * 60 + new Date(section.store.calendarSynced).getMinutes()) : "Not read yet")
                      + (section.store.calendarProblem ? " · " + section.store.calendarProblem : "")
                      + (calLine.skipped ? "\nYour own time comes after this calendar event, so the calendar event gets no wake-up. Clear your time to use the calendar again." : "")
                      + "\nYour own time (used when the calendar has nothing): " + section.store.clockLine(section.store.eventMin)
            }
        }
        // Your own time for the next event, while following a calendar: says it's yours and when it ends.
        Rectangle {
            id: ownChip
            anchors.horizontalCenter: parent.horizontalCenter
            visible: section.store.ownTime !== null
            width: ownRow.implicitWidth + 16; height: 22; radius: 11
            color: Qt.rgba(1, 1, 1, 0.06)
            border.width: 1; border.color: section.theme.accentSoft
            Row {
                id: ownRow
                anchors.centerIn: parent
                spacing: 8
                Text {
                    anchors.verticalCenter: parent.verticalCenter
                    text: section.store.ownTime ? "Your time, this once \u00b7 " + section.store.dayWord(section.store.ownTime.at) + " " + section.store.clockLine(section.store.ownTime.min) : ""
                    color: section.theme.text
                    font.family: section.theme.mono; font.pixelSize: section.theme.fs(10); font.weight: Font.Medium
                }
                Text {
                    id: backText
                    anchors.verticalCenter: parent.verticalCenter
                    text: "\u2715 use calendar"
                    color: backArea.containsMouse ? section.theme.text : section.theme.accentSoft
                    font.family: section.theme.mono; font.pixelSize: section.theme.fs(10)
                    MouseArea { id: backArea; anchors.fill: parent; anchors.margins: -4; hoverEnabled: true; cursorShape: Qt.PointingHandCursor; onClicked: section.store.clearOwnTime() }
                    Press {
                        id: backPress
                        theme: section.theme; ringInset: -5; ringRadius: 8
                        name: "Use the calendar again"
                        description: "Drops your time for this event"
                        onActivated: { section.store.clearOwnTime(); pillPress.forceActiveFocus() }
                    }
                    Tip { theme: section.theme; shown: backArea.containsMouse || backPress.activeFocus; text: "Drop your time and go back to what the calendar says" }
                }
            }
        }
        // The next few calendar events (Settings > Calendar > Upcoming).
        Column {
            anchors.horizontalCenter: parent.horizontalCenter
            visible: section.store.upcomingEvents.length > 0
            spacing: 1
            Repeater {
                model: section.store.upcomingEvents
                Text {
                    required property var modelData
                    anchors.horizontalCenter: parent.horizontalCenter
                    readonly property date when: new Date(modelData.start)
                    text: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][when.getDay()] + " "
                          + section.store.clockLine(when.getHours() * 60 + when.getMinutes()) + " \u00b7 " + modelData.title
                    color: section.theme.caption
                    font.family: section.theme.mono; font.pixelSize: section.theme.fs(10)
                    elide: Text.ElideRight
                    width: Math.min(implicitWidth, 300)
                }
            }
        }
        // The switch for this one night: schedule on, or a night off (no bedtime, no alarm).
        Rectangle {
            id: nightSwitch
            anchors.horizontalCenter: parent.horizontalCenter
            readonly property bool off: section.store.nightOff
            width: nightRow.implicitWidth + 18; height: 22; radius: 11
            color: off ? Qt.rgba(1, 1, 1, 0.06) : "transparent"
            border.width: 1
            border.color: nightArea.containsMouse ? section.theme.bright : off ? section.theme.caption : section.theme.line
            Row {
                id: nightRow
                anchors.centerIn: parent
                spacing: 7
                // A little slide switch.
                Rectangle {
                    anchors.verticalCenter: parent.verticalCenter
                    width: 22; height: 12; radius: 6
                    color: nightSwitch.off ? section.theme.sleepTrack : section.theme.buttonBg
                    border.width: 1; border.color: nightSwitch.off ? section.theme.dim : section.theme.bright
                    Rectangle {
                        x: nightSwitch.off ? 2 : parent.width - width - 2
                        Behavior on x { NumberAnimation { duration: 120 } }
                        anchors.verticalCenter: parent.verticalCenter
                        width: 8; height: 8; radius: 4
                        color: nightSwitch.off ? section.theme.dim : section.theme.alarm
                    }
                }
                Text {
                    anchors.verticalCenter: parent.verticalCenter
                    text: nightSwitch.off && section.store.calendarOff ? "Night off \u00b7 calendar has nothing \u00b7 use my time"
                        : nightSwitch.off ? "Night off \u00b7 no alarm for " + section.store.weekdayName(section.store.night.weekday)
                                          : "Schedule on for " + section.store.weekdayName(section.store.night.weekday)
                    color: nightSwitch.off ? section.theme.text : section.theme.caption
                    font.family: section.theme.mono; font.pixelSize: section.theme.fs(10); font.weight: nightSwitch.off ? Font.Medium : Font.Normal
                }
            }
            MouseArea {
                id: nightArea
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: section.store.toggleNight()
            }
            Press {
                id: nightPress
                theme: section.theme; ringRadius: 13
                role: Accessible.CheckBox
                name: "Schedule on for " + section.store.weekdayName(section.store.night.weekday)
                description: nightSwitch.off && section.store.calendarOff ? "Off: the calendar has nothing. Turn on to use your own time." : nightSwitch.off ? "Off: a night off, no alarm" : "On"
                checkable: true; checked: !nightSwitch.off
                onActivated: section.store.toggleNight()
            }
            Tip {
                theme: section.theme; shown: nightArea.containsMouse || nightPress.activeFocus
                text: section.store.ownTime ? "Drop your time for this event and go back to the calendar"
                    : nightSwitch.off && section.store.calendarOff ? "Use your own time (" + section.store.clockLine(section.store.eventMin) + ") for the next event. Change it above; the calendar takes over after it."
                    : nightSwitch.off ? "Turn the schedule back on for this one night" : "No wake-up needed? Take this one night off"
            }
        }
        Loader {
            anchors.horizontalCenter: parent.horizontalCenter
            active: section.store.editingEvent
            visible: active
            sourceComponent: Column {
                spacing: 9
                TimeEditor {
                    anchors.horizontalCenter: parent.horizontalCenter
                    theme: section.theme; store: section.store
                    minutes: section.store.editsOnce ? section.store.liveEventMin : section.store.eventMin
                    bigStep: section.store.eventSteps[0]; smallStep: section.store.eventSteps[1]
                    onNudged: delta => section.store.nudgeEvent(delta)
                    onTyped: minutes => section.store.setEvent(minutes)
                    name: "Event time"
                    takeFocus: section.byKeyboard
                    onEscaped: section.closeEditor()
                }
                Row {
                    anchors.horizontalCenter: parent.horizontalCenter
                    visible: section.store.otherRecentEvents.length > 0
                    spacing: 6
                    Text {
                        anchors.verticalCenter: parent.verticalCenter
                        text: "used before"
                        color: section.theme.dim
                        font.family: section.theme.mono; font.pixelSize: section.theme.fs(10)
                    }
                    Repeater {
                        model: section.store.otherRecentEvents
                        Rectangle {
                            id: chip
                            required property int modelData
                            width: chipText.implicitWidth + 14; height: 20; radius: 10
                            color: chipArea.containsMouse ? section.theme.buttonBg : "transparent"
                            border.width: 1; border.color: chipArea.containsMouse ? section.theme.bright : section.theme.line
                            Text {
                                id: chipText
                                anchors.centerIn: parent
                                text: section.store.clockLine(chip.modelData)
                                color: chipArea.containsMouse ? section.theme.text : section.theme.label
                                font.family: section.theme.mono; font.pixelSize: section.theme.fs(10)
                            }
                            MouseArea {
                                id: chipArea
                                anchors.fill: parent
                                hoverEnabled: true
                                cursorShape: Qt.PointingHandCursor
                                onClicked: section.store.setEvent(chip.modelData)
                            }
                            Press {
                                theme: section.theme; ringRadius: 12
                                name: "Use " + section.store.clockLine(chip.modelData)
                                description: "A time used before"
                                onActivated: section.store.setEvent(chip.modelData)
                            }
                        }
                    }
                }
            }
        }
    }
}
