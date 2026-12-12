.pragma library

// Wake-Up Schedule: following a calendar. Pure logic, no UI (tests/test_calendar.js and
// tests/test_calendar_zones.js cover it).
//
// The widget downloads a calendar as an iCalendar (.ics) file, such as Google Calendar's
// "Secret address in iCal format", and takes the next timed event in it as the event time.
// This file reads that text and picks the event; ui/CalendarFeed.qml fetches it.
//
// What it understands, enough for a work calendar:
//   1. timed and all-day events (all-day ones are never used);
//   2. times in UTC (…Z), with a TZID (read as this computer's local time; see note), or floating;
//   3. repeating events with RRULE FREQ=DAILY or WEEKLY (INTERVAL, BYDAY, COUNT, UNTIL),
//      EXDATE to skip one (a date alone skips that day's), and a RECURRENCE-ID copy that
//      moves or renames one occurrence;
//   4. cancelled events (STATUS:CANCELLED) are left out;
//   5. the days the clocks change: a repeat keeps its clock time as written, UNTIL as a date
//      runs to that day's own midnight, and a time the clocks skip moves on by the change
//      (RFC 5545, 3.3.5), on that day only.
// Note: a TZID is taken as the computer's own zone. Google writes your calendar's zone there,
// which is the same as the computer's for one person's calendar.

var DAY_MS = 86400000

// Lines that continue on the next line start with a space or a tab (RFC 5545, 3.1).
function unfold(text) {
    return String(text || "").replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n")
}

function unescapeText(v) {
    return String(v).replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim()
}

// "20261121T123000Z", "20261121T123000", "20261121" → { ms, allDay, wall }
// wall is the clock time as written ([year, month from 0, day, hour, minute, second]) for a local
// time, null for UTC: a time in the hour the clocks skip has no moment of its own, and a repeat
// that starts there keeps the written time on its other days.
function parseStamp(value, params) {
    var v = String(value).trim()
    var m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z?))?$/.exec(v)
    if (!m) return null
    var y = +m[1], mo = +m[2] - 1, d = +m[3]
    var allDay = !m[4] || /VALUE=DATE(?!-)/.test(params || "")
    if (allDay) return { ms: new Date(y, mo, d).getTime(), allDay: true, wall: [y, mo, d, 0, 0, 0] }
    var h = +m[4], mi = +m[5], s = +(m[6] || 0)
    if (m[7] === "Z") return { ms: Date.UTC(y, mo, d, h, mi, s), allDay: false, wall: null }
    return { ms: new Date(y, mo, d, h, mi, s).getTime(), allDay: false, wall: [y, mo, d, h, mi, s] }
}

// Splits "DTSTART;TZID=America/Denver:20261121T123000" into name, params and value.
function splitLine(line) {
    var colon = -1, quoted = false
    for (var i = 0; i < line.length; i++) {
        var c = line[i]
        if (c === '"') quoted = !quoted
        else if (c === ":" && !quoted) { colon = i; break }
    }
    if (colon < 0) return null
    var head = line.slice(0, colon), semi = head.indexOf(";")
    return { name: (semi < 0 ? head : head.slice(0, semi)).toUpperCase(), params: semi < 0 ? "" : head.slice(semi + 1), value: line.slice(colon + 1) }
}

// Every VEVENT as { uid, title, start, wall, end, allDay, rrule, exdates, exdays, recurrenceId, cancelled }.
// exdates are the moments an EXDATE skips; exdays the days (dayNumber) an EXDATE written as a date skips.
function parseEvents(text) {
    var out = [], ev = null, lines = unfold(text)
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i]
        if (line === "BEGIN:VEVENT") { ev = { uid: "", title: "", start: null, wall: null, end: null, allDay: false, rrule: null, exdates: [], exdays: [], recurrenceId: null, cancelled: false }; continue }
        if (line === "END:VEVENT") { if (ev && ev.start !== null) out.push(ev); ev = null; continue }
        if (!ev) continue
        var p = splitLine(line)
        if (!p) continue
        if (p.name === "SUMMARY") ev.title = unescapeText(p.value)
        else if (p.name === "UID") ev.uid = p.value.trim()
        else if (p.name === "DTSTART") { var st = parseStamp(p.value, p.params); if (st) { ev.start = st.ms; ev.wall = st.wall; ev.allDay = st.allDay } }
        else if (p.name === "DTEND") { var en = parseStamp(p.value, p.params); if (en) ev.end = en.ms }
        else if (p.name === "RRULE") ev.rrule = parseRule(p.value)
        else if (p.name === "EXDATE") p.value.split(",").forEach(function (x) {
            var e = parseStamp(x, p.params)
            if (e && e.allDay) ev.exdays.push(dayNumber(e.wall[0], e.wall[1], e.wall[2]))
            else if (e) ev.exdates.push(e.ms)
        })
        else if (p.name === "RECURRENCE-ID") { var r = parseStamp(p.value, p.params); if (r) ev.recurrenceId = r.ms }
        else if (p.name === "STATUS") ev.cancelled = /CANCELLED/i.test(p.value)
    }
    return out
}

