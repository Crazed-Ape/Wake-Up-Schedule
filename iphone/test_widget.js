// Runs Wake-Up.js under stand-ins for Scriptable's objects, for every widget shape and time of day.
// Run: node test_widget.js
const fs = require("fs"), assert = require("assert")
let files = {}, setWidget = null, requests = [], net = "ok", sheets = [], answers = [], calEvents = [], calDenied = false, betweenCalls = [], calendars = [{ identifier: "work-id", title: "Work" }]
// What GitHub answers for the update check: a status code per file, and the bodies.
let pages = [], jobs = [], drawFails = false, cutWrite = false   // cutWrite: the next write of the script stops halfway
let project = { code: 404, meta: null, script: "" }, pickedMin = null   // the time the picker "returns" (null: closed)
const SYMBOLS = ["moon.fill", "moon.zzz", "alarm", "clock", "sun.max.fill", "moon.stars.fill", "cloud.sun.fill", "cloud.moon.fill", "cloud.fill",
  "cloud.fog.fill", "cloud.drizzle.fill", "cloud.sleet.fill", "cloud.rain.fill", "cloud.snow.fill", "cloud.heavyrain.fill", "cloud.bolt.rain.fill"]
class Stack {
  constructor() { this.items = [] }
  addStack() { const s = new Stack(); this.items.push(s); return s }
  addText(t) { const x = { kind: "text", text: String(t), centerAlignText() {} }; this.items.push(x); return x }
  addDate(d) { assert(d instanceof Date && !isNaN(d), "addDate needs a real date"); const x = { kind: "date", date: d, style: "", applyTimerStyle() { this.style = "timer" }, applyRelativeStyle() { this.style = "relative" } }; this.items.push(x); return x }
  addImage(i) { const x = { kind: "image", image: i }; this.items.push(x); return x }
  addSpacer() {} layoutHorizontally() {} layoutVertically() {} centerAlignContent() {} topAlignContent() {} bottomAlignContent() {} setPadding() {}
  flat() { return this.items.flatMap(i => i instanceof Stack ? i.flat() : [i]) }
}
class ListWidget extends Stack {}
const env = {
  ListWidget, Color: class { constructor(h, a) { assert(/^#[0-9a-f]{6}$/.test(h), "bad colour " + h); this.hex = h } },
  // Only the methods Scriptable's docs list (docs.scriptable.app/font), so a wrong name fails here, not on the phone.
  Font: Object.fromEntries(["largeTitle", "title1", "title2", "title3", "headline", "subheadline", "body", "callout", "footnote", "caption1", "caption2",
    ...["ultraLight", "thin", "light", "regular", "medium", "semibold", "bold", "heavy", "black"].flatMap(w => [w + "SystemFont", w + "MonospacedSystemFont", w + "RoundedSystemFont"]),
    "systemFont", "italicSystemFont"].map(n => [n, s => ({ size: s })])),
  SFSymbol: { named: n => { assert(SYMBOLS.includes(n), "symbol " + n); return { image: n } } },
  Size: class { constructor(w, h) { this.w = w; this.h = h } }, LinearGradient: class {},
  Point: class { constructor(x, y) { assert(isFinite(x) && isFinite(y), "bad point"); this.x = x; this.y = y } },
  Path: class { constructor() { this.n = 0 } addLines(p) { assert(p.length >= 2); this.n += p.length } },
  DrawContext: class { constructor() { this.ops = 0 } addPath(p) { assert(p.n > 0); this.ops++ } setStrokeColor(c) { assert(c && c.hex) } setLineWidth(w) { assert(w > 0) } strokePath() {} getImage() { assert(this.size && this.ops); return { image: "ring", ops: this.ops } } },
  FileManager: Object.fromEntries(["local", "iCloud"].map(k => [k, () => ({ documentsDirectory: () => "/docs", joinPath: (a, b) => a + "/" + b,
    fileExists: p => p in files, readString: p => files[p], remove: p => { delete files[p] },
    writeString: (p, v) => { if (cutWrite && p.endsWith("Wake-Up.js")) { cutWrite = false; files[p] = v.slice(0, v.length >> 1) } else files[p] = v },
    write: (p, d) => { assert(d && d.base64, "write takes Data"); files[p] = d }, readImage: p => ({ image: "picture", from: p }) })])),
  Data: { fromBase64String: b => { assert(/^[A-Za-z0-9+/=]+$/.test(b), "base64"); return { base64: b } } },
  // The hidden page that draws the backgrounds: loads the page, then answers each paintStill call.
  WebView: class { async loadHTML(h) { pages.push(h) }
    async evaluateJavaScript(js, cb) { assert(cb === true && /^completion\(paintStill\(\{.*\}\)\)$/.test(js), "one picture per call, through completion()")
      const job = JSON.parse(js.slice("completion(paintStill(".length, -2)); jobs.push(job)
      return drawFails ? JSON.stringify({ how: "shader", data: "" }) : JSON.stringify({ how: "shader", alpha: job.size[1] > 300 ? 0.8 : 1, data: "AAAA" }) } },
  module: { filename: "/docs/Wake-Up.js" },
  Script: { setWidget: w => { setWidget = w }, complete() {} },
  Request: class { constructor(u) { this.url = u; requests.push(u) }
    async loadJSON() { if (net !== "ok") throw new Error("offline")
      // GitHub answers a missing file (or a private project) with the text "404: Not Found", which
      // Scriptable's loadJSON can't parse, so it throws before the status can be read.
      if (this.url.includes("raw.githubusercontent.com")) { this.response = { statusCode: project.code }; if (project.code !== 200) throw new Error("JSON Parse error: Unexpected identifier \"404\""); return project.meta }
      return { current: { temperature_2m: 41.4, weather_code: 3, is_day: 0 }, daily: { temperature_2m_max: [48.2], temperature_2m_min: [29.6] } } }
    async loadString() { if (net !== "ok") throw new Error("offline")
      assert(this.url.startsWith("https://raw.githubusercontent.com/"), "only the project's files are read as text"); this.response = { statusCode: project.code }
      if (project.code !== 200) return "404: Not Found"
      return this.url.endsWith("package/metadata.json") ? JSON.stringify(project.meta) : project.script } },
  Location: {}, DatePicker: class { async pickTime() { if (pickedMin == null) throw new Error("closed"); const d = new Date(2026, 0, 1); d.setHours(Math.floor(pickedMin / 60), pickedMin % 60, 0, 0); return d } },
  Alert: class { constructor() { this.actions = [] } addAction(a) { this.actions.push(a) } addCancelAction() {}
    async presentSheet() { sheets.push(this.actions); return answers.shift() } async present() { sheets.push([this.title]); return 0 } },
  CalendarEvent: { between: async (a, b, cals) => { if (calDenied) throw new Error("denied"); betweenCalls.push([a, b, cals]); return calEvents.filter(e => e.startDate >= a && e.startDate <= b) } },
  Calendar: { forEvents: async () => calendars },
}
const src = fs.readFileSync(__dirname + "/Wake-Up.js", "utf8")
const body = src.slice(0, src.indexOf("// ---------------------------------------------------------------- start"))
const names = Object.keys(env)
const lib = new Function(...names, "config", body + "\nreturn { load, save, plan, widgetFor, status, clock, duration, normalize, moveStep, nowParts, dayKey, eventDate, defaults, hslHex, getWeather, weatherSymbol, shortcutInfo, calendarPick, withCalendar, alarmPlan, gapAfter, noteAlarmRun, readAlarmRun, VERSION, isNewer, checkForUpdate, goBack, badScript, nextAt, liveOwnTime, followedEvent, firstRun, setEventTime, updateLine, readUpdateNote, bgLook, bgImage, paintBackgrounds, readBgNote, paintStill, BG_KIT, BG_SIZES, PALETTE }")(...names.map(n => env[n]), { runsInWidget: true })

;(async () => {
const at = (h, m, day = 18) => lib.nowParts(new Date(2026, 10, day, h, m))
const show = w => w.flat().map(i => i.kind === "text" ? i.text : i.kind === "date" ? "[" + (i.style || "date") + " " + i.date.toTimeString().slice(0, 5) + "]" : "(" + i.image + ")").join(" | ")
const texts = w => w.flat().filter(i => i.kind === "text").map(i => i.text)
let s = lib.load()
assert.strictEqual(lib.clock(450), "7:30 AM"); assert.strictEqual(lib.clock(1310), "9:50 PM"); assert.strictEqual(lib.clock(1310, true), "21:50")
assert.strictEqual(lib.hslHex(0, 100, 50), "#ff0000"); assert.strictEqual(lib.hslHex(120, 100, 25), "#008000")

const families = ["small", "medium", "large", "accessoryRectangular", "accessoryCircular", "accessoryInline"]
for (const [h, m, label] of [[14, 0, "2 PM"], [23, 0, "11 PM"], [6, 30, "6:30 AM"], [7, 20, "7:20 AM"]]) {
  const now = at(h, m), p = lib.plan(now, s)
  console.log("\n== " + label + " · " + p.st.phase + " · redraw " + p.refresh.toTimeString().slice(0, 5))
  assert(p.refresh > now.date, "redraws in the future")
  for (const f of families) console.log("  " + f.padEnd(21) + show(await lib.widgetFor(f, s, now)))
}
// numbers that matter
let p = lib.plan(at(14, 0), s)
assert.strictEqual(p.bed, "9:50 PM"); assert.strictEqual(p.target.getHours() * 60 + p.target.getMinutes(), 1310)
p = lib.plan(at(23, 0), s); assert.strictEqual(p.headline, "Sleep now: 6h 50m"); assert.strictEqual(p.target.getHours(), 5)
p = lib.plan(at(6, 30), s); assert.strictEqual(p.nextLabel, "Out of Shower"); assert.strictEqual(p.st.untilNext, 20)
p = lib.plan(at(23, 50, 30), s); assert.strictEqual(p.target.getDate(), 1, "counts down across the end of the month")
// The night the clocks go forward (in this machine's zone; run with TZ=America/Denver, as CI does):
// the hours of sleep, the countdown and Shortcuts' alarm all agree, and match the desktop.
{
  let fwd = null
  for (let d = new Date(2026, 10, 1, 12); d < new Date(2028, 0, 1) && !fwd; d.setDate(d.getDate() + 1)) {
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)   // noon to noon
    if (next.getTimezoneOffset() < d.getTimezoneOffset()) fwd = new Date(d)   // the evening before
  }
  if (!fwd) console.log("\n== clocks forward: this zone has none, skipped (run with TZ=America/Denver)")
  else {
    const eve = lib.nowParts(new Date(fwd.getFullYear(), fwd.getMonth(), fwd.getDate(), 23, 0))
    const alarmAt = new Date(fwd.getFullYear(), fwd.getMonth(), fwd.getDate() + 1, 5, 50)
    const real = Math.round((alarmAt - eve.date) / 60000), wall = 6 * 60 + 50
    assert(real < wall, "the clocks go forward between 11 PM and 5:50 AM here")
    const q = lib.plan(eve, s)
    assert.strictEqual(q.st.phase, "late")
    assert.strictEqual(q.st.untilAlarm, real, "the sleep left is real minutes, as the timer counts")
    assert.strictEqual(q.headline, "Sleep now: " + lib.duration(real))
    assert.strictEqual(q.target.getTime(), alarmAt.getTime(), "the countdown ends at 5:50 AM on the clock")
    const w = await lib.widgetFor("medium", s, eve)
    assert(texts(w).includes(Math.floor(real / 60) + "h"), "the big number is the real hours: " + texts(w).join(" | "))
    const info = lib.shortcutInfo(s, eve, "")
    assert.strictEqual(info.minutesToAlarm, real)
    assert(info.alarmAt.endsWith("at 5:50 AM"), "Shortcuts' alarm is still 5:50 AM on the clock: " + info.alarmAt)
    const evening = lib.plan(lib.nowParts(new Date(fwd.getFullYear(), fwd.getMonth(), fwd.getDate(), 14, 0)), s)
    assert.strictEqual(evening.bed, lib.clock(TL_bedClock(alarmAt, s.sleepHours)), "bedtime is 8 real hours before the alarm, as on the desktop")
    console.log("\n== clocks forward " + fwd.toDateString() + ": 11 PM, " + q.headline + ", bed " + evening.bed)
  }
}
// And the night they go back: an hour more of sleep, and the countdown still ends at 5:50 AM.
{
  let back = null
  for (let d = new Date(2026, 10, 1, 12); d < new Date(2028, 0, 1) && !back; d.setDate(d.getDate() + 1)) {
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)
    if (next.getTimezoneOffset() > d.getTimezoneOffset()) back = new Date(d)
  }
  if (back) {
    const eve = lib.nowParts(new Date(back.getFullYear(), back.getMonth(), back.getDate(), 23, 0))
    const alarmAt = new Date(back.getFullYear(), back.getMonth(), back.getDate() + 1, 5, 50)
    const real = Math.round((alarmAt - eve.date) / 60000)
    assert(real > 6 * 60 + 50, "the clocks go back between 11 PM and 5:50 AM here")
    const q = lib.plan(eve, s)
    assert.strictEqual(q.st.untilAlarm, real); assert.strictEqual(q.target.getTime(), alarmAt.getTime())
    console.log("== clocks back " + back.toDateString() + ": 11 PM, " + q.headline)
  }
}
function TL_bedClock(alarmAt, hours) { const b = new Date(alarmAt.getTime() - hours * 3600000); return b.getHours() * 60 + b.getMinutes() }
// night off: the event's date, and it ends by itself
s.nightOffDay = lib.dayKey(lib.eventDate(at(14, 0), s))
assert.strictEqual(s.nightOffDay, "2026-11-19")
assert(lib.plan(at(23, 0), s).off); assert(lib.plan(at(7, 0, 19), s).off)
assert(!lib.plan(at(7, 40, 19), s).off, "over once that event has passed")
console.log("\n== night off, 11 PM")
for (const f of families) console.log("  " + f.padEnd(21) + show(await lib.widgetFor(f, s, at(23, 0))))
s.nightOffDay = null
// moving steps
let t = lib.defaults(); assert(lib.moveStep(t, 2, 400)); assert.deepStrictEqual(t.steps.map(x => x.before), [110, 80, 50, 30])
t = lib.defaults(); assert(!lib.moveStep(t, 2, 445)); assert.deepStrictEqual(t.steps.map(x => x.before), [91, 61, 31, 30])
// saving and a damaged file
lib.save(s); assert.deepStrictEqual(lib.load().steps, s.steps)
files["/docs/wake-up-schedule.json"] = "{not json"; assert.deepStrictEqual(lib.load().steps, lib.defaults().steps)
// weather: nothing without a saved place; then fetched once, cached, and kept when offline
assert.strictEqual(await lib.getWeather(s), null); assert.strictEqual(requests.length, 0)
s.place = { lat: 39.95, lon: -105.17 }
let wx = await lib.getWeather(s)
assert.strictEqual(wx.temp, 41); assert.strictEqual(wx.hi, 48); assert.strictEqual(wx.lo, 30)
assert(requests[0].includes("latitude=39.95") && requests[0].includes("temperature_unit=fahrenheit"))
await lib.getWeather(s); assert.strictEqual(requests.length, 1, "cached for 30 minutes")
net = "down"; assert.strictEqual((await lib.getWeather(s, true)).temp, 41, "old answer kept when offline")
s.weather.on = false; assert.strictEqual(await lib.getWeather(s), null); s.weather.on = true
console.log("\n== with weather, 11 PM and 6:30 AM")
for (const n of [at(23, 0), at(6, 30)]) console.log("  accessoryRectangular  " + show(await lib.widgetFor("accessoryRectangular", s, n)))
for (const c of [0, 1, 3, 45, 51, 56, 61, 71, 80, 85, 95, 99, 7]) assert(SYMBOLS.includes(lib.weatherSymbol(c, true)) && SYMBOLS.includes(lib.weatherSymbol(c, false)))
assert(show(await lib.widgetFor("accessoryInline", s, at(23, 0))).endsWith("· 41°"), "the line ends with the temperature")
s.weather.on = false
assert(!show(await lib.widgetFor("accessoryRectangular", s, at(23, 0))).includes("°"), "weather off: no weather on the Lock Screen")
assert(!show(await lib.widgetFor("accessoryInline", s, at(23, 0))).includes("°"), "weather off: none on the line either")
assert(show(await lib.widgetFor("accessoryRectangular", s, at(23, 0))).includes("SLEEP NOW"))
globalThis.args = { widgetParameter: "classic" }
assert(show(await lib.widgetFor("accessoryRectangular", s, at(23, 0))).includes("Sleep now 6h 50m"), "classic layout on request")
assert(show(await lib.widgetFor("accessoryCircular", s, at(23, 0))).includes("sleep"), "classic circle on request")
delete globalThis.args
globalThis.args = { widgetParameter: "words" }
assert(show(await lib.widgetFor("accessoryRectangular", s, at(12, 0))).includes("BED 9:50 PM"), "plain words, far from bed: the bedtime, not SLEEP SOON")
assert(show(await lib.widgetFor("accessoryRectangular", s, at(20, 0))).includes("SLEEP SOON"), "plain words, within 3 hours: SLEEP SOON")
assert(show(await lib.widgetFor("accessoryRectangular", s, at(6, 30))).includes("5:50 AM rang"), "plain words: the alarm keeps its AM")
let wr = await lib.widgetFor("accessoryRectangular", s, at(23, 0))
assert(!wr.addAccessoryWidgetBackground, "plain words: no backing plate unless asked")
s.lock.backing = "urgent"; wr = await lib.widgetFor("accessoryRectangular", s, at(23, 0)); assert(wr.addAccessoryWidgetBackground, "backing when urgent, on request"); s.lock.backing = "never"
assert(wr.flat().some(i => i.kind === "date" && i.style === "relative"), "plain words: countdowns in words by default")
delete globalThis.args
// big times, the default Lock Screen layout
const big = async (f, n) => lib.widgetFor(f, s, n)
let br = await big("accessoryRectangular", at(20, 0))
assert.deepStrictEqual(texts(br), ["BED 9:50 PM", "5:50 AM", "bed in"], "within 3 hours of bed: the bedtime stays in view")
assert(!br.addAccessoryWidgetBackground)
br = await big("accessoryRectangular", at(23, 0))
assert.deepStrictEqual(texts(br).slice(0, 2), ["SLEEP NOW", "5:50 AM"]); assert(!br.addAccessoryWidgetBackground, "no white backing by default")
assert.strictEqual(br.flat().find(i => i.kind === "date").style, "relative", "a countdown in words, never a clock-like timer")
s.lock.countdown = "timer"; br = await big("accessoryRectangular", at(23, 0)); assert.strictEqual(br.flat().find(i => i.kind === "date").style, "timer"); s.lock.countdown = "words"
s.lock.backing = "urgent"; assert((await big("accessoryRectangular", at(23, 0))).addAccessoryWidgetBackground); assert(!(await big("accessoryRectangular", at(20, 0))).addAccessoryWidgetBackground, "only when urgent"); s.lock.backing = "never"
assert.deepStrictEqual(texts(await big("accessoryRectangular", at(6, 30))), ["OUT OF SHOWER", "6:50 AM", "in"])
assert.deepStrictEqual(texts(await big("accessoryRectangular", at(7, 20))), ["LEAVE NOW", "7:30 AM", "starts in"])
assert.deepStrictEqual(texts(await big("accessoryCircular", at(14, 0))), ["BED", "9:50", "PM"])
assert.deepStrictEqual(texts(await big("accessoryCircular", at(23, 0))), ["ALARM", "5:50", "AM"])
globalThis.args = { widgetParameter: "alarm" }
assert.deepStrictEqual(texts(await big("accessoryCircular", at(14, 0))), ["ALARM", "5:50", "AM"], "a circle held on the alarm")
globalThis.args = { widgetParameter: "bed" }
assert.deepStrictEqual(texts(await big("accessoryCircular", at(6, 30))), ["BED", "9:50", "PM"], "a circle held on bedtime")
delete globalThis.args
s.use24h = true; assert.deepStrictEqual(texts(await big("accessoryCircular", at(14, 0))), ["BED", "21:50"]); s.use24h = false
// every clock time on the Lock Screen says AM or PM (12-hour clock), whatever the layout and the time of day
for (const lay of ["big", "words", "classic"]) for (const [h, m] of [[14, 0], [20, 0], [23, 0], [6, 30], [7, 20]]) {
  s.lock.layout = lay
  for (const f of ["accessoryRectangular", "accessoryInline"]) {
    const line = texts(await big(f, at(h, m))).join(" ")
    assert(!/\b\d{1,2}:\d{2}(?! ?[AP]M)/.test(line), lay + " " + f + " at " + h + ":" + m + " has a time without AM or PM: " + line)
  }
}
s.lock.layout = "big"
// Every time a widget shows carries AM or PM (12-hour clock), at every hour of the day, in the default
// layout. (The circle puts AM or PM on its own line under the time, so it's checked above instead.)
for (let h = 0; h < 24; h++) for (const f of families.filter(f => f !== "accessoryCircular")) {
  const shown = show(await lib.widgetFor(f, s, at(h, 7)))
  const bare = shown.split(" | ").filter(x => /(^|[^\d:])\d{1,2}:\d\d(?!:)/.test(x) && !/\d{1,2}:\d\d ?(AM|PM)/.test(x) && !x.startsWith("["))   // [timer …] and [relative …] are countdowns, not clock times
  assert.deepStrictEqual(bare, [], f + " at " + h + ":07 shows a time without AM or PM: " + shown)
}
s.weather.on = true
// picking the event from the calendar: all-day and past events left out, sorted, name optional
const soon = (h) => new Date(Date.now() + h * 3600000)
const at4 = soon(30); at4.setHours(4, 15, 0, 0)
calEvents = [{ title: "Lunch", startDate: soon(50), isAllDay: false }, { title: "Holiday", startDate: soon(5), isAllDay: true },
  { title: "Old", startDate: soon(-2), isAllDay: false }, { title: "Work", startDate: at4, isAllDay: false }]
let c = lib.defaults(); answers = [0, 0]; sheets = []
await lib.calendarPick(c)
assert.strictEqual(sheets[0].length, 2, "only the two timed, future events"); assert(sheets[0][0].includes("4:15 AM · Work"))
assert.strictEqual(c.eventMin, 255); assert.strictEqual(c.eventLabel, "Work")
c = lib.defaults(); answers = [0, 1]; await lib.calendarPick(c); assert.strictEqual(c.eventLabel, "Start of Event", "kept the old name")
c = lib.defaults(); answers = [-1]; await lib.calendarPick(c); assert.strictEqual(c.eventMin, 450, "cancel changes nothing")
calDenied = true; sheets = []; c = lib.defaults(); await lib.calendarPick(c); assert.strictEqual(sheets[0][0], "No calendar access"); calDenied = false
// following a calendar
let f = lib.load(); f.follow = { on: true, id: "work-id", title: "Work", missing: "time", useTitle: true }
const base = at(20, 0)
const ev = (h, m, title, allDay) => { const d = new Date(base.date); d.setHours(h, m, 0, 0); if (h < 20) d.setDate(d.getDate() + 1); return { title, startDate: d, isAllDay: !!allDay } }
calEvents = [ev(23, 59, "Holiday", true), ev(4, 15, "Shift"), ev(9, 0, "Later")]
let live = await lib.withCalendar(f, base)
assert.strictEqual(live.from, "calendar"); assert.strictEqual(live.eventMin, 255); assert.strictEqual(live.eventLabel, "Shift")
assert.strictEqual(betweenCalls.pop()[2][0].identifier, "work-id", "only the followed calendar")
assert.strictEqual(f.eventMin, 450, "the hand time is kept as the fallback")
assert.strictEqual(lib.plan(base, live).alarm, "2:35 AM")
f.follow.useTitle = false; assert.strictEqual((await lib.withCalendar(f, base)).eventLabel, "Start of Event"); f.follow.useTitle = true
const nextDay = new Date(base.date); nextDay.setDate(nextDay.getDate() + 1); nextDay.setHours(20, 30, 0, 0)
calEvents = [{ title: "Too far", startDate: nextDay, isAllDay: false }]
live = await lib.withCalendar(f, base); assert.strictEqual(live.from, "none"); assert.strictEqual(live.eventMin, 450); assert(!lib.plan(base, live).off)
f.follow.missing = "off"; live = await lib.withCalendar(f, base); assert(lib.plan(base, live).off, "no event: night off")
assert(show(await lib.widgetFor("accessoryRectangular", f, base)).includes("NO ALARM"))
f.follow.missing = "time"
calendars = []; assert((await lib.withCalendar(f, base)).calendarGone); calendars = [{ identifier: "work-id", title: "Work" }]
calDenied = true; assert.strictEqual((await lib.withCalendar(f, base)).from, "hand"); calDenied = false
f.follow.on = false; assert.strictEqual((await lib.withCalendar(f, base)).from, "hand")
// alarms: old saved steps get the first one ringing; extras spread evenly; clamped to the gap
let al = lib.load(); al.steps = lib.normalize([{ label: "A", before: 100 }, { label: "B", before: 70 }, { label: "C", before: 40 }])
assert.deepStrictEqual(al.steps.map(x => x.ring), [true, false, false])
assert.deepStrictEqual(lib.alarmPlan(al).map(a => lib.clock(a.min)), ["5:50 AM"])
al.steps[0].extras = 2; al.steps[1].ring = true; al.steps[1].extras = 1; al.steps[2].extras = 3
assert.deepStrictEqual(lib.alarmPlan(al).map(a => lib.clock(a.min)), ["5:50 AM", "6:00 AM", "6:10 AM", "6:20 AM", "6:35 AM", "7:00 AM", "7:10 AM", "7:20 AM"])
assert(lib.alarmPlan(al)[1].extra && lib.alarmPlan(al)[1].label === "A → B")
al.steps[0].extras = 500; al.steps = lib.normalize(al.steps); assert.strictEqual(al.steps[0].extras, 29, "at most one per minute")
assert.deepStrictEqual(lib.shortcutInfo(al, at(19, 0), "alarms").alarmTimes.length, 29 + 1 + 1 + 1 + 3)
al.nightOffDay = lib.dayKey(lib.eventDate(at(19, 0), al)); assert.deepStrictEqual(lib.shortcutInfo(al, at(19, 0), "alarms").alarmTimes, [])
// the note left for "Set my alarms now"
lib.noteAlarmRun({ alarmTimes: ["10:50 AM", "10:55 AM", "11:00 AM"], nightOff: false })
let run = lib.readAlarmRun(); assert.strictEqual(run.count, 3); assert.strictEqual(run.first, "10:50 AM"); assert.strictEqual(run.last, "11:00 AM")
lib.noteAlarmRun({ alarmTimes: [], nightOff: true }); run = lib.readAlarmRun(); assert.strictEqual(run.count, 0); assert(run.off)
// Shortcuts output
let o = lib.shortcutInfo(s, at(19, 0), "3")
assert.strictEqual(o.phase, "plan"); assert.strictEqual(o.bedtime, "9:50 PM"); assert.strictEqual(o.alarm, "5:50 AM"); assert.strictEqual(o.alarm24, "05:50")
assert.strictEqual(o.minutesToBed, 170); assert.strictEqual(o.windDown, true)
assert.strictEqual(lib.shortcutInfo(s, at(18, 0), "2").windDown, false)
assert.strictEqual(lib.shortcutInfo(s, at(18, 0), "").windDown, false, "blank input: 2 hours")
assert.strictEqual(lib.shortcutInfo(s, at(23, 0), "x").windDown, true, "past bedtime")
assert.strictEqual(lib.shortcutInfo(s, at(6, 30), "2").windDown, false, "morning")
assert.strictEqual(o.steps.length, 5)
assert.strictEqual(o.windDownText, "yes"); assert.strictEqual(o.alarmAt, "November 19, 2026 at 5:50 AM"); assert.strictEqual(o.eventAt, "November 19, 2026 at 7:30 AM")
assert.deepStrictEqual(o.alarmTimes, ["5:50 AM"]); assert.deepStrictEqual(o.stepTimes, ["5:50 AM", "6:20 AM", "6:50 AM", "7:00 AM"])
assert.strictEqual(lib.shortcutInfo(s, at(6, 30), "").alarmAt, "November 19, 2026 at 5:50 AM", "morning: the next alarm is tomorrow's")
s.nightOffDay = lib.dayKey(lib.eventDate(at(19, 0), s))
o = lib.shortcutInfo(s, at(19, 0), "3"); assert.deepStrictEqual(o.alarmTimes, []); assert.strictEqual(o.windDownText, "no")
s.nightOffDay = null
// one label per alarm, each starting "Wake-Up" so the shortcut can find them again
al.nightOffDay = null; o = lib.shortcutInfo(al, at(19, 0), "alarms")
assert.strictEqual(o.alarms.length, 35)
assert.deepStrictEqual(o.alarms.map(a => a.time), o.alarmTimes, "the same alarms as alarmTimes, in order")
assert(o.alarms.every(a => a.label.startsWith("Wake-Up · ")), "every label starts with Wake-Up, so the shortcut finds it again")
assert.deepStrictEqual(lib.shortcutInfo(s, at(19, 0), "alarms").alarms, [{ time: "5:50 AM", label: "Wake-Up · Set First Alarm" }])
assert.strictEqual(o.alarms[1].label, "Wake-Up · A → B", "an extra alarm says which gap it's in")
o = lib.shortcutInfo(s, at(19, 0), "3")
// following a calendar: only events named, and being there early
f = lib.load(); f.follow = Object.assign(f.follow, { on: true, id: "work-id", title: "Work" })
calEvents = [ev(22, 0, "Dentist"), ev(4, 15, "Early Shift"), ev(9, 0, "Lunch")]
assert.strictEqual((await lib.withCalendar(f, base)).eventLabel, "Dentist", "any event by default")
f.follow.match = "shift, work"; live = await lib.withCalendar(f, base)
assert.strictEqual(live.eventLabel, "Early Shift"); assert.strictEqual(live.eventMin, 255, "only events named")
f.follow.early = 15; live = await lib.withCalendar(f, base); assert.strictEqual(live.eventMin, 240, "be there 15 minutes early")
assert.strictEqual(lib.plan(base, live).alarm, "2:20 AM")
f.follow.match = "nothing like it"; assert.strictEqual((await lib.withCalendar(f, base)).from, "none")
f.follow.match = ""; f.follow.early = 0
// your own time, this once: wins over the calendar until it has passed, then the calendar is back
calEvents = [ev(4, 15, "Shift")]
f.ownTime = { at: lib.nextAt(base.date.getTime(), 540), min: 540 }
live = await lib.withCalendar(f, base); assert.strictEqual(live.from, "own"); assert.strictEqual(live.eventMin, 540)
const after = lib.nowParts(new Date(f.ownTime.at + 60000)); calEvents = [{ title: "Shift", startDate: new Date(f.ownTime.at + 3 * 3600000), isAllDay: false }]
assert.strictEqual((await lib.withCalendar(f, after)).from, "calendar", "over once that time has passed")
assert.strictEqual(lib.liveOwnTime({ at: base.date.getTime() + 30 * 3600000, min: 1 }, base.date.getTime()), null, "never more than a day ahead")
f.ownTime = null
// setting the event time by hand while following: this once, or for days with nothing in the calendar
let g = lib.load(); g.follow = Object.assign(g.follow, { on: true, id: "work-id", title: "Work" }); g.nightOffDay = "2026-11-19"
pickedMin = null; await lib.setEventTime(g, base, { from: "calendar", eventMin: 255 }); assert.strictEqual(g.ownTime, null, "closing the picker changes nothing")
pickedMin = 540; answers = [0]; sheets = []; await lib.setEventTime(g, base, { from: "calendar", eventMin: 255 })
assert(sheets[0][0].startsWith("Just Thursday"), "names the day it's for: " + sheets[0][0])
assert.strictEqual(g.ownTime.min, 540); assert.strictEqual(new Date(g.ownTime.at).getHours(), 9); assert.strictEqual(g.nightOffDay, null, "your own time wins over a night off")
assert.strictEqual(g.eventMin, 450, "the time for days with no event is kept")
g.ownTime = null; answers = [1]; await lib.setEventTime(g, base, { from: "calendar", eventMin: 255 }); assert.strictEqual(g.eventMin, 540); assert.strictEqual(g.ownTime, null)
g.follow.on = false; pickedMin = 420; await lib.setEventTime(g, base, { from: "hand", eventMin: 540 }); assert.strictEqual(g.eventMin, 420, "not following: just the time")
pickedMin = null
// stored settings: bad values fall back to the defaults
files["/docs/wake-up-schedule.json"] = JSON.stringify({ lock: { layout: "huge", countdown: "words", backing: "always" }, updates: "sometimes", follow: { early: 9999, match: null }, ownTime: { at: "x" } })
let bad = lib.load()
assert.deepStrictEqual(bad.lock, { layout: "big", countdown: "words", backing: "never" }); assert.strictEqual(bad.updates, "ask")
assert.strictEqual(lib.defaults().updates, "ask", "new versions are offered in the app, not installed by a widget, unless you choose that")
assert.strictEqual(bad.follow.early, 240); assert.strictEqual(bad.follow.match, ""); assert.strictEqual(bad.ownTime, null)
// the first run asks about the calendar and the weather, once
answers = [1, 1]; sheets = []; bad.setupDone = false; await lib.firstRun(bad)
assert.strictEqual(sheets.length, 2); assert(bad.setupDone); assert.strictEqual(bad.weather.on, false, "no weather, as asked")
// the version matches the project's, and updates
const meta = JSON.parse(fs.readFileSync(__dirname + "/../package/metadata.json", "utf8"))
assert.strictEqual(lib.VERSION, meta.KPlugin.Version, "VERSION in Wake-Up.js must match package/metadata.json")
assert(lib.isNewer("1.10.0", "1.9.2") && !lib.isNewer("1.9.0", "1.9.0") && !lib.isNewer("junk", "1.0"))
assert.strictEqual(lib.badScript(src, lib.VERSION), null, "this very file passes the check it puts updates through")
assert(lib.badScript(src.replace("Script.complete()", ""), lib.VERSION).includes("cut off"))
assert(lib.badScript("<html>404</html>", lib.VERSION).includes("isn't the Wake-Up script"))
assert(lib.badScript(src.replace("function load(", "function load(("), lib.VERSION).includes("error"))
net = "ok"; requests = []; files["/docs/Wake-Up.js"] = "the installed script"
let n = await lib.checkForUpdate({ install: true })
assert.strictEqual(n.error, "private", "a private repo: says so, changes nothing"); assert.strictEqual(files["/docs/Wake-Up.js"], "the installed script")
assert(lib.updateLine(s, n).includes("private"))
n = await lib.checkForUpdate({ install: true }); assert.strictEqual(requests.length, 1, "at most once a day")
n = await lib.checkForUpdate({}); assert.strictEqual(requests.length, 2, "the menu's plain look keeps its own day, so it never puts off an install")
n = await lib.checkForUpdate({}); assert.strictEqual(requests.length, 2, "and looks at most once a day too")
const next = "9.0.0", newer = src.replace('const VERSION = "' + lib.VERSION + '"', 'const VERSION = "' + next + '"')
project = { code: 200, meta: { KPlugin: { Version: next } }, script: newer }
n = await lib.checkForUpdate({ force: true }); assert.strictEqual(n.latest, next); assert.strictEqual(n.installed, null, "a check alone installs nothing")
project.script = src   // claims an older version than the project's
n = await lib.checkForUpdate({ force: true, install: true }); assert(n.error.includes("version")); assert.strictEqual(files["/docs/Wake-Up.js"], "the installed script")
project.script = newer
cutWrite = true
n = await lib.checkForUpdate({ force: true, install: true })
assert(n.error && n.error.includes("saved"), "a cut-off write is caught: " + n.error); assert.strictEqual(n.installed, null)
assert.strictEqual(files["/docs/Wake-Up.js"], "the installed script", "and the old script is put back")
n = await lib.checkForUpdate({ force: true, install: true }); assert.strictEqual(n.installed, next)
assert.strictEqual(files["/docs/Wake-Up.js"], newer); assert.strictEqual(files["/docs/wake-up-previous.js"], "the installed script", "the old copy is kept")
assert(lib.goBack()); assert.strictEqual(files["/docs/Wake-Up.js"], "the installed script"); assert(!("/docs/wake-up-previous.js" in files))
n = await lib.checkForUpdate({ force: true, install: true }); assert.strictEqual(n.installed, next, "installing by hand still works after going back")
lib.goBack(); files["/docs/wake-up-update.json"] = JSON.stringify(Object.assign(lib.readUpdateNote(), { checked: 0 }))
n = await lib.checkForUpdate({ install: true }); assert.strictEqual(n.installed, null, "the version you went back from doesn't come back by itself")
assert.strictEqual(files["/docs/Wake-Up.js"], "the installed script")
project = { code: 404, meta: null, script: "" }
console.log(JSON.stringify(o))
// built from the shared logic: the desktop's rules for times and steps
assert.strictEqual(lib.clock(0), "12:00 AM"); assert.strictEqual(lib.clock(720), "12:00 PM"); assert.strictEqual(lib.duration(100), "1h 40m")
assert.deepStrictEqual(lib.normalize([{ label: "a", before: 5, ring: true, extras: 2 }, { label: "b", before: 900, extras: 1 }]).map(x => [x.label, x.before, x.ring, x.extras]),
  [["b", 720, true, 1], ["a", 5, true, 2]], "sorted and limited by the shared rules, each step keeping its alarms")
// backgrounds: a still picture behind the Home Screen widgets, drawn in the app, read by the widgets
const TLsrc = fs.readFileSync(__dirname + "/../package/contents/code/timeline.js", "utf8")
const kinds = [...TLsrc.slice(TLsrc.indexOf("var BACKGROUNDS"), TLsrc.indexOf("var DEFAULT_BACKGROUND")).matchAll(/id:\s*"(\w+)"/g)].map(m => m[1])
assert(lib.BG_KIT.includes("var BG_SHADERS") && lib.BG_KIT.includes("var BG = "), "the build put the shaders and their renderer in")
for (const k of kinds) assert(lib.BG_KIT.includes('"' + k + '": "'), "the kit has the " + k + " shader")
let b = lib.defaults(); b = lib.load()
assert.deepStrictEqual(b.background, { on: true, kind: "stars", strength: 35, moment: 0 }, "on, the night sky at 35%, as on the desktop")
files["/docs/wake-up-schedule.json"] = JSON.stringify({ background: { on: "yes", kind: "nope", strength: 900, moment: -3 } })
assert.deepStrictEqual(lib.load().background, { on: true, kind: "stars", strength: 100, moment: 0 }, "a damaged background setting is cleaned")
files["/docs/wake-up-schedule.json"] = JSON.stringify({ background: { on: false, kind: "lava", strength: 50, moment: 4 } })
b = lib.load(); assert.strictEqual(lib.bgLook(b), null, "off: no picture")
assert(!(await lib.widgetFor("medium", b, at(14, 0))).backgroundImage, "off: the plain colour")
b.background.on = true
const look = lib.bgLook(b)
assert.strictEqual(look.kind, "lava"); assert.strictEqual(look.strength, 0.5); assert.strictEqual(look.phase, 20 + 37 * 4)
const c0 = lib.PALETTE[b.color]
assert.deepStrictEqual(look.tone, [c0.h / 360, c0.s / 100, c0.l / 100], "tinted by the widget's colour, as on the desktop")
assert.strictEqual(look.top, lib.hslHex(c0.h, c0.s - 9, c0.l - 26), "over a darker take on the widget's own gradient")
assert(Math.abs(look.cap - 0.042) < 0.001, "grey words keep 4.5 to 1 over 99% of the picture")
let w = await lib.widgetFor("medium", b, at(14, 0))
assert(!w.backgroundImage && w.backgroundGradient, "no picture drawn yet: the plain colour, as before")
let note = await lib.paintBackgrounds(b)
assert.strictEqual(pages.length, 1, "one hidden page for all three sizes"); assert(pages[0].includes(lib.BG_KIT) && pages[0].includes("function paintStill"))
assert.deepStrictEqual(jobs.map(j => j.size), [[170, 170], [364, 170], [364, 382]]); assert(jobs.every(j => j.scale === 3 && j.kind === "lava"))
assert(note.key && !note.error && note.how === "shader"); assert.strictEqual(note.alpha, 0.8, "how far it was toned down, for the record")
for (const f of ["small", "medium", "large"]) assert(files["/docs/wake-up-background-" + f + ".jpg"], f + " saved")
for (const f of ["small", "medium", "large"]) assert.deepStrictEqual((await lib.widgetFor(f, b, at(14, 0))).backgroundImage, { image: "picture", from: "/docs/wake-up-background-" + f + ".jpg" })
const soft = x => x.flat().find(i => i.kind === "text" && i.text === b.title).textColor.hex
assert.strictEqual(soft(await lib.widgetFor("medium", b, at(14, 0))), lib.hslHex(c0.h, 34, 72), "soft words lighter over a picture")
await lib.paintBackgrounds(b); assert.strictEqual(pages.length, 1, "drawn once for a look, not on every visit")
b.color = (b.color + 1) % 6
let plainW = await lib.widgetFor("medium", b, at(14, 0))
assert(!plainW.backgroundImage, "another colour: the old picture isn't used")
assert.strictEqual(soft(plainW), lib.hslHex(lib.PALETTE[b.color].h, 34, 62), "and the plain widget keeps its own words' colour")
await lib.paintBackgrounds(b); assert.strictEqual(pages.length, 2, "and a new one is drawn")
assert((await lib.widgetFor("medium", b, at(14, 0))).backgroundImage)
assert.strictEqual((await lib.widgetFor("accessoryRectangular", b, at(14, 0))).backgroundImage, undefined, "the Lock Screen keeps iOS's own look")
drawFails = true; b.background.moment++
note = await lib.paintBackgrounds(b); assert(note.error && !note.key, "a page that can't draw: noted")
assert(!(await lib.widgetFor("medium", b, at(14, 0))).backgroundImage, "and the widgets keep the plain colour")
drawFails = false
assert.strictEqual(typeof lib.paintStill, "function"); assert(!/=>|\bconst\b|\blet\b/.test(lib.paintStill.toString()), "paintStill runs in the page as plain old JavaScript")
console.log("\n== backgrounds: " + kinds.length + " in the kit, drawn in the app, read by the widgets")
console.log("\nall checks passed")
})().catch(e => { console.error(e); process.exit(1) })
