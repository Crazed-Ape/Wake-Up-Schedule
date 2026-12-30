// Run: node tests/test_dst.js   (from the project folder; it sets Denver's zone itself)
//
// The two nights a year the clocks change. In Denver they spring forward at 2:00 AM on
// Sunday March 14 2027 and fall back at 2:00 AM on Sunday November 7 2027. "8 hours of sleep"
// has to mean 8 real hours on those nights too, and every clock time shown has to be what the
// clock will read then.
process.env.TZ = "America/Denver";
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "../package/contents/code/timeline.js"), "utf8").replace(/^\.pragma library/m, "");
const names = [...src.matchAll(/^(?:function|var) (\w+)/gm)].map(m => m[1]);
const TL = new Function(src + "\nreturn {" + names.join(",") + "};")();
let n = 0; const t = (name, fn) => { fn(); n++; };

assert.strictEqual(new Date(2027, 2, 13, 12).getTimezoneOffset(), 420, "the zone is set to Denver");
const local = (y, mo, d, h, mi) => new Date(y, mo - 1, d, h, mi).getTime();
const H = 60, steps = TL.defaultSteps(), EVENT = 450;          // 7:30 AM; the alarm is 100 minutes before it (5:50 AM)
const plan = (nowMs, opts) => {
  const eventMs = TL.nextAt(nowMs, EVENT);
  const st = TL.statusAt(nowMs, eventMs, EVENT, steps, 8);
  return { st, h: TL.headline(st, EVENT, steps, 8, "Work", false, opts) };
};

