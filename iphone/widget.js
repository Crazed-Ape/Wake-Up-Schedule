// Wake-Up Schedule for iPhone: a Scriptable widget for the Home Screen and the Lock Screen.
//
// Works back from an event time: when to be asleep, when the alarm rings,
// and each step until you're out the door. The same rules as the Plasma
// widget, cut down to what fits on a phone.
//
// In a widget: shows the plan, or what matters right now.
// Run in the app (or tap the widget): a menu to change the schedule.
// Run from Shortcuts ("Run Script", with any text as its input): hands the
// plan back as a dictionary, for automations (a Focus, alarms).
//
// The schedule is saved in Scriptable's own folder on this phone, in
// wake-up-schedule.json. Two things reach the internet: the optional weather
// lookup (a rounded location, about 1 km, goes to Open-Meteo), and a daily
// look for a newer version of this script on GitHub, which sends nothing
// about you (see "updates" below; it can be turned off in the menu).
// Weather data by Open-Meteo.com, under CC BY 4.0.

// ---------------------------------------------------------------- settings

// The rules about times, the limits and the colours are the desktop widget's own (TL, above, built in
// from package/contents/code/timeline.js), so a fix there reaches the phone with the next build.
const DAY = TL.DAY
const MAX_LEAD = TL.MAX_LEAD      // a step can be at most 12 hours before the event
const MIN_GAP = TL.MIN_GAP        // steps are at least a minute apart
const STORE = "wake-up-schedule.json"
const DAY_NAMES = TL.DAY_NAMES

// The six title-bar colours from the desktop widget: hue, saturation, lightness, and a name for the menu.
const PALETTE = TL.PALETTE.map(c => ({ name: c.name[0].toUpperCase() + c.name.slice(1), h: c.h, s: c.s, l: c.l }))

// The colour of each amount of sleep: green for 6 to 8 hours, warming to red below.
const SLEEP_COLORS = Object.fromEntries(Object.keys(TL.SLEEP_LOOK).map(h => [h, TL.SLEEP_LOOK[h].color]))
const ALARM_COLOR = "#6ee7b7"
const MOON_COLOR = "#f5d97a"

function defaults() {
  return {
    title: TL.DEFAULT_TITLE,
    eventMin: TL.DEFAULT_EVENT,    // 7:30 AM, in minutes after midnight
    sleepHours: TL.DEFAULT_SLEEP,
    eventLabel: TL.DEFAULT_EVENT_LABEL,
    // The desktop's built-in steps. `before`: minutes before the event, earliest first.
    // `ring`: whether the step gets a Clock alarm (set through Shortcuts); the first one does.
    // `extras`: how many more alarms to spread evenly between this step and the next one.
    steps: TL.defaultSteps().map((x, i) => ({ label: x.label, before: x.before, ring: i === 0, extras: 0 })),
    color: TL.DEFAULT_PALETTE,
    use24h: false,
    nightOffDay: null,             // the date ("2026-11-20") of an event whose night is off
    weather: { on: true, unit: "fahrenheit" },   // on the Lock Screen rectangle and line
    place: null,                   // { lat, lon }, rounded, saved from the app's Weather menu
    // Follow a calendar: the next timed event in it (within 24 hours) sets the
    // event time. With none, `missing` says what to do: "time" keeps the time
    // set by hand, "off" treats the night as a night off. `match`: only events
    // whose title has one of these words (commas between them; empty for any).
    // `early`: minutes to be there before the event starts.
    follow: { on: false, id: null, title: null, missing: "time", useTitle: true, match: "", early: 0 },
    // Your own time for one event while following a calendar: { at, min }, where
    // `at` is the moment it's for. It wins over the calendar until then, and
    // goes by itself afterwards (the same rule as the Plasma widget).
    ownTime: null,
    // The Lock Screen: `layout` "big" (big times), "words" (one plain instruction)
    // or "classic"; `countdown` "words" ("2 hr, 10 min") or "timer" ("2:10:00");
    // `backing` "never", or "urgent" for a backing plate at SLEEP NOW and LEAVE NOW.
    lock: { layout: "big", countdown: "words", backing: "never" },
    // The desktop widget's moving background, as a still picture behind the Home Screen widgets.
    // `kind`: one of TL.BACKGROUNDS; `strength`: 5 to 100, as on the desktop; `moment`: which
    // moment of its movement the picture shows ("Another moment" in the menu counts it up).
    background: { on: true, kind: TL.DEFAULT_BACKGROUND, strength: 35, moment: 0 },
    updates: "auto",               // "auto": install new versions; "ask": only say so; "off"
    setupDone: false,              // the two first-run questions have been asked
  }
}

// ---------------------------------------------------------------- time rules

const mod = TL.mod
const clamp = TL.clamp
const pad2 = TL.pad2

// "7:30 AM", or "07:30" with the 24-hour clock: AM and PM always spelled out.
const clock = (min, use24h) => TL.fmtClockLine(min, use24h)
// "1h 40m", "40m", "2h"
const duration = TL.fmtDuration

// Repairs any step list so it obeys the shared rules (TL.normalize): earliest first, a
// minute or more apart, the last one before the event, the first no more than 12 hours
// ahead. The phone's own parts of a step (its alarm and extra alarms) are kept with it.
function normalize(steps) {
  const list = (Array.isArray(steps) ? steps : [])
    .map(s => ({ label: String(s && s.label != null ? s.label : ""), before: Math.round(Number(s && s.before)),
      ring: s && typeof s.ring === "boolean" ? s.ring : null, extras: Math.max(0, Math.round(Number(s && s.extras) || 0)) }))
    .filter(s => isFinite(s.before))
    .sort((a, b) => b.before - a.before)
  if (!list.length) return defaults().steps
  // TL.normalize sorts the same way, so step i of its answer is step i here.
  const out = TL.normalize(list)
  // Steps saved before alarms existed: only the first one rings. Extras never
  // outnumber the minutes in their gap, so no two land on the same minute.
  out.forEach((x, i) => {
    x.ring = list[i].ring === null ? i === 0 : list[i].ring
    x.extras = Math.min(list[i].extras, gapAfter(out, i) - 1)
  })
  return out
}
// Minutes from step i to the next step (or to the event, after the last step).
const gapAfter = TL.gapAfter

// Every Clock alarm the schedule asks for, earliest first: the steps that ring,
// and each step's extras spread as evenly as they can be between it and the
// next step (or the event). Each: { min, label, extra }.
// On the night the clocks change, `min` is what the clock will read then, and `twice`
// marks the second of two moments that read the same (the clocks went back between them).
function alarmPlan(s, now) {
  const out = [], eventMs = ringEvent(now || nowParts(), s)
  const add = (before, label, extra) => out.push({ min: TL.clockBefore(eventMs, before), label, extra,
    twice: TL.clockRepeat(eventMs - before * 60000) === 2 })
  s.steps.forEach((x, i) => {
    const gap = gapAfter(s.steps, i)
    if (x.ring) add(x.before, x.label, false)
    const nextLabel = i < s.steps.length - 1 ? s.steps[i + 1].label : s.eventLabel
    for (let k = 1; k <= x.extras; k++)
      add(x.before - Math.round(k * gap / (x.extras + 1)), x.label + " → " + nextLabel, true)
  })
  return out
}
// "every 10m", or "about every 7m" when the gap doesn't divide evenly.
function spacing(gap, n) {
  const each = gap / (n + 1)
  return (Number.isInteger(each) ? "every " : "about every ") + duration(Math.round(each))
}

// This minute, and the event's next moment, in milliseconds. Bedtime, the alarm and the steps
// count back from that moment in real minutes, so the nights the clocks change come out right.
const minuteOf = now => Math.floor(now.date.getTime() / 60000) * 60000
const eventMoment = (now, s) => TL.nextAt(minuteOf(now), s.eventMin)
// The event the next alarms are for: once this morning's have rung, tomorrow's.
function ringEvent(now, s) {
  const at = eventMoment(now, s)
  return at - s.steps[0].before * 60000 > minuteOf(now) ? at : TL.nextAt(at, s.eventMin)
}
// The clock time of something `before` minutes ahead of the next event.
const stepClock = (now, s, before) => TL.clockBefore(eventMoment(now, s), before)

// Where "now" sits (TL.statusAt, the desktop's own).
//   plan:    bedtime is still ahead
//   late:    bedtime has passed, the alarm hasn't
//   routine: the alarm has gone off; `next` is the next step (steps.length = the event)
function status(now, s) {
  const st = TL.statusAt(minuteOf(now), eventMoment(now, s), s.eventMin, s.steps, s.sleepHours)
  st.next = st.nextIndex
  return st
}

// ---------------------------------------------------------------- saving

const fm = FileManager.local()
const storePath = fm.joinPath(fm.documentsDirectory(), STORE)

function load() {
  const s = defaults()
  try {
    if (fm.fileExists(storePath)) Object.assign(s, JSON.parse(fm.readString(storePath)))
  } catch (e) { /* a damaged file: start from the defaults */ }
  s.steps = normalize(s.steps)
  s.eventMin = mod(Math.round(Number(s.eventMin) || 0))
  s.sleepHours = clamp(Math.round(Number(s.sleepHours) || 8), 1, 8)
  s.color = clamp(Math.round(Number(s.color) || 0), 0, PALETTE.length - 1)
  s.weather = Object.assign({ on: true, unit: "fahrenheit" }, s.weather)
  if (s.weather.unit !== "celsius") s.weather.unit = "fahrenheit"
  if (!s.place || !isFinite(s.place.lat) || !isFinite(s.place.lon)) s.place = null
  s.follow = Object.assign(defaults().follow, s.follow)
  if (!s.follow.id) s.follow.on = false
  s.follow.match = String(s.follow.match || "")
  s.follow.early = clamp(Math.round(Number(s.follow.early) || 0), 0, 240)
  const o = s.ownTime
  s.ownTime = o && isFinite(Number(o.at)) && isFinite(Number(o.min)) ? { at: Number(o.at), min: mod(Math.round(Number(o.min))) } : null
  const lk = Object.assign(defaults().lock, s.lock), dl = defaults().lock
  if (!["big", "words", "classic"].includes(lk.layout)) lk.layout = dl.layout
  if (!["words", "timer"].includes(lk.countdown)) lk.countdown = dl.countdown
  if (!["never", "urgent"].includes(lk.backing)) lk.backing = dl.backing
  s.lock = lk
  const bg = Object.assign(defaults().background, s.background)
  s.background = { on: bg.on !== false, kind: TL.cleanBackground(bg.kind),
    strength: clamp(Math.round(Number(bg.strength) || 35), 5, 100), moment: Math.max(0, Math.round(Number(bg.moment) || 0)) % 1000 }
  if (!["auto", "ask", "off"].includes(s.updates)) s.updates = "auto"
  s.setupDone = !!s.setupDone
  return s
}
function save(s) { fm.writeString(storePath, JSON.stringify(s, null, 2)) }

