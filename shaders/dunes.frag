// Dunes: wind-blown sand seen from above at dusk. Dunes have a long, gentle side facing the wind and a
// steep slip face behind each crest, which the low sun leaves in shade, lit only by the sky. Over the
// gentle sides run ripple marks, small waves of sand that branch and join and creep downwind, and veils
// of blowing sand stream across. A few grains glint. The sunlight takes the card's colour.

// The wind blows along this direction (down and to the right across the card).
const vec2 WIND = vec2(0.8, 0.6);

// Height of the sand, in pixels, at `p`. `face` is set to how much of a slip face it's on.
float sand(vec2 p, float t, out float face) {
    vec2 across = vec2(-WIND.y, WIND.x);
    float u = dot(p, WIND), v = dot(p, across);
    // Dunes: crests across the wind, bent into curves; a slow rise to each crest, then a steep drop.
    float bendy = 150.0 * fbm3(vec2(v / 560.0, u / 1000.0)) + 45.0 * gnoise(vec2(v / 200.0, 3.0));
    float d = fract((u + bendy) / 340.0);
    float rise_ = smoothstep(0.0, 0.8, d);
    float drop_ = smoothstep(1.0, 0.8, d);
    face = smoothstep(0.78, 0.86, d) * smoothstep(1.0, 0.96, d);
    float h = 80.0 * rise_ * rise_ * drop_ + 40.0 * fbm3(p / 460.0);
    // Ripples: about every 13 pixels, creeping downwind, a little finer in the hollows, none on slip faces.
    float wl = 13.0 - 2.5 * (1.0 - rise_);
    float rip = (u - t * 2.4 + 10.0 * gnoise(p / 75.0) + 3.5 * gnoise(p / 24.0)) / wl;
    float r = fract(rip);
    float ripple = smoothstep(0.0, 0.72, r) * smoothstep(1.0, 0.78, r);
    float amp = (1.0 - face) * smoothstep(0.02, 0.2, d) * (0.55 + 0.45 * gnoise(p / 150.0));
    return h + 1.1 * ripple * amp;
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    float face, f1, f2;
    float h0 = sand(w, t, face);
    vec3 n = normalize(vec3(h0 - sand(w + vec2(1.0, 0.0), t, f1), h0 - sand(w + vec2(0.0, 1.0), t, f2), 1.0));
    // The sun is low, behind the wind.
    vec3 sun = normalize(vec3(-WIND * 0.94, 0.34));
    float lit = max(dot(n, sun), 0.0);
    float sky = 0.55 + 0.45 * n.z;

    // Sand is a warm, pale colour; the light on it is the card's colour, warmed like a sunset.
    vec3 sandCol = mix(vec3(0.74, 0.64, 0.5), themed(0.04, 0.5, 0.62), 0.3 * vivid());
    vec3 sunlight = mix(vec3(1.0, 0.86, 0.7), themed(0.03, 1.1, 0.66), 0.55 + 0.25 * vivid());
    vec3 skylight = themed(-0.1, 0.65, 0.36);
    // Fine grain: every pixel of sand a touch lighter or darker.
    float grain = 0.93 + 0.14 * hash12(floor(w) + 7.0);
    vec3 col = sandCol * grain * (sunlight * lit * 0.7 + skylight * sky * 0.3);

    // Veils of sand blowing across: streaks along the wind, racing past.
    vec2 across = vec2(-WIND.y, WIND.x);
    vec2 q = vec2(dot(w, WIND) / 260.0 - t * 0.55, dot(w, across) / 26.0);
    float veil = smoothstep(0.1, 0.8, fbm3(q + vec2(gnoise(q * 0.3 + t * 0.05), 0.0)));
    veil *= 0.5 + 0.5 * gnoise(vec2(dot(w, across) / 400.0, t * 0.03));
    col += sunlight * sandCol * veil * 0.08;

    // Grains that catch the sun now and then, on the lit side.
    vec2 g = floor(w / 3.0);
    float pick = hash12(g + 5.0);
    float glint = step(0.997, pick) * lit * (0.5 + 0.5 * sin(t * (1.0 + 3.0 * hash12(g)) + pick * 60.0));
    col += vec3(1.0, 0.95, 0.85) * glint * 0.35;

    return laid(col, 0.36);
}
