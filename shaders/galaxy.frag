// Galaxy goo: thick, glossy goo packed with holographic glitter, slowly oozing and folding over
// itself. Nebula colours glow where it's thick; dark lanes run through it like dust lanes in a
// galaxy. The glitter rides along with the goo, and each flake flashes as it tilts toward the light.

// One sheet of glitter on a grid of `cell` pixels. `twist` turns the flakes as the goo moves.
vec3 glitter(vec2 gp, float cell, float chance, float rMin, float rMax, float t, float twist, float seed) {
    vec2 id = floor(gp / cell), f = fract(gp / cell);
    vec3 h = hash32(id + seed);
    if (h.x > chance) return vec3(0.0);
    vec2 at = 0.32 + 0.36 * hash22(id * 1.31 + seed);
    float d = length((f - at) * cell);
    float r = mix(rMin, rMax, h.y);
    float disc = smoothstep(r + 0.75, r - 0.35, d);
    if (disc <= 0.0) return vec3(0.0);
    // A flat flake catches the light only when it faces just right: mostly a dull glint, then a flash.
    float angle = h.z * TAU + t * (0.5 + 1.6 * h.y) + twist * (1.0 + 2.0 * h.z);
    float facing = 0.5 + 0.5 * cos(angle);
    float flash = 0.16 + 0.5 * facing * facing + 2.2 * pow(facing, 18.0);
    // Holographic flakes split the light into a rainbow that shifts as they tilt; some are silver.
    float kind = hash12(id * 2.7 + seed);
    vec3 col = kind < 0.28 ? vec3(1.0, 0.97, 0.92)
             : colorize(hsl2rgb(fract(h.z * 1.7 + 0.12 * facing + seed * 0.1), 0.95, 0.6), 0.22);
    return col * disc * flash;
}

// A few hero flakes flare up with four soft spikes, like the brightest specks in the photo.
vec3 sparkles(vec2 gp, float t) {
    float cell = 64.0;
    vec2 id = floor(gp / cell);
    vec3 h = hash32(id + 71.0);
    if (h.x > 0.42) return vec3(0.0);
    vec2 at = (id + 0.3 + 0.4 * hash22(id + 13.0)) * cell;
    vec2 d = gp - at;
    float s = fract(t / (3.0 + 4.0 * h.y) + h.z);
    float flash = smoothstep(0.0, 0.12, s) * smoothstep(0.38, 0.12, s);
    float spikes = exp(-abs(d.x) * 1.2) * exp(-abs(d.y) * 0.28) + exp(-abs(d.y) * 1.2) * exp(-abs(d.x) * 0.28);
    float core = exp(-dot(d, d) / 1.6);
    vec3 col = mix(vec3(1.0), hsl2rgb(h.z, 0.9, 0.7), 0.35);
    return col * flash * (core * 1.4 + spikes * 0.7);
}

vec4 paint(vec2 px) {
    float t = phase;
    float slow = t * 0.55;
    vec2 w = world(px, 1.0);
    vec2 p = w / 240.0;
    // Viscous flow: two layers of domain warping, each drifting on its own, fold the goo over itself.
    vec2 q = vec2(fbm3(p + vec2(0.11, 0.07) * slow), fbm3(p + vec2(5.2, 1.3) + vec2(-0.08, 0.10) * slow));
    vec2 r = vec2(fbm(p + 2.0 * q + vec2(1.7, 9.2) + 0.09 * slow), fbm(p + 2.0 * q + vec2(8.3, 2.8) - 0.07 * slow));
    float h = fbm(p + 2.3 * r);

    float thick = smoothstep(-0.4, 0.5, h);
    // Dark lanes: ribbons along one contour of the goo, so they curl and stretch with it.
    float lane = 1.0 - smoothstep(0.03, 0.15, abs(h + 0.04 + 0.1 * q.x));

    // The goo glows from within where it's thick, in nebula colours around the card's hue.
    float neb = smoothstep(-0.1, 0.75, h);
    vec3 body = themed(0.0, 0.8, 0.02);
    body += themed(0.0, 1.25, 0.3) * neb * 0.55;
    body += themed(0.13, 1.15, 0.36) * smoothstep(0.1, 0.7, r.x + 0.25) * neb * 0.4;
    body += themed(-0.12, 1.1, 0.32) * smoothstep(0.1, 0.7, 0.25 - r.y) * neb * 0.3;
    body *= 1.0 - 0.85 * lane;

    // The glitter is carried by the flow, so it streams and swirls with the goo. The carrying
    // field is the smooth one (q), so flakes travel without being smeared into streaks.
    vec2 gp = w + q * 80.0 + r * 14.0;
    float twist = 5.0 * (r.x + r.y);
    float dens = (1.0 - 0.92 * lane) * mix(0.45, 1.0, thick);
    vec3 sparkle = glitter(gp, 3.4, 0.6 * dens, 0.35, 0.8, t, twist, 1.0)
                 + glitter(gp + 1.7, 7.5, 0.55 * dens, 0.7, 1.45, t * 0.8, twist, 2.0) * 0.9
                 + glitter(gp * 0.92 + 40.0, 15.0, 0.4 * dens, 1.0, 1.9, t * 0.6, twist, 3.0) * 0.8
                 + sparkles(gp, t) * dens;

    // A wet sheen across the goo's surface, from its slope.
    vec3 n = normalize(vec3(-dFdx(h) * 70.0, -dFdy(h) * 70.0, 1.0));
    vec3 halfway = normalize(vec3(-0.35, -0.45, 1.0));
    float sheen = pow(max(dot(n, halfway), 0.0), 70.0) * 0.35 + pow(max(dot(n, halfway), 0.0), 8.0) * 0.04;

    vec4 goo = laid(body, 0.55);
    vec3 added = sparkle * mix(0.2, 1.25, rise()) + vec3(sheen) * mix(0.3, 1.0, strength) * themed(0.0, 0.3, 0.9);
    return vec4(goo.rgb + added / goo.a, goo.a);
}
