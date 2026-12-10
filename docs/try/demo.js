// The self-playing demo on the downloads page's phone (embed.html only). It uses the card the way a sleepy
// person would: mostly slow scrolling with pauses, now and then a tap on one of the card's own controls, and
// sometimes two or three in a row. Every time and choice is random, so it never repeats. It presses the real
// buttons, so what it shows is what the card does. Nothing here runs when the system asks for less motion.
(function () {
  if (!window.WAKE_UP_PREVIEW) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var root = document.getElementById("card"), sheet = document.getElementById("sheet");
  if (!root) return;

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function chance(p) { return Math.random() < p; }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function q(sel, from) { return (from || root).querySelector(sel); }
  function all(sel, from) { return Array.prototype.slice.call((from || root).querySelectorAll(sel)); }

  // Only play while the phone can be seen.
  var seen = true;
  if (window.IntersectionObserver) new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; }).observe(document.documentElement);
  function wait(ms) {
    return new Promise(function (done) {
      var left = ms, last = Date.now();
      (function tick() {
        var now = Date.now();
        if (!document.hidden && seen) left -= Math.min(now - last, 250);
        last = now;
        if (left <= 0) done(); else setTimeout(tick, Math.min(Math.max(left, 16), 200));
      })();
    });
  }
  // A pause the way people pause: usually short, sometimes long, now and then a real break.
  function rest() { var r = Math.random(); return wait(r < .68 ? rnd(1400, 4200) : r < .92 ? rnd(4800, 8500) : rnd(9500, 15000)); }

  // ---------------------------------------------------------------- the fingertip
  var dot = document.createElement("div"); dot.className = "demo-touch"; dot.setAttribute("aria-hidden", "true"); document.body.appendChild(dot);
  function at(x, y) { dot.style.setProperty("--x", x.toFixed(1) + "px"); dot.style.setProperty("--y", y.toFixed(1) + "px"); }
  function lift() { dot.classList.remove("on", "press", "glide"); }

  // ---------------------------------------------------------------- scrolling, as a slow swipe that coasts
  function maxY() { return Math.max(0, document.documentElement.scrollHeight - innerHeight); }
  function swipe(d) {
    var from = scrollY, to = Math.max(0, Math.min(maxY(), from + d)); d = to - from;
    if (Math.abs(d) < 6) return Promise.resolve(false);
    var T = rnd(950, 1700) * (Math.abs(d) > 180 ? 1.2 : 1), drag = Math.min(Math.abs(d) * .8, innerHeight * .3) * (d > 0 ? -1 : 1);
    var x = innerWidth * rnd(.55, .8), y0 = innerHeight * (d > 0 ? rnd(.52, .66) : rnd(.3, .44));
    dot.classList.remove("glide", "press"); at(x, y0); dot.classList.add("on");
    return new Promise(function (done) {
      var t0 = performance.now();
      (function frame(now) {
        var t = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - t, 3);
        scrollTo(0, from + d * e);
        // The finger drags for the first part of the move, then lifts while the page coasts.
        var f = Math.min(1, t / .42); at(x + f * 4, y0 + drag * (1 - Math.pow(1 - f, 2)));
        if (t > .42) dot.classList.remove("on");
        if (t < 1) requestAnimationFrame(frame); else done(true);
      })(t0);
    });
  }
  var heading = 1;
  async function scrollSession() {
    var m = maxY(); if (m < 40) return;
    if (scrollY < m * .12) heading = 1; else if (scrollY > m * .88) heading = -1; else if (chance(.3)) heading = -heading;
    var n = 1 + Math.floor(Math.random() * Math.random() * 5);
    for (var i = 0; i < n; i++) {
      var moved = await swipe(heading * rnd(70, 200) * (chance(.15) ? 1.6 : 1));
      if (!moved) { heading = -heading; break; }
      await wait(chance(.22) ? rnd(1300, 3000) : rnd(380, 1100));
    }
  }
  // Bring a control to a comfortable height before touching it (clear of the top and of the button over the phone).
  async function reach(el) {
    for (var i = 0; i < 6; i++) {
      var r = el.getBoundingClientRect(), mid = (r.top + r.bottom) / 2, lo = innerHeight * .16, hi = innerHeight * .68;
      if (mid >= lo && mid <= hi) return;
      var want = mid - innerHeight * rnd(.34, .5), step = Math.max(-230, Math.min(230, want));
      if (!(await swipe(step))) return;
      await wait(rnd(260, 700));
    }
  }
  // One touch: the finger drifts in, rests, presses, lifts.
  async function tap(find, fixed) {
    var el = find(); if (!el) return false;
    if (!fixed) { await reach(el); el = find(); if (!el) return false; }
    var r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) return false;
    var x = r.left + r.width * rnd(.36, .64), y = r.top + r.height * rnd(.4, .66);
    dot.classList.remove("glide", "press"); at(x + rnd(-26, 26), y + rnd(18, 44)); void dot.offsetWidth;
    dot.style.setProperty("--t", rnd(.42, .7).toFixed(2) + "s"); dot.classList.add("on", "glide"); at(x, y);
    await wait(rnd(560, 980));
    dot.classList.add("press"); await wait(rnd(110, 190));
    el = find(); if (el) el.click();
    await wait(rnd(120, 220)); lift();
    return !!el;
  }

  // ---------------------------------------------------------------- the things a person does with the card
  var drift = 0;   // how far the event time has wandered from where it started, in minutes
  function folded() { return !!q(".banner.folded"); }
  async function unfold() { if (folded()) { await tap(function () { return q('.fold[data-a="fold"]'); }); await wait(rnd(900, 1700)); } }
  var acts = {
    nudge: async function () {
      var d = pick([15, 15, -15, -15, 30, -30]);
      if (drift > 60) d = -Math.abs(d); if (drift < -60) d = Math.abs(d);
      for (var n = chance(.12) ? 3 : chance(.45) ? 2 : 1; n > 0; n--) {
        if (await tap(function () { return q('[data-a="ev"][data-d="' + d + '"]'); })) drift += d;
        await wait(rnd(480, 1150));
      }
      await wait(rnd(1300, 2700));
    },
    hours: async function () {
      await unfold();
      var now = q('[data-a="sleep"].sel'), cur = now ? +now.dataset.n : 8, n = pick([5, 6, 7, 8, 8].filter(function (v) { return v !== cur; }));
      await tap(function () { return q('[data-a="sleep"][data-n="' + n + '"]'); });
      await wait(rnd(1600, 3200));
    },
    fold: async function () {
      await tap(function () { return q('.fold[data-a="fold"]'); });
      await wait(rnd(2200, 5000));
      if (folded() && chance(.75)) { await tap(function () { return q('.fold[data-a="fold"]'); }); await wait(rnd(900, 1800)); }
    },
    clock: async function () {
      await tap(function () { return q('[data-a="h24"]'); });
      await wait(rnd(2000, 4200));
      if (chance(.6)) { await tap(function () { return q('[data-a="h24"]'); }); await wait(rnd(800, 1600)); }
    },
    live: async function () {
      await unfold();
      if (!(await tap(function () { return q('[data-a="live"]'); }))) return;
      await wait(rnd(1700, 3200));
      if (chance(.7)) { await tap(function () { return q('[data-a="live"]'); }); await wait(rnd(800, 1500)); }
    },
    night: async function () {
      await tap(function () { return q('[data-a="off"]'); });
      await wait(rnd(2600, 4600));
      if (q('[data-a="off"].off')) { await tap(function () { return q('[data-a="off"]'); }); await wait(rnd(900, 1700)); }
    },
    colours: async function () {
      var open = function () { return q('[data-a="colors"]'); };
      if (!(await tap(open))) return;
      await wait(rnd(900, 1700));
      for (var n = chance(.35) ? 3 : chance(.6) ? 2 : 1; n > 0; n--) {
        var c = pick(all('[data-a="color"]:not(.on)').map(function (o) { return o.dataset.i; }));
        if (c !== undefined) await tap(function () { return q('[data-a="color"][data-i="' + c + '"]'); });
        await wait(rnd(1300, 2800));
      }
      if (q('[data-a="colors"][aria-expanded="true"]')) await tap(open);
      await wait(rnd(700, 1400));
    },
    backgrounds: async function () {
      var open = function () { return q('[data-a="bgs"]'); };
      if (!(await tap(open))) return;
      await wait(rnd(1000, 1900));
      for (var n = chance(.4) ? 2 : 1; n > 0; n--) {
        var k = pick(all('[data-a="bg"]:not(.on):not(.off)').map(function (b) { return b.dataset.k; }));
        if (k) await tap(function () { return q('[data-a="bg"][data-k="' + k + '"]'); });
        await wait(rnd(3000, 6000));
      }
      if (q('[data-a="bgs"][aria-expanded="true"]')) await tap(open);
      await wait(rnd(700, 1400));
    },
    editor: async function () {
      var steps = all('[data-a="edit-step"]'), i = steps.length ? Math.floor(Math.random() * steps.length) : -1;
      var opened = chance(.3) || i < 0
        ? await tap(function () { return q('.pill[data-a="edit-ev"]'); })
        : await tap(function () { return q('[data-a="edit-step"][data-i="' + i + '"]'); });
      if (!opened || !sheet || !sheet.hasAttribute("open")) return;
      await wait(rnd(1300, 2400));
      var d = pick([5, -5, 15, -15]);
      for (var n = chance(.4) ? 2 : 1; n > 0; n--) {
        await tap(function () { return q('[data-s="nudge"][data-d="' + d + '"]', sheet); }, true);
        await wait(rnd(700, 1500));
      }
      await wait(rnd(1200, 2400));
      // Half the time it puts the time back the way it was, the way you do when you were only looking.
      if (chance(.5)) { await tap(function () { var b = q('[data-s="back"]', sheet); return b && !b.hidden && !b.disabled ? b : null; }, true); await wait(rnd(700, 1300)); }
      await tap(function () { return q(".sh-done", sheet) || q('[data-s="done"]', sheet); }, true);
      await wait(rnd(900, 1700));
    }
  };
  var deck = ["nudge", "nudge", "nudge", "hours", "hours", "fold", "fold", "clock", "live", "night", "colours", "colours", "backgrounds", "backgrounds", "editor", "editor"];
  // Put away anything left open, so each thing starts from the plain card.
  async function tidy() {
    if (sheet && sheet.hasAttribute("open")) { await tap(function () { return q(".sh-done", sheet) || q('[data-s="done"]', sheet); }, true); await wait(600); }
    if (sheet && sheet.hasAttribute("open") && sheet.close) sheet.close();
  }
  async function actions() {
    var last = "";
    for (var n = 0; n < 3; n++) {
      var name; do { name = pick(deck); } while (name === last);
      last = name;
      await tidy();
      await acts[name]();
      if (!chance(n ? .25 : .4)) break;        // sometimes one thing leads straight into another
      await wait(rnd(600, 1600));
    }
  }

  (async function play() {
    await wait(rnd(2600, 5200));
    for (;;) {
      try { if (chance(.62)) await scrollSession(); else await actions(); }
      catch (e) { lift(); }
      await rest();
    }
  })();
})();
