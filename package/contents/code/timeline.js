.pragma library

// Wake-Up Schedule: all of the widget's time logic, with no UI in it.
//
// The model: an event at a clock time, and an ordered list of steps that lead
// up to it. Each step stores `before`, the minutes between it and the event.
// Step 0 is the alarm (the earliest step) and can't be removed.
//
// Rules the list always obeys (see normalize):
//   1. steps run from earliest to latest, MIN_GAP or more apart;
//   2. the last step is MIN_GAP or more before the event;
//   3. the alarm is at most MAX_LEAD before the event.
//
// Everything is in whole minutes. Clock times are minutes after midnight.

var DAY = 1440;
var MAX_LEAD = 720;
var MIN_GAP = 1;
var MIN_SLEEP = 1;
var MAX_SLEEP = 8;

var DEFAULT_EVENT = 450; // 7:30 AM
var DEFAULT_SLEEP = 8;
var DEFAULT_TITLE = "Pre-event Timeline";
var DEFAULT_EVENT_LABEL = "Start of Event";
var NEW_STEP_LABEL = "New Step";

function defaultSteps() {
    return [
        { label: "Set First Alarm", before: 100 },
        { label: "Out of Bed", before: 70 },
        { label: "Out of Shower", before: 40 },
        { label: "Out of House", before: 30 }
    ];
}

// The six title-bar colours, as hue, saturation and lightness.
var PALETTE = [
    { name: "red",    h: 358, s: 60, l: 39, dot: "#9e282b", ring: "#e05658" },
    { name: "orange", h: 24,  s: 62, l: 39, dot: "#a15726", ring: "#e07c46" },
    { name: "yellow", h: 48,  s: 62, l: 39, dot: "#a18826", ring: "#d4ae38" },
    { name: "green",  h: 142, s: 62, l: 39, dot: "#26a153", ring: "#40d878" },
    { name: "blue",   h: 232, s: 64, l: 39, dot: "#2434a4", ring: "#5a6ce2" },
    { name: "purple", h: 272, s: 62, l: 39, dot: "#6826a1", ring: "#9050d8" }
];
var DEFAULT_PALETTE = 4;

// Custom colours sit after the built-in ones: index PALETTE.length is the
// first custom colour. They're kept inside these limits because every other
// colour on the card is worked out from this one, and outside them the text
// stops being readable.
var COLOR_LIMITS = { h: [0, 359], s: [8, 85], l: [24, 48] };
var MAX_CUSTOM_COLORS = 12;

function cleanColor(c) {
    return {
        h: clamp(Math.round(Number(c && c.h) || 0), COLOR_LIMITS.h[0], COLOR_LIMITS.h[1]),
        s: clamp(Math.round(Number(c && c.s) || 0), COLOR_LIMITS.s[0], COLOR_LIMITS.s[1]),
        l: clamp(Math.round(Number(c && c.l) || 0), COLOR_LIMITS.l[0], COLOR_LIMITS.l[1])
    };
}
function parseColors(json) {
    try {
        var list = JSON.parse(json);
        return Array.isArray(list) ? list.slice(0, MAX_CUSTOM_COLORS).map(cleanColor) : [];
    } catch (e) { return []; }
}
// The colour at `index` across both lists, or the default when it's gone.
function colorAt(index, custom) {
    if (index >= 0 && index < PALETTE.length) return PALETTE[index];
    var c = custom[index - PALETTE.length];
    return c ? c : PALETTE[DEFAULT_PALETTE];
}

// ---------- the card's background ----------

