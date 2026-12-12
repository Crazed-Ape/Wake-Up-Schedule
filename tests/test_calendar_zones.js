// Run: node tests/test_calendar_zones.js   (from the project folder)
//
// Calendar repeats on the days the clocks change, in this machine's own time zone. Unlike
// test_calendar.js, which is written for one zone and sets it, this file finds the clock changes
// of whatever zone it runs in. Run it in a few zones to cover clocks that change in spring and fall,
// clocks that change the other way round, half-hour moves, and zones whose clocks never change
// (where only the year-round checks run), for example:
//   for z in America/Denver Pacific/Auckland Australia/Lord_Howe UTC; do TZ=$z node tests/test_calendar_zones.js; done
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "../package/contents/code/calendar.js"), "utf8").replace(/^\.pragma library/m, "");
const names = [...src.matchAll(/^(?:function|var) (\w+)/gm)].map(m => m[1]);
const C = new Function(src + "\nreturn {" + names.join(",") + "};")();
let n = 0; const t = (name, fn) => { fn(); n++; };
const ics = (...events) => "BEGIN:VCALENDAR\r\nVERSION:2.0\r\n" + events.map(e => "BEGIN:VEVENT\r\n" + e.join("\r\n") + "\r\nEND:VEVENT\r\n").join("") + "END:VCALENDAR\r\n";
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const MIN = 60000, DAY = 86400000, YEAR = 2027;

// A local day as [year, month from 0, day], moved by `by` calendar days.
const dayOf = (ms) => { const d = new Date(ms); return [d.getFullYear(), d.getMonth(), d.getDate()]; };
const addDays = (day, by) => dayOf(new Date(day[0], day[1], day[2] + by, 12).getTime());
const key = (day) => day[0] + "-" + String(day[1] + 1).padStart(2, "0") + "-" + String(day[2]).padStart(2, "0");
const stamp = (day, h, mi) => key(day).replace(/-/g, "") + "T" + String(h).padStart(2, "0") + String(mi).padStart(2, "0") + "00";
const dayStart = (day) => new Date(day[0], day[1], day[2]).getTime();
// No TZID: a floating time, which calendar.js reads as this machine's local time, the same as a TZID.
const repeat = (uid, startDay, h, mi, rule, extra) => C.parseEvents(ics(["UID:" + uid, "SUMMARY:Shift", "DTSTART:" + stamp(startDay, h, mi), "RRULE:" + rule].concat(extra || [])));
const between = (ev, fromDay, toDay) => C.eventsBetween(ev, dayStart(fromDay), dayStart(toDay));

// Every moment in YEAR the clocks change here: { at (first moment with the new offset), before and after
// (UTC offsets in minutes, east positive), day (the local day it happens on) }.
function clockChanges(year) {
  const out = [], off = (ms) => -new Date(ms).getTimezoneOffset();
  for (let ms = Date.UTC(year, 0, 1) - DAY; ms < Date.UTC(year + 1, 0, 1); ms += 3600000) {
    if (off(ms) === off(ms + 3600000)) continue;
    let lo = ms, hi = ms + 3600000;            // the offset changes somewhere in (lo, hi]: find the minute
    while (hi - lo > MIN) { const mid = lo + Math.floor((hi - lo) / 2 / MIN) * MIN; if (off(mid) === off(lo)) lo = mid; else hi = mid; }
    if (new Date(hi).getFullYear() === year) out.push({ at: hi, before: off(lo), after: off(hi), day: dayOf(hi) });
  }
  return out;
}
const changes = clockChanges(YEAR);

t("a weekly repeat keeps its clock time and its weekday all year", () => {
  const start = dayOf(new Date(YEAR, 0, 4, 12).getTime());       // Monday January 4
  const list = between(repeat("w", start, 9, 0, "FREQ=WEEKLY;COUNT=52"), start, [YEAR + 1, 0, 10]);
  assert.strictEqual(list.length, 52, "52 weeks, none lost or doubled");
  list.forEach((e, i) => {
    const d = new Date(e.start);
    assert.deepStrictEqual([d.getDay(), d.getHours(), d.getMinutes()], [1, 9, 0], "Monday 9:00 in week " + (i + 1));
    assert.strictEqual(key(dayOf(e.start)), key(addDays(start, 7 * i)), "seven calendar days apart");
  });
});
t("every other week stays on its own weeks all year", () => {
  const start = dayOf(new Date(YEAR, 0, 4, 12).getTime());       // Monday January 4, weeks starting on Sunday
  const list = between(repeat("b", start, 8, 0, "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,SU;WKST=SU"), start, [YEAR + 1, 0, 1]);
  const mondays = list.filter(e => new Date(e.start).getDay() === 1).map(e => key(dayOf(e.start)));
  const sundays = list.filter(e => new Date(e.start).getDay() === 0).map(e => key(dayOf(e.start)));
  assert.strictEqual(mondays.length, 26);
  mondays.forEach((k, i) => assert.strictEqual(k, key(addDays(start, 14 * i)), "Monday " + (i + 1)));
  sundays.forEach((k, i) => assert.strictEqual(k, key(addDays(start, 13 + 14 * i)), "Sunday " + (i + 1) + ", the day before the next Monday"));
});
t("every other day stays every other day all year", () => {
  const start = [YEAR, 0, 1];
  const list = between(repeat("d", start, 6, 15, "FREQ=DAILY;INTERVAL=2"), start, [YEAR + 1, 0, 1]);
  assert.strictEqual(list.length, 183);
  list.forEach((e, i) => assert.strictEqual(key(dayOf(e.start)), key(addDays(start, 2 * i)), "occurrence " + (i + 1)));
});

