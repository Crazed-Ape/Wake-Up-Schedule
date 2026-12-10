// Marble: a slab of polished black marble. Its veins are old cracks in the rock that minerals later
// filled: a few bold ones that sweep across in bundles of crinkled strands, pinching and swelling,
// a web of finer ones running between them, and a crackle of hairlines, with milky clouds where the
// rock was crushed and healed. The veins are pale stone tinted with the card's colour. The slab is
// polished, so the soft reflection of a window glides across it, and tiny crystals sparkle where it
// passes. The veins creep very slowly, as if the rock were still forming.

// The rock was squeezed one way, so its veins run long along one direction: stretch, then turn.
const mat2 GRAIN = mat2(0.8, 0.6, -0.6, 0.8);

// Six octaves, so a vein's edge is crinkled down to the pixel, as real ones are.
float fbm6(vec2 p) {
    float sum = 0.0, amp = 0.5;
    for (int i = 0; i < 6; i++) { sum += amp * gnoise(p); p = OCTAVE * p + vec2(1.7, 9.2); amp *= 0.52; }
    return sum;
}

// One family of veins: where a crinkled noise crosses zero. Returns the noise and, by finite
// differences one pixel apart, how fast it changes, so the distance to the vein comes out in pixels
// and a vein keeps its width wherever it runs. `warp` is held still across the three samples: it
// changes far too slowly over a pixel to matter.
vec2 family(vec2 w, vec2 scale, vec2 warp, float seed) {
    vec2 p = GRAIN * w / scale + warp;
    vec2 ex = GRAIN * vec2(1.0, 0.0) / scale, ey = GRAIN * vec2(0.0, 1.0) / scale;
    float n = fbm6(p + seed);
    float nx = fbm6(p + ex + seed), ny = fbm6(p + ey + seed);
    float g = length(vec2(nx - n, ny - n));
    return vec2(n, max(g, 1e-5));
}

// A vein `width` pixels wide at distance `d` pixels, with a one-pixel soft edge. Both are in the
// rock's own pixels; in the zoomed-out previews a vein thinner than a screen pixel fades instead of
// breaking into dots.
float strand(float d, float width) {
    float px = width / zoom;
    float shown = max(px, 0.9);
    return smoothstep(shown * 0.5 + 0.7, shown * 0.5 - 0.3, d / zoom) * min(px / 0.9, 1.0);
}

// The edges of a warped grid of cells, `scale` pixels across: a crackle of hairline cracks.
float crackle(vec2 w, float scale, vec2 warp) {
    vec2 p = w / scale + warp, i = floor(p), f = fract(p);
    float f1 = 9.0, f2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        vec2 c = o + hash22(i + o) * 0.85 - f;
        float d = dot(c, c);
        if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) { f2 = d; }
    }
    float edge = (sqrt(f2) - sqrt(f1)) * scale * 0.5;   // about the pixels to the nearest crack
    return smoothstep(1.1, 0.2, edge / zoom) * min(1.0 / zoom, 1.0);
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    float creep = t * 0.004;
    // The slow fold of the rock, shared by every vein family.
    vec2 p0 = GRAIN * w / vec2(1500.0, 420.0);
    vec2 warp = 0.85 * vec2(fbm(p0 + vec2(0.0, creep)), fbm(p0 + vec2(5.2, 1.3) - vec2(creep, 0.0)));

    // Bold veins: bundles of two or three strands lying side by side, where the noise crosses a few
    // levels near zero. Each strand pinches and swells along its length, and the bundle fades in and
    // out, so veins start, split and stop rather than running everywhere.
    vec2 a = family(w, vec2(1300.0, 300.0), warp, 3.0);
    float swell = smoothstep(-0.45, 0.6, gnoise(GRAIN * w / vec2(260.0, 90.0) + 2.0));
    float boldOn = smoothstep(-0.5, 0.15, fbm(p0 * 1.7 + 7.0));
    float bold = strand(abs(a.x) / a.y, mix(1.5, 12.0, swell * swell))
               + 0.8 * strand(abs(a.x - 0.035) / a.y, mix(0.6, 2.6, swell))
               + 0.6 * strand(abs(a.x + 0.06) / a.y, 1.0);
    bold *= boldOn;
    float halo = exp(-abs(a.x) / a.y / 30.0) * boldOn;

    // A web of finer veins between them, at another angle, patchy.
    vec2 b = family(w.yx * vec2(1.0, -1.0), vec2(700.0, 210.0), warp.yx * 1.3, 11.0);
    float webOn = smoothstep(-0.2, 0.35, fbm(p0 * 2.3 + 13.0));
    float web = strand(abs(b.x) / b.y, mix(0.6, 2.4, swell)) * webOn;

    // Hairline cracks, faint, mostly near the bold veins where the rock was strained.
    float crack = crackle(w + 40.0 * warp, 70.0, vec2(0.0)) * (0.15 + 0.85 * halo) * webOn;

    // Milky clouds where the rock was crushed and healed, and a mottled ground.
    float cloud = smoothstep(0.1, 0.8, fbm(GRAIN * w / vec2(520.0, 180.0) + 2.0 * warp + 9.0));
    float mottle = fbm(w / 24.0);

    vec3 stone = themed(0.0, 0.22, 0.028) * (0.8 + 0.4 * mottle);
    vec3 pale = mix(vec3(0.76, 0.76, 0.78), themed(0.0, 0.7, 0.64), 0.4 + 0.3 * vivid());
    vec3 col = stone + pale * (cloud * 0.035 + halo * 0.09);
    col = mix(col, pale * 0.6, clamp(crack, 0.0, 1.0) * 0.3);
    col = mix(col, pale * 0.85, clamp(web, 0.0, 1.0) * 0.75);
    col = mix(col, pale * (0.95 + 0.15 * mottle), clamp(bold, 0.0, 1.0) * 0.95);

    // The polish: a window's soft reflection, sliding slowly across. It belongs to the room, not the
    // stone, so it doesn't move with the flow.
    float sweep = mod(t * 14.0, size.x + size.y + 900.0) - 450.0;
    float along = dot(px, vec2(0.8, 0.6)) - sweep;
    float pane = smoothstep(220.0, 60.0, abs(along)) * (1.0 - 0.75 * smoothstep(9.0, 3.0, abs(along + 20.0)));
    col += vec3(0.9, 0.92, 1.0) * pane * 0.04;
    // Little crystals that flash when the reflection reaches them, most of all in the veins: one
    // point of light at a random spot in some of the 4-pixel cells.
    vec2 g = floor(w / 4.0);
    float c = hash12(g + 13.0);
    float spark = smoothstep(1.4, 0.2, length(fract(w / 4.0) - hash22(g + 5.0)) * 4.0 / zoom);
    col += vec3(1.0) * step(0.992 - 0.02 * clamp(bold, 0.0, 1.0), c) * spark * pane * (0.5 + 0.8 * hash12(g + 2.0));

    return laid(col, 0.4);
}
