// Run: node tests/test_calendar.js   (from the project folder)
//
// The calendar shows times in the machine's own zone, and these cases are written for Denver,
// so the test sets that zone itself and passes on any machine.
process.env.TZ = "America/Denver";
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "../package/contents/code/calendar.js"), "utf8").replace(/^\.pragma library/m, "");
const names = [...src.matchAll(/^(?:function|var) (\w+)/gm)].map(m => m[1]);
const C = new Function(src + "\nreturn {" + names.join(",") + "};")();
let n = 0; const t = (name, fn) => { fn(); n++; };
const local = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h, mi).getTime();
const ics = (...events) => "BEGIN:VCALENDAR\r\nVERSION:2.0\r\n" + events.map(e => "BEGIN:VEVENT\r\n" + e.join("\r\n") + "\r\nEND:VEVENT\r\n").join("") + "END:VCALENDAR\r\n";

assert.strictEqual(new Date(2026, 10, 21, 12).getTimezoneOffset(), 420, "the zone is set to Denver");

const NOW = local(2026, 11, 21, 1, 41);   // Sat 1:41 AM, Denver
t("a plain timed event with a TZID", () => {
  const ev = C.parseEvents(ics(["UID:a", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20261121T123000", "DTEND;TZID=America/Denver:20261121T210000"]));
  const x = C.nextEvent(ev, NOW, {});
  assert.deepStrictEqual([x.min, x.title], [750, "Shift"]);
});
t("UTC times become local", () => {
  const ev = C.parseEvents(ics(["UID:a", "SUMMARY:Shift", "DTSTART:20261121T193000Z"]));   // 12:30 PM in Denver (UTC-7)
  assert.strictEqual(C.nextEvent(ev, NOW, {}).min, 750);
});
t("folded lines and escaped text", () => {
  const ev = C.parseEvents("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\nSUMMARY:Shift\\, front\r\n  end\r\nDTSTART:20261121T193000Z\r\nEND:VEVENT\r\nEND:VCALENDAR");
  assert.strictEqual(ev[0].title, "Shift, front end");
});
t("all-day, cancelled, past and too-far events are skipped", () => {
  const ev = C.parseEvents(ics(
    ["UID:1", "SUMMARY:Holiday", "DTSTART;VALUE=DATE:20261121"],
    ["UID:2", "SUMMARY:Gone", "STATUS:CANCELLED", "DTSTART;TZID=America/Denver:20261121T090000"],
    ["UID:3", "SUMMARY:Old", "DTSTART;TZID=America/Denver:20261121T010000"],
    ["UID:4", "SUMMARY:Next week", "DTSTART;TZID=America/Denver:20261128T090000"]));
  assert.strictEqual(C.nextEvent(ev, NOW, {}), null);
});
t("the soonest wins, and the match words filter", () => {
  const ev = C.parseEvents(ics(
    ["UID:1", "SUMMARY:Dentist", "DTSTART;TZID=America/Denver:20261121T090000"],
    ["UID:2", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20261121T123000"]));
  assert.strictEqual(C.nextEvent(ev, NOW, {}).title, "Dentist");
  assert.strictEqual(C.nextEvent(ev, NOW, { match: "shift" }).title, "Shift");
  assert.strictEqual(C.nextEvent(ev, NOW, { match: "work, SHIFT" }).title, "Shift", "several words, any of them");
  assert.strictEqual(C.nextEvent(ev, NOW, { match: "gym" }), null);
});
t("look-ahead hours", () => {
  const ev = C.parseEvents(ics(["UID:1", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20261121T123000"]));
  assert.strictEqual(C.nextEvent(ev, NOW, { lookahead: 6 }), null);
  assert.strictEqual(C.nextEvent(ev, NOW, { lookahead: 12 }).min, 750);
  assert.strictEqual(C.nextEvent(ev, NOW, { lookahead: 99 }).min, 750, "capped at 24");
});
t("arrive early", () => {
  const ev = C.parseEvents(ics(["UID:1", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20261121T123000"]));
  const x = C.nextEvent(ev, NOW, { early: 15 });
  assert.deepStrictEqual([x.min, x.at], [735, local(2026, 11, 21, 12, 30)]);
  assert.strictEqual(C.nextEvent(ev, local(2026, 11, 21, 12, 20), { early: 15 }), null, "past the early time: on to the next");
});
t("weekly repeats with BYDAY, EXDATE and a moved one", () => {
  const ev = C.parseEvents(ics(
    ["UID:w", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20261102T090000", "RRULE:FREQ=WEEKLY;BYDAY=MO,SA", "EXDATE;TZID=America/Denver:20261123T090000"],
    ["UID:w", "SUMMARY:Shift (late)", "RECURRENCE-ID;TZID=America/Denver:20261128T090000", "DTSTART;TZID=America/Denver:20261128T140000"]));
  assert.deepStrictEqual(C.nextEvent(ev, NOW, {}).min, 540, "Saturday the 21st at 9");
  assert.strictEqual(C.nextEvent(ev, local(2026, 11, 22, 10, 0), {}), null, "Monday the 23rd is skipped");
  const moved = C.nextEvent(ev, local(2026, 11, 27, 18, 0), {});
  assert.deepStrictEqual([moved.min, moved.title], [840, "Shift (late)"], "the 28th moved to 2 PM");
});
t("daily repeats with COUNT and UNTIL", () => {
  const a = C.parseEvents(ics(["UID:d", "SUMMARY:Daily", "DTSTART;TZID=America/Denver:20261119T080000", "RRULE:FREQ=DAILY;COUNT=2"]));
  assert.strictEqual(C.nextEvent(a, NOW, {}), null, "ran the 19th and 20th only");
  const b = C.parseEvents(ics(["UID:d", "SUMMARY:Daily", "DTSTART;TZID=America/Denver:20261119T080000", "RRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20261130T000000Z"]));
  assert.strictEqual(C.nextEvent(b, NOW, {}).min, 480, "every other day: the 21st");
});
t("not a calendar", () => {
  assert(!C.looksLikeCalendar("<html>Sign in</html>"));
  assert(C.looksLikeCalendar(ics()));
  assert.deepStrictEqual(C.parseEvents("garbage"), []);
});
t("upcoming list", () => {
  const ev = C.parseEvents(ics(
    ["UID:w", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20261121T123000", "RRULE:FREQ=DAILY"],
    ["UID:x", "SUMMARY:Dentist", "DTSTART;TZID=America/Denver:20261122T090000"]));
  assert.deepStrictEqual(C.upcoming(ev, NOW, { max: 3 }).map(e => e.title), ["Shift", "Dentist", "Shift"]);
  assert.deepStrictEqual(C.upcoming(ev, NOW, { max: 3, match: "shift" }).map(e => new Date(e.start).getDate()), [21, 22, 23]);
  assert.strictEqual(C.upcoming(ev, NOW, { max: 10, days: 2 }).length, 3);
});
t("a repeat that began more than ten years ago is still found, and quickly", () => {
  const ev = C.parseEvents(ics(["UID:o", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20120102T080000", "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA"],
                               ["UID:d", "SUMMARY:Daily", "DTSTART;TZID=America/Denver:20090105T060000", "RRULE:FREQ=DAILY;INTERVAL=3"]));
  const started = Date.now();
  const x = C.nextEvent(ev, NOW, { match: "shift" });
  assert.deepStrictEqual([x.min, new Date(x.at).getDate()], [480, 21]);
  assert.deepStrictEqual(C.upcoming(ev, NOW, { match: "daily", days: 7, max: 3 }).map(e => new Date(e.start).getDate()), [23, 26]);   // every third day since Jan 5 2009
  assert(Date.now() - started < 100, "no walking through the years");
});
t("every other week follows WKST, Monday when it isn't given", () => {
  const between = (rule) => C.eventsBetween(C.parseEvents(ics(["UID:b", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20261102T080000", "RRULE:" + rule])),
    local(2026, 11, 1, 0, 0), local(2026, 12, 1, 0, 0)).map(e => new Date(e.start).getDate());
  assert.deepStrictEqual(between("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,SU"), [2, 8, 16, 22, 30]);
  assert.deepStrictEqual(between("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,SU;WKST=MO"), [2, 8, 16, 22, 30]);
  assert.deepStrictEqual(between("FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,SU;WKST=SU"), [2, 15, 16, 29, 30]);
  assert.deepStrictEqual(between("FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=MO"), [2, 16, 30]);
});
t("UNTIL as a date includes that day", () => {
  const ev = C.parseEvents(ics(["UID:u", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20261118T080000", "RRULE:FREQ=DAILY;UNTIL=20261122"]));
  assert.deepStrictEqual(C.eventsBetween(ev, local(2026, 11, 18, 0, 0), local(2026, 11, 30, 0, 0)).map(e => new Date(e.start).getDate()), [18, 19, 20, 21, 22]);
});
t("UNTIL as a date on the day the clocks go back keeps that whole evening", () => {
  // Sunday November 1 2026 has 25 hours in Denver: a date-only UNTIL ends at the next midnight, not 24 hours on.
  const ev = C.parseEvents(ics(["UID:u", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20261030T233000", "RRULE:FREQ=DAILY;UNTIL=20261101"]));
  assert.deepStrictEqual(C.eventsBetween(ev, local(2026, 10, 29, 0, 0), local(2026, 11, 5, 0, 0)).map(e => new Date(e.start).getDate()), [30, 31, 1]);
});
t("UNTIL as a date on the day the clocks go forward stops at midnight", () => {
  // Sunday March 14 2027 has 23 hours in Denver: nothing from the Monday after it.
  const ev = C.parseEvents(ics(["UID:u", "SUMMARY:Early", "DTSTART;TZID=America/Denver:20270312T003000", "RRULE:FREQ=DAILY;UNTIL=20270314"]));
  assert.deepStrictEqual(C.eventsBetween(ev, local(2027, 3, 11, 0, 0), local(2027, 3, 18, 0, 0)).map(e => new Date(e.start).getDate()), [12, 13, 14]);
});
t("a repeat that starts in the hour the clocks skip keeps its clock time afterwards", () => {
  // 2:30 AM doesn't exist on March 14 2027 in Denver, so that one is at 3:30 AM (RFC 5545, 3.3.5); the rest stay at 2:30 AM.
  const ev = C.parseEvents(ics(["UID:g", "SUMMARY:Night", "DTSTART;TZID=America/Denver:20270314T023000", "RRULE:FREQ=DAILY;COUNT=3"]));
  assert.deepStrictEqual(C.eventsBetween(ev, local(2027, 3, 13, 0, 0), local(2027, 3, 18, 0, 0)).map(e => new Date(e.start).toTimeString().slice(0, 5)), ["03:30", "02:30", "02:30"]);
});
t("an EXDATE written as a date skips that day's occurrence of a timed repeat", () => {
  // RFC 5545 asks for the same kind of value as DTSTART, but some calendars write a date; it still means that day.
  const days = (exdate) => C.eventsBetween(C.parseEvents(ics(["UID:x", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20270312T090000", "RRULE:FREQ=DAILY;COUNT=4", exdate])),
    local(2027, 3, 11, 0, 0), local(2027, 3, 20, 0, 0)).map(e => new Date(e.start).getDate());
  assert.deepStrictEqual(days("EXDATE;VALUE=DATE:20270313"), [12, 14, 15], "VALUE=DATE; the skipped one still counts toward COUNT");
  assert.deepStrictEqual(days("EXDATE:20270313"), [12, 14, 15], "a bare date");
  assert.deepStrictEqual(days("EXDATE;VALUE=DATE:20270314,20270315"), [12, 13], "two dates, one of them the day the clocks go forward");
  assert.deepStrictEqual(days("EXDATE;TZID=America/Denver:20270313T090000"), [12, 14, 15], "a date and time, as before");
  assert.deepStrictEqual(days("EXDATE;TZID=America/Denver:20270313T100000"), [12, 13, 14, 15], "a time that isn't an occurrence skips nothing");
});
t("the start counts as the first occurrence even when it isn't on a BYDAY day", () => {
  // RFC 5545, 3.3.10: "The DTSTART property value always counts as the first occurrence."
  const ev = C.parseEvents(ics(["UID:s", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20270104T090000", "RRULE:FREQ=WEEKLY;BYDAY=TU,TH;COUNT=3"]));   // a Monday
  assert.deepStrictEqual(C.eventsBetween(ev, local(2027, 1, 1, 0, 0), local(2027, 1, 31, 0, 0)).map(e => new Date(e.start).getDate()), [4, 5, 7]);
  const open = C.parseEvents(ics(["UID:s", "SUMMARY:Shift", "DTSTART;TZID=America/Denver:20270104T090000", "RRULE:FREQ=WEEKLY;BYDAY=TU,TH"]));
  assert.deepStrictEqual(C.eventsBetween(open, local(2027, 1, 1, 0, 0), local(2027, 1, 13, 0, 0)).map(e => new Date(e.start).getDate()), [4, 5, 7, 12], "without COUNT too");
});
console.log(n + " calendar checks passed");
