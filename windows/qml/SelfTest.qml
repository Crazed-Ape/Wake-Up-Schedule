import QtQuick

// Run with --selftest <folder>: opens every window the app has, checks them, saves a picture of each in
// the folder, prints one line per check, and quits (exit code 0 when everything passed). The Windows build
// runs it on GitHub's Windows machines after every build, and it runs on Linux for development.
// It holds the clock at fixed times, so the pictures always show the same thing.
Item {
    id: test
    readonly property string out: host.selftestFolder
    property int passed: 0
    property int failed: 0
    property int step: 0

    function check(what, ok, detail) {
        if (ok) passed++
        else failed++
        console.info((ok ? "ok   " : "FAIL ") + what + (detail === undefined ? "" : "  " + JSON.stringify(detail)))
    }
    function grab(win, name) { check("picture " + name, host.saveWindowPicture(win, name)) }
    function at(h, m) { schedule.fixedNow = h * 60 + m; schedule.readClock() }

    readonly property var steps: [
        function () {
            check("settings: every key from main.xml and windows.xml", appSettings.isKnown("schedules") && appSettings.isKnown("panelStyle") && appSettings.isKnown("taskbarText"))
            check("settings: defaults", appSettings.panelStyle === 1 && appSettings.taskbarText === true && appSettings.use24h === false,
                  { panelStyle: appSettings.panelStyle, taskbarText: appSettings.taskbarText, use24h: appSettings.use24h })
            check("schedule loaded", schedule.schedules.length === 1 && schedule.steps.count === 4)
            schedule.fixedDay = 3; schedule.fixedDate = 20500
            at(14, 0)
            check("headline at 2 PM", schedule.headline.bed === "9:50 PM", schedule.headline.bed)
            app.showCard()
        },
        function () {
            check("card window open", cardWindow.visible && cardWindow.width >= 360 && cardWindow.height >= 300, { w: cardWindow.width, h: cardWindow.height })
            var bar = host.taskbar()
            check("card window inside the screen's free area", cardWindow.x >= bar.areaX - 60 && cardWindow.x + cardWindow.width <= bar.areaX + bar.areaWidth + 60
                  && cardWindow.y + cardWindow.height <= bar.areaY + bar.areaHeight + 60, { x: cardWindow.x, y: cardWindow.y, area: [bar.areaX, bar.areaY, bar.areaWidth, bar.areaHeight] })
        },
        function () { grab(cardWindow, "card-2pm") },
        function () { at(23, 0) },
        function () { check("headline at 11 PM is about sleep", schedule.headline.tone === "sleep", schedule.headline.tone); grab(cardWindow, "card-11pm") },
        function () { at(6, 30) },
        function () { check("headline at 6:30 AM is the morning", schedule.headline.tone === "go", schedule.headline.tone); grab(cardWindow, "card-630am") },
        function () { at(14, 0); app.closeCard() },
        function () {
            check("card closes", !cardWindow.visible)
            var bar = host.taskbar()
            console.info("taskbar " + JSON.stringify(bar))
            check("taskbar found", bar.found === true, bar)
            console.info("taskbar text state " + JSON.stringify({ placed: taskbarText.placed, full: taskbarText.hiddenForFullScreen, on: appSettings.taskbarText, visible: taskbarText.visible }))
            check("taskbar text shown", taskbarText.visible && taskbarText.width > 20 && taskbarText.height > 20, { x: taskbarText.x, y: taskbarText.y, w: taskbarText.width, h: taskbarText.height })
            var horizontal = bar.edge === "bottom" || bar.edge === "top"
            check("taskbar text sits on the taskbar, before the tray", horizontal
                  ? taskbarText.y === Math.round(bar.y) && taskbarText.x + taskbarText.width <= bar.trayX
                  : taskbarText.x === Math.round(bar.x) && taskbarText.y + taskbarText.height <= bar.trayY,
                  { text: [taskbarText.x, taskbarText.y, taskbarText.width, taskbarText.height], tray: [bar.trayX, bar.trayY] })
            check("tray moon picked", app.moonState === "calm", app.moonState)
        },
        function () { grab(taskbarText, "taskbar-text") },
        function () { appSettings.panelStyle = 7 },
        function () { grab(taskbarText, "taskbar-text-row") },
        function () { appSettings.panelStyle = 1; at(23, 0) },
        function () { check("tray moon by sleep left", app.moonState.indexOf("sleep") === 0, app.moonState); grab(taskbarText, "taskbar-text-11pm") },
        function () { at(14, 0); app.openSettings(0) },
        function () {
            check("settings window open", settingsWindow.visible)
            var page = settingsWindow.pageAt(0)
            check("Card page loaded with its settings", page !== null && page.cfg_use24h === false && page.cfg_cardWidth === 380, page ? { use24h: page.cfg_use24h, cardWidth: page.cfg_cardWidth } : null)
            if (page) { page.cfg_use24h = true; settingsWindow.apply() }
            check("Apply saves a setting", appSettings.use24h === true && schedule.headline.bed === "21:50", schedule.headline.bed)
            appSettings.use24h = false
        },
        function () { grab(settingsWindow, "settings-1-card") },
        // Cancel: a change on a page is thrown away, and the page reads the saved value when it opens again.
        function () { settingsWindow.pageAt(0).cfg_use24h = true; settingsWindow.close() },
        function () { check("Cancel keeps the saved setting", appSettings.use24h === false); app.openSettings(0) },
        function () { check("a page opened again reads the saved value", settingsWindow.pageAt(0) !== null && settingsWindow.pageAt(0).cfg_use24h === false) },
        function () { settingsWindow.current = 1 }, function () { check("Taskbar text page", settingsWindow.pageAt(1) !== null); grab(settingsWindow, "settings-2-taskbar-text") },
        function () { settingsWindow.current = 2 }, function () { check("Look page", settingsWindow.pageAt(2) !== null); grab(settingsWindow, "settings-3-look") },
        function () { settingsWindow.current = 3 }, function () { check("Calendar page", settingsWindow.pageAt(3) !== null); grab(settingsWindow, "settings-4-calendar") },
        function () { settingsWindow.current = 4 }, function () { check("Reminders page", settingsWindow.pageAt(4) !== null); grab(settingsWindow, "settings-5-reminders") },
        function () { settingsWindow.current = 5 }, function () { check("Updates page", settingsWindow.pageAt(5) !== null); grab(settingsWindow, "settings-6-updates") },
        function () { settingsWindow.current = 6 }, function () { check("Windows page", settingsWindow.pageAt(6) !== null); grab(settingsWindow, "settings-7-windows") },
        function () {
            settingsWindow.close()
            // A calendar download, read the way a real one is.
            calendar.take("WUS-OK\nBEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a\nSUMMARY:Shift\nDTSTART:20260101T080000\nDTEND:20260101T160000\nRRULE:FREQ=DAILY\nEND:VEVENT\nEND:VCALENDAR\n")
            check("calendar read", calendar.events.length === 1 && calendar.problem === "", { events: calendar.events.length, problem: calendar.problem })
            check("updater ready", updates.canInstall && !updates.canRestartShell && updates.cloneState === "none")
            // Asks GitHub for the newest release. Only reported: a test machine may have no network, and a
            // private repo answers "not found".
            updates.check()
        },
        function () {},
        function () {},
        function () {
            console.info("update check: " + updates.state + (updates.detail ? " (" + updates.detail + ")" : "") + (updates.latest ? ", latest " + updates.latest : ""))
            console.info("tray available: " + tray.available)
        }
    ]

    Timer {
        id: tick
        interval: 700
        running: true
        repeat: true
        onTriggered: {
            if (test.step < test.steps.length) { test.steps[test.step++](); return }
            stop()
            console.info("SELFTEST " + (test.failed ? "FAILED" : "PASSED") + ": " + test.passed + " passed, " + test.failed + " failed")
            host.quit(test.failed ? 1 : 0)
        }
    }
}