function parseRule(value) {
    var rule = {}
    String(value).split(";").forEach(function (part) {
        var kv = part.split("=")
        if (kv.length === 2) rule[kv[0].toUpperCase()] = kv[1]
    })
    return rule
}

var WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"]

// Days are counted on the calendar, not in 24-hour steps: the days the clocks change have 23
// or 25 hours (or 23½ and 24½ where they move half an hour).
function dayNumber(y, mo, d) { return Math.round(Date.UTC(y, mo, d) / DAY_MS) }
function weekdayOf(y, mo, d) { return new Date(Date.UTC(y, mo, d)).getUTCDay() }
// The last moment of the local day that `ms` falls on: the next midnight, less a millisecond.
function endOfDay(ms) { var d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1 }

// The start times of an event between `from` and `to` (ms), repeats worked out.
// Only DAILY and WEEKLY repeat; any other rule gives just the first occurrence.
function occurrences(ev, from, to) {
    var r = ev.rrule
    if (!r || (r.FREQ !== "DAILY" && r.FREQ !== "WEEKLY")) return ev.start >= from && ev.start <= to ? [ev.start] : []
    var interval = Math.max(1, parseInt(r.INTERVAL || "1", 10) || 1)
    var count = r.COUNT ? parseInt(r.COUNT, 10) : Infinity
    // UNTIL is the last moment a repeat may start; a date alone means to the end of that day.
    var last = r.UNTIL ? parseStamp(r.UNTIL) : null
    var until = !last ? Infinity : last.allDay ? endOfDay(last.ms) : last.ms
    var byDay = r.BYDAY ? r.BYDAY.split(",").map(function (d) { return WEEKDAYS.indexOf(d.slice(-2)) }).filter(function (d) { return d >= 0 }) : null
    // Weeks start on WKST, Monday when it isn't given (RFC 5545), which decides which weeks an
    // every-other-week repeat with a Sunday in it falls in.
    var wkst = r.WKST ? WEEKDAYS.indexOf(String(r.WKST).toUpperCase()) : 1
    if (wkst < 0) wkst = 1
    var first = new Date(ev.start), out = [], made = 0
    // Walk day by day from the first occurrence, keeping the clock time as written (so a repeat
    // stays at 12:30 across a daylight-saving change). A start written in UTC (ending in Z) repeats
    // in UTC, as RFC 5545 builds repeats in DTSTART's own form: it keeps its UTC time and its UTC
    // days, so on this clock it moves an hour when the clocks change, as calendar apps show it.
    var utc = !ev.wall
    var w = ev.wall || [first.getUTCFullYear(), first.getUTCMonth(), first.getUTCDate(), first.getUTCHours(), first.getUTCMinutes(), first.getUTCSeconds()]
    var firstDay = dayNumber(w[0], w[1], w[2]), firstWeekday = weekdayOf(w[0], w[1], w[2])
    var weekStart = firstDay - (firstWeekday - wkst + 7) % 7
    // Without COUNT, the days before `from` don't need walking, so start just before it: a repeat
    // that began years ago is found as quickly as a new one. With COUNT, every one from the first counts.
    var skip = !r.COUNT && from > ev.start ? Math.max(0, Math.floor((from - ev.start) / DAY_MS) - 2) : 0
    for (var n = skip; n < skip + 3700 && made < count; n++) {
        var t = utc ? Date.UTC(w[0], w[1], w[2] + n, w[3], w[4], w[5]) : new Date(w[0], w[1], w[2] + n, w[3], w[4], w[5]).getTime()
        if (t > until || t > to) break
        var weekday = (firstWeekday + n) % 7, ok
        // The start always counts as the first occurrence (RFC 5545, 3.3.10), on a BYDAY day or not.
        if (n === 0) ok = true
        else if (r.FREQ === "DAILY") ok = n % interval === 0 && (!byDay || byDay.indexOf(weekday) >= 0)
        else {
            var weeks = Math.floor((firstDay + n - weekStart) / 7)
            ok = weeks % interval === 0 && (byDay ? byDay.indexOf(weekday) >= 0 : weekday === firstWeekday)
        }
        if (!ok) continue
        made++
        // An EXDATE written as a date names a day on this clock, so a repeat written in UTC is matched by its day here.
        var here = utc ? new Date(t) : null
        var day = utc ? dayNumber(here.getFullYear(), here.getMonth(), here.getDate()) : firstDay + n
        if (t >= from && ev.exdates.indexOf(t) < 0 && (ev.exdays || []).indexOf(day) < 0) out.push(t)
    }
    return out
}

