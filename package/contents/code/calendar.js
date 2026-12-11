.pragma library

// Wake-Up Schedule: following a calendar. Pure logic, no UI (tests/test_calendar.js covers it).
//
// The widget downloads a calendar as an iCalendar (.ics) file, such as Google Calendar's
// "Secret address in iCal format", and takes the next timed event in it as the event time.
// This file reads that text and picks the event; ui/CalendarFeed.qml fetches it.
//
// What it understands, enough for a work calendar:
//   1. timed and all-day events (all-day ones are never used);
//   2. times in UTC (…Z), with a TZID (read as this computer's local time; see note), or floating;
//   3. repeating events with RRULE FREQ=DAILY or WEEKLY (INTERVAL, BYDAY, COUNT, UNTIL),
//      EXDATE to skip one, and a RECURRENCE-ID copy that moves or renames one occurrence;
//   4. cancelled events (STATUS:CANCELLED) are left out.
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

// "20261121T123000Z", "20261121T123000", "20261121" → { ms, allDay }
function parseStamp(value, params) {
    var v = String(value).trim()
    var m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z?))?$/.exec(v)
    if (!m) return null
    var y = +m[1], mo = +m[2] - 1, d = +m[3]
    var allDay = !m[4] || /VALUE=DATE(?!-)/.test(params || "")
    if (allDay) return { ms: new Date(y, mo, d).getTime(), allDay: true }
    var h = +m[4], mi = +m[5], s = +(m[6] || 0)
    if (m[7] === "Z") return { ms: Date.UTC(y, mo, d, h, mi, s), allDay: false }
    return { ms: new Date(y, mo, d, h, mi, s).getTime(), allDay: false }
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

// Every VEVENT as { uid, title, start, end, allDay, rrule, exdates, recurrenceId, cancelled }.
function parseEvents(text) {
    var out = [], ev = null, lines = unfold(text)
    for (var i = 0; i < lines.length; i++) {
        var line = lines[i]
        if (line === "BEGIN:VEVENT") { ev = { uid: "", title: "", start: null, end: null, allDay: false, rrule: null, exdates: [], recurrenceId: null, cancelled: false }; continue }
        if (line === "END:VEVENT") { if (ev && ev.start !== null) out.push(ev); ev = null; continue }
        if (!ev) continue
        var p = splitLine(line)
        if (!p) continue
        if (p.name === "SUMMARY") ev.title = unescapeText(p.value)
        else if (p.name === "UID") ev.uid = p.value.trim()
        else if (p.name === "DTSTART") { var st = parseStamp(p.value, p.params); if (st) { ev.start = st.ms; ev.allDay = st.allDay } }
        else if (p.name === "DTEND") { var en = parseStamp(p.value, p.params); if (en) ev.end = en.ms }
        else if (p.name === "RRULE") ev.rrule = parseRule(p.value)
        else if (p.name === "EXDATE") p.value.split(",").forEach(function (x) { var e = parseStamp(x, p.params); if (e) ev.exdates.push(e.ms) })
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

// The start times of an event between `from` and `to` (ms), repeats worked out.
// Only DAILY and WEEKLY repeat; any other rule gives just the first occurrence.
function occurrences(ev, from, to) {
    var r = ev.rrule
    if (!r || (r.FREQ !== "DAILY" && r.FREQ !== "WEEKLY")) return ev.start >= from && ev.start <= to ? [ev.start] : []
    var interval = Math.max(1, parseInt(r.INTERVAL || "1", 10) || 1)
    var count = r.COUNT ? parseInt(r.COUNT, 10) : Infinity
    // UNTIL is the last moment a repeat may start; a date alone means to the end of that day.
    var last = r.UNTIL ? parseStamp(r.UNTIL) : null
    var until = !last ? Infinity : last.allDay ? last.ms + DAY_MS - 1 : last.ms
    var byDay = r.BYDAY ? r.BYDAY.split(",").map(function (d) { return WEEKDAYS.indexOf(d.slice(-2)) }).filter(function (d) { return d >= 0 }) : null
    // Weeks start on WKST, Monday when it isn't given (RFC 5545), which decides which weeks an
    // every-other-week repeat with a Sunday in it falls in.
    var wkst = r.WKST ? WEEKDAYS.indexOf(String(r.WKST).toUpperCase()) : 1
    if (wkst < 0) wkst = 1
    var first = new Date(ev.start), out = [], made = 0
    // Walk day by day from the first occurrence, keeping the local wall-clock time
    // (so a repeat stays at 12:30 across a daylight-saving change).
    var weekStart = new Date(first.getFullYear(), first.getMonth(), first.getDate() - (first.getDay() - wkst + 7) % 7)
    // Without COUNT, the days before `from` don't need walking, so start just before it: a repeat
    // that began years ago is found as quickly as a new one. With COUNT, every one from the first counts.
    var skip = !r.COUNT && from > ev.start ? Math.max(0, Math.floor((from - ev.start) / DAY_MS) - 2) : 0
    for (var n = skip; n < skip + 3700 && made < count; n++) {
        var day = new Date(first.getFullYear(), first.getMonth(), first.getDate() + n, first.getHours(), first.getMinutes(), first.getSeconds())
        var t = day.getTime()
        if (t > until || t > to) break
        var ok
        if (r.FREQ === "DAILY") ok = n % interval === 0 && (!byDay || byDay.indexOf(day.getDay()) >= 0)
        else {
            var dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate())
            var weeks = Math.floor((dayStart.getTime() - weekStart.getTime() + 3600000) / (7 * DAY_MS))
            ok = weeks % interval === 0 && (byDay ? byDay.indexOf(day.getDay()) >= 0 : day.getDay() === first.getDay())
        }
        if (!ok) continue
        made++
        if (t >= from && ev.exdates.indexOf(t) < 0) out.push(t)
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
