// Lava lamp: blobs of wax in a coloured liquid, lit from a bulb below. Warmed at the bottom, the wax
// swells and rises, stretching as it goes; cooled at the top, it sinks again. Blobs that meet merge,
// and stretched ones pinch off into two, which falls out of how the wax's surface is drawn here: as
// one smooth field that every blob adds to (metaballs). The wax glows through where it's thin and
// catches the bulb's light on its lower side; the curved glass adds two long reflections.

// The wax: the field, summed from blobs in lanes. Each blob's pull ends within its reach, so the
// pattern repeats cleanly.
float wax(vec2 p, float t) {
    float laneW = 130.0, period = 560.0;
    float lane = floor(p.x / laneW);
    float F = 0.0;
    for (int i = -1; i <= 1; i++) {
        for (int b = 0; b < 2; b++) {
            float L = lane + float(i);
            vec3 h = hash32(vec2(L, float(b) * 3.7 + 1.0));
            float s = t * (0.018 + 0.016 * h.z) + h.y;
            float rise = sin(TAU * s);
            float cx = (L + 0.5) * laneW + (h.x - 0.5) * 70.0 + 18.0 * sin(t * 0.21 + h.y * 9.0);
            float cy = period * (0.5 - 0.42 * rise) + h.z * 37.0;
            // Moving blobs stretch along their path; at the turns they round up.
            float stretch = 1.0 + 0.55 * abs(cos(TAU * s));
            float r = 14.0 + 26.0 * h.x * h.x;
            float reach = r * 2.3;
            float k = floor((p.y - cy) / period + 0.5);
            vec2 d = p - vec2(cx, cy + k * period);
            d.y /= stretch;
            float q = dot(d, d) / (reach * reach);
            if (q < 1.0) { float u = 1.0 - q; F += u * u * u; }
        }
    }
    return F;
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    vec2 uv = px / size;
    float F = wax(w, t);
    float e = 1.5;
    vec2 grad = vec2(wax(w + vec2(e, 0.0), t) - wax(w - vec2(e, 0.0), t), wax(w + vec2(0.0, e), t) - wax(w - vec2(0.0, e), t)) / (2.0 * e);
    float thr = 0.33;
    float aa = max(length(grad), 0.0005) * 1.2;
    float inside = smoothstep(thr - aa, thr + aa, F);
    // The bulb is below: light grows toward the bottom of the card.
    float bulb = 0.62 + 0.7 * pow(uv.y, 1.6);
    vec3 liquid = themed(0.13, 1.3, 0.25) * bulb;
    // The liquid glows around the wax, light scattered by the warm wax.
    liquid += themed(0.0, 1.2, 0.35) * smoothstep(0.05, thr, F) * 0.22 * bulb;
    // The wax's surface, from the field's slope: flat in the middle, turning away at the rim.
    vec3 n = normalize(vec3(-grad * 70.0, 1.0));
    float rim = smoothstep(0.55, 0.97, length(n.xy));
    // Wax is dense and lit through from below: brightest on its underside, a deeper colour at the rim,
    // where you look through more of the liquid's colour.
    vec3 waxCol = themed(-0.03, 1.7, 0.58) * (0.85 + 0.4 * smoothstep(-0.6, 0.9, n.y)) * bulb;
    // Faint swirls inside the wax, where it's a little thicker or thinner.
    waxCol *= 0.92 + 0.12 * fbm3(w / 35.0 + t * 0.05);
    waxCol = mix(waxCol, themed(-0.06, 1.6, 0.38) * bulb, rim * 0.55);
    vec3 col = mix(liquid, waxCol, inside);
    // Reflections of the room on the glass: two long vertical streaks.
    col += vec3(1.0) * (exp(-pow((uv.x - 0.16) / 0.025, 2.0)) * 0.09 + exp(-pow((uv.x - 0.87) / 0.05, 2.0)) * 0.04);
    return laid(col, 0.45);
}
