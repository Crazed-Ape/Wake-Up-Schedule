// Agate: thin slices of banded agate, dyed and lit from behind like a slab in a window. Agate
// grew inside hollows in rock, laying down silica one band at a time from the wall inward, so its
// bands follow the outline of the hollow: broad milky bands, glassy translucent ones, and fine
// laminae within each, with sharp zigzag bends. Where the hollow wasn't filled, a cavity of tiny
// quartz crystals (druzy) remains in the middle. The light behind the slab drifts slowly, so the
// glow moves through the translucent bands and the crystals glint.

// Nodules: the cells of a bent grid, each one hollow filled by bands. Returns the distance to the
// cell's border (how far in from the hollow's wall), the cell's id and the distance from its centre.
vec4 nodule(vec2 p) {
    vec2 id = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    vec2 best = vec2(0.0), bestAt = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec2 at = o + 0.5 + 0.42 * (hash22(id + o + 4.0) - 0.5) * 2.0;
            float d = length(f - at);
            if (d < d1) { d2 = d1; d1 = d; best = id + o; bestAt = at; }
            else if (d < d2) { d2 = d; }
        }
    }
    return vec4(d2 - d1, best, d1);
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    // Bend the hollows so they look grown in rock, not cut on a grid.
    vec2 bendv = vec2(fbm3(w / 240.0), fbm3(w / 240.0 + 5.2));
    vec2 p = w / 440.0 + 0.3 * bendv;
    vec4 n = nodule(p);
    vec3 h = hash32(n.yz);
    float inward = n.x * 440.0;                  // pixels in from the wall
    // Fortification: the bands' sharp zigzags, and the slow wobble of their widths.
    float zig = 5.0 * abs(gnoise(w / 34.0 + h.xy * 9.0)) + 3.0 * gnoise(w / 11.0);
    float depth = inward + zig;
    float bandW = 10.0 + 6.0 * h.x;
    float b = depth / bandW + 1.5 * fbm3(w / 160.0 + h.yz * 7.0);
    float band = floor(b), within = fract(b);
    vec3 bh = hash32(vec2(band, h.z * 31.0));
    // Each band is milky (opaque, pale) or glassy (clear, deep), and is laid down in fine laminae.
    float milky = step(0.55, bh.x);
    float lam = 0.5 + 0.5 * sin(depth * (0.7 + 0.5 * bh.y) + 3.0 * bh.z);
    float edge = smoothstep(0.0, 0.08, within) * smoothstep(1.0, 0.9, within);
    // The light behind the slab drifts; translucent bands glow where it shines through.
    vec2 uv = px / size - 0.5;
    vec2 lamp = vec2(0.32 * sin(t * 0.13), 0.3 * cos(t * 0.11 + 0.7));
    float backlight = 0.45 + 0.75 * exp(-dot(uv - lamp, uv - lamp) * 3.0);
    // Dyed: the stone's own colour is the card's, a shade lighter or deeper band to band.
    float shade = 0.18 + 0.32 * bh.y;
    vec3 glassy = themed(0.04 * (bh.z - 0.5), 1.0, shade * 0.75) * (0.7 + 0.5 * lam);
    vec3 milk = mix(themed(0.0, 0.7, 0.66), vec3(0.88, 0.9, 0.94), 0.15) * (0.8 + 0.2 * lam);
    vec3 col = mix(glassy * backlight * 1.35, milk * (0.35 + 0.45 * backlight), milky * 0.85);
    // The thin white line where each band starts, from a pause in growth.
    col += vec3(0.8, 0.85, 0.95) * (1.0 - edge) * 0.12 * backlight;
    // The rind: a thin, darker skin of rock against the hollow's wall.
    float rind = smoothstep(14.0, 4.0, inward);
    col = mix(col, themed(0.0, 0.3, 0.06), rind);
    col *= smoothstep(0.0, 3.0, inward) * 0.85 + 0.15;
    // The druzy cavity in the middle of some hollows: tiny quartz crystals, each a pyramid of
    // facets, glinting as the light moves behind them.
    float hollow = 150.0 + 110.0 * h.y;
    float core = smoothstep(hollow, hollow + 5.0, depth) * step(0.4, h.x);
    if (core > 0.0) {
        vec2 q = w / 11.0, ci = floor(q), cf = fract(q);
        float c1 = 8.0;
        vec2 apex = vec2(0.0), cid = vec2(0.0);
        for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
                vec2 o = vec2(float(i), float(j));
                vec2 at = o + hash22(ci + o + 13.0);
                float d = length(cf - at);
                if (d < c1) { c1 = d; apex = at - cf; cid = ci + o; }
            }
        }
        // Each crystal's tip points up out of the slab; its faces lean away from the tip.
        vec3 nrm = normalize(vec3(-apex * 1.6, 1.0));
        vec3 L = normalize(vec3(lamp * 2.2 - uv, 0.7));
        float lit = max(dot(nrm, L), 0.0);
        float glint = pow(max(dot(reflect(-L, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 30.0);
        float k = hash12(cid);
        vec3 druzy = themed(0.03 * (k - 0.5), 0.55, 0.12 + 0.2 * lit) * (0.5 + 0.8 * backlight);
        druzy += vec3(0.92, 0.96, 1.0) * glint * 1.2;
        druzy *= smoothstep(0.0, 0.12, c1) * 0.4 + 0.6;
        col = mix(col, druzy, core);
    }
    return laid(col * 0.85, 0.25);
}
