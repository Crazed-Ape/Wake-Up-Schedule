// Run: node tests/test_timeline.js   (from the project folder)
const fs = require("fs"), path = require("path"), assert = require("assert");
const src = fs.readFileSync(path.join(__dirname, "../package/contents/code/timeline.js"), "utf8").replace(/^\.pragma library/m, "");
const names = [...src.matchAll(/^(?:function|var) (\w+)/gm)].map(m => m[1]);
const TL = new Function(src + "\nreturn {" + names.join(",") + "};")();
let n = 0; const t = (name, fn) => { fn(); n++; };
const ok = s => { for (let i = 0; i < s.length; i++) { const nx = i < s.length - 1 ? s[i + 1].before : 0; assert(s[i].before - nx >= TL.MIN_GAP, "gap " + JSON.stringify(s)); } assert(s[0].before <= TL.MAX_LEAD); };
const D = TL.defaultSteps;

t("the sleep colours read on the panel's own glow", () => {
  // WCAG contrast. The worst place the words can sit: the brightest of the glow, over the panel, over each card colour.
  const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), over = (a, b, t) => a.map((v, i) => v * t + b[i] * (1 - t));
  const hsl = (h, s, l) => { const m = s / 100 * Math.min(l / 100, 1 - l / 100); return [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return l / 100 - m * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }); };
  for (let h = 1; h <= 8; h++) for (const p of TL.PALETTE) {
    const look = TL.sleepLook(h), side = look.left || look.right;
    const panel = over(hex("#0d0d15"), hsl(p.h, p.s - 9, p.l - 25), 0.78), back = over(look.border.slice(0, 3).map(v => v / 255), panel, side.a);
    assert(ratio(hex(look.color), back) >= 4.5, h + "h on " + p.name + ": " + ratio(hex(look.color), back).toFixed(2));
  }
});
t("clock format", () => {
  assert.deepStrictEqual(TL.fmtClock(450), { text: "7:30", period: "AM" });
  assert.deepStrictEqual(TL.fmtClock(0), { text: "12:00", period: "AM" });
  assert.deepStrictEqual(TL.fmtClock(13 * 60 + 5), { text: "1:05", period: "PM" });
  assert.deepStrictEqual(TL.fmtClock(13 * 60 + 5, true), { text: "13:05", period: "" });
  assert.strictEqual(TL.clockOf(450, 100), 350);
  assert.strictEqual(TL.clockOf(30, 100), 1370);
});
t("durations", () => { assert.strictEqual(TL.fmtDuration(100), "1h 40m"); assert.strictEqual(TL.fmtDuration(120), "2h"); assert.strictEqual(TL.fmtDuration(5), "5m"); assert.strictEqual(TL.fmtDuration(0), "0m"); });
t("parse", () => {
  assert.strictEqual(TL.parseClock("6:10pm"), 18 * 60 + 10);
  assert.strictEqual(TL.parseClock("6p"), 1080);
  assert.strictEqual(TL.parseClock("12am"), 0);
  assert.strictEqual(TL.parseClock("12:30 PM"), 750);
  assert.strictEqual(TL.parseClock("18:10"), 1090);
  assert.strictEqual(TL.parseClock("0610"), 370);
  assert.strictEqual(TL.parseClock("610", 360), 370);
  assert.strictEqual(TL.parseClock("6:10", 19 * 60), 1090);   // nearer to 7 PM
  assert.strictEqual(TL.parseClock("6:10", 5 * 60), 370);     // nearer to 5 AM
  assert.strictEqual(TL.parseClock("12:15", 23 * 60 + 50), 15); // 12:15 AM is nearer to 11:50 PM
  assert.strictEqual(TL.parseClock("6.10", 300), 370);
  // As people write them.
  for (const [typed, min] of [["6 p.m.", 1080], ["5:50 a.m.", 350], ["5:50 A.M.", 350], ["6 p.m", 1080], ["6.30 p.m.", 1110], ["10:30 p. m.", 1350],
    ["noon", 720], ["Midday", 720], ["12 noon", 720], ["midnight", 0], ["12 Midnight", 0], ["18h30", 1110], ["12 a.m.", 0], ["6h30 pm", 1110]])
    assert.strictEqual(TL.parseClock(typed, 0), min, typed);
  assert.strictEqual(TL.parseClock("6h30", 5 * 60), 390); assert.strictEqual(TL.parseClock("6h30", 19 * 60), 1110); assert.strictEqual(TL.parseClock("6h", 300), 360);
  for (const bad of ["", "abc", "25:00", "6:75", "13pm", "0am", "1:2", "12345", "h30", "6h3", "6 p.m.m", "noonish", "11 noon", "p.m.", "6:", ".", "6..30", "13 p.m."]) assert.strictEqual(TL.parseClock(bad, 0), -1, bad);
});
t("normalize", () => {
  ok(TL.normalize(D()));
  assert.deepStrictEqual(TL.normalize(D()), D());
  const messy = TL.normalize([{ label: "a", before: 5 }, { label: "b", before: 5 }, { label: "c", before: 9999 }, { label: "d", before: -3 }, { label: "x", before: "nope" }]);
  ok(messy); assert.strictEqual(messy.length, 4); assert.strictEqual(messy[0].before, 720);
  assert.deepStrictEqual(TL.normalize([]), D());
  assert.deepStrictEqual(TL.parseSteps("not json"), D());
  assert.deepStrictEqual(TL.parseSteps("{}"), D());
});
t("move, ripple on", () => {
  const r = TL.moveStep(D(), 2, 50, true);   // shower 10 min earlier
  assert.deepStrictEqual(r.steps.map(s => s.before), [110, 80, 50, 30]); assert(!r.clamped); ok(r.steps);
  const c = TL.moveStep(D(), 2, 5, true);    // can't pass "out of house"
  assert.deepStrictEqual(c.steps.map(s => s.before), [91, 61, 31, 30]); assert(c.clamped);
  const far = TL.moveStep(D(), 3, 9999, true);
  assert.strictEqual(far.steps[0].before, 720); ok(far.steps); assert(far.clamped);
});
t("move, ripple off", () => {
  const r = TL.moveStep(D(), 2, 50, false);
  assert.deepStrictEqual(r.steps.map(s => s.before), [100, 70, 50, 30]);
  const c = TL.moveStep(D(), 2, 500, false);
  assert.deepStrictEqual(c.steps.map(s => s.before), [100, 70, 69, 30]); assert(c.clamped);
  const a = TL.moveStep(D(), 0, 9999, false);
  assert.strictEqual(a.steps[0].before, 720);
  const a2 = TL.moveStep(D(), 0, 1, false);
  assert.strictEqual(a2.steps[0].before, 71);
});
t("move never mutates its input", () => { const d = D(); TL.moveStep(d, 1, 300, true); assert.deepStrictEqual(d, D()); });
t("add and remove", () => {
  const a = TL.addStep(D());
  assert.strictEqual(a.steps.length, 5); ok(a.steps);
  assert.strictEqual(a.index, 1); assert.strictEqual(a.steps[1].before, 85); // widest gaps tie at 30: first one wins
  const tight = [{ label: "a", before: 3 }, { label: "b", before: 2 }, { label: "c", before: 1 }];
  assert.strictEqual(TL.addStep(tight), null); assert(!TL.canAddStep(tight));
  const two = TL.addStep([{ label: "a", before: 2 }]);
  assert.deepStrictEqual(two.steps.map(s => s.before), [2, 1]);
  assert.strictEqual(TL.removeStep(D(), 0).length, 4);       // the alarm stays
  assert.deepStrictEqual(TL.removeStep(D(), 2).map(s => s.before), [100, 70, 30]);
  assert.strictEqual(TL.gapAfter(D(), 3), 30); assert.strictEqual(TL.gapAfter(D(), 0), 30);
});
t("random moves keep the rules", () => {
  let s = D(), seed = 7; const rnd = k => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % k;
  for (let i = 0; i < 4000; i++) {
    const op = rnd(10);
    if (op === 0) { const a = TL.addStep(s); if (a) s = a.steps; }
    else if (op === 1 && s.length > 1) s = TL.removeStep(s, 1 + rnd(s.length - 1));
    else s = TL.moveStep(s, rnd(s.length), rnd(900) - 50, rnd(2) === 0).steps;
    ok(s); assert.deepStrictEqual(TL.normalize(s), s);
  }
});
t("status", () => {
  const E = 450, S = D(); // event 7:30, alarm 5:50, bedtime for 8h = 9:50 PM
  let st = TL.status(14 * 60, E, S, 8);            // 2 PM
  assert.strictEqual(st.phase, "plan"); assert.strictEqual(st.untilSleep, 7 * 60 + 50); assert(!st.eventIsToday);
  st = TL.status(23 * 60, E, S, 8);                // 11 PM
  assert.strictEqual(st.phase, "late"); assert.strictEqual(st.sleepIfNow, 6 * 60 + 50);
  st = TL.status(21 * 60 + 50, E, S, 8);           // exactly bedtime
  assert.strictEqual(st.phase, "late"); assert.strictEqual(st.sleepIfNow, 480);
  st = TL.status(5 * 60 + 50, E, S, 8);            // alarm rings
  assert.strictEqual(st.phase, "routine"); assert.strictEqual(st.nextIndex, 1); assert.strictEqual(st.untilNext, 30); assert.strictEqual(st.nowSlot, 0); assert(st.eventIsToday);
  st = TL.status(7 * 60 + 10, E, S, 8);            // after leaving the house
  assert.strictEqual(st.nextIndex, 4); assert.strictEqual(st.untilNext, 20); assert.strictEqual(st.nowSlot, 3);
  st = TL.status(450, E, S, 8);                    // the event starts: next one is tomorrow
  assert.strictEqual(st.untilEvent, 1440); assert.strictEqual(st.phase, "plan");
  st = TL.status(1 * 60, 30, S, 8);                // event 12:30 AM, now 1 AM
  assert.strictEqual(st.untilEvent, 1410); assert(!st.eventIsToday);
});
t("headline", () => {
  const E = 450, S = D(), H = (now, o) => TL.headline(TL.status(now, E, S, 8), E, S, 8, "Work", false, o);
  assert.strictEqual(H(840).full, "Sleep 9:50 PM"); assert.strictEqual(H(840).brief, "9:50 PM"); assert.strictEqual(H(840).tone, "calm");
  assert.strictEqual(H(840, { countdown: true }).full, "Sleep in 7h 50m"); assert.strictEqual(H(840, { countdown: true }).brief, "7h 50m");
  const late = H(1380);
  assert.strictEqual(late.full, "6h 50m of sleep"); assert.strictEqual(late.brief, "6h 50m"); assert.strictEqual(late.hours, 6); assert.strictEqual(late.tone, "sleep");
  const lateBed = H(1380, { bedtimeOnly: true, countdown: true });
  assert.strictEqual(lateBed.brief, "9:50 PM"); assert.strictEqual(lateBed.tone, "sleep"); assert.strictEqual(lateBed.hours, 6);
  assert.strictEqual(H(430).full, "Work in 20m"); assert.strictEqual(H(430).brief, "20m");
  assert.strictEqual(H(355).full, "Out of Bed in 25m");
  assert.strictEqual(H(355, { bedtimeOnly: true }).brief, "9:50 PM"); assert.strictEqual(H(355, { bedtimeOnly: true }).tone, "calm");
  assert.strictEqual(TL.fmtClockShort(1310, true), "21:50"); assert.strictEqual(TL.fmtClockShort(0), "12:00 AM");
  assert.strictEqual(TL.sleepLook(0).color, TL.SLEEP_LOOK[1].color); assert.strictEqual(TL.sleepLook(12).color, TL.SLEEP_LOOK[8].color);
});
t("colours and recents", () => {
  assert.deepStrictEqual(TL.parseColors("oops"), []);
  assert.deepStrictEqual(TL.parseColors('[{"h":400,"s":2,"l":90},{"h":"x"}]'), [{ h: 359, s: 8, l: 48 }, { h: 0, s: 8, l: 24 }]);
  assert.strictEqual(TL.parseColors(JSON.stringify(new Array(30).fill({ h: 1, s: 50, l: 30 }))).length, TL.MAX_CUSTOM_COLORS);
  assert.strictEqual(TL.colorAt(0, []).name, "red"); assert.strictEqual(TL.colorAt(6, [{ h: 9, s: 9, l: 30 }]).h, 9);
  assert.strictEqual(TL.colorAt(7, []).name, "blue"); assert.strictEqual(TL.colorAt(-1, []).name, "blue");
  assert.deepStrictEqual(TL.pushRecent([450, 300], 300), [300, 450]);
  assert.deepStrictEqual(TL.pushRecent([1, 2, 3, 4, 5], 6), [6, 1, 2, 3, 4]);
  assert.deepStrictEqual(TL.parseRecent("[450, 9999, -1, \"300\", null]"), [450, 300, 0]);
});
t("schedules", () => {
  const d = TL.defaultSchedule();
  assert.deepStrictEqual(TL.cleanSchedule(d), d);
  assert.deepStrictEqual(TL.cleanSchedule({}), d);
  const messy = TL.cleanSchedule({ title: 5, eventMin: 1500, sleepHours: 99, steps: "x", color: -3, days: [1, 1, 9, "2", 2.5] });
  assert.strictEqual(messy.title, "5"); assert.strictEqual(messy.eventMin, 60); assert.strictEqual(messy.sleepHours, 8);
  assert.deepStrictEqual(messy.steps, D()); assert.strictEqual(messy.color, TL.DEFAULT_PALETTE); assert.deepStrictEqual(messy.days, [1, 2]);
  assert.deepStrictEqual(TL.parseSchedules("nope"), []); assert.deepStrictEqual(TL.parseSchedules("{}"), []);
  assert.strictEqual(TL.parseSchedules(JSON.stringify(new Array(40).fill(d))).length, TL.MAX_SCHEDULES);
  let list = [d, TL.cleanSchedule({ title: "Late" })];
  list = TL.toggleDay(list, 0, 1); list = TL.toggleDay(list, 1, 1);          // Monday moves from the first to the second
  assert.deepStrictEqual(list.map(s => s.days), [[], [1]]);
  list = TL.toggleDay(list, 1, 1); assert.deepStrictEqual(list.map(s => s.days), [[], []]);  // and off again
  list = TL.toggleDay(TL.toggleDay(list, 0, 5), 0, 2);
  assert.deepStrictEqual(list[0].days, [2, 5]);
  assert.strictEqual(TL.scheduleForDay(list, 5), 0); assert.strictEqual(TL.scheduleForDay(list, 3), -1);
  assert.strictEqual(TL.planningDay(0, 600), 0); assert.strictEqual(TL.planningDay(0, 720), 1); assert.strictEqual(TL.planningDay(6, 1300), 0);
  assert.strictEqual(TL.freshTitle([{ title: "Work" }], "Work"), "Work 2");
  assert.strictEqual(TL.freshTitle([{ title: "Work" }, { title: "Work 2" }], "Work 2"), "Work 3");
  assert.deepStrictEqual(TL.stepPair(0), [30, 15]); assert.deepStrictEqual(TL.stepPair(3), [5, 1]); assert.deepStrictEqual(TL.stepPair(99), [5, 1]); assert.deepStrictEqual(TL.stepPair("x"), [30, 15]);
});
t("panel facts and live sleep", () => {
  const E = 450, S = D(), st = now => TL.status(now, E, S, 8), H = now => TL.headline(st(now), E, S, 8, "Work", false, {});
  let h = H(840);   // 2 PM
  assert.deepStrictEqual([h.bed, h.alarm, h.event, h.second, h.sleepNow, h.stage], ["9:50 PM", "5:50 AM", "7:30 AM", "in 7h 50m", "15h 50m", 0]);
  h = H(1380);      // 11 PM
  assert.deepStrictEqual([h.second, h.sleepNow, h.stage], ["alarm 5:50 AM", "6h 50m", 1]);
  h = H(390);       // 6:30 AM
  assert.deepStrictEqual([h.second, h.sleepNow, h.stage], ["Out of Shower", "", 2]);
  assert.strictEqual(TL.showLiveSleep(0, st(1380)), false);
  assert.strictEqual(TL.showLiveSleep(1, st(1380)), true);              // 6h 50m on offer
  assert.strictEqual(TL.showLiveSleep(1, st(21 * 60 + 50)), false);     // exactly 8h on offer: still the plan
  assert.strictEqual(TL.showLiveSleep(1, st(21 * 60 + 51)), true);
  assert.strictEqual(TL.showLiveSleep(1, st(840)), false);
  const six = now => TL.status(now, E, S, 6);                           // aiming for 6h: bedtime 11:50 PM
  assert.strictEqual(TL.showLiveSleep(1, six(1380)), true);             // under 8h, bedtime not passed
  assert.strictEqual(TL.showLiveSleep(2, six(1380)), false);            // mode 2 waits for the bedtime
  assert.strictEqual(TL.showLiveSleep(2, six(1435)), true);
  assert.strictEqual(TL.showLiveSleep(1, st(390)), false); assert.strictEqual(TL.showLiveSleep(2, st(390)), false);  // never after the alarm
  assert.strictEqual(st(390).untilAlarm, 0); assert.strictEqual(st(1380).untilAlarm, 410);
});
t("nights off", () => {
  // Sunday 2 PM, event 7:30 AM: the event is Monday, one day ahead (day 101).
  let n = TL.nightOff([], null, 100, 0, 840, TL.mod(450 - 840));
  assert.deepStrictEqual(n, { off: false, byDefault: false, day: 101, weekday: 1 });
  n = TL.nightOff([1], null, 100, 0, 840, TL.mod(450 - 840));          // Mondays are always off
  assert.strictEqual(n.off, true); assert.strictEqual(n.byDefault, true);
  const flip = TL.flipNight(n);                                         // but this Monday is on
  assert.deepStrictEqual(flip, { day: 101, off: false });
  assert.strictEqual(TL.nightOff([1], flip, 100, 0, 840, TL.mod(450 - 840)).off, false);
  assert.strictEqual(TL.flipNight(TL.nightOff([1], flip, 100, 0, 840, TL.mod(450 - 840))), null);   // flipping back leaves nothing behind
  // One-off switch on a normal night; it stops applying once that event is past.
  const one = TL.flipNight(TL.nightOff([], null, 100, 0, 840, TL.mod(450 - 840)));
  assert.deepStrictEqual(one, { day: 101, off: true });
  assert.strictEqual(TL.nightOff([], one, 101, 1, 300, TL.mod(450 - 300)).off, true);    // Monday 5 AM: still that event
  assert.strictEqual(TL.nightOff([], one, 101, 1, 460, TL.mod(450 - 460)).off, false);   // Monday 7:40 AM: next event is Tuesday
  // Same-day event: Monday 1 AM, event 7:30 AM is today.
  assert.deepStrictEqual(TL.eventDay(101, 1, 60, 390), { number: 101, weekday: 1, offset: 0 });
  assert.deepStrictEqual(TL.parseOverride('{"day":5,"off":1}'), { day: 5, off: true }); assert.strictEqual(TL.parseOverride("x"), null); assert.strictEqual(TL.parseOverride(""), null);
  assert.deepStrictEqual(TL.parseDays("[3,1,1,9]"), [1, 3]); assert.deepStrictEqual(TL.parseDays(""), []);
  const h = TL.offHeadline(450, "Work", 1, false, 8);
  assert.strictEqual(h.full, "Night off"); assert.strictEqual(h.tone, "off"); assert(h.long.includes("Monday 7:30 AM"));
});

