// Liquid crystal under a polarising microscope (a "schlieren" texture). The rod-shaped molecules of a
// nematic liquid crystal line up with their neighbours, but the direction they point drifts across
// the slide and twists around point defects. Between crossed polarisers, light gets through only
// where the molecules lie at an angle to both polarisers, so dark brushes sweep out from each defect;
// everywhere else the crystal splits the light into interference colours set by its thickness
// (the Michel-Levy colours). The defects wander, the stage turns slowly, and the sample warms and
// cools, so the colours flow.

vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    // The direction the molecules point, kept as a unit complex number of twice its angle (a line
    // has no head or tail, so twice the angle is what's well defined). Each defect multiplies in its
    // winding: once round it for strength 1/2, twice for 1, the other way for negative ones. Each is
    // felt only nearby, fading to no effect, so the field stays smooth across the whole slide.
    float cell = 150.0;
    vec2 g = w / cell, id = floor(g);
    vec2 z = vec2(1.0, 0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 c = id + vec2(float(i), float(j));
            vec3 h = hash32(c + 11.0);
            vec2 at = c + 0.25 + 0.5 * hash22(c + 3.0) + 0.12 * vec2(sin(t * 0.05 + h.x * 20.0), cos(t * 0.043 + h.y * 20.0));
            vec2 d = g - at;
            float dist = length(d);
            vec2 u = d / max(dist, 0.0001);
            if (h.z > 0.35 && h.z < 0.7 || h.z > 0.85) u.y = -u.y;   // negative strength
            if (h.z > 0.7) u = cmul(u, u);                           // strength 1
            z = cmul(z, mix(vec2(1.0, 0.0), u, smoothstep(1.2, 0.6, dist)));
        }
    }
    // A slow overall bend, and the stage turning under the microscope.
    float bend = 2.0 * (1.3 * fbm3(w / 260.0 + t * 0.012) + t * 0.035);
    z = cmul(z, vec2(cos(bend), sin(bend)));
    // Between crossed polarisers: dark where the molecules lie along either polariser.
    float s2 = z.y / max(length(z), 0.0001);
    float brushes = s2 * s2;
    // Retardation, in nanometres: thickness times birefringence, which drifts as the slide warms and
    // cools. Values from 300 to 1500 run through the first three orders of interference colour.
    float gamma = 850.0 + 560.0 * fbm3(w / 360.0 + vec2(-t * 0.018, t * 0.011)) + 170.0 * sin(t * 0.07);
    vec3 colour = thinFilm(gamma * 0.5, 1.0);
    float l = luma(colour);
    colour = max(vec3(0.0), l + (colour - l) * 2.1) * 1.25;       // the saturated look of a real micrograph
    colour = colorize(colour, 0.1);
    // Fine flow texture that follows the field, and the lamp, brighter in the middle.
    float threads = 0.9 + 0.1 * gnoise(w / 6.0 + z * 2.5);
    vec2 uv = px / size - 0.5;
    float lamp = 1.0 - 0.3 * dot(uv, uv);
    vec3 col = colour * brushes * threads * lamp + themed(0.0, 0.4, 0.012);
    return laid(col, 0.28);
}