// Each background is a shader in contents/shaders (built from shaders/ by tools/build_shaders.py).
var BACKGROUNDS = [
    { id: "stars",   name: "Night sky",    blurb: "Stars at three depths, a faint band of the galaxy, a few that shimmer" },
    { id: "galaxy",  name: "Galaxy goo",   blurb: "Glossy goo full of holographic glitter, oozing and folding like a nebula" },
    { id: "lava",    name: "Lava",         blurb: "Crust drifting on molten rock: glowing cracks, and bubbles that swell and pop" },
    { id: "soap",    name: "Soap film",    blurb: "The skin of a soap bubble: interference colours that drain and swirl" },
    { id: "ink",     name: "Ink in water", blurb: "Two inks billowing and curling through dark water" },
    { id: "opal",    name: "Black opal",   blurb: "Play-of-colour: each grain flashes and shifts hue as the stone tilts" },
    { id: "bismuth", name: "Bismuth",      blurb: "Stepped crystals with a rainbow oxide, under a light that circles overhead" },
    { id: "aurora",  name: "Aurora",       blurb: "Curtains of light rippling over a dark sky, with rays and brightenings running along them" },
    { id: "rain",    name: "Rainy window", blurb: "Rain on glass over a city's blurred lights; big drops slip down and leave trails" },
    { id: "ferro",   name: "Ferrofluid",   blurb: "Black magnetic liquid rising into spikes as a magnet moves beneath it" },
    { id: "pool",    name: "Pool light",   blurb: "Sunlight bent by ripples into a dancing net on the tiles below" },
    { id: "lamp",    name: "Lava lamp",    blurb: "Wax blobs rising, stretching and splitting in a glowing lamp" },
    { id: "crystal", name: "Liquid crystal", blurb: "A liquid crystal under a polarising microscope: colours split by dark brushes" },
    { id: "cymatics", name: "Cymatics",    blurb: "Sand on a vibrating plate, gathering where the plate stays still" },
    { id: "kaleido", name: "Kaleidoscope", blurb: "Glass chips tumbling in oil between three mirrors" },
    { id: "dunes",   name: "Dunes",        blurb: "Wind-rippled sand at dusk: long shadows, veils of blowing sand, a glint of grains" },
    { id: "silk",    name: "Silk",         blurb: "Shot silk stirring in a draught, changing colour where its folds turn away" },
    { id: "marble",  name: "Marble",       blurb: "Polished black marble with veins in your colour, and a reflection gliding over it" },
    { id: "maple",   name: "Flame maple",  blurb: "Dyed, lacquered curly maple: bands of light roll across the grain as it tilts" },
    { id: "agate",   name: "Agate",        blurb: "Banded agate slices with crystal hollows, lit from behind by a wandering lamp" },
    { id: "leaf",    name: "Backlit leaf", blurb: "A leaf held up to the sun: glowing veins and cells, swaying, with shadows passing" },
    { id: "peacock", name: "Peacock",      blurb: "A peacock's train up close: eyes and barbs that shimmer as the feathers quiver" },
    { id: "jelly",   name: "Jellyfish",    blurb: "Moon jellies pulsing through deep water, with drifting specks and light from above" }
];
var DEFAULT_BACKGROUND = "stars";
var FLOW_LIMIT = 100;          // the Flow control runs from -100 (up, fast) to 100 (down, fast)
var FLOW_TOP_SPEED = 160;      // pixels a second at either end
var DEFAULT_MOTION = 50;       // the Animation control: 50 is each background's natural pace

function backgroundIndex(id) {
    for (var i = 0; i < BACKGROUNDS.length; i++) if (BACKGROUNDS[i].id === id) return i;
    return 0;
}
function cleanBackground(id) { return BACKGROUNDS[backgroundIndex(id)].id; }

// Pixels a second for a Flow value. Gentle near the middle, where slow drifts are wanted, and fast at the ends.
function flowSpeed(flow) {
    var f = clamp(Number(flow) || 0, -FLOW_LIMIT, FLOW_LIMIT) / FLOW_LIMIT;
    return (f < 0 ? -1 : 1) * FLOW_TOP_SPEED * Math.pow(Math.abs(f), 1.6);
}
// The direction a positive Flow moves in: straight down at 0 degrees, turning clockwise as the angle grows.
function flowHeading(angle) {
    var a = (Number(angle) || 0) * Math.PI / 180;
    return { x: -Math.sin(a), y: Math.cos(a) };
}
// How fast the effect itself plays: 0 holds it still, 50 is normal, 100 is about 2.8 times as fast.
function motionRate(motion) {
    var m = clamp(Number(motion) || 0, 0, 100);
    return Math.pow(m / DEFAULT_MOTION, 1.5);
}
function cleanAngle(angle) { return ((Math.round(Number(angle) || 0) % 360) + 360) % 360; }
// Where the background is heading, in words: "still", "down", "up and to the left", ...
function describeFlow(flow, angle) {
    if (!Math.round(Number(flow) || 0)) return "still";
    var a = cleanAngle(angle) + (flow < 0 ? 180 : 0);
    var names = ["down", "down and to the left", "left", "up and to the left", "up", "up and to the right", "right", "down and to the right"];
    return names[Math.round(a / 45) % 8];
}

// ---------- recently used event times ----------

var MAX_RECENT = 5;
function parseRecent(json) {
    try {
        var list = JSON.parse(json);
        if (!Array.isArray(list)) return [];
        return list.map(Number).filter(function (n) { return isFinite(n) && n >= 0 && n < DAY; }).slice(0, MAX_RECENT);
    } catch (e) { return []; }
}
// Puts `min` at the front, once.
function pushRecent(list, min) {
    return [min].concat(list.filter(function (n) { return n !== min; })).slice(0, MAX_RECENT);
}

