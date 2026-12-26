// The self-playing demo on the downloads page's phone (embed.html only). About a second after the page
// loads it opens with a 40-second tour that shows every main thing the card does, in a logical order but
// with every choice random, at the usual pace with shorter pauses, never still for more than 2 seconds. After that it uses the card the way a sleepy person would until the page is loaded again:
// mostly slow scrolling with pauses, now and then a tap on one of the card's own controls, and sometimes two
// or three in a row, every time and choice random, so it never repeats. Before any stop longer than 2 seconds
// it scrolls the screen back to the top. It presses the real buttons, so what it shows is what the card does.
// Nothing here runs when the system asks for less motion.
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
  // How long the demo has been playing, counting only time it could be seen (wait() stops the same way).
  var played = 0, lastBeat = Date.now();
  setInterval(function () { var now = Date.now(); if (!document.hidden && seen) played += Math.min(now - lastBeat, 250); lastBeat = now; }, 100);

  // ---------------------------------------------------------------- pauses
  var IDLE = 2000;       // the longest the phone may sit still anywhere but at the top of the screen
  var SETTLE = 500;      // how long a finger can rest on a button before pressing it, which counts as still
  var brisk = false;     // true during the opening tour: shorter touches and no pause over IDLE
  // Every stop between gestures goes through here. A stop that, with the rest before the next press, could
  // run past IDLE first scrolls back to the top, so a phone that sits still always shows the top of the card.
  async function pause(ms) {
    if (brisk) ms = Math.min(ms, IDLE - SETTLE);
    if (ms <= IDLE - SETTLE) return wait(ms);
    var from = played; await toTop();
    return wait(Math.max(0, ms - (played - from)));
  }
  // A pause the way people pause: usually short, sometimes long, now and then a real break.
  function rest() { var r = Math.random(); return pause(r < .68 ? rnd(1400, 4200) : r < .92 ? rnd(4800, 8500) : rnd(9500, 15000)); }

  // ---------------------------------------------------------------- the fingertip
  var dot = document.createElement("div"); dot.className = "demo-touch"; dot.setAttribute("aria-hidden", "true"); document.body.appendChild(dot);
  function at(x, y) { dot.style.setProperty("--x", x.toFixed(1) + "px"); dot.style.setProperty("--y", y.toFixed(1) + "px"); }
  function lift() { dot.classList.remove("on", "press", "glide"); }

  // ---------------------------------------------------------------- scrolling, as a slow swipe that coasts
  function maxY() { return Math.max(0, document.documentElement.scrollHeight - innerHeight); }
  // The card scrolls by itself when a drawer opens or closes far down the page: let it finish first.
  async function settled() {
    for (var i = 0, y = -1, same = 0; i < 90 && same < 3; i++) {
      same = Math.abs(scrollY - y) < .5 ? same + 1 : 0; y = scrollY;
      await new Promise(function (done) { requestAnimationFrame(done); });
    }
  }
  async function swipe(d) {
    await settled();
    var from = scrollY, to = Math.max(0, Math.min(maxY(), from + d)); d = to - from;
    if (Math.abs(d) < 6) return Promise.resolve(false);
    var T = (brisk ? rnd(650, 1000) : rnd(950, 1700)) * (Math.abs(d) > 180 ? 1.2 : 1), drag = Math.min(Math.abs(d) * .8, innerHeight * .3) * (d > 0 ? -1 : 1);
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
  // Back to the very top, as one long flick (in steps when the card is long, so it doesn't jump).
  async function toTop() {
    for (var i = 0; i < 4 && scrollY > 2; i++) { if (!(await swipe(-Math.min(scrollY, innerHeight * 1.4)))) break; }
    if (scrollY > 0) scrollTo(0, 0);
  }
  var heading = 1;
  async function scrollSession() {
    var m = maxY(); if (m < 40) return;
    if (scrollY < m * .12) heading = 1; else if (scrollY > m * .88) heading = -1; else if (chance(.3)) heading = -heading;
    var n = 1 + Math.floor(Math.random() * Math.random() * 5);
    for (var i = 0; i < n; i++) {
      var moved = await swipe(heading * rnd(70, 200) * (chance(.15) ? 1.6 : 1));
      if (!moved) { heading = -heading; break; }
      await pause(chance(.22) ? rnd(1300, 3000) : rnd(380, 1100));
    }
  }
  // Bring a control to a comfortable height before touching it (clear of the top and of the button over the phone).
  async function reach(el) {
    await settled();
    if (el.closest(".bar")) return;   // the top row is pinned, so it is always in reach
    for (var i = 0; i < 6; i++) {
      var r = el.getBoundingClientRect(), mid = (r.top + r.bottom) / 2, lo = innerHeight * .16, hi = innerHeight * .68;
      if (mid >= lo && mid <= hi) return;
      var most = brisk ? 340 : 230, want = mid - innerHeight * rnd(.34, .5), step = Math.max(-most, Math.min(most, want));
      if (!(await swipe(step))) return;
      await wait(brisk ? rnd(200, 480) : rnd(260, 700));
    }
  }
  // One touch: the finger drifts in, rests, presses, lifts.
  async function tap(find, fixed) {
    var el = find(); if (!el) return false;
    if (!fixed) { await reach(el); el = find(); if (!el) return false; }
    var r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) return false;
    var x = r.left + r.width * rnd(.36, .64), y = r.top + r.height * rnd(.4, .66);
    dot.classList.remove("glide", "press"); at(x + rnd(-26, 26), y + rnd(18, 44)); void dot.offsetWidth;
    dot.style.setProperty("--t", (brisk ? rnd(.38, .62) : rnd(.42, .7)).toFixed(2) + "s"); dot.classList.add("on", "glide"); at(x, y);
    await wait(brisk ? rnd(480, 760) : rnd(560, 980));
    dot.classList.add("press"); await wait(rnd(110, 190));
    el = find(); if (el) el.click();
    await wait(rnd(120, 220)); lift();
    return !!el;
  }

  // ---------------------------------------------------------------- the things a person does with the card
  var drift = 0;   // how far the event time has wandered from where it started, in minutes
  function folded() { return !!q(".banner.folded"); }
  async function unfold() { if (folded()) { await tap(function () { return q('.fold[data-a="fold"]'); }); await pause(rnd(900, 1700)); } }
  // Picking colours or backgrounds. A run remembers what it has shown, so it never picks the same one twice,
  // and how many second thoughts it has left. After each pick there is a chance (again) of a short look
  // (gap, in ms) and then a different pick instead, as if that one didn't look right.
  var KINDS = { color: ["color", "i"], bg: ["bg", "k"] };
  function run(kind, again, most) {
    var on = q('[data-a="' + KINDS[kind][0] + '"].on'), used = {};
    if (on) used[on.dataset[KINDS[kind][1]]] = 1;
    return { kind: kind, again: again, left: most, used: used };
  }
  async function choose(r, gap) {
    var K = KINDS[r.kind];
    for (;;) {
      var k = pick(all('[data-a="' + K[0] + '"]:not(.off)').map(function (o) { return o.dataset[K[1]]; })
        .filter(function (v) { return v !== undefined && v !== "" && !r.used[v]; }));
      if (k === undefined) return;
      r.used[k] = 1;
      await tap(function () { return q('[data-a="' + K[0] + '"][data-' + K[1] + '="' + k + '"]'); });
      if (r.left <= 0 || !chance(r.again)) return;
      r.left--;
      await pause(rnd(gap[0], gap[1]));
    }
  }
  var acts = {
    nudge: async function () {
      var d = pick([15, 15, -15, -15, 30, -30]);
      if (drift > 60) d = -Math.abs(d); if (drift < -60) d = Math.abs(d);
      for (var n = chance(.12) ? 3 : chance(.45) ? 2 : 1; n > 0; n--) {
        if (await tap(function () { return q('[data-a="ev"][data-d="' + d + '"]'); })) drift += d;
        await pause(rnd(480, 1150));
      }
      await pause(rnd(1300, 2700));
    },
    hours: async function () {
      await unfold();
      var now = q('[data-a="sleep"].sel'), cur = now ? +now.dataset.n : 8, n = pick([5, 6, 7, 8, 8].filter(function (v) { return v !== cur; }));
      await tap(function () { return q('[data-a="sleep"][data-n="' + n + '"]'); });
      await pause(rnd(1600, 3200));
    },
    fold: async function () {
      await tap(function () { return q('.fold[data-a="fold"]'); });
      await pause(rnd(2200, 5000));
      if (folded() && chance(.75)) { await tap(function () { return q('.fold[data-a="fold"]'); }); await pause(rnd(900, 1800)); }
    },
    clock: async function () {
      await tap(function () { return q('[data-a="h24"]'); });
      await pause(rnd(2000, 4200));
      if (chance(.6)) { await tap(function () { return q('[data-a="h24"]'); }); await pause(rnd(800, 1600)); }
    },
    live: async function () {
      await unfold();
      if (!(await tap(function () { return q('[data-a="live"]'); }))) return;
      await pause(rnd(1700, 3200));
      if (chance(.7)) { await tap(function () { return q('[data-a="live"]'); }); await pause(rnd(800, 1500)); }
    },
    night: async function () {
      await tap(function () { return q('[data-a="off"]'); });
      await pause(rnd(2600, 4600));
      if (q('[data-a="off"].off')) { await tap(function () { return q('[data-a="off"]'); }); await pause(rnd(900, 1700)); }
    },
    colours: async function () {
      var open = function () { return q('[data-a="colors"]'); };
      if (!(await tap(open))) return;
      await pause(rnd(900, 1700));
      var r = run("color", .25, 3);
      for (var n = chance(.35) ? 3 : chance(.6) ? 2 : 1; n > 0; n--) {
        await choose(r, [600, 1400]);
        await pause(rnd(1300, 2800));
      }
      if (q('[data-a="colors"][aria-expanded="true"]')) await tap(open);
      await pause(rnd(700, 1400));
    },
    backgrounds: async function () {
      var open = function () { return q('[data-a="bgs"]'); };
      if (!(await tap(open))) return;
      await pause(rnd(1000, 1900));
      var r = run("bg", .25, 2);
      for (var n = chance(.4) ? 2 : 1; n > 0; n--) {
        await choose(r, [900, 1500]);
        await pause(rnd(3000, 6000));
      }
      if (q('[data-a="bgs"][aria-expanded="true"]')) await tap(open);
      await pause(rnd(700, 1400));
    },
    editor: async function () {
      var steps = all('[data-a="edit-step"]'), i = steps.length ? Math.floor(Math.random() * steps.length) : -1;
      var opened = chance(.3) || i < 0
        ? await tap(function () { return q('.pill[data-a="edit-ev"]'); })
        : await tap(function () { return q('[data-a="edit-step"][data-i="' + i + '"]'); });
      if (!opened || !sheet || !sheet.hasAttribute("open")) return;
      await pause(rnd(1000, 1500));
      var d = pick([5, -5, 15, -15]);
      for (var n = chance(.4) ? 2 : 1; n > 0; n--) {
        await tap(function () { return q('[data-s="nudge"][data-d="' + d + '"]', sheet); }, true);
        await pause(rnd(700, 1500));
      }
      await pause(rnd(1000, 1500));
      // Half the time it puts the time back the way it was, the way you do when you were only looking.
      if (chance(.5)) { await tap(function () { var b = q('[data-s="back"]', sheet); return b && !b.hidden && !b.disabled ? b : null; }, true); await pause(rnd(700, 1300)); }
      await tap(function () { return q(".sh-done", sheet) || q('[data-s="done"]', sheet); }, true);
      await pause(rnd(900, 1700));
    }
  };
  var deck = ["nudge", "nudge", "nudge", "hours", "hours", "fold", "fold", "clock", "live", "night", "colours", "colours", "backgrounds", "backgrounds", "editor", "editor"];
  // Put away anything left open, so each thing starts from the plain card.
  async function tidy() {
    if (sheet && sheet.hasAttribute("open")) { await tap(function () { return q(".sh-done", sheet) || q('[data-s="done"]', sheet); }, true); await pause(600); }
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
      await pause(rnd(600, 1600));
    }
  }

  // ---------------------------------------------------------------- the opening tour
  // Every main thing the card does, in the order a new person would meet it: the event time first, then
  // the night off and the sleep box (either one first), the steps further down, and last, back at the top,
  // the looks (clock, colours, backgrounds). Within each part the order, the buttons and the amounts are
  // random, and the touches move at the usual pace; only the pauses are shorter, never more than 2 seconds.
  // A switch it flips is put back only after something else has happened, never straight away, except now
  // and then.
  var TOUR = 40000;
  function by(sel, from) { return function () { return q(sel, from); }; }
  function beat(a, b) { return pause(rnd(a || 300, b || 850)); }
  async function touch(sel, from) { return tap(by(sel, from), !!from); }
  function shuffle(list) { for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; } return list; }
  function spare(ms) { return played < TOUR - ms; }   // is there time left for an extra touch?
  // Switches waiting to be put back. Each waits until at least one other thing has been done; one in ten
  // is put back straight away instead.
  var later = [];
  async function putBack(fn) { if (chance(.1)) { await fn(); return; } later.push({ fn: fn, age: 0 }); }
  async function settle(every) {
    for (var i = 0; i < later.length; i++) {
      var w = later[i];
      if (every || (w.age > 0 && chance(.55))) {
        later.splice(i, 1);
        try { await w.fn(); } catch (e) { lift(); }
        if (!every) return;
        i--;
      }
    }
  }
  function toggle(sel, isOn) {   // flip a switch, and later flip it back if it is still flipped
    return async function () {
      var was = isOn();
      if (!(await touch(sel))) return;
      await beat(650, 1200);
      await putBack(async function () { if (isOn() !== was) { await touch(sel); await beat(); } });
    };
  }
  async function sheetEdit() {
    if (!sheet || !sheet.hasAttribute("open")) return;
    await beat(500, 1000);
    var d = pick([5, -5, 15, -15, 10, -10].filter(function (v) { return q('[data-s="nudge"][data-d="' + v + '"]', sheet); }));
    if (d === undefined) d = pick([5, -5]);
    for (var n = chance(.5) && spare(16000) ? 2 : 1; n > 0; n--) { await touch('[data-s="nudge"][data-d="' + d + '"]', sheet); await beat(400, 1000); }
    if (!(await touch(".sh-done", sheet))) await touch('[data-s="done"]', sheet);
    await beat();
  }
  // A colour change: open the colours, pick one, and one time in twenty look for a moment and pick another
  // instead (at most three times, never the same colour twice), then close them.
  async function colourChange() {
    if (!(await touch('[data-a="colors"]'))) return;
    await beat(400, 800);
    await choose(run("color", .05, 3), [500, 1200]);
    await beat(600, 1100);
    if (q('[data-a="colors"][aria-expanded="true"]')) { await touch('[data-a="colors"]'); await beat(); }
  }
  async function backgroundChange() {
    if (!(await touch('[data-a="bgs"]'))) return;
    await beat(400, 800);
    var r = run("bg", 0, 0);
    await choose(r);
    if (chance(.1)) { await beat(900, 1200); await choose(r); }
    await beat(800, 1200);
    if (q('[data-a="bgs"][aria-expanded="true"]')) { await touch('[data-a="bgs"]'); await beat(); }
  }
  var clockFlip = async function () {
    var was = q('[data-a="h24"]').textContent;
    await touch('[data-a="h24"]'); await beat(750, 1200);
    if (chance(.5) && spare(8000)) await putBack(async function () { var b = q('[data-a="h24"]'); if (b && b.textContent !== was) { await touch('[data-a="h24"]'); await beat(); } });
  };
  // A colour change goes next to the background six times in ten. Otherwise, and now and then as well, it
  // happens on its own: early, right after the event time, or among the looks with the clock in between.
  var paired = chance(.6), alone = !paired || chance(.2), aloneEarly = alone && chance(.5);
  function looks() {
    var set = async function () {
      var before = paired && chance(.5);
      if (before) await colourChange();
      await backgroundChange();
      if (paired && !before) await colourChange();
    };
    if (alone && !aloneEarly) return chance(.5) ? [colourChange, clockFlip, set] : [set, clockFlip, colourChange];
    return shuffle([clockFlip, set]);
  }
  var stepIsNew = function () { return all('[data-e="step"]').filter(function (n) { return n.value === TL.NEW_STEP_LABEL; }).pop(); };
  var parts = [
    // The event time: the card's starting point.
    [async function () {
      var d = pick([15, -15, 15, -15, 30, -30]);
      for (var n = chance(.4) ? 2 : 1; n > 0; n--) { if (await touch('[data-a="ev"][data-d="' + d + '"]')) drift += d; await beat(350, 900); }
    }].concat(aloneEarly ? [colourChange] : []),
    // Night off: no alarm for this one (put back on later).
    [toggle('[data-a="off"]', function () { return !!q('[data-a="off"].off'); })],
    // When to Sleep: the hours and LIVE or PLAN in either order, then folding the box (opened again later).
    shuffle([
      async function () {
        var now = q('[data-a="sleep"].sel'), cur = now ? +now.dataset.n : 8;
        await touch('[data-a="sleep"][data-n="' + pick([5, 6, 7, 8].filter(function (v) { return v !== cur; })) + '"]'); await beat(600, 1100);
      },
      async function () {
        var was = q('[data-a="live"].on');
        await touch('[data-a="live"]'); await beat(650, 1150);
        if (chance(.5)) await putBack(async function () { if (!!q('[data-a="live"].on') !== !!was) { await unfold(); await touch('[data-a="live"]'); await beat(); } });
      }
    ]).concat([toggle('.fold[data-a="fold"]', folded)]),
    // The steps: add one, change a step's time (often the new one's), then take the new one away.
    [async function () {
      if (!(await touch('[data-a="add"]'))) return;
      await beat(500, 1000);
      var made = stepIsNew(), n = all('[data-a="edit-step"]').length;
      var i = made && chance(.6) ? +made.dataset.i : Math.floor(Math.random() * Math.max(1, n));
      if (await touch('[data-a="edit-step"][data-i="' + i + '"]')) await sheetEdit();
      made = stepIsNew();
      if (made) { await touch('[data-a="rm"][data-i="' + made.dataset.i + '"]'); await beat(500, 900); }
    }],
    // The looks, back at the top: the clock, and one background every time (one time in ten a second one
    // about 2 seconds later), with a colour changed just before or just after it six times in ten.
    looks()
  ];
  if (chance(.5)) parts.splice(2, 0, parts.splice(1, 1)[0]);   // night off before or after the sleep box
  async function opening() {
    brisk = true;
    for (var p = 0; p < parts.length; p++) {
      for (var i = 0; i < parts[p].length; i++) {
        try { await tidy(); await parts[p][i](); }
        catch (e) { lift(); }
        await settle(false);   // only switches flipped before this last thing
        later.forEach(function (w) { w.age++; });
      }
    }
    await settle(true);
    // If the tour ran short, keep the screen moving until its time is up, then settle at the top.
    while (played < TOUR - 1500) {
      if (!(await swipe(heading * rnd(90, 170)))) heading = -heading;
      await beat(400, 900);
    }
    await toTop();
    brisk = false;
  }

  (async function play() {
    if (document.readyState !== "complete") await new Promise(function (done) { addEventListener("load", done, { once: true }); });
    await wait(rnd(900, 1100));
    played = 0;
    await opening();
    for (;;) {
      try { if (chance(.62)) await scrollSession(); else await actions(); }
      catch (e) { lift(); }
      await rest();
    }
  })();
})();
