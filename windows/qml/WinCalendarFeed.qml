import QtQuick
import "../../package/contents/code/calendar.js" as CAL

// The Windows counterpart of package/contents/ui/CalendarFeed.qml: the same properties and the same
// reading of a download, but it fetches the calendar with Qt's own networking instead of curl, and keeps
// the last good copy in the app's cache folder (calendar.ics), so a sleeping network or a restart still
// has it. The calendar itself is read by the shared calendar.js.
Item {
    id: feed
    required property var cfg
    readonly property bool wanted: cfg.calendarFollow && String(cfg.calendarUrl).trim() !== ""

    property var events: []             // CAL.parseEvents output
    property double lastSync: 0         // ms since 1970 of the last good download (0: never)
    property string problem: ""         // why the last download failed, or ""
    property bool busy: false

    // Apple's and others' "webcal://" links are ordinary HTTPS addresses.
    function address() { return String(cfg.calendarUrl).trim().replace(/^webcals?:\/\//i, "https://") }
    // The download in progress, so a stuck one (sleep, a Wi-Fi change) can be given up on, as curl's
    // --max-time does on Plasma; giving up reads as a failed download, and the last copy is used.
    property var request: null
    Timer { id: giveUp; interval: 30000; onTriggered: if (feed.request) feed.request.abort() }
    function refresh() {
        if (!wanted || busy) return
        busy = true
        var request = new XMLHttpRequest()
        feed.request = request
        giveUp.restart()
        request.onreadystatechange = function () {
            if (request.readyState !== XMLHttpRequest.DONE) return
            giveUp.stop()
            feed.request = null
            feed.busy = false
            var text = request.status === 200 ? request.responseText : ""
            if (CAL.looksLikeCalendar(text)) {
                host.writeCache("calendar.ics", text)
                feed.take("WUS-OK\n" + text)
            } else {
                feed.take("WUS-FAIL\n" + (text || host.readCache("calendar.ics")))
            }
        }
        request.open("GET", address())
        request.send()
    }
    // The same as CalendarFeed.take: first line WUS-OK or WUS-FAIL, then the calendar text.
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
}