// How each amount of sleep looks: 6 to 8 hours glow green from the left,
// 5 and under warm up to red from the right. Each colour is written in, small print included, so it
// reads at 4.5:1 or better on the panel's own glow (tests/test_timeline.js): the less sleep, the more it matters.
// `deep` is the same step in a stronger shade, for the panel's and the tray's moon, which lighten it themselves.
var SLEEP_LOOK = {
    8: { color: "#2cdd76", deep: "#2cdd76", border: [42, 200, 120, 0.38],  left: { rx: 95, ry: 72, a: 0.22 }, glow: { base: 0.17, scale: 1.22, dur: 3200, size: 68 } },
    7: { color: "#2cba54", deep: "#2cba54", border: [38, 170, 100, 0.32],  left: { rx: 76, ry: 66, a: 0.17 }, glow: { base: 0.12, scale: 1.18, dur: 3000, size: 56 } },
    6: { color: "#359e38", deep: "#339936", border: [35, 145, 80, 0.24],   left: { rx: 58, ry: 60, a: 0.13 }, glow: { base: 0.08, scale: 1.14, dur: 2800, size: 44 } },
    5: { color: "#aa9423", deep: "#8b791d", border: [170, 148, 28, 0.32],  right: { rx: 30, ry: 55, a: 0.18 } },
    4: { color: "#db8024", deep: "#9e5c1a", border: [185, 110, 28, 0.34],  right: { rx: 45, ry: 60, a: 0.24 } },
    3: { color: "#e77449", deep: "#ab3f17", border: [185, 72, 28, 0.36],   right: { rx: 60, ry: 65, a: 0.29 } },
    2: { color: "#ec6a5e", deep: "#b22215", border: [185, 38, 28, 0.38],   right: { rx: 75, ry: 70, a: 0.33 } },
    1: { color: "#f16f6f", deep: "#ba1212", border: [200, 28, 20, 0.42],   right: { rx: 90, ry: 75, a: 0.38 } }
};

function sleepLook(hours) {
    return SLEEP_LOOK[clamp(Math.floor(hours), MIN_SLEEP, MAX_SLEEP)];
}

// ---------- small helpers ----------

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
function mod(n) { return ((n % DAY) + DAY) % DAY; }
function pad2(n) { return (n < 10 ? "0" : "") + n; }

// The clock time of something `before` minutes ahead of the event.
function clockOf(eventMin, before) { return mod(eventMin - before); }

// { text: "6:10", period: "AM" }, or { text: "06:10", period: "" } in 24-hour mode.
function fmtClock(min, use24h) {
    min = mod(Math.round(min));
    var h = Math.floor(min / 60), m = min % 60;
    if (use24h)
        return { text: pad2(h) + ":" + pad2(m), period: "" };
    return { text: (h % 12 || 12) + ":" + pad2(m), period: h >= 12 ? "PM" : "AM" };
}

function fmtClockLine(min, use24h) {
    var c = fmtClock(min, use24h);
    return c.period ? c.text + " " + c.period : c.text;
}

// The form used in tight places such as the panel: "9:50 PM", or "21:50" in
// 24-hour mode. (It used to shorten the half of the day to "p"; it is spelled out now.)
function fmtClockShort(min, use24h) { return fmtClockLine(min, use24h); }

// "1h 40m", "40m", "2h", "0m"
function fmtDuration(mins) {
    mins = Math.max(0, Math.round(mins));
    var h = Math.floor(mins / 60), m = mins % 60;
    if (h && m) return h + "h " + m + "m";
    if (h) return h + "h";
    return m + "m";
}

// Reads a typed time: "6:10", "610", "6", "6:10pm", "6p", "18:10", "0610", and as people write them:
// "6 p.m.", "5:50 a.m.", "6h30", "noon", "midnight".
// Returns minutes after midnight, or -1 when it isn't a time.
// Without am/pm, a 1 to 12 o'clock time could be either half of the day, so
// the half closest to `nearMin` (what the field showed before) wins.
function parseClock(text, nearMin) {
    var t = String(text).toLowerCase().replace(/\s+/g, "");
    if (/^(12)?(noon|midday)$/.test(t)) return 720;
    if (/^(12)?midnight$/.test(t)) return 0;
    var m = /^(\d{1,2})(?:[:.h]?(\d{2})|h)?(?:([ap])\.?(?:m\.?)?)?$/.exec(t);
    if (!m) return -1;
    var h = parseInt(m[1], 10), mi = m[2] ? parseInt(m[2], 10) : 0, half = m[3];
    if (mi > 59) return -1;
    if (half) {
        if (h < 1 || h > 12) return -1;
        return (h % 12 + (half === "p" ? 12 : 0)) * 60 + mi;
    }
    if (h > 23) return -1;
    if (h === 0 || h > 12 || nearMin === undefined || nearMin < 0)
        return h * 60 + mi;
    var am = (h % 12) * 60 + mi, pm = am + 720;
    return circularDistance(am, nearMin) <= circularDistance(pm, nearMin) ? am : pm;
}

function circularDistance(a, b) {
    var d = Math.abs(mod(a) - mod(b));
    return Math.min(d, DAY - d);
}

// ---------- the step list ----------

function copySteps(steps) {
    return steps.map(function (s) { return { label: s.label, before: s.before }; });
}

// Repairs any list (a saved one, a hand-edited one) so it obeys the rules.
function normalize(steps) {
    var out = [];
    (Array.isArray(steps) ? steps : []).forEach(function (s) {
        var b = Math.round(Number(s && s.before));
        if (isFinite(b))
            out.push({ label: String(s.label === undefined ? "" : s.label), before: b });
    });
    if (!out.length) return defaultSteps();
    out = out.slice(0, MAX_LEAD / MIN_GAP);
    out.sort(function (a, b) { return b.before - a.before; });
    var i, n = out.length;
    out[n - 1].before = Math.max(out[n - 1].before, MIN_GAP);
    for (i = n - 2; i >= 0; i--)
        out[i].before = Math.max(out[i].before, out[i + 1].before + MIN_GAP);
    if (out[0].before > MAX_LEAD) {
        out[0].before = MAX_LEAD;
        for (i = 1; i < n; i++)
            out[i].before = Math.min(out[i].before, out[i - 1].before - MIN_GAP);
    }
    return out;
}

