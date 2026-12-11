// Rain on a window at night. Behind the glass, out of focus, a city's lights blur into soft discs:
// street lamps, windows, signs and cars, some in the card's colour. On the glass, in focus, rain:
// small drops that bead up and slowly dry, and big ones that hold, then slip down in jerks and leave a
// trail of droplets behind. Each drop is a tiny lens, so it shows a small, upside-down, sharper view of
// the lights behind it, with a dark rim and a glint.

// One layer of blurred lights on a grid of `cell` pixels; `blur` widens each light into its disc.
// A disc stays under a cell wide, so the cells around a pixel hold every disc that can reach it.
vec3 lights(vec2 p, float cell, float seed, float blur, float t) {
    vec2 id = floor(p / cell), f = fract(p / cell);
    vec3 sum = vec3(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec3 h = hash32(id + o + seed);
            if (h.x > 0.42) continue;
            vec2 at = (o + 0.1 + 0.8 * hash22(id + o + seed + 7.0)) * cell;
            float r = (0.2 + 0.45 * h.y * h.y) * cell * blur;
            float d = length(f * cell - at);
            // A defocused light is a disc, a little brighter at its rim, with a soft edge, and the
            // brightest ones bloom a little past it.
            float disc = smoothstep(r, r - 2.5 - 0.1 * r, d) * (0.7 + 0.3 * smoothstep(r * 0.4, r, d));
            disc += 0.25 * h.z * h.z * exp(-max(d - r, 0.0) / (0.25 * r + 2.0)) * step(r - 1.0, d);
            float pick = hash12(id + o + seed + 4.4);
            vec3 c = pick < 0.35 ? themed(0.0, 1.1, 0.6)
                   : pick < 0.6 ? vec3(1.0, 0.68, 0.3)      // sodium street lamps
                   : pick < 0.78 ? vec3(0.95, 0.93, 0.88)   // white lights
                   : pick < 0.9 ? vec3(1.0, 0.25, 0.2)      // tail lights
                   : themed(0.3, 1.0, 0.6);
            float flick = 0.85 + 0.15 * sin(t * (0.6 + h.z * 2.0) + h.x * 50.0);
            sum += c * disc * (0.12 + 0.88 * h.z * h.z) * flick;
        }
    }
    return sum;
}

// The city behind the glass; `blur` 1 is the out-of-focus view, smaller is sharper (through a drop).
vec3 city(vec2 p, float blur, float t) {
    vec3 c = themed(0.02, 0.6, 0.03) + themed(0.0, 0.8, 0.12) * smoothstep(-0.3, 1.2, gnoise(p / 500.0)) * 0.35;
    c += lights(p, 64.0, 1.0, blur, t) * 0.5;
    c += lights(p, 41.0, 17.0, blur, t) * 0.32;
    return c;
}

// A drop at `center` with radius `r`: if `p` is inside, returns its lens offset (xy), its rim (z) and 1 (w).
vec4 drop(vec2 p, vec2 center, float r) {
    vec2 d = (p - center) / r;
    d.y *= d.y > 0.0 ? 0.85 : 1.15;            // weighed down: rounder below, narrower above
    float l = length(d);
    if (l > 1.0) return vec4(0.0);
    return vec4(d, smoothstep(0.55, 1.0, l), 1.0);
}