// A repeat whose start is written in UTC (ending in Z) repeats in UTC (RFC 5545 builds repeats in DTSTART's own
// form), so across a clock change it keeps its UTC time and moves an hour on the local clock, as calendar apps show
// it. Its BYDAY days are UTC days. The same in every zone.
t("a repeat written in UTC keeps its UTC time and its UTC weekdays", () => {
  const at = (s) => Date.parse(s);
  let ev = C.parseEvents(ics(["UID:u1", "SUMMARY:Shift", "DTSTART:20261026T193000Z", "RRULE:FREQ=WEEKLY;COUNT=3"]));
  assert.deepStrictEqual(C.eventsBetween(ev, at("2026-10-20T00:00:00Z"), at("2026-11-20T00:00:00Z")).map(e => e.start),
    [at("2026-10-26T19:30:00Z"), at("2026-11-02T19:30:00Z"), at("2026-11-09T19:30:00Z")], "weekly across the US change");
  ev = C.parseEvents(ics(["UID:u2", "SUMMARY:Late", "DTSTART:20261026T233000Z", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4"]));
  assert.deepStrictEqual(C.eventsBetween(ev, at("2026-10-20T00:00:00Z"), at("2026-11-20T00:00:00Z")).map(e => e.start),
    [at("2026-10-26T23:30:00Z"), at("2026-10-28T23:30:00Z"), at("2026-11-02T23:30:00Z"), at("2026-11-04T23:30:00Z")],
    "Monday and Wednesday in UTC, whatever day it is here");
  ev = C.parseEvents(ics(["UID:u3", "SUMMARY:Daily", "DTSTART:" + YEAR + "0101T120000Z", "RRULE:FREQ=DAILY"]));
  const days = C.eventsBetween(ev, Date.UTC(YEAR, 0, 1), Date.UTC(YEAR, 11, 31)).map(e => e.start);
  assert.strictEqual(days.length, 364, "every day of the year");
  assert(days.every(ms => (ms - Date.UTC(YEAR, 0, 1, 12)) % DAY === 0), "always at 12:00 UTC");
});

// An EXDATE written as a date names a day on this clock, even for a repeat written in UTC.
t("a date-only EXDATE skips the repeat that falls on that day here, for a repeat written in UTC", () => {
  const localKey = (ms) => { const d = new Date(ms); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };
  for (const time of ["003000", "120000", "233000"]) {
    const ev = C.parseEvents(ics(["UID:x" + time, "SUMMARY:Shift", "DTSTART:20261101T" + time + "Z", "RRULE:FREQ=DAILY;COUNT=10",
      "EXDATE;VALUE=DATE:20261105"]));
    const all = Array.from({ length: 10 }, (_, i) => Date.UTC(2026, 10, 1 + i, +time.slice(0, 2), +time.slice(2, 4)));
    const want = all.filter(ms => localKey(ms) !== "2026-11-5");
    assert(want.length < all.length, "one of them falls on November 5 here");
    assert.deepStrictEqual(C.eventsBetween(ev, Date.UTC(2026, 9, 30), Date.UTC(2026, 10, 13)).map(e => e.start), want,
      "at " + time + "Z, the one on November 5 in " + zone + " is skipped");
  }
});

if (!changes.length) {
  console.log(n + " calendar checks passed in " + zone + " (its clocks don't change in " + YEAR + ", so the clock-change checks didn't run)");
  process.exit(0);
}

changes.forEach((c) => {
  const forward = c.after > c.before, gap = Math.abs(c.after - c.before);
  const what = (forward ? "forward " : "back ") + gap + " minutes on " + key(c.day) + " in " + zone;
  const length = (dayStart(addDays(c.day, 1)) - dayStart(c.day)) / MIN;
  t("the day the clocks go " + what + " is that much " + (forward ? "shorter" : "longer"), () => {
    assert.strictEqual(length, 1440 + (forward ? -gap : gap));
  });
  t("UNTIL as a date ends at that day's midnight when the clocks go " + what, () => {
    for (const [h, mi] of [[0, 30], [12, 0], [23, 30]]) {
      const ev = repeat("u", addDays(c.day, -3), h, mi, "FREQ=DAILY;UNTIL=" + key(c.day).replace(/-/g, ""));
      const got = between(ev, addDays(c.day, -4), addDays(c.day, 4)).map(e => key(dayOf(e.start)));
      assert.deepStrictEqual(got, [-3, -2, -1, 0].map(k => key(addDays(c.day, k))), "a repeat at " + h + ":" + String(mi).padStart(2, "0"));
    }
  });
  t("a daily repeat keeps its clock time either side of the change " + what, () => {
    const ev = repeat("k", addDays(c.day, -3), 9, 45, "FREQ=DAILY;COUNT=7");
    const got = between(ev, addDays(c.day, -4), addDays(c.day, 5)).map(e => { const d = new Date(e.start); return key(dayOf(e.start)) + " " + d.getHours() + ":" + d.getMinutes(); });
    assert.deepStrictEqual(got, [-3, -2, -1, 0, 1, 2, 3].map(k => key(addDays(c.day, k)) + " 9:45"));
  });
  t("EXDATE and a moved occurrence on the day the clocks go " + what, () => {
    const ev = C.parseEvents(ics(
      ["UID:x", "SUMMARY:Shift", "DTSTART:" + stamp(addDays(c.day, -2), 18, 0), "RRULE:FREQ=DAILY;COUNT=5", "EXDATE:" + stamp(addDays(c.day, 1), 18, 0)],
      ["UID:x", "SUMMARY:Shift (late)", "RECURRENCE-ID:" + stamp(c.day, 18, 0), "DTSTART:" + stamp(c.day, 20, 0)]));
    const got = between(ev, addDays(c.day, -3), addDays(c.day, 4)).map(e => key(dayOf(e.start)) + " " + new Date(e.start).getHours() + " " + e.title);
    assert.deepStrictEqual(got, [
      key(addDays(c.day, -2)) + " 18 Shift", key(addDays(c.day, -1)) + " 18 Shift",
      key(c.day) + " 20 Shift (late)", key(addDays(c.day, 2)) + " 18 Shift"]);
  });
  t("an EXDATE written as a date skips the day the clocks go " + what, () => {
    for (const [h, mi] of [[0, 30], [23, 30]]) {
      const ev = repeat("e", addDays(c.day, -1), h, mi, "FREQ=DAILY;COUNT=3", ["EXDATE;VALUE=DATE:" + key(c.day).replace(/-/g, "")]);
      const got = between(ev, addDays(c.day, -2), addDays(c.day, 3)).map(e => key(dayOf(e.start)));
      assert.deepStrictEqual(got, [key(addDays(c.day, -1)), key(addDays(c.day, 1))], "a repeat at " + h + ":" + String(mi).padStart(2, "0"));
    }
  });
  if (forward) {
    // The clock times the change skips have no moment of their own: RFC 5545 (3.3.5) reads one with the
    // offset from before the change, which lands it `gap` minutes later. The repeat's other days keep it.
    const lastBefore = new Date(c.at - MIN);
    const skipped = (lastBefore.getHours() * 60 + lastBefore.getMinutes() + 1 + Math.floor(gap / 2)) % 1440;
    const h = Math.floor(skipped / 60), mi = skipped % 60;
    t("a repeat in the skipped time (" + h + ":" + String(mi).padStart(2, "0") + ") when the clocks go " + what, () => {
      const clock = (e) => { const d = new Date(e.start); return key(dayOf(e.start)) + " " + (d.getHours() * 60 + d.getMinutes()); };
      const later = (skipped + gap) % 1440;
      const across = between(repeat("s", addDays(c.day, -1), h, mi, "FREQ=DAILY;COUNT=3"), addDays(c.day, -2), addDays(c.day, 3)).map(clock);
      assert.deepStrictEqual(across, [key(addDays(c.day, -1)) + " " + skipped, key(c.day) + " " + later, key(addDays(c.day, 1)) + " " + skipped], "passing through it");
      const from = between(repeat("s", c.day, h, mi, "FREQ=DAILY;COUNT=3"), addDays(c.day, -1), addDays(c.day, 4)).map(clock);
      assert.deepStrictEqual(from, [key(c.day) + " " + later, key(addDays(c.day, 1)) + " " + skipped, key(addDays(c.day, 2)) + " " + skipped], "starting in it");
    });
  } else {
    // A clock time the change repeats means its first moment, before the change (RFC 5545, 3.3.5).
    const firstAfter = new Date(c.at);
    const twice = firstAfter.getHours() * 60 + firstAfter.getMinutes() + Math.floor(gap / 2);
    const h = Math.floor(twice / 60) % 24, mi = twice % 60;
    t("a repeat in the repeated time (" + h + ":" + String(mi).padStart(2, "0") + ") when the clocks go " + what, () => {
      const got = between(repeat("r", addDays(c.day, -1), h, mi, "FREQ=DAILY;COUNT=3"), addDays(c.day, -2), addDays(c.day, 3)).map(e => e.start);
      assert.strictEqual(got.length, 3, "one on each day, not two on the day of the change");
      assert(got[1] < c.at, "the first of the two moments that read " + h + ":" + String(mi).padStart(2, "0"));
    });
  }
});

console.log(n + " calendar checks passed in " + zone + " (" + changes.length + " clock changes in " + YEAR + ")");