t("spring forward: 8 hours of sleep means an earlier bedtime", () => {
  const { st, h } = plan(local(2027, 3, 13, 14, 0));            // Saturday 2:00 PM
  assert.strictEqual(st.untilEvent, 16 * H + 30, "real time to the event: an hour less than the clock says");
  assert.strictEqual(st.wallUntilEvent, 17 * H + 30);
  assert.strictEqual(st.bedClock, 20 * H + 50, "asleep by 8:50 PM for 8 real hours before 5:50 AM");
  assert.strictEqual(st.alarmClock, 5 * H + 50);
  assert.strictEqual(st.untilSleep, 6 * H + 50);
  assert.strictEqual(h.brief, "8:50 PM");
  assert.strictEqual(h.alarm, "5:50 AM");
  assert.strictEqual(st.clockChange, 60, "clocks go forward an hour tonight");
});
t("spring forward: the sleep left is real sleep", () => {
  const { st, h } = plan(local(2027, 3, 13, 23, 0));            // Saturday 11:00 PM
  assert.strictEqual(st.phase, "late");
  assert.strictEqual(st.sleepIfNow, 5 * H + 50, "11 PM to 5:50 AM is 5h 50m tonight, not 6h 50m");
  assert.strictEqual(h.brief, "5h 50m");
  assert.strictEqual(h.hours, 5, "coloured for 5 hours");
});
t("spring forward: after the change", () => {
  const { st } = plan(local(2027, 3, 14, 3, 30));               // Sunday 3:30 AM, just after the jump
  assert.strictEqual(st.sleepIfNow, 2 * H + 20);
  assert.strictEqual(st.clockChange, 0, "the change is behind us");
});
t("fall back: 8 hours of sleep means a later bedtime", () => {
  const { st, h } = plan(local(2027, 11, 6, 14, 0));            // Saturday 2:00 PM
  assert.strictEqual(st.untilEvent, 18 * H + 30);
  assert.strictEqual(st.bedClock, 22 * H + 50, "asleep by 10:50 PM");
  assert.strictEqual(h.brief, "10:50 PM");
  assert.strictEqual(st.clockChange, -60, "clocks go back an hour tonight");
});
t("fall back: the sleep left is real sleep", () => {
  const { st } = plan(local(2027, 11, 6, 22, 30));              // Saturday 10:30 PM
  assert.strictEqual(st.phase, "plan", "with the extra hour, 10:30 PM is still before bedtime");
  const late = plan(local(2027, 11, 6, 23, 30)).st;
  assert.strictEqual(late.phase, "late");
  assert.strictEqual(late.sleepIfNow, 7 * H + 20, "11:30 PM to 5:50 AM is 7h 20m tonight");
});
t("fall back: the repeated hour is told apart by the real moment", () => {
  const first = local(2027, 11, 7, 1, 30);                      // 1:30 AM, still daylight time
  const second = first + 60 * 60000;                            // the clock reads 1:30 AM again
  assert.strictEqual(TL.clockAt(second), 90);
  assert.strictEqual(plan(first).st.sleepIfNow, 5 * H + 20);
  assert.strictEqual(plan(second).st.sleepIfNow, 4 * H + 20);
});
t("steps after the change keep their clock times", () => {
  const nowMs = local(2027, 3, 13, 14, 0), eventMs = TL.nextAt(nowMs, EVENT);
  assert.deepStrictEqual(steps.map(s => TL.clockBefore(eventMs, s.before)), [350, 380, 410, 420]);
});
t("which night it is comes from the clock, not real minutes", () => {
  const nowMs = local(2027, 3, 13, 23, 30), eventMs = TL.nextAt(nowMs, EVENT);
  const st = TL.statusAt(nowMs, eventMs, EVENT, steps, 8);
  const today = Math.floor((nowMs - new Date(nowMs).getTimezoneOffset() * 60000) / 86400000);
  const night = TL.nightOff([0], null, today, 6, TL.clockAt(nowMs), st.wallUntilEvent);
  assert.strictEqual(night.weekday, 0, "the event is on Sunday");
  assert.strictEqual(night.off, true, "Sunday is a night off");
});
t("reminders name the real bedtime", () => {
  const nowMs = local(2027, 3, 13, 20, 20), eventMs = TL.nextAt(nowMs, EVENT);   // 30 minutes before 8:50 PM
  const st = TL.statusAt(nowMs, eventMs, EVENT, steps, 8);
  const due = TL.noticesDue(st, steps, 8, "Work", 1, { soon: 30, bedtime: true, repeat: 0, steps: false }, {}, false, EVENT);
  assert.deepStrictEqual(due.map(x => x.title), ["Sleep soon"]);
  assert(due[0].body.startsWith("Bedtime is 8:50 PM, in 30m."), due[0].body);
});
t("an ordinary night: the same answers as before, minute by minute", () => {
  const day = local(2027, 6, 9, 0, 0);
  for (let m = 0; m < 1440; m += 7) {
    const nowMs = day + m * 60000, eventMs = TL.nextAt(nowMs, EVENT);
    const a = TL.statusAt(nowMs, eventMs, EVENT, steps, 8), b = TL.status(m, EVENT, steps, 8);
    for (const k of Object.keys(b)) assert.strictEqual(a[k], b[k], k + " at minute " + m);
    assert.strictEqual(a.bedClock, TL.clockOf(EVENT, steps[0].before + 8 * 60));
    assert.strictEqual(a.clockChange, 0);
    assert.deepStrictEqual(TL.headline(a, EVENT, steps, 8, "Work", false), TL.headline(b, EVENT, steps, 8, "Work", false));
  }
});
t("an event after midnight on an ordinary night", () => {
  const nowMs = local(2027, 6, 9, 15, 0), ev = 30;                // 3 PM, event at 12:30 AM
  const st = TL.statusAt(nowMs, TL.nextAt(nowMs, ev), ev, steps, 8);
  assert.strictEqual(st.untilEvent, 9 * H + 30);
  assert.strictEqual(st.eventIsToday, false);
  assert.strictEqual(st.alarmClock, 22 * H + 50, "alarm 10:50 PM the day before");
});
t("an event in the hour the clocks jump over", () => {
  const nowMs = local(2027, 3, 13, 20, 0), ev = 150, st = TL.statusAt(nowMs, TL.nextAt(nowMs, ev), ev, steps, 8);   // 2:30 AM never comes
  assert.strictEqual(st.eventSkipped, true); assert.strictEqual(st.eventClock, 210);
  assert.deepStrictEqual(TL.clockNotes(st, ev, false), ["Clocks go forward an hour tonight.", "They jump over 2:30 AM, so this counts to 3:30 AM."]);
  const later = local(2027, 3, 14, 3, 10), s2 = TL.statusAt(later, TL.nextAt(later, ev), ev, steps, 8);
  assert.strictEqual(s2.untilEvent, 20); assert.strictEqual(s2.eventIsToday, true, "still this morning's"); assert.strictEqual(s2.wallUntilEvent, 20);
});
t("an alarm in the hour that comes twice", () => {
  const nowMs = local(2027, 11, 6, 20, 0), at = (ev, before) => { const s = [{ label: "a", before }]; return TL.statusAt(nowMs, TL.nextAt(nowMs, ev), ev, s, 4); };
  const second = at(EVENT, 370);                                 // 7:30 less 6h 10m: 1:20 AM, after the change
  assert.strictEqual(second.alarmClock, 80); assert.strictEqual(second.alarmRepeat, 2);
  assert.deepStrictEqual(TL.clockNotes(second, EVENT, false), ["Clocks go back an hour tonight.", "1:20 AM comes twice: the alarm is the second, after the clocks go back."]);
  const first = at(EVENT, 430);
  assert.strictEqual(first.alarmClock, 80); assert.strictEqual(first.alarmRepeat, 1);
  assert(TL.clockNotes(first, EVENT, true)[1].startsWith("01:20 comes twice: the alarm is the first, before"));
  assert.strictEqual(at(EVENT, 300).alarmRepeat, 0, "2:30 AM comes once"); assert.strictEqual(at(EVENT, 490).alarmRepeat, 0, "12:20 AM too");
});
t("no notes on an ordinary night, or without a real moment", () => {
  const nowMs = local(2027, 6, 9, 20, 0);
  assert.deepStrictEqual(TL.clockNotes(TL.statusAt(nowMs, TL.nextAt(nowMs, EVENT), EVENT, steps, 8), EVENT, false), []);
  assert.deepStrictEqual(TL.clockNotes(TL.status(1200, EVENT, steps, 8), EVENT, false), []);
});
t("a step set to a clock time lands on it, across the change too", () => {
  for (const [y, mo, d, gone] of [[2027, 3, 14, [120, 180]], [2027, 11, 7, null], [2027, 6, 10, null]]) {
    const nowMs = local(y, mo, d, 0, 0) - 4 * 3600000, eventMs = TL.nextAt(nowMs, EVENT);
    for (let want = 0; want < EVENT; want += 5) {
      if (gone && want >= gone[0] && want < gone[1]) continue;    // that hour doesn't exist
      assert.strictEqual(TL.clockBefore(eventMs, TL.realBefore(eventMs, EVENT - want)), want, [y, mo, d, want].join(" "));
    }
  }
});
console.log(n + " daylight-saving checks passed");