// ---------------------------------------------------------------- now

function nowParts(date) {
  const d = date || new Date()
  return { date: d, min: d.getHours() * 60 + d.getMinutes() }
}
// The real date and time of something `minsAhead` real minutes from now.
function ahead(now, minsAhead) {
  return new Date(minuteOf(now) + minsAhead * 60000)
}
const dayKey = d => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate())
// The date of the next event, for the night-off switch.
function eventDate(now, s) { return ahead(now, status(now, s).untilEvent) }
function isNightOff(now, s) { return s.nightOffDay === dayKey(eventDate(now, s)) }

// Everything a widget needs to draw, worked out once.
function plan(now, s) {
  const st = status(now, s)
  const alarmMin = st.alarmClock, bedMin = st.bedClock
  const p = {
    st, alarmMin, bedMin, stepMin: before => TL.clockBefore(st.eventMs, before),
    clockNotes: TL.clockNotes(st, s.eventMin, s.use24h), off: isNightOff(now, s) || !!s.calendarOff,
    bed: clock(bedMin, s.use24h), alarm: clock(alarmMin, s.use24h), event: clock(s.eventMin, s.use24h),
    eventDay: DAY_NAMES[eventDate(now, s).getDay()],
    sleepColor: SLEEP_COLORS[s.sleepHours],
  }
  if (st.phase === "plan") {
    p.headline = "Bed " + p.bed
    p.target = ahead(now, st.untilSleep)            // count down to bedtime
    p.targetLabel = "until bedtime"
  } else if (st.phase === "late") {
    const h = Math.floor(st.untilAlarm / 60)
    p.headline = "Sleep now: " + duration(st.untilAlarm)
    p.sleepColor = SLEEP_COLORS[clamp(h, 1, 8)]
    p.target = ahead(now, st.untilAlarm)            // count down to the alarm
    p.targetLabel = "until the alarm"
  } else {
    const isEvent = st.next >= s.steps.length
    p.nextLabel = isEvent ? s.eventLabel : s.steps[st.next].label
    p.headline = p.nextLabel
    p.target = ahead(now, st.untilNext)
    p.targetLabel = "until " + p.nextLabel
  }
  // When the widget should be redrawn: at the next change of phase or step,
  // and at least every 15 minutes (every 5 while "sleep now" is falling).
  const next = st.phase === "plan" ? st.untilSleep : st.phase === "late" ? 5 : st.untilNext
  p.refresh = ahead(now, clamp(next, 1, 15))
  return p
}

// ---------------------------------------------------------------- weather

// Open-Meteo: free for personal use, no key. Cached for 30 minutes, and an old
// answer is shown for up to 6 hours when the phone can't reach it.
const weatherPath = fm.joinPath(fm.documentsDirectory(), "wake-up-weather.json")
const weatherErrorPath = fm.joinPath(fm.documentsDirectory(), "wake-up-weather-error.json")
let weatherError = null          // why the last lookup failed, if it did
const WEATHER_FRESH = 30 * 60 * 1000
const WEATHER_STALE = 6 * 60 * 60 * 1000

function readWeatherCache() {
  try { if (fm.fileExists(weatherPath)) return JSON.parse(fm.readString(weatherPath)) } catch (e) {}
  return null
}
async function getWeather(s, force) {
  if (!s.weather.on || !s.place) return null
  const cache = readWeatherCache()
  const same = cache && cache.lat === s.place.lat && cache.lon === s.place.lon && cache.unit === s.weather.unit
  const age = same ? Date.now() - cache.at : Infinity
  if (!force && age < WEATHER_FRESH) return cache
  let r = null
  try {
    r = new Request("https://api.open-meteo.com/v1/forecast?latitude=" + s.place.lat + "&longitude=" + s.place.lon
      + "&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min"
      + "&forecast_days=1&timezone=auto&temperature_unit=" + s.weather.unit)
    r.timeoutInterval = 15
    const j = await r.loadJSON()
    if (j && j.error) throw new Error("Open-Meteo said: " + j.reason)
    if (!j || !j.current || !j.daily) throw new Error("the answer had no weather in it")
    const out = {
      at: Date.now(), lat: s.place.lat, lon: s.place.lon, unit: s.weather.unit,
      temp: Math.round(j.current.temperature_2m), code: j.current.weather_code, day: j.current.is_day === 1,
      hi: Math.round(j.daily.temperature_2m_max[0]), lo: Math.round(j.daily.temperature_2m_min[0]),
    }
    if (!isFinite(out.temp)) throw new Error("no temperature")
    fm.writeString(weatherPath, JSON.stringify(out))
    weatherError = null
    return out
  } catch (e) {
    // Kept so the app can say why, the next time it's asked.
    const code = r && r.response && r.response.statusCode
    weatherError = (code && code !== 200 ? "HTTP " + code + ": " : "") + (e && e.message ? e.message : String(e))
    try { fm.writeString(weatherErrorPath, JSON.stringify({ at: Date.now(), error: weatherError })) } catch (x) {}
    return age < WEATHER_STALE ? cache : null
  }
}
// ---------------------------------------------------------------- following a calendar

// The schedule as it should be right now: when following a calendar, a copy
// with the next event's start time (and name) in place of the hand-set ones.
// `from` says where the time came from: "calendar", "own" (your own time for
// this one event), "none" (no event in the next 24 hours) or "hand". Any
// trouble reading the calendar: the hand time.
async function withCalendar(s, now) {
  const f = s.follow
  if (!f.on || !f.id) return Object.assign({}, s, { from: "hand" })
  const t = now.date.getTime()
  const own = liveOwnTime(s.ownTime, t)
  if (own) return Object.assign({}, s, { from: "own", eventMin: own.min })
  try {
    const cal = (await Calendar.forEvents()).find(c => c.identifier === f.id)
    if (!cal) return Object.assign({}, s, { from: "hand", calendarGone: true })
    const events = await CalendarEvent.between(new Date(t - earlyOf(f) * 60000), new Date(t + DAY * 60000 - 60000), [cal])
    const next = followedEvent(events, t, f)
    if (!next) return Object.assign({}, s, { from: "none", calendarOff: f.missing === "off" })
    return Object.assign({}, s, {
      from: "calendar",
      eventMin: next.min,
      eventLabel: f.useTitle && next.title ? next.title : s.eventLabel,
    })
  } catch (e) {
    return Object.assign({}, s, { from: "hand" })
  }
}

// The next event to follow: timed, starting after now (less the minutes to be
// there early), and, when `match` has words, with one of them in its title.
// The same rules as nextEvent() in the shared calendar.js. { min, title } or null.
const earlyOf = f => clamp(Math.round(Number(f.early) || 0), 0, 240)
function followedEvent(events, nowMs, f) {
  const words = String(f.match || "").trim().toLowerCase().split(/\s*,\s*/).filter(w => w)
  const list = (events || []).filter(e => !e.isAllDay).sort((a, b) => a.startDate - b.startDate)
  for (const e of list) {
    const title = (e.title || "").trim()
    if (words.length && !words.some(w => title.toLowerCase().includes(w))) continue
    const target = e.startDate.getTime() - earlyOf(f) * 60000
    if (target <= nowMs) continue
    const d = new Date(target)
    return { min: d.getHours() * 60 + d.getMinutes(), title }
  }
  return null
}

// Your own time, this once: the next moment the clock reads `min`, and whether
// it still counts (until that moment, and never more than a day ahead): the
// shared timeline.js's own rules.
const nextAt = TL.nextAt
const liveOwnTime = TL.liveOwnTime

// The SF Symbol for a WMO weather code (the codes Open-Meteo uses).
function weatherSymbol(code, day) {
  if (code === 0) return day ? "sun.max.fill" : "moon.stars.fill"
  if (code <= 2) return day ? "cloud.sun.fill" : "cloud.moon.fill"
  if (code === 3) return "cloud.fill"
  if (code === 45 || code === 48) return "cloud.fog.fill"
  if (code >= 51 && code <= 55) return "cloud.drizzle.fill"
  if (code === 56 || code === 57 || code === 66 || code === 67) return "cloud.sleet.fill"
  if (code >= 61 && code <= 65) return "cloud.rain.fill"
  if (code >= 71 && code <= 77) return "cloud.snow.fill"
  if (code >= 80 && code <= 82) return "cloud.heavyrain.fill"
  if (code === 85 || code === 86) return "cloud.snow.fill"
  if (code >= 95) return "cloud.bolt.rain.fill"
  return "cloud.fill"
}

// ---------------------------------------------------------------- colours

function hslHex(h, s, l) {
  s /= 100; l /= 100
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l)
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return "#" + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join("")
}
function theme(s) {
  const c = PALETTE[s.color]
  return {
    top: new Color(hslHex(c.h, c.s - 9, c.l - 18)),
    bottom: new Color(hslHex(c.h, c.s - 9, c.l - 28)),
    accent: new Color(hslHex(c.h, 72, 67)),
    soft: new Color(hslHex(c.h, 34, 62)),
    text: new Color("#f0f0f8"),
    dim: new Color(DIM_TEXT),             // the dimmest words (see the backgrounds, below)
  }
}

