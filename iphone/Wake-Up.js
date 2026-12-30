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

// Built by tools/build_docs.py from iphone/widget.js and the desktop widget's own logic
// (package/contents/code/timeline.js, as TL below). Edit those, not this file.

const VERSION = "1.13.0"

// ---------------------------------------------------------------- the shared logic (TL)

var TL = (function () {
// (.pragma library: QML only)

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

return {DAY: DAY, MAX_LEAD: MAX_LEAD, MIN_GAP: MIN_GAP, MIN_SLEEP: MIN_SLEEP, MAX_SLEEP: MAX_SLEEP, DEFAULT_EVENT: DEFAULT_EVENT, DEFAULT_SLEEP: DEFAULT_SLEEP, DEFAULT_TITLE: DEFAULT_TITLE, DEFAULT_EVENT_LABEL: DEFAULT_EVENT_LABEL, NEW_STEP_LABEL: NEW_STEP_LABEL, defaultSteps: defaultSteps, PALETTE: PALETTE, DEFAULT_PALETTE: DEFAULT_PALETTE, COLOR_LIMITS: COLOR_LIMITS, MAX_CUSTOM_COLORS: MAX_CUSTOM_COLORS, cleanColor: cleanColor, parseColors: parseColors, colorAt: colorAt, BACKGROUNDS: BACKGROUNDS, DEFAULT_BACKGROUND: DEFAULT_BACKGROUND, FLOW_LIMIT: FLOW_LIMIT, FLOW_TOP_SPEED: FLOW_TOP_SPEED, DEFAULT_MOTION: DEFAULT_MOTION, backgroundIndex: backgroundIndex, cleanBackground: cleanBackground, flowSpeed: flowSpeed, flowHeading: flowHeading, motionRate: motionRate, cleanAngle: cleanAngle, describeFlow: describeFlow, MAX_RECENT: MAX_RECENT, parseRecent: parseRecent, pushRecent: pushRecent, SLEEP_LOOK: SLEEP_LOOK, sleepLook: sleepLook, clamp: clamp, mod: mod, pad2: pad2, clockOf: clockOf, fmtClock: fmtClock, fmtClockLine: fmtClockLine, fmtClockShort: fmtClockShort, fmtDuration: fmtDuration, parseClock: parseClock, circularDistance: circularDistance, copySteps: copySteps, normalize: normalize, parseSteps: parseSteps, moveRange: moveRange, moveStep: moveStep, widestSlot: widestSlot, canAddStep: canAddStep, addStep: addStep, canRemoveStep: canRemoveStep, removeStep: removeStep, gapAfter: gapAfter, MAX_SCHEDULES: MAX_SCHEDULES, DAY_LETTERS: DAY_LETTERS, DAY_NAMES: DAY_NAMES, defaultSchedule: defaultSchedule, cleanSchedule: cleanSchedule, parseSchedules: parseSchedules, scheduleForDay: scheduleForDay, toggleDay: toggleDay, planningDay: planningDay, freshTitle: freshTitle, STEP_PAIRS: STEP_PAIRS, stepPair: stepPair, status: status, clockAt: clockAt, clockBefore: clockBefore, statusAt: statusAt, clockRepeat: clockRepeat, realBefore: realBefore, clockNotes: clockNotes, stepClockOf: stepClockOf, headline: headline, eventDay: eventDay, nightOff: nightOff, flipNight: flipNight, parseOverride: parseOverride, parseDays: parseDays, offHeadline: offHeadline, showLiveSleep: showLiveSleep, NOTICE_WINDOW: NOTICE_WINDOW, noticesDue: noticesDue, alertNow: alertNow, parseScheduleMap: parseScheduleMap, scheduleForEvent: scheduleForEvent, nextAt: nextAt, liveOwnTime: liveOwnTime, parseOwnTime: parseOwnTime, ownTimeVsCalendar: ownTimeVsCalendar};
})();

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