t("desktop reminders", () => {
  const steps = D(), ev = 450, o = { soon: 30, bedtime: true, repeat: 15, steps: true };
  // default steps: alarm 100 before, bedtime 8h before that: 9:50 PM for a 7:30 AM event
  const at = (h, m, fired) => TL.noticesDue(TL.status(h * 60 + m, ev, steps, 8), steps, 8, "Work", 999, o, fired, false, ev);
  assert.deepStrictEqual(at(21, 20).map(x => x.title), ["Sleep soon"]);
  assert.deepStrictEqual(at(21, 21).map(x => x.title), ["Sleep soon"], "still in its 2-minute window");
  assert.deepStrictEqual(at(21, 22), [], "window over");
  assert.deepStrictEqual(at(21, 50).map(x => [x.title, x.urgent]), [["Bedtime", true]]);
  assert.deepStrictEqual(at(22, 5).map(x => x.title), ["Past bedtime"]);
  assert.deepStrictEqual(at(22, 6).map(x => x.title), ["Past bedtime"]);
  assert.deepStrictEqual(at(22, 8), []);
  const fired = {}; at(22, 5).forEach(x => fired[x.key] = true);
  assert.deepStrictEqual(at(22, 6, fired), [], "sent once");
  assert.deepStrictEqual(at(22, 20).map(x => x.title), ["Past bedtime"], "every 15 minutes");
  assert.strictEqual(at(6, 20).length, 1, "a morning step");
  assert(at(6, 20)[0].body.includes("Work in"));
  assert.deepStrictEqual(TL.noticesDue(TL.status(21 * 60 + 20, ev, steps, 8), steps, 8, "Work", 999, { soon: 0, bedtime: false, repeat: 0, steps: false }, {}, false, ev), [], "all off: none");
  assert.deepStrictEqual(TL.noticesDue(TL.status(22 * 60 + 5, ev, steps, 8), steps, 8, "Work", 999, { soon: 30, bedtime: true, repeat: 0, steps: false }, {}, false, ev), [], "repeat off");
});
t("panel alert", () => {
  const steps = D(), ev = 450, st = (h, m) => TL.status(h * 60 + m, ev, steps, 8);
  assert.strictEqual(TL.alertNow(st(21, 0), 0, true, steps.length), false);
  assert.strictEqual(TL.alertNow(st(21, 30), 30, true, steps.length), true, "30 minutes ahead");
  assert.strictEqual(TL.alertNow(st(23, 0), 0, false, steps.length), true, "past bedtime");
  assert.strictEqual(TL.alertNow(st(7, 10), 0, true, steps.length), true, "only the event left");
  assert.strictEqual(TL.alertNow(st(7, 10), 0, false, steps.length), false, "morning alert off");
  assert.strictEqual(TL.alertNow(st(6, 0), 0, true, steps.length), false, "steps still ahead");
});
t("schedules by calendar word", () => {
  const map = TL.parseScheduleMap("Shift = Work\n dentist=Appointment ; junk ; =x");
  assert.deepStrictEqual(map, [{ word: "shift", title: "Work" }, { word: "dentist", title: "Appointment" }]);
  const list = [{ title: "Day off" }, { title: "work" }];
  assert.strictEqual(TL.scheduleForEvent(map, list, "Shift front end"), 1);
  assert.strictEqual(TL.scheduleForEvent(map, list, "Dentist"), -1, "no schedule by that name");
  assert.strictEqual(TL.scheduleForEvent(map, list, "Gym"), -1);
});
t("your own time, this once", () => {
  const now = new Date(2026, 10, 28, 9, 30).getTime(), H = 3600000;
  assert.strictEqual(TL.nextAt(now, 720) - now, 2.5 * H, "noon today");
  assert.strictEqual(TL.nextAt(now, 560) - now, 23 * H + 50 * 60000, "already passed today: tomorrow");
  assert.strictEqual(TL.nextAt(now, 570) - now, 24 * H, "this very minute counts as passed");
  const own = { at: TL.nextAt(now, 720), min: 720 };
  assert.deepStrictEqual(TL.liveOwnTime(own, now), own);
  assert.strictEqual(TL.liveOwnTime(own, own.at), null, "gone once it starts");
  assert.strictEqual(TL.liveOwnTime(own, own.at + 86400000 - 60000), null, "never comes back the next day");
  assert.strictEqual(TL.liveOwnTime({ at: now + 3 * 86400000, min: 1 }, now), null, "too far ahead (a clock change): dropped");
  assert.strictEqual(TL.liveOwnTime(null, now), null);
  assert.deepStrictEqual(TL.parseOwnTime(JSON.stringify(own)), own);
  assert.strictEqual(TL.parseOwnTime("x"), null); assert.strictEqual(TL.parseOwnTime(""), null); assert.strictEqual(TL.parseOwnTime('{"at":"a","min":1}'), null);
  assert.deepStrictEqual(TL.ownTimeVsCalendar(own, { at: own.at - H }), { first: true, after: false }, "calendar event first: skipped");
  assert.deepStrictEqual(TL.ownTimeVsCalendar(own, { at: own.at + H }), { first: false, after: true });
  assert.deepStrictEqual(TL.ownTimeVsCalendar(own, null), { first: false, after: false });
});
t("backgrounds", () => {
  const ids = TL.BACKGROUNDS.map(b => b.id);
  assert.strictEqual(new Set(ids).size, ids.length, "each background once");
  for (const b of TL.BACKGROUNDS) {
    assert(b.name && b.blurb, b.id + " has a name and a blurb");
    assert(fs.existsSync(path.join(__dirname, "../shaders", b.id + ".frag")), b.id + " has its shader");
    assert(fs.existsSync(path.join(__dirname, "../package/contents/shaders", b.id + ".frag.qsb")), b.id + " is compiled");
    assert.strictEqual(TL.cleanBackground(b.id), b.id);
  }
  assert.strictEqual(TL.cleanBackground("lava"), "lava");
  assert.strictEqual(TL.cleanBackground("nope"), "stars", "unknown falls back to the stars");
  assert.strictEqual(TL.BACKGROUNDS.length, 23);
  assert.strictEqual(TL.flowSpeed(0), 0);
  assert.strictEqual(TL.flowSpeed(100), TL.FLOW_TOP_SPEED);
  assert.strictEqual(TL.flowSpeed(-100), -TL.FLOW_TOP_SPEED, "-100 is just as fast, the other way");
  assert.strictEqual(TL.flowSpeed(500), TL.FLOW_TOP_SPEED, "held to the limit");
  assert(TL.flowSpeed(20) > 0 && TL.flowSpeed(20) < TL.FLOW_TOP_SPEED * 0.1, "gentle near the middle");
  const near = (a, b) => assert(Math.abs(a - b) < 1e-9, a + " vs " + b);
  let h = TL.flowHeading(0); near(h.x, 0); near(h.y, 1);          // 0 degrees: positive flow goes straight down
  h = TL.flowHeading(90); near(h.x, -1); near(h.y, 0);            // turning clockwise: down becomes left
  h = TL.flowHeading(180); near(h.x, 0); near(h.y, -1);
  assert.strictEqual(TL.motionRate(0), 0);
  assert.strictEqual(TL.motionRate(50), 1);
  assert(TL.motionRate(100) > 2.8 && TL.motionRate(100) < 2.9);
  assert.strictEqual(TL.cleanAngle(-90), 270);
  assert.strictEqual(TL.cleanAngle(360), 0);
  assert.strictEqual(TL.describeFlow(0, 45), "still");
  assert.strictEqual(TL.describeFlow(60, 0), "down");
  assert.strictEqual(TL.describeFlow(-60, 0), "up");
  assert.strictEqual(TL.describeFlow(60, 90), "left");
  assert.strictEqual(TL.describeFlow(-60, 90), "right");
  assert.strictEqual(TL.describeFlow(60, 135), "up and to the left");
});
console.log(n + " groups passed");