// ---------------------------------------------------------------- backgrounds
// The desktop widget's moving backgrounds, as a still picture behind the Home Screen widgets. A
// widget can't run an animation, and a hidden web page is too much for a widget's small share of
// memory, so the picture is drawn here in the app whenever the look changes: in a hidden web page,
// by the try-out page's own renderer and the desktop widget's own shaders (BG_KIT, built in by
// tools/build_docs.py from docs/try/backgrounds.js and backdrop.js). It's saved as one picture per
// widget size, and the widgets only read it. Until a picture for the current look is saved (or when
// this phone can't draw one), the widgets keep their plain colour, as before.

const BG_KIT = ""
// Points: the biggest each size gets (iPhone Pro Max); iOS shrinks the picture to fit smaller phones.
const BG_SIZES = { small: [170, 170], medium: [364, 170], large: [364, 382] }
const BG_SCALE = 3
const bgNotePath = fm.joinPath(fm.documentsDirectory(), "wake-up-background.json")
const bgPath = family => fm.joinPath(fm.documentsDirectory(), "wake-up-background-" + family + ".jpg")
const bgName = kind => TL.BACKGROUNDS[TL.backgroundIndex(kind)].name

// Words stay readable over the picture: it sits on a darker gradient than the plain widget's, the
// soft-coloured words get lighter (theme), and the background is toned down where it would be brighter
// than `cap` over more than 1% of the picture. The cap is the brightest backing the grey words
// (DIM_TEXT, the dimmest words on a widget) can have and keep a contrast of 4.5 to 1.
const DIM_TEXT = "#9ca3af"
function relLum(hex) {
  const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4))
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
}
const BG_CAP = (relLum(DIM_TEXT) + 0.05) / 4.5 - 0.05

// What the picture shows, or null when the background is off.
function bgLook(s) {
  const b = s.background
  if (!b || !b.on) return null
  const c = PALETTE[s.color]
  return { kind: TL.cleanBackground(b.kind), strength: b.strength / 100, phase: 20 + 37 * b.moment,
    tone: [c.h / 360, c.s / 100, c.l / 100], top: hslHex(c.h, c.s - 9, c.l - 26), bottom: hslHex(c.h, c.s - 9, c.l - 32), cap: Math.round(BG_CAP * 10000) / 10000 }
}
const bgKey = look => JSON.stringify(look)
function readBgNote() {
  try { return fm.fileExists(bgNotePath) ? JSON.parse(fm.readString(bgNotePath)) : {} } catch (e) { return {} }
}

// The saved picture for this widget size, when it's for the current look.
function bgImage(s, family) {
  const look = bgLook(s)
  if (!look || readBgNote().key !== bgKey(look)) return null
  const path = bgPath(BG_SIZES[family] ? family : "medium")
  try { return fm.fileExists(path) ? fm.readImage(path) : null } catch (e) { return null }
}

// Runs in the hidden page, after BG_KIT: draws one picture and hands it back as JPEG, in base64.
// The widget's own colour first, as a gradient, then the background over it. Where WebGL2 isn't
// there or a shader won't build, the painted night sky stands in, as it does on the desktop.
function paintStill(job) {
  var w = Math.round(job.size[0] * job.scale), h = Math.round(job.size[1] * job.scale)
  var out = document.createElement("canvas"); out.width = w; out.height = h
  var ctx = out.getContext("2d")
  var g = ctx.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, job.top); g.addColorStop(1, job.bottom)
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  var art = document.createElement("canvas"); art.width = w; art.height = h
  var how = "shader"
  if (!BG.still(art, job.kind, { phase: job.phase, strength: job.strength, corner: 0, zoom: 1, size: job.size, flow: [0, 0], tone: job.tone })) {
    how = "sky"
    var a = art.getContext("2d")
    a.save(); a.scale(job.scale, job.scale); BG.paintSky(a, job.size[0], job.size[1], Math.max(0.3, job.strength), 0); a.restore()
  }
  // How bright the picture is at its brightest 1%, measured a point at a time (not a pixel), as
  // relative luminance.
  var sw = Math.round(job.size[0]), sh = Math.round(job.size[1])
  var probe = document.createElement("canvas"); probe.width = sw; probe.height = sh
  var pctx = probe.getContext("2d"), table = []
  for (var i = 0; i < 256; i++) { var c = i / 255; table.push(c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)) }
  function compose(alpha) {
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    ctx.globalAlpha = alpha; ctx.drawImage(art, 0, 0); ctx.globalAlpha = 1
    pctx.clearRect(0, 0, sw, sh); pctx.drawImage(out, 0, 0, sw, sh)
    var px = pctx.getImageData(0, 0, sw, sh).data, lum = new Float32Array(sw * sh)
    for (var j = 0, k = 0; j < px.length; j += 4, k++) lum[k] = 0.2126 * table[px[j]] + 0.7152 * table[px[j + 1]] + 0.0722 * table[px[j + 2]]
    lum.sort()
    return lum[Math.floor(lum.length * 0.99)]
  }
  var alpha = 1
  if (compose(1) > job.cap) {
    var lo = 0, hi = 1
    for (var n = 0; n < 7; n++) { var mid = (lo + hi) / 2; if (compose(mid) > job.cap) hi = mid; else lo = mid }
    alpha = lo; compose(alpha)
  }
  return JSON.stringify({ how: how, alpha: Math.round(alpha * 100) / 100, data: out.toDataURL("image/jpeg", 0.92).split(",")[1] })
}

// Draws and saves the pictures for the current look, unless they're saved already. Only in the app.
// Answers the note it saved: { key, version, how: "shader" or "sky" } or { error }.
async function paintBackgrounds(s, force) {
  const look = bgLook(s), note = readBgNote()
  if (!look) return note
  const key = bgKey(look)
  if (!force && note.key === key && note.version === VERSION && Object.keys(BG_SIZES).every(f => fm.fileExists(bgPath(f)))) return note
  const out = { key, version: VERSION }
  try {
    if (!BG_KIT) throw new Error("not built in")
    const page = new WebView()
    await page.loadHTML("<!doctype html><meta charset=\"utf-8\"><body><script>" + BG_KIT + "</script><script>" + paintStill.toString() + "</script></body>")
    for (const family of Object.keys(BG_SIZES)) {
      const job = Object.assign({ size: BG_SIZES[family], scale: BG_SCALE }, look)
      const got = JSON.parse(await page.evaluateJavaScript("completion(paintStill(" + JSON.stringify(job) + "))", true))
      if (!got || !got.data) throw new Error("no picture")
      fm.write(bgPath(family), Data.fromBase64String(got.data))
      out.how = got.how
      out.alpha = Math.min(out.alpha === undefined ? 1 : out.alpha, got.alpha)
    }
  } catch (e) {
    out.key = null; out.error = String(e && e.message || e)
  }
  fm.writeString(bgNotePath, JSON.stringify(out))
  return out
}

// ---------------------------------------------------------------- widgets

function text(stack, value, size, color, weight) {
  const t = stack.addText(value)
  t.font = weight === "heavy" ? Font.heavyRoundedSystemFont(size) : weight === "bold" ? Font.boldRoundedSystemFont(size) : weight === "medium" ? Font.mediumRoundedSystemFont(size) : Font.regularRoundedSystemFont(size)
  if (color) t.textColor = color
  t.lineLimit = 1
  t.minimumScaleFactor = 0.6
  return t
}
function timer(stack, date, size, color) {
  const t = stack.addDate(date)
  t.applyTimerStyle()
  t.font = Font.mediumMonospacedSystemFont(size)
  if (color) t.textColor = color
  t.lineLimit = 1
  t.minimumScaleFactor = 0.6
  return t
}
// How long until `date`, in the style picked for the Lock Screen: "2 hr, 10 min"
// (the default: it can't be mistaken for a time of day) or a "2:10:00" timer.
function countdown(stack, date, size, s, color) {
  if (s.lock.countdown === "timer") return timer(stack, date, size, color)
  const t = stack.addDate(date)
  t.applyRelativeStyle()
  t.font = Font.semiboldRoundedSystemFont(size)
  if (color) t.textColor = color
  t.lineLimit = 1
  t.minimumScaleFactor = 0.6
  return t
}
function symbol(stack, name, size, color) {
  const sf = SFSymbol.named(name)
  if (!sf) return null                             // an unknown symbol name: draw nothing rather than fail
  const img = stack.addImage(sf.image)
  img.imageSize = new Size(size, size)
  if (color) img.tintColor = color
  return img
}
function row(stack) { const r = stack.addStack(); r.layoutHorizontally(); r.centerAlignContent(); r.spacing = 4; return r }