function parseSteps(json) {
    try { return normalize(JSON.parse(json)); } catch (e) { return defaultSteps(); }
}

// How far step `index` may move: { min, max } for its `before`.
// With ripple on, every earlier step moves with it, so the limit is the
// alarm reaching MAX_LEAD. With ripple off, it stops at its neighbours.
function moveRange(steps, index, ripple) {
    var n = steps.length;
    var min = (index < n - 1 ? steps[index + 1].before : 0) + MIN_GAP;
    var max;
    if (index === 0) max = MAX_LEAD;
    else if (ripple) max = steps[index].before + (MAX_LEAD - steps[0].before);
    else max = steps[index - 1].before - MIN_GAP;
    return { min: min, max: Math.max(min, max) };
}

// Moves step `index` to `before` minutes ahead of the event.
// Returns { steps, clamped }: a new list, and whether a limit stopped it short.
function moveStep(steps, index, before, ripple) {
    var out = copySteps(steps);
    if (index < 0 || index >= out.length) return { steps: out, clamped: true };
    var range = moveRange(out, index, ripple);
    var target = clamp(Math.round(before), range.min, range.max);
    var delta = target - out[index].before;
    for (var j = (ripple ? 0 : index); j <= index; j++)
        out[j].before += delta;
    return { steps: out, clamped: target !== Math.round(before) };
}

// The widest gap that has room for one more step, or -1.
// Slot i is the gap after step i (the last slot ends at the event).
function widestSlot(steps) {
    var best = -1, width = 2 * MIN_GAP - 1;
    for (var i = 0; i < steps.length; i++) {
        var w = steps[i].before - (i < steps.length - 1 ? steps[i + 1].before : 0);
        if (w > width) { width = w; best = i; }
    }
    return best;
}

function canAddStep(steps) { return widestSlot(steps) >= 0; }

// Adds a step in the middle of the widest gap. Returns { steps, index },
// or null when every gap is already as tight as it can be.
function addStep(steps, label) {
    var slot = widestSlot(steps);
    if (slot < 0) return null;
    var out = copySteps(steps);
    var end = slot < out.length - 1 ? out[slot + 1].before : 0;
    var mid = end + Math.floor((out[slot].before - end) / 2);
    out.splice(slot + 1, 0, { label: label || NEW_STEP_LABEL, before: mid });
    return { steps: out, index: slot + 1 };
}

function canRemoveStep(steps, index) { return index > 0 && index < steps.length; }

function removeStep(steps, index) {
    var out = copySteps(steps);
    if (canRemoveStep(out, index)) out.splice(index, 1);
    return out;
}

// Minutes from step `index` to the next one (or to the event).
function gapAfter(steps, index) {
    return steps[index].before - (index < steps.length - 1 ? steps[index + 1].before : 0);
}

// ---------- schedules ----------
//
// A schedule is everything on the card: its title, the event time, the hours
// of sleep, the steps, the event's name and the colour. Several can be saved;
// one is active, and editing the card edits that one.
// `days` (0 Sunday to 6 Saturday) are the days it switches itself on for.

var MAX_SCHEDULES = 12;
var DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function defaultSchedule() {
    return { title: DEFAULT_TITLE, eventMin: DEFAULT_EVENT, sleepHours: DEFAULT_SLEEP, eventLabel: DEFAULT_EVENT_LABEL,
             steps: defaultSteps(), color: DEFAULT_PALETTE, days: [] };
}
function cleanSchedule(s) {
    s = s || {};
    var days = (Array.isArray(s.days) ? s.days : []).map(Number)
        .filter(function (d, i, all) { return d >= 0 && d <= 6 && Math.floor(d) === d && all.indexOf(d) === i; }).sort();
    var event = Number(s.eventMin), sleep = Number(s.sleepHours), color = Number(s.color);
    return {
        title: String(s.title === undefined ? DEFAULT_TITLE : s.title),
        eventMin: isFinite(event) ? mod(Math.round(event)) : DEFAULT_EVENT,
        sleepHours: isFinite(sleep) ? clamp(Math.round(sleep), MIN_SLEEP, MAX_SLEEP) : DEFAULT_SLEEP,
        eventLabel: String(s.eventLabel === undefined ? DEFAULT_EVENT_LABEL : s.eventLabel),
        steps: normalize(s.steps),
        color: isFinite(color) && color >= 0 ? Math.floor(color) : DEFAULT_PALETTE,
        days: days
    };
}
// [] when there is nothing usable saved.
function parseSchedules(json) {
    try {
        var list = JSON.parse(json);
        return Array.isArray(list) ? list.slice(0, MAX_SCHEDULES).map(cleanSchedule) : [];
    } catch (e) { return []; }
}
// The schedule that has claimed `day`, or -1.
function scheduleForDay(schedules, day) {
    for (var i = 0; i < schedules.length; i++)
        if (schedules[i].days.indexOf(day) >= 0) return i;
    return -1;
}
// Gives `day` to schedule `index`, or takes it away if it already had it.
// A day belongs to one schedule at most. Returns a new list.
function toggleDay(schedules, index, day) {
    return schedules.map(function (s, i) {
        var had = s.days.indexOf(day) >= 0;
        var days = s.days.filter(function (d) { return d !== day; });
        if (i === index && !had) days = days.concat([day]).sort();
        var out = cleanSchedule(s); out.days = days; return out;
    });
}
// Which day's schedule should be showing: today's until noon, then tomorrow's,
// since by the afternoon the next thing to plan for is tomorrow morning.
function planningDay(weekday, nowMin) { return nowMin >= 720 ? (weekday + 1) % 7 : weekday; }
// A title that isn't taken yet: "Work", "Work 2", "Work 3"...
function freshTitle(schedules, base) {
    var root = String(base).replace(/ \d+$/, ""), n = 2, taken = schedules.map(function (s) { return s.title; });
    while (taken.indexOf(root + " " + n) >= 0) n++;
    return root + " " + n;
}

