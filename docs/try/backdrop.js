// The card's moving background in a browser: the widget's own shaders (BG_SHADERS, built into
// backgrounds.js by tools/build_docs.py from shaders/), drawn with WebGL2. Where WebGL2 isn't there or
// a shader won't build, a painted night sky stands in, as it does on the widget without a graphics card.
//
//   BG.renderer(canvas, keep)   draws one background into a canvas: .draw(kind, inputs) -> true or false
//   BG.card(canvas, still)      the card's own background: runs it, resizes it, pauses it when hidden
//   BG.paintSky(ctx, w, h, a)   the painted night sky
//
// Inputs, as the widget's Backdrop.qml gives them: phase (seconds of the effect's own clock),
// strength (0 to 1), corner (radius in pixels), zoom, size [w, h] in CSS pixels, flow [x, y] (how far
// it has travelled, in pixels) and tone [hue, saturation, lightness] (each 0 to 1).
// Uses no other file but backgrounds.js, so the iPhone script can load it in a hidden web page.
var BG = (function () {
"use strict";

var VERT = "#version 300 es\nin vec2 pos;\nout vec2 qt_TexCoord0;\n" +
           "void main() { qt_TexCoord0 = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5); gl_Position = vec4(pos, 0.0, 1.0); }\n";

function renderer(canvas, keep) {
  var gl = null;
  try {
    gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false,
                                       preserveDrawingBuffer: !!keep, powerPreference: "low-power" });
  } catch (e) { gl = null; }
  if (!gl || typeof BG_SHADERS !== "object") return null;
  var programs = {}, failed = {}, vs = null, buf = null, lost = false;

  function setup() {
    programs = {}; failed = {};
    vs = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vs, VERT); gl.compileShader(vs);
    buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  }
  setup();
  // A phone can take the context away (memory pressure, the app going to the background) and give it
  // back later: while it's gone nothing draws, and once it's back the shaders are built again and
  // whoever drew with it is told (onRestore), so the background comes back without a reload.
  canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); lost = true; });
  canvas.addEventListener("webglcontextrestored", function () { lost = false; setup(); if (api.onRestore) api.onRestore(); });

  function program(kind) {
    if (programs[kind]) return programs[kind];
    if (failed[kind] || !BG_SHADERS.kinds[kind]) return null;
    var fs = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fs, BG_SHADERS.head + BG_SHADERS.common + "\n" + BG_SHADERS.kinds[kind] + "\n" + BG_SHADERS.foot);
    gl.compileShader(fs);
    var p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, "pos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      if (window.console) console.warn("wakeup: background", kind, "failed:", gl.getShaderInfoLog(fs) || gl.getProgramInfoLog(p));
      failed[kind] = true; return null;
    }
    var at = {};
    BG_SHADERS.inputs.forEach(function (u) { at[u[0]] = gl.getUniformLocation(p, u[0]); });
    programs[kind] = { p: p, at: at };
    return programs[kind];
  }

  // Draws `kind` filling the canvas at its current pixel size. False when it can't.
  function draw(kind, u) {
    if (lost || gl.isContextLost()) return false;
    var pr = program(kind); if (!pr) return false;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pr.p);
    var at = pr.at, t = u.tone || [0, 0, 0];
    if (at.qt_Opacity) gl.uniform1f(at.qt_Opacity, u.opacity === undefined ? 1 : u.opacity);
    if (at.phase) gl.uniform1f(at.phase, u.phase || 0);
    if (at.strength) gl.uniform1f(at.strength, u.strength);
    if (at.corner) gl.uniform1f(at.corner, u.corner || 0);
    if (at.zoom) gl.uniform1f(at.zoom, u.zoom || 1);
    if (at.size) gl.uniform2f(at.size, u.size[0], u.size[1]);
    if (at.flow) gl.uniform2f(at.flow, (u.flow || [0, 0])[0], (u.flow || [0, 0])[1]);
    if (at.tone) gl.uniform4f(at.tone, t[0], t[1], t[2], 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
  // Builds every background now, so the first switch to one doesn't stall. Returns the ones that work.
  function warm() { return BG_SHADERS.order.filter(function (k) { return !!program(k); }); }
  var api = { gl: gl, draw: draw, warm: warm, works: function (kind) { return !!program(kind); },
              lost: function () { return lost || gl.isContextLost(); }, onRestore: null };
  return api;
}

