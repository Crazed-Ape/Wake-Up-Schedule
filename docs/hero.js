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
  // The orbiting light on the phone's invitation: an outline the size of the button, drawn as SVG so the light
  // moves along the edge at an even pace in every browser.
  var cta = dev.querySelector(".dev3d-cta"), ring = null, parts = [];
  if (cta) {
    var NS = "http://www.w3.org/2000/svg"; ring = document.createElementNS(NS, "svg");
    ring.setAttribute("class", "orbit"); ring.setAttribute("aria-hidden", "true"); ring.setAttribute("focusable", "false");
    ["o-tail", "o-mid", "o-head"].forEach(function (name) {
      var r = document.createElementNS(NS, "rect");
      r.setAttribute("class", name); r.setAttribute("pathLength", "100"); ring.appendChild(r); parts.push(r);
    });
    cta.appendChild(ring);
    var drawRing = function () {
      var w = cta.offsetWidth, h = cta.offsetHeight; if (!w || !h) return;
      ring.setAttribute("viewBox", "0 0 " + w + " " + h);
      parts.forEach(function (r) {
        r.setAttribute("x", "0.75"); r.setAttribute("y", "0.75");
        r.setAttribute("width", w - 1.5); r.setAttribute("height", h - 1.5); r.setAttribute("rx", (h - 1.5) / 2);
      });
    };
    drawRing();
    if (window.ResizeObserver) new ResizeObserver(drawRing).observe(cta); else addEventListener("resize", drawRing);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawRing);
    // If the button's words are ever rewritten, the ring goes back in.
    if (window.MutationObserver) new MutationObserver(function () { if (!cta.contains(ring)) { cta.appendChild(ring); drawRing(); } }).observe(cta, { childList: true });
  }
  // The phone answers the pointer in three steps: nearby, the invitation wakes up; over the phone, it and the
  // phone lift; over the invitation itself, it glows. The phone also leans toward the pointer, a little more
  // when the pointer is on it. Computers only, and never when the system asks for less motion.
  var fine = matchMedia("(hover: hover) and (pointer: fine)"), still = matchMedia("(prefers-reduced-motion: reduce)");
  var NEAR = 230;                         // how close counts as nearby, in pixels from the phone's edge
  var aim = { x: 0, y: 0, on: 0 }, now = { x: 0, y: 0, on: 0 }, raf = 0, level = -1;
  function base(name) { return parseFloat(getComputedStyle(dev).getPropertyValue(name)) || 0; }
  var bx = base("--rx"), by = base("--ry");
  function setLevel(n) {
    if (n === level) return; level = n;
    dev.setAttribute("data-near", n);
    // The orbiting light quickens as the pointer comes closer, without ever jumping.
    var rate = [1, 1.35, 1.8, 2.7][n];
    if (ring && ring.getAnimations) parts.forEach(function (r) { r.getAnimations().forEach(function (a) { if (a.updatePlaybackRate) a.updatePlaybackRate(rate); else a.playbackRate = rate; }); });
  }
  function lean() {
    raf = 0;
    now.x += (aim.x - now.x) * .11; now.y += (aim.y - now.y) * .11; now.on += (aim.on - now.on) * .1;
    var settled = Math.abs(aim.x - now.x) + Math.abs(aim.y - now.y) + Math.abs(aim.on - now.on) < .002;
    if (settled && !aim.x && !aim.y && !aim.on) { tilt.style.transform = ""; tilt.style.transition = ""; dev.style.removeProperty("--gx"); return; }
    tilt.style.transition = "none";
    tilt.style.transform = "translate3d(" + (now.x * 7).toFixed(2) + "px," + (now.y * 5).toFixed(2) + "px,0) rotateX(" + (bx - now.y * 7).toFixed(2) + "deg) rotateY(" + (by + now.x * 13).toFixed(2) + "deg) scale(" + (1 + now.on * .022).toFixed(4) + ")";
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
    kick();
  }, { passive: true });
  function restAll() { aim.x = aim.y = aim.on = 0; setLevel(0); kick(); }
  document.documentElement.addEventListener("pointerleave", restAll);
  addEventListener("blur", restAll);
})();
