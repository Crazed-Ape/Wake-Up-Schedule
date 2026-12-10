// Lava: a slow, thick flow. Plates of cooled crust ride on molten rock and glow along their cracks;
// where it's hottest the crust melts away, and bubbles swell, stretch thin and pop.
// Hot is the card's colour pushed toward white; cooling is the card's colour sinking to black.

// Temperature 0 (cold crust) to 1 (white hot) as colour.
vec3 heatColor(float T) {
    T = clamp(T, 0.0, 1.0);
    vec3 c = mix(themed(-0.03, 0.6, 0.014), themed(-0.035, 1.5, 0.15), smoothstep(0.02, 0.3, T));
    c = mix(c, themed(-0.01, 1.6, 0.4), smoothstep(0.22, 0.55, T));
    c = mix(c, themed(0.045, 1.6, 0.6), smoothstep(0.5, 0.82, T));
    c = mix(c, themed(0.08, 1.2, 0.88), smoothstep(0.8, 1.05, T));
    return c;
}

// Distance to the nearest crack between crust plates (cells of a jittered grid) and the cell's id.
vec3 plates(vec2 p) {
    vec2 id = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    vec2 best = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec2 at = o + 0.15 + 0.7 * hash22(id + o);
            float d = length(f - at);
            if (d < d1) { d2 = d1; d1 = d; best = id + o; }
            else if (d < d2) { d2 = d; }
        }
    }
    return vec3(d2 - d1, best);
}

// Bubbles on a grid of cells, carried by the flow. Each swells over a few seconds, then pops.
// Returns: x the extra heat, y the shading (dome shadow), z the glint.
vec3 bubbles(vec2 w, float t, float molten) {
    float cell = 64.0;
    vec2 g = w / cell, id = floor(g), f = fract(g);
    vec3 acc = vec3(0.0, 0.0, 0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec3 h = hash32(id + o + 17.0);
            if (h.x > 0.55) continue;
            vec2 at = o + 0.3 + 0.4 * hash22(id + o + 3.0);
            vec2 d = (f - at) * cell;
            float period = 4.0 + 6.0 * h.y;
            float s = fract(t / period + h.z);
            float big = (7.0 + 11.0 * h.x / 0.55);
            if (s < 0.86) {
                // Swelling: a dome whose skin thins (and glows hotter) as it grows.
                float grow = smoothstep(0.0, 0.86, s);
                float R = big * pow(grow, 0.7);
                float r = length(d) / max(R, 0.001);
                if (r < 1.25) {
                    float dome = sqrt(max(0.0, 1.0 - r * r));
                    float skin = smoothstep(1.0, 0.0, r) * grow;
                    float rim = smoothstep(0.75, 1.0, r) * smoothstep(1.25, 1.0, r);
                    acc.x += (0.28 * skin * dome) * molten;
                    acc.y += rim * 0.55 * grow * molten;
                    vec2 gl = d / max(R, 0.001) - vec2(-0.32, -0.38);
                    acc.z += exp(-dot(gl, gl) * 30.0) * grow * molten;
                }
            } else {
                // Popping: a bright ring runs outward and fades, leaving a hot spot.
                float k = (s - 0.86) / 0.14;
                float R = big * (1.0 + 1.1 * k);
                float ring = exp(-pow((length(d) - R) / (1.2 + 2.0 * k), 2.0)) * (1.0 - k);
                acc.x += (ring * 0.45 + 0.25 * (1.0 - k) * exp(-dot(d, d) / (big * big))) * molten;
            }
        }
    }
    return acc;
}

vec4 paint(vec2 px) {
    float t = phase;
    float slow = t * 0.22;
    vec2 w = world(px, 1.0);
    vec2 p = w / 260.0;
    // Convection: a slow, folding domain warp, so the hot rivers creep and stretch like a thick fluid.
    vec2 q = vec2(fbm3(p + vec2(0.0, slow * 0.5)), fbm3(p + vec2(3.1, 7.4) - vec2(slow * 0.4, 0.0)));
    float heat = 0.5 + 0.55 * fbm(p * 1.1 + 1.5 * q + vec2(slow * 0.15, -slow * 0.1));
    // Crust: plates in coordinates bent by the same flow, so they shear and drift on the melt.
    // Each plate is a little hotter or cooler than the next, so the shore follows their edges.
    vec3 pl = plates(w / 50.0 + 1.3 * q + vec2(0.0, slow * 0.3));
    float crack = pl.x;
    float level = heat + 0.12 * (hash12(pl.yz) - 0.5);
    float crusted = smoothstep(0.545, 0.505, level);

    // The melt: ropy folds dragged along by the flow, and dark skins of half-cooled lava floating on it.
    vec2 fp = w / 24.0 + 3.0 * q;
    float folds = gnoise(vec2(fp.x * 0.55, fp.y * 1.7 - slow * 2.0) + 1.6 * vec2(gnoise(fp * 0.25), gnoise(fp * 0.25 + 5.0)));
    float skin = smoothstep(0.05, 0.4, fbm3(w / 40.0 + 2.2 * q + slow * 0.5)) * smoothstep(0.66, 0.5, heat);
    // Bright veins where the melt is sheared thin and hot.
    float vein = pow(1.0 - abs(gnoise(fp * 0.7 + 3.0 * q)), 10.0);
    float moltenT = 0.42 + 0.5 * smoothstep(0.52, 0.85, heat) + 0.16 * folds + 0.22 * vein - 0.32 * skin;

    // Crust: dark, rough basalt. It glows dull red near the shore, where it's thin, and along its cracks.
    float rock = fbm3(w / 6.5 + pl.yz * 7.0);
    float shore = smoothstep(0.39, 0.53, level);
    float crustT = 0.035 + 0.035 * rock + 0.16 * shore * shore;
    float seam = smoothstep(0.035 + 0.04 * shore, 0.0, crack);
    crustT += (0.5 * seam + 0.22 * exp(-crack * 16.0)) * (0.35 + 0.9 * heat);
    // Where crust meets melt, the plate's edge curls up dark.
    float lip = smoothstep(0.03, 0.0, abs(level - 0.525));

    float T = mix(moltenT, crustT, crusted) - 0.2 * lip;
    vec3 b = bubbles(w + 18.0 * q, t * 0.8, smoothstep(0.55, 0.72, heat) * (1.0 - crusted) * (1.0 - skin));
    T += b.x;

    vec3 col = heatColor(T);
    col *= 1.0 - 0.6 * b.y;
    // Rocky relief catches a little light on the crust.
    col += themed(0.0, 0.3, 0.5) * 0.045 * crusted * clamp(rock * 1.5, 0.0, 1.0);
    // Glow from the melt spilling onto the crust beside it (a cheap bloom).
    col += heatColor(0.7) * 0.12 * shore * crusted;
    col += vec3(1.0, 0.95, 0.9) * b.z * 0.5;

    return laid(col, 0.3);
}
