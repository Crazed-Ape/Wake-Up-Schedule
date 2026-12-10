import QtQuick
import "../code/calendar.js" as CAL

// Downloads the calendar the widget follows (an .ics link, such as Google Calendar's
// "Secret address in iCal format") and keeps its events. The download is kept in
// ~/.cache/wake-up-schedule/calendar.ics, so a sleeping network or a restart still has
// the last good copy. Runs curl through Runner.qml, like the updater.
Item {
    id: feed
    required property var cfg
    readonly property bool wanted: cfg.calendarFollow && String(cfg.calendarUrl).trim() !== ""

    property var events: []             // CAL.parseEvents output
    property double lastSync: 0         // ms since 1970 of the last good download (0: never)
    property string problem: ""         // why the last download failed, or ""
    property bool busy: false

    // A link in single quotes for the shell, with any ' inside kept safe.
    function quoted(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'" }
    // The link to download. Apple's and others' "webcal://" links are ordinary HTTPS ones, which curl needs.
    function address() { return String(cfg.calendarUrl).trim().replace(/^webcals?:\/\//i, "https://") }
    function command() {
        return "sh -c 'f=\"$HOME/.cache/wake-up-schedule/calendar.ics\"; mkdir -p \"${f%/*}\"; "
             + "if curl -sfL --max-time 25 -o \"$f.part\" \"$1\"; then mv \"$f.part\" \"$f\"; echo WUS-OK; else rm -f \"$f.part\"; echo WUS-FAIL; fi; "
             + "cat \"$f\" 2>/dev/null' wakeup-calendar " + quoted(address())
    }
    function refresh() {
        if (!wanted || busy || !runner.item) return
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

    onWantedChanged: if (wanted) Qt.callLater(refresh); else { events = []; problem = "" }
    Connections {
        target: feed.cfg
        function onCalendarUrlChanged() { feed.events = []; feed.lastSync = 0; Qt.callLater(feed.refresh) }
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
            if (command.indexOf("wakeup-calendar") < 0) return
            feed.busy = false
            feed.take(output)
        }
    }
}
