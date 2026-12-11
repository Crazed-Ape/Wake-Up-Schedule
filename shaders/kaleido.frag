// Kaleidoscope: a cell of coloured glass chips and beads, held in oil at the end of a tube, seen
// through three mirrors set in a triangle. The mirrors reflect the cell into each other forever, so
// it fills the view with a seamless triangular pattern. As the tube turns, the chips tumble slowly in
// their oil and the whole pattern blooms and changes. Each reflection loses a little light, so the
// mirrored triangles are a touch dimmer than the true ones, and the mirror seams show faintly.

const float SIDE = 170.0;
const float H = 147.224;   // the triangle's height: SIDE * sqrt(3) / 2

// Fold a point into the triangle (0,0), (SIDE,0), (SIDE/2,H). Returns the point and whether it was
// reflected an odd number of times.
vec3 fold(vec2 p) {
    // First move it into one cell of the pattern's lattice (the pattern repeats exactly there).
    vec2 t1 = vec2(1.5 * SIDE, H), t2 = vec2(0.0, 2.0 * H);
    float a = p.x / t1.x;
    float b = (p.y - a * t1.y) / t2.y;
    a -= floor(a); b -= floor(b);
    p = a * t1 + b * t2;
    float odd = 0.0;
    vec2 n1 = vec2(0.0, 1.0);
    vec2 n2 = vec2(0.8660254, -0.5);
    vec2 n3 = vec2(-0.8660254, -0.5);
    vec2 B = vec2(SIDE, 0.0);
    for (int i = 0; i < 8; i++) {
        float d = dot(p, n1);
        if (d < 0.0) { p -= 2.0 * d * n1; odd = 1.0 - odd; }
        d = dot(p, n2);
        if (d < 0.0) { p -= 2.0 * d * n2; odd = 1.0 - odd; }
        d = dot(p - B, n3);
        if (d < 0.0) { p -= 2.0 * d * n3; odd = 1.0 - odd; }
    }
    return vec3(p, odd);
}

// One layer of glass chips: shards of various sizes drifting past one another in the oil, with gaps
// between them. Returns the light that passes (rgb; white where there's no chip) and how much chip
// covers this point.
vec4 chips(vec2 o, float t, float scale, float seed) {
    vec2 g = o / scale, id = floor(g), f = fract(g);
    float d1 = 9.0, d2 = 9.0;
    vec2 best = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 c = id + vec2(float(i), float(j));
            vec3 h = hash32(c + seed);
            vec2 at = vec2(float(i), float(j)) + 0.5 + 0.4 * sin(t * (0.1 + 0.09 * h.xy) + h.yz * 6.28);
            float d = length(f - at);
            if (d < d1) { d2 = d1; d1 = d; best = c; } else if (d < d2) { d2 = d; }
        }
    }
    vec3 h = hash32(best + seed + 7.0);
    float edge = (d2 - d1) * scale;
    // Some cells are empty oil; the others are chips set in from the cell edge, so oil shows between.
    float inset = 2.0 + 5.0 * h.z;
    if (h.y < 0.3) return vec4(vec3(1.0), 0.0);
    float chip = smoothstep(inset - 0.8, inset + 0.8, edge);
    float pick = h.x;
    float dh = pick < 0.24 ? 0.0 : pick < 0.42 ? 0.08 : pick < 0.58 ? -0.08 : pick < 0.72 ? 0.5 : pick < 0.86 ? 0.16 : -0.18;
    vec3 c = hsl2rgb(fract(tone.x + dh + 1.0), clamp(0.6 + tone.y * 0.5, 0.0, 1.0), 0.5);
    if (h.z > 0.9) c = vec3(0.92, 0.94, 0.97);            // a few clear chips
    // Coloured glass passes its own colour; thicker toward its middle, so deeper there.
    vec3 filt = mix(c * 1.35, c * 1.05, smoothstep(inset, inset + 14.0, edge));
    // A bright bevel just inside the edge, where the glass is ground.
    filt += c * 0.35 * smoothstep(inset + 2.5, inset + 0.8, edge) * chip;
    return vec4(mix(vec3(1.0), filt, chip), chip);
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    vec3 fp = fold(w);
    vec2 q = fp.xy - vec2(SIDE * 0.5, H / 3.0);
    // The cell turns with the tube, and the chips tumble through it.
    float a = t * 0.06;
    mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
    vec2 o = rot * q + vec2(t * 4.0, t * 2.3);
    // The backlight through two layers of glass: where chips overlap, their colours multiply.
    vec4 c1 = chips(o, t, 46.0, 2.0);
    vec4 c2 = chips(o * 1.3 + vec2(31.0, 17.0), t * 0.8, 30.0, 9.0);
    vec3 backlight = vec3(1.0, 0.98, 0.95) * 1.1;
    vec3 col = backlight * c1.rgb * c2.rgb;
    // Between the chips is dark oil: the glow comes only through the glass.
    float cover = 1.0 - (1.0 - c1.a) * (1.0 - c2.a);
    col = mix(themed(0.0, 0.5, 0.03), col, cover);
    // Beads: round glass with a bright highlight.
    vec2 bg = o / 58.0 + 3.0, bid = floor(bg), bf = fract(bg);
    vec3 bh = hash32(bid + 5.0);
    if (bh.x < 0.35) {
        vec2 bd = (bf - 0.5 - (bh.yz - 0.5) * 0.4) * 58.0;
        float br = 7.0 + 6.0 * bh.y;
        float k = length(bd) / br;
        if (k < 1.0) {
            vec3 bc = hsl2rgb(fract(tone.x + 0.5 * bh.z + 1.0), 0.9, 0.55);
            vec3 bead = bc * (0.55 + 0.6 * (1.0 - k * k));
            vec2 hl = bd / br - vec2(-0.35, -0.4);
            bead += vec3(1.0) * exp(-dot(hl, hl) * 25.0) * 0.8;
            col = mix(col, bead, smoothstep(1.05, 0.92, k));
        }
    }
    // Mirrors lose some light at each reflection; their seams show as faint lines.
    col *= 1.0 - 0.1 * fp.z;
    float e1 = fp.y, e2 = dot(fp.xy, vec2(0.8660254, -0.5)), e3 = dot(fp.xy - vec2(SIDE, 0.0), vec2(-0.8660254, -0.5));
    col *= 0.82 + 0.18 * smoothstep(0.0, 1.5, min(e1, min(e2, e3)));
    return laid(col * 0.85, 0.25);
}
