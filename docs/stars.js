// The night sky behind the whole page: a still, sharp field of stars in their real colours, a faint
// band of the Milky Way across it, and a few stars that twinkle slowly. Kept subtle so the page
// reads first. Drawn in device pixels, so every star is crisp on any screen; drawn again on resize.
// Twinkling stops while the tab is hidden and never runs when the system asks for less motion.
(function () {
  var sky = document.createElement("canvas"), tw = document.createElement("canvas");
  sky.id = "stars"; tw.id = "twinkle";
  tw.style.cssText = "position:fixed;top:0;left:0;z-index:-1;pointer-events:none";
  document.body.prepend(tw); document.body.prepend(sky);
  var still = matchMedia("(prefers-reduced-motion: reduce)");
  var drawnW = 0, drawnH = 0, seed, twinklers = [], W = 0, H = 0, D = 1, raf = 0, last = 0;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  // Star colours by temperature, from hot blue-white to cool orange, weighted as the eye sees them.
  var TINTS = [[155, 176, 255, 3], [170, 191, 255, 6], [202, 215, 255, 14], [248, 247, 255, 40], [255, 244, 234, 20], [255, 225, 190, 10], [255, 204, 150, 6]];
  var TOTAL = TINTS.reduce(function (a, t) { return a + t[3]; }, 0);
  function tint() { var r = rnd() * TOTAL; for (var i = 0; i < TINTS.length; i++) { r -= TINTS[i][3]; if (r <= 0) return TINTS[i]; } return TINTS[3]; }
  // Brightness from a power law: thousands of faint stars, a handful of bright ones.
  function mag() { return Math.pow(rnd(), 5.5); }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a.toFixed(3) + ")"; }

  function star(g, x, y, b, c) {
    // b: 0 (barely there) to 1 (the brightest). Sizes are in device pixels, so faint stars stay one pixel sharp.
    if (b < 0.25) { g.fillStyle = rgba(c, 0.18 + b * 1.6); g.fillRect(Math.round(x), Math.round(y), D > 1.5 ? 2 : 1, D > 1.5 ? 2 : 1); return; }
    var core = (0.7 + b * 1.5) * D;
    if (b > 0.45) {
      var halo = core * (3 + b * 5), h = g.createRadialGradient(x, y, 0, x, y, halo);
      h.addColorStop(0, rgba(c, 0.22 * b)); h.addColorStop(0.35, rgba(c, 0.06 * b)); h.addColorStop(1, rgba(c, 0));
      g.fillStyle = h; g.beginPath(); g.arc(x, y, halo, 0, 6.2832); g.fill();
    }
    if (b > 0.9) { // faint diffraction spikes on the very brightest
      var len = core * 9 * b;
      g.strokeStyle = rgba(c, 0.12); g.lineWidth = Math.max(1, D * 0.6);
      g.beginPath(); g.moveTo(x - len, y); g.lineTo(x + len, y); g.moveTo(x, y - len); g.lineTo(x, y + len); g.stroke();
    }
    g.fillStyle = rgba(c, Math.min(1, 0.55 + b * 0.5)); g.beginPath(); g.arc(x, y, core / 2 + 0.35 * D, 0, 6.2832); g.fill();
  }

  function draw() {
    // Tall enough for the screen, so a phone's address bar coming and going never redraws the sky.
    var cssH = Math.max(innerHeight, Math.min(screen.height || 0, innerHeight * 1.5)); drawnW = innerWidth; drawnH = cssH;
    D = Math.min(window.devicePixelRatio || 1, 2); W = Math.ceil(innerWidth * D); H = Math.ceil(cssH * D);
    [sky, tw].forEach(function (c) { c.width = W; c.height = H; c.style.width = innerWidth + "px"; c.style.height = cssH + "px"; });
    var g = sky.getContext("2d"); g.clearRect(0, 0, W, H);
    seed = 90210;
    // The Milky Way: a soft diagonal band, built from faint glows and a denser drift of tiny stars.
    var ang = -0.52, cx = W * 0.55, cy = H * 0.42, len = Math.hypot(W, H), dx = Math.cos(ang), dy = Math.sin(ang), wid = Math.min(W, H) * 0.16;
    g.globalCompositeOperation = "lighter";
    for (var i = 0; i < 46; i++) {
      var t = (rnd() - 0.5) * len, off = (rnd() - 0.5) * wid * 1.2, r = wid * (0.5 + rnd() * 0.9);
      var x = cx + dx * t - dy * off, y = cy + dy * t + dx * off, glow = g.createRadialGradient(x, y, 0, x, y, r);
      var c = rnd() < 0.3 ? [150, 160, 255] : [200, 205, 235];
      glow.addColorStop(0, rgba(c, 0.022)); glow.addColorStop(1, rgba(c, 0));
      g.fillStyle = glow; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    var band = Math.round(W * H / (D * D) / 900);
    for (i = 0; i < band; i++) {
      var tt = (rnd() - 0.5) * len, o = (rnd() + rnd() + rnd() - 1.5) * wid * 0.8;
      star(g, cx + dx * tt - dy * o, cy + dy * tt + dx * o, mag() * 0.5, tint());
    }
    g.globalCompositeOperation = "source-over";
    // The field: spread evenly over the sky.
    var n = Math.round(W * H / (D * D) / 2100);
    twinklers = [];
    for (i = 0; i < n; i++) {
      var sx = rnd() * W, sy = rnd() * H, b = mag(), col = tint();
      if (b > 0.3 && rnd() < 0.35 && twinklers.length < 40) twinklers.push({ x: sx, y: sy, b: b, c: col, p: rnd() * 6.28, s: 0.4 + rnd() * 0.9 });
      else star(g, sx, sy, b, col);
    }
    paintTwinkle(performance.now());
  }

  function paintTwinkle(now) {
    var g = tw.getContext("2d"); g.clearRect(0, 0, W, H);
    for (var i = 0; i < twinklers.length; i++) {
      var s = twinklers[i], k = still.matches ? 1 : 0.7 + 0.3 * Math.sin(now / 1000 * s.s + s.p);
      star(g, s.x, s.y, s.b * k, s.c);
    }
  }
  function loop(now) {
    raf = 0;
    if (document.hidden || still.matches) return;
    if (now - last > 66) { last = now; paintTwinkle(now); }
    raf = requestAnimationFrame(loop);
  }
  function start() { if (!raf && !document.hidden && !still.matches) raf = requestAnimationFrame(loop); }
  draw(); start();
  document.addEventListener("visibilitychange", start);
  if (still.addEventListener) still.addEventListener("change", function () { paintTwinkle(performance.now()); start(); });
  var timer; addEventListener("resize", function () { clearTimeout(timer); timer = setTimeout(function () { if (innerWidth !== drawnW || innerHeight > drawnH) draw(); start(); }, 150); });
})();