// The pairs of amounts the time buttons can move by: [big, small], in minutes.
var STEP_PAIRS = [[30, 15], [15, 5], [10, 5], [5, 1]];
function stepPair(index) { return STEP_PAIRS[clamp(Math.floor(Number(index) || 0), 0, STEP_PAIRS.length - 1)]; }

// ---------- where "now" sits ----------

// The event is always the next time the clock shows `eventMin`.
//
// phase "plan":    bedtime is still ahead. untilSleep = minutes left to it.
// phase "late":    bedtime has passed, the alarm hasn't. sleepIfNow = minutes
//                  of sleep left if you fell asleep this minute.
// phase "routine": the alarm has gone off. nextIndex is the next step still
//                  ahead (steps.length means the event itself), untilNext the
//                  minutes to it, and nowSlot the gap "now" sits in.
// realUntil (optional): the real minutes to the event, which differ from the clock's on the
// nights the clocks change (statusAt works it out). wallUntilEvent is always the clock's.
function status(nowMin, eventMin, steps, sleepHours, realUntil) {
    var wallUntil = mod(eventMin - nowMin) || DAY;
    var untilEvent = isFinite(realUntil) && realUntil > 0 ? Math.round(realUntil) : wallUntil;
    var alarm = steps[0].before;
    var bedtime = alarm + sleepHours * 60;
    var s = {
        untilEvent: untilEvent,
        wallUntilEvent: wallUntil,
        eventIsToday: nowMin + wallUntil < DAY,
        phase: "plan",
        untilSleep: 0, sleepIfNow: 0, untilAlarm: 0,
        nextIndex: 0, untilNext: 0, nowSlot: -1
    };
    if (untilEvent > bedtime) {
        s.untilSleep = untilEvent - bedtime;
        s.untilAlarm = untilEvent - alarm;
        s.untilNext = s.untilAlarm;
    } else if (untilEvent > alarm) {
        s.phase = "late";
        s.sleepIfNow = untilEvent - alarm;
        s.untilAlarm = s.sleepIfNow;
        s.untilNext = s.untilAlarm;
    } else {
        s.phase = "routine";
        s.untilAlarm = 0;
        var next = steps.length;
        for (var i = 0; i < steps.length; i++)
            if (steps[i].before < untilEvent) { next = i; break; }
        s.nextIndex = next;
        s.untilNext = untilEvent - (next < steps.length ? steps[next].before : 0);
        s.nowSlot = next - 1;
    }
    return s;
}

// ---------- the nights the clocks change ----------
//
// Most nights a minute on the clock is a real minute. The two nights a year the clocks
// change, they aren't: when they spring forward, 9:50 PM to 5:50 AM is only 7 real hours.
// These work from real moments (milliseconds, this computer's time zone), so "8 hours of
// sleep" is 8 real hours on those nights too, and each time shown is what the clock will read.

