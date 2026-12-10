// Bismuth: lab-grown bismuth crystals. They grow as hoppers, square spirals of stepped terraces
// that are hollow in the middle, and a film of oxide only nanometres thick colours them by
// thin-film interference: gold, magenta, blue and green, changing with the film's thickness from
// step to step. A light circles slowly overhead, so glints run along the terrace edges and the
// colours shift with the angle, as they do when you turn a real crystal in your hand.

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    float cell = 175.0;
    vec2 g = w / cell, id = floor(g), f = fract(g);
    // Crystals overlap; the tallest one at this spot is the one we see.
    float top = -1.0;
    vec2 local = vec2(0.0);
    float cheb = 0.0, steps = 6.0, size_ = 1.0;
    vec2 who = vec2(0.0);
    float turn = 0.0;
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec3 h = hash32(id + o + 5.0);
            vec2 at = o + 0.5 + 0.5 * (hash22(id + o + 1.0) - 0.5);
            float s = 0.4 + 0.22 * h.x;   // small enough that no corner reaches past the cells searched
            // Crystals from one melt grow roughly lined up, each a little askew.
            float a = 0.35 + (h.y - 0.5) * 0.5 + step(0.8, h.y) * 0.6;
            mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
            vec2 l = rot * (f - at) / s;
            float c = max(abs(l.x), abs(l.y));
            if (c < 1.0) {
                float n = 4.0 + floor(h.z * 4.0);
                // Hopper growth: the rim is highest and each step inward is lower.
                float height = h.z * 0.6 + floor(c * n) / n;
                if (height > top) { top = height; local = l; cheb = c; steps = n; size_ = s; who = id + o; turn = a; }
            }
        }
    }
    vec3 base = themed(0.0, 0.25, 0.05) * (0.7 + 0.3 * fbm3(w / 14.0));
    if (top < 0.0) {
        return laid(base, 0.4);
    }
    float terrace = cheb * steps;
    float step_ = floor(terrace), inStep = fract(terrace);
    // The riser at the inner edge of each step faces inward; the treads face up.
    vec2 axis = abs(local.x) > abs(local.y) ? vec2(sign(local.x), 0.0) : vec2(0.0, sign(local.y));
    float a = -turn;
    vec2 out_ = mat2(cos(a), -sin(a), sin(a), cos(a)) * axis;
    float riser = smoothstep(0.16, 0.0, inStep);
    vec3 n = normalize(mix(vec3(0.0, 0.0, 1.0), vec3(-out_ * 0.95, 0.3), riser));
    // The light circles overhead.
    vec3 L = normalize(vec3(cos(t * 0.23) * 0.75, sin(t * 0.23) * 0.75, 0.8));
    vec3 V = vec3(0.0, 0.0, 1.0);
    float diff = max(dot(n, L), 0.0);
    float spec = pow(max(dot(reflect(-L, n), V), 0.0), 26.0);
    // Oxide thickness: thicker toward the rim (the oldest metal), varying step to step and crystal
    // to crystal. Seen at an angle the film looks thinner, so colours slide as the light moves.
    float k = hash12(who + step_ * 1.7);
    float d = 70.0 + 330.0 * fract(0.6 * cheb + 0.55 * k + 0.3 * hash12(who)) + 40.0 * fbm3(w / 40.0);
    d *= 1.0 - 0.18 * (1.0 - dot(n, L));
    vec3 film = thinFilm(d, 2.4);
    film = colorize(mix(vec3(0.5), pow(film, vec3(1.3)) * 1.5, 0.92), 0.14);
    // Bismuth is a metal: the colour is in its reflection, so it's bright on the lit faces and dark
    // in the steps' shadows.
    vec3 col = film * (0.1 + 1.0 * diff) * (1.0 - 0.55 * riser * (1.0 - diff)) + vec3(1.0) * spec * 0.6 * (0.4 + 0.6 * riser);
    // The hollow at the heart of the hopper is deep and dark.
    col *= smoothstep(0.0, 1.5 / steps, cheb);
    // Fine growth lines along each tread.
    col *= 0.88 + 0.12 * sin(inStep * PI * 6.0);
    // A dark gap where a crystal meets the one beneath it.
    col *= smoothstep(1.0, 0.965, cheb);
    return laid(col, 0.16);
}
