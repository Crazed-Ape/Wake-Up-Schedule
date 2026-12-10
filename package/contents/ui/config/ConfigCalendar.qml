import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM
import org.kde.plasma.plasmoid

// Settings > Calendar: following a calendar for the event time. (Only this page's settings are listed: see ConfigCard.qml.)
KCM.SimpleKCM {
    property alias cfg_calendarFollow: calendarFollow.checked
    property alias cfg_calendarUrl: calendarUrl.text
    property alias cfg_calendarRefreshMinutes: calendarRefreshMinutes.value
    property alias cfg_calendarMatch: calendarMatch.text
    property alias cfg_calendarEarly: calendarEarly.value
    property alias cfg_calendarLookahead: calendarLookahead.value
    property alias cfg_calendarUseTitle: calendarUseTitle.checked
    property alias cfg_calendarMissing: calendarMissing.currentIndex
    property alias cfg_calendarEditOnce: calendarEditOnce.checked
    property alias cfg_calendarUpcoming: calendarUpcoming.value
    property alias cfg_calendarUpcomingDays: calendarUpcomingDays.value
    property alias cfg_calendarUpcomingAll: calendarUpcomingAll.checked
    property alias cfg_calendarSwitch: calendarSwitch.checked
    property alias cfg_calendarScheduleMap: calendarScheduleMap.text

    // Your schedules' names, for the "Schedules by event" hint. Read, never written back.
    // The Windows app shows these pages too (windows/); there a few words change and Plasma-only parts hide.
    readonly property bool onWindows: Plasmoid.windowsApp === true
    readonly property string scheduleNames: { try { return JSON.parse(Plasmoid.configuration.schedules || "[]").map(function (s) { return s.title }).join(", ") } catch (e) { return "" } }
    readonly property bool on: calendarFollow.checked

    Kirigami.FormLayout {
        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Connect" }
        QQC2.CheckBox {
            id: calendarFollow
            Kirigami.FormData.label: "Follow:"
            text: "Take the event time from my calendar"
        }
        RowLayout {
            Kirigami.FormData.label: "iCal link:"
            enabled: on
            Layout.fillWidth: true
            QQC2.TextField {
                id: calendarUrl
                Layout.fillWidth: true
                Layout.minimumWidth: Kirigami.Units.gridUnit * 8
                Layout.maximumWidth: Kirigami.Units.gridUnit * 20
                placeholderText: "https://calendar.google.com/calendar/ical/…/basic.ics"
                echoMode: showLink.checked ? TextInput.Normal : TextInput.Password
            }
            QQC2.CheckBox { id: showLink; text: "Show" }
        }
        Hint { text: "Google Calendar on the web: Settings > your calendar > Integrate calendar > \"Secret address in iCal format\". Anyone with that link can read the calendar, so it stays in this widget's settings on this computer only." }
        RowLayout {
            Kirigami.FormData.label: "Read it every:"
            enabled: on
            QQC2.SpinBox { id: calendarRefreshMinutes; from: 5; to: 240; stepSize: 5 }
            QQC2.Label { text: "minutes"; opacity: 0.7 }
        }
        Hint { text: "Google can take a while to show a change in the link. Right-click " + (onWindows ? "the moon in the tray" : "the widget") + " > Read the calendar now, any time." }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Which event" }
        QQC2.TextField {
            id: calendarMatch
            Kirigami.FormData.label: "Only events named:"
            enabled: on
            Layout.fillWidth: true
            Layout.maximumWidth: Kirigami.Units.gridUnit * 16
            placeholderText: "Any event (or: Shift, Work)"
        }
        RowLayout {
            Kirigami.FormData.label: "Look ahead:"
            enabled: on
            QQC2.SpinBox { id: calendarLookahead; from: 1; to: 24 }
            QQC2.Label { text: "hours for the next event"; opacity: 0.7 }
        }
        RowLayout {
            Kirigami.FormData.label: "Be there early by:"
            enabled: on
            QQC2.SpinBox { id: calendarEarly; from: 0; to: 180; stepSize: 5 }
            QQC2.Label { text: "minutes"; opacity: 0.7 }
        }
        Hint { text: "The event time is this much before the calendar's start, for a commute or clocking in." }
        QQC2.CheckBox {
            id: calendarUseTitle
            Kirigami.FormData.label: "Event name:"
            enabled: on
            text: "Use the calendar event's title"
        }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Your own time" }
        QQC2.ComboBox {
            id: calendarMissing
            Kirigami.FormData.label: "Nothing coming up:"
            enabled: on
            model: ["Use my own event time", "Night off (no alarm)"]
        }
        QQC2.CheckBox {
            id: calendarEditOnce
            Kirigami.FormData.label: "Changing the time:"
            enabled: on
            text: "Sets it for the next event only"
        }
        Hint {
            enabled: on
            text: calendarEditOnce.checked ? "Your time wins over the calendar, and over a night off, until it starts; then the calendar takes over again. Clear it on the card any time."
                                           : "Changing the time changes your own time, used only when the calendar has nothing."
        }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Upcoming events on the card" }
        RowLayout {
            Kirigami.FormData.label: "List:"
            enabled: on
            QQC2.SpinBox { id: calendarUpcoming; from: 0; to: 10 }
            QQC2.Label { text: calendarUpcoming.value === 0 ? "events (none)" : "events after the one followed"; opacity: 0.7 }
        }
        RowLayout {
            Kirigami.FormData.label: "Up to:"
            enabled: on && calendarUpcoming.value > 0
            QQC2.SpinBox { id: calendarUpcomingDays; from: 1; to: 14 }
            QQC2.Label { text: "days ahead"; opacity: 0.7 }
        }
        QQC2.CheckBox {
            id: calendarUpcomingAll
            enabled: on && calendarUpcoming.value > 0
            text: "Every event, not only the ones named above"
        }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Schedules by event" }
        QQC2.CheckBox {
            id: calendarSwitch
            Kirigami.FormData.label: "Switch:"
            enabled: on
            text: "Pick the schedule by the event's title"
        }
        QQC2.TextArea {
            id: calendarScheduleMap
            Kirigami.FormData.label: "Rules:"
            enabled: on && calendarSwitch.checked
            Layout.fillWidth: true
            Layout.maximumWidth: Kirigami.Units.gridUnit * 20
            Layout.preferredHeight: Kirigami.Units.gridUnit * 4
            placeholderText: "Shift = Work\nDentist = Appointment"
        }
        Hint {
            enabled: on && calendarSwitch.checked
            text: "One \"word = schedule\" a line. The first word found in the event's title picks that schedule, once per event, so switching back by hand sticks until the next one. Your schedules: " + (scheduleNames || "none yet") + "."
        }
    }
}