// Minutes after midnight on the clock at a moment.
function clockAt(ms) { var d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); }
// The clock time `before` real minutes ahead of the event at eventMs.
function clockBefore(eventMs, before) { return clockAt(eventMs - before * 60000); }
// status() for the event at eventMs (the next time the clock reads eventMin: nextAt), seen
// from nowMs. The same answers as status(), plus:
//   eventMs:     the event's moment
//   bedClock, alarmClock: the bedtime and alarm as the clock will read them
//   clockChange: minutes the clocks move between now (or bedtime, if later) and the event:
//                60 when they go forward an hour, -60 when they go back, 0 most nights.
//   eventSkipped: the clocks jump over eventMin that night, so the event's moment reads eventClock instead.
//   alarmRepeat: 1 or 2 when the clock reads the alarm's time twice that night and the alarm is the first
//                or the second of them; 0 every other night.
function statusAt(nowMs, eventMs, eventMin, steps, sleepHours) {
    var alarmMs = eventMs - steps[0].before * 60000, bedMs = alarmMs - sleepHours * 3600000;
    var s = status(clockAt(nowMs), eventMin, steps, sleepHours, (eventMs - nowMs) / 60000);
    s.eventMs = eventMs;
    s.eventClock = clockAt(eventMs);
    s.eventSkipped = s.eventClock !== mod(Math.round(eventMin));
    if (s.eventSkipped) {   // count the days from the time the clock will really read
        s.wallUntilEvent = mod(s.eventClock - clockAt(nowMs)) || DAY;
        s.eventIsToday = clockAt(nowMs) + s.wallUntilEvent < DAY;
    }
    s.bedClock = clockAt(bedMs);
    s.alarmClock = clockAt(alarmMs);
    s.alarmRepeat = clockRepeat(alarmMs);
    s.clockChange = new Date(Math.max(nowMs, bedMs)).getTimezoneOffset() - new Date(eventMs).getTimezoneOffset();
    return s;
}
// On the night the clocks go back, an hour of clock times comes round twice. 1 or 2: which of the two
// this moment is. 0: its clock time comes once. (Half an hour in a few places, so both are tried.)
function clockRepeat(ms) {
    for (var d = 30; d <= 60; d += 30) {
        if (clockAt(ms + d * 60000) === clockAt(ms)) return 1;
        if (clockAt(ms - d * 60000) === clockAt(ms)) return 2;
    }
    return 0;
}
// `before` is clock minutes ahead of the event. The real minutes that land on the same clock time: the
// same number, except across a clock change (tests/test_dst.js).
function realBefore(eventMs, before) {
    var off = mod(clockBefore(eventMs, before) - (clockAt(eventMs) - before));
    return before + (off > DAY / 2 ? off - DAY : off);
}
// What to say about the clocks changing, one sentence each: [] on every other night. `st` is from statusAt.
function clockNotes(st, eventMin, use24h) {
    var out = [];
    if (!st || !isFinite(st.eventMs)) return out;
    var by = Math.abs(st.clockChange) === 60 ? "an hour" : fmtDuration(Math.abs(st.clockChange));
    if (st.clockChange) out.push("Clocks go " + (st.clockChange > 0 ? "forward " : "back ") + by + " tonight.");
    if (st.eventSkipped)
        out.push("They jump over " + fmtClockLine(eventMin, use24h) + ", so this counts to " + fmtClockLine(st.eventClock, use24h) + ".");
    if (st.alarmRepeat && st.phase !== "routine")
        out.push(fmtClockLine(st.alarmClock, use24h) + " comes twice: the alarm is the " + (st.alarmRepeat === 1 ? "first, before" : "second, after") + " the clocks go back.");
    return out;
}
// The clock time of something `before` minutes ahead of the event: from the real moment
// when statusAt made `st`, otherwise by the clock alone.
function stepClockOf(st, eventMin, before) {
    return st && isFinite(st.eventMs) ? clockBefore(st.eventMs, before) : clockOf(eventMin, before);
}

// What the panel icon and the tooltip say.
//   full:  "Sleep 9:50 PM"      brief: "9:50 PM"   (bedtime still ahead)
//   full:  "6h 50m of sleep"    brief: "6h 50m"    (bedtime passed)
//   full:  "Out of Bed in 25m"  brief: "25m"       (after the alarm)
// tone: "calm", "sleep" (use the sleep colour for `hours`), or "go".
// Also, for the layouts that show more than one thing:
//   second:   a supporting line ("in 2h 10m", "alarm 5:50 AM", or the next step's name)
//   bed, alarm, event: those three times, short
//   sleepNow: the sleep you'd get if you fell asleep this minute ("7h 50m"), "" after the alarm
//   stage:    0 before bedtime, 1 between bedtime and the alarm, 2 after the alarm
// opts.bedtimeOnly: always show the bedtime, whatever the phase.
// opts.countdown:   before bedtime, show the time left instead of the clock time.
function headline(st, eventMin, steps, sleepHours, eventLabel, use24h, opts) {
    opts = opts || {};
    var bed = stepClockOf(st, eventMin, steps[0].before + sleepHours * 60);
    var alarm = stepClockOf(st, eventMin, steps[0].before);
    var alarmLine = "The alarm is at " + fmtClockLine(alarm, use24h) + ".";
    var lateHours = Math.floor(st.sleepIfNow / 60);
    var h = {
        bed: fmtClockShort(bed, use24h), alarm: fmtClockShort(alarm, use24h), event: fmtClockShort(eventMin, use24h),
        sleepNow: st.phase === "routine" ? "" : fmtDuration(st.untilAlarm),
        stage: st.phase === "plan" ? 0 : st.phase === "late" ? 1 : 2,
        tone: "calm", hours: sleepHours
    };

    if (st.phase === "plan" || opts.bedtimeOnly) {
        var counting = opts.countdown && st.phase === "plan";
        h.full = counting ? "Sleep in " + fmtDuration(st.untilSleep) : "Sleep " + fmtClockLine(bed, use24h);
        h.brief = counting ? fmtDuration(st.untilSleep) : h.bed;
        h.second = st.phase === "plan" ? (counting ? "at " + h.bed : "in " + fmtDuration(st.untilSleep)) : "alarm " + h.alarm;
        h.long = "Asleep by " + fmtClockLine(bed, use24h) + " for " + sleepHours + "h of sleep";
        if (st.phase === "plan") h.long += " (in " + fmtDuration(st.untilSleep) + ")";
        if (st.phase === "late") {
            h.tone = "sleep"; h.hours = lateHours;
            h.long += ". That has passed: fall asleep now for " + fmtDuration(st.sleepIfNow) + ". " + alarmLine;
        }
        return h;
    }
    if (st.phase === "late") {
        h.full = fmtDuration(st.sleepIfNow) + " of sleep"; h.brief = fmtDuration(st.sleepIfNow);
        h.second = "alarm " + h.alarm;
        h.long = "Fall asleep now for " + fmtDuration(st.sleepIfNow) + " of sleep. " + alarmLine;
        h.tone = "sleep"; h.hours = lateHours;
        return h;
    }
    var isEvent = st.nextIndex >= steps.length;
    var label = isEvent ? eventLabel : steps[st.nextIndex].label;
    var at = isEvent ? eventMin : stepClockOf(st, eventMin, steps[st.nextIndex].before);
    h.full = label + " in " + fmtDuration(st.untilNext); h.brief = fmtDuration(st.untilNext);
    h.second = label;
    h.long = label + " at " + fmtClockLine(at, use24h) + " (in " + fmtDuration(st.untilNext) + ")";
    h.tone = "go";
    return h;
}

