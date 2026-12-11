// Aurora: curtains of light over a dark sky. A real aurora hangs along the Earth's magnetic field
// from a sharp, bright lower edge (where the incoming particles stop) and fades upward; its colour
// changes with height, green low down and red at the top, from oxygen glowing at different altitudes.
// Here the lower edge is the card's colour and the tops turn toward a neighbouring hue. Each curtain
// folds and ripples, fine rays run up through it and drift along it, and brightenings travel its length.

// Faint stars behind, on a jittered grid; a few dim in and out.
vec3 auroraStars(vec2 p, float t) {
    float cell = 34.0;
    vec2 id = floor(p / cell), f = fract(p / cell);
    vec3 h = hash32(id + 41.0);
    if (h.x > 0.45) return vec3(0.0);
    vec2 d = (f - 0.15 - 0.7 * hash22(id + 2.7)) * cell;
    float r = 0.55 + 0.7 * h.y * h.y;
    float tw = 0.75 + 0.25 * sin(t * (0.8 + h.z * 1.6) + h.x * 40.0);
    return vec3(0.85, 0.9, 1.0) * (0.25 + 0.6 * h.z) * tw * exp(-dot(d, d) / (r * r));
}

// Height of curtain `k`'s lower edge at `x`: broad folds that sway slowly, and smaller ripples that run along it.
float edgeY(float x, float k, vec3 h, float t, float spacing) {
    return (k + 0.55 + 0.2 * (h.x - 0.5)) * spacing
         + 95.0 * sin(x / (260.0 + 240.0 * h.z) + h.y * TAU + t * 0.04)
         + 80.0 * fbm3(vec2(x / 420.0, t * 0.035 + k * 1.7))
         + 26.0 * gnoise(vec2(x / 150.0 - t * 0.12, k * 3.1))
         + 7.0 * gnoise(vec2(x / 45.0 - t * 0.3, k * 7.0));
}

// One curtain: `k` is its row in the sky. Returns its light.
vec3 curtain(vec2 w, float k, float t) {
    float spacing = 300.0;
    vec3 h = hash32(vec2(k, 7.3));
    float x = w.x + h.y * 900.0;
    float edge = edgeY(x, k, h, t, spacing);
    float d = edge - w.y;                    // how far above the edge (y grows downward)
    if (d < -60.0 || d > 600.0 || h.z < 0.25) return vec3(0.0);   // some rows have no curtain
    // Where the curtain folds it's seen edge-on, so more of it lines up: brighter there.
    float slope = (edgeY(x + 3.0, k, h, t, spacing) - edgeY(x - 3.0, k, h, t, spacing)) / 6.0;
    float edgeOn = 1.0 + 1.4 * min(abs(slope), 1.5);
    // Curtains come and go along their length.
    float env = smoothstep(-0.35, 0.45, gnoise(vec2(x / 520.0 + t * 0.02, k * 1.3)));
    float tall = 70.0 + 110.0 * h.z;
    // Rays: fine streaks that slide along the curtain, bent a little as it sways.
    float rx = x / 9.0 - t * 0.7 + 14.0 * gnoise(vec2(x / 260.0, t * 0.04));
    float rays = 0.2 + 0.8 * smoothstep(-0.25, 0.9, gnoise(vec2(rx, d / 520.0 + k)));
    rays *= 0.7 + 0.3 * smoothstep(-0.5, 0.7, gnoise(vec2(x / 32.0 + t * 0.1, k)));
    // A bright band along the edge, rays rising from it, and a faint glow just below.
    float below = smoothstep(-6.0, 2.0, d);
    float band = exp(-max(d, 0.0) / 26.0);
    float upper = exp(-max(d, 0.0) / tall);
    float body = below * (0.6 * band * (0.7 + 0.3 * rays) + 0.6 * upper * rays)
               + (1.0 - below) * 0.22 * exp(d / 16.0);
    // Brightenings that travel along the curtain.
    float pulse = 0.65 + 0.5 * smoothstep(-0.2, 0.8, gnoise(vec2(x / 230.0 - t * 0.45, k * 2.3)));
    // Colour by height: the card's colour at the edge, toward the next hue (and dimmer) higher up,
    // with a thin, warmer fringe right at the bottom, as real curtains often show.
    float up = smoothstep(0.0, tall * 1.2, d);
    vec3 col = mix(themed(0.0, 1.25, 0.62), themed(0.17, 1.1, 0.45), up);
    col = mix(col, themed(-0.1, 1.3, 0.62), smoothstep(9.0, 0.0, d) * below * 0.4);
    return col * body * pulse * env * edgeOn;
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    // The night sky, deep and faintly tinted.
    vec3 sky = themed(0.05, 0.5, 0.022);
    vec3 light = vec3(0.0);
    float row = floor(w.y / 300.0);
    // A pixel is lit by the curtains whose edges are below it, within a couple of rows; a fold can carry
    // the row above's edge past the line, so that one is looked at too.
    for (int i = -1; i <= 2; i++) light += curtain(w, row + float(i), t);
    // Airglow: the whole sky picks up a soft wash of the aurora's colour.
    sky += themed(0.05, 0.9, 0.5) * 0.04 * (0.6 + 0.4 * fbm3(w / 400.0 + t * 0.02));
    vec3 stars = auroraStars(world(px, 0.35), t) * (1.0 - clamp(luma(light) * 3.0, 0.0, 1.0));
    vec3 col = sky + stars * 0.55 + light * 1.25;
    return laid(col, 0.3);
}
