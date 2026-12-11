// The top of the downloads page: fits the card to the 3D phone's screen (a real phone's width, scaled,
// so nothing is cut off and no scrollbar shows), and lets the phone lean a little toward the pointer.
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
  // (g: a wide glow, s: a soft line, h: a soft head with its own halo), so a light never reads as a hard shape.
  var LAYERS = [["o-glow", "g"], ["o-glow2", "g"], ["o-tail", "s"], ["o-tail2", "s"], ["o-mid", "s"], ["o-mid2", "s"], ["o-head", "h"], ["o-head2", "h"]];
  var NS = "http://www.w3.org/2000/svg", rings = 0;
  function svg(name, attrs) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function makeRing(el) {
    var id = "orb" + (++rings) + "-", ring = svg("svg", { "class": "orbit", "aria-hidden": "true", focusable: "false" }), defs = svg("defs", {}), parts = [], filters = [];
    ["g", "s", "h"].forEach(function (k) {
      var f = svg("filter", { id: id + k, filterUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
      if (k === "h") {
        f.appendChild(svg("feGaussianBlur", { "in": "SourceGraphic", stdDeviation: "2.4", result: "halo" }));
        f.appendChild(svg("feGaussianBlur", { "in": "SourceGraphic", stdDeviation: ".55", result: "core" }));
        var m = svg("feMerge", {}); m.appendChild(svg("feMergeNode", { "in": "halo" })); m.appendChild(svg("feMergeNode", { "in": "core" })); f.appendChild(m);
      } else f.appendChild(svg("feGaussianBlur", { stdDeviation: k === "g" ? "3.4" : ".8" }));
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
  // The phone answers the pointer in three steps: nearby, the invitation wakes up; over the phone, it and the
  // phone lift; over the invitation itself, it glows. The phone also leans toward the pointer, a little more
  // when the pointer is on it. Computers only, and never when the system asks for less motion.
  var fine = matchMedia("(hover: hover) and (pointer: fine)"), still = matchMedia("(prefers-reduced-motion: reduce)");
  var NEAR = 230;                         // how close counts as nearby, in pixels from the phone's edge
  var aim = { x: 0, y: 0, on: 0 }, now = { x: 0, y: 0, on: 0 }, raf = 0, level = -1;
  function base(name) { return parseFloat(getComputedStyle(dev).getPropertyValue(name)) || 0; }
  var bx = base("--rx"), by = base("--ry");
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
    var ry = (by + now.x * 13) * Math.PI / 180, rx = (bx - now.y * 7) * Math.PI / 180;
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
  // A click or tap on the phone (not on its invitation, which opens the browser version) gives it a gentle push:
  // it goes back the way its glass faces, away from the hand, then swings back a little past rest and settles.
  // Judged by where the click lands, since a turned phone is partly behind its own holder for the browser.
  var push = { p: 0, v: 0, t: 0 };
  dev.addEventListener("click", function (e) {
    if (still.matches || (e.target.closest && e.target.closest(".dev3d-cta"))) return;
    var r = scr.parentNode.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
    push.v = Math.min(push.v + 19, 24);   // quick clicks add up only so far
    kick();
  });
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
    // The orbiting light quickens as the pointer comes closer, without ever jumping.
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
    now.x += (aim.x - now.x) * .11; now.y += (aim.y - now.y) * .11; now.on += (aim.on - now.on) * .1;
    // The push is a soft spring: about two swings a second, losing most of its swing each time.
    var dt = Math.min(.05, push.t ? (t - push.t) / 1000 : .016); push.t = t;
    push.v += (-150 * push.p - 7.4 * push.v) * dt; push.p = Math.max(-1.15, Math.min(1.15, push.p + push.v * dt));
    var calm = Math.abs(push.p) + Math.abs(push.v) * .05 < .004;
    if (calm) { push.p = push.v = push.t = 0; }
    var settled = calm && Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y) + Math.abs(aim.on - now.on) < .002;
    place();
    if (settled && !aim.x && !aim.y && !aim.on) { tilt.style.transform = ""; tilt.style.transition = ""; dev.style.removeProperty("--gx"); return; }
    tilt.style.transition = "none";
    tilt.style.transform = "translate3d(" + (now.x * 7).toFixed(2) + "px," + (now.y * 5).toFixed(2) + "px,0) rotateX(" + (bx - now.y * 7 + push.p * 1.6).toFixed(2) + "deg) rotateY(" + (by + now.x * 13 - push.p * 4.5).toFixed(2) + "deg) scale(" + (1 + now.on * .022).toFixed(4) + ")"
      + (push.p ? " translateZ(" + (push.p * -34).toFixed(2) + "px) rotateZ(" + (push.p * 1.1).toFixed(2) + "deg)" : "");
    dev.style.setProperty("--gx", (50 - now.x * 45).toFixed(2) + "%");
    if (!settled) raf = requestAnimationFrame(lean);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(lean); }
  addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch" || !fine.matches || still.matches) return;
    var r = dev.getBoundingClientRect();
    var dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom), away = Math.hypot(dx, dy);
    var over = away === 0, onCta = !!(cta && cta.matches(":hover"));
    setLevel(onCta ? 3 : over ? 2 : away < NEAR ? 1 : 0);
    // Far away the phone rests; within reach of the header it leans toward the pointer.
    var reach = away < Math.max(innerWidth, innerHeight) * .6;
    aim.x = reach ? Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (innerWidth / 2))) : 0;
    aim.y = reach ? Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (innerHeight / 2))) : 0;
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