// ---------- nights off ----------
//
// A night off means no wake-up schedule is needed for the next event: no
// bedtime, no alarm, no countdown. It can come from a weekday that is always
// off (`offDays`, 0 Sunday to 6 Saturday, the day of the event), or from the
// one-off switch, which overrides the weekday rule for that one event only.
// `override` is { day, off } where `day` counts days since 1970 (local time),
// or null. It stops applying by itself once that event has passed.
function eventDay(todayNumber, weekday, nowMin, untilEvent) {
    var offset = Math.floor((nowMin + untilEvent) / DAY);
    return { number: todayNumber + offset, weekday: (weekday + offset) % 7, offset: offset };
}
function nightOff(offDays, override, todayNumber, weekday, nowMin, untilEvent) {
    var ev = eventDay(todayNumber, weekday, nowMin, untilEvent);
    var byDefault = (offDays || []).indexOf(ev.weekday) >= 0;
    var overridden = !!override && override.day === ev.number;
    return { off: overridden ? !!override.off : byDefault, byDefault: byDefault, day: ev.number, weekday: ev.weekday };
}
// The override that flips tonight from what it is now. Null when the flip lands
// back on what the weekday rule says, so nothing is left lying around.
function flipNight(state) {
    var off = !state.off;
    return off === state.byDefault ? null : { day: state.day, off: off };
}
function parseOverride(json) {
    try {
        var o = JSON.parse(json);
        return o && isFinite(Number(o.day)) ? { day: Math.floor(Number(o.day)), off: !!o.off } : null;
    } catch (e) { return null; }
}
function parseDays(json) {
    try {
        var list = JSON.parse(json);
        return Array.isArray(list) ? list.map(Number).filter(function (d, i, all) { return d >= 0 && d <= 6 && Math.floor(d) === d && all.indexOf(d) === i; }).sort() : [];
    } catch (e) { return []; }
}
// What the panel and tooltip say on a night off.
function offHeadline(eventMin, eventLabel, weekday, use24h, sleepHours) {
    var when = DAY_NAMES[weekday];
    return { full: "Night off", brief: "Off", second: "no alarm", bed: "off", alarm: "off", event: "off", sleepNow: "", stage: 0,
             tone: "off", hours: sleepHours,
             long: "Night off: no wake-up schedule for " + eventLabel + " (" + when + " " + fmtClockLine(eventMin, use24h) + ")" };
}

// ---------- live sleep ----------
//
// The sleep panel can show the plan ("asleep by 9:50 PM for 8 hours") or what
// is true this minute ("asleep now: 6h 50m"). This says which.
//   mode 0: always the plan
//   mode 1: live whenever the sleep still on offer is under MAX_SLEEP hours
//   mode 2: live only once the bedtime for the chosen hours has passed
// Never live after the alarm.
function showLiveSleep(mode, st) {
    if (st.phase === "routine") return false;
    if (mode === 1) return st.untilAlarm < MAX_SLEEP * 60;
    if (mode === 2) return st.phase === "late";
    return false;
}