// Home Screen, small, medium and large (large shows more steps).
// Sizes, largest first: the sleep (or what's next), the alarm, the title, the
// countdown. The step list on the right has a fixed width, so it never
// squeezes the left side.
function homeWidget(s, p, family) {
  const t = theme(s)
  const w = new ListWidget()
  const picture = bgImage(s, family)
  if (picture) {
    w.backgroundImage = picture
    t.soft = new Color(hslHex(PALETTE[s.color].h, 34, 72))     // lighter over a picture, to stay readable
  } else {
    const g = new LinearGradient()
    g.colors = [t.top, t.bottom]; g.locations = [0, 1]
    w.backgroundGradient = g
  }
  w.setPadding(10, 12, 10, 12)

  const body = w.addStack(); body.layoutHorizontally(); body.topAlignContent()
  const left = body.addStack(); left.layoutVertically(); left.spacing = 4

  const head = row(left); head.spacing = 5
  symbol(head, p.off ? "moon.zzz" : "moon.fill", 17, p.off ? t.dim : new Color(MOON_COLOR))
  text(head, p.off ? "Night off" : s.title, 17, t.soft, "bold")

  if (p.off) {
    text(left, "No alarm", 36, t.text, "bold")
    text(left, p.eventDay + " " + p.event, 17, t.dim, "medium")
  } else if (p.st.phase === "routine") {
    text(left, p.nextLabel, 22, new Color(ALARM_COLOR), "bold")
    timer(left, p.target, 40, t.text)
    text(left, p.st.next >= s.steps.length ? "at " + p.event : s.eventLabel + " " + p.event, 15, t.dim)
  } else {
    // The amount of sleep, big, with a two-line note beside it.
    const late = p.st.phase === "late"
    const h = Math.floor(p.st.untilAlarm / 60), m = p.st.untilAlarm % 60
    const big = late ? (h ? h + "h" : m + "m") : s.sleepHours + "h"
    const note = late ? [h && m ? m + "m" : "sleep", "if now"] : ["sleep", "bed " + p.bed]
    const top = row(left); top.spacing = 6; top.bottomAlignContent()
    text(top, big, 46, new Color(p.sleepColor), "bold").minimumScaleFactor = 0.5
    const side = top.addStack(); side.layoutVertically()
    note.forEach(x => text(side, x, 13, t.soft, "medium"))
    side.addSpacer(7)                              // sits the note on the number's baseline
    const ar = row(left); ar.spacing = 5
    symbol(ar, "alarm", 21, t.text)
    text(ar, p.alarm, 24, t.text, "bold")
    timer(left, p.target, 16, t.dim)
  }

  if (family !== "small") {
    body.addSpacer(10)
    const right = body.addStack(); right.layoutVertically()
    right.size = new Size(family === "large" ? 160 : 148, 0)   // 0: as tall as it needs
    right.spacing = 8
    const max = family === "large" ? 10 : 5
    const items = s.steps.map((x, i) => ({ label: x.label, min: p.stepMin(x.before), i }))
      .concat([{ label: s.eventLabel, min: s.eventMin, i: s.steps.length }])
    // Show the steps from the one that's next, so the list follows the morning.
    const from = p.st.phase === "routine" ? Math.max(0, Math.min(p.st.next, items.length - max)) : 0
    items.slice(from, from + max).forEach(it => {
      const r = row(right)
      const past = !p.off && p.st.phase === "routine" && it.i < p.st.next
      const isNext = !p.off && p.st.phase === "routine" && it.i === p.st.next
      const special = it.i === 0 || it.i === s.steps.length      // the alarm and the event
      const strong = isNext || special
      const c = strong ? new Color(ALARM_COLOR) : t.text
      const size = strong ? 16 : 15
      const label = text(r, it.label, size, c, strong ? "bold" : null)
      r.addSpacer(4)
      r.addSpacer()
      const time = text(r, clock(it.min, s.use24h), size, c, strong ? "bold" : "medium")
      if (past || p.off) { label.textOpacity = 0.4; time.textOpacity = 0.4 }
    })
  }
  w.refreshAfterDate = p.refresh
  return w
}

// Lock Screen, the rectangle under the clock: three short lines, no backing,
// like Apple's own Calendar widget. With weather on, it sits at the right end
// of the first two lines; with it off, the lines have the full width.
function rectangleWidget(s, p, wx) {
  const w = new ListWidget()
  w.addAccessoryWidgetBackground = false
  w.setPadding(0, 2, 0, 2)
  w.spacing = 1
  const head = row(w)
  symbol(head, p.off ? "moon.zzz" : "moon.fill", 12)
  const headline = p.off ? "Night off" : p.st.phase === "routine" ? p.nextLabel
    : p.st.phase === "late" ? (wx ? "Sleep " : "Sleep now ") + duration(p.st.untilAlarm) : "Bed " + p.bed
  text(head, headline, 15, null, "bold")
  if (wx) {
    head.addSpacer()
    symbol(head, weatherSymbol(wx.code, wx.day), 13)
    text(head, wx.temp + "°", 15, null, "bold")
  }
  const hilo = wx ? "H" + wx.hi + "° L" + wx.lo + "°" : null
  const second = row(w)
  if (p.off) text(second, (wx ? "No alarm " : "No alarm for ") + p.eventDay, 13)
  else if (p.st.phase === "routine") timer(second, p.target, 13)
  else { symbol(second, "alarm", 11); text(second, p.alarm, 13, null, "medium") }
  if (hilo) { second.addSpacer(); text(second, hilo, 12) }
  if (p.off || p.st.phase === "routine") text(w, "event " + p.event, 13)
  else timer(w, p.target, 13)
  w.refreshAfterDate = p.refresh
  return w
}

// Lock Screen, the circle: the moon over one time.
function circleWidget(s, p) {
  const w = new ListWidget()
  w.addAccessoryWidgetBackground = false
  w.setPadding(4, 4, 4, 4)
  const top = row(w); top.addSpacer(); symbol(top, p.off ? "moon.zzz" : "moon.fill", 14); top.addSpacer()
  const value = p.off ? "Off" : p.st.phase === "plan" ? p.bed.replace(/ [AP]M$/, "")
    : p.st.phase === "late" ? duration(p.st.untilAlarm).replace(" ", "") : duration(p.st.untilNext)
  const mid = row(w); mid.addSpacer(); text(mid, value, 13, null, "bold").centerAlignText(); mid.addSpacer()
  // Under it: AM or PM, or what the number means.
  const note = p.off ? "" : p.st.phase === "plan" ? (s.use24h ? "bed" : p.bed.slice(-2)) : p.st.phase === "late" ? "sleep" : "next"
  if (note) { const low = row(w); low.addSpacer(); text(low, note, 9).centerAlignText(); low.addSpacer() }
  w.refreshAfterDate = p.refresh
  return w
}

// ---------------------------------------------------------------- Lock Screen, "plain words" style
// Made to be read half awake and without glasses, beside the Lock Screen's big
// clock: one plain instruction in heavy letters, the one countdown that matters,
// then a dense line that says outright whether the alarm has rung yet. With
// "Backing: when it's urgent" picked, the widget gets a backing plate when
// you're past bedtime or should already have left, so the change catches the
// eye. ("words" or "classic" as the widget's parameter picks a layout.)

// Where the night stands, in words: the same answer for the rectangle and the circle.
function verdict(s, p) {
  const st = p.st
  if (p.off) return { word: "NO ALARM", label: s.eventLabel + " " + p.eventDay.slice(0, 3), alert: false }
  if (st.phase === "plan") {
    const soon = st.untilSleep <= 180
    return { word: soon ? "SLEEP SOON" : "BED " + p.bed, label: "bed in", target: p.target, alert: false }
  }
  if (st.phase === "late") return { word: "SLEEP NOW", label: "sleep left", target: p.target, alert: true }
  const isEvent = st.next >= s.steps.length
  if (isEvent) return { word: "LEAVE NOW", label: "starts in", target: p.target, alert: true }
  return { word: st.next <= 1 ? "GET UP" : p.nextLabel.toUpperCase(), label: st.next <= 1 ? "up in" : "done in", target: p.target, alert: false }
}

function rectangleVerdict(s, p, wx) {
  const v = verdict(s, p), st = p.st
  const w = new ListWidget()
  const backed = v.alert && s.lock.backing === "urgent"
  w.addAccessoryWidgetBackground = backed
  w.setPadding(backed ? 3 : 0, backed ? 6 : 2, backed ? 3 : 0, backed ? 6 : 2)
  w.spacing = 0
  text(w, v.word, 22, null, "heavy")
  const mid = row(w); mid.spacing = 4
  if (v.target) { text(mid, v.label, 12, null, "medium").textOpacity = 0.8; countdown(mid, v.target, s.lock.countdown === "timer" ? 19 : 16, s) }
  else text(mid, v.label + " " + p.event, 15, null, "bold")
  const low = row(w); low.spacing = 3
  symbol(low, "alarm", 10)
  if (p.off) text(low, "none tonight", 12, null, "medium")
  else if (st.phase === "routine") {
    // How long ago the first alarm rang, kept live by iOS.
    text(low, p.alarm + " rang", 12, null, "bold")
    countdown(low, ahead(nowParts(), -(s.steps[0].before - st.untilEvent)), 12, s)
    text(low, "ago", 12, null, "medium")
  } else text(low, p.alarm + " · not yet", 12, null, "bold")
  if (wx) { low.addSpacer(); symbol(low, weatherSymbol(wx.code, wx.day), 11); text(low, wx.temp + "°", 12, null, "bold") }
  w.refreshAfterDate = p.refresh
  return w
}

// The circle: a ring of the sleep you'd get if you fell asleep now, against your
// target, with the hours inside. In the morning it fills toward the start time
// instead. Drawn with DrawContext (the Lock Screen tints it like the text).
function ringImage(frac, size, width) {
  const dc = new DrawContext()
  dc.size = new Size(size, size); dc.opaque = false; dc.respectScreenScale = true
  const c = size / 2, r = (size - width) / 2
  const arc = (from, to, color) => {
    const pts = [], n = Math.max(2, Math.ceil((to - from) * 90))
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + 2 * Math.PI * (from + (to - from) * i / n); pts.push(new Point(c + r * Math.cos(a), c + r * Math.sin(a))) }
    const path = new Path(); path.addLines(pts)
    dc.addPath(path); dc.setStrokeColor(color); dc.setLineWidth(width); dc.strokePath()
  }
  // Opaque grays rather than see-through white: the Lock Screen tints by brightness.
  arc(0, 1, new Color("#404040"))
  if (frac > 0) arc(0, Math.min(1, frac), new Color("#ffffff"))
  return dc.getImage()
}

function circleVerdict(s, p) {
  const st = p.st, w = new ListWidget()
  w.addAccessoryWidgetBackground = false
  w.setPadding(0, 0, 0, 0)
  let frac = 0, big = "off", small = ""
  if (!p.off && st.phase !== "routine") {
    const hrs = st.untilAlarm / 60
    frac = hrs / s.sleepHours
    big = hrs >= 10 ? String(Math.round(hrs)) : (Math.floor(hrs * 10) / 10).toFixed(1)
    small = "hrs if now"
  } else if (!p.off) {
    const total = s.steps[0].before
    frac = 1 - st.untilEvent / total
    big = duration(st.untilEvent).replace(" ", "")
    small = "to start"
  }
  w.backgroundImage = ringImage(frac, 72, 6)
  w.addSpacer()
  const top = row(w); top.addSpacer(); symbol(top, p.off ? "moon.zzz" : "moon.fill", 10); top.addSpacer()
  const mid = row(w); mid.addSpacer(); text(mid, big, big.length > 4 ? 14 : 19, null, "heavy"); mid.addSpacer()
  if (small) { const low = row(w); low.addSpacer(); text(low, small, 8, null, "medium").textOpacity = 0.8; low.addSpacer() }
  w.addSpacer()
  w.refreshAfterDate = p.refresh
  return w
}