// Where a big drop's path is across the glass at height `y`: its column, wandering a little side to side.
float lane(float c, vec3 h, float y, float colW) {
    return (c + 0.5) * colW + (h.z - 0.5) * 20.0 + 7.0 * sin(y / 47.0 + h.x * 20.0) + 4.0 * sin(y / 19.0 + h.z * 9.0);
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 g = world(px, 1.0);                   // the glass
    vec2 back = world(px, 0.35);               // the city, far away, drifts slower
    vec4 hit = vec4(0.0);
    float r = 0.0;
    float clear = 0.0;

    // Big drops, one to a column: each waits, then slips down in a jerk, wandering a little side to side.
    float colW = 58.0;
    float ci = floor(g.x / colW);
    for (int k = -1; k <= 1; k++) {
        float c = ci + float(k);
        vec3 h = hash32(vec2(c, 3.3));
        float period = 760.0;
        float s = t * (0.18 + 0.25 * h.x) + h.y * 9.0;
        float y = (floor(s) + pow(fract(s), 5.0)) * (110.0 + 90.0 * h.z) + h.y * period;
        y = mod(y, period);
        float gy = g.y - y;
        gy = mod(gy + period * 0.5, period) - period * 0.5;
        float cy = g.y - gy;
        vec2 center = vec2(lane(c, h, cy, colW), cy);
        float br = 11.0 + 9.0 * h.x;
        // The path it has wiped clear of mist, narrowing and misting over again further up.
        if (gy < 0.0 && gy > -320.0) {
            float age = -gy / 320.0;
            float wide = br * (0.75 - 0.35 * age);
            clear = max(clear, smoothstep(wide, wide * 0.55, abs(g.x - lane(c, h, g.y, colW))) * (1.0 - age * age));
        }
        vec4 d = drop(g, center, br);
        if (d.w > 0.0) { hit = d; r = br; }
        // Its trail: droplets left behind on the path it took, smaller and fewer further up.
        if (gy < 0.0 && gy > -260.0) {
            float sp = 11.0 + 6.0 * h.y;
            float slot = floor(gy / sp);
            float keep = hash12(vec2(c, slot + floor(s) * 7.0));
            float age = -gy / 260.0;
            if (keep > 0.25 + 0.5 * age) {
                float ty = (slot + 0.5) * sp + cy;
                vec2 dc = vec2(lane(c, h, ty, colW), ty);
                float dr = (1.2 + 2.2 * hash12(vec2(slot, c))) * (1.0 - 0.6 * age);
                vec4 dd = drop(g, dc, dr);
                if (dd.w > 0.0) { hit = dd; r = dr; }
            }
        }
    }

    // Small drops beaded all over the glass, each growing and drying on its own slow cycle.
    if (hit.w == 0.0) {
        float cell = 17.0;
        vec2 id = floor(g / cell);
        for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
                vec2 cid = id + vec2(float(i), float(j));
                vec3 h = hash32(cid + 61.0);
                if (h.x > 0.75) continue;
                float life = sin(t * (0.08 + 0.12 * h.y) + h.z * TAU) * 0.5 + 0.5;
                float sr = (1.4 + 4.6 * h.x * h.x) * smoothstep(0.1, 0.5, life);
                if (sr < 0.6) continue;
                vec4 d = drop(g, (cid + 0.15 + 0.7 * hash22(cid + 5.0)) * cell, sr);
                if (d.w > 0.0) { hit = d; r = sr; }
            }
        }
    }

    vec3 col;
    if (hit.w > 0.0) {
        // Through a drop: a wide, upside-down, sharper view of what's behind it, gathered into a small
        // space so it looks brighter. Its upper rim is dark (light bounces away there); its lower rim
        // catches the light from above, and a glint sits near the top.
        vec3 seen = city(back - hit.xy * r * 12.0, 0.4, t) * 1.6 + themed(0.0, 0.5, 0.08);
        float upperRim = hit.z * smoothstep(0.2, -0.6, hit.y);
        float lowerRim = hit.z * smoothstep(0.1, 0.8, hit.y);
        col = seen * (1.0 - 0.8 * upperRim) * (1.0 - 0.6 * pow(hit.z, 4.0)) + themed(0.0, 0.4, 0.34) * lowerRim * 0.55;
        vec2 gl = hit.xy - vec2(-0.3, -0.5);
        col += vec3(1.0) * 0.75 * exp(-dot(gl, gl) * 30.0);
    } else {
        col = city(back, 1.0, t);
        // Where a drop has wiped the glass, the lights behind are a little sharper.
        if (clear > 0.01) col = mix(col, city(back, 0.8, t), clear);
        // Mist on the glass between the drops: it lifts the dark and dulls the lights, patchy, and is
        // wiped clear where a big drop has run.
        float mist = (0.55 + 0.45 * smoothstep(-0.4, 0.6, fbm3(g / 140.0))) * (1.0 - clear);
        col = mix(col, col * 0.7 + themed(0.0, 0.25, 0.13) * 0.35, mist * 0.6);
        col += themed(0.0, 0.2, 0.5) * 0.02 * mist * (0.5 + 0.5 * gnoise(g / 5.0));
    }
    return laid(col, 0.3);
}
