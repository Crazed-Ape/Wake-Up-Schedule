// The top of the downloads page: fits the card to the 3D phone's screen (a real phone's width, scaled,
// so nothing is cut off and no scrollbar shows), lets the phone turn toward a pointer that is on it or right
// beside it, and lets a click knock it back from the point that was clicked, with the sound of the tap.
(function () {
  var dev = document.querySelector(".dev3d"); if (!dev) return;
  var scr = dev.querySelector(".dev3d-screen"), frame = scr.querySelector("iframe"), tilt = dev.querySelector(".dev3d-tilt");
  var BASE = 390; // the card's own width, in its pixels
  function fit() {
    var w = scr.clientWidth, h = scr.clientHeight; if (!w) return;
    var k = w / BASE;
    frame.style.transform = "scale(" + k + ")";
    frame.style.height = Math.ceil(h / k) + "px";
  }
  fit();
  if (window.ResizeObserver) new ResizeObserver(fit).observe(scr); else addEventListener("resize", fit);
  // The twin lights on the phone's invitation: an outline the size of the button, drawn as SVG so the lights
  // move along the edge at an even pace in every browser. Each layer is blurred a little by an SVG filter
  // (g: a wide glow, t: the far end of the tail, s: a soft line, h: a soft head with its own halo), so a light never reads as a hard shape.
  var LAYERS = [["o-glow", "g"], ["o-glow2", "g"], ["o-far", "t"], ["o-far2", "t"], ["o-tail", "s"], ["o-tail2", "s"], ["o-mid", "s"], ["o-mid2", "s"], ["o-head", "h"], ["o-head2", "h"]];
  var NS = "http://www.w3.org/2000/svg", rings = 0;
  function svg(name, attrs) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function makeRing(el) {
    var id = "orb" + (++rings) + "-", ring = svg("svg", { "class": "orbit", "aria-hidden": "true", focusable: "false" }), defs = svg("defs", {}), parts = [], filters = [];
    ["g", "t", "s", "h"].forEach(function (k) {
      var f = svg("filter", { id: id + k, filterUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
      if (k === "h") {
        f.appendChild(svg("feGaussianBlur", { "in": "SourceGraphic", stdDeviation: "3.1", result: "halo" }));
        f.appendChild(svg("feGaussianBlur", { "in": "SourceGraphic", stdDeviation: ".9", result: "core" }));
        var m = svg("feMerge", {}); m.appendChild(svg("feMergeNode", { "in": "halo" })); m.appendChild(svg("feMergeNode", { "in": "core" })); f.appendChild(m);
      } else f.appendChild(svg("feGaussianBlur", { stdDeviation: k === "g" ? "4.6" : k === "t" ? "1.9" : "1.3" }));
      defs.appendChild(f); filters.push(f);
    });
    ring.appendChild(defs);
    LAYERS.forEach(function (l) {
      var r = svg("rect", { "class": l[0], pathLength: "100", filter: "url(#" + id + l[1] + ")" });
      ring.appendChild(r); parts.push(r);
    });
    el.appendChild(ring);
    var drawRing = function () {
      var w = el.offsetWidth, h = el.offsetHeight; if (!w || !h) return;
      ring.setAttribute("viewBox", "0 0 " + w + " " + h);
      filters.forEach(function (f) { f.setAttribute("x", -24); f.setAttribute("y", -24); f.setAttribute("width", w + 48); f.setAttribute("height", h + 48); });
      parts.forEach(function (r) {
        r.setAttribute("x", "0.75"); r.setAttribute("y", "0.75");
        r.setAttribute("width", w - 1.5); r.setAttribute("height", h - 1.5); r.setAttribute("rx", (h - 1.5) / 2);
      });
    };
    drawRing();
    if (window.ResizeObserver) new ResizeObserver(drawRing).observe(el); else addEventListener("resize", drawRing);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawRing);
    // If the button's words are ever rewritten, the ring goes back in.
    if (window.MutationObserver) new MutationObserver(function () { if (!el.contains(ring)) { el.appendChild(ring); drawRing(); } }).observe(el, { childList: true });
    return { ring: ring, parts: parts };
  }
  window.wakeUpRing = makeRing;
  var cta = dev.querySelector(".dev3d-cta"), made = cta ? makeRing(cta) : null, ring = made && made.ring, parts = made ? made.parts : [];
  // The phone answers only a pointer that is on it or right beside it, in three steps: right beside it, the
  // invitation wakes up; over the phone, it and the phone lift; over the invitation itself, it glows. The phone
  // also turns to face the pointer. Computers only, and never when the system asks for less motion.
  var fine = matchMedia("(hover: hover) and (pointer: fine)"), still = matchMedia("(prefers-reduced-motion: reduce)");
  var NEAR = 64;                          // how close counts as right beside the phone, in pixels from its edge
  var TURN = 32;                          // how far it can turn to either side of facing straight on, in degrees
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  var aim = { x: 0, y: 0, on: 0 }, now = { x: 0, y: 0, on: 0 }, raf = 0, level = -1;
  function base(name) { return parseFloat(getComputedStyle(dev).getPropertyValue(name)) || 0; }
  var bx = base("--rx"), by = base("--ry");
  // The turn follows the pointer across the phone: at its left edge the phone faces TURN degrees to the left, at
  // its right edge the same to the right, and with the pointer at its middle, or away, it rests at its own angle.
  function yaw(x) { return x * Math.max(0, x < 0 ? TURN + by : TURN - by); }   // degrees from rest
  // A faint reflection on the glass, under the glare: a copy of the invitation with its own lights, set off to the
  // side the phone is turned (as a reflection of something floating over glass is), and a ghost of the pointer
  // while it is over the screen. A page can't see the real pointer, so the ghost is the usual arrow or hand for the system.
  var refl = document.createElement("div"), echo = null, ghost = null, all = parts;
  refl.className = "dev3d-refl"; refl.setAttribute("aria-hidden", "true");
  scr.insertBefore(refl, scr.querySelector(".dev3d-glare"));
  function place() {
    if (!echo) return;
    var body = scr.parentNode, lift = 46 + [0, 10, 20, 34][level < 0 ? 0 : level];
    var x = cta.offsetLeft - cta.offsetWidth / 2 - body.offsetLeft - scr.offsetLeft - scr.clientLeft, y = cta.offsetTop - body.offsetTop - scr.offsetTop - scr.clientTop;
    var ry = (by + yaw(now.x)) * Math.PI / 180, rx = (bx - now.y * 7) * Math.PI / 180;
    echo.style.transform = "translate(" + (x - lift * 1.5 * Math.tan(ry)).toFixed(1) + "px," + (y + 7 + lift * 1.5 * Math.tan(rx)).toFixed(1) + "px)";
  }
  if (cta) {
    echo = document.createElement("span");
    var dress = function () { echo.className = cta.className + " refl-cta"; };
    dress();
    Array.prototype.forEach.call(cta.childNodes, function (n) { if (!(n.nodeType === 1 && n.getAttribute("class") === "orbit")) echo.appendChild(n.cloneNode(true)); });
    refl.appendChild(echo);
    all = parts.concat(makeRing(echo).parts);
    if (window.MutationObserver) new MutationObserver(dress).observe(cta, { attributes: true, attributeFilter: ["class"] });
    if (window.ResizeObserver) { var ro = new ResizeObserver(place); ro.observe(cta); ro.observe(scr); } else addEventListener("resize", place);
    place();
  }
  // A click or tap on the phone (not on its invitation, which opens the browser version) knocks it back from the
  // point that was hit, as a finger would: the whole phone goes back along the way its glass faces, and it turns
  // about its middle so that the point that was hit goes back the furthest. A hit at the middle is a straight
  // push; one near an edge mostly turns it. Then it swings back a little past rest and settles.
  // Judged by where the click lands, since a turned phone is partly behind its own holder for the browser.
  var knock = { z: 0, vz: 0, a: 0, va: 0, b: 0, vb: 0 }, tick = 0;   // depth, turn and nod, each with its speed; the last frame's time
  dev.addEventListener("click", function (e) {
    if (still.matches || (e.target.closest && e.target.closest(".dev3d-cta"))) return;
    var r = scr.parentNode.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    // Where the click landed on the phone, from -1 to 1 each way, and how far that is from its middle.
    var u = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1), v = clamp((e.clientY - r.top) / r.height * 2 - 1, -1, 1);
    var off = Math.min(1, Math.hypot(u, v)), was = knock.vz;
    knock.vz = Math.min(knock.vz + 19, 24);                 // quick clicks add up only so far
    knock.va = clamp(knock.va + 19 * u, -24, 24);           // a hit on the right sends the right edge back
    knock.vb = clamp(knock.vb - 19 * v, -24, 24);           // a hit near the top sends the top back
    var g = scr.getBoundingClientRect();
    tap(u, off, clamp((knock.vz - was) / 19, .35, 1), e.clientX >= g.left && e.clientX <= g.right && e.clientY >= g.top && e.clientY <= g.bottom);
    kick();
  });
  // The sound of the tap, made here rather than loaded: a fingertip's tick and the dull knock of the phone taking
  // it. A tap at the middle, which sends the whole phone straight back, is deeper and fuller; one near an edge,
  // which mostly turns it, is lighter and higher; the glass ticks brighter than the frame. Quiet, short, a little
  // different each time, and it comes from the side that was tapped. A page can silence it by setting
  // window.wakeUpQuiet to true, or to a function that returns true.
  var actx = null, hiss = null;
  function tap(u, off, force, glass) {
    var quiet = window.wakeUpQuiet, AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || (typeof quiet === "function" ? quiet() : quiet)) return;
    try {
      if (!actx) {
        actx = new AC();
        hiss = actx.createBuffer(1, Math.ceil(actx.sampleRate * .03), actx.sampleRate);
        for (var d = hiss.getChannelData(0), i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
      }
      if (actx.state === "suspended") actx.resume();
      tapInto(actx, actx.destination, hiss, actx.currentTime + .004, u, off, force, glass);
    } catch (err) {}
  }
  function tapInto(ac, dest, noise, t, u, off, force, glass) {
    var vary = 1 + (Math.random() - .5) * .12, out = ac.createGain(), end = out;
    out.gain.value = .3 * force;
    if (ac.createStereoPanner) { end = ac.createStereoPanner(); end.pan.value = u * .35; out.connect(end); }
    end.connect(dest);
    // 1. The fingertip: a few thousandths of a second of noise, brighter on the glass than on the frame.
    var n = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain();
    n.buffer = noise; nf.type = "bandpass"; nf.frequency.value = (glass ? 2600 : 1500) * (1 + .35 * off) * vary; nf.Q.value = 1.1;
    ng.gain.setValueAtTime(glass ? .9 : .6, t); ng.gain.exponentialRampToValueAtTime(.001, t + .022);
    n.connect(nf); nf.connect(ng); ng.connect(out); n.start(t); n.stop(t + .03);
    // 2. The body: a low knock that drops in pitch as it dies away, deepest and longest for a tap at the middle.
    var o = ac.createOscillator(), og = ac.createGain(), f = (150 + 110 * off) * vary;
    o.frequency.setValueAtTime(f * 1.7, t); o.frequency.exponentialRampToValueAtTime(f, t + .035);
    og.gain.setValueAtTime(.0001, t); og.gain.exponentialRampToValueAtTime(1 - .5 * off, t + .003); og.gain.exponentialRampToValueAtTime(.001, t + .09 - .03 * off);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + .1);
    // 3. The glass: a very short, faint, high note on top.
    if (glass) {
      var h = ac.createOscillator(), hg = ac.createGain();
      h.type = "triangle"; h.frequency.value = 3300 * (1 + .2 * off) * vary;
      hg.gain.setValueAtTime(.1, t); hg.gain.exponentialRampToValueAtTime(.001, t + .014);
      h.connect(hg); hg.connect(out); h.start(t); h.stop(t + .02);
    }
  }
  window.wakeUpTapSound = tapInto;   // so the sound can be checked without a speaker
  var shapes = null, shape = "";
  if (fine.matches) {
    // The pointer's usual look: an arrow over the phone, a hand over the invitation. Dark with a light outline
    // where the system's pointer is dark (the arrow on a Mac and on Linux, the hand on Linux), light elsewhere.
    // A dark pointer is drawn as a dim shape with a light edge, since glass only gives back light.
    var ua = navigator.userAgent, linux = /Linux|X11/.test(ua) && !/Android/.test(ua), mac = /Macintosh|Mac OS X/.test(ua);
    var draw = function (d, isDark) {
      return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 22 26"><path d="' + d + '" fill="' + (isDark ? "#565c7e" : "#fff") + '" stroke="' + (isDark ? "#fff" : "#111") + '" stroke-width="1.3" stroke-linejoin="round"/></svg>') + '")';
    };
    shapes = {
      arrow: draw("M3.2 1.8V20.4l4.7-4.2 3 7 3-1.3-3-6.8h6.3z", linux || mac),
      hand: draw("M6 2.2a1.9 1.9 0 0 1 3.8 0V10.2a1.7 1.7 0 0 1 3.4 0V11a1.7 1.7 0 0 1 3.4 0V12a1.6 1.6 0 0 1 3.2 0V17.5c0 4.2-2.8 7-7 7h-1.6c-2.600 0-4.300-1.200-5.600-3.400l-3.600-5.600c-.8-1.400.9-2.900 2.200-1.800l1.800 1.500z", linux)
    };
    ghost = document.createElement("span"); ghost.className = "refl-cur";
    refl.appendChild(ghost);
  }
  function setLevel(n) {
    if (n === level) return; level = n;
    dev.setAttribute("data-near", n);
    // The lights take 10 seconds a lap while the pointer is away, and quicken in step as it comes closer (7.4,
    // 5.6, then 3.7 seconds a lap), without ever jumping.
    var rate = [1, 1.35, 1.8, 2.7][n];
    if (ring && ring.getAnimations) all.forEach(function (r) { r.getAnimations().forEach(function (a) { if (a.updatePlaybackRate) a.updatePlaybackRate(rate); else a.playbackRate = rate; }); });
    place();
  }
  // When the invitation's style is swapped (the picker lab does this), every layer of the light starts again
  // together, so the head, the tail and the glow stay one light.
  window.wakeUpRingSync = function () {
    var rate = [1, 1.35, 1.8, 2.7][level < 0 ? 0 : level];
    if (!document.timeline) return;
    all.forEach(function (r) { if (r.getAnimations) r.getAnimations().forEach(function (a) { a.playbackRate = rate; a.startTime = document.timeline.currentTime; }); });
  };
  function lean(t) {
    raf = 0;
    // By the clock, not by the frame, so it moves at the same pace on any screen.
    var dt = Math.min(.05, tick ? (t - tick) / 1000 : .016), ease = 1 - Math.pow(.89, dt * 60); tick = t;
    now.x += (aim.x - now.x) * ease; now.y += (aim.y - now.y) * ease; now.on += (aim.on - now.on) * ease;
    // The knock is three soft springs, about two swings a second, each losing most of its swing every time. The
    // turn and the nod are a little quicker than the depth, so the phone wobbles instead of moving as one piece.
    knock.vz += (-150 * knock.z - 7.4 * knock.vz) * dt; knock.z = clamp(knock.z + knock.vz * dt, -1.15, 1.15);
    knock.va += (-190 * knock.a - 7 * knock.va) * dt; knock.a = clamp(knock.a + knock.va * dt, -1.2, 1.2);
    knock.vb += (-190 * knock.b - 7 * knock.vb) * dt; knock.b = clamp(knock.b + knock.vb * dt, -1.2, 1.2);
    var calm = Math.abs(knock.z) + Math.abs(knock.a) + Math.abs(knock.b) + (Math.abs(knock.vz) + Math.abs(knock.va) + Math.abs(knock.vb)) * .05 < .004;
    if (calm) { knock.z = knock.vz = knock.a = knock.va = knock.b = knock.vb = 0; }
    var settled = calm && Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y) + Math.abs(aim.on - now.on) < .002;
    place();
    if (settled && !aim.x && !aim.y && !aim.on) { tilt.style.transform = ""; tilt.style.transition = ""; dev.style.removeProperty("--gx"); tick = 0; return; }
    tilt.style.transition = "none";
    tilt.style.transform = "translate3d(" + (now.x * 7).toFixed(2) + "px," + (now.y * 5).toFixed(2) + "px,0) rotateX(" + (bx - now.y * 7 + knock.b * 6).toFixed(2) + "deg) rotateY(" + (by + yaw(now.x) + knock.a * 9).toFixed(2) + "deg) scale(" + (1 + now.on * .022).toFixed(4) + ")"
      + (knock.z ? " translateZ(" + (knock.z * -30).toFixed(2) + "px)" : "");
    dev.style.setProperty("--gx", (50 - now.x * 45).toFixed(2) + "%");
    if (!settled) raf = requestAnimationFrame(lean); else tick = 0;
  }
  function kick() { if (!raf) raf = requestAnimationFrame(lean); }
  addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch" || !fine.matches || still.matches) return;
    var r = dev.getBoundingClientRect();
    var dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), away = Math.hypot(dx, dy);
    var over = away === 0, onCta = !!(cta && cta.matches(":hover"));
    setLevel(onCta ? 3 : over ? 2 : away < NEAR ? 1 : 0);
    // Away from the phone it rests. On it, it turns in full; across the few pixels beside it the turn fades in,
    // so the phone never snaps as the pointer arrives or leaves.
    var f = over || onCta ? 1 : Math.max(0, 1 - away / NEAR); f = f * f * (3 - 2 * f);
    aim.x = f * clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2), -1, 1);
    aim.y = f * clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2), -1, 1);
    aim.on = over ? 1 : 0;
    if (ghost) {
      var g = scr.getBoundingClientRect(), inside = e.clientX >= g.left && e.clientX <= g.right && e.clientY >= g.top && e.clientY <= g.bottom;
      // The ghost sits well clear of the real pointer, down and to the side, and a little smaller: glass shows
      // something held above it further off and softer. It slides a touch as the phone turns.
      if (inside) ghost.style.transform = "translate(" + ((e.clientX - g.left) / g.width * scr.clientWidth + 15 - now.x * 11).toFixed(1) + "px," + ((e.clientY - g.top) / g.height * scr.clientHeight + 22 + now.y * 7).toFixed(1) + "px) scale(.94)";
      var want = onCta ? "hand" : "arrow"; if (want !== shape) { shape = want; ghost.style.backgroundImage = shapes[want]; }
      ghost.classList.toggle("on", inside);
    }
    kick();
  }, { passive: true });
  function restAll() { aim.x = aim.y = aim.on = 0; setLevel(0); if (ghost) ghost.classList.remove("on"); kick(); }
  // Both rings start on the same instant, so the reflection's lights stay under the real ones.
  requestAnimationFrame(function () { if (window.wakeUpRingSync) wakeUpRingSync(); });
  document.documentElement.addEventListener("pointerleave", restAll);
  addEventListener("blur", restAll);
})();