// ---------------------------------------------------------------- Lock Screen, "big times" (the default)
// For reading half awake without glasses: the clock time that matters now in
// the biggest letters, the alarm time nearly as big beside the weather, AM or
// PM always spelled out, and what's left written in words ("2 hr, 10 min"), so
// a countdown never looks like a time of day. No backing plate, unless you ask.

// What it says right now, for the rectangle and the circle. `pin` (a circle's
// widget parameter, "bed" or "alarm") holds the circle on that one time.
function bigFacts(s, p, pin) {
  const st = p.st, alarmMin = p.alarmMin, bedMin = p.bedMin
  if (pin === "bed") return { circle: p.off ? { cap: "BED", word: "OFF" } : { cap: "BED", min: bedMin } }
  if (pin === "alarm") return { circle: p.off ? { cap: "ALARM", word: "OFF" } : { cap: "ALARM", min: alarmMin } }
  if (p.off) return {
    head: "NO ALARM", key: { symbol: "moon.zzz", text: "Night off " + p.eventDay.slice(0, 3) },
    note: s.eventLabel + " " + p.event, circle: { cap: "NIGHT", word: "OFF" }, urgent: false,
  }
  if (st.phase === "plan") return {
    head: "BED " + p.bed, key: { symbol: "alarm", text: p.alarm },
    left: { words: "bed in", target: p.target }, circle: { cap: "BED", min: bedMin }, urgent: false,
  }
  if (st.phase === "late") return {
    head: "SLEEP NOW", key: { symbol: "alarm", text: p.alarm },
    left: { words: "alarm in", target: p.target }, circle: { cap: "ALARM", min: alarmMin }, urgent: true,
  }
  if (st.next >= s.steps.length) return {
    head: "LEAVE NOW", key: { symbol: "clock", text: p.event },
    left: { words: "starts in", target: p.target }, circle: { cap: "START", min: s.eventMin }, urgent: true,
  }
  const stepMin = p.stepMin(s.steps[st.next].before)
  return {
    head: p.nextLabel.toUpperCase(), key: { symbol: "clock", text: clock(stepMin, s.use24h) },
    left: { words: "in", target: p.target }, circle: { cap: "NEXT", min: stepMin }, urgent: false,
  }
}

function bigRectangle(s, p, wx) {
  const f = bigFacts(s, p), w = new ListWidget()
  const backed = f.urgent && s.lock.backing === "urgent"
  w.addAccessoryWidgetBackground = backed
  w.setPadding(backed ? 3 : 0, backed ? 6 : 2, backed ? 3 : 0, backed ? 6 : 2)
  w.spacing = 0
  text(w, f.head, 23, null, "heavy")
  const mid = row(w); mid.spacing = 4
  symbol(mid, f.key.symbol, 15)
  text(mid, f.key.text, 19, null, "bold")
  if (wx) { mid.addSpacer(); symbol(mid, weatherSymbol(wx.code, wx.day), 14); text(mid, wx.temp + "°", 17, null, "bold") }
  const low = row(w); low.spacing = 3
  if (f.left) { text(low, f.left.words, 13, null, "medium"); countdown(low, f.left.target, 13, s) }
  else text(low, f.note, 13, null, "medium")
  w.refreshAfterDate = p.refresh
  return w
}

// The circle: one clock time, with what it is above it and AM or PM under it.
function bigCircle(s, p, pin) {
  const c = bigFacts(s, p, pin).circle, w = new ListWidget()
  w.addAccessoryWidgetBackground = false
  w.setPadding(2, 2, 2, 2)
  const centred = (value, size, weight) => { const r = row(w); r.addSpacer(); text(r, value, size, null, weight).centerAlignText(); r.addSpacer() }
  w.addSpacer()
  centred(c.cap, 11, "bold")
  if (c.word) centred(c.word, 22, "heavy")
  else {
    const t = clock(c.min, s.use24h)
    centred(t.replace(/ [AP]M$/, ""), t.length > 7 ? 19 : 22, "heavy")
    if (!s.use24h) centred(t.slice(-2), 13, "bold")
  }
  w.addSpacer()
  w.refreshAfterDate = p.refresh
  return w
}

// Lock Screen, the line above the clock: one short sentence, every time with AM
// or PM, and the temperature last (iOS cuts the end first when space runs out).
function inlineWidget(s, p, wx) {
  const w = new ListWidget()
  const st = p.st
  const line = p.off ? "Night off · no alarm"
    : st.phase === "plan" ? "Bed " + p.bed + " · alarm " + p.alarm
    : st.phase === "late" ? "Sleep now · alarm " + p.alarm
    : st.next >= s.steps.length ? s.eventLabel + " at " + p.event
    : p.nextLabel + " by " + clock(p.stepMin(s.steps[st.next].before), s.use24h)
  w.addText("☾ " + line + (wx ? " · " + wx.temp + "°" : ""))
  w.refreshAfterDate = p.refresh
  return w
}

// The widget's parameter (press and hold the widget > Edit Widget > Parameter)
// can pick a layout for that one widget: "big", "words" or "classic"; and a
// circle can be held on one time with "bed" or "alarm".
function widgetParam() {
  return typeof args !== "undefined" ? String(args.widgetParameter || "").trim().toLowerCase() : ""
}
async function widgetFor(family, saved, now) {
  now = now || nowParts()
  const s = await withCalendar(saved, now)
  const p = plan(now, s)
  const param = widgetParam()
  const layout = param === "verdict" ? "words" : ["big", "words", "classic"].includes(param) ? param : s.lock.layout
  const pin = ["bed", "alarm"].includes(param) ? param : null
  if (family === "accessoryRectangular") {
    const wx = await getWeather(s)
    return layout === "classic" ? rectangleWidget(s, p, wx) : layout === "words" ? rectangleVerdict(s, p, wx) : bigRectangle(s, p, wx)
  }
  if (family === "accessoryCircular") return pin ? bigCircle(s, p, pin) : layout === "classic" ? circleWidget(s, p) : layout === "words" ? circleVerdict(s, p) : bigCircle(s, p)
  if (family === "accessoryInline") return inlineWidget(s, p, await getWeather(s))
  return homeWidget(s, p, family || "medium")
}

// ---------------------------------------------------------------- updates
// The script keeps itself up to date from the project on GitHub. At most once a
// day it reads the project's version (package/metadata.json). When that's newer
// than VERSION, it downloads iphone/Wake-Up.js, checks it (the right script, the
// version it claims, complete, and it parses), keeps this copy as
// wake-up-previous.js so the menu can go back, and puts the new one in its
// place. Nothing about you is sent. Like the Plasma widget's update button, it
// can only reach the files while the repository is public.

const UPDATE_BASE = "https://raw.githubusercontent.com/Crazed-Ape/Wake-Up-Schedule/main/"
const UPDATE_EVERY = 24 * 60 * 60 * 1000
const updateNotePath = fm.joinPath(fm.documentsDirectory(), "wake-up-update.json")
const previousPath = fm.joinPath(fm.documentsDirectory(), "wake-up-previous.js")

// "1.10.0" > "1.9.2": compared part by part, as in the shared version.js.
function parseVersion(text) {
  const m = /^\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?\s*$/.exec(String(text))
  return m ? [Number(m[1]), Number(m[2] || 0), Number(m[3] || 0)] : null
}
function isNewer(candidate, installed) {
  const a = parseVersion(candidate), b = parseVersion(installed)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}
function readUpdateNote() {
  try { if (fm.fileExists(updateNotePath)) return JSON.parse(fm.readString(updateNotePath)) || {} } catch (e) {}
  return {}
}
function writeUpdateNote(n) { try { fm.writeString(updateNotePath, JSON.stringify(n)) } catch (e) {} }

async function fetchFromProject(path, asJSON) {
  const r = new Request(UPDATE_BASE + path)
  r.timeoutInterval = 15
  const body = asJSON ? await r.loadJSON() : await r.loadString()
  const code = r.response && r.response.statusCode
  if (code === 404) throw new Error("private")
  if (code && code !== 200) throw new Error("HTTP " + code)
  return body
}
// Why a downloaded script must not replace this one, or null when it's fine.
function badScript(src, version) {
  src = String(src || "")
  if (!src.startsWith("// Wake-Up Schedule for iPhone")) return "it isn't the Wake-Up script"
  if (!src.includes('const VERSION = "' + version + '"')) return "its version isn't " + version
  if (!/Script\.complete\(\)\s*$/.test(src)) return "it was cut off"
  try { new (Object.getPrototypeOf(async function () {}).constructor)(src) } catch (e) { return "it has an error in it (" + e.message + ")" }
  return null
}
// The file manager that owns this script's file (iCloud Drive or the phone).
function scriptFiles(path) { return /Mobile Documents/.test(path) ? FileManager.iCloud() : fm }

// Looks for a newer version, when a day has passed (or `force`), and installs it
// when `install` is set. Returns the note it keeps: { checked (the last look that
// could install), looked (the last look only), latest, error, installed (the
// version just put in place), skip (a version you went back from) }. The two
// kinds of look keep their own day, so the menu's look never puts off an install.
async function checkForUpdate(opts) {
  opts = opts || {}
  const note = readUpdateNote(), last = opts.install ? "checked" : "looked"
  if (!opts.force && note[last] && Date.now() - note[last] < UPDATE_EVERY) return note
  note[last] = Date.now()            // written first, so widgets updating together don't all look
  note.installed = null
  writeUpdateNote(note)
  try {
    const meta = await fetchFromProject("package/metadata.json", true)
    const latest = meta && meta.KPlugin && meta.KPlugin.Version
    if (!parseVersion(latest)) throw new Error("the project's version couldn't be read")
    note.latest = latest
    note.error = null
    if (opts.install && isNewer(latest, VERSION) && (opts.force || note.skip !== latest)) {
      const src = await fetchFromProject("iphone/Wake-Up.js", false)
      const why = badScript(src, latest)
      if (why) throw new Error("the new version wasn't installed: " + why)
      const path = module.filename, files = scriptFiles(path)
      fm.writeString(previousPath, files.readString(path))
      files.writeString(path, src)
      note.installed = latest
      note.skip = null
    }
  } catch (e) {
    note.error = e && e.message ? e.message : String(e)
  }
  writeUpdateNote(note)
  return note
}

