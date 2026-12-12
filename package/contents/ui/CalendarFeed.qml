import QtQuick
import "../code/calendar.js" as CAL

// Downloads the calendar the widget follows (an .ics link, such as Google Calendar's
// "Secret address in iCal format") and keeps its events. The download is kept in
// ~/.cache/wake-up-schedule/, in a file named for its link (calendar-<MD5 of the link>.ics),
// so a sleeping network or a restart still has the last good copy of that link, and never
// another link's. Copies for other links are deleted, and all of them go when following is
// turned off or the link is cleared. Runs curl through Runner.qml, like the updater.
Item {
    id: feed
    required property var cfg
    readonly property bool wanted: cfg.calendarFollow && String(cfg.calendarUrl).trim() !== ""

    property var events: []             // CAL.parseEvents output
    property double lastSync: 0         // ms since 1970 of the last good download (0: never)
    property string problem: ""         // why the last download failed, or ""
    property bool busy: false
    property bool again: false          // a read was asked for while one was running

    // A link in single quotes for the shell, with any ' inside kept safe.
    function quoted(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'" }
    // The link to download. Apple's and others' "webcal://" links are ordinary HTTPS ones, which curl needs.
    function address() { return String(cfg.calendarUrl).trim().replace(/^webcals?:\/\//i, "https://") }
    // The saved copy's name: the link's MD5, so the name says nothing about the link and only that link reads it.
    function cacheName() { return "calendar-" + Qt.md5(address()) + ".ics" }
    readonly property string cacheDir: "$HOME/.cache/wake-up-schedule"
    function command() {
        return "sh -c 'd=\"" + cacheDir + "\"; f=\"$d/" + cacheName() + "\"; mkdir -p \"$d\"; "
             + "for o in \"$d\"/calendar*.ics; do [ \"$o\" = \"$f\" ] || rm -f \"$o\"; done; "
             + "if curl -sfL --max-time 25 -o \"$f.part\" \"$1\"; then mv \"$f.part\" \"$f\"; echo WUS-OK; else rm -f \"$f.part\"; echo WUS-FAIL; fi; "
             + "cat \"$f\" 2>/dev/null' wakeup-calendar " + quoted(address())
    }
    // Deletes every saved copy (following turned off, or the link cleared).
    function forgetCommand() { return "sh -c 'rm -f \"" + cacheDir + "\"/calendar*.ics' wakeup-calendar-forget" }
    function refresh() {
        if (!wanted || !runner.item) return
        if (busy) { again = true; return }
        busy = true
        runner.item.run(command())
    }
    // Reads a download (also used by the tests): first line WUS-OK or WUS-FAIL, then the file.
    function take(output) {
        var nl = output.indexOf("\n"), head = nl < 0 ? output : output.slice(0, nl), body = nl < 0 ? "" : output.slice(nl + 1)
        var fresh = head.indexOf("WUS-OK") === 0
        if (CAL.looksLikeCalendar(body)) {
            events = CAL.parseEvents(body)
            if (fresh) lastSync = Date.now()
            problem = fresh ? "" : "Couldn't reach the calendar: using the last copy"
        } else {
            problem = body.trim() ? "The link didn't give a calendar (check it's the iCal address)" : "Couldn't reach the calendar yet"
        }
    }
    // A download ended (also used by the tests). One for a link that has since changed, or that
    // ended after following was turned off, is set aside; a read asked for meanwhile runs now.
    function finish(command, output) {
        busy = false
        if (wanted && command === feed.command()) take(output)
        if (again) { again = false; Qt.callLater(refresh) }
    }

    onWantedChanged: {
        if (wanted) { Qt.callLater(refresh); return }
        events = []; problem = ""; lastSync = 0; again = false
        if (runner.item) runner.item.run(forgetCommand())
    }
    Connections {
        target: feed.cfg
        function onCalendarUrlChanged() { feed.events = []; feed.lastSync = 0; feed.problem = ""; Qt.callLater(feed.refresh) }
    }
    Timer {
        interval: Math.max(5, feed.cfg.calendarRefreshMinutes) * 60000
        running: feed.wanted
        repeat: true
        triggeredOnStart: true
        onTriggered: feed.refresh()
    }
    Loader { id: runner; source: "Runner.qml" }
    Connections {
        target: runner.item
        function onFinished(command, exitCode, output) {
            if (command.indexOf("wakeup-calendar-forget") >= 0 || command.indexOf("wakeup-calendar") < 0) return
            feed.finish(command, output)
        }
    }
}
