// Cymatics: sand on a metal plate driven by a speaker underneath (Chladni's experiment). At each
// resonant frequency the plate vibrates in a standing wave; the sand is bounced off everywhere it
// moves and comes to rest along the nodal lines, where the plate stays still. The drive sweeps from
// one resonance to the next, so the sand dances loose and gathers into the next pattern. Grains still
// jitter wherever the plate is moving. The plate is brushed dark metal under a soft light.

// The plate's shape at a mode: the standing waves of a free square plate.
float mode(vec2 x, float n, float m, float sgn) {
    return cos(n * PI * x.x) * cos(m * PI * x.y) + sgn * cos(m * PI * x.x) * cos(n * PI * x.y);
}
vec3 modeAt(float i) {
    i = mod(i, 8.0);
    return i < 1.0 ? vec3(3.0, 7.0, -1.0) : i < 2.0 ? vec3(4.0, 9.0, 1.0) : i < 3.0 ? vec3(5.0, 8.0, -1.0)
         : i < 4.0 ? vec3(2.0, 7.0, 1.0) : i < 5.0 ? vec3(6.0, 9.0, -1.0) : i < 6.0 ? vec3(3.0, 8.0, 1.0)
         : i < 7.0 ? vec3(5.0, 11.0, -1.0) : vec3(7.0, 10.0, 1.0);
}

// How much the plate moves at x (0 at the nodal lines), and how settled the sand is.
vec2 plate(vec2 x, float t) {
    float cycle = t / 9.0;
    float i = floor(cycle), s = fract(cycle);
    vec3 a = modeAt(i), b = modeAt(i + 1.0);
    float k = smoothstep(0.72, 1.0, s);
    float u = mix(mode(x, a.x, a.y, a.z), mode(x, b.x, b.y, b.z), k) * 0.5;
    float settled = 1.0 - sin(PI * k);
    return vec2(u, settled);
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    float side = 520.0;
    vec2 x = w / side;
    vec2 pl = plate(x, t);
    float u = pl.x;
    // Sand gathers where the plate is still: a narrow ridge when settled, looser while it's moving.
    float width = mix(0.18, 0.07, pl.y);
    float sand = exp(-u * u / (width * width));
    float shade = exp(-pow(plate(x + vec2(1.6, 2.2) / side, t).x / width, 2.0));

    // The plate: brushed metal, its streaks running one way.
    vec2 uv = px / size;
    float brushed = 0.85 + 0.15 * gnoise(vec2(w.x / 300.0, w.y / 1.6));
    vec3 metal = themed(0.0, 0.18, 0.075) * brushed * (0.8 + 0.4 * smoothstep(1.2, 0.0, length(uv - vec2(0.3, 0.2))));
    // A shadow where the ridge of sand stands up from the plate.
    metal *= 1.0 - 0.45 * smoothstep(0.2, 0.9, shade) * (1.0 - smoothstep(0.2, 0.9, sand));

    // Grains on a fine grid: more of them where the sand is thick, jittering where the plate moves.
    // Two staggered grids of grains, each grain anywhere in its cell, so no grid shows.
    float grain = 0.0;
    vec2 d = vec2(0.0);
    vec3 h = vec3(0.0);
    float r = 1.0;
    for (int layer = 0; layer < 2; layer++) {
        float cell = 2.3;
        vec2 gp = (w + float(layer) * vec2(1.13, 0.71)) / cell, id = floor(gp);
        vec3 hh = hash32(id + float(layer) * 31.0);
        float shake = abs(u) * 1.4 * (0.4 + 0.6 * pl.y);
        vec2 jit = (hash22(id + floor(t * 24.0) + float(layer)) - 0.5) * shake;
        vec2 dd = (fract(gp) - 0.15 - 0.7 * hash22(id + 5.0 + float(layer))) * cell - jit;
        float rr = 0.5 + 0.5 * hh.z;
        float g = smoothstep(rr + 0.35, rr - 0.35, length(dd)) * step(hh.x, sand * 0.85 + 0.015);
        if (g > grain) { grain = g; d = dd; h = hh; r = rr; }
    }
    // Each grain is lit from the top left.
    float lit = 0.75 + 0.5 * clamp(-(d.x + d.y) / max(r, 0.3), -1.0, 1.0) * 0.5;
    vec3 sandCol = themed(0.06, 0.4, 0.84) * (0.8 + 0.3 * h.y) * lit;
    // Where the sand piles up it reads as a soft body as well as grains.
    vec3 col = mix(metal, themed(0.06, 0.35, 0.66), smoothstep(0.3, 1.0, sand) * 0.65);
    col = mix(col, sandCol, grain);
    return laid(col, 0.3);
}