// Puts the copy kept before the last update back, and stops that version from
// coming straight back (a later one still installs).
function goBack() {
  if (!fm.fileExists(previousPath)) return false
  const path = module.filename, files = scriptFiles(path)
  const leaving = /const VERSION = "([^"]+)"/.exec(files.readString(path) || "")
  files.writeString(path, fm.readString(previousPath))
  fm.remove(previousPath)
  const note = readUpdateNote()
  note.skip = leaving ? leaving[1] : VERSION
  writeUpdateNote(note)
  return true
}

// Installs the newest version now, from a tap in the menu. "quit" when it did.
async function installNow() {
  const n = await checkForUpdate({ force: true, install: true })
  if (n.installed) { await tell("Updated to " + n.installed, "Close Wake-Up and open it again to use it. Your schedule is kept."); return "quit" }
  await tell("Not updated", "Why: " + (n.error === "private" ? "the project is private on GitHub for now." : n.error || "unknown"))
}

// One line about updates, for the menu.
function updateLine(s, note) {
  if (note.error === "private") return "can't check while the project is private"
  if (note.error) return "the last check failed"
  if (note.latest && isNewer(note.latest, VERSION)) return note.skip === note.latest ? note.latest + " is out (you went back)" : note.latest + " is out"
  if (note.latest) return "up to date"
  return s.updates === "off" ? "updates off" : "not checked yet"
}

// ---------------------------------------------------------------- the menu (in the app)

async function choose(title, message, options, cancel) {
  const a = new Alert()
  a.title = title
  if (message) a.message = message
  options.forEach(o => a.addAction(o))
  a.addCancelAction(cancel || "Back")
  return await a.presentSheet()   // -1 for the cancel button
}
async function pickClock(min, title) {
  const picker = new DatePicker()
  const d = new Date(); d.setHours(Math.floor(min / 60), min % 60, 0, 0)
  picker.initialDate = d
  picker.minuteInterval = 5
  try {
    const got = await picker.pickTime()
    return got.getHours() * 60 + got.getMinutes()
  } catch (e) { return null }   // closed without picking
}
async function askText(title, value, message) {
  const a = new Alert()
  a.title = title
  if (message) a.message = message
  a.addTextField("", value)
  a.addAction("Save")
  a.addCancelAction("Cancel")
  return (await a.present()) === 0 ? a.textFieldValue(0) : null
}
async function tell(title, message) {
  const a = new Alert(); a.title = title; a.message = message; a.addAction("OK"); await a.present()
}

// Moves a step to a clock time, read as the one nearest to where it is now. The
// steps before it move by the same amount, so their gaps stay the same (as on
// the desktop with "earlier steps follow"; TL.moveStep sets the limits).
function moveStep(s, i, clockMin) {
  const at = eventMoment(nowParts(), s), was = TL.clockBefore(at, s.steps[i].before)
  let shift = mod(clockMin - was)
  if (shift > DAY / 2) shift -= DAY
  const moved = TL.moveStep(s.steps, i, TL.realBefore(at, mod(TL.clockAt(at) - was) - shift), true)
  moved.steps.forEach((x, j) => { s.steps[j].before = x.before })   // each step keeps its alarms
  return !moved.clamped    // false when a limit stopped it short
}

async function stepMenu(s, i) {
  const st = s.steps[i]
  const pick = await choose(st.label, clock(stepClock(nowParts(), s, st.before), s.use24h) + " · " + duration(st.before) + " before the event",
    ["Change the time", "Rename", ...(i > 0 ? ["Remove"] : [])])
  if (pick === 0) {
    const min = await pickClock(stepClock(nowParts(), s, st.before))
    if (min != null && !moveStep(s, i, min)) await tell("Moved as far as it can go", "A step can't pass the step after it, or start more than 12 hours before the event.")
  } else if (pick === 1) {
    const name = await askText("Rename", st.label)
    if (name != null) st.label = name
  } else if (pick === 2) {
    s.steps.splice(i, 1)
  }
  s.steps = normalize(s.steps)
}

async function stepsMenu(s) {
  while (true) {
    const lines = s.steps.map(x => clock(stepClock(nowParts(), s, x.before), s.use24h) + "   " + x.label)
    const pick = await choose("Steps", "Earlier steps follow when you move one, keeping their gaps.", [...lines, "+ Add a step"])
    if (pick < 0) return
    if (pick < s.steps.length) { await stepMenu(s, pick); save(s); continue }
    // Add one in the middle of the widest gap, as the desktop's + does (TL.addStep).
    if (!TL.canAddStep(s.steps)) { await tell("No room", "Every gap is already one minute."); continue }
    const name = await askText("Name the new step", TL.NEW_STEP_LABEL)
    if (name == null) continue
    const added = TL.addStep(s.steps, name)
    s.steps.splice(added.index, 0, { label: name, before: added.steps[added.index].before, ring: false, extras: 0 })
    s.steps = normalize(s.steps)
    save(s)
  }
}

async function useMyLocation(s) {
  try {
    Location.setAccuracyToKilometer()
    const here = await Location.current()
    s.place = { lat: Math.round(here.latitude * 100) / 100, lon: Math.round(here.longitude * 100) / 100 }
    s.weather.on = true
    const wx = await getWeather(s, true)
    await tell("Location saved", wx ? "Now " + wx.temp + "°, high " + wx.hi + "°, low " + wx.lo + "°."
      : "Saved, but the weather didn't load. The widget will try again later.\n\nWhy: " + (weatherError || "unknown"))
  } catch (e) {
    await tell("No location", "Scriptable couldn't get your location. Check Settings > Privacy & Security > Location Services > Scriptable.")
  }
}

async function weatherMenu(s) {
  while (true) {
    const where = s.place ? "Location saved (rounded to about 1 km)." : "No location yet: pick \"Use my location\"."
    const options = [
      "Use my location",
      "Test the weather now",
      s.weather.unit === "celsius" ? "Units: °C" : "Units: °F",
      "About the weather data",
    ]
    const pick = await choose("Weather location and units", where, options, "Back")
    if (pick < 0) return
    if (pick === 0) await useMyLocation(s)
    if (pick === 1) {
      if (!s.place) await tell("No location yet", "Tap \"Use my location\" first.")
      else {
        const wx = await getWeather(Object.assign({}, s, { weather: { on: true, unit: s.weather.unit } }), true)
        await tell(wx && !weatherError ? "Weather works" : "Weather failed",
          wx && !weatherError ? "Now " + wx.temp + "°, high " + wx.hi + "°, low " + wx.lo + "°." : "Why: " + (weatherError || "unknown"))
      }
    }
    if (pick === 2) s.weather.unit = s.weather.unit === "celsius" ? "fahrenheit" : "celsius"
    if (pick === 3) await tell("Weather data", "Weather data by Open-Meteo.com, under CC BY 4.0 (creativecommons.org/licenses/by/4.0). Free for personal use, no account. Your saved location is rounded to about 1 km and is only sent there.")
    save(s)
  }
}

// What Shortcuts gets back from "Run Script". The input can be a number of
// hours: windDown is true once bedtime is that close (or has passed).
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const spelled = (d) => MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear() + " at " + clock(d.getHours() * 60 + d.getMinutes(), false)
function shortcutInfo(s, now, input) {
  const p = plan(now, s), st = p.st
  const alarmMin = p.alarmMin
  const raw = input == null ? "" : String(input).trim()
  const windHours = raw !== "" && isFinite(Number(raw)) ? Number(raw) : 2
  const toBed = st.phase === "plan" ? st.untilSleep : st.phase === "late" ? 0 : -1
  const windDown = !p.off && st.phase !== "routine" && toBed <= windHours * 60
  // The next alarm, and whether it should ring: not on a night off. In the
  // morning routine the next alarm is tomorrow's, so the night off (today's) doesn't apply.
  const ring = st.phase === "routine" || !p.off
  return {
    phase: st.phase,
    nightOff: p.off,
    title: s.title,
    bedtime: clock(p.bedMin, false),
    alarm: clock(alarmMin, false),
    alarm24: clock(alarmMin, true),
    event: clock(s.eventMin, false),
    alarmAt: spelled(new Date(ringEvent(now, s) - s.steps[0].before * 60000)),
    eventAt: spelled(ahead(now, st.untilEvent)),
    minutesToBed: toBed,
    minutesToAlarm: st.phase === "routine" ? -1 : st.untilAlarm,
    windDown,
    windDownText: windDown ? "yes" : "no",
    alarmTimes: ring ? alarmPlan(s, now).map(a => clock(a.min, false)) : [],
    // The same alarms with a label each, for the alarm screen ("Wake-Up · Out of
    // Bed"). Every label starts with "Wake-Up": that's how the shortcut finds
    // and deletes its old alarms. See iphone/ALARMS.md.
    alarms: ring ? alarmPlan(s, now).map(a => ({ time: clock(a.min, false), label: "Wake-Up · " + a.label })) : [],
    stepTimes: ring ? s.steps.map(x => clock(p.stepMin(x.before), false)) : [],
    steps: s.steps.map(x => ({ label: x.label, time: clock(p.stepMin(x.before), false) }))
      .concat([{ label: s.eventLabel, time: clock(s.eventMin, false) }]),
  }
}

