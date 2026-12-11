// Night sky: three layers of stars at different depths (the far ones move slower when the sky
// drifts), a faint band of the galaxy in the card's colour, and a few stars that scintillate.

// One layer of stars on a grid of `cell` pixels; `chance` of a star in each cell.
vec3 starLayer(vec2 p, float cell, float chance, float seed, float sizeMul, float t) {
    vec2 g = p / cell;
    vec2 id = floor(g), f = fract(g);
    vec3 light = vec3(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec2 cid = id + o + seed;
            vec3 h = hash32(cid);
            if (h.x > chance) continue;
            vec2 at = o + 0.1 + 0.8 * hash22(cid * 1.37 + 4.1);
            vec2 d = (f - at) * cell;
            float r2 = dot(d, d);
            if (r2 > 90.0) continue;
            float radius = (0.6 + 1.15 * pow(h.y, 2.4)) * sizeMul;
            float bright = 0.35 + 0.62 * h.z;
            // Real stars range from blue-white to orange; a few lean to the card's hue.
            float kind = hash12(cid * 2.11 + 0.7);
            vec3 hue = kind < 0.55 ? vec3(1.0) : kind < 0.72 ? vec3(0.78, 0.86, 1.0)
                     : kind < 0.86 ? vec3(1.0, 0.92, 0.78) : themed(0.0, 0.7, 0.82);
            // Scintillation: the air makes about one star in seven shimmer.
            float tw = 1.0;
            if (hash12(cid + 9.3) < 0.14) {
                float s = hash12(cid + 3.9);
                float wave = sin(t * (1.1 + 1.7 * s) + s * TAU) * 0.5 + 0.5;
                tw = mix(0.25, 1.35, wave * wave);
            }
            float core = exp(-r2 / (radius * radius));
            float halo = 0.06 * exp(-r2 / (radius * radius * 10.0)) * smoothstep(0.6, 1.0, h.y);
            light += hue * bright * tw * (1.5 * core + halo);
        }
    }
    return light;
}

// The rare bright star that flares now and then, with four soft diffraction spikes.
vec3 flares(vec2 p, float t) {
    float cell = 150.0;
    vec2 id = floor(p / cell);
    vec3 h = hash32(id + 31.7);
    if (h.x > 0.35) return vec3(0.0);
    vec2 at = (id + 0.25 + 0.5 * hash22(id + 5.5)) * cell;
    vec2 d = p - at;
    float cycle = 6.5 + 5.0 * h.y;
    float s = fract(t / cycle + h.z);
    float flash = smoothstep(0.0, 0.18, s) * smoothstep(0.45, 0.18, s);
    float spikes = exp(-abs(d.x) * 1.1) * exp(-abs(d.y) * 0.22) + exp(-abs(d.y) * 1.1) * exp(-abs(d.x) * 0.22);
    float core = exp(-dot(d, d) / 2.2);
    return mix(vec3(1.0), themed(0.0, 0.5, 0.85), 0.3) * flash * (core * 1.2 + spikes * 0.55);
}

vec4 paint(vec2 px) {
    float t = phase;
    vec3 light = starLayer(world(px, 0.45), 30.0, 0.32, 11.0, 0.75, t) * 0.75
               + starLayer(world(px, 0.7), 48.0, 0.42, 23.0, 0.95, t)
               + starLayer(world(px, 1.0), 74.0, 0.48, 37.0, 1.15, t)
               + flares(world(px, 1.0), t);
    // The galaxy's band: a faint haze with darker lanes of dust, deep behind everything.
    vec2 b = world(px, 0.3) / 420.0;
    float band = exp(-pow((b.x * 0.55 + b.y * 0.85 - 0.9 + 0.35 * fbm3(b * 0.7)) * 2.2, 2.0));
    float haze = band * (0.55 + 0.45 * fbm(b * 2.3)) * smoothstep(-0.3, 0.4, fbm3(b * 4.0 + 3.0));
    vec3 neb = themed(0.0, 0.9, 0.42) * haze * 0.10 + themed(0.06, 0.8, 0.5) * haze * haze * 0.05;
    // Light added on top of the card. At full strength a bright star is fully white.
    return glow(light * 0.8 * strength + neb * (0.4 + 0.6 * strength));
}