// ---- reminders on the desktop ----
// Which reminders are due right now. Each is due for WINDOW minutes after its moment,
// so a clock that ticks late still catches it, and `fired` (keys already sent) stops a
// repeat. Keys carry the event's absolute minute, so tomorrow's are new.
//   o.soon      minutes before bedtime for "Sleep soon" (0: none)
//   o.bedtime   a reminder at bedtime
//   o.repeat    after bedtime, again every this many minutes until the alarm (0: once)
//   o.steps     a reminder at each step after the alarm (the alarm itself rings on its own)
// eventAt: the event's absolute minute (days since 1970 * 1440 + minute of day).
var NOTICE_WINDOW = 2;
function noticesDue(st, steps, sleepHours, eventLabel, eventAt, o, fired, use24h, eventMin) {
    var out = [], alarm = steps[0].before, bed = alarm + sleepHours * 60;
    function add(key, title, body, urgent) {
        var k = key + "@" + eventAt;
        if (!fired || !fired[k]) out.push({ key: k, title: title, body: body, urgent: urgent });
    }
    var since = bed - st.untilEvent;           // minutes past bedtime (below zero: before it)
    var bedClock = fmtClockLine(stepClockOf(st, eventMin, bed), use24h), alarmClock = fmtClockLine(stepClockOf(st, eventMin, alarm), use24h);
    if (st.phase === "plan" && o.soon > 0 && -since <= o.soon && -since > o.soon - NOTICE_WINDOW)
        add("soon", "Sleep soon", "Bedtime is " + bedClock + ", in " + fmtDuration(-since) + ". Alarm " + alarmClock + ".", false);
    if (st.phase === "late") {
        if (o.bedtime && since >= 0 && since < NOTICE_WINDOW)
            add("bed", "Bedtime", "Sleep now for " + fmtDuration(st.sleepIfNow) + " before the " + alarmClock + " alarm.", true);
        if (o.repeat > 0 && since >= o.repeat) {
            var n = Math.floor(since / o.repeat);
            if (since - n * o.repeat < NOTICE_WINDOW)
                add("late" + n, "Past bedtime", "Sleep now: " + fmtDuration(st.sleepIfNow) + " left before the " + alarmClock + " alarm.", true);
        }
    }
    if (st.phase === "routine" && o.steps) {
        for (var i = 1; i < steps.length; i++) {
            var past = steps[i].before - st.untilEvent;
            if (past >= 0 && past < NOTICE_WINDOW)
                add("step" + i, steps[i].label || "Next step", (i + 1 < steps.length ? "Next: " + (steps[i + 1].label || "step") + " in " + fmtDuration(steps[i].before - steps[i + 1].before) + ". " : "")
                    + eventLabel + " in " + fmtDuration(st.untilEvent) + ".", false);
        }
    }
    return out;
}

// ---- the panel icon's alert ----
// True when the night needs attention: past bedtime (or `lead` minutes before it), and,
// if `morning`, once only the event is left in the morning (every step's time has passed).
function alertNow(st, lead, morning, stepsCount) {
    if (st.phase === "late") return true;
    if (st.phase === "plan") return lead > 0 && st.untilSleep <= lead;
    return !!morning && st.nextIndex >= stepsCount;
}

// ---- schedules picked by the calendar ----
// "Shift = Work" lines (or separated by ;) as [{ word, title }]; lines without "=" are skipped.
function parseScheduleMap(text) {
    return String(text || "").split(/[\n;]+/).map(function (line) {
        var at = line.indexOf("=");
        if (at < 0) return null;
        var word = line.slice(0, at).trim(), title = line.slice(at + 1).trim();
        return word && title ? { word: word.toLowerCase(), title: title } : null;
    }).filter(function (x) { return x; });
}
// The schedule (index) the event's title asks for, or -1: the first line whose word the title
// contains, naming a schedule that exists (titles compared without case).
function scheduleForEvent(map, schedules, eventTitle) {
    var t = String(eventTitle || "").toLowerCase();
    for (var i = 0; i < map.length; i++) {
        if (t.indexOf(map[i].word) < 0) continue;
        for (var j = 0; j < schedules.length; j++)
            if (String(schedules[j].title).trim().toLowerCase() === map[i].title.toLowerCase()) return j;
    }
    return -1;
}

// ---- your own time for the next event, while a calendar is followed ----
// Stored as { at: the moment it starts (ms), min: its clock time }. It's pinned to that one moment,
// so it can never jump to another day or come back: it wins over the calendar until `at`, then
// it's gone and the calendar takes over again. Nothing the calendar reads later changes it.
// The next time the clock reads `min`, strictly after nowMs (local time, so daylight saving is kept).
function nextAt(nowMs, min) {
    var m = mod(Math.round(min)), d = new Date(nowMs);
    d.setHours(Math.floor(m / 60), m % 60, 0, 0);
    if (d.getTime() <= nowMs) d.setDate(d.getDate() + 1);
    return d.getTime();
}
// The time in force at nowMs, or null once it has started (or for anything malformed).
function liveOwnTime(o, nowMs) {
    return o && isFinite(o.at) && isFinite(o.min) && nowMs < o.at && o.at - nowMs <= 86400000 + 3600000 ? o : null;
}
function parseOwnTime(json) {
    try {
        var o = JSON.parse(json);
        return o && isFinite(Number(o.at)) && isFinite(Number(o.min)) ? { at: Number(o.at), min: mod(Math.round(Number(o.min))) } : null;
    } catch (e) { return null; }
}
// How your time and the calendar's next followed event sit together, in words for the card:
// { first: the calendar event starts before yours and is skipped, until your time ends }.
function ownTimeVsCalendar(own, calEvent) {
    if (!own || !calEvent) return { first: false, after: false };
    return { first: calEvent.at <= own.at, after: calEvent.at > own.at };
}
