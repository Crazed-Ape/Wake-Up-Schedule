import QtQuick
import QtQuick.Window
import Qt.labs.platform as Platform
import "../../package/contents/ui"
import "../../package/contents/code/timeline.js" as TL

// Wake-Up Schedule for Windows: the Windows counterpart of package/contents/ui/main.qml.
//
// The same Store, Theme, card (FullView) and panel view (CompactView) as the Plasma widget, set up the way
// main.qml sets them up. What Plasma gave the widget comes from here instead:
//   the panel icon      the moon in the tray, and the moon and text on the taskbar (TaskbarText.qml)
//   the popup           a borderless window by the tray that holds the card (CardWindow.qml)
//   the settings window SettingsWindow.qml, showing the same six pages plus a Windows page
//   curl, notify-send   WinCalendarFeed.qml (Qt's own downloads) and Windows notifications from the tray
//   updates             WinUpdater.qml: the installer from the project's GitHub releases
//   the saved settings  appSettings (windows/src/Settings.h), with the keys and defaults of main.xml
Item {
    id: app

    readonly property var cfg: appSettings
    property bool pinned: false
    // The count-up on the event time plays once, the first time the card opens.
    property bool introPlayed: false
    signal firstOpen()
    readonly property bool open: cardWindow.visible

    function toggle() { cardWindow.toggle() }
    function showCard() { cardWindow.showNear() }
    function closeCard() { cardWindow.hide() }
    function openSettings(page) { settingsWindow.showPage(page === undefined ? 0 : page) }
    function notify(title, body, urgent) {
        tray.showMessage(title, body, urgent ? Platform.SystemTrayIcon.Warning : Platform.SystemTrayIcon.Information, urgent ? 30000 : 10000)
    }

    onOpenChanged: {
        if (!open) { schedule.putAway(); return }
        updates.checkIfDue()
        if (!introPlayed) { introPlayed = true; firstOpen() }
    }

    Theme {
        id: look
        h: schedule.colors.h; s: schedule.colors.s; l: schedule.colors.l
        fx: app.cfg.effects
        light: app.cfg.lighting / 100
        largePrint: app.cfg.largePrint
        overMotion: app.cfg.showStars
    }
    WinCalendarFeed {
        id: calendar
        cfg: app.cfg
    }
    Store {
        id: schedule
        cfg: app.cfg
        active: app.open
        calendarWanted: calendar.wanted
        calendarEvents: calendar.events
        calendarProblem: calendar.problem
        calendarSynced: calendar.lastSync
    }
    Connections {
        target: schedule
        function onRemind(title, body, urgent) { app.notify(title, body, urgent) }
    }
    WinUpdater {
        id: updates
        cfg: app.cfg
        installed: host.version
    }
    Connections {
        target: host
        function onOpenRequested() { app.showCard() }
        function onSettingsRequested() { app.openSettings(0) }
        function onInstallerFailed(why) { updates.failed(why) }
    }

    // ---- the tray ----
    // Which moon to show: the same colours as the panel moon (CompactView.qml), drawn ahead of time
    // in windows/icons (tools/make_icons.py).
    readonly property string moonState: {
        var h = schedule.headline
        if (schedule.alert && (cfg.panelAlert === 1 || cfg.panelAlert === 3)) return "alert"
        if (h.tone === "off") return "off"
        if (!cfg.panelTint || h.tone === "calm") return "calm"
        if (h.tone === "sleep") return "sleep" + TL.clamp(Math.floor(h.hours), 1, 8)
        return "go"
    }
    readonly property string toolTip: {
        var h = schedule.headline
        var lines = [schedule.schedules.length > 1 ? schedule.title.replace(/\n/g, " ") : "Wake-Up Schedule", h.long]
        if (!schedule.nightOff)
            lines.push(schedule.liveEventLabel + " at " + schedule.clockLine(schedule.liveEventMin))
        if (updates.available) lines.push("Version " + updates.latest + " is available")
        return lines.join("\n")
    }

    Platform.SystemTrayIcon {
        id: tray
        visible: false   // shown once its icon is set, below
        icon.source: Qt.resolvedUrl("../icons/tray-" + app.moonState + ".png")
        // Windows cuts tray tooltips off at 127 characters.
        tooltip: app.toolTip.length > 127 ? app.toolTip.slice(0, 126) + "…" : app.toolTip
        menu: trayMenu
        onActivated: reason => {
            // Windows reports a double-click as a click and then a double-click: only the click toggles.
            if (reason === Platform.SystemTrayIcon.Trigger) app.toggle()
            else if (reason === Platform.SystemTrayIcon.MiddleClick && app.cfg.panelMiddleClick) schedule.cycle(1)
        }
        onMessageClicked: app.showCard()
    }

    // The same choices as the Plasma widget's right-click menu, and a few a tray needs.
    Platform.Menu {
        id: trayMenu
        Platform.MenuItem { text: "Open the card"; onTriggered: app.showCard() }
        Platform.MenuSeparator {}
        Platform.MenuItem {
            text: "Night off (no wake-up for " + schedule.weekdayName(schedule.night.weekday) + ")"
            checkable: true
            checked: schedule.nightOff
            onTriggered: schedule.toggleNight()
        }
        Platform.MenuItem { text: "Back to the calendar (drop my time)"; visible: schedule.ownTime !== null; onTriggered: schedule.clearOwnTime() }
        Platform.MenuItem { text: "Read the calendar now"; visible: calendar.wanted; onTriggered: calendar.refresh() }
        Platform.MenuItem {
            text: "Send a test reminder"
            visible: app.cfg.notifyOn
            onTriggered: app.notify("Wake-Up Schedule", "Reminders work. " + schedule.headline.long, app.cfg.notifyUrgent)
        }
        Platform.MenuItem { text: "Next schedule"; visible: schedule.schedules.length > 1; onTriggered: schedule.cycle(1) }
        Platform.MenuSeparator {}
        Platform.MenuItem { text: "Settings…"; onTriggered: app.openSettings(0) }
        Platform.MenuItem { text: "Quit Wake-Up Schedule"; onTriggered: Qt.quit() }
    }

    // ---- the windows ----
    CardWindow {
        id: cardWindow
        theme: look
        store: schedule
        updater: updates
        app: app
    }
    TaskbarText {
        id: taskbarText
        theme: look
        store: schedule
        updater: updates
        app: app
        menu: trayMenu
    }
    SettingsWindow {
        id: settingsWindow
    }

    // ---- starting ----
    Component.onCompleted: {
        Qt.callLater(tray.show)
        if (host.selftestFolder !== "") return
        // Opened from the Start menu or the installer: show the card. Started with Windows: stay in the tray.
        if (!host.background) Qt.callLater(app.showCard)
        if (!app.cfg.firstRunDone) {
            app.cfg.firstRunDone = true
            Qt.callLater(function () {
                schedule.notice("Wake-Up Schedule lives in the tray and on the taskbar: click the moon to open it, right-click for more.", false)
            })
        }
    }

    Loader {
        active: host.selftestFolder !== ""
        source: "SelfTest.qml"
    }
}