// Sets the event time (and, if you like, its name) from an event in your
// calendars, from now until a week ahead. All-day events are left out.
async function calendarPick(s) {
  let events
  try {
    const now = new Date(), end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    events = (await CalendarEvent.between(now, end))
      .filter(e => !e.isAllDay && e.startDate > now)
      .sort((x, y) => x.startDate - y.startDate)
      .slice(0, 25)
  } catch (e) {
    await tell("No calendar access", "Scriptable couldn't read your calendars. Check Settings > Privacy & Security > Calendars > Scriptable (Full Access).")
    return
  }
  if (!events.length) { await tell("Nothing coming up", "There are no timed events in your calendars in the next 7 days."); return }
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
  const names = events.map(e => {
    const d = e.startDate
    return DAYS[d.getDay()] + " " + MONTHS[d.getMonth()].slice(0, 3) + " " + d.getDate() + " · "
      + clock(d.getHours() * 60 + d.getMinutes(), s.use24h) + " · " + (e.title || "(no title)")
  })
  const i = await choose("Pick an event", "Its start time becomes the event time.", names)
  if (i < 0) return
  const e = events[i], d = e.startDate
  s.eventMin = d.getHours() * 60 + d.getMinutes()
  const title = (e.title || "").trim()
  if (title && title !== s.eventLabel) {
    const k = await choose("Event name", "Use \"" + title + "\" as the event's name too?", ["Use \"" + title + "\"", "Keep \"" + s.eventLabel + "\""])
    if (k === 0) s.eventLabel = title
  }
}

const SHORTCUT_NAME = "Wake-Up Alarms"

// A notification instead of a pop-up: after a trip to Shortcuts, iOS treats the
// script as running from Siri, where pop-ups aren't allowed.
async function notify(title, body) {
  try { const n = new Notification(); n.title = title; n.body = body; await n.schedule() } catch (e) {}
}

// Runs the Wake-Up Alarms shortcut now and comes back here. Returns "quit":
// the menu can't show pop-ups again in this run (see notify), so it closes.
async function setAlarmsNow() {
  const started = Date.now()
  try {
    const cb = new CallbackURL("shortcuts://x-callback-url/run-shortcut")
    cb.addParameter("name", SHORTCUT_NAME)
    cb.addParameter("input", "text")
    cb.addParameter("text", "alarms")
    await cb.open()
  } catch (e) {
    // Shortcuts often runs the shortcut without reporting back, so the answer
    // comes from the note the script leaves when the shortcut runs it (below).
  }
  let run = null
  for (let i = 0; i < 12 && !run; i++) {
    run = readAlarmRun()
    if (run && run.at < started) run = null
    if (!run) await new Promise(done => Timer.schedule(500, false, done))
  }
  if (!run) await notify("No word from Shortcuts", "Check the Clock app for the Wake-Up alarms. If none are there, check that the shortcut is named exactly \"" + SHORTCUT_NAME + "\".")
  else if (!run.count) await notify("No alarms tonight", "Old Wake-Up alarms cleared" + (run.off ? ": it's a night off." : ": no step has an alarm."))
  else await notify("Wake-Up alarms set", run.count + (run.count === 1 ? " alarm at " + run.first : " alarms, " + run.first + " to " + run.last) + ".")
  return "quit"
}

// A note the script leaves each time Shortcuts asks it for the alarms, so the
// app can tell that the shortcut really ran, and what it was given.
const alarmRunPath = fm.joinPath(fm.documentsDirectory(), "wake-up-alarms-run.json")
function readAlarmRun() {
  try { return fm.fileExists(alarmRunPath) ? JSON.parse(fm.readString(alarmRunPath)) : null } catch (e) { return null }
}
function noteAlarmRun(info) {
  const t = info.alarmTimes
  try { fm.writeString(alarmRunPath, JSON.stringify({ at: Date.now(), count: t.length, first: t[0] || null, last: t[t.length - 1] || null, off: info.nightOff })) } catch (e) {}
}

async function alarmStepMenu(s, i) {
  while (true) {
    const x = s.steps[i], gap = gapAfter(s.steps, i)
    const nextLabel = i < s.steps.length - 1 ? s.steps[i + 1].label : s.eventLabel
    const options = [
      x.ring ? "Alarm at " + clock(stepClock(nowParts(), s, x.before), s.use24h) + ": on" : "Alarm at " + clock(stepClock(nowParts(), s, x.before), s.use24h) + ": off",
      "Extra alarms until " + nextLabel + ": " + (x.extras ? x.extras + ", " + spacing(gap, x.extras) : "none"),
    ]
    const pick = await choose(x.label, duration(gap) + " until " + nextLabel + ".", options, "Back")
    if (pick < 0) return
    if (pick === 0) x.ring = !x.ring
    if (pick === 1) {
      const most = Math.min(12, gap - 1)
      if (most < 1) { await tell("No room", "There's only a minute until " + nextLabel + "."); continue }
      const counts = Array.from({ length: most + 1 }, (_, n) => n === 0 ? "None" : n + " (" + spacing(gap, n) + ")")
      const n = await choose("Extra alarms", "Spread evenly between " + x.label + " and " + nextLabel + ".", counts)
      if (n >= 0) x.extras = n
    }
    save(s)
  }
}

async function alarmsMenu(s) {
  while (true) {
    const now = nowParts(), live = await withCalendar(s, now)   // the times as they'll really ring (calendar or yours)
    const all = alarmPlan(live, now), twice = all.filter(a => a.twice)
    const list = all.length ? all.map(a => clock(a.min, s.use24h) + (a.extra ? "  ·  extra" : "  ·  " + a.label)).join("\n") : "No alarms: turn one on below."
    const lines = s.steps.map((x, i) => clock(TL.clockBefore(ringEvent(now, live), x.before), s.use24h) + "  " + x.label + (x.ring ? " · alarm" : "") + (x.extras ? " · +" + x.extras + " after" : ""))
    // The Clock app takes a time, not a date, so a time that comes twice is its choice to make.
    const warn = twice.length ? "\n\nThe clocks go back that night, so " + twice.map(a => clock(a.min, s.use24h)).join(", ") + (twice.length > 1 ? " come" : " comes")
      + " twice. The plan means the second time, and the Clock app may ring the first time, an hour early." : ""
    const pick = await choose("Alarms (" + all.length + ")", list + warn, ["Set my alarms now", ...lines], "Back")
    if (pick < 0) return
    if (pick === 0) { save(s); return await setAlarmsNow() }
    await alarmStepMenu(s, pick - 1)
    save(s)
  }
}

// Asks which calendar to follow, and starts following it.
async function pickFollowCalendar(s) {
  try {
    const cals = await Calendar.presentPicker(false)
    if (cals && cals.length) { s.follow.id = cals[0].identifier; s.follow.title = cals[0].title; s.follow.on = true }
  } catch (e) {
    await tell("No calendar access", "Scriptable couldn't read your calendars. Check Settings > Privacy & Security > Calendars > Scriptable (Full Access).")
  }
}

const EARLY_CHOICES = [0, 5, 10, 15, 20, 30, 45, 60]
async function followMenu(s) {
  while (true) {
    const f = s.follow
    const options = [
      f.on ? "Following: " + f.title + " (tap to stop)" : f.id ? "Follow " + f.title + " again" : "Pick a calendar to follow",
      f.id ? "Pick a different calendar" : null,
      "Only events named: " + (f.match.trim() ? f.match.trim() : "any event"),
      "Be there early by: " + (f.early ? duration(f.early) : "no"),
      "With no event in 24 hours: " + (f.missing === "off" ? "night off" : "use my set time"),
      "Event name: " + (f.useTitle ? "the event's title" : "keep mine"),
    ].filter(x => x)
    const pick = await choose("Follow a calendar", "The next timed event in the calendar within 24 hours sets the event time, every time the widget updates. On days with nothing in it, your set time is used.", options, "Back")
    if (pick < 0) return
    const what = options[pick]
    if (what.startsWith("Pick")) await pickFollowCalendar(s)
    else if (what.startsWith("Following")) f.on = false
    else if (what.startsWith("Follow ")) f.on = true
    else if (what.startsWith("Only events")) {
      const words = await askText("Only events named", f.match, "Only events whose name has one of these words, with commas between them (shift, work). Leave it empty for any event.")
      if (words != null) f.match = words.trim()
    } else if (what.startsWith("Be there early")) {
      const k = await choose("Be there early by", "Your alarm and bedtime move earlier by this much.", EARLY_CHOICES.map(m => m ? duration(m) : "No, on time"))
      if (k >= 0) f.early = EARLY_CHOICES[k]
    }
    else if (what.startsWith("With no event")) f.missing = f.missing === "off" ? "time" : "off"
    else if (what.startsWith("Event name")) f.useTitle = !f.useTitle
    save(s)
  }
}

const LAYOUT_NAMES = { big: "Big times", words: "Plain words", classic: "Classic" }
async function lockMenu(s) {
  while (true) {
    const L = s.lock
    const options = [
      "Layout: " + LAYOUT_NAMES[L.layout],
      "Countdowns: " + (L.countdown === "timer" ? "as a timer (2:10:00)" : "in words (2 hr, 10 min)"),
      "Backing: " + (L.backing === "urgent" ? "when it's urgent" : "never"),
    ]
    const pick = await choose("Lock Screen", "A widget's Parameter can pick a layout for that widget alone: big, words or classic. A circle can show one time all day with bed or alarm.", options, "Back")
    if (pick < 0) return
    if (pick === 0) {
      const keys = Object.keys(LAYOUT_NAMES)
      const k = await choose("Layout", "Big times: the time that matters now, big, with the alarm time and weather. Plain words: one instruction (SLEEP NOW) and a countdown. Classic: the first layouts.", keys.map(x => LAYOUT_NAMES[x]))
      if (k >= 0) L.layout = keys[k]
    }
    if (pick === 1) L.countdown = L.countdown === "timer" ? "words" : "timer"
    if (pick === 2) L.backing = L.backing === "urgent" ? "never" : "urgent"
    save(s)
  }
}