// Every timed event starting between `from` and `to` (ms) as { start, title },
// earliest first. A moved or renamed occurrence replaces the one it stands for.
function eventsBetween(events, from, to) {
    var moved = {}, list = []
    events.forEach(function (e) { if (e.recurrenceId !== null) moved[e.uid + "@" + e.recurrenceId] = e })
    events.forEach(function (e) {
        if (e.recurrenceId !== null || e.allDay) return
        occurrences(e, from, to).forEach(function (t) {
            var m = moved[e.uid + "@" + t]
            if (m) { if (!m.cancelled && !m.allDay && m.start >= from && m.start <= to) list.push({ start: m.start, title: m.title }) }
            else if (!e.cancelled) list.push({ start: t, title: e.title })
        })
    })
    events.forEach(function (e) {   // a moved occurrence whose original falls outside the window
        if (e.recurrenceId === null || e.cancelled || e.allDay) return
        if (e.start >= from && e.start <= to && !list.some(function (x) { return x.start === e.start && x.title === e.title })) list.push({ start: e.start, title: e.title })
    })
    return list.sort(function (a, b) { return a.start - b.start })
}

// The event the widget should follow, or null:
//   opts.match      only events whose title contains this text (any case); "" for any
//   opts.lookahead  hours ahead to look, 1 to 24 (the widget plans one night at a time)
//   opts.early      minutes before the calendar start to treat as the event time
// Returns { min, title, start, at } (min: minutes after midnight; at: the calendar start).
function nextEvent(events, nowMs, opts) {
    opts = opts || {}
    var hours = Math.max(1, Math.min(24, opts.lookahead || 24))
    var early = Math.max(0, opts.early || 0)
    var match = String(opts.match || "").trim().toLowerCase()
    var words = match ? match.split(/\s*,\s*/).filter(function (w) { return w }) : []
        var list = eventsBetween(events, nowMs - early * 60000, nowMs + hours * 3600000)
    for (var i = 0; i < list.length; i++) {
        var e = list[i], t = e.title.toLowerCase()
        if (words.length && !words.some(function (w) { return t.indexOf(w) >= 0 })) continue
        var target = e.start - early * 60000
        if (target <= nowMs) continue
        var d = new Date(target)
        return { min: d.getHours() * 60 + d.getMinutes(), title: e.title, start: target, at: e.start }
    }
    return null
}

// Checks text is a calendar at all (a wrong link gives a web page instead).
function looksLikeCalendar(text) { return /BEGIN:VCALENDAR/.test(String(text || "")) }

// The next few events for the card's list: { start, title }, earliest first.
//   opts.days   how many days ahead (1 to 14), opts.max how many (1 to 10), opts.match as in nextEvent
function upcoming(events, nowMs, opts) {
    opts = opts || {}
    var days = Math.max(1, Math.min(14, opts.days || 7)), max = Math.max(1, Math.min(10, opts.max || 3))
    var match = String(opts.match || "").trim().toLowerCase()
    var words = match ? match.split(/\s*,\s*/).filter(function (w) { return w }) : []
    return eventsBetween(events, nowMs, nowMs + days * DAY_MS).filter(function (e) {
        var t = e.title.toLowerCase()
        return !words.length || words.some(function (w) { return t.indexOf(w) >= 0 })
    }).slice(0, max)
}
