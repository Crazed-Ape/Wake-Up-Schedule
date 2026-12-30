// The try-out card. All the time logic is the widget's own (timeline.js, copied from the
// Plasma package by tools/build_docs.py, as the TL object); this file only draws and edits.
// Everything is built with createElement and textContent, never innerHTML, because names
// on the card are typed by the visitor.
(function () {
"use strict";
var KEY = "wakeup-try-v1";
var root = document.getElementById("card");
var sheet = document.getElementById("sheet");
var hint = document.getElementById("hint");

// ------------------------------------------------------------------ state, kept on this device
function fresh() {
  return { title: TL.DEFAULT_TITLE, eventMin: TL.DEFAULT_EVENT, eventLabel: TL.DEFAULT_EVENT_LABEL,
           sleep: TL.DEFAULT_SLEEP, steps: TL.defaultSteps(), color: TL.DEFAULT_PALETTE, use24h: false,
           off: false, live: true, ripple: true, recent: [], started: false, customColors: [],
           // The card's background, as the widget keeps it (showStars, background, starStrength,
           // backgroundFlow, backgroundAngle, backgroundMotion in its settings).
           bgOn: true, sleepFold: false, plate: 100, bg: TL.DEFAULT_BACKGROUND, bgStrength: 35, bgFlow: 0, bgAngle: 0, bgMotion: TL.DEFAULT_MOTION };
}
// The downloads page shows this card inside a picture of a phone (embed.html sets WAKE_UP_PREVIEW). There it
// starts from the example, saves nothing and never takes the keyboard, so it can't change or disturb the real page.
var PREVIEW = !!window.WAKE_UP_PREVIEW;
function load() {
  if (PREVIEW) { var p = fresh(); p.started = true; return p; }
  try {
    var s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (!s || typeof s !== "object") return fresh();
    if (s.started === undefined) s.started = true;   // saved by an earlier version: not a first visit
    var f = fresh();
    for (var k in f) if (s[k] === undefined) s[k] = f[k];
    s.title = String(s.title).trim().slice(0, 60) || f.title;
    s.eventLabel = String(s.eventLabel).trim().slice(0, 60) || f.eventLabel;
    s.steps = TL.normalize(s.steps);
    s.sleep = TL.clamp(Math.round(s.sleep) || TL.DEFAULT_SLEEP, TL.MIN_SLEEP, TL.MAX_SLEEP);
    s.eventMin = TL.mod(Math.round(s.eventMin) || 0);
    s.customColors = TL.parseColors(JSON.stringify(s.customColors));
    s.color = TL.clamp(Math.round(s.color) || 0, 0, TL.PALETTE.length + s.customColors.length - 1);
    s.bg = TL.cleanBackground(s.bg);
    s.bgStrength = TL.clamp(Math.round(s.bgStrength) || 35, 5, 100);
    s.bgFlow = TL.clamp(Math.round(s.bgFlow) || 0, -TL.FLOW_LIMIT, TL.FLOW_LIMIT);
    s.bgAngle = TL.cleanAngle(s.bgAngle);
    s.bgMotion = TL.clamp(Math.round(Number(s.bgMotion)), 0, 100);
    s.plate = TL.clamp(Math.round(Number(s.plate)), 0, 100); if (isNaN(s.plate)) s.plate = 100;
    if (isNaN(s.bgMotion)) s.bgMotion = TL.DEFAULT_MOTION;
    s.recent = TL.parseRecent(JSON.stringify(s.recent));
    ["use24h", "off", "live", "ripple", "started", "bgOn", "sleepFold"].forEach(function (b) { s[b] = !!s[b]; });
    return s;
  } catch (e) { return fresh(); }
}
var S = load();
function save() { if (PREVIEW) return; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

// ------------------------------------------------------------------ colours, worked out from one hue like the card's Theme
function hsl(h, s, l, a) { return "hsla(" + ((h % 360) + 360) % 360 + "," + Math.max(0, Math.min(100, s)) + "%," + Math.max(0, Math.min(100, l)) + "%," + (a === undefined ? 1 : a) + ")"; }
// How far apart two [hue, saturation, lightness] colours are in brightness, as WCAG counts it: 1 (the same) to 21.
function ratio(a, b) {
  function lum(c) {
    var s = Math.min(100, Math.max(0, c[1])) / 100, l = Math.min(100, Math.max(0, c[2])) / 100, m = s * Math.min(l, 1 - l);
    var v = [0, 8, 4].map(function (n) { var k = (n + ((c[0] % 360) + 360) / 30) % 12, x = l - m * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  var x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function paintColors() {
  // On the page itself, so the time editor (outside the card) gets the same colours.
  var p = colour(), st = document.documentElement.style;
  function tone(dh, ds, dl, a) { return hsl(p.h + dh, p.s + ds, p.l + dl, a); }
  function tint(s, l) { return hsl(p.h, s, l); }
  st.setProperty("--c-card", tone(0, -9, -25)); st.setProperty("--c-line", tone(0, -5, -12));
  st.setProperty("--c-bar", tone(0, 0, 0)); st.setProperty("--c-barTop", tone(0, 0, 6)); st.setProperty("--c-barLine", tone(0, -4, 10));
  // Words on the top row: the pale tint of its colour, or white, or near-black on the light ones, whichever is the first to read
  // at 4.5:1 across the row's middle, where they sit. The widget's title bar does the same (Theme.qml, barInk).
  var row = [[p.h, p.s, p.l], [p.h, p.s, p.l + 3]], pale = [p.h - 1, p.s + 17, p.l + 51], white = [0, 0, 100], black = [240, 43, 4];
  function reads(c) { return Math.min.apply(null, row.map(function (b) { return ratio(c, b); })); }
  var ink = reads(pale) >= 4.5 ? pale : reads(white) >= reads(black) ? white : black;
  st.setProperty("--c-ink", hsl(ink[0], ink[1], ink[2])); st.setProperty("--c-inkOn", ink === black ? hsl(240, 43, 4) : "#fff");
  st.setProperty("--c-bright", tone(-1, 17, 51)); st.setProperty("--c-accent", tint(72, 67));
  st.setProperty("--c-fieldBg", tone(0, -5, -20)); st.setProperty("--c-fieldEdge", tone(-1, 58, 40));
  st.setProperty("--c-button", tone(0, 0, -11)); st.setProperty("--c-dot", tone(0, -8, 30)); st.setProperty("--c-dotEdge", tone(0, -6, 42));
  document.querySelector('meta[name="theme-color"]').content = tone(0, -9, -25);
}
// The colour in use: one of the six, or one of your own.
function colour() { return TL.colorAt(S.color, S.customColors); }
function isCustom() { return S.color >= TL.PALETTE.length && S.color - TL.PALETTE.length < S.customColors.length; }
// A swatch's ring, as the widget draws its own colours' rings.
function ringOf(c) { return c.ring || hsl(c.h, c.s + 8, c.l + 22); }
function paintSleep(hours) {
  var look = TL.sleepLook(hours), b = look.border, st = document.documentElement.style;
  st.setProperty("--sl-color", look.color);
  st.setProperty("--sl-border", "rgba(" + b[0] + "," + b[1] + "," + b[2] + "," + b[3] + ")");
  st.setProperty("--sl-glow", look.left ? "rgba(" + b[0] + "," + b[1] + "," + b[2] + "," + look.left.a + ")" : "rgba(" + b[0] + "," + b[1] + "," + b[2] + "," + (look.right.a * 0.6) + ")");
}

// ------------------------------------------------------------------ helpers
// el("button", { class: "x", text: "Hi", "data-a": "go" }, [children]): attributes are set as text, never parsed as HTML.
function moonIcon() {
  var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), u = document.createElementNS(NS, "use");
  s.setAttribute("class", "moonic"); s.setAttribute("aria-hidden", "true"); s.setAttribute("viewBox", "0 0 24 24");
  u.setAttribute("href", "#i-moon"); s.appendChild(u); return s;
}
function el(tag, attrs, kids) {
  var e = document.createElement(tag);
  for (var k in attrs || {}) {
    var v = attrs[k];
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k === "value") e.value = v;
    else e.setAttribute(k, v === true ? "" : String(v));
  }
  (kids || []).forEach(function (c) {
    if (c === null || c === undefined || c === false) return;
    e.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  });
  return e;
}
// A clock time with its AM or PM spelled out, big enough to read half awake.
function clock(min, cls) {
  var c = TL.fmtClock(min, S.use24h);
  var e = el("span", { class: "clk" + (cls ? " " + cls : "") }, [c.text]);
  if (c.period) { e.appendChild(document.createTextNode(" ")); e.appendChild(el("span", { class: "ampm", text: c.period })); }
  return e;
}
function line(min) { return TL.fmtClockLine(min, S.use24h); }
function dur(m) { return TL.fmtDuration(m); }
// This minute, in milliseconds, and the event's next moment. Bedtime, the alarm and the steps count back from that
// moment in real minutes (TL.statusAt), so they're right on the nights the clocks change too, as on the widget.
function nowMs() { return Math.floor(Date.now() / 60000) * 60000; }
function nowMin() { return TL.clockAt(nowMs()); }
function eventMs() { return TL.nextAt(nowMs(), S.eventMin); }
function statusNow() { return TL.statusAt(nowMs(), eventMs(), S.eventMin, S.steps, S.sleep); }
function bold(t) { return el("b", { text: t }); }
var toastTimer;
function toast(msg) {
  var t = root.querySelector(".toast"); if (!t || !msg) return;
  t.textContent = msg; t.classList.add("on"); clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove("on"); }, Math.max(2600, msg.length * 60));
}
function change(fn, msg) { fn(); save(); draw(); toast(msg); }
function setTitle(st) {
  document.title = S.off ? "Wake-Up · night off" : "Wake-Up · " + TL.headline(st, S.eventMin, S.steps, S.sleep, S.eventLabel, S.use24h).full;
}

// ------------------------------------------------------------------ the card's background, and the drawers for it and the colours
// The background is the widget's own (BG, backdrop.js), behind everything on the card.
// (A page held from an older visit may lack backdrop.js for one load: then the card goes without.)
var fx = window.BG ? BG.card(el("canvas", { class: "bgfx", "aria-hidden": "true" }))
  : { ok: false, calm: false, set: function () {}, canvas: function () { return document.createTextNode(""); } };
function bgLook() {
  var c = colour();
  return { shown: S.bgOn, kind: S.bg, strength: S.bgStrength, flow: S.bgFlow, angle: S.bgAngle, motion: S.bgMotion,
           tone: [c.h / 360, c.s / 100, c.l / 100], corner: 21 };
}
function paintBackdrop() { fx.set(bgLook()); }

// Icons, drawn as SVG paths (the widget's own, from its Icons.js).
var SVGNS = "http://www.w3.org/2000/svg";
var SPARKLE = "M6.5 1.8C6.9 4.6 8.4 6.1 11.2 6.5C8.4 6.9 6.9 8.4 6.5 11.2C6.1 8.4 4.6 6.9 1.8 6.5C4.6 6.1 6.1 4.6 6.5 1.8ZM11 9.6v3M9.5 11.1h3";
var PALETTE = "M7 1.4C3.8 1.4 1.4 3.8 1.4 6.8c0 3 2.4 5.8 5.4 5.8.9 0 1.4-.5 1.4-1.2 0-.7-.6-1-.6-1.7 0-.6.5-1 1.1-1h1.4c1.9 0 2.6-1.3 2.6-2.7C12.7 3.4 10.2 1.4 7 1.4ZM4.1 6.9h.01M5.3 4.3h.01M8.3 3.9h.01M10.3 5.9h.01";
var CHEVRON = "M3.5 5.5 7 9l3.5-3.5";
var SLASHED = "M7 1.5a5.5 5.5 0 1 0 0 11a5.5 5.5 0 1 0 0-11ZM3.1 3.1l7.8 7.8";
function svg(tag, attrs, kids) {
  var e = document.createElementNS(SVGNS, tag);
  for (var k in attrs) e.setAttribute(k, String(attrs[k]));
  (kids || []).forEach(function (c) { e.appendChild(c); });
  return e;
}
function icon(path, px) {
  return svg("svg", { viewBox: "0 0 14 14", width: px, height: px, "aria-hidden": "true", focusable: "false" },
             [svg("path", { d: path, fill: "none", stroke: "currentColor", "stroke-width": 1.2, "stroke-linecap": "round", "stroke-linejoin": "round" })]);
}

// A slider: its name and value on one line, the track under them. Double-click puts it back to `reset`.
// data-r names it for the input handler below.
function tune(key, label, min, max, value, readout, reset, track) {
  var id = "tune-" + key;
  return el("div", { class: "tune" }, [
    el("div", { class: "tune-top" }, [el("label", { for: id, text: label }), el("output", { for: id, "data-o": key, text: readout })]),
    el("input", { id: id, type: "range", min: min, max: max, step: 1, value: value, "data-r": key, "data-reset": reset,
                  "aria-valuetext": readout, style: track ? "--track:" + track : null })
  ]);
}

// The colours: the six built-in ones, your own, and a "+" that makes a new one from whatever is
// showing. One of your own gets three sliders, kept inside the limits that keep the card readable.
var openColors = false;
function colorDrawer() {
  var all = TL.PALETTE.concat(S.customColors), L = TL.COLOR_LIMITS;
  var orbs = all.map(function (c, i) {
    var name = c.name ? c.name + " card" : "Your colour " + (i - TL.PALETTE.length + 1);
    return el("button", { type: "button", class: "swatch" + (i === S.color ? " on" : ""), "data-a": "color", "data-i": i,
                          style: "background:" + ringOf(c), "aria-label": name, "aria-pressed": i === S.color ? "true" : "false" });
  });
  if (S.customColors.length < TL.MAX_CUSTOM_COLORS)
    orbs.push(el("button", { type: "button", class: "swatch add-colour", "data-a": "addcolor", "aria-label": "New colour, starting from this one", text: "+" }));
  var kids = [el("div", { class: "orbs" }, orbs)];
  if (isCustom()) {
    var c = colour();
    kids.push(el("div", { class: "own" }, [
      tune("h", "Hue", L.h[0], L.h[1], c.h, String(c.h) + "°", null, hueTrack(c)),
      tune("s", "Strength", L.s[0], L.s[1], c.s, c.s + "%", null, satTrack(c)),
      tune("l", "Brightness", L.l[0], L.l[1], c.l, c.l + "%", null, litTrack(c)),
      el("button", { type: "button", class: "linkish", "data-a": "rmcolor", text: "Remove this colour" })
    ]));
  } else kids.push(el("p", { class: "drawer-note", text: "+ makes your own colour, with sliders." }));
  return el("div", { class: "colors" + (openColors ? " open" : ""), role: "group", "aria-label": "Card colour" }, kids);
}
function hueTrack(c) { return "linear-gradient(90deg," + [0, 60, 120, 180, 240, 300, 359].map(function (h) { return hsl(h, c.s, c.l); }).join(",") + ")"; }
function satTrack(c) { return "linear-gradient(90deg," + hsl(c.h, TL.COLOR_LIMITS.s[0], c.l) + "," + hsl(c.h, TL.COLOR_LIMITS.s[1], c.l) + ")"; }
function litTrack(c) { return "linear-gradient(90deg," + hsl(c.h, c.s, TL.COLOR_LIMITS.l[0]) + "," + hsl(c.h, c.s, TL.COLOR_LIMITS.l[1]) + ")"; }

// The backgrounds: a small still of each, in the card's colour, and Off; then which way it drifts
// (the dial and Flow), the pace of its own effect (Animation) and how much of it shows (Strength).
var openBg = false;
function bgCaption() {
  return !S.bgOn ? "off" : TL.BACKGROUNDS[TL.backgroundIndex(S.bg)].name.toLowerCase() + " · " + TL.describeFlow(S.bgFlow, S.bgAngle);
}
function flowText(v) { return v === 0 ? "still" : (v > 0 ? "+" : "") + v; }
function motionText(v) { return v === 0 ? "paused" : TL.motionRate(v).toFixed(1) + "×"; }
function bgDrawer() {
  var tiles = TL.BACKGROUNDS.map(function (b) {
    var on = S.bgOn && S.bg === b.id;
    return el("button", { type: "button", class: "tile" + (on ? " on" : ""), "data-a": "bg", "data-k": b.id,
                          "aria-pressed": on ? "true" : "false", "aria-label": b.name + ". " + b.blurb, title: b.blurb },
              [preview(b.id), el("span", { class: "tn", text: b.name })]);
  });
  tiles.push(el("button", { type: "button", class: "tile off" + (!S.bgOn ? " on" : ""), "data-a": "bg", "data-k": "",
                            "aria-pressed": !S.bgOn ? "true" : "false", "aria-label": "Off. No background: just the card's colour" },
                [icon(SLASHED, 20), el("span", { class: "tn", text: "Off" })]));
  var notes = [];
  if (!fx.ok) notes.push(el("p", { class: "drawer-note", text: "This browser can't draw the moving backgrounds, so a plain night sky shows whichever you pick. They work in a recent Chrome, Edge, Firefox or Safari." }));
  if (fx.ok && fx.calm) notes.push(el("p", { class: "drawer-note", text: "Your device asks for less motion, so the background holds still here." }));
  var box = el("div", { class: "bgs" + (openBg ? " open" : ""), role: "group", "aria-label": "Background" }, [
    el("div", { class: "bgs-head" }, [el("span", { class: "cap", text: "BACKGROUND" }), el("span", { class: "now", "data-o": "caption", text: bgCaption() })]),
    el("div", { class: "tiles" }, tiles),
    el("div", { class: "drift" + (S.bgOn ? "" : " dim") }, [
      el("div", { class: "dialbox" }, [dial(), el("output", { class: "deg", "data-o": "angle", text: S.bgAngle + "°" })]),
      el("div", { class: "tunes" }, [
        tune("flow", "Flow", -TL.FLOW_LIMIT, TL.FLOW_LIMIT, S.bgFlow, flowText(S.bgFlow), 0),
        tune("motion", "Animation", 0, 100, S.bgMotion, motionText(S.bgMotion), TL.DEFAULT_MOTION),
        tune("strength", "Strength", 5, 100, S.bgStrength, S.bgStrength + "%", 35),
        tune("plate", "Text boxes", 0, 100, S.plate, plateText(S.plate), 100)])
    ]),
    el("p", { class: "drawer-note small", text: "Drag or tap round the dial to turn the drift (arrow keys work too). Double-click a control to put it back." })
  ].concat(notes));
  // With the background off, its controls rest until it's back on (as on the widget).
  if (!S.bgOn) {
    box.querySelectorAll(".drift input").forEach(function (r) { r.disabled = true; });
    var d = box.querySelector("[data-dial]"); d.setAttribute("aria-disabled", "true"); d.setAttribute("tabindex", "-1");
  }
  return box;
}

// The stills: drawn once per background, colour and size, and kept, so redrawing the card is cheap.
var stills = {};
function preview(kind) {
  if (!stills[kind]) stills[kind] = { canvas: el("canvas", { class: "pv", "aria-hidden": "true" }), key: "" };
  return stills[kind].canvas;
}
var stillQueue = [], stillFrame = 0;
function paintPreviews() {
  if (!fx.ok) return;
  var c = colour(), ratio = Math.min(window.devicePixelRatio || 1, 2);
  stillQueue = TL.BACKGROUNDS.map(function (b) { return b.id; }).filter(function (k) {
    var st = stills[k], box = st.canvas.getBoundingClientRect();
    var w = Math.round(box.width * ratio), h = Math.round(box.height * ratio);
    st.want = { w: w, h: h, cw: box.width, ch: box.height, key: [k, c.h, c.s, c.l, w, h].join(",") };
    return w > 0 && st.key !== st.want.key;
  });
  // One a frame, so opening the drawer never stalls the page.
  if (!stillFrame && stillQueue.length) stillFrame = requestAnimationFrame(nextStill);
}
function nextStill() {
  stillFrame = 0;
  var k = stillQueue.shift(); if (!k) return;
  var st = stills[k], w = st.want, c = colour();
  st.canvas.width = w.w; st.canvas.height = w.h;
  if (BG.still(st.canvas, k, { phase: 9, strength: 1, corner: 8, zoom: k === "stars" ? 1.6 : 2.2, size: [w.cw, w.ch],
                               flow: [0, 0], tone: [c.h / 360, c.s / 100, c.l / 100] })) st.key = w.key;
  if (stillQueue.length) stillFrame = requestAnimationFrame(nextStill);
}

// The Angle dial: where a positive Flow goes (0 degrees is straight down, turning clockwise). The
// knob sits on the ring there; the arrow in the middle shows where the background is heading now,
// and grows with its speed. Drag or tap round the ring (it clicks to every 45 degrees; hold Shift
// to move freely), scroll over it, or use the arrow keys (Shift: 15 degrees). Double-click: 0.
var DIAL = 72, RING = DIAL / 2 - 8;
function dial() {
  var ticks = [];
  for (var i = 0; i < 12; i++) {
    var a = i * Math.PI / 6, major = i % 3 === 0, r1 = RING + (major ? 4 : 3), r0 = RING - (major ? 3 : 1);
    ticks.push(svg("line", { x1: DIAL / 2 - Math.sin(a) * r0, y1: DIAL / 2 + Math.cos(a) * r0, x2: DIAL / 2 - Math.sin(a) * r1, y2: DIAL / 2 + Math.cos(a) * r1,
                             class: major ? "tick major" : "tick" }));
  }
  var d = el("div", { class: "dial", role: "slider", tabindex: "0", "aria-label": "Angle of the drift", "aria-valuemin": "0", "aria-valuemax": "359",
                      "aria-valuenow": String(S.bgAngle), "data-dial": "1" }, [
    svg("svg", { viewBox: "0 0 " + DIAL + " " + DIAL, width: DIAL, height: DIAL, "aria-hidden": "true", focusable: "false" }, [
      svg("circle", { cx: DIAL / 2, cy: DIAL / 2, r: DIAL / 2 - 1, class: "dish" }),
      svg("g", {}, ticks),
      svg("g", { class: "arrow" }, [svg("line", { x1: DIAL / 2, y1: DIAL / 2, x2: DIAL / 2, y2: DIAL / 2 }), svg("path", { d: "M0 0" })]),
      svg("circle", { cx: DIAL / 2, cy: DIAL / 2, r: 3.5, class: "hub" }),
      svg("circle", { cx: DIAL / 2, cy: DIAL / 2 + RING, r: 7, class: "knob" })])
  ]);
  var held = false;
  function pick(e) {
    if (!S.bgOn) return;
    var b = d.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
    if (dx * dx + dy * dy < 16) return;   // too near the middle to tell a direction
    var a = Math.atan2(-dx, dy) * 180 / Math.PI;
    if (!e.shiftKey) { var snap = Math.round(a / 45) * 45; if (Math.abs(a - snap) < 6) a = snap; }
    setAngle(Math.round(a));
  }
  d.addEventListener("pointerdown", function (e) { held = true; d.focus(); try { d.setPointerCapture(e.pointerId); } catch (x) {} pick(e); e.preventDefault(); });
  d.addEventListener("pointermove", function (e) { if (held) pick(e); });
  d.addEventListener("pointerup", function () { held = false; save(); });
  d.addEventListener("pointercancel", function () { held = false; save(); });
  d.addEventListener("dblclick", function () { if (S.bgOn) { setAngle(0); save(); } });
  d.addEventListener("wheel", function (e) { if (!S.bgOn) return; e.preventDefault(); setAngle(S.bgAngle + (e.deltaY + e.deltaX < 0 ? 5 : -5)); save(); }, { passive: false });
  d.addEventListener("keydown", function (e) {
    var step = e.shiftKey ? 15 : 1, k = e.key, to = null;
    if (k === "ArrowRight" || k === "ArrowUp") to = S.bgAngle + step;
    else if (k === "ArrowLeft" || k === "ArrowDown") to = S.bgAngle - step;
    else if (k === "PageUp") to = S.bgAngle + 45;
    else if (k === "PageDown") to = S.bgAngle - 45;
    else if (k === "Home") to = 0;
    if (to === null || !S.bgOn) return;
    e.preventDefault(); setAngle(to); save();
  });
  return d;
}
function setAngle(a) {
  a = TL.cleanAngle(a); if (a === S.bgAngle) return;
  S.bgAngle = a; paintDial(); paintBgText(); paintBackdrop();
}
function paintDial() {
  var d = root.querySelector("[data-dial]"); if (!d) return;
  var at = TL.flowHeading(S.bgAngle), c = DIAL / 2;
  var knob = d.querySelector(".knob");
  knob.setAttribute("cx", c + at.x * RING); knob.setAttribute("cy", c + at.y * RING);
  var len = S.bgFlow === 0 ? 0 : 8 + (RING - 14) * Math.min(1, Math.abs(S.bgFlow) / 100);
  var arrow = d.querySelector(".arrow");
  arrow.setAttribute("transform", "rotate(" + (S.bgAngle + (S.bgFlow < 0 ? 180 : 0)) + " " + c + " " + c + ")");
  var ln = arrow.querySelector("line"), head = arrow.querySelector("path");
  ln.setAttribute("y2", c + Math.max(0, len - 4));
  head.setAttribute("d", len ? "M" + (c - 4) + " " + (c + len - 6) + "L" + (c + 4) + " " + (c + len - 6) + "L" + c + " " + (c + len + 1) + "Z" : "M0 0");
  d.classList.toggle("moving", S.bgFlow !== 0);
  d.setAttribute("aria-valuenow", String(S.bgAngle));
  d.setAttribute("aria-valuetext", S.bgAngle + " degrees, " + (S.bgFlow === 0 ? "the background is still" : "drifting " + TL.describeFlow(S.bgFlow, S.bgAngle)));
}
function paintBgText() {
  var put = function (k, t) { var o = root.querySelector('[data-o="' + k + '"]'); if (o) o.textContent = t; };
  put("caption", bgCaption()); put("angle", S.bgAngle + "°");
}

// ------------------------------------------------------------------ the card
function draw() {
  paintPlate();
  paintColors();
  var steps = S.steps, st = statusNow(), bed = st.bedClock;
  // Live as on the widget: once under 8 hours of sleep are left, show the sleep you'd get if you fell
  // asleep this minute, which is the time left until the alarm (TL.showLiveSleep, mode 1).
  var liveOn = !S.off && TL.showLiveSleep(S.live ? 1 : 0, st);
  var shownHours = liveOn ? Math.max(1, Math.floor(st.untilAlarm / 60)) : S.sleep;
  paintSleep(shownHours);

  var bar = el("div", { class: "bar" }, [
    el("span", { class: "side" }, [
      el("button", { type: "button", class: "round", "data-a": "colors", "aria-label": "Card colour", "aria-expanded": openColors ? "true" : "false" }, [icon(PALETTE, 19)]),
      el("button", { type: "button", class: "round" + (openBg ? " on" : ""), "data-a": "bgs", "aria-label": "Background", "aria-expanded": openBg ? "true" : "false" }, [icon(SPARKLE, 18)])]),
    el("span", { class: "name", text: "WAKE-UP SCHEDULE" }),
    el("button", { type: "button", class: "round wide", "data-a": "h24", text: S.use24h ? "24h" : "12h",
                   "aria-label": S.use24h ? "Clock: 24-hour. Switch to 12-hour with AM and PM" : "Clock: 12-hour with AM and PM. Switch to 24-hour" })
  ]);
  var colors = colorDrawer();
  var bgs = bgDrawer();

  function nudge(d) {
    return el("button", { type: "button", "data-a": "ev", "data-d": d, text: (d > 0 ? "+" : "−") + Math.abs(d),
                          "aria-label": Math.abs(d) + " minutes " + (d > 0 ? "later" : "earlier") });
  }
  var head = el("div", { class: "head" }, [
    el("input", { class: "title", "data-e": "title", value: S.title, "aria-label": "Schedule name", maxlength: 60, spellcheck: "false", autocomplete: "off" }),
    el("div", { class: "nudge" }, [nudge(-30), nudge(-15),
      el("button", { type: "button", class: "pill", "data-a": "edit-ev", "aria-label": "Event time, " + line(S.eventMin) + ". Change it" }, [clock(S.eventMin)]),
      nudge(15), nudge(30)]),
    el("input", { class: "evlabel", "data-e": "eventLabel", value: S.eventLabel, "aria-label": "Event name", maxlength: 60, spellcheck: "false", autocomplete: "off" }),
    el("div", { class: "when", text: (st.eventIsToday ? "today" : "tomorrow") + " · in " + dur(st.untilEvent) }),
    el("button", { type: "button", class: "switch" + (S.off ? " off" : ""), "data-a": "off", role: "switch", "aria-checked": S.off ? "false" : "true" },
       [el("i", { "aria-hidden": "true" }), S.off ? "Night off · tap to turn the schedule on" : "Schedule on"])
  ]);

  var hours = el("div", { class: "hours", role: "group", "aria-label": "Hours of sleep" }, [1, 2, 3, 4, 5, 6, 7, 8].map(function (n) {
    return el("button", { type: "button", "data-a": "sleep", "data-n": n, class: (n <= shownHours ? "lit " : "") + (n === S.sleep ? "sel" : ""),
                          "aria-label": n + (n === 1 ? " hour" : " hours") + " of sleep", "aria-pressed": n === S.sleep ? "true" : "false" },
                [el("span", { "aria-hidden": "true" }), String(n)]);
  }));
  var sleeprow = liveOn
    ? el("div", { class: "sleeprow" }, [
        el("div", {}, [el("div", { class: "lab", text: "Asleep now" }), el("div", { class: "big", text: dur(st.untilAlarm) })]),
        el("span", { class: "arrow", "aria-hidden": "true", text: "→" }),
        el("div", {}, [el("div", { class: "lab", text: "Alarm" }), el("div", { class: "big" }, [clock(st.alarmClock)])])])
    : el("div", { class: "sleeprow" }, [
        el("div", {}, [el("div", { class: "lab", text: "Asleep by" }), el("div", { class: "big" }, [clock(bed)])]),
        el("span", { class: "arrow", "aria-hidden": "true", text: "→" }),
        el("div", { class: "hrs" }, [el("span", { class: "num", text: String(S.sleep) }), el("span", { class: "unit" }, ["hours", el("br"), "of sleep"])])]);
  var until = S.off ? el("div", { class: "until", text: "Night off: no alarm needed" })
    : st.phase === "plan" ? el("div", { class: "until" }, [bold(dur(st.untilSleep)), " until bedtime"])
    : st.phase === "late" ? el("div", { class: "until" }, ["Bedtime has passed: fall asleep now for ", bold(dur(st.sleepIfNow))])
    : el("div", { class: "until" }, ["The alarm has gone off: next is ", bold(st.nextIndex >= steps.length ? S.eventLabel : steps[st.nextIndex].label), " in " + dur(st.untilNext)]);
  // The hours here are real hours, so a night the clocks change says why they look off.
  if (!S.off) TL.clockNotes(st, S.eventMin, S.use24h).forEach(function (n) { until.appendChild(el("br")); until.appendChild(document.createTextNode(n)); });
  // Folded, the box is one row: when you're asleep by (or asleep now), the hours of sleep, and how long until bedtime.
  var foldBtn = el("button", { type: "button", class: "fold", "data-a": "fold", "aria-expanded": S.sleepFold ? "false" : "true",
                               "aria-label": S.sleepFold ? "Show the whole When to Sleep box" : "Fold When to Sleep to one row" }, [icon(CHEVRON, 18)]);
  var compact = S.off
    ? [el("span", { class: "c-lab", text: "Night off" }), el("span", { class: "c-note", text: "no alarm needed" })]
    : [el("span", { class: "c-lab", text: liveOn ? "Asleep now" : st.phase === "late" ? "Sleep now for" : "Asleep by" }),
       el("span", { class: "c-big" }, [liveOn ? dur(st.untilAlarm) : st.phase === "late" ? dur(st.sleepIfNow) : clock(bed)]),
       el("span", { class: "c-hrs", text: shownHours + "h sleep" }),
       el("span", { class: "c-note", text: st.phase === "plan" ? "in " + dur(st.untilSleep) : st.phase === "late" ? "bedtime passed" : liveOn ? "" : "alarm went off" })];
  var banner = S.sleepFold
    ? el("div", { class: "banner folded" }, [
        el("div", { class: "hd" }, [moonIcon(),
          el("button", { type: "button", class: "cmp", "data-a": "fold", "aria-label": "When to Sleep, folded. Show it all" }, compact), foldBtn])])
    : el("div", { class: "banner" }, [
        el("div", { class: "hd" }, [moonIcon(), "When to Sleep",
          el("button", { type: "button", class: "live" + (S.live ? " on" : ""), "data-a": "live", "aria-pressed": S.live ? "true" : "false",
                         title: "Once under 8 hours of sleep are left, show the sleep you'd get if you fell asleep now", text: S.live ? "LIVE" : "PLAN" }),
          foldBtn]),
        hours, sleeprow, until
      ]);

  var list = el("div", { class: "steps2" });
  steps.forEach(function (s, i) {
    var cls = "row" + (i === 0 ? " alarm" : "") + (!S.off && st.phase === "routine" && st.nextIndex === i ? " next" : "");
    var at = TL.stepClockOf(st, S.eventMin, s.before);
    list.appendChild(el("div", { class: cls }, [
      el("span", { class: "dot", "aria-hidden": "true" }),
      el("input", { class: "lbl", "data-e": "step", "data-i": i, value: s.label, "aria-label": "Step name", maxlength: 60, spellcheck: "false", autocomplete: "off" }),
      el("button", { type: "button", class: "tm", "data-a": "edit-step", "data-i": i, "aria-label": s.label + ", " + line(at) + ". Change it" }, [clock(at)]),
      i > 0 ? el("button", { type: "button", class: "x", "data-a": "rm", "data-i": i, "aria-label": "Remove " + s.label, text: "✕" }) : el("span")
    ]));
    list.appendChild(el("div", { class: "gap", text: dur(TL.gapAfter(steps, i)) }));
  });
  list.appendChild(el("button", { type: "button", class: "add", "data-a": "add", disabled: !TL.canAddStep(steps), "aria-label": "Add a step", title: "Add a step", text: "+" }));
  list.appendChild(el("div", { class: "row event" + (!S.off && st.phase === "routine" && st.nextIndex >= steps.length ? " next" : "") }, [
    el("span", { class: "dot", "aria-hidden": "true" }),
    el("span", { class: "lbl", "data-mirror": "eventLabel", text: S.eventLabel }),
    el("button", { type: "button", class: "tm", "data-a": "edit-ev", "aria-label": "Event time, " + line(S.eventMin) + ". Change it" }, [clock(S.eventMin)]),
    el("span")
  ]));

  var body = el("div", { class: "body" + (S.off ? " quiet" : "") }, [banner, list]);
  var foot = el("div", { class: "foot" }, ["browser version · ", el("button", { type: "button", "data-a": "reset", text: "start over" })]);
  var toastBox = el("div", { class: "toast", "aria-live": "polite" });

  root.replaceChildren(fx.canvas(), bar, colors, bgs, head, body, foot, toastBox);
  hint.hidden = S.started;
  setTitle(st);
  paintBackdrop();
  if (openBg) { paintDial(); paintPreviews(); }
}

root.addEventListener("click", function (e) {
  var t = e.target.closest("[data-a]"); if (!t || !root.contains(t)) return;
  var a = t.dataset.a, i = +t.dataset.i;
  if (a === "colors") { openColors = !openColors; draw(); focusAgain('[data-a="colors"]'); showDrawer(".colors", openColors); }
  else if (a === "bgs") { openBg = !openBg; draw(); focusAgain('[data-a="bgs"]'); showDrawer(".bgs", openBg); }
  else if (a === "bg") {
    var k = t.dataset.k, b = k ? TL.BACKGROUNDS[TL.backgroundIndex(k)] : null;
    change(function () { if (b) { S.bgOn = true; S.bg = b.id; } else S.bgOn = false; }, b ? b.name + ": " + b.blurb : "Background off");
    focusAgain('[data-a="bg"][data-k="' + (b ? b.id : "") + '"]');
  }
  else if (a === "addcolor") {
    change(function () { S.customColors = S.customColors.concat([TL.cleanColor(colour())]); S.color = TL.PALETTE.length + S.customColors.length - 1; },
           "A new colour of your own, a copy of this one: move its sliders");
    focusAgain('[data-r="h"]');
  }
  else if (a === "rmcolor") {
    var gone = S.color - TL.PALETTE.length, keep = S.customColors.slice();
    change(function () {
      S.customColors.splice(gone, 1);
      S.color = S.customColors.length ? TL.PALETTE.length + Math.min(gone, S.customColors.length - 1) : TL.DEFAULT_PALETTE;
    });
    undoToast("Removed that colour", function () { S.customColors = keep; S.color = TL.PALETTE.length + gone; });
    focusAgain('[data-a="color"][data-i="' + S.color + '"]');
  }
  else if (a === "color") { change(function () { S.color = i; }); focusAgain('[data-a="color"][data-i="' + i + '"]'); }
  else if (a === "h24") { change(function () { S.use24h = !S.use24h; }, S.use24h ? "12-hour clock, with AM and PM" : "24-hour clock"); focusAgain('[data-a="h24"]'); }
  else if (a === "ev") { change(function () { S.eventMin = TL.mod(S.eventMin + (+t.dataset.d)); started(); }); focusAgain('[data-a="ev"][data-d="' + t.dataset.d + '"]'); }
  else if (a === "off") { change(function () { S.off = !S.off; }, S.off ? "Schedule on" : "Night off: no alarm for this one"); focusAgain('[data-a="off"]'); }
  else if (a === "fold") { change(function () { S.sleepFold = !S.sleepFold; }); focusAgain('[data-a="fold"].fold'); }
  else if (a === "live") { change(function () { S.live = !S.live; }, S.live ? "Live: under 8 hours left, shows the sleep you'd get now" : "Plan: always shows the plan"); focusAgain('[data-a="live"]'); }
  else if (a === "sleep") { change(function () { S.sleep = +t.dataset.n; }); focusAgain('[data-a="sleep"][data-n="' + t.dataset.n + '"]'); }
  else if (a === "add") { var r = TL.addStep(S.steps); if (r) { change(function () { S.steps = r.steps; }, "Added a step. Tap its name to rename it."); var n = root.querySelector('[data-e="step"][data-i="' + r.index + '"]'); if (n && !PREVIEW) { n.focus(); n.select(); } } }
  else if (a === "rm") { var gone = S.steps[i].label, before = TL.copySteps(S.steps); change(function () { S.steps = TL.removeStep(S.steps, i); }); undoToast("Removed " + gone, function () { S.steps = before; }); }
  else if (a === "reset") { if (confirm("Start over with the example schedule?")) change(function () { S = fresh(); S.started = true; }, "Back to the example"); }
  else if (a === "edit-ev") openEditor("event", 0);
  else if (a === "edit-step") openEditor("step", i);
});
// The top row is pinned, so its drawers can be opened from anywhere on the card, but they sit at the card's top.
// Opening one scrolls up to it; closing the last one goes back to where you were, unless you've scrolled since.
var wasAt = null;    // { from, to }: where the page was, and where it went to show a drawer
function glide(y) { scrollTo({ top: y, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
function showDrawer(sel, open) {
  if (open) {
    var hidden = root.querySelector(".bar").getBoundingClientRect().bottom - root.querySelector(sel).getBoundingClientRect().top;
    if (hidden < 2) return;
    var to = Math.max(0, scrollY - hidden);
    wasAt = { from: wasAt ? wasAt.from : scrollY, to: to }; glide(to);
  } else if (wasAt && !openColors && !openBg) {
    if (Math.abs(scrollY - wasAt.to) < 4) glide(wasAt.from);
    wasAt = null;
  }
}
// Drawing replaces the buttons, so give the keyboard focus back to the one that was pressed.
function focusAgain(sel) { if (PREVIEW) return; var n = root.querySelector(sel); if (n) n.focus({ preventScroll: !!n.closest(".bar") }); }
function started() { if (!S.started) { S.started = true; hint.hidden = true; } }
function undoToast(msg, undo) {
  var t = root.querySelector(".toast"); if (!t) return;
  t.replaceChildren(msg + " · ", el("button", { type: "button", class: "undo", text: "Undo" }));
  t.classList.add("on", "act"); clearTimeout(toastTimer);
  t.querySelector(".undo").addEventListener("click", function () { change(undo, "Put back"); });
  toastTimer = setTimeout(function () { t.classList.remove("on", "act"); }, 6000);
}
// Names: saved as you leave the field, without redrawing, so the next tap lands where it was aimed.
root.addEventListener("change", function (e) {
  var t = e.target, k = t.dataset && t.dataset.e; if (!k) return;
  var v = t.value.trim().slice(0, 60), i = +t.dataset.i;
  var old = k === "title" ? S.title : k === "eventLabel" ? S.eventLabel : S.steps[i].label;
  if (!v) { t.value = old; return; }
  if (k === "title") S.title = v;
  else if (k === "eventLabel") { S.eventLabel = v; root.querySelectorAll('[data-mirror="eventLabel"]').forEach(function (n) { n.textContent = v; }); }
  else S.steps[i].label = v;
  save(); setTitle(statusNow());
});
root.addEventListener("keydown", function (e) {
  if (e.key === "Enter" && e.target.dataset && e.target.dataset.e) { e.preventDefault(); e.target.blur(); }
});
// The sliders: the card follows as they move (no redraw, so the slider keeps the pointer), and
// they're saved when let go.
// How solid the boxes behind the card's text are (the When to Sleep box, the time buttons, the
// until-bedtime line): 100% as designed, 0% gone, so the background shows right through.
function plateText(v) { return v === 0 ? "off" : v + "%"; }
function paintPlate() { root.style.setProperty("--plate", String(S.plate / 100)); }
function slide(t, v) {
  var k = t.dataset.r, out = root.querySelector('[data-o="' + k + '"]'), text;
  if (k === "flow") { if (Math.abs(v) <= 4) v = 0; S.bgFlow = v; text = flowText(v); paintDial(); }   // a soft stop at still
  else if (k === "motion") { S.bgMotion = v; text = motionText(v); }
  else if (k === "strength") { S.bgStrength = v; text = v + "%"; }
  else if (k === "plate") { S.plate = v; text = plateText(v); paintPlate(); }
  else if (isCustom()) {
    var i = S.color - TL.PALETTE.length, c = TL.cleanColor(S.customColors[i]);
    c[k] = v; c = TL.cleanColor(c); S.customColors[i] = c; v = c[k];
    text = k === "h" ? v + "°" : v + "%";
    paintColors();
    var sw = root.querySelector('[data-a="color"][data-i="' + S.color + '"]'); if (sw) sw.style.background = ringOf(c);
    var tr = { h: hueTrack(c), s: satTrack(c), l: litTrack(c) };
    root.querySelectorAll('.own input[type="range"]').forEach(function (r) { r.style.setProperty("--track", tr[r.dataset.r]); });
  } else return;
  if (+t.value !== v) t.value = v;
  t.setAttribute("aria-valuetext", text);
  if (out) out.textContent = text;
  paintBgText(); paintBackdrop();
}
root.addEventListener("input", function (e) { if (e.target.dataset && e.target.dataset.r) slide(e.target, Math.round(+e.target.value)); });
root.addEventListener("change", function (e) {
  if (!e.target.dataset || !e.target.dataset.r) return;
  save();
  if (/^[hsl]$/.test(e.target.dataset.r)) paintPreviews();   // the stills take the new colour
});
root.addEventListener("dblclick", function (e) {
  var t = e.target; if (!t.dataset || !t.dataset.r || t.dataset.reset === undefined) return;
  t.value = t.dataset.reset; slide(t, +t.dataset.reset); save();
});
document.getElementById("hintx").addEventListener("click", function () { started(); save(); });

// ------------------------------------------------------------------ the time editor (a sheet from the bottom on phones)
// Built around now: it says how far each time is from the present moment, offers "Set to now"
// for a step, and remembers the event times you've used, as the Plasma widget does.
var ed = null;       // { kind: "event" | "step", i, startEvent, startSteps, msg }
var Q = {};          // the sheet's parts
function buildSheet() {
  function part(name, tag, attrs, kids) { Q[name] = el(tag, attrs, kids); return Q[name]; }
  function nb(d) {
    return el("button", { type: "button", "data-s": "nudge", "data-d": d, text: (d > 0 ? "+" : "−") + Math.abs(d),
                          "aria-label": Math.abs(d) + " minutes " + (d > 0 ? "later" : "earlier") });
  }
  var box = el("div", { class: "sheetbox" }, [
    el("div", { class: "sh-head" }, [
      el("div", {}, [part("title", "h2", { id: "sheetTitle", class: "sh-title" }), part("kind", "p", { class: "sh-kind" })]),
      el("button", { type: "button", class: "sh-done-top", "data-s": "done", text: "Done" })
    ]),
    part("time", "div", { class: "sh-time", tabindex: "0", "aria-live": "polite", "aria-label": "The time. Up and Down arrows move it 15 minutes, with Shift 1 minute" }),
    part("rel", "p", { class: "sh-rel" }),
    part("now", "p", { class: "sh-now" }),
    el("div", { class: "sh-nudge", role: "group", "aria-label": "Move it" }, [nb(-30), nb(-15), nb(-5), nb(5), nb(15), nb(30)]),
    el("div", { class: "sh-row" }, [
      part("seg", "div", { class: "seg", role: "group", "aria-label": "Half of the day" }, [
        part("am", "button", { type: "button", "data-s": "half", "data-h": "am", text: "AM" }),
        part("pm", "button", { type: "button", "data-s": "half", "data-h": "pm", text: "PM" })]),
      part("nowBtn", "button", { type: "button", class: "sh-nowbtn", "data-s": "now" })
    ]),
    part("recentBox", "div", { class: "sh-recent" }),
    el("label", { class: "sh-label", for: "sheetInput", text: "Or type a time" }),
    el("div", { class: "sh-type" }, [
      part("input", "input", { id: "sheetInput", class: "sh-input", autocomplete: "off", spellcheck: "false", enterkeyhint: "done",
                               placeholder: "like 6:30 or 6:30 PM", "aria-describedby": "sheetNote" }),
      el("button", { type: "button", class: "sh-set", "data-s": "set", text: "Set" })
    ]),
    part("note", "p", { id: "sheetNote", class: "sh-note", "aria-live": "polite" }),
    part("ripple", "label", { class: "sh-ripple" }, [
      part("rippleBox", "input", { type: "checkbox", "data-s": "ripple" }),
      el("span", { text: "Move the steps above it too, so their gaps stay the same" })]),
    part("msg", "p", { class: "sh-msg", role: "status" }),
    el("div", { class: "sh-foot" }, [
      part("back", "button", { type: "button", class: "btn ghost sh-back", "data-s": "back" }),
      el("button", { type: "button", class: "btn sh-done", "data-s": "done", text: "Done" })
    ])
  ]);
  sheet.appendChild(box);
}
buildSheet();

function edValue() { return ed.kind === "event" ? S.eventMin : TL.clockBefore(eventMs(), S.steps[ed.i].before); }
function edStart() { return ed.kind === "event" ? ed.startEvent : TL.clockBefore(TL.nextAt(nowMs(), ed.startEvent), ed.startSteps[ed.i].before); }
function edChanged() { return S.eventMin !== ed.startEvent || JSON.stringify(S.steps) !== JSON.stringify(ed.startSteps); }
// Why a step stopped short, in the card's own words.
function limitMsg(i, earlier) {
  if (!earlier) return "It can't pass " + (i + 1 < S.steps.length ? S.steps[i + 1].label : S.eventLabel) + ", so it stopped there.";
  if (i > 0 && !S.ripple) return "It can't pass " + S.steps[i - 1].label + ", so it stopped there.";
  return "Steps stay before " + S.eventLabel + ", and the alarm at most 12 hours ahead of it, so it stopped there.";
}
function stepTo(before) {
  var old = S.steps[ed.i].before;
  var r = TL.moveStep(S.steps, ed.i, before, S.ripple);
  S.steps = r.steps;
  ed.msg = r.clamped ? limitMsg(ed.i, before > old) : "";
  if (r.clamped) refuse();
}
function edSet(min) {
  if (ed.kind === "event") { S.eventMin = TL.mod(min); ed.msg = ""; started(); }
  else { var at = eventMs(); stepTo(TL.realBefore(at, TL.mod(TL.clockAt(at) - min) || TL.DAY)); }
  commit();
}
function edNudge(d) {
  if (ed.kind === "event") { S.eventMin = TL.mod(S.eventMin + d); ed.msg = ""; started(); }
  else stepTo(S.steps[ed.i].before - d);
  commit();
}
function commit() { save(); draw(); paintSheet(); }
function refuse() {
  Q.time.classList.remove("refuse"); void Q.time.offsetWidth; Q.time.classList.add("refuse");
}

function paintSheet() {
  if (!ed) return;
  var v = edValue(), now = nowMin(), st = statusNow();
  if (ed.kind === "event") {
    Q.title.textContent = S.eventLabel;
    Q.kind.textContent = "When it starts";
    Q.rel.textContent = (st.eventIsToday ? "Today" : "Tomorrow") + ", in " + dur(st.untilEvent) + " from now";
  } else {
    var s = S.steps[ed.i], u = st.untilEvent - s.before;
    Q.title.textContent = s.label;
    Q.kind.textContent = (ed.i === 0 ? "The alarm · " : "") + dur(s.before) + " before " + S.eventLabel;
    Q.rel.textContent = u > 0 ? (new Date(nowMs() + u * 60000).toDateString() === new Date(nowMs()).toDateString() ? "Today" : "Tomorrow") + ", in " + dur(u) + " from now" : u === 0 ? "Right now" : "Passed " + dur(-u) + " ago";
  }
  Q.time.replaceChildren(clock(v));
  Q.now.textContent = "It's " + line(now) + " now.";
  Q.seg.hidden = S.use24h;
  Q.am.setAttribute("aria-pressed", v < 720 ? "true" : "false");
  Q.pm.setAttribute("aria-pressed", v >= 720 ? "true" : "false");
  Q.nowBtn.hidden = ed.kind === "event";
  Q.nowBtn.textContent = "Set to now · " + line(now);
  var others = ed.kind === "event" ? S.recent.filter(function (m) { return m !== S.eventMin; }) : [];
  Q.recentBox.hidden = !others.length;
  Q.recentBox.replaceChildren.apply(Q.recentBox, [el("span", { class: "sh-small", text: "Used before:" })].concat(others.map(function (m) {
    return el("button", { type: "button", class: "chip", "data-s": "recent", "data-m": m, "aria-label": "Set to " + line(m) }, [clock(m)]);
  })));
  Q.ripple.hidden = ed.kind === "event" || ed.i === 0;
  Q.rippleBox.checked = S.ripple;
  Q.msg.textContent = ed.msg || "";
  Q.back.hidden = !edChanged();
  Q.back.textContent = "Put back " + line(edStart());
  showNote();
}
function showNote() {
  var t = Q.input.value.trim(), m = t ? TL.parseClock(t, edValue()) : -1;
  Q.note.classList.toggle("bad", !!t && m < 0);
  Q.note.textContent = !t ? "Type 6:30, 630, 6:30 PM or 18:30, then Set."
    : m < 0 ? "That isn't a time yet. Try 6:30, 630 or 6:30 PM."
    : "Set makes it " + line(m) + ".";
}

function openEditor(kind, i) {
  ed = { kind: kind, i: i, startEvent: S.eventMin, startSteps: TL.copySteps(S.steps), msg: "" };
  Q.input.value = "";
  paintSheet();
  if (PREVIEW || !sheet.showModal) sheet.setAttribute("open", ""); else sheet.showModal();
  if (!PREVIEW) Q.time.focus();
}
function closeEditor() { if (sheet.close) sheet.close(); else { sheet.removeAttribute("open"); finish(); } }
function finish() {
  if (!ed) return;
  var was = ed;
  if (was.kind === "event" && S.eventMin !== was.startEvent) S.recent = TL.pushRecent(TL.pushRecent(S.recent, was.startEvent), S.eventMin);
  ed = null; sheet.classList.remove("typing");
  save(); draw();
  focusAgain(was.kind === "event" ? '.pill[data-a="edit-ev"]' : '[data-a="edit-step"][data-i="' + was.i + '"]');
}
sheet.addEventListener("close", finish);
// A tap on the dimmed page around the sheet closes it, like Done.
sheet.addEventListener("click", function (e) { if (e.target === sheet) closeEditor(); });

// Leaving the typing box moves the sheet back down (see "typing" below). A press on a button would do that before the
// finger lifts, so the button slid out from under it and the tap was lost: the box is left after the tap instead.
sheet.addEventListener("mousedown", function (e) {
  if (document.activeElement === Q.input && e.target.closest("button")) e.preventDefault();
});
sheet.addEventListener("click", function (e) {
  var t = e.target.closest("[data-s]"); if (!t || !ed) return;
  var s = t.dataset.s;
  if (s === "nudge") edNudge(+t.dataset.d);
  else if (s === "half") {
    var v = edValue(), pm = t.dataset.h === "pm";
    if (pm !== (v >= 720)) edSet(v + (pm ? 720 : -720));
  }
  else if (s === "now") edSet(nowMin());
  else if (s === "recent") edSet(+t.dataset.m);
  else if (s === "set") applyTyped();
  else if (s === "back") { S.eventMin = ed.startEvent; S.steps = TL.copySteps(ed.startSteps); ed.msg = ""; commit(); }
  else if (s === "done") closeEditor();
  if (ed && t !== Q.rippleBox && !(s === "set" && Q.input.value)) Q.input.blur();   // still a wrong time in the box: stay there
});
sheet.addEventListener("change", function (e) {
  if (e.target.dataset && e.target.dataset.s === "ripple") { S.ripple = e.target.checked; save(); }
});
function applyTyped() {
  var t = Q.input.value.trim(); if (!t) { Q.input.focus(); return; }
  var m = TL.parseClock(t, edValue());
  if (m < 0) { showNote(); refuse(); return; }
  Q.input.value = ""; edSet(m);
}
Q.input.addEventListener("input", showNote);
Q.input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); applyTyped(); } });
// On a phone the keyboard covers the bottom of the screen, so the sheet moves to the top while you type.
Q.input.addEventListener("focus", function () { sheet.classList.add("typing"); });
Q.input.addEventListener("blur", function () { sheet.classList.remove("typing"); });
// Arrow keys and the wheel over the time, as on the Plasma card: 15 minutes, or 1 with Shift.
sheet.addEventListener("keydown", function (e) {
  if (!ed || e.target === Q.input || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
  e.preventDefault(); edNudge((e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 1 : 15));
});
Q.time.addEventListener("wheel", function (e) {
  if (!ed) return;
  e.preventDefault(); edNudge((e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? 1 : 15));
}, { passive: false });

// ------------------------------------------------------------------ start, and keep "now" current
draw();
function tick() {
  var a = document.activeElement;
  // Not while a name is being typed or a slider or the dial is held: redrawing would drop it.
  var typingOnCard = a && root.contains(a) && (a.tagName === "INPUT" || !!(a.dataset && a.dataset.dial));
  if (!typingOnCard) draw();
  paintSheet();
  setTimeout(tick, 60000 - Date.now() % 60000 + 50);
}
setTimeout(tick, 60000 - Date.now() % 60000 + 50);
addEventListener("storage", function (e) { if (e.key === KEY && !ed) { S = load(); draw(); } });
})();