const BG_KIT = "// Generated by tools/build_docs.py from shaders/ and tools/build_shaders.py. Don't edit here.\n// The card's backgrounds as WebGL2 shader sources: head + common + a background + foot.\nvar BG_SHADERS = {\n \"inputs\": [\n  [\n   \"qt_Opacity\",\n   \"float\"\n  ],\n  [\n   \"phase\",\n   \"float\"\n  ],\n  [\n   \"strength\",\n   \"float\"\n  ],\n  [\n   \"corner\",\n   \"float\"\n  ],\n  [\n   \"zoom\",\n   \"float\"\n  ],\n  [\n   \"size\",\n   \"vec2\"\n  ],\n  [\n   \"flow\",\n   \"vec2\"\n  ],\n  [\n   \"tone\",\n   \"vec4\"\n  ]\n ],\n \"head\": \"#version 300 es\\nprecision highp float;\\nprecision highp int;\\nin vec2 qt_TexCoord0;\\nout vec4 fragColor;\\nuniform float qt_Opacity;\\nuniform float phase;\\nuniform float strength;\\nuniform float corner;\\nuniform float zoom;\\nuniform vec2 size;\\nuniform vec2 flow;\\nuniform vec4 tone;\\n\",\n \"common\": \"// Shared by every background. tools/build_shaders.py puts the header (the inputs, below) and this\\n// file in front of each background's own file, then compiles the result with qsb.\\n//\\n// Inputs, set by components/Backdrop.qml:\\n//   size      the item's size in pixels\\n//   flow      how far the background has travelled, in pixels (the Flow and Angle controls)\\n//   phase     the effect's own clock, in seconds at normal speed (the Animation control)\\n//   strength  0 to 1 (the Strength control)\\n//   tone      the card's colour: hue 0 to 1, saturation 0 to 1, lightness 0 to 1\\n//   corner    the card's corner radius, in pixels; nothing is drawn outside it\\n//   zoom      1 on the card; more in the small previews, so they show more of the pattern\\n//\\n// Every background defines `vec4 paint(vec2 px)`, returning a colour and how opaque it is\\n// (not premultiplied). main() below rounds the corners, dithers and premultiplies.\\n\\nconst float PI = 3.14159265;\\nconst float TAU = 6.28318531;\\n\\n// ---- hashing (no sine, so it holds up far from the origin) ----\\n// hash12, hash22 and hash32 are Dave Hoskins' \\\"Hash without Sine\\\" (https://www.shadertoy.com/view/4djSRW),\\n// used under the MIT License, whose notice goes with them:\\n//\\n//   Copyright (c)2014 David Hoskins.\\n//\\n//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and\\n//   associated documentation files (the \\\"Software\\\"), to deal in the Software without restriction,\\n//   including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,\\n//   and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so,\\n//   subject to the following conditions:\\n//\\n//   The above copyright notice and this permission notice shall be included in all copies or substantial\\n//   portions of the Software.\\n//\\n//   THE SOFTWARE IS PROVIDED \\\"AS IS\\\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT\\n//   LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN\\n//   NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,\\n//   WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE\\n//   SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.\\n//\\n// The compiled backgrounds (package/contents/shaders/*.qsb) keep no comments, so NOTICE.md lists it too.\\nfloat hash12(vec2 p) {\\n    vec3 p3 = fract(vec3(p.xyx) * 0.1031);\\n    p3 += dot(p3, p3.yzx + 33.33);\\n    return fract((p3.x + p3.y) * p3.z);\\n}\\nvec2 hash22(vec2 p) {\\n    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));\\n    p3 += dot(p3, p3.yzx + 33.33);\\n    return fract((p3.xx + p3.yz) * p3.zy);\\n}\\nvec3 hash32(vec2 p) {\\n    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));\\n    p3 += dot(p3, p3.yxz + 33.33);\\n    return fract((p3.xxy + p3.yzz) * p3.zyx);\\n}\\n\\n// ---- noise ----\\n// Gradient noise, about -1 to 1, with quintic smoothing so its slopes are smooth too.\\nfloat gnoise(vec2 p) {\\n    vec2 i = floor(p), f = fract(p);\\n    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);\\n    vec2 ga = hash22(i) * 2.0 - 1.0;\\n    vec2 gb = hash22(i + vec2(1.0, 0.0)) * 2.0 - 1.0;\\n    vec2 gc = hash22(i + vec2(0.0, 1.0)) * 2.0 - 1.0;\\n    vec2 gd = hash22(i + vec2(1.0, 1.0)) * 2.0 - 1.0;\\n    float a = dot(ga, f), b = dot(gb, f - vec2(1.0, 0.0));\\n    float c = dot(gc, f - vec2(0.0, 1.0)), d = dot(gd, f - vec2(1.0, 1.0));\\n    return 1.45 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);\\n}\\n// Each octave is turned and scaled, which hides the grid.\\nconst mat2 OCTAVE = mat2(1.6, 1.2, -1.2, 1.6);\\nfloat fbm(vec2 p) {\\n    float sum = 0.0, amp = 0.5;\\n    for (int i = 0; i < 5; i++) { sum += amp * gnoise(p); p = OCTAVE * p + vec2(1.7, 9.2); amp *= 0.5; }\\n    return sum;\\n}\\nfloat fbm3(vec2 p) {\\n    float sum = 0.0, amp = 0.5;\\n    for (int i = 0; i < 3; i++) { sum += amp * gnoise(p); p = OCTAVE * p + vec2(1.7, 9.2); amp *= 0.5; }\\n    return sum;\\n}\\n\\n// ---- colour ----\\nvec3 hsl2rgb(float h, float s, float l) {\\n    vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);\\n    return l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0));\\n}\\nfloat luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }\\n// The card's hue, turned by `dh` (in turns), at the card's saturation times `ds`, and lightness `l`.\\nvec3 themed(float dh, float ds, float l) { return hsl2rgb(fract(tone.x + dh + 1.0), clamp(tone.y * ds, 0.0, 1.0), l); }\\n// How colourful the card's colour is, 0 (grey) to 1, for scaling rainbow effects with it.\\nfloat vivid() { return smoothstep(0.02, 0.55, tone.y); }\\n// Pulls a colour's hue toward the card's, keeping its brightness. amount 0: unchanged; 1: all card hue.\\nvec3 colorize(vec3 c, float amount) {\\n    vec3 tint = hsl2rgb(tone.x, clamp(tone.y * 1.3, 0.0, 1.0), 0.5);\\n    tint *= luma(c) / max(luma(tint), 0.001);\\n    vec3 grey = vec3(luma(c));\\n    return mix(mix(grey, c, vivid()), tint, amount);\\n}\\n\\n// Light of one wavelength (nanometres) as linear RGB, a smooth fit to the eye's response.\\nvec3 wavelengthRGB(float w) {\\n    float r = exp(-pow((w - 600.0) / 42.0, 2.0)) + 0.32 * exp(-pow((w - 440.0) / 22.0, 2.0));\\n    float g = exp(-pow((w - 548.0) / 44.0, 2.0));\\n    float b = exp(-pow((w - 452.0) / 30.0, 2.0));\\n    return vec3(r, g, b);\\n}\\n// The colour a thin film reflects (soap, an oxide layer), `d` nanometres thick with refractive\\n// index `n`, lit by white light: each wavelength's two reflections add or cancel by the path\\n// difference between them. A very thin film reflects nothing (it looks black).\\nvec3 thinFilm(float d, float n) {\\n    vec3 sum = vec3(0.0), norm = vec3(0.0);\\n    for (int i = 0; i < 9; i++) {\\n        float w = 405.0 + 290.0 * (float(i) + 0.5) / 9.0;\\n        vec3 eye = wavelengthRGB(w);\\n        sum += eye * (0.5 - 0.5 * cos(4.0 * PI * n * d / w));\\n        norm += eye;\\n    }\\n    return sum / norm;\\n}\\n\\n// Light to be added over the card, as a colour and an opacity that give the same result when blended.\\nvec4 glow(vec3 light) {\\n    float a = clamp(max(light.r, max(light.g, light.b)), 0.0, 1.0);\\n    return vec4(light / max(a, 0.0001), a);\\n}\\n\\n// A full-cover background laid over the card at the Strength setting. `calm` is how bright its\\n// detail is at the lowest strength: busy patterns sit low by default, so the card's small text\\n// stays easy to read, and come up to full colour at 100%.\\n// The curve is steep, so most of the range from the default (35%) up is for turning it up.\\nfloat rise() { return strength * sqrt(strength); }\\nvec4 laid(vec3 col, float calm) {\\n    return vec4(col * mix(calm, 1.0, rise()), mix(0.55, 1.0, strength));\\n}\\n\\n// ---- shape ----\\n// 1 inside the card's rounded rectangle, 0 outside, with a soft one-pixel edge.\\nfloat cornerMask(vec2 px) {\\n    vec2 half_ = size * 0.5;\\n    vec2 q = abs(px - half_) - (half_ - corner);\\n    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;\\n    return clamp(0.5 - d, 0.0, 1.0);\\n}\\n// Where a pixel is in the background's own world: zoomed, and moved by the flow.\\n// `depth` below 1 moves slower, for parallax.\\nvec2 world(vec2 px, float depth) { return (px - size * 0.5) * zoom + size * 0.5 - flow * depth; }\\n\",\n \"foot\": \"\\nvoid main() {\\n    vec2 px = qt_TexCoord0 * size;\\n    vec4 c = paint(px);\\n    // A trace of noise breaks up banding in the dark, smooth gradients.\\n    c.rgb += (hash12(px + fract(phase * 7.13) * 91.0) - 0.5) / 255.0;\\n    float a = clamp(c.a, 0.0, 1.0) * cornerMask(px) * qt_Opacity;\\n    fragColor = vec4(max(c.rgb, 0.0) * a, a);\\n}\\n\",\n \"order\": [\n  \"stars\",\n  \"galaxy\",\n  \"lava\",\n  \"soap\",\n  \"ink\",\n  \"opal\",\n  \"bismuth\",\n  \"aurora\",\n  \"rain\",\n  \"ferro\",\n  \"pool\",\n  \"lamp\",\n  \"crystal\",\n  \"cymatics\",\n  \"kaleido\",\n  \"dunes\",\n  \"silk\",\n  \"marble\",\n  \"maple\",\n  \"agate\",\n  \"leaf\",\n  \"peacock\",\n  \"jelly\"\n ],\n \"kinds\": {\n  \"stars\": \"// Night sky: three layers of stars at different depths (the far ones move slower when the sky\\n// drifts), a faint band of the galaxy in the card's colour, and a few stars that scintillate.\\n\\n// One layer of stars on a grid of `cell` pixels; `chance` of a star in each cell.\\nvec3 starLayer(vec2 p, float cell, float chance, float seed, float sizeMul, float t) {\\n    vec2 g = p / cell;\\n    vec2 id = floor(g), f = fract(g);\\n    vec3 light = vec3(0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 o = vec2(float(i), float(j));\\n            vec2 cid = id + o + seed;\\n            vec3 h = hash32(cid);\\n            if (h.x > chance) continue;\\n            vec2 at = o + 0.1 + 0.8 * hash22(cid * 1.37 + 4.1);\\n            vec2 d = (f - at) * cell;\\n            float r2 = dot(d, d);\\n            if (r2 > 90.0) continue;\\n            float radius = (0.6 + 1.15 * pow(h.y, 2.4)) * sizeMul;\\n            float bright = 0.35 + 0.62 * h.z;\\n            // Real stars range from blue-white to orange; a few lean to the card's hue.\\n            float kind = hash12(cid * 2.11 + 0.7);\\n            vec3 hue = kind < 0.55 ? vec3(1.0) : kind < 0.72 ? vec3(0.78, 0.86, 1.0)\\n                     : kind < 0.86 ? vec3(1.0, 0.92, 0.78) : themed(0.0, 0.7, 0.82);\\n            // Scintillation: the air makes about one star in seven shimmer.\\n            float tw = 1.0;\\n            if (hash12(cid + 9.3) < 0.14) {\\n                float s = hash12(cid + 3.9);\\n                float wave = sin(t * (1.1 + 1.7 * s) + s * TAU) * 0.5 + 0.5;\\n                tw = mix(0.25, 1.35, wave * wave);\\n            }\\n            float core = exp(-r2 / (radius * radius));\\n            float halo = 0.06 * exp(-r2 / (radius * radius * 10.0)) * smoothstep(0.6, 1.0, h.y);\\n            light += hue * bright * tw * (1.5 * core + halo);\\n        }\\n    }\\n    return light;\\n}\\n\\n// The rare bright star that flares now and then, with four soft diffraction spikes.\\nvec3 flares(vec2 p, float t) {\\n    float cell = 150.0;\\n    vec2 id = floor(p / cell);\\n    vec3 h = hash32(id + 31.7);\\n    if (h.x > 0.35) return vec3(0.0);\\n    vec2 at = (id + 0.25 + 0.5 * hash22(id + 5.5)) * cell;\\n    vec2 d = p - at;\\n    float cycle = 6.5 + 5.0 * h.y;\\n    float s = fract(t / cycle + h.z);\\n    float flash = smoothstep(0.0, 0.18, s) * smoothstep(0.45, 0.18, s);\\n    float spikes = exp(-abs(d.x) * 1.1) * exp(-abs(d.y) * 0.22) + exp(-abs(d.y) * 1.1) * exp(-abs(d.x) * 0.22);\\n    float core = exp(-dot(d, d) / 2.2);\\n    return mix(vec3(1.0), themed(0.0, 0.5, 0.85), 0.3) * flash * (core * 1.2 + spikes * 0.55);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec3 light = starLayer(world(px, 0.45), 30.0, 0.32, 11.0, 0.75, t) * 0.75\\n               + starLayer(world(px, 0.7), 48.0, 0.42, 23.0, 0.95, t)\\n               + starLayer(world(px, 1.0), 74.0, 0.48, 37.0, 1.15, t)\\n               + flares(world(px, 1.0), t);\\n    // The galaxy's band: a faint haze with darker lanes of dust, deep behind everything.\\n    vec2 b = world(px, 0.3) / 420.0;\\n    float band = exp(-pow((b.x * 0.55 + b.y * 0.85 - 0.9 + 0.35 * fbm3(b * 0.7)) * 2.2, 2.0));\\n    float haze = band * (0.55 + 0.45 * fbm(b * 2.3)) * smoothstep(-0.3, 0.4, fbm3(b * 4.0 + 3.0));\\n    vec3 neb = themed(0.0, 0.9, 0.42) * haze * 0.10 + themed(0.06, 0.8, 0.5) * haze * haze * 0.05;\\n    // Light added on top of the card. At full strength a bright star is fully white.\\n    return glow(light * 0.8 * strength + neb * (0.4 + 0.6 * strength));\\n}\\n\",\n  \"galaxy\": \"// Galaxy goo: thick, glossy goo packed with holographic glitter, slowly oozing and folding over\\n// itself. Nebula colours glow where it's thick; dark lanes run through it like dust lanes in a\\n// galaxy. The glitter rides along with the goo, and each flake flashes as it tilts toward the light.\\n\\n// One sheet of glitter on a grid of `cell` pixels. `twist` turns the flakes as the goo moves.\\nvec3 glitter(vec2 gp, float cell, float chance, float rMin, float rMax, float t, float twist, float seed) {\\n    vec2 id = floor(gp / cell), f = fract(gp / cell);\\n    vec3 h = hash32(id + seed);\\n    if (h.x > chance) return vec3(0.0);\\n    vec2 at = 0.32 + 0.36 * hash22(id * 1.31 + seed);\\n    float d = length((f - at) * cell);\\n    float r = mix(rMin, rMax, h.y);\\n    float disc = smoothstep(r + 0.75, r - 0.35, d);\\n    if (disc <= 0.0) return vec3(0.0);\\n    // A flat flake catches the light only when it faces just right: mostly a dull glint, then a flash.\\n    float angle = h.z * TAU + t * (0.5 + 1.6 * h.y) + twist * (1.0 + 2.0 * h.z);\\n    float facing = 0.5 + 0.5 * cos(angle);\\n    float flash = 0.16 + 0.5 * facing * facing + 2.2 * pow(facing, 18.0);\\n    // Holographic flakes split the light into a rainbow that shifts as they tilt; some are silver.\\n    float kind = hash12(id * 2.7 + seed);\\n    vec3 col = kind < 0.28 ? vec3(1.0, 0.97, 0.92)\\n             : colorize(hsl2rgb(fract(h.z * 1.7 + 0.12 * facing + seed * 0.1), 0.95, 0.6), 0.22);\\n    return col * disc * flash;\\n}\\n\\n// A few hero flakes flare up with four soft spikes, like the brightest specks in the photo.\\nvec3 sparkles(vec2 gp, float t) {\\n    float cell = 64.0;\\n    vec2 id = floor(gp / cell);\\n    vec3 h = hash32(id + 71.0);\\n    if (h.x > 0.42) return vec3(0.0);\\n    vec2 at = (id + 0.3 + 0.4 * hash22(id + 13.0)) * cell;\\n    vec2 d = gp - at;\\n    float s = fract(t / (3.0 + 4.0 * h.y) + h.z);\\n    float flash = smoothstep(0.0, 0.12, s) * smoothstep(0.38, 0.12, s);\\n    float spikes = exp(-abs(d.x) * 1.2) * exp(-abs(d.y) * 0.28) + exp(-abs(d.y) * 1.2) * exp(-abs(d.x) * 0.28);\\n    float core = exp(-dot(d, d) / 1.6);\\n    vec3 col = mix(vec3(1.0), hsl2rgb(h.z, 0.9, 0.7), 0.35);\\n    return col * flash * (core * 1.4 + spikes * 0.7);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    float slow = t * 0.55;\\n    vec2 w = world(px, 1.0);\\n    vec2 p = w / 240.0;\\n    // Viscous flow: two layers of domain warping, each drifting on its own, fold the goo over itself.\\n    vec2 q = vec2(fbm3(p + vec2(0.11, 0.07) * slow), fbm3(p + vec2(5.2, 1.3) + vec2(-0.08, 0.10) * slow));\\n    vec2 r = vec2(fbm(p + 2.0 * q + vec2(1.7, 9.2) + 0.09 * slow), fbm(p + 2.0 * q + vec2(8.3, 2.8) - 0.07 * slow));\\n    float h = fbm(p + 2.3 * r);\\n\\n    float thick = smoothstep(-0.4, 0.5, h);\\n    // Dark lanes: ribbons along one contour of the goo, so they curl and stretch with it.\\n    float lane = 1.0 - smoothstep(0.03, 0.15, abs(h + 0.04 + 0.1 * q.x));\\n\\n    // The goo glows from within where it's thick, in nebula colours around the card's hue.\\n    float neb = smoothstep(-0.1, 0.75, h);\\n    vec3 body = themed(0.0, 0.8, 0.02);\\n    body += themed(0.0, 1.25, 0.3) * neb * 0.55;\\n    body += themed(0.13, 1.15, 0.36) * smoothstep(0.1, 0.7, r.x + 0.25) * neb * 0.4;\\n    body += themed(-0.12, 1.1, 0.32) * smoothstep(0.1, 0.7, 0.25 - r.y) * neb * 0.3;\\n    body *= 1.0 - 0.85 * lane;\\n\\n    // The glitter is carried by the flow, so it streams and swirls with the goo. The carrying\\n    // field is the smooth one (q), so flakes travel without being smeared into streaks.\\n    vec2 gp = w + q * 80.0 + r * 14.0;\\n    float twist = 5.0 * (r.x + r.y);\\n    float dens = (1.0 - 0.92 * lane) * mix(0.45, 1.0, thick);\\n    vec3 sparkle = glitter(gp, 3.4, 0.6 * dens, 0.35, 0.8, t, twist, 1.0)\\n                 + glitter(gp + 1.7, 7.5, 0.55 * dens, 0.7, 1.45, t * 0.8, twist, 2.0) * 0.9\\n                 + glitter(gp * 0.92 + 40.0, 15.0, 0.4 * dens, 1.0, 1.9, t * 0.6, twist, 3.0) * 0.8\\n                 + sparkles(gp, t) * dens;\\n\\n    // A wet sheen across the goo's surface, from its slope.\\n    vec3 n = normalize(vec3(-dFdx(h) * 70.0, -dFdy(h) * 70.0, 1.0));\\n    vec3 halfway = normalize(vec3(-0.35, -0.45, 1.0));\\n    float sheen = pow(max(dot(n, halfway), 0.0), 70.0) * 0.35 + pow(max(dot(n, halfway), 0.0), 8.0) * 0.04;\\n\\n    vec4 goo = laid(body, 0.55);\\n    vec3 added = sparkle * mix(0.2, 1.25, rise()) + vec3(sheen) * mix(0.3, 1.0, strength) * themed(0.0, 0.3, 0.9);\\n    return vec4(goo.rgb + added / goo.a, goo.a);\\n}\\n\",\n  \"lava\": \"// Lava: a slow, thick flow. Plates of cooled crust ride on molten rock and glow along their cracks;\\n// where it's hottest the crust melts away, and bubbles swell, stretch thin and pop.\\n// Hot is the card's colour pushed toward white; cooling is the card's colour sinking to black.\\n\\n// Temperature 0 (cold crust) to 1 (white hot) as colour.\\nvec3 heatColor(float T) {\\n    T = clamp(T, 0.0, 1.0);\\n    vec3 c = mix(themed(-0.03, 0.6, 0.014), themed(-0.035, 1.5, 0.15), smoothstep(0.02, 0.3, T));\\n    c = mix(c, themed(-0.01, 1.6, 0.4), smoothstep(0.22, 0.55, T));\\n    c = mix(c, themed(0.045, 1.6, 0.6), smoothstep(0.5, 0.82, T));\\n    c = mix(c, themed(0.08, 1.2, 0.88), smoothstep(0.8, 1.05, T));\\n    return c;\\n}\\n\\n// Distance to the nearest crack between crust plates (cells of a jittered grid) and the cell's id.\\nvec3 plates(vec2 p) {\\n    vec2 id = floor(p), f = fract(p);\\n    float d1 = 8.0, d2 = 8.0;\\n    vec2 best = vec2(0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 o = vec2(float(i), float(j));\\n            vec2 at = o + 0.15 + 0.7 * hash22(id + o);\\n            float d = length(f - at);\\n            if (d < d1) { d2 = d1; d1 = d; best = id + o; }\\n            else if (d < d2) { d2 = d; }\\n        }\\n    }\\n    return vec3(d2 - d1, best);\\n}\\n\\n// Bubbles on a grid of cells, carried by the flow. Each swells over a few seconds, then pops.\\n// Returns: x the extra heat, y the shading (dome shadow), z the glint.\\nvec3 bubbles(vec2 w, float t, float molten) {\\n    float cell = 64.0;\\n    vec2 g = w / cell, id = floor(g), f = fract(g);\\n    vec3 acc = vec3(0.0, 0.0, 0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 o = vec2(float(i), float(j));\\n            vec3 h = hash32(id + o + 17.0);\\n            if (h.x > 0.55) continue;\\n            vec2 at = o + 0.3 + 0.4 * hash22(id + o + 3.0);\\n            vec2 d = (f - at) * cell;\\n            float period = 4.0 + 6.0 * h.y;\\n            float s = fract(t / period + h.z);\\n            float big = (7.0 + 11.0 * h.x / 0.55);\\n            if (s < 0.86) {\\n                // Swelling: a dome whose skin thins (and glows hotter) as it grows.\\n                float grow = smoothstep(0.0, 0.86, s);\\n                float R = big * pow(grow, 0.7);\\n                float r = length(d) / max(R, 0.001);\\n                if (r < 1.25) {\\n                    float dome = sqrt(max(0.0, 1.0 - r * r));\\n                    float skin = smoothstep(1.0, 0.0, r) * grow;\\n                    float rim = smoothstep(0.75, 1.0, r) * smoothstep(1.25, 1.0, r);\\n                    acc.x += (0.28 * skin * dome) * molten;\\n                    acc.y += rim * 0.55 * grow * molten;\\n                    vec2 gl = d / max(R, 0.001) - vec2(-0.32, -0.38);\\n                    acc.z += exp(-dot(gl, gl) * 30.0) * grow * molten;\\n                }\\n            } else {\\n                // Popping: a bright ring runs outward and fades, leaving a hot spot.\\n                float k = (s - 0.86) / 0.14;\\n                float R = big * (1.0 + 1.1 * k);\\n                float ring = exp(-pow((length(d) - R) / (1.2 + 2.0 * k), 2.0)) * (1.0 - k);\\n                acc.x += (ring * 0.45 + 0.25 * (1.0 - k) * exp(-dot(d, d) / (big * big))) * molten;\\n            }\\n        }\\n    }\\n    return acc;\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    float slow = t * 0.22;\\n    vec2 w = world(px, 1.0);\\n    vec2 p = w / 260.0;\\n    // Convection: a slow, folding domain warp, so the hot rivers creep and stretch like a thick fluid.\\n    vec2 q = vec2(fbm3(p + vec2(0.0, slow * 0.5)), fbm3(p + vec2(3.1, 7.4) - vec2(slow * 0.4, 0.0)));\\n    float heat = 0.5 + 0.55 * fbm(p * 1.1 + 1.5 * q + vec2(slow * 0.15, -slow * 0.1));\\n    // Crust: plates in coordinates bent by the same flow, so they shear and drift on the melt.\\n    // Each plate is a little hotter or cooler than the next, so the shore follows their edges.\\n    vec3 pl = plates(w / 50.0 + 1.3 * q + vec2(0.0, slow * 0.3));\\n    float crack = pl.x;\\n    float level = heat + 0.12 * (hash12(pl.yz) - 0.5);\\n    float crusted = smoothstep(0.545, 0.505, level);\\n\\n    // The melt: ropy folds dragged along by the flow, and dark skins of half-cooled lava floating on it.\\n    vec2 fp = w / 24.0 + 3.0 * q;\\n    float folds = gnoise(vec2(fp.x * 0.55, fp.y * 1.7 - slow * 2.0) + 1.6 * vec2(gnoise(fp * 0.25), gnoise(fp * 0.25 + 5.0)));\\n    float skin = smoothstep(0.05, 0.4, fbm3(w / 40.0 + 2.2 * q + slow * 0.5)) * smoothstep(0.66, 0.5, heat);\\n    // Bright veins where the melt is sheared thin and hot.\\n    float vein = pow(1.0 - abs(gnoise(fp * 0.7 + 3.0 * q)), 10.0);\\n    float moltenT = 0.42 + 0.5 * smoothstep(0.52, 0.85, heat) + 0.16 * folds + 0.22 * vein - 0.32 * skin;\\n\\n    // Crust: dark, rough basalt. It glows dull red near the shore, where it's thin, and along its cracks.\\n    float rock = fbm3(w / 6.5 + pl.yz * 7.0);\\n    float shore = smoothstep(0.39, 0.53, level);\\n    float crustT = 0.035 + 0.035 * rock + 0.16 * shore * shore;\\n    float seam = smoothstep(0.035 + 0.04 * shore, 0.0, crack);\\n    crustT += (0.5 * seam + 0.22 * exp(-crack * 16.0)) * (0.35 + 0.9 * heat);\\n    // Where crust meets melt, the plate's edge curls up dark.\\n    float lip = smoothstep(0.03, 0.0, abs(level - 0.525));\\n\\n    float T = mix(moltenT, crustT, crusted) - 0.2 * lip;\\n    vec3 b = bubbles(w + 18.0 * q, t * 0.8, smoothstep(0.55, 0.72, heat) * (1.0 - crusted) * (1.0 - skin));\\n    T += b.x;\\n\\n    vec3 col = heatColor(T);\\n    col *= 1.0 - 0.6 * b.y;\\n    // Rocky relief catches a little light on the crust.\\n    col += themed(0.0, 0.3, 0.5) * 0.045 * crusted * clamp(rock * 1.5, 0.0, 1.0);\\n    // Glow from the melt spilling onto the crust beside it (a cheap bloom).\\n    col += heatColor(0.7) * 0.12 * shore * crusted;\\n    col += vec3(1.0, 0.95, 0.9) * b.z * 0.5;\\n\\n    return laid(col, 0.3);\\n}\\n\",\n  \"soap\": \"// Soap film: the skin of a giant soap bubble, seen against the dark. Its colours are real\\n// thin-film interference: light reflecting off the film's front and back adds or cancels by\\n// wavelength, so each thickness shows its own colour. Gravity drains the film into slowly sinking\\n// bands, while surface tension stirs it into swirls (the Marangoni effect). Where it thins to a few\\n// nanometres it turns black, just before a bubble would burst.\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    vec2 p = w / 430.0;\\n    // Swirling: vortices that drift and turn, made by warping the plane with slowly moving noise.\\n    vec2 q = vec2(fbm3(p + vec2(0.0, 0.06 * t)), fbm3(p + vec2(4.7, 1.9) - vec2(0.05 * t, 0.0)));\\n    vec2 r = vec2(fbm(p + 1.9 * q + vec2(1.3, 7.1) + 0.04 * t), fbm(p + 1.9 * q + vec2(6.2, 2.4) - 0.035 * t));\\n    float swirl = fbm(p * 1.3 + 2.1 * r);\\n    // Thickness in nanometres: bands stacked by gravity (thicker lower down), sinking as it drains,\\n    // bent by the swirls.\\n    float band = w.y / 330.0 + 0.9 * swirl + 0.45 * r.x - 0.05 * t;\\n    float d = 260.0 + 210.0 * sin(TAU * band) + 90.0 * fbm3(p * 2.5 + r * 2.0);\\n    d = max(d, 0.0);\\n    vec3 film = thinFilm(d, 1.33);\\n    // Thin spots go black: the film reflects nothing below about 30 nm.\\n    float black = smoothstep(55.0, 20.0, d);\\n    film *= 1.0 - black;\\n    // Fine turbulence threads through the colour, like the streaks in a real film.\\n    film *= 0.9 + 0.2 * smoothstep(-0.4, 0.6, gnoise(w / 22.0 + r * 5.0));\\n    // A real film's colours are deep; stretch the contrast so they read that way on a dark card.\\n    film = pow(film, vec3(1.5)) * 1.6;\\n    film = colorize(film, 0.16);\\n    // The film is clear: what we see is its reflection of a soft window light, strongest at the top.\\n    vec2 uv = px / size;\\n    float lit = 0.55 + 0.45 * smoothstep(1.1, 0.0, uv.y) ;\\n    float window = exp(-pow((uv.x - 0.28) * 3.0, 2.0) - pow((uv.y - 0.18) * 4.0, 2.0));\\n    vec3 col = film * lit * 0.85 + vec3(0.9, 0.95, 1.0) * window * 0.07;\\n    return laid(themed(0.0, 0.6, 0.03) + col, 0.16);\\n}\\n\",\n  \"ink\": \"// Ink in water: two inks dropped into a dark tank, billowing and curling. The water carries them\\n// in eddies that fold the clouds into thin, bright tendrils; thick ink swallows the light, while\\n// the thin wisps at its edges scatter it and glow.\\n\\n// How much ink there is at p: clouds advected through a few rounds of eddies.\\nfloat inkCloud(vec2 p, float t, float seed, out float wisp) {\\n    vec2 q = p;\\n    // Each round moves the point along a slowly changing swirl, the way eddies stir dye.\\n    for (int i = 0; i < 4; i++) {\\n        float k = float(i) + 1.0;\\n        q += 0.32 / k * vec2(gnoise(q * 1.6 * k + vec2(seed, t * 0.07 * k)),\\n                             gnoise(q * 1.6 * k + vec2(t * 0.06 * k, seed + 4.0)));\\n    }\\n    float body = fbm(q * 1.1 + seed);\\n    // Ridged noise: long thin filaments where the flow stretched the ink.\\n    float ridge = 1.0 - abs(gnoise(q * 3.2 + seed * 1.3));\\n    wisp = pow(ridge, 6.0) * smoothstep(-0.35, 0.15, body);\\n    return smoothstep(0.02, 0.6, body);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase * 0.9;\\n    vec2 w = world(px, 1.0);\\n    vec2 p = w / 260.0;\\n    float wa, wb;\\n    // Ink sinks: the clouds slide slowly down through the water as they spread.\\n    float a = inkCloud(p + vec2(0.0, -0.025 * t), t, 1.0, wa);\\n    float b = inkCloud(p * 0.85 + vec2(3.7, -0.02 * t + 1.9), t, 7.0, wb);\\n    vec3 inkA = themed(0.0, 1.0, 0.5);\\n    vec3 inkB = themed(0.45, 0.95, 0.55);\\n    vec3 water = themed(0.0, 0.55, 0.035);\\n    // Scattering: thin ink glows (it scatters light toward us); thick ink is deep and saturated.\\n    vec3 col = water;\\n    col = mix(col, inkA * 0.35, a * 0.85);\\n    col += inkA * 1.4 * a * (1.0 - a) + inkA * wa * 0.9;\\n    col = mix(col, inkB * 0.3, b * 0.6 * (1.0 - 0.5 * a));\\n    col += inkB * 1.2 * b * (1.0 - b) * (1.0 - 0.6 * a) + inkB * wb * 0.7;\\n    // Where the two inks meet, they mix into a third colour at the boundary.\\n    col += themed(0.2, 1.0, 0.6) * a * b * 0.5;\\n    // Light falls from above and fades with depth.\\n    float depth = 0.65 + 0.35 * smoothstep(1.0, 0.0, px.y / size.y);\\n    col *= depth;\\n    return laid(col, 0.3);\\n}\\n\",\n  \"opal\": \"// Black opal: play-of-colour. Inside an opal, tiny spheres of silica sit in regular grains; each\\n// grain diffracts one colour of light, set by its spacing and the angle you look at it from. As\\n// the stone tilts (the animation), grains flash on and off and their colours slide along the\\n// spectrum, over a dark body with a little milky haze. A polished dome catches a soft highlight.\\n\\n// The grains: cells of a jittered grid whose borders are bent, giving the patchwork (\\\"harlequin\\\")\\n// and flame shapes of real opal. Returns the nearest grain's id (xy) and the distance to its border (z).\\nvec3 grains(vec2 p) {\\n    vec2 id = floor(p), f = fract(p);\\n    float d1 = 8.0, d2 = 8.0;\\n    vec2 best = vec2(0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 o = vec2(float(i), float(j));\\n            vec2 at = o + 0.5 + 0.45 * (hash22(id + o + 2.0) - 0.5) * 2.0;\\n            vec2 dv = f - at;\\n            float d = dot(dv, dv);\\n            if (d < d1) { d2 = d1; d1 = d; best = id + o; }\\n            else if (d < d2) { d2 = d; }\\n        }\\n    }\\n    return vec3(best, sqrt(d2) - sqrt(d1));\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    // Bend the grain borders with smooth noise so they look grown, not tiled.\\n    vec2 bend = vec2(fbm3(w / 160.0), fbm3(w / 160.0 + 7.3));\\n    // Grains grow drawn out along the stone's layers, which gives the flame shapes.\\n    vec2 gp = vec2(w.x / 40.0, w.y / 24.0) + 2.2 * bend;\\n    vec3 g = grains(gp);\\n    vec3 h = hash32(g.xy);\\n    // Each grain's lattice: its spacing (which colours it can show) and which way it faces.\\n    // Neighbouring grains grew alike, so spacing drifts slowly across the stone.\\n    float spacing = 0.55 + 0.55 * (0.5 + 0.5 * fbm3(g.xy / 7.0)) + 0.3 * h.x;\\n    vec2 facing = (hash22(g.xy + 9.0) - 0.5) * 1.7;\\n    // The tilt of the stone: a slow sway, plus the curve of the polished dome across the card.\\n    vec2 uv = px / size - 0.5;\\n    vec2 tilt = 0.6 * vec2(sin(t * 0.21) + 0.4 * sin(t * 0.53 + 1.0), cos(t * 0.17) + 0.4 * sin(t * 0.41 + 2.0)) + uv * vec2(0.9, 0.6);\\n    // Inside a grain the angle changes a little from side to side, so its colour runs in a gradient.\\n    vec2 inGrain = fract(gp) - 0.5;\\n    vec2 view = tilt + inGrain * 0.55;\\n    // Bragg's law: the colour moves with the angle; brightness peaks when the lattice faces you.\\n    float align = 1.0 - length(facing - view * 0.8) * 0.7;\\n    float flash = smoothstep(0.0, 0.9, align);\\n    flash = flash * flash;\\n    float hueShift = spacing * 1.05 + 0.25 * dot(facing - view, vec2(0.7, 0.7));\\n    vec3 fire = hsl2rgb(fract(tone.x + hueShift - 0.35), 0.95, 0.55);\\n    fire = colorize(fire, 0.15);\\n    // Faint rolling bands across each grain, and pinpoints of colour (pinfire).\\n    float ang = h.y * PI;\\n    float stria = 0.85 + 0.15 * sin(dot(w, vec2(cos(ang), sin(ang))) * (0.35 + 0.3 * h.z) + 4.0 * bend.x + t * 0.3);\\n    vec2 pc = floor(w / 5.0);\\n    vec2 pin = (fract(w / 5.0) - 0.25 - 0.5 * hash22(pc + 3.0)) * 5.0;\\n    float pins = exp(-dot(pin, pin) * 1.5) * step(0.88, hash12(pc)) * smoothstep(0.2, 0.8, align);\\n    // Borders between grains are a touch darker.\\n    float edge = smoothstep(0.0, 0.05, g.z);\\n    vec3 body = themed(0.0, 0.5, 0.025) + themed(0.0, 0.25, 0.1) * 0.35 * smoothstep(-0.2, 0.6, fbm(w / 90.0));\\n    vec3 col = body + fire * (flash * stria * (0.65 + 0.35 * edge) * 1.25 + pins * 0.6);\\n    // A polished dome: one broad, soft highlight that slides as the stone tilts.\\n    vec2 hl = uv - vec2(-0.18, -0.3) + tilt * 0.12;\\n    col += vec3(0.9, 0.93, 1.0) * exp(-dot(hl, hl) * 9.0) * 0.07;\\n    return laid(col, 0.2);\\n}\\n\",\n  \"bismuth\": \"// Bismuth: lab-grown bismuth crystals. They grow as hoppers, square spirals of stepped terraces\\n// that are hollow in the middle, and a film of oxide only nanometres thick colours them by\\n// thin-film interference: gold, magenta, blue and green, changing with the film's thickness from\\n// step to step. A light circles slowly overhead, so glints run along the terrace edges and the\\n// colours shift with the angle, as they do when you turn a real crystal in your hand.\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    float cell = 175.0;\\n    vec2 g = w / cell, id = floor(g), f = fract(g);\\n    // Crystals overlap; the tallest one at this spot is the one we see.\\n    float top = -1.0;\\n    vec2 local = vec2(0.0);\\n    float cheb = 0.0, steps = 6.0, size_ = 1.0;\\n    vec2 who = vec2(0.0);\\n    float turn = 0.0;\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 o = vec2(float(i), float(j));\\n            vec3 h = hash32(id + o + 5.0);\\n            vec2 at = o + 0.5 + 0.5 * (hash22(id + o + 1.0) - 0.5);\\n            float s = 0.4 + 0.22 * h.x;   // small enough that no corner reaches past the cells searched\\n            // Crystals from one melt grow roughly lined up, each a little askew.\\n            float a = 0.35 + (h.y - 0.5) * 0.5 + step(0.8, h.y) * 0.6;\\n            mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));\\n            vec2 l = rot * (f - at) / s;\\n            float c = max(abs(l.x), abs(l.y));\\n            if (c < 1.0) {\\n                float n = 4.0 + floor(h.z * 4.0);\\n                // Hopper growth: the rim is highest and each step inward is lower.\\n                float height = h.z * 0.6 + floor(c * n) / n;\\n                if (height > top) { top = height; local = l; cheb = c; steps = n; size_ = s; who = id + o; turn = a; }\\n            }\\n        }\\n    }\\n    vec3 base = themed(0.0, 0.25, 0.05) * (0.7 + 0.3 * fbm3(w / 14.0));\\n    if (top < 0.0) {\\n        return laid(base, 0.4);\\n    }\\n    float terrace = cheb * steps;\\n    float step_ = floor(terrace), inStep = fract(terrace);\\n    // The riser at the inner edge of each step faces inward; the treads face up.\\n    vec2 axis = abs(local.x) > abs(local.y) ? vec2(sign(local.x), 0.0) : vec2(0.0, sign(local.y));\\n    float a = -turn;\\n    vec2 out_ = mat2(cos(a), -sin(a), sin(a), cos(a)) * axis;\\n    float riser = smoothstep(0.16, 0.0, inStep);\\n    vec3 n = normalize(mix(vec3(0.0, 0.0, 1.0), vec3(-out_ * 0.95, 0.3), riser));\\n    // The light circles overhead.\\n    vec3 L = normalize(vec3(cos(t * 0.23) * 0.75, sin(t * 0.23) * 0.75, 0.8));\\n    vec3 V = vec3(0.0, 0.0, 1.0);\\n    float diff = max(dot(n, L), 0.0);\\n    float spec = pow(max(dot(reflect(-L, n), V), 0.0), 26.0);\\n    // Oxide thickness: thicker toward the rim (the oldest metal), varying step to step and crystal\\n    // to crystal. Seen at an angle the film looks thinner, so colours slide as the light moves.\\n    float k = hash12(who + step_ * 1.7);\\n    float d = 70.0 + 330.0 * fract(0.6 * cheb + 0.55 * k + 0.3 * hash12(who)) + 40.0 * fbm3(w / 40.0);\\n    d *= 1.0 - 0.18 * (1.0 - dot(n, L));\\n    vec3 film = thinFilm(d, 2.4);\\n    film = colorize(mix(vec3(0.5), pow(film, vec3(1.3)) * 1.5, 0.92), 0.14);\\n    // Bismuth is a metal: the colour is in its reflection, so it's bright on the lit faces and dark\\n    // in the steps' shadows.\\n    vec3 col = film * (0.1 + 1.0 * diff) * (1.0 - 0.55 * riser * (1.0 - diff)) + vec3(1.0) * spec * 0.6 * (0.4 + 0.6 * riser);\\n    // The hollow at the heart of the hopper is deep and dark.\\n    col *= smoothstep(0.0, 1.5 / steps, cheb);\\n    // Fine growth lines along each tread.\\n    col *= 0.88 + 0.12 * sin(inStep * PI * 6.0);\\n    // A dark gap where a crystal meets the one beneath it.\\n    col *= smoothstep(1.0, 0.965, cheb);\\n    return laid(col, 0.16);\\n}\\n\",\n  \"aurora\": \"// Aurora: curtains of light over a dark sky. A real aurora hangs along the Earth's magnetic field\\n// from a sharp, bright lower edge (where the incoming particles stop) and fades upward; its colour\\n// changes with height, green low down and red at the top, from oxygen glowing at different altitudes.\\n// Here the lower edge is the card's colour and the tops turn toward a neighbouring hue. Each curtain\\n// folds and ripples, fine rays run up through it and drift along it, and brightenings travel its length.\\n\\n// Faint stars behind, on a jittered grid; a few dim in and out.\\nvec3 auroraStars(vec2 p, float t) {\\n    float cell = 34.0;\\n    vec2 id = floor(p / cell), f = fract(p / cell);\\n    vec3 h = hash32(id + 41.0);\\n    if (h.x > 0.45) return vec3(0.0);\\n    vec2 d = (f - 0.15 - 0.7 * hash22(id + 2.7)) * cell;\\n    float r = 0.55 + 0.7 * h.y * h.y;\\n    float tw = 0.75 + 0.25 * sin(t * (0.8 + h.z * 1.6) + h.x * 40.0);\\n    return vec3(0.85, 0.9, 1.0) * (0.25 + 0.6 * h.z) * tw * exp(-dot(d, d) / (r * r));\\n}\\n\\n// Height of curtain `k`'s lower edge at `x`: broad folds that sway slowly, and smaller ripples that run along it.\\nfloat edgeY(float x, float k, vec3 h, float t, float spacing) {\\n    return (k + 0.55 + 0.2 * (h.x - 0.5)) * spacing\\n         + 95.0 * sin(x / (260.0 + 240.0 * h.z) + h.y * TAU + t * 0.04)\\n         + 80.0 * fbm3(vec2(x / 420.0, t * 0.035 + k * 1.7))\\n         + 26.0 * gnoise(vec2(x / 150.0 - t * 0.12, k * 3.1))\\n         + 7.0 * gnoise(vec2(x / 45.0 - t * 0.3, k * 7.0));\\n}\\n\\n// One curtain: `k` is its row in the sky. Returns its light.\\nvec3 curtain(vec2 w, float k, float t) {\\n    float spacing = 300.0;\\n    vec3 h = hash32(vec2(k, 7.3));\\n    float x = w.x + h.y * 900.0;\\n    float edge = edgeY(x, k, h, t, spacing);\\n    float d = edge - w.y;                    // how far above the edge (y grows downward)\\n    if (d < -60.0 || d > 600.0 || h.z < 0.25) return vec3(0.0);   // some rows have no curtain\\n    // Where the curtain folds it's seen edge-on, so more of it lines up: brighter there.\\n    float slope = (edgeY(x + 3.0, k, h, t, spacing) - edgeY(x - 3.0, k, h, t, spacing)) / 6.0;\\n    float edgeOn = 1.0 + 1.4 * min(abs(slope), 1.5);\\n    // Curtains come and go along their length.\\n    float env = smoothstep(-0.35, 0.45, gnoise(vec2(x / 520.0 + t * 0.02, k * 1.3)));\\n    float tall = 70.0 + 110.0 * h.z;\\n    // Rays: fine streaks that slide along the curtain, bent a little as it sways.\\n    float rx = x / 9.0 - t * 0.7 + 14.0 * gnoise(vec2(x / 260.0, t * 0.04));\\n    float rays = 0.2 + 0.8 * smoothstep(-0.25, 0.9, gnoise(vec2(rx, d / 520.0 + k)));\\n    rays *= 0.7 + 0.3 * smoothstep(-0.5, 0.7, gnoise(vec2(x / 32.0 + t * 0.1, k)));\\n    // A bright band along the edge, rays rising from it, and a faint glow just below.\\n    float below = smoothstep(-6.0, 2.0, d);\\n    float band = exp(-max(d, 0.0) / 26.0);\\n    float upper = exp(-max(d, 0.0) / tall);\\n    float body = below * (0.6 * band * (0.7 + 0.3 * rays) + 0.6 * upper * rays)\\n               + (1.0 - below) * 0.22 * exp(d / 16.0);\\n    // Brightenings that travel along the curtain.\\n    float pulse = 0.65 + 0.5 * smoothstep(-0.2, 0.8, gnoise(vec2(x / 230.0 - t * 0.45, k * 2.3)));\\n    // Colour by height: the card's colour at the edge, toward the next hue (and dimmer) higher up,\\n    // with a thin, warmer fringe right at the bottom, as real curtains often show.\\n    float up = smoothstep(0.0, tall * 1.2, d);\\n    vec3 col = mix(themed(0.0, 1.25, 0.62), themed(0.17, 1.1, 0.45), up);\\n    col = mix(col, themed(-0.1, 1.3, 0.62), smoothstep(9.0, 0.0, d) * below * 0.4);\\n    return col * body * pulse * env * edgeOn;\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    // The night sky, deep and faintly tinted.\\n    vec3 sky = themed(0.05, 0.5, 0.022);\\n    vec3 light = vec3(0.0);\\n    float row = floor(w.y / 300.0);\\n    // A pixel is lit by the curtains whose edges are below it, within a couple of rows; a fold can carry\\n    // the row above's edge past the line, so that one is looked at too.\\n    for (int i = -1; i <= 2; i++) light += curtain(w, row + float(i), t);\\n    // Airglow: the whole sky picks up a soft wash of the aurora's colour.\\n    sky += themed(0.05, 0.9, 0.5) * 0.04 * (0.6 + 0.4 * fbm3(w / 400.0 + t * 0.02));\\n    vec3 stars = auroraStars(world(px, 0.35), t) * (1.0 - clamp(luma(light) * 3.0, 0.0, 1.0));\\n    vec3 col = sky + stars * 0.55 + light * 1.25;\\n    return laid(col, 0.3);\\n}\\n\",\n  \"rain\": \"// Rain on a window at night. Behind the glass, out of focus, a city's lights blur into soft discs:\\n// street lamps, windows, signs and cars, some in the card's colour. On the glass, in focus, rain:\\n// small drops that bead up and slowly dry, and big ones that hold, then slip down in jerks and leave a\\n// trail of droplets behind. Each drop is a tiny lens, so it shows a small, upside-down, sharper view of\\n// the lights behind it, with a dark rim and a glint.\\n\\n// One layer of blurred lights on a grid of `cell` pixels; `blur` widens each light into its disc.\\n// A disc stays under a cell wide, so the cells around a pixel hold every disc that can reach it.\\nvec3 lights(vec2 p, float cell, float seed, float blur, float t) {\\n    vec2 id = floor(p / cell), f = fract(p / cell);\\n    vec3 sum = vec3(0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 o = vec2(float(i), float(j));\\n            vec3 h = hash32(id + o + seed);\\n            if (h.x > 0.42) continue;\\n            vec2 at = (o + 0.1 + 0.8 * hash22(id + o + seed + 7.0)) * cell;\\n            float r = (0.2 + 0.45 * h.y * h.y) * cell * blur;\\n            float d = length(f * cell - at);\\n            // A defocused light is a disc, a little brighter at its rim, with a soft edge, and the\\n            // brightest ones bloom a little past it.\\n            float disc = smoothstep(r, r - 2.5 - 0.1 * r, d) * (0.7 + 0.3 * smoothstep(r * 0.4, r, d));\\n            disc += 0.25 * h.z * h.z * exp(-max(d - r, 0.0) / (0.25 * r + 2.0)) * step(r - 1.0, d);\\n            float pick = hash12(id + o + seed + 4.4);\\n            vec3 c = pick < 0.35 ? themed(0.0, 1.1, 0.6)\\n                   : pick < 0.6 ? vec3(1.0, 0.68, 0.3)      // sodium street lamps\\n                   : pick < 0.78 ? vec3(0.95, 0.93, 0.88)   // white lights\\n                   : pick < 0.9 ? vec3(1.0, 0.25, 0.2)      // tail lights\\n                   : themed(0.3, 1.0, 0.6);\\n            float flick = 0.85 + 0.15 * sin(t * (0.6 + h.z * 2.0) + h.x * 50.0);\\n            sum += c * disc * (0.12 + 0.88 * h.z * h.z) * flick;\\n        }\\n    }\\n    return sum;\\n}\\n\\n// The city behind the glass; `blur` 1 is the out-of-focus view, smaller is sharper (through a drop).\\nvec3 city(vec2 p, float blur, float t) {\\n    vec3 c = themed(0.02, 0.6, 0.03) + themed(0.0, 0.8, 0.12) * smoothstep(-0.3, 1.2, gnoise(p / 500.0)) * 0.35;\\n    c += lights(p, 64.0, 1.0, blur, t) * 0.5;\\n    c += lights(p, 41.0, 17.0, blur, t) * 0.32;\\n    return c;\\n}\\n\\n// A drop at `center` with radius `r`: if `p` is inside, returns its lens offset (xy), its rim (z) and 1 (w).\\nvec4 drop(vec2 p, vec2 center, float r) {\\n    vec2 d = (p - center) / r;\\n    d.y *= d.y > 0.0 ? 0.85 : 1.15;            // weighed down: rounder below, narrower above\\n    float l = length(d);\\n    if (l > 1.0) return vec4(0.0);\\n    return vec4(d, smoothstep(0.55, 1.0, l), 1.0);\\n}\\n\\n// Where a big drop's path is across the glass at height `y`: its column, wandering a little side to side.\\nfloat lane(float c, vec3 h, float y, float colW) {\\n    return (c + 0.5) * colW + (h.z - 0.5) * 20.0 + 7.0 * sin(y / 47.0 + h.x * 20.0) + 4.0 * sin(y / 19.0 + h.z * 9.0);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 g = world(px, 1.0);                   // the glass\\n    vec2 back = world(px, 0.35);               // the city, far away, drifts slower\\n    vec4 hit = vec4(0.0);\\n    float r = 0.0;\\n    float clear = 0.0;\\n\\n    // Big drops, one to a column: each waits, then slips down in a jerk, wandering a little side to side.\\n    float colW = 58.0;\\n    float ci = floor(g.x / colW);\\n    for (int k = -1; k <= 1; k++) {\\n        float c = ci + float(k);\\n        vec3 h = hash32(vec2(c, 3.3));\\n        float period = 760.0;\\n        float s = t * (0.18 + 0.25 * h.x) + h.y * 9.0;\\n        float y = (floor(s) + pow(fract(s), 5.0)) * (110.0 + 90.0 * h.z) + h.y * period;\\n        y = mod(y, period);\\n        float gy = g.y - y;\\n        gy = mod(gy + period * 0.5, period) - period * 0.5;\\n        float cy = g.y - gy;\\n        vec2 center = vec2(lane(c, h, cy, colW), cy);\\n        float br = 11.0 + 9.0 * h.x;\\n        // The path it has wiped clear of mist, narrowing and misting over again further up.\\n        if (gy < 0.0 && gy > -320.0) {\\n            float age = -gy / 320.0;\\n            float wide = br * (0.75 - 0.35 * age);\\n            clear = max(clear, smoothstep(wide, wide * 0.55, abs(g.x - lane(c, h, g.y, colW))) * (1.0 - age * age));\\n        }\\n        vec4 d = drop(g, center, br);\\n        if (d.w > 0.0) { hit = d; r = br; }\\n        // Its trail: droplets left behind on the path it took, smaller and fewer further up.\\n        if (gy < 0.0 && gy > -260.0) {\\n            float sp = 11.0 + 6.0 * h.y;\\n            float slot = floor(gy / sp);\\n            float keep = hash12(vec2(c, slot + floor(s) * 7.0));\\n            float age = -gy / 260.0;\\n            if (keep > 0.25 + 0.5 * age) {\\n                float ty = (slot + 0.5) * sp + cy;\\n                vec2 dc = vec2(lane(c, h, ty, colW), ty);\\n                float dr = (1.2 + 2.2 * hash12(vec2(slot, c))) * (1.0 - 0.6 * age);\\n                vec4 dd = drop(g, dc, dr);\\n                if (dd.w > 0.0) { hit = dd; r = dr; }\\n            }\\n        }\\n    }\\n\\n    // Small drops beaded all over the glass, each growing and drying on its own slow cycle.\\n    if (hit.w == 0.0) {\\n        float cell = 17.0;\\n        vec2 id = floor(g / cell);\\n        for (int j = -1; j <= 1; j++) {\\n            for (int i = -1; i <= 1; i++) {\\n                vec2 cid = id + vec2(float(i), float(j));\\n                vec3 h = hash32(cid + 61.0);\\n                if (h.x > 0.75) continue;\\n                float life = sin(t * (0.08 + 0.12 * h.y) + h.z * TAU) * 0.5 + 0.5;\\n                float sr = (1.4 + 4.6 * h.x * h.x) * smoothstep(0.1, 0.5, life);\\n                if (sr < 0.6) continue;\\n                vec4 d = drop(g, (cid + 0.15 + 0.7 * hash22(cid + 5.0)) * cell, sr);\\n                if (d.w > 0.0) { hit = d; r = sr; }\\n            }\\n        }\\n    }\\n\\n    vec3 col;\\n    if (hit.w > 0.0) {\\n        // Through a drop: a wide, upside-down, sharper view of what's behind it, gathered into a small\\n        // space so it looks brighter. Its upper rim is dark (light bounces away there); its lower rim\\n        // catches the light from above, and a glint sits near the top.\\n        vec3 seen = city(back - hit.xy * r * 12.0, 0.4, t) * 1.6 + themed(0.0, 0.5, 0.08);\\n        float upperRim = hit.z * smoothstep(0.2, -0.6, hit.y);\\n        float lowerRim = hit.z * smoothstep(0.1, 0.8, hit.y);\\n        col = seen * (1.0 - 0.8 * upperRim) * (1.0 - 0.6 * pow(hit.z, 4.0)) + themed(0.0, 0.4, 0.34) * lowerRim * 0.55;\\n        vec2 gl = hit.xy - vec2(-0.3, -0.5);\\n        col += vec3(1.0) * 0.75 * exp(-dot(gl, gl) * 30.0);\\n    } else {\\n        col = city(back, 1.0, t);\\n        // Where a drop has wiped the glass, the lights behind are a little sharper.\\n        if (clear > 0.01) col = mix(col, city(back, 0.8, t), clear);\\n        // Mist on the glass between the drops: it lifts the dark and dulls the lights, patchy, and is\\n        // wiped clear where a big drop has run.\\n        float mist = (0.55 + 0.45 * smoothstep(-0.4, 0.6, fbm3(g / 140.0))) * (1.0 - clear);\\n        col = mix(col, col * 0.7 + themed(0.0, 0.25, 0.13) * 0.35, mist * 0.6);\\n        col += themed(0.0, 0.2, 0.5) * 0.02 * mist * (0.5 + 0.5 * gnoise(g / 5.0));\\n    }\\n    return laid(col, 0.3);\\n}\\n\",\n  \"ferro\": \"// Ferrofluid: a pool of black magnetic liquid with a magnet moving slowly beneath it, seen at a low\\n// angle. Where the field is strong the surface rises into a hexagonal field of spikes (the Rosensweig\\n// instability): cones with sharp tips and concave flanks that grow, shrink and sway as the field\\n// changes; where it fades they sink back into a glossy, rippling pool. The liquid is as black and\\n// shiny as wet ink, so all you see is the studio around it reflected in its curves: two coloured\\n// softboxes, an overhead strip light and a bright point near the camera.\\n\\nconst float SPACING = 34.0;\\nconst float ROW = 14.7;            // rows of the hexagonal grid, foreshortened by the low view\\nconst float TILT = 0.52;           // how far the camera looks down (radians, about 30 degrees)\\n\\n// The studio, seen in a reflection heading in direction r (camera space: x right, y up, z toward you).\\n// The lights are far brighter than the room, as real softboxes are, so even a few percent of\\n// reflection shows them clearly.\\nvec3 studio(vec3 r) {\\n    vec3 col = themed(0.0, 0.4, 0.03) * (0.4 + 0.6 * max(r.y, 0.0));\\n    // A big glowing backdrop behind the pool: the pool mirrors it, and the spikes stand dark against it.\\n    col += themed(0.06, 0.9, 0.4) * smoothstep(0.55, 0.97, dot(r, normalize(vec3(0.0, 0.86, -0.5)))) * 5.0;\\n    // Two softboxes, small and bright: on each cone their reflection runs up the flank as a stripe.\\n    col += themed(0.0, 1.3, 0.62) * smoothstep(0.955, 0.985, dot(r, normalize(vec3(-0.62, 0.45, 0.64)))) * 16.0;\\n    col += themed(0.47, 1.1, 0.58) * smoothstep(0.96, 0.988, dot(r, normalize(vec3(0.7, 0.3, 0.65)))) * 11.0;\\n    // A long strip light overhead and behind: on the rippled pool it breaks into thin wavy lines.\\n    // It sits just past where the still pool would reflect it, so only the ripples catch it.\\n    col += vec3(0.85, 0.9, 1.0) * smoothstep(0.9955, 0.9992, dot(r, normalize(vec3(0.0, 0.784, -0.621)))) * 2.2;\\n    // A low backlight behind the pool, which outlines every spike in a thin bright rim.\\n    col += themed(0.1, 0.6, 0.8) * smoothstep(0.9, 0.975, dot(r, normalize(vec3(0.0, 0.2, -0.98)))) * 3.0;\\n    // The bright point of a lamp near the camera: a sharp glint on every tip that faces it.\\n    col += vec3(1.0) * pow(max(dot(r, normalize(vec3(-0.2, 0.25, 0.95))), 0.0), 260.0) * 14.0;\\n    return col;\\n}\\n\\n// How strongly the magnet pulls here: a broad, slow field, with a gentle pulse.\\nfloat pull(vec2 p, float t) {\\n    return smoothstep(-0.24, 0.26, fbm3(p / 340.0 + vec2(t * 0.035, -t * 0.028)) + 0.1 * sin(t * 0.45));\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    float ca = cos(TILT), sa = sin(TILT);\\n    // The flat pool: up, with small ripples, in camera space.\\n    float rip = fbm3(w / vec2(26.0, 11.0) + vec2(t * 0.12, t * 0.07));\\n    vec3 up = vec3(0.0, ca, sa);\\n    vec3 n = normalize(up + vec3(0.06 * rip, 0.0, 0.11 * fbm3(w / vec2(30.0, 13.0) - t * 0.08)));\\n    float covered = 0.0;\\n    float ao = 1.0;\\n    // Spikes: the nearer rows (lower on screen) are in front, so go from far to near and keep the last\\n    // one that covers this pixel. Tall spikes reach up over the rows behind them.\\n    // The field changes slowly (over hundreds of pixels), so it's read once here and used for every\\n    // spike near this pixel: cheap enough for a laptop's graphics.\\n    float a0 = (pull(w + vec2(0.0, 25.0), t) - 0.12) / 0.88;\\n    float row0 = floor(w.y / ROW);\\n    for (int k = 0; k < 6; k++) {\\n        float row = row0 + float(k);\\n        float shift = mod(row, 2.0) * 0.5;\\n        float col0 = floor(w.x / SPACING - shift + 0.5);\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 c = vec2((col0 + float(i) + shift) * SPACING, row * ROW);\\n            // Below a threshold field the surface stays smooth; above it, spikes grow with the field.\\n            float a = a0;\\n            if (a < 0.02) continue;\\n            float hgt = a * SPACING * 1.75;\\n            float R = SPACING * (0.26 + 0.24 * a);\\n            // Each spike sways a little, its tip more than its base.\\n            float sway = sin(t * 0.8 + c.x * 0.031 + c.y * 0.05) * R * 0.18 * a;\\n            float v = (c.y - w.y) / hgt;                  // 0 at the base, 1 at the tip\\n            if (v > 1.0 || v < -0.22) continue;\\n            float cx = c.x + sway * max(v, 0.0) * max(v, 0.0);\\n            float r = v >= 0.0 ? R * pow(1.0 - v, 1.7) : R * sqrt(max(0.0, 1.0 - pow(v / 0.22, 2.0)));\\n            float u = (w.x - cx) / max(r, 0.001);\\n            if (abs(u) >= 1.0) continue;\\n            // The cone's surface: around its axis by u, and leaning back by its flank's steepness,\\n            // which is steep near the tip and shallow at the skirt.\\n            float beta = v >= 0.0 ? mix(1.05, 0.22, pow(v, 0.6)) : mix(1.05, 1.45, -v / 0.22);\\n            float side = u, front = sqrt(1.0 - u * u);\\n            vec3 horiz = side * vec3(1.0, 0.0, 0.0) + front * vec3(0.0, -sa, ca);\\n            n = normalize(cos(beta) * horiz + sin(beta) * up);\\n            covered = 1.0;\\n            ao = mix(1.0, 0.5 + 0.5 * smoothstep(-0.2, 0.5, v), a);\\n        }\\n    }\\n    // Reflection of the studio, with a glossy dielectric's Fresnel: little head-on, a lot at a glance.\\n    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);\\n    float fres = 0.07 + 0.93 * pow(1.0 - max(n.z, 0.0), 5.0);\\n    vec2 uv = px / size;\\n    // Farther away (higher on the card) the pool is seen at a lower angle, so it mirrors more.\\n    vec3 col = studio(r) * fres * ao * mix(1.0, mix(1.35, 0.55, uv.y), 1.0 - covered);\\n    col = col / (1.0 + col * 0.5);\\n    col += themed(0.0, 0.5, 0.012);\\n    return laid(col, 0.55);\\n}\\n\",\n  \"pool\": \"// Pool light: the floor of a swimming pool on a sunny day. The ripples on the surface act as moving\\n// lenses that bend sunlight into a bright net of caustics on the tiles. Here the net is worked out\\n// the way the optics do it: light gathers where the surface curves to focus it, so brightness is how\\n// much each patch of light is squeezed (the inverse of the area it spreads over). Red and blue\\n// refract a little differently, so the brightest lines have faint coloured fringes. Through the\\n// moving water the tile grid itself wobbles.\\n\\nfloat surface(vec2 p, float t) {\\n    float h = 0.0;\\n    h += 0.22 * sin(dot(p, vec2(0.0402, 0.0161)) + t * 1.10);\\n    h += 0.20 * sin(dot(p, vec2(-0.0201, 0.0455)) + t * 0.93);\\n    h += 0.16 * sin(dot(p, vec2(0.0551, -0.0289)) + t * 1.37);\\n    h += 0.14 * sin(dot(p, vec2(-0.0383, -0.0478)) + t * 1.21);\\n    h += 0.42 * fbm3(p / 85.0 + vec2(t * 0.12, -t * 0.09));\\n    return h;\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    // Curvature of the surface from nine samples.\\n    float e = 3.0;\\n    float c = surface(w, t);\\n    float xp = surface(w + vec2(e, 0.0), t), xm = surface(w - vec2(e, 0.0), t);\\n    float yp = surface(w + vec2(0.0, e), t), ym = surface(w - vec2(0.0, e), t);\\n    float pp = surface(w + vec2(e, e), t), pm = surface(w + vec2(e, -e), t);\\n    float mp = surface(w + vec2(-e, e), t), mm = surface(w + vec2(-e, -e), t);\\n    float hxx = (xp - 2.0 * c + xm) / (e * e);\\n    float hyy = (yp - 2.0 * c + ym) / (e * e);\\n    float hxy = (pp - pm - mp + mm) / (4.0 * e * e);\\n    vec2 slope = vec2(xp - xm, yp - ym) / (2.0 * e);\\n    // How much the light is concentrated, for red, green and blue.\\n    vec3 k = vec3(0.97, 1.0, 1.035) * 880.0;\\n    vec3 det = (1.0 - k * hxx) * (1.0 - k * hyy) - k * k * hxy * hxy;\\n    // Where the determinant crosses zero the light folds over itself: the bright lines of the net.\\n    vec3 caus = min(1.0 / max(abs(det), vec3(0.04)), vec3(10.0));\\n    // The tiles, seen through the moving surface.\\n    vec2 tp = w + slope * 140.0;\\n    float tile = 26.0;\\n    vec2 g = tp / tile, id = floor(g), f = fract(g);\\n    vec2 edge = min(f, 1.0 - f) * tile;\\n    float grout = smoothstep(0.4, 1.6, min(edge.x, edge.y));\\n    float vary = hash12(id) * 0.12;\\n    vec3 tileCol = themed(-0.02 + vary * 0.2, 0.9, 0.5 + vary);\\n    vec3 groutCol = themed(0.0, 0.3, 0.72);\\n    vec3 floorCol = mix(groutCol, tileCol, grout);\\n    // Glaze: a faint sheen on each tile, darker toward its edges.\\n    floorCol *= 0.9 + 0.12 * smoothstep(0.0, 6.0, min(edge.x, edge.y));\\n    // Water absorbs red first, so the floor is tinted and dimmed by its depth.\\n    vec3 water = themed(0.0, 0.9, 0.22);\\n    vec3 lit = floorCol * (0.45 + 0.3 * caus) + vec3(1.0, 0.98, 0.9) * max(caus - 3.0, vec3(0.0)) * 0.04;\\n    vec3 col = mix(water, lit, 0.8);\\n    // Light dapples drifting overhead: shade from the surface's swells.\\n    col *= 0.85 + 0.15 * smoothstep(-0.6, 0.6, c);\\n    return laid(col * 0.85, 0.2);\\n}\\n\",\n  \"lamp\": \"// Lava lamp: blobs of wax in a coloured liquid, lit from a bulb below. Warmed at the bottom, the wax\\n// swells and rises, stretching as it goes; cooled at the top, it sinks again. Blobs that meet merge,\\n// and stretched ones pinch off into two, which falls out of how the wax's surface is drawn here: as\\n// one smooth field that every blob adds to (metaballs). The wax glows through where it's thin and\\n// catches the bulb's light on its lower side; the curved glass adds two long reflections.\\n\\n// The wax: the field, summed from blobs in lanes. Each blob's pull ends within its reach, so the\\n// pattern repeats cleanly.\\nfloat wax(vec2 p, float t) {\\n    float laneW = 130.0, period = 560.0;\\n    float lane = floor(p.x / laneW);\\n    float F = 0.0;\\n    for (int i = -1; i <= 1; i++) {\\n        for (int b = 0; b < 2; b++) {\\n            float L = lane + float(i);\\n            vec3 h = hash32(vec2(L, float(b) * 3.7 + 1.0));\\n            float s = t * (0.018 + 0.016 * h.z) + h.y;\\n            float rise = sin(TAU * s);\\n            float cx = (L + 0.5) * laneW + (h.x - 0.5) * 70.0 + 18.0 * sin(t * 0.21 + h.y * 9.0);\\n            float cy = period * (0.5 - 0.42 * rise) + h.z * 37.0;\\n            // Moving blobs stretch along their path; at the turns they round up.\\n            float stretch = 1.0 + 0.55 * abs(cos(TAU * s));\\n            float r = 14.0 + 26.0 * h.x * h.x;\\n            float reach = r * 2.3;\\n            float k = floor((p.y - cy) / period + 0.5);\\n            vec2 d = p - vec2(cx, cy + k * period);\\n            d.y /= stretch;\\n            float q = dot(d, d) / (reach * reach);\\n            if (q < 1.0) { float u = 1.0 - q; F += u * u * u; }\\n        }\\n    }\\n    return F;\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    vec2 uv = px / size;\\n    float F = wax(w, t);\\n    float e = 1.5;\\n    vec2 grad = vec2(wax(w + vec2(e, 0.0), t) - wax(w - vec2(e, 0.0), t), wax(w + vec2(0.0, e), t) - wax(w - vec2(0.0, e), t)) / (2.0 * e);\\n    float thr = 0.33;\\n    float aa = max(length(grad), 0.0005) * 1.2;\\n    float inside = smoothstep(thr - aa, thr + aa, F);\\n    // The bulb is below: light grows toward the bottom of the card.\\n    float bulb = 0.62 + 0.7 * pow(uv.y, 1.6);\\n    vec3 liquid = themed(0.13, 1.3, 0.25) * bulb;\\n    // The liquid glows around the wax, light scattered by the warm wax.\\n    liquid += themed(0.0, 1.2, 0.35) * smoothstep(0.05, thr, F) * 0.22 * bulb;\\n    // The wax's surface, from the field's slope: flat in the middle, turning away at the rim.\\n    vec3 n = normalize(vec3(-grad * 70.0, 1.0));\\n    float rim = smoothstep(0.55, 0.97, length(n.xy));\\n    // Wax is dense and lit through from below: brightest on its underside, a deeper colour at the rim,\\n    // where you look through more of the liquid's colour.\\n    vec3 waxCol = themed(-0.03, 1.7, 0.58) * (0.85 + 0.4 * smoothstep(-0.6, 0.9, n.y)) * bulb;\\n    // Faint swirls inside the wax, where it's a little thicker or thinner.\\n    waxCol *= 0.92 + 0.12 * fbm3(w / 35.0 + t * 0.05);\\n    waxCol = mix(waxCol, themed(-0.06, 1.6, 0.38) * bulb, rim * 0.55);\\n    vec3 col = mix(liquid, waxCol, inside);\\n    // Reflections of the room on the glass: two long vertical streaks.\\n    col += vec3(1.0) * (exp(-pow((uv.x - 0.16) / 0.025, 2.0)) * 0.09 + exp(-pow((uv.x - 0.87) / 0.05, 2.0)) * 0.04);\\n    return laid(col, 0.45);\\n}\\n\",\n  \"crystal\": \"// Liquid crystal under a polarising microscope (a \\\"schlieren\\\" texture). The rod-shaped molecules of a\\n// nematic liquid crystal line up with their neighbours, but the direction they point drifts across\\n// the slide and twists around point defects. Between crossed polarisers, light gets through only\\n// where the molecules lie at an angle to both polarisers, so dark brushes sweep out from each defect;\\n// everywhere else the crystal splits the light into interference colours set by its thickness\\n// (the Michel-Levy colours). The defects wander, the stage turns slowly, and the sample warms and\\n// cools, so the colours flow.\\n\\nvec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    // The direction the molecules point, kept as a unit complex number of twice its angle (a line\\n    // has no head or tail, so twice the angle is what's well defined). Each defect multiplies in its\\n    // winding: once round it for strength 1/2, twice for 1, the other way for negative ones. Each is\\n    // felt only nearby, fading to no effect, so the field stays smooth across the whole slide.\\n    float cell = 150.0;\\n    vec2 g = w / cell, id = floor(g);\\n    vec2 z = vec2(1.0, 0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 c = id + vec2(float(i), float(j));\\n            vec3 h = hash32(c + 11.0);\\n            vec2 at = c + 0.25 + 0.5 * hash22(c + 3.0) + 0.12 * vec2(sin(t * 0.05 + h.x * 20.0), cos(t * 0.043 + h.y * 20.0));\\n            vec2 d = g - at;\\n            float dist = length(d);\\n            vec2 u = d / max(dist, 0.0001);\\n            if (h.z > 0.35 && h.z < 0.7 || h.z > 0.85) u.y = -u.y;   // negative strength\\n            if (h.z > 0.7) u = cmul(u, u);                           // strength 1\\n            z = cmul(z, mix(vec2(1.0, 0.0), u, smoothstep(1.2, 0.6, dist)));\\n        }\\n    }\\n    // A slow overall bend, and the stage turning under the microscope.\\n    float bend = 2.0 * (1.3 * fbm3(w / 260.0 + t * 0.012) + t * 0.035);\\n    z = cmul(z, vec2(cos(bend), sin(bend)));\\n    // Between crossed polarisers: dark where the molecules lie along either polariser.\\n    float s2 = z.y / max(length(z), 0.0001);\\n    float brushes = s2 * s2;\\n    // Retardation, in nanometres: thickness times birefringence, which drifts as the slide warms and\\n    // cools. Values from 300 to 1500 run through the first three orders of interference colour.\\n    float gamma = 850.0 + 560.0 * fbm3(w / 360.0 + vec2(-t * 0.018, t * 0.011)) + 170.0 * sin(t * 0.07);\\n    vec3 colour = thinFilm(gamma * 0.5, 1.0);\\n    float l = luma(colour);\\n    colour = max(vec3(0.0), l + (colour - l) * 2.1) * 1.25;       // the saturated look of a real micrograph\\n    colour = colorize(colour, 0.1);\\n    // Fine flow texture that follows the field, and the lamp, brighter in the middle.\\n    float threads = 0.9 + 0.1 * gnoise(w / 6.0 + z * 2.5);\\n    vec2 uv = px / size - 0.5;\\n    float lamp = 1.0 - 0.3 * dot(uv, uv);\\n    vec3 col = colour * brushes * threads * lamp + themed(0.0, 0.4, 0.012);\\n    return laid(col, 0.28);\\n}\\n\",\n  \"cymatics\": \"// Cymatics: sand on a metal plate driven by a speaker underneath (Chladni's experiment). At each\\n// resonant frequency the plate vibrates in a standing wave; the sand is bounced off everywhere it\\n// moves and comes to rest along the nodal lines, where the plate stays still. The drive sweeps from\\n// one resonance to the next, so the sand dances loose and gathers into the next pattern. Grains still\\n// jitter wherever the plate is moving. The plate is brushed dark metal under a soft light.\\n\\n// The plate's shape at a mode: the standing waves of a free square plate.\\nfloat mode(vec2 x, float n, float m, float sgn) {\\n    return cos(n * PI * x.x) * cos(m * PI * x.y) + sgn * cos(m * PI * x.x) * cos(n * PI * x.y);\\n}\\nvec3 modeAt(float i) {\\n    i = mod(i, 8.0);\\n    return i < 1.0 ? vec3(3.0, 7.0, -1.0) : i < 2.0 ? vec3(4.0, 9.0, 1.0) : i < 3.0 ? vec3(5.0, 8.0, -1.0)\\n         : i < 4.0 ? vec3(2.0, 7.0, 1.0) : i < 5.0 ? vec3(6.0, 9.0, -1.0) : i < 6.0 ? vec3(3.0, 8.0, 1.0)\\n         : i < 7.0 ? vec3(5.0, 11.0, -1.0) : vec3(7.0, 10.0, 1.0);\\n}\\n\\n// How much the plate moves at x (0 at the nodal lines), and how settled the sand is.\\nvec2 plate(vec2 x, float t) {\\n    float cycle = t / 9.0;\\n    float i = floor(cycle), s = fract(cycle);\\n    vec3 a = modeAt(i), b = modeAt(i + 1.0);\\n    float k = smoothstep(0.72, 1.0, s);\\n    float u = mix(mode(x, a.x, a.y, a.z), mode(x, b.x, b.y, b.z), k) * 0.5;\\n    float settled = 1.0 - sin(PI * k);\\n    return vec2(u, settled);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    float side = 520.0;\\n    vec2 x = w / side;\\n    vec2 pl = plate(x, t);\\n    float u = pl.x;\\n    // Sand gathers where the plate is still: a narrow ridge when settled, looser while it's moving.\\n    float width = mix(0.18, 0.07, pl.y);\\n    float sand = exp(-u * u / (width * width));\\n    float shade = exp(-pow(plate(x + vec2(1.6, 2.2) / side, t).x / width, 2.0));\\n\\n    // The plate: brushed metal, its streaks running one way.\\n    vec2 uv = px / size;\\n    float brushed = 0.85 + 0.15 * gnoise(vec2(w.x / 300.0, w.y / 1.6));\\n    vec3 metal = themed(0.0, 0.18, 0.075) * brushed * (0.8 + 0.4 * smoothstep(1.2, 0.0, length(uv - vec2(0.3, 0.2))));\\n    // A shadow where the ridge of sand stands up from the plate.\\n    metal *= 1.0 - 0.45 * smoothstep(0.2, 0.9, shade) * (1.0 - smoothstep(0.2, 0.9, sand));\\n\\n    // Grains on a fine grid: more of them where the sand is thick, jittering where the plate moves.\\n    // Two staggered grids of grains, each grain anywhere in its cell, so no grid shows.\\n    float grain = 0.0;\\n    vec2 d = vec2(0.0);\\n    vec3 h = vec3(0.0);\\n    float r = 1.0;\\n    for (int layer = 0; layer < 2; layer++) {\\n        float cell = 2.3;\\n        vec2 gp = (w + float(layer) * vec2(1.13, 0.71)) / cell, id = floor(gp);\\n        vec3 hh = hash32(id + float(layer) * 31.0);\\n        float shake = abs(u) * 1.4 * (0.4 + 0.6 * pl.y);\\n        vec2 jit = (hash22(id + floor(t * 24.0) + float(layer)) - 0.5) * shake;\\n        vec2 dd = (fract(gp) - 0.15 - 0.7 * hash22(id + 5.0 + float(layer))) * cell - jit;\\n        float rr = 0.5 + 0.5 * hh.z;\\n        float g = smoothstep(rr + 0.35, rr - 0.35, length(dd)) * step(hh.x, sand * 0.85 + 0.015);\\n        if (g > grain) { grain = g; d = dd; h = hh; r = rr; }\\n    }\\n    // Each grain is lit from the top left.\\n    float lit = 0.75 + 0.5 * clamp(-(d.x + d.y) / max(r, 0.3), -1.0, 1.0) * 0.5;\\n    vec3 sandCol = themed(0.06, 0.4, 0.84) * (0.8 + 0.3 * h.y) * lit;\\n    // Where the sand piles up it reads as a soft body as well as grains.\\n    vec3 col = mix(metal, themed(0.06, 0.35, 0.66), smoothstep(0.3, 1.0, sand) * 0.65);\\n    col = mix(col, sandCol, grain);\\n    return laid(col, 0.3);\\n}\\n\",\n  \"kaleido\": \"// Kaleidoscope: a cell of coloured glass chips and beads, held in oil at the end of a tube, seen\\n// through three mirrors set in a triangle. The mirrors reflect the cell into each other forever, so\\n// it fills the view with a seamless triangular pattern. As the tube turns, the chips tumble slowly in\\n// their oil and the whole pattern blooms and changes. Each reflection loses a little light, so the\\n// mirrored triangles are a touch dimmer than the true ones, and the mirror seams show faintly.\\n\\nconst float SIDE = 170.0;\\nconst float H = 147.224;   // the triangle's height: SIDE * sqrt(3) / 2\\n\\n// Fold a point into the triangle (0,0), (SIDE,0), (SIDE/2,H). Returns the point and whether it was\\n// reflected an odd number of times.\\nvec3 fold(vec2 p) {\\n    // First move it into one cell of the pattern's lattice (the pattern repeats exactly there).\\n    vec2 t1 = vec2(1.5 * SIDE, H), t2 = vec2(0.0, 2.0 * H);\\n    float a = p.x / t1.x;\\n    float b = (p.y - a * t1.y) / t2.y;\\n    a -= floor(a); b -= floor(b);\\n    p = a * t1 + b * t2;\\n    float odd = 0.0;\\n    vec2 n1 = vec2(0.0, 1.0);\\n    vec2 n2 = vec2(0.8660254, -0.5);\\n    vec2 n3 = vec2(-0.8660254, -0.5);\\n    vec2 B = vec2(SIDE, 0.0);\\n    for (int i = 0; i < 8; i++) {\\n        float d = dot(p, n1);\\n        if (d < 0.0) { p -= 2.0 * d * n1; odd = 1.0 - odd; }\\n        d = dot(p, n2);\\n        if (d < 0.0) { p -= 2.0 * d * n2; odd = 1.0 - odd; }\\n        d = dot(p - B, n3);\\n        if (d < 0.0) { p -= 2.0 * d * n3; odd = 1.0 - odd; }\\n    }\\n    return vec3(p, odd);\\n}\\n\\n// One layer of glass chips: shards of various sizes drifting past one another in the oil, with gaps\\n// between them. Returns the light that passes (rgb; white where there's no chip) and how much chip\\n// covers this point.\\nvec4 chips(vec2 o, float t, float scale, float seed) {\\n    vec2 g = o / scale, id = floor(g), f = fract(g);\\n    float d1 = 9.0, d2 = 9.0;\\n    vec2 best = vec2(0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 c = id + vec2(float(i), float(j));\\n            vec3 h = hash32(c + seed);\\n            vec2 at = vec2(float(i), float(j)) + 0.5 + 0.4 * sin(t * (0.1 + 0.09 * h.xy) + h.yz * 6.28);\\n            float d = length(f - at);\\n            if (d < d1) { d2 = d1; d1 = d; best = c; } else if (d < d2) { d2 = d; }\\n        }\\n    }\\n    vec3 h = hash32(best + seed + 7.0);\\n    float edge = (d2 - d1) * scale;\\n    // Some cells are empty oil; the others are chips set in from the cell edge, so oil shows between.\\n    float inset = 2.0 + 5.0 * h.z;\\n    if (h.y < 0.3) return vec4(vec3(1.0), 0.0);\\n    float chip = smoothstep(inset - 0.8, inset + 0.8, edge);\\n    float pick = h.x;\\n    float dh = pick < 0.24 ? 0.0 : pick < 0.42 ? 0.08 : pick < 0.58 ? -0.08 : pick < 0.72 ? 0.5 : pick < 0.86 ? 0.16 : -0.18;\\n    vec3 c = hsl2rgb(fract(tone.x + dh + 1.0), clamp(0.6 + tone.y * 0.5, 0.0, 1.0), 0.5);\\n    if (h.z > 0.9) c = vec3(0.92, 0.94, 0.97);            // a few clear chips\\n    // Coloured glass passes its own colour; thicker toward its middle, so deeper there.\\n    vec3 filt = mix(c * 1.35, c * 1.05, smoothstep(inset, inset + 14.0, edge));\\n    // A bright bevel just inside the edge, where the glass is ground.\\n    filt += c * 0.35 * smoothstep(inset + 2.5, inset + 0.8, edge) * chip;\\n    return vec4(mix(vec3(1.0), filt, chip), chip);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    vec3 fp = fold(w);\\n    vec2 q = fp.xy - vec2(SIDE * 0.5, H / 3.0);\\n    // The cell turns with the tube, and the chips tumble through it.\\n    float a = t * 0.06;\\n    mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));\\n    vec2 o = rot * q + vec2(t * 4.0, t * 2.3);\\n    // The backlight through two layers of glass: where chips overlap, their colours multiply.\\n    vec4 c1 = chips(o, t, 46.0, 2.0);\\n    vec4 c2 = chips(o * 1.3 + vec2(31.0, 17.0), t * 0.8, 30.0, 9.0);\\n    vec3 backlight = vec3(1.0, 0.98, 0.95) * 1.1;\\n    vec3 col = backlight * c1.rgb * c2.rgb;\\n    // Between the chips is dark oil: the glow comes only through the glass.\\n    float cover = 1.0 - (1.0 - c1.a) * (1.0 - c2.a);\\n    col = mix(themed(0.0, 0.5, 0.03), col, cover);\\n    // Beads: round glass with a bright highlight.\\n    vec2 bg = o / 58.0 + 3.0, bid = floor(bg), bf = fract(bg);\\n    vec3 bh = hash32(bid + 5.0);\\n    if (bh.x < 0.35) {\\n        vec2 bd = (bf - 0.5 - (bh.yz - 0.5) * 0.4) * 58.0;\\n        float br = 7.0 + 6.0 * bh.y;\\n        float k = length(bd) / br;\\n        if (k < 1.0) {\\n            vec3 bc = hsl2rgb(fract(tone.x + 0.5 * bh.z + 1.0), 0.9, 0.55);\\n            vec3 bead = bc * (0.55 + 0.6 * (1.0 - k * k));\\n            vec2 hl = bd / br - vec2(-0.35, -0.4);\\n            bead += vec3(1.0) * exp(-dot(hl, hl) * 25.0) * 0.8;\\n            col = mix(col, bead, smoothstep(1.05, 0.92, k));\\n        }\\n    }\\n    // Mirrors lose some light at each reflection; their seams show as faint lines.\\n    col *= 1.0 - 0.1 * fp.z;\\n    float e1 = fp.y, e2 = dot(fp.xy, vec2(0.8660254, -0.5)), e3 = dot(fp.xy - vec2(SIDE, 0.0), vec2(-0.8660254, -0.5));\\n    col *= 0.82 + 0.18 * smoothstep(0.0, 1.5, min(e1, min(e2, e3)));\\n    return laid(col * 0.85, 0.25);\\n}\\n\",\n  \"dunes\": \"// Dunes: wind-blown sand seen from above at dusk. Dunes have a long, gentle side facing the wind and a\\n// steep slip face behind each crest, which the low sun leaves in shade, lit only by the sky. Over the\\n// gentle sides run ripple marks, small waves of sand that branch and join and creep downwind, and veils\\n// of blowing sand stream across. A few grains glint. The sunlight takes the card's colour.\\n\\n// The wind blows along this direction (down and to the right across the card).\\nconst vec2 WIND = vec2(0.8, 0.6);\\n\\n// Height of the sand, in pixels, at `p`. `face` is set to how much of a slip face it's on.\\nfloat sand(vec2 p, float t, out float face) {\\n    vec2 across = vec2(-WIND.y, WIND.x);\\n    float u = dot(p, WIND), v = dot(p, across);\\n    // Dunes: crests across the wind, bent into curves; a slow rise to each crest, then a steep drop.\\n    float bendy = 150.0 * fbm3(vec2(v / 560.0, u / 1000.0)) + 45.0 * gnoise(vec2(v / 200.0, 3.0));\\n    float d = fract((u + bendy) / 340.0);\\n    float rise_ = smoothstep(0.0, 0.8, d);\\n    float drop_ = smoothstep(1.0, 0.8, d);\\n    face = smoothstep(0.78, 0.86, d) * smoothstep(1.0, 0.96, d);\\n    float h = 80.0 * rise_ * rise_ * drop_ + 40.0 * fbm3(p / 460.0);\\n    // Ripples: about every 13 pixels, creeping downwind, a little finer in the hollows, none on slip faces.\\n    float wl = 13.0 - 2.5 * (1.0 - rise_);\\n    float rip = (u - t * 2.4 + 10.0 * gnoise(p / 75.0) + 3.5 * gnoise(p / 24.0)) / wl;\\n    float r = fract(rip);\\n    float ripple = smoothstep(0.0, 0.72, r) * smoothstep(1.0, 0.78, r);\\n    float amp = (1.0 - face) * smoothstep(0.02, 0.2, d) * (0.55 + 0.45 * gnoise(p / 150.0));\\n    return h + 1.1 * ripple * amp;\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    float face, f1, f2;\\n    float h0 = sand(w, t, face);\\n    vec3 n = normalize(vec3(h0 - sand(w + vec2(1.0, 0.0), t, f1), h0 - sand(w + vec2(0.0, 1.0), t, f2), 1.0));\\n    // The sun is low, behind the wind.\\n    vec3 sun = normalize(vec3(-WIND * 0.94, 0.34));\\n    float lit = max(dot(n, sun), 0.0);\\n    float sky = 0.55 + 0.45 * n.z;\\n\\n    // Sand is a warm, pale colour; the light on it is the card's colour, warmed like a sunset.\\n    vec3 sandCol = mix(vec3(0.74, 0.64, 0.5), themed(0.04, 0.5, 0.62), 0.3 * vivid());\\n    vec3 sunlight = mix(vec3(1.0, 0.86, 0.7), themed(0.03, 1.1, 0.66), 0.55 + 0.25 * vivid());\\n    vec3 skylight = themed(-0.1, 0.65, 0.36);\\n    // Fine grain: every pixel of sand a touch lighter or darker.\\n    float grain = 0.93 + 0.14 * hash12(floor(w) + 7.0);\\n    vec3 col = sandCol * grain * (sunlight * lit * 0.7 + skylight * sky * 0.3);\\n\\n    // Veils of sand blowing across: streaks along the wind, racing past.\\n    vec2 across = vec2(-WIND.y, WIND.x);\\n    vec2 q = vec2(dot(w, WIND) / 260.0 - t * 0.55, dot(w, across) / 26.0);\\n    float veil = smoothstep(0.1, 0.8, fbm3(q + vec2(gnoise(q * 0.3 + t * 0.05), 0.0)));\\n    veil *= 0.5 + 0.5 * gnoise(vec2(dot(w, across) / 400.0, t * 0.03));\\n    col += sunlight * sandCol * veil * 0.08;\\n\\n    // Grains that catch the sun now and then, on the lit side.\\n    vec2 g = floor(w / 3.0);\\n    float pick = hash12(g + 5.0);\\n    float glint = step(0.997, pick) * lit * (0.5 + 0.5 * sin(t * (1.0 + 3.0 * hash12(g)) + pick * 60.0));\\n    col += vec3(1.0, 0.95, 0.85) * glint * 0.35;\\n\\n    return laid(col, 0.36);\\n}\\n\",\n  \"silk\": \"// Silk: a hanging length of shot silk, stirring in a draught. Shot silk is woven with threads of one\\n// colour one way and another colour the other, so it changes colour as it turns: the card's colour where\\n// a fold faces you, a neighbouring hue where it turns away. Its smooth threads give it a glossy sheen\\n// along the ridge of each fold, deep shade in the creases between, and fine slubs in the weave.\\n\\n// Height of the cloth, in pixels: rounded folds hanging down with sharp creases between, gathering and\\n// parting down its length, swaying slowly.\\nfloat drape(vec2 p, float t) {\\n    float x = p.x + 70.0 * fbm3(vec2(p.y / 560.0, t * 0.03)) + 26.0 * gnoise(vec2(p.y / 240.0 + 4.0, t * 0.05));\\n    float a = x / 24.0 + 0.8 * sin(t * 0.21 + p.y / 320.0);\\n    float b = x / 13.5 + 1.3 + 1.1 * sin(t * 0.27 + p.y / 190.0 + 2.0);\\n    float h = 18.0 * pow(0.5 + 0.5 * sin(a), 0.6) + 7.0 * pow(0.5 + 0.5 * sin(b), 0.7);\\n    // A diagonal pull, and big slow billows where the draught catches it.\\n    h += 4.0 * sin((x * 0.7 + p.y * 0.5) / 15.0 + t * 0.35);\\n    h += 24.0 * fbm3(vec2(p.x / 320.0 - t * 0.04, p.y / 440.0 + t * 0.02));\\n    return h;\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    float h0 = drape(w, t);\\n    vec3 n = normalize(vec3(h0 - drape(w + vec2(1.0, 0.0), t), h0 - drape(w + vec2(0.0, 1.0), t), 1.0));\\n    vec3 view = vec3(0.0, 0.0, 1.0);\\n    vec3 light = normalize(vec3(-0.55, -0.35, 0.76));\\n    vec3 half_ = normalize(light + view);\\n\\n    // Soft light that wraps a little round each fold, as it does on cloth.\\n    float diffuse = clamp((dot(n, light) + 0.25) / 1.25, 0.0, 1.0);\\n    // The sheen: a tight gloss on the ridges and a broad glow round it. Silk's threads stretch the\\n    // highlight down the fold, so it's measured mostly across the fold.\\n    vec3 m = normalize(vec3(n.x, n.y * 0.35, n.z));\\n    float nh = max(dot(m, half_), 0.0);\\n    float gloss = pow(nh, 60.0), glowing = pow(nh, 9.0);\\n\\n    // Shot colour: the card's colour face-on, turning to a neighbouring hue where the cloth turns away.\\n    float facing = n.z;\\n    vec3 face = themed(0.0, 1.15, 0.46);\\n    vec3 turned = themed(0.16 * vivid() + 0.02, 1.1, 0.36);\\n    vec3 cloth = mix(turned, face, smoothstep(0.8, 0.985, facing));\\n\\n    // Slubs: thicker threads here and there, fine streaks across the weave.\\n    float slub = gnoise(vec2(w.x / 46.0, w.y / 1.7)) * smoothstep(0.2, 0.8, gnoise(vec2(w.x / 130.0, w.y / 9.0)));\\n\\n    vec3 col = cloth * (0.03 + 0.36 * diffuse * diffuse) * (1.0 + 0.1 * slub);\\n    col += mix(cloth, vec3(1.0), 0.5) * (0.42 * gloss + 0.1 * glowing) * (0.3 + 0.7 * diffuse);\\n    return laid(col, 0.32);\\n}\\n\",\n  \"marble\": \"// Marble: a slab of polished black marble. Its veins are old cracks in the rock that minerals later\\n// filled: a few bold ones that sweep across in bundles of crinkled strands, pinching and swelling,\\n// a web of finer ones running between them, and a crackle of hairlines, with milky clouds where the\\n// rock was crushed and healed. The veins are pale stone tinted with the card's colour. The slab is\\n// polished, so the soft reflection of a window glides across it, and tiny crystals sparkle where it\\n// passes. The veins creep very slowly, as if the rock were still forming.\\n\\n// The rock was squeezed one way, so its veins run long along one direction: stretch, then turn.\\nconst mat2 GRAIN = mat2(0.8, 0.6, -0.6, 0.8);\\n\\n// Six octaves, so a vein's edge is crinkled down to the pixel, as real ones are.\\nfloat fbm6(vec2 p) {\\n    float sum = 0.0, amp = 0.5;\\n    for (int i = 0; i < 6; i++) { sum += amp * gnoise(p); p = OCTAVE * p + vec2(1.7, 9.2); amp *= 0.52; }\\n    return sum;\\n}\\n\\n// One family of veins: where a crinkled noise crosses zero. Returns the noise and, by finite\\n// differences one pixel apart, how fast it changes, so the distance to the vein comes out in pixels\\n// and a vein keeps its width wherever it runs. `warp` is held still across the three samples: it\\n// changes far too slowly over a pixel to matter.\\nvec2 family(vec2 w, vec2 scale, vec2 warp, float seed) {\\n    vec2 p = GRAIN * w / scale + warp;\\n    vec2 ex = GRAIN * vec2(1.0, 0.0) / scale, ey = GRAIN * vec2(0.0, 1.0) / scale;\\n    float n = fbm6(p + seed);\\n    float nx = fbm6(p + ex + seed), ny = fbm6(p + ey + seed);\\n    float g = length(vec2(nx - n, ny - n));\\n    return vec2(n, max(g, 1e-5));\\n}\\n\\n// A vein `width` pixels wide at distance `d` pixels, with a one-pixel soft edge. Both are in the\\n// rock's own pixels; in the zoomed-out previews a vein thinner than a screen pixel fades instead of\\n// breaking into dots.\\nfloat strand(float d, float width) {\\n    float px = width / zoom;\\n    float shown = max(px, 0.9);\\n    return smoothstep(shown * 0.5 + 0.7, shown * 0.5 - 0.3, d / zoom) * min(px / 0.9, 1.0);\\n}\\n\\n// The edges of a warped grid of cells, `scale` pixels across: a crackle of hairline cracks.\\nfloat crackle(vec2 w, float scale, vec2 warp) {\\n    vec2 p = w / scale + warp, i = floor(p), f = fract(p);\\n    float f1 = 9.0, f2 = 9.0;\\n    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {\\n        vec2 o = vec2(float(x), float(y));\\n        vec2 c = o + hash22(i + o) * 0.85 - f;\\n        float d = dot(c, c);\\n        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }\\n    }\\n    float edge = (sqrt(f2) - sqrt(f1)) * scale * 0.5;   // about the pixels to the nearest crack\\n    return smoothstep(1.1, 0.2, edge / zoom) * min(1.0 / zoom, 1.0);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    float creep = t * 0.004;\\n    // The slow fold of the rock, shared by every vein family.\\n    vec2 p0 = GRAIN * w / vec2(1500.0, 420.0);\\n    vec2 warp = 0.85 * vec2(fbm(p0 + vec2(0.0, creep)), fbm(p0 + vec2(5.2, 1.3) - vec2(creep, 0.0)));\\n\\n    // Bold veins: bundles of two or three strands lying side by side, where the noise crosses a few\\n    // levels near zero. Each strand pinches and swells along its length, and the bundle fades in and\\n    // out, so veins start, split and stop rather than running everywhere.\\n    vec2 a = family(w, vec2(1300.0, 300.0), warp, 3.0);\\n    float swell = smoothstep(-0.45, 0.6, gnoise(GRAIN * w / vec2(260.0, 90.0) + 2.0));\\n    float boldOn = smoothstep(-0.5, 0.15, fbm(p0 * 1.7 + 7.0));\\n    float bold = strand(abs(a.x) / a.y, mix(1.5, 12.0, swell * swell))\\n               + 0.8 * strand(abs(a.x - 0.035) / a.y, mix(0.6, 2.6, swell))\\n               + 0.6 * strand(abs(a.x + 0.06) / a.y, 1.0);\\n    bold *= boldOn;\\n    float halo = exp(-abs(a.x) / a.y / 30.0) * boldOn;\\n\\n    // A web of finer veins between them, at another angle, patchy.\\n    vec2 b = family(w.yx * vec2(1.0, -1.0), vec2(700.0, 210.0), warp.yx * 1.3, 11.0);\\n    float webOn = smoothstep(-0.2, 0.35, fbm(p0 * 2.3 + 13.0));\\n    float web = strand(abs(b.x) / b.y, mix(0.6, 2.4, swell)) * webOn;\\n\\n    // Hairline cracks, faint, mostly near the bold veins where the rock was strained.\\n    float crack = crackle(w + 40.0 * warp, 70.0, vec2(0.0)) * (0.15 + 0.85 * halo) * webOn;\\n\\n    // Milky clouds where the rock was crushed and healed, and a mottled ground.\\n    float cloud = smoothstep(0.1, 0.8, fbm(GRAIN * w / vec2(520.0, 180.0) + 2.0 * warp + 9.0));\\n    float mottle = fbm(w / 24.0);\\n\\n    vec3 stone = themed(0.0, 0.22, 0.028) * (0.8 + 0.4 * mottle);\\n    vec3 pale = mix(vec3(0.76, 0.76, 0.78), themed(0.0, 0.7, 0.64), 0.4 + 0.3 * vivid());\\n    vec3 col = stone + pale * (cloud * 0.035 + halo * 0.09);\\n    col = mix(col, pale * 0.6, clamp(crack, 0.0, 1.0) * 0.3);\\n    col = mix(col, pale * 0.85, clamp(web, 0.0, 1.0) * 0.75);\\n    col = mix(col, pale * (0.95 + 0.15 * mottle), clamp(bold, 0.0, 1.0) * 0.95);\\n\\n    // The polish: a window's soft reflection, sliding slowly across. It belongs to the room, not the\\n    // stone, so it doesn't move with the flow.\\n    float sweep = mod(t * 14.0, size.x + size.y + 900.0) - 450.0;\\n    float along = dot(px, vec2(0.8, 0.6)) - sweep;\\n    float pane = smoothstep(220.0, 60.0, abs(along)) * (1.0 - 0.75 * smoothstep(9.0, 3.0, abs(along + 20.0)));\\n    col += vec3(0.9, 0.92, 1.0) * pane * 0.04;\\n    // Little crystals that flash when the reflection reaches them, most of all in the veins: one\\n    // point of light at a random spot in some of the 4-pixel cells.\\n    vec2 g = floor(w / 4.0);\\n    float c = hash12(g + 13.0);\\n    float spark = smoothstep(1.4, 0.2, length(fract(w / 4.0) - hash22(g + 5.0)) * 4.0 / zoom);\\n    col += vec3(1.0) * step(0.992 - 0.02 * clamp(bold, 0.0, 1.0), c) * spark * pane * (0.5 + 0.8 * hash12(g + 2.0));\\n\\n    return laid(col, 0.4);\\n}\\n\",\n  \"maple\": \"// Flame maple: a dyed, lacquered curly-maple top, like a guitar's. Its fibres don't run straight;\\n// they ripple up and down in waves across the board. Each ripple's rising side catches the light\\n// and its falling side looks dark, so bright and dark bands (\\\"flames\\\") lie across the grain, and as\\n// the board tilts under the light (the animation) they swap places and seem to roll: the\\n// three-dimensional shimmer called chatoyance. The dye soaks deepest where the end grain shows, and\\n// a deep clear coat carries one soft reflection.\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    // The grain runs down the board, wandering a little as the tree grew.\\n    float across = w.x + 22.0 * fbm3(vec2(w.x / 300.0, w.y / 1100.0));\\n    // The curl. Its wavelength drifts along the board, and the flames bend, slant and taper, so\\n    // they read as flames rather than lines.\\n    float wave = 30.0 + 12.0 * fbm3(vec2(w.x / 420.0, w.y / 600.0 + 3.0));\\n    float bend = 30.0 * fbm3(vec2(w.x / 260.0 + 7.0, w.y / 900.0))\\n               + 7.0 * gnoise(vec2(w.x / 70.0, w.y / 160.0))\\n               + w.x * 0.1 * fbm3(vec2(w.x / 900.0, w.y / 700.0 + 5.0))\\n               // Across the grain the curl slips a little from one bundle of fibres to the next,\\n               // so a flame breaks and steps instead of running straight across like a seam.\\n               + 13.0 * gnoise(vec2(across / 26.0, w.y / 600.0)) + 4.0 * gnoise(vec2(across / 9.0, w.y / 300.0 + 2.0));\\n    // Fibres: inside a flame the light is streaky along the grain, and each flame's edge is ragged.\\n    float fibre = fbm3(vec2(across / 5.0, w.y / 140.0));\\n    float ripple = (w.y + bend) / wave * TAU + 0.7 * fibre;\\n    // How strongly the fibres curl here: the flames come and go along their length.\\n    float figure = smoothstep(-0.25, 0.55, fbm(vec2(w.x / 130.0 + 11.0, (w.y + bend) / 220.0)));\\n    // Each flame is as strong as the curl was where it formed, so neighbouring bands differ.\\n    figure *= 0.55 + 0.45 * smoothstep(-0.5, 0.5, gnoise(vec2(ripple / TAU * 0.8, w.x / 240.0)));\\n    // The board tilts slowly under the light, sliding which side of each ripple shines.\\n    float tilt = 1.3 * sin(t * 0.31) + 0.5 * sin(t * 0.67 + 1.3);\\n    float slope = sin(ripple + tilt + 0.6 * sin(across / 95.0));\\n    // A ripple's lit side is a broad glow that falls off softly, like light inside the wood.\\n    float lit = 0.5 + 0.5 * slope;\\n    lit = lit * lit * (3.0 - 2.0 * lit);\\n    float sheen = mix(0.38, lit, figure) * (0.82 + 0.18 * fibre + 0.1 * gnoise(vec2(across / 2.0, w.y / 60.0)));\\n    // Fine grain lines, uneven in weight, rippling a little with the fibres.\\n    float lines = smoothstep(0.55, 0.95, abs(gnoise(vec2(across / 4.0 + 0.4 * slope, w.y / 260.0))));\\n    // Growth rings, quarter-sawn into broad, faint stripes down the board.\\n    float rings = 0.5 + 0.5 * sin(across / 46.0 + 3.0 * fbm3(vec2(across / 180.0, w.y / 1400.0)));\\n    // The dye: the card's colour, darkest where it soaked into the end grain of a flame.\\n    vec3 deep = themed(-0.02, 1.0, 0.08);\\n    vec3 mid = themed(0.0, 0.95, 0.28);\\n    vec3 bright = themed(0.03, 0.75, 0.62);\\n    vec3 col = mix(deep, mid, smoothstep(0.0, 0.55, sheen));\\n    col = mix(col, bright, smoothstep(0.55, 1.0, sheen) * (0.85 + 0.15 * rings));\\n    col *= 0.9 + 0.1 * rings;\\n    // The dye took unevenly: long streaks down the board, darker and lighter.\\n    col *= 0.82 + 0.36 * smoothstep(-0.5, 0.5, fbm3(vec2(across / 38.0, w.y / 900.0 + 4.0)));\\n    col *= 1.0 - 0.15 * lines;\\n    // Under the dye the wood is pale gold; it glimmers through on the brightest ripples.\\n    col += vec3(1.0, 0.86, 0.6) * pow(sheen, 5.0) * figure * 0.08;\\n    // The clear coat: a long, soft reflection of a window, sliding as the board tilts.\\n    vec2 uv = px / size - 0.5;\\n    float window = exp(-pow((uv.x * 0.75 + uv.y * 0.4 - 0.12 * sin(t * 0.31)) * 4.0, 2.0));\\n    col += vec3(0.85, 0.9, 1.0) * window * 0.045;\\n    return laid(col * 0.85, 0.42);\\n}\\n\",\n  \"agate\": \"// Agate: thin slices of banded agate, dyed and lit from behind like a slab in a window. Agate\\n// grew inside hollows in rock, laying down silica one band at a time from the wall inward, so its\\n// bands follow the outline of the hollow: broad milky bands, glassy translucent ones, and fine\\n// laminae within each, with sharp zigzag bends. Where the hollow wasn't filled, a cavity of tiny\\n// quartz crystals (druzy) remains in the middle. The light behind the slab drifts slowly, so the\\n// glow moves through the translucent bands and the crystals glint.\\n\\n// Nodules: the cells of a bent grid, each one hollow filled by bands. Returns the distance to the\\n// cell's border (how far in from the hollow's wall), the cell's id and the distance from its centre.\\nvec4 nodule(vec2 p) {\\n    vec2 id = floor(p), f = fract(p);\\n    float d1 = 8.0, d2 = 8.0;\\n    vec2 best = vec2(0.0), bestAt = vec2(0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 o = vec2(float(i), float(j));\\n            vec2 at = o + 0.5 + 0.42 * (hash22(id + o + 4.0) - 0.5) * 2.0;\\n            float d = length(f - at);\\n            if (d < d1) { d2 = d1; d1 = d; best = id + o; bestAt = at; }\\n            else if (d < d2) { d2 = d; }\\n        }\\n    }\\n    return vec4(d2 - d1, best, d1);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    // Bend the hollows so they look grown in rock, not cut on a grid.\\n    vec2 bendv = vec2(fbm3(w / 240.0), fbm3(w / 240.0 + 5.2));\\n    vec2 p = w / 440.0 + 0.3 * bendv;\\n    vec4 n = nodule(p);\\n    vec3 h = hash32(n.yz);\\n    float inward = n.x * 440.0;                  // pixels in from the wall\\n    // Fortification: the bands' sharp zigzags, and the slow wobble of their widths.\\n    float zig = 5.0 * abs(gnoise(w / 34.0 + h.xy * 9.0)) + 3.0 * gnoise(w / 11.0);\\n    float depth = inward + zig;\\n    float bandW = 10.0 + 6.0 * h.x;\\n    float b = depth / bandW + 1.5 * fbm3(w / 160.0 + h.yz * 7.0);\\n    float band = floor(b), within = fract(b);\\n    vec3 bh = hash32(vec2(band, h.z * 31.0));\\n    // Each band is milky (opaque, pale) or glassy (clear, deep), and is laid down in fine laminae.\\n    float milky = step(0.55, bh.x);\\n    float lam = 0.5 + 0.5 * sin(depth * (0.7 + 0.5 * bh.y) + 3.0 * bh.z);\\n    float edge = smoothstep(0.0, 0.08, within) * smoothstep(1.0, 0.9, within);\\n    // The light behind the slab drifts; translucent bands glow where it shines through.\\n    vec2 uv = px / size - 0.5;\\n    vec2 lamp = vec2(0.32 * sin(t * 0.13), 0.3 * cos(t * 0.11 + 0.7));\\n    float backlight = 0.45 + 0.75 * exp(-dot(uv - lamp, uv - lamp) * 3.0);\\n    // Dyed: the stone's own colour is the card's, a shade lighter or deeper band to band.\\n    float shade = 0.18 + 0.32 * bh.y;\\n    vec3 glassy = themed(0.04 * (bh.z - 0.5), 1.0, shade * 0.75) * (0.7 + 0.5 * lam);\\n    vec3 milk = mix(themed(0.0, 0.7, 0.66), vec3(0.88, 0.9, 0.94), 0.15) * (0.8 + 0.2 * lam);\\n    vec3 col = mix(glassy * backlight * 1.35, milk * (0.35 + 0.45 * backlight), milky * 0.85);\\n    // The thin white line where each band starts, from a pause in growth.\\n    col += vec3(0.8, 0.85, 0.95) * (1.0 - edge) * 0.12 * backlight;\\n    // The rind: a thin, darker skin of rock against the hollow's wall.\\n    float rind = smoothstep(14.0, 4.0, inward);\\n    col = mix(col, themed(0.0, 0.3, 0.06), rind);\\n    col *= smoothstep(0.0, 3.0, inward) * 0.85 + 0.15;\\n    // The druzy cavity in the middle of some hollows: tiny quartz crystals, each a pyramid of\\n    // facets, glinting as the light moves behind them.\\n    float hollow = 150.0 + 110.0 * h.y;\\n    float core = smoothstep(hollow, hollow + 5.0, depth) * step(0.4, h.x);\\n    if (core > 0.0) {\\n        vec2 q = w / 11.0, ci = floor(q), cf = fract(q);\\n        float c1 = 8.0;\\n        vec2 apex = vec2(0.0), cid = vec2(0.0);\\n        for (int j = -1; j <= 1; j++) {\\n            for (int i = -1; i <= 1; i++) {\\n                vec2 o = vec2(float(i), float(j));\\n                vec2 at = o + hash22(ci + o + 13.0);\\n                float d = length(cf - at);\\n                if (d < c1) { c1 = d; apex = at - cf; cid = ci + o; }\\n            }\\n        }\\n        // Each crystal's tip points up out of the slab; its faces lean away from the tip.\\n        vec3 nrm = normalize(vec3(-apex * 1.6, 1.0));\\n        vec3 L = normalize(vec3(lamp * 2.2 - uv, 0.7));\\n        float lit = max(dot(nrm, L), 0.0);\\n        float glint = pow(max(dot(reflect(-L, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 30.0);\\n        float k = hash12(cid);\\n        vec3 druzy = themed(0.03 * (k - 0.5), 0.55, 0.12 + 0.2 * lit) * (0.5 + 0.8 * backlight);\\n        druzy += vec3(0.92, 0.96, 1.0) * glint * 1.2;\\n        druzy *= smoothstep(0.0, 0.12, c1) * 0.4 + 0.6;\\n        col = mix(col, druzy, core);\\n    }\\n    return laid(col * 0.85, 0.25);\\n}\\n\",\n  \"leaf\": \"// Backlit leaf: a leaf held up to the sun, seen close. Light shining through the blade shows its\\n// plumbing: side veins sweeping out from the midrib, a finer net of veins between them, and the\\n// small pillowed islands of leaf (areoles) they enclose, each glowing with the light it passes.\\n// The veins are thicker, so they show as darker lines against the glow. The leaf sways in a\\n// breeze, and the soft shadows of other leaves drift across it while the sun's bright spot wanders.\\n\\n// Distance to the nearest border of a jittered cell grid, the cell's id, and the distance to its centre.\\nvec4 net(vec2 p, float seed) {\\n    vec2 id = floor(p), f = fract(p);\\n    float d1 = 8.0, d2 = 8.0;\\n    vec2 best = vec2(0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 o = vec2(float(i), float(j));\\n            vec2 at = o + 0.5 + 0.8 * (hash22(id + o + seed) - 0.5);\\n            float d = length(f - at);\\n            if (d < d1) { d2 = d1; d1 = d; best = id + o; }\\n            else if (d < d2) { d2 = d; }\\n        }\\n    }\\n    return vec4(d2 - d1, best, d1);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w0 = world(px, 1.0);\\n    // The breeze: the leaf flexes a little, so everything on it shifts and bends together.\\n    vec2 sway = 6.0 * vec2(sin(t * 0.9 + w0.y / 300.0), cos(t * 0.7 + w0.x / 340.0)) * (0.6 + 0.4 * sin(t * 0.23));\\n    vec2 w = w0 + sway;\\n    // Side veins: long curves running out from the midrib (off the card, up and left) toward the\\n    // edge, roughly parallel, branching now and then.\\n    vec2 dir = normalize(vec2(0.82, 0.57));\\n    float along = dot(w, dir), side = dot(w, vec2(-dir.y, dir.x));\\n    float curve = side + 26.0 * fbm3(vec2(along / 420.0, side / 900.0)) + 0.18 * along * sin(along / 900.0);\\n    float spacing = 92.0;\\n    float sv = abs(fract(curve / spacing) - 0.5) * spacing;            // pixels from the nearest side vein\\n    // Each side vein thins as it runs out toward the leaf's edge, unevenly.\\n    float thick = 1.4 + 1.3 * (0.5 + 0.5 * gnoise(vec2(along / 260.0, floor(curve / spacing) * 3.7)));\\n    float sideVein = smoothstep(thick + 1.6, thick - 0.6, sv);\\n    // The net between them, at two sizes: larger meshes of tertiary veins, and the small areoles.\\n    vec2 warp = 0.18 * vec2(gnoise(w / 70.0), gnoise(w / 70.0 + 3.1));\\n    // Tertiary veins mostly cross between the side veins, so their mesh is drawn out that way.\\n    mat2 toVein = mat2(dir.x, -dir.y, dir.y, dir.x);\\n    vec2 wa = toVein * w;\\n    vec4 big = net(vec2(wa.x / 30.0, wa.y / 52.0) + warp, 3.0);\\n    vec4 small = net(w / 10.0 + warp * 2.0, 9.0);\\n    float tert = smoothstep(0.07, 0.02, big.x);\\n    float quat = smoothstep(0.09, 0.03, small.x);\\n    // Inside each areole the blade bulges a little, so it glows most at its middle.\\n    float pillow = 1.0 - smoothstep(0.0, 0.75, small.w);\\n    float areoleShade = 0.85 + 0.3 * hash12(small.yz);\\n    // The light reaching the leaf: the sun's bright spot wandering across, and the blurred shadows of\\n    // leaves higher up, drifting with the breeze.\\n    vec2 uv = px / size - 0.5;\\n    vec2 sun = vec2(0.28 * sin(t * 0.11), 0.25 * cos(t * 0.09 + 1.0));\\n    float hot = exp(-dot(uv - sun, uv - sun) * 3.5);\\n    vec2 sp = w0 / 230.0 + vec2(t * 0.05, -t * 0.03) + 0.12 * vec2(sin(t * 0.6), cos(t * 0.5));\\n    float shadow = smoothstep(-0.05, 0.35, fbm(sp));\\n    float light = (0.45 + 0.9 * hot) * (1.0 - 0.6 * shadow);\\n    // Colour: light through the blade comes out in the card's colour (a green leaf on a green\\n    // card); thicker tissue along the veins passes less of it and looks deeper and darker.\\n    vec3 glow = themed(0.0, 0.95, 0.44);\\n    vec3 warm = themed(0.06, 0.9, 0.6);\\n    vec3 col = mix(glow, warm, hot * 0.5) * light * areoleShade * (0.8 + 0.2 * pillow);\\n    // Tiny cells in the blade give the glow a faint grain.\\n    col *= 0.92 + 0.08 * hash12(floor(w / 2.0));\\n    // The veins carry little of the leaf's colour, so the light comes through them paler and\\n    // warmer: a glowing net. The thick side veins have darker walls; the finest veins are faint.\\n    vec3 veinCol = themed(0.09, 0.55, 0.72) * light;\\n    col = mix(col, veinCol, quat * 0.3);\\n    col = mix(col, veinCol, tert * 0.55);\\n    float wall = smoothstep(thick + 3.5, thick + 1.2, sv) * (1.0 - sideVein);\\n    col *= 1.0 - 0.45 * wall;\\n    col = mix(col, veinCol * 1.1, sideVein * 0.85);\\n    return laid(col * 0.75, 0.3);\\n}\\n\",\n  \"peacock\": \"// Peacock: a peacock's train, spread and seen up close. Each feather ends in an eye: a dark,\\n// heart-shaped centre ringed with blue, then a band of bronze and a halo of green, with loose,\\n// shimmering barbs fanning out around it. None of these colours is pigment. They come from\\n// layers of keratin spaced like a thin film, so they slide along the spectrum with the angle of\\n// the light. The bird keeps the train quivering (the animation), and the eyes flash and shift.\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 w = world(px, 1.0);\\n    // The quiver: the whole train trembles in small fast waves, with slower sways under them.\\n    float shiver = sin(t * 7.0 + w.y / 40.0) * 0.6 + sin(t * 1.3 + w.x / 160.0) * 1.8;\\n    w += vec2(shiver, 0.6 * shiver);\\n    // Feathers lie in staggered rows, like the overlapping scales of the train, each a bit askew.\\n    vec2 cell = vec2(104.0, 128.0);\\n    vec2 g = w / cell;\\n    float best = 8.0, second = 8.0;\\n    vec2 e = vec2(0.0), id = vec2(0.0);\\n    for (int j = -1; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 c = floor(g) + vec2(float(i), float(j));\\n            vec2 jit = hash22(c + 21.0) - 0.5;\\n            vec2 at = c + vec2(0.5 * mod(c.y, 2.0), 0.0) + 0.5 + vec2(0.34, 0.26) * jit;\\n            // Eyes are taller than wide, and no two the same size or quite upright; measure in\\n            // that shape so each claims an oval.\\n            float size = 0.82 + 0.36 * hash12(c + 4.7);\\n            float lean = 0.35 * (hash12(c + 9.1) - 0.5);\\n            vec2 q = (g - at) * cell;\\n            q = mat2(cos(lean), -sin(lean), sin(lean), cos(lean)) * q;\\n            vec2 d = q / (vec2(40.0, 50.0) * size);\\n            float r = length(d);\\n            if (r < best) { second = best; best = r; e = d; id = c; }\\n            else if (r < second) { second = r; }\\n        }\\n    }\\n    vec3 h = hash32(id);\\n    // The angle of the light on this feather: the quiver tilts each one a little differently.\\n    float tiltF = 0.035 * sin(t * 2.1 + h.x * 6.3) + 0.025 * sin(t * 0.47 + h.y * 6.3);\\n    // The eye's rings, out from the centre, each edge ragged where the barbs end. The dark centre\\n    // is heart-shaped, notched at the top.\\n    float ang = atan(e.x, e.y);\\n    float notch = 0.1 * smoothstep(0.35, 0.0, abs(e.x)) * smoothstep(0.0, -0.2, e.y);\\n    float rc = length(e * vec2(1.08, 1.0)) + notch + 0.025 * gnoise(vec2(ang * 5.0, h.z * 9.0));\\n    // Fine radial texture: every ring is made of barbules, so colour runs in fine streaks.\\n    float fibres = 0.5 + 0.5 * sin(ang * 140.0 + 4.0 * gnoise(e * 4.0 + h.xy * 5.0));\\n    float fb = 0.8 + 0.2 * fibres;\\n    // Structural colour, relative to the card's hue (a blue card gives a natural peacock): navy,\\n    // royal blue, turquoise, bronze, green, a thin outer bronze, then the green-gold barbs.\\n    float shift = tiltF + 0.02 * dot(e, vec2(0.6, 0.8));\\n    vec3 cPupil = themed(0.02 + shift, 0.95, 0.07);\\n    vec3 cBlue = themed(0.0 + shift, 1.0, 0.42);\\n    vec3 cTeal = themed(-0.08 + shift, 0.95, 0.4);\\n    vec3 cBronze = themed(0.46 + shift, 0.55, 0.36);\\n    vec3 cGreen = themed(-0.28 + shift, 0.75, 0.3);\\n    vec3 cOuter = themed(0.44 + shift, 0.5, 0.24);\\n    vec3 cBarb = themed(-0.24 + shift + 0.05 * sin(ang * 3.0 + h.x * 6.3), 0.7, 0.24);\\n    float s1 = smoothstep(0.24, 0.30, rc), s2 = smoothstep(0.36, 0.42, rc), s3 = smoothstep(0.44, 0.52, rc);\\n    float s4 = smoothstep(0.58, 0.66, rc), s5 = smoothstep(0.78, 0.84, rc), s6 = smoothstep(0.88, 0.96, rc);\\n    vec3 col = mix(cPupil, cBlue, s1);\\n    col = mix(col, cTeal, s2);\\n    col = mix(col, cBronze, s3);\\n    col = mix(col, cGreen, s4);\\n    col = mix(col, cOuter, s5);\\n    col *= fb;\\n    // Barbs: beyond the eye, long loose strands run back toward the shaft (below the eye),\\n    // fanning outward, catching the light in moving streaks.\\n    vec2 root = e - vec2(0.0, 3.2);\\n    float fan = atan(root.x, -root.y);\\n    float strands = 0.5 + 0.5 * sin(fan * 170.0 + 3.0 * gnoise(e * 2.5 + h.xy * 8.0));\\n    strands = pow(strands, 2.0);\\n    float sheen = 0.45 + 0.55 * pow(max(0.0, sin(fan * 7.0 - t * 1.6 + h.z * 6.3)), 2.0);\\n    // Barbs thin out toward the next feather, where the two overlap in a dark seam.\\n    float seam = smoothstep(0.0, 0.3, second - best);\\n    vec3 barbs = cBarb * (0.3 + 0.95 * strands) * sheen * (0.35 + 0.65 * seam) * smoothstep(2.4, 1.0, rc);\\n    col = mix(col, barbs, s6);\\n    // Each eye has a soft gloss where the light catches it.\\n    vec2 gl = e - vec2(-0.1, -0.16) - vec2(tiltF * 3.0, 0.0);\\n    col += vec3(0.9, 0.95, 1.0) * exp(-dot(gl, gl) * 28.0) * 0.08 * (1.0 - s6);\\n    return laid(col * 0.9, 0.36);\\n}\\n\",\n  \"jelly\": \"// Jellyfish: moon jellies drifting through dark open water, lit from above. Each bell is clear\\n// as glass, so it shows mostly at its edges, where light skims the curved surface. Inside it,\\n// four horseshoe gonads glow, and faint canals run out to the rim. Under it trail frilled oral\\n// arms and a fringe of fine tentacles. Each jelly swims by its own beat: a quick squeeze that\\n// pushes it up, then a slow relax, the tentacles lagging behind. Farther jellies sit smaller and\\n// hazier behind the near ones, motes of marine snow drift through, and shafts of light reach\\n// down from the surface.\\n\\n// One jelly's look at w. Returns its colour weight in .rgb (premultiplied by how much it covers)\\n// and its cover in .a.\\nvec4 jelly(vec2 w, vec2 at, float r, vec3 h, float t, float haze) {\\n    // The beat: a quick squeeze (a quarter of the cycle), then a slow relax.\\n    float beat = fract(t * (0.18 + 0.08 * h.x) + h.y);\\n    float squeeze = smoothstep(0.0, 0.22, beat) * (1.0 - smoothstep(0.22, 1.0, beat));\\n    // The jelly bobs: the squeeze lifts it, and it sinks a little as it relaxes.\\n    at.y += r * (0.18 * (beat - 0.5) - 0.12 * squeeze);\\n    float bw = r * (1.0 - 0.17 * squeeze);\\n    float bh = r * (0.54 + 0.16 * squeeze);\\n    // A slow tilt as it drifts.\\n    float tilt = 0.18 * sin(t * 0.13 + h.z * 6.3);\\n    vec2 q = w - at;\\n    q = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * q;\\n    vec2 d = q / vec2(bw, bh);\\n    vec3 cover = vec3(0.0);\\n    float alpha = 0.0;\\n    // The bell: a dome above the rim (d.y < 0), clear in the middle and bright where its surface\\n    // turns away from us.\\n    float rr = length(vec2(d.x, min(d.y, 0.0)));\\n    float margin = 0.06 * (1.0 - d.x * d.x) + 0.015 * sin(d.x * 40.0 + h.x * 9.0);\\n    float inside = smoothstep(1.02, 0.97, rr) * smoothstep(margin + 0.03, margin - 0.02, d.y);\\n    if (inside > 0.0) {\\n        float edge = pow(smoothstep(0.45, 1.0, rr), 2.2);\\n        // Light from above: the top of the dome is a touch brighter.\\n        float top = smoothstep(0.1, -1.0, d.y);\\n        // Radial canals: faint lines out from the centre of the dome.\\n        float ang = atan(d.x, -d.y - 0.15);\\n        float canals = smoothstep(0.92, 1.0, 0.5 + 0.5 * cos(ang * 16.0)) * smoothstep(0.2, 0.7, rr);\\n        // The four gonads: horseshoes round the centre, seen at a slant, each open to the rim.\\n        float gonad = 0.0;\\n        for (int k = 0; k < 4; k++) {\\n            float ka = (float(k) + 0.5) * PI * 0.5 + 0.2 * sin(t * 0.2 + h.x * 6.3);\\n            vec2 gc = vec2(cos(ka) * 0.3, -0.42 + sin(ka) * 0.15);\\n            vec2 g = (d - gc) * vec2(1.0, 1.9);\\n            float ring = smoothstep(0.05, 0.0, abs(length(g) - 0.15));\\n            // The horseshoe's gap faces away from the centre.\\n            float open = smoothstep(-0.2, 0.5, dot(normalize(g + 1e-4), -normalize(gc - vec2(0.0, -0.42) + 1e-4)));\\n            gonad = max(gonad, ring * open);\\n        }\\n        // The subumbrella: the bell's underside, seen through it as a second, fainter dome.\\n        float under = smoothstep(0.08, 0.0, abs(length(vec2(d.x, (d.y + 0.05) * 1.25)) - 0.78)) * step(d.y, 0.0);\\n        float glass = 0.1 + 0.75 * edge + 0.18 * top + 0.22 * canals + 0.25 * under;\\n        vec3 bellCol = mix(themed(-0.03, 0.55, 0.62), vec3(0.85, 0.92, 1.0), 0.2);\\n        vec3 gonadCol = themed(0.06, 0.95, 0.6);\\n        // The rim itself is a bright, thin line of tissue.\\n        float rim = smoothstep(0.05, 0.0, abs(d.y - margin)) * smoothstep(1.05, 0.85, abs(d.x));\\n        cover = (bellCol * glass + gonadCol * gonad * 0.9 + bellCol * rim * 0.7) * inside;\\n        alpha = inside * (0.18 + 0.5 * edge + 0.5 * gonad);\\n    }\\n    // Below the rim: four frilled oral arms and the fine tentacles round the margin. Both hang\\n    // down and lag, swaying the other way when the bell squeezes.\\n    float below = q.y - bh * margin;\\n    if (below > -2.0 && below < r * 3.0) {\\n        float drag = (squeeze - 0.3) * 0.25;\\n        for (int i = 0; i < 4; i++) {\\n            float k = float(i);\\n            float len = r * (1.3 + 0.35 * fract(h.z * 7.0 + k * 0.37));\\n            float s = clamp(below / len, 0.0, 1.0);\\n            float x0 = bw * (k - 1.5) * 0.12;\\n            float sway = r * (0.16 * sin(below / (r * 0.55) - t * 0.9 + k * 1.7 + h.x * 6.3) * s\\n                       + drag * s * s * (k - 1.5) * 0.6);\\n            float width = r * (0.09 + 0.05 * sin(below / (r * 0.09) + k)) * (1.0 - 0.7 * s);\\n            float arm = smoothstep(width, width * 0.4, abs(q.x - x0 - sway)) * (1.0 - s) * step(0.0, below);\\n            // Frills: the arms' ruffled edges catch the light.\\n            float frill = 0.6 + 0.4 * sin(below / (r * 0.05) + q.x / (r * 0.04));\\n            cover += themed(0.02, 0.6, 0.6) * arm * 0.55 * frill;\\n            alpha = max(alpha, arm * 0.38);\\n        }\\n        for (int i = 0; i < 9; i++) {\\n            float k = float(i);\\n            float u = (k / 8.0) * 2.0 - 1.0;\\n            float len = r * (1.6 + 1.1 * fract(h.x * 13.0 + k * 0.61));\\n            float s = clamp(below / len, 0.0, 1.0);\\n            float x0 = bw * u * 0.96;\\n            float sway = r * (0.12 * sin(below / (r * 0.7) - t * 1.1 + k * 0.9 + h.y * 6.3) * s\\n                       - drag * u * s * 0.9);\\n            float line = smoothstep(1.6, 0.3, abs(q.x - x0 - sway)) * (1.0 - s) * step(0.0, below);\\n            cover += themed(-0.02, 0.5, 0.7) * line * 0.6;\\n            alpha = max(alpha, line * 0.45);\\n        }\\n    }\\n    return vec4(cover * (1.0 - haze), alpha * (1.0 - 0.5 * haze));\\n}\\n\\n// A layer of jellies, one at most in each cell, the cells rising slowly through the water.\\nvec4 swarm(vec2 w, float cellSize, float r, float rise, float t, float seed, float haze) {\\n    w.y += t * rise;\\n    vec2 g = floor(w / cellSize);\\n    vec3 col = vec3(0.0);\\n    float a = 0.0;\\n    // Tentacles hang well below a bell, so look at the cells above too.\\n    for (int j = -2; j <= 1; j++) {\\n        for (int i = -1; i <= 1; i++) {\\n            vec2 c = g + vec2(float(i), float(j));\\n            vec3 h = hash32(c + seed);\\n            if (h.z < 0.35) continue;\\n            vec2 at = (c + 0.5 + 0.55 * (hash22(c * 1.7 + seed) - 0.5)) * cellSize;\\n            float size = r * (0.75 + 0.45 * h.x);\\n            vec4 one = jelly(w, at, size, h, t, haze);\\n            col = col * (1.0 - one.a) + one.rgb;\\n            a = max(a, one.a);\\n        }\\n    }\\n    return vec4(col, a);\\n}\\n\\nvec4 paint(vec2 px) {\\n    float t = phase;\\n    vec2 uv = px / size;\\n    // Open water: darker with depth, a faint pale cast toward the surface.\\n    vec3 deep = themed(0.0, 0.85, 0.035);\\n    vec3 shallow = themed(-0.04, 0.8, 0.12);\\n    vec3 col = mix(shallow, deep, smoothstep(-0.1, 1.0, uv.y));\\n    // Shafts of light from the surface, slanting and slowly shifting with the waves overhead.\\n    vec2 wr = world(px, 0.15);\\n    float rays = pow(0.5 + 0.5 * gnoise(vec2((wr.x + wr.y * 0.35) / 70.0, t * 0.06)), 3.0)\\n               * (0.6 + 0.4 * gnoise(vec2(wr.x / 300.0 + t * 0.02, 2.0)));\\n    col += themed(-0.05, 0.5, 0.5) * rays * smoothstep(1.1, -0.1, uv.y) * 0.18;\\n    // Far jellies: smaller, slower, half lost in the blue.\\n    vec4 far = swarm(world(px, 0.55), 170.0, 26.0, 7.0, t, 3.0, 0.55);\\n    col = col * (1.0 - far.a * 0.5) + far.rgb * 0.55;\\n    // Marine snow: specks drifting down through the water, a few out of focus.\\n    vec2 ws = world(px, 0.8) + vec2(4.0 * sin(t * 0.21), -t * 5.0);\\n    vec2 sc = floor(ws / 34.0);\\n    vec2 sp = (sc + hash22(sc + 2.0)) * 34.0;\\n    float speck = smoothstep(1.3, 0.2, length(ws - sp)) * step(0.72, hash12(sc + 5.0));\\n    vec2 bc = floor(ws / 110.0);\\n    vec2 bp = (bc + hash22(bc + 8.0)) * 110.0;\\n    float blur = smoothstep(6.0, 1.0, length(ws - bp)) * step(0.8, hash12(bc + 3.0));\\n    col += themed(-0.03, 0.3, 0.7) * (speck * 0.35 + blur * 0.08);\\n    // Near jellies.\\n    vec4 near = swarm(world(px, 1.0), 300.0, 56.0, 11.0, t, 11.0, 0.0);\\n    col = col * (1.0 - near.a * 0.45) + near.rgb * 0.85;\\n    return laid(col, 0.4);\\n}\\n\"\n }\n};\n\n// The card's moving background in a browser: the widget's own shaders (BG_SHADERS, built into\n// backgrounds.js by tools/build_docs.py from shaders/), drawn with WebGL2. Where WebGL2 isn't there or\n// a shader won't build, a painted night sky stands in, as it does on the widget without a graphics card.\n//\n//   BG.renderer(canvas, keep)   draws one background into a canvas: .draw(kind, inputs) -> true or false\n//   BG.card(canvas, still)      the card's own background: runs it, resizes it, pauses it when hidden\n//   BG.paintSky(ctx, w, h, a)   the painted night sky\n//\n// Inputs, as the widget's Backdrop.qml gives them: phase (seconds of the effect's own clock),\n// strength (0 to 1), corner (radius in pixels), zoom, size [w, h] in CSS pixels, flow [x, y] (how far\n// it has travelled, in pixels) and tone [hue, saturation, lightness] (each 0 to 1).\n// Uses no other file but backgrounds.js, so the iPhone script can load it in a hidden web page.\nvar BG = (function () {\n\"use strict\";\n\nvar VERT = \"#version 300 es\\nin vec2 pos;\\nout vec2 qt_TexCoord0;\\n\" +\n           \"void main() { qt_TexCoord0 = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5); gl_Position = vec4(pos, 0.0, 1.0); }\\n\";\n\nfunction renderer(canvas, keep) {\n  var gl = null;\n  try {\n    gl = canvas.getContext(\"webgl2\", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,\n                                       preserveDrawingBuffer: !!keep, powerPreference: \"low-power\" });\n  } catch (e) { gl = null; }\n  if (!gl || typeof BG_SHADERS !== \"object\") return null;\n  var programs = {}, failed = {}, vs = null, buf = null, lost = false;\n\n  function setup() {\n    programs = {}; failed = {};\n    vs = gl.createShader(gl.VERTEX_SHADER);\n    gl.shaderSource(vs, VERT); gl.compileShader(vs);\n    buf = gl.createBuffer();\n    gl.bindBuffer(gl.ARRAY_BUFFER, buf);\n    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);\n  }\n  setup();\n  canvas.addEventListener(\"webglcontextlost\", function (e) { e.preventDefault(); lost = true; });\n  canvas.addEventListener(\"webglcontextrestored\", function () { lost = false; setup(); });\n\n  function program(kind) {\n    if (programs[kind]) return programs[kind];\n    if (failed[kind] || !BG_SHADERS.kinds[kind]) return null;\n    var fs = gl.createShader(gl.FRAGMENT_SHADER);\n    gl.shaderSource(fs, BG_SHADERS.head + BG_SHADERS.common + \"\\n\" + BG_SHADERS.kinds[kind] + \"\\n\" + BG_SHADERS.foot);\n    gl.compileShader(fs);\n    var p = gl.createProgram();\n    gl.attachShader(p, vs); gl.attachShader(p, fs);\n    gl.bindAttribLocation(p, 0, \"pos\");\n    gl.linkProgram(p);\n    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {\n      if (window.console) console.warn(\"wakeup: background\", kind, \"failed:\", gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(p));\n      failed[kind] = true; return null;\n    }\n    var at = {};\n    BG_SHADERS.inputs.forEach(function (u) { at[u[0]] = gl.getUniformLocation(p, u[0]); });\n    programs[kind] = { p: p, at: at };\n    return programs[kind];\n  }\n\n  // Draws `kind` filling the canvas at its current pixel size. False when it can't.\n  function draw(kind, u) {\n    if (lost || gl.isContextLost()) return false;\n    var pr = program(kind); if (!pr) return false;\n    gl.viewport(0, 0, canvas.width, canvas.height);\n    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);\n    gl.useProgram(pr.p);\n    var at = pr.at, t = u.tone || [0, 0, 0];\n    if (at.qt_Opacity) gl.uniform1f(at.qt_Opacity, u.opacity === undefined ? 1 : u.opacity);\n    if (at.phase) gl.uniform1f(at.phase, u.phase || 0);\n    if (at.strength) gl.uniform1f(at.strength, u.strength);\n    if (at.corner) gl.uniform1f(at.corner, u.corner || 0);\n    if (at.zoom) gl.uniform1f(at.zoom, u.zoom || 1);\n    if (at.size) gl.uniform2f(at.size, u.size[0], u.size[1]);\n    if (at.flow) gl.uniform2f(at.flow, (u.flow || [0, 0])[0], (u.flow || [0, 0])[1]);\n    if (at.tone) gl.uniform4f(at.tone, t[0], t[1], t[2], 0);\n    gl.bindBuffer(gl.ARRAY_BUFFER, buf);\n    gl.enableVertexAttribArray(0);\n    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);\n    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);\n    return true;\n  }\n  // Builds every background now, so the first switch to one doesn't stall. Returns the ones that work.\n  function warm() { return BG_SHADERS.order.filter(function (k) { return !!program(k); }); }\n  return { gl: gl, draw: draw, warm: warm, works: function (kind) { return !!program(kind); } };\n}\n\n// The night sky that stands in without WebGL2: the widget's own painted sky (Starfield.qml), with the\n// same seeded scatter, so it's the same sky every time. `alpha` is how much of it shows.\nfunction scatter(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }\nfunction paintSky(ctx, w, h, alpha, edge) {\n  var rnd = scatter(20261114), r = edge === undefined ? 20 : edge;\n  ctx.clearRect(0, 0, w, h);\n  ctx.fillStyle = \"#ffffff\";\n  var n = Math.round(150 * h / 1100) + 20;\n  for (var i = 0; i < n; i++) {\n    ctx.globalAlpha = alpha * (0.35 + rnd() * 0.6);\n    ctx.beginPath();\n    ctx.arc(r + rnd() * Math.max(0, w - 2 * r), 4 + rnd() * Math.max(0, h - 8), 0.4 + rnd() * 1.1, 0, Math.PI * 2);\n    ctx.fill();\n  }\n  ctx.globalAlpha = 1;\n}\n\n// The card's background. `set(look)` takes { shown, kind, strength (5 to 100), flow, angle, motion,\n// tone [h, s, l] in 0..1, corner }; it runs while the page is showing, at the pace and in the direction\n// they give, and holds still where the device asks for less motion. TL (timeline.js) gives the speeds.\nfunction card(canvas) {\n  var r = renderer(canvas, false), ctx2d = null;\n  var look = null, phase = 20, travel = [0, 0], last = 0, frame = 0, cssW = 0, cssH = 0;\n  var scale = Math.min(window.devicePixelRatio || 1, 1.5), slow = 0, frames = 0;\n  var calm = window.matchMedia ? window.matchMedia(\"(prefers-reduced-motion: reduce)\") : { matches: false };\n  var api = { ok: !!r, calm: calm.matches, set: set, redraw: paint };\n\n  function size() {\n    var b = canvas.getBoundingClientRect();\n    cssW = Math.max(1, b.width); cssH = Math.max(1, b.height);\n    var w = Math.max(1, Math.round(cssW * scale)), h = Math.max(1, Math.round(cssH * scale));\n    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; return true; }\n    return false;\n  }\n  function moving() {\n    return look && look.shown && r && !calm.matches && document.visibilityState !== \"hidden\"\n        && (TL.motionRate(look.motion) > 0 || TL.flowSpeed(look.flow) !== 0);\n  }\n  function paint() {\n    if (!look) return;\n    size();\n    if (!look.shown) { if (r) r.gl.clear(r.gl.COLOR_BUFFER_BIT); else if (ctx2d) ctx2d.clearRect(0, 0, canvas.width, canvas.height); return; }\n    var drawn = r && r.draw(look.kind, { phase: phase, strength: look.strength / 100, corner: look.corner, zoom: 1,\n                                          size: [cssW, cssH], flow: travel, tone: look.tone });\n    if (!drawn) sky();\n  }\n  // Without WebGL2, or when a background fails: the painted sky, faint as on the widget.\n  function sky() {\n    if (r) { api.ok = r.works(look.kind) ? api.ok : false; }\n    if (!ctx2d) {\n      if (r) {   // a canvas that held a WebGL context can't be painted in 2D: use a second one\n        var c2 = document.createElement(\"canvas\");\n        c2.className = canvas.className; c2.setAttribute(\"aria-hidden\", \"true\");\n        canvas.replaceWith(c2); canvas = c2; r = null;\n      }\n      ctx2d = canvas.getContext(\"2d\");\n      if (!ctx2d) return;\n    }\n    var w = canvas.width, h = canvas.height;\n    ctx2d.setTransform(scale, 0, 0, scale, 0, 0);\n    paintSky(ctx2d, w / scale, h / scale, Math.max(0.05, look.strength / 100) * 0.6, look.corner);\n    ctx2d.setTransform(1, 0, 0, 1, 0, 0);\n  }\n  function tick(t) {\n    frame = 0;\n    if (!moving()) { last = 0; return; }\n    var dt = last ? Math.min((t - last) / 1000, 0.1) : 0;   // after a stall, carry on rather than leap\n    last = t;\n    phase += dt * TL.motionRate(look.motion);\n    var speed = TL.flowSpeed(look.flow), head = TL.flowHeading(look.angle);\n    travel[0] = (travel[0] + head.x * speed * dt) % 8192; travel[1] = (travel[1] + head.y * speed * dt) % 8192;\n    if (phase > 3600) phase -= 3600;\n    var t0 = performance.now();\n    paint();\n    // A phone that can't keep up draws fewer pixels rather than stutter (the backgrounds are soft).\n    if (dt) { slow += performance.now() - t0 > 22 || dt > 0.03 ? 1 : 0; frames++; }\n    if (frames >= 45) { if (slow > 30 && scale > 0.5) { scale = Math.max(0.5, scale * 0.75); } slow = 0; frames = 0; }\n    frame = requestAnimationFrame(tick);\n  }\n  function wake() { if (!frame && moving()) { last = 0; frame = requestAnimationFrame(tick); } }\n  function set(next) { look = next; paint(); wake(); }\n\n  if (window.ResizeObserver) new ResizeObserver(function () { if (size() || !moving()) paint(); }).observe(canvas);\n  document.addEventListener(\"visibilitychange\", function () { if (document.visibilityState === \"hidden\") { phase %= 3600; } else wake(); });\n  var onCalm = function () { api.calm = calm.matches; paint(); wake(); };\n  if (calm.addEventListener) calm.addEventListener(\"change\", onCalm); else if (calm.addListener) calm.addListener(onCalm);\n  api.canvas = function () { return canvas; };\n  return api;\n}\n\n// Small still pictures of each background, for the picker: drawn by one hidden WebGL2 canvas, then\n// copied into a plain canvas per picture, so the page holds two WebGL contexts at most.\nvar helper;\nfunction still(target, kind, u) {\n  if (helper === undefined) {\n    var c = document.createElement(\"canvas\");\n    helper = { canvas: c, r: renderer(c, true) };\n  }\n  if (!helper.r) return false;\n  var hc = helper.canvas;\n  if (hc.width !== target.width || hc.height !== target.height) { hc.width = target.width; hc.height = target.height; }\n  if (!helper.r.draw(kind, u)) return false;\n  var ctx = target.getContext(\"2d\");\n  ctx.clearRect(0, 0, target.width, target.height);\n  ctx.drawImage(hc, 0, 0);\n  return true;\n}\n\nreturn { renderer: renderer, card: card, still: still, paintSky: paintSky };\n})();\n"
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