// The night sky that stands in without WebGL2: the widget's own painted sky (Starfield.qml), with the
// same seeded scatter, so it's the same sky every time. `alpha` is how much of it shows.
function scatter(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function paintSky(ctx, w, h, alpha, edge) {
  var rnd = scatter(20261114), r = edge === undefined ? 20 : edge;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#ffffff";
  var n = Math.round(150 * h / 1100) + 20;
  for (var i = 0; i < n; i++) {
    ctx.globalAlpha = alpha * (0.35 + rnd() * 0.6);
    ctx.beginPath();
    ctx.arc(r + rnd() * Math.max(0, w - 2 * r), 4 + rnd() * Math.max(0, h - 8), 0.4 + rnd() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The card's background. `set(look)` takes { shown, kind, strength (5 to 100), flow, angle, motion,
// tone [h, s, l] in 0..1, corner }; it runs while the page is showing, at the pace and in the direction
// they give, and holds still where the device asks for less motion. TL (timeline.js) gives the speeds.
function card(canvas) {
  var r = renderer(canvas, false), ctx2d = null;
  var look = null, phase = 20, travel = [0, 0], last = 0, frame = 0, cssW = 0, cssH = 0;
  var scale = Math.min(window.devicePixelRatio || 1, 1.5), slow = 0, frames = 0;
  var calm = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var api = { ok: !!r, calm: calm.matches, set: set, redraw: paint };

  function size() {
    var b = canvas.getBoundingClientRect();
    cssW = Math.max(1, b.width); cssH = Math.max(1, b.height);
    var w = Math.max(1, Math.round(cssW * scale)), h = Math.max(1, Math.round(cssH * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; return true; }
    return false;
  }
  function moving() {
    return look && look.shown && r && !r.lost() && !calm.matches && document.visibilityState !== "hidden"
        && (TL.motionRate(look.motion) > 0 || TL.flowSpeed(look.flow) !== 0);
  }
  function paint() {
    if (!look) return;
    size();
    if (r && r.lost()) return;   // a lost context comes back by itself (onRestore); the painted sky is only for no WebGL2 or a failed shader
    if (!look.shown) { if (r) r.gl.clear(r.gl.COLOR_BUFFER_BIT); else if (ctx2d) ctx2d.clearRect(0, 0, canvas.width, canvas.height); return; }
    var drawn = r && r.draw(look.kind, { phase: phase, strength: look.strength / 100, corner: look.corner, zoom: 1,
                                          size: [cssW, cssH], flow: travel, tone: look.tone });
    if (!drawn) sky();
  }
  // Without WebGL2, or when a background fails: the painted sky, faint as on the widget.
  function sky() {
    if (r) { api.ok = r.works(look.kind) ? api.ok : false; }
    if (!ctx2d) {
      if (r) {   // a canvas that held a WebGL context can't be painted in 2D: use a second one
        var c2 = document.createElement("canvas");
        c2.className = canvas.className; c2.setAttribute("aria-hidden", "true");
        canvas.replaceWith(c2); canvas = c2; r = null;
      }
      ctx2d = canvas.getContext("2d");
      if (!ctx2d) return;
    }
    var w = canvas.width, h = canvas.height;
    ctx2d.setTransform(scale, 0, 0, scale, 0, 0);
    paintSky(ctx2d, w / scale, h / scale, Math.max(0.05, look.strength / 100) * 0.6, look.corner);
    ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  }
  function tick(t) {
    frame = 0;
    if (!moving()) { last = 0; return; }
    var dt = last ? Math.min((t - last) / 1000, 0.1) : 0;   // after a stall, carry on rather than leap
    last = t;
    phase += dt * TL.motionRate(look.motion);
    var speed = TL.flowSpeed(look.flow), head = TL.flowHeading(look.angle);
    travel[0] = (travel[0] + head.x * speed * dt) % 8192; travel[1] = (travel[1] + head.y * speed * dt) % 8192;
    if (phase > 3600) phase -= 3600;
    var t0 = performance.now();
    paint();
    // A phone that can't keep up draws fewer pixels rather than stutter (the backgrounds are soft).
    if (dt) { slow += performance.now() - t0 > 22 || dt > 0.03 ? 1 : 0; frames++; }
    if (frames >= 45) { if (slow > 30 && scale > 0.5) { scale = Math.max(0.5, scale * 0.75); } slow = 0; frames = 0; }
    frame = requestAnimationFrame(tick);
  }
  function wake() { if (!frame && moving()) { last = 0; frame = requestAnimationFrame(tick); } }
  if (r) r.onRestore = function () { paint(); wake(); };
  function set(next) { look = next; paint(); wake(); }

  if (window.ResizeObserver) new ResizeObserver(function () { if (size() || !moving()) paint(); }).observe(canvas);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") { phase %= 3600; } else wake(); });
  var onCalm = function () { api.calm = calm.matches; paint(); wake(); };
  if (calm.addEventListener) calm.addEventListener("change", onCalm); else if (calm.addListener) calm.addListener(onCalm);
  api.canvas = function () { return canvas; };
  return api;
}

// Small still pictures of each background, for the picker: drawn by one hidden WebGL2 canvas, then
// copied into a plain canvas per picture, so the page holds two WebGL contexts at most.
var helper;
function still(target, kind, u) {
  if (helper === undefined) {
    var c = document.createElement("canvas");
    helper = { canvas: c, r: renderer(c, true) };
  }
  if (!helper.r) return false;
  var hc = helper.canvas;
  if (hc.width !== target.width || hc.height !== target.height) { hc.width = target.width; hc.height = target.height; }
  if (!helper.r.draw(kind, u)) return false;
  var ctx = target.getContext("2d");
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(hc, 0, 0);
  return true;
}

return { renderer: renderer, card: card, still: still, paintSky: paintSky };
})();