const BG_STRENGTHS = [15, 25, 35, 50, 70, 100]
async function backgroundMenu(s) {
  while (true) {
    const b = s.background, note = readBgNote()
    const options = [
      "Background: " + (b.on ? bgName(b.kind) : "off"),
      b.on ? "Strength: " + b.strength + "%" : null,
      b.on ? "Another moment" : null,
      b.on ? "Preview" : null,
    ].filter(x => x)
    const why = b.on && note.error ? " This phone couldn't draw it last time, so the widgets kept their plain colour."
      : b.on && note.how === "sky" ? " This phone couldn't run the background's own effect, so it shows a painted night sky." : ""
    const pick = await choose("Background", "The desktop widget's moving backgrounds, as a still picture behind the Home Screen widgets (a widget can't move). The Lock Screen keeps iOS's own look." + why, options, "Back")
    if (pick < 0) return
    const what = options[pick]
    if (what.startsWith("Background:")) {
      const k = await choose("Background", null, TL.BACKGROUNDS.map(x => x.name + ": " + x.blurb.toLowerCase()).concat(["Off: the plain colour"]))
      if (k >= 0 && k < TL.BACKGROUNDS.length) { b.on = true; b.kind = TL.BACKGROUNDS[k].id }
      if (k === TL.BACKGROUNDS.length) b.on = false
    } else if (what.startsWith("Strength")) {
      const k = await choose("Strength", "How much the background shows. 35% is the desktop widget's own. Where a background is bright, it's toned down behind the words so they stay readable.", BG_STRENGTHS.map(x => x + "%"))
      if (k >= 0) b.strength = BG_STRENGTHS[k]
    } else if (what === "Another moment") {
      b.moment = (b.moment + 1) % 1000
    }
    save(s)
    if (s.background.on) await paintBackgrounds(s)
    if (what === "Preview") await (await widgetFor("medium", s)).presentMedium()
  }
}

async function updatesMenu(s) {
  while (true) {
    const note = readUpdateNote()
    const newer = note.latest && isNewer(note.latest, VERSION)
    const options = [
      "Check now",
      newer ? "Install " + note.latest + " now" : null,
      "Updates: " + (s.updates === "auto" ? "install by themselves" : s.updates === "ask" ? "only tell me" : "off"),
      fm.fileExists(previousPath) ? "Go back to the version before" : null,
    ].filter(x => x)
    const pick = await choose("Version " + VERSION, updateLine(s, note) + ".", options, "Back")
    if (pick < 0) return
    const what = options[pick]
    if (what === "Check now") {
      const n = await checkForUpdate({ force: true })
      await tell(n.error ? "Couldn't check" : n.latest && isNewer(n.latest, VERSION) ? n.latest + " is out" : "Up to date",
        n.error === "private" ? "The project is private on GitHub for now, so the phone can't reach it. Paste the new script from the setup page instead."
        : n.error ? "Why: " + n.error : n.latest && isNewer(n.latest, VERSION) ? "Tap \"Install " + n.latest + " now\"." : "You have " + VERSION + ", the newest.")
    } else if (what.startsWith("Install")) {
      if (await installNow() === "quit") return "quit"
    } else if (what.startsWith("Updates:")) {
      const k = await choose("Updates", "Install by themselves: once a day, when a widget refreshes, a newer version replaces this one (the one before is kept, so you can go back). Only tell me: the top of the menu offers it. Off: no checks.", ["Install by themselves", "Only tell me", "Off"])
      if (k >= 0) s.updates = ["auto", "ask", "off"][k]
    } else if (what.startsWith("Go back")) {
      if (goBack()) { await tell("Gone back", "Close Wake-Up and open it again. That version won't come back by itself; a newer one still will."); return "quit" }
    }
    save(s)
  }
}

// The first time the menu opens: offer the two things that make the widget
// work for you, so they're not left buried in the menu.
async function firstRun(s) {
  if (!s.follow.id) {
    const a = await choose("Follow your calendar?", "If your shifts or events are in a calendar on this phone, Wake-Up can follow it: the next event sets your bedtime and alarm by itself. On days with nothing in it, your own time is used.", ["Pick a calendar", "Not now"], "Skip")
    if (a === 0) await pickFollowCalendar(s)
  }
  if (s.weather.on && !s.place) {
    const b = await choose("Weather on the Lock Screen?", "It needs your rough location, rounded to about 1 km, sent only to Open-Meteo.", ["Use my location", "No weather"], "Skip")
    if (b === 0) await useMyLocation(s)
    if (b === 1) s.weather.on = false
  }
  s.setupDone = true
  save(s)
}

// The event time, picked by hand. While following a calendar, it can be your
// own time for the next event only (the calendar takes over again once it has
// passed), or your time for days with nothing in the calendar.
async function setEventTime(s, now, live) {
  const m = await pickClock(live.from === "own" || live.from === "calendar" ? live.eventMin : s.eventMin)
  if (m == null) return
  if (!s.follow.on || !s.follow.id) { s.eventMin = m; return }
  const at = new Date(nextAt(now.date.getTime(), m))
  const k = await choose("Use " + clock(m, s.use24h) + " for…", null,
    ["Just " + DAY_NAMES[at.getDay()] + ", this once", "Days with nothing in " + s.follow.title])
  if (k === 0) { s.ownTime = { at: at.getTime(), min: m }; s.nightOffDay = null }
  if (k === 1) s.eventMin = m
}

async function menu() {
  const s = load()
  if (!s.setupDone) await firstRun(s)
  // The day's look for a newer version runs beside the menu, so a slow network never holds it
  // up; what it finds shows the next time the menu draws. Installing by itself is the widget's job.
  if (s.updates !== "off") checkForUpdate({}).catch(() => {})
  while (true) {
    const note = readUpdateNote(), newer = note.latest && isNewer(note.latest, VERSION) && note.skip !== note.latest
    const now = nowParts(), live = await withCalendar(s, now), p = plan(now, live)
    const source = live.from === "calendar" ? "From " + s.follow.title + ". "
      : live.from === "own" ? "Your own time for " + p.eventDay + ", this once. "
      : live.from === "none" ? "No " + s.follow.title + " event in the next 24 hours" + (live.calendarOff ? ". " : ": using your set time. ")
      : live.calendarGone ? "The followed calendar is gone: using your set time. " : ""
    const summary = source + (p.off ? "Night off: no alarm for " + p.eventDay + "."
      : "Asleep by " + p.bed + " · alarm " + p.alarm + " · " + live.eventLabel + " " + p.event + (p.clockNotes.length ? ".\n" + p.clockNotes.join(" ") : ""))
    const items = [
      newer && s.updates !== "off" ? ["Install version " + note.latest + " (you have " + VERSION + ")", () => installNow()] : null,
      [live.from === "calendar" ? "Event time: " + p.event + " from " + s.follow.title + " (yours: " + clock(s.eventMin, s.use24h) + ")"
        : live.from === "own" ? "Event time: " + p.event + ", your own for " + p.eventDay
        : "Event time: " + clock(s.eventMin, s.use24h),
        () => setEventTime(s, now, live)],
      live.from === "own" ? ["Back to " + s.follow.title + " for " + p.eventDay, () => { s.ownTime = null }] : null,
      ["Event time from my calendar", () => calendarPick(s)],
      ["Follow a calendar: " + (s.follow.on ? s.follow.title : "off"), () => followMenu(s)],
      ["Hours of sleep: " + s.sleepHours, async () => { const h = await choose("Hours of sleep", null, ["1", "2", "3", "4", "5", "6", "7", "8"]); if (h >= 0) s.sleepHours = h + 1 }],
      ["Steps (" + s.steps.length + ")", () => stepsMenu(s)],
      ["Alarms (" + alarmPlan(s).length + ")", () => alarmsMenu(s)],
      ["Set my alarms now", () => setAlarmsNow()],
      [p.off ? "Turn the schedule back on for " + p.eventDay : "Night off for " + p.eventDay, () => { s.nightOffDay = p.off ? null : dayKey(eventDate(now, live)) }],
      ["Lock Screen: " + LAYOUT_NAMES[s.lock.layout], () => lockMenu(s)],
      ["Lock Screen weather: " + (s.weather.on ? (s.place ? "on" : "on, no location yet") : "off"), () => { s.weather.on = !s.weather.on }],
      ["Weather location and units", () => weatherMenu(s)],
      ["Colour: " + PALETTE[s.color].name, async () => { const c = await choose("Colour", null, PALETTE.map(x => x.name)); if (c >= 0) { s.color = c; await paintBackgrounds(s) } }],
      ["Background: " + (s.background.on ? bgName(s.background.kind) + ", " + s.background.strength + "%" : "off"), () => backgroundMenu(s)],
      ["Names: title and event", async () => {
        const which = await choose("Names", null, ["Title: " + s.title, "Event: " + s.eventLabel])
        if (which === 0) { const t = await askText("Title", s.title); if (t != null) s.title = t }
        if (which === 1) { const t = await askText("Event name", s.eventLabel); if (t != null) s.eventLabel = t }
      }],
      [s.use24h ? "Clock: 24-hour" : "Clock: 12-hour", () => { s.use24h = !s.use24h }],
      ["Preview the widgets", async () => {
        const kinds = ["Small", "Medium", "Large", "Lock Screen rectangle", "Lock Screen circle", "Lock Screen line"]
        const k = await choose("Preview", "Lock Screen previews can't show the real look: iOS tints those to match your wallpaper.", kinds)
        if (k >= 0) {
          if (k < 3) await paintBackgrounds(s)
          const w = await widgetFor(["small", "medium", "large", "accessoryRectangular", "accessoryCircular", "accessoryInline"][k], s)
          await [w.presentSmall, w.presentMedium, w.presentLarge, w.presentAccessoryRectangular, w.presentAccessoryCircular, w.presentAccessoryInline][k].call(w)
        }
      }],
      ["Version " + VERSION + ": " + updateLine(s, note), () => updatesMenu(s)],
    ].filter(x => x)
    const pick = await choose(s.title, summary, items.map(x => x[0]), "Done")
    if (pick < 0) break
    const after = await items[pick][1]()
    save(s)
    if (after === "quit") break
  }
  save(s)
  // A picture for the current look, if one isn't saved yet (after an update, say), before leaving.
  await paintBackgrounds(s)
}

// ---------------------------------------------------------------- start

if (config.runsInWidget) {
  const saved = load()
  Script.setWidget(await widgetFor(config.widgetFamily, saved))
  // At most once a day; a new version draws from the widget's next refresh on.
  // With "ask", only a look, so the menu can offer it.
  if (saved.updates !== "off") await checkForUpdate({ install: saved.updates === "auto" })
} else if (args.shortcutParameter != null || config.runsWithSiri) {
  const now = nowParts()
  const info = shortcutInfo(await withCalendar(load(), now), now, args.shortcutParameter)
  noteAlarmRun(info)
  Script.setShortcutOutput(info)
} else {
  await menu()
}
Script.complete()
