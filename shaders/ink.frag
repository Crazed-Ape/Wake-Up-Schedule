// Ink in water: two inks dropped into a dark tank, billowing and curling. The water carries them
// in eddies that fold the clouds into thin, bright tendrils; thick ink swallows the light, while
// the thin wisps at its edges scatter it and glow.

// How much ink there is at p: clouds advected through a few rounds of eddies.
float inkCloud(vec2 p, float t, float seed, out float wisp) {
    vec2 q = p;
    // Each round moves the point along a slowly changing swirl, the way eddies stir dye.
    for (int i = 0; i < 4; i++) {
        float k = float(i) + 1.0;
        q += 0.32 / k * vec2(gnoise(q * 1.6 * k + vec2(seed, t * 0.07 * k)),
                             gnoise(q * 1.6 * k + vec2(t * 0.06 * k, seed + 4.0)));
    }
    float body = fbm(q * 1.1 + seed);
    // Ridged noise: long thin filaments where the flow stretched the ink.
    float ridge = 1.0 - abs(gnoise(q * 3.2 + seed * 1.3));
    wisp = pow(ridge, 6.0) * smoothstep(-0.35, 0.15, body);
    return smoothstep(0.02, 0.6, body);
}

vec4 paint(vec2 px) {
    float t = phase * 0.9;
    vec2 w = world(px, 1.0);
    vec2 p = w / 260.0;
    float wa, wb;
    // Ink sinks: the clouds slide slowly down through the water as they spread.
    float a = inkCloud(p + vec2(0.0, -0.025 * t), t, 1.0, wa);
    float b = inkCloud(p * 0.85 + vec2(3.7, -0.02 * t + 1.9), t, 7.0, wb);
    vec3 inkA = themed(0.0, 1.0, 0.5);
    vec3 inkB = themed(0.45, 0.95, 0.55);
    vec3 water = themed(0.0, 0.55, 0.035);
    // Scattering: thin ink glows (it scatters light toward us); thick ink is deep and saturated.
    vec3 col = water;
    col = mix(col, inkA * 0.35, a * 0.85);
    col += inkA * 1.4 * a * (1.0 - a) + inkA * wa * 0.9;
    col = mix(col, inkB * 0.3, b * 0.6 * (1.0 - 0.5 * a));
    col += inkB * 1.2 * b * (1.0 - b) * (1.0 - 0.6 * a) + inkB * wb * 0.7;
    // Where the two inks meet, they mix into a third colour at the boundary.
    col += themed(0.2, 1.0, 0.6) * a * b * 0.5;
    // Light falls from above and fades with depth.
    float depth = 0.65 + 0.35 * smoothstep(1.0, 0.0, px.y / size.y);
    col *= depth;
    return laid(col, 0.3);
}
