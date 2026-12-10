// Peacock: a peacock's train, spread and seen up close. Each feather ends in an eye: a dark,
// heart-shaped centre ringed with blue, then a band of bronze and a halo of green, with loose,
// shimmering barbs fanning out around it. None of these colours is pigment. They come from
// layers of keratin spaced like a thin film, so they slide along the spectrum with the angle of
// the light. The bird keeps the train quivering (the animation), and the eyes flash and shift.

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    // The quiver: the whole train trembles in small fast waves, with slower sways under them.
    float shiver = sin(t * 7.0 + w.y / 40.0) * 0.6 + sin(t * 1.3 + w.x / 160.0) * 1.8;
    w += vec2(shiver, 0.6 * shiver);
    // Feathers lie in staggered rows, like the overlapping scales of the train, each a bit askew.
    vec2 cell = vec2(104.0, 128.0);
    vec2 g = w / cell;
    float best = 8.0, second = 8.0;
    vec2 e = vec2(0.0), id = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 c = floor(g) + vec2(float(i), float(j));
            vec2 jit = hash22(c + 21.0) - 0.5;
            vec2 at = c + vec2(0.5 * mod(c.y, 2.0), 0.0) + 0.5 + vec2(0.34, 0.26) * jit;
            // Eyes are taller than wide, and no two the same size or quite upright; measure in
            // that shape so each claims an oval.
            float size = 0.82 + 0.36 * hash12(c + 4.7);
            float lean = 0.35 * (hash12(c + 9.1) - 0.5);
            vec2 q = (g - at) * cell;
            q = mat2(cos(lean), -sin(lean), sin(lean), cos(lean)) * q;
            vec2 d = q / (vec2(40.0, 50.0) * size);
            float r = length(d);
            if (r < best) { second = best; best = r; e = d; id = c; }
            else if (r < second) { second = r; }
        }
    }
    vec3 h = hash32(id);
    // The angle of the light on this feather: the quiver tilts each one a little differently.
    float tiltF = 0.035 * sin(t * 2.1 + h.x * 6.3) + 0.025 * sin(t * 0.47 + h.y * 6.3);
    // The eye's rings, out from the centre, each edge ragged where the barbs end. The dark centre
    // is heart-shaped, notched at the top.
    float ang = atan(e.x, e.y);
    float notch = 0.1 * smoothstep(0.35, 0.0, abs(e.x)) * smoothstep(0.0, -0.2, e.y);
    float rc = length(e * vec2(1.08, 1.0)) + notch + 0.025 * gnoise(vec2(ang * 5.0, h.z * 9.0));
    // Fine radial texture: every ring is made of barbules, so colour runs in fine streaks.
    float fibres = 0.5 + 0.5 * sin(ang * 140.0 + 4.0 * gnoise(e * 4.0 + h.xy * 5.0));
    float fb = 0.8 + 0.2 * fibres;
    // Structural colour, relative to the card's hue (a blue card gives a natural peacock): navy,
    // royal blue, turquoise, bronze, green, a thin outer bronze, then the green-gold barbs.
    float shift = tiltF + 0.02 * dot(e, vec2(0.6, 0.8));
    vec3 cPupil = themed(0.02 + shift, 0.95, 0.07);
    vec3 cBlue = themed(0.0 + shift, 1.0, 0.42);
    vec3 cTeal = themed(-0.08 + shift, 0.95, 0.4);
    vec3 cBronze = themed(0.46 + shift, 0.55, 0.36);
    vec3 cGreen = themed(-0.28 + shift, 0.75, 0.3);
    vec3 cOuter = themed(0.44 + shift, 0.5, 0.24);
    vec3 cBarb = themed(-0.24 + shift + 0.05 * sin(ang * 3.0 + h.x * 6.3), 0.7, 0.24);
    float s1 = smoothstep(0.24, 0.30, rc), s2 = smoothstep(0.36, 0.42, rc), s3 = smoothstep(0.44, 0.52, rc);
    float s4 = smoothstep(0.58, 0.66, rc), s5 = smoothstep(0.78, 0.84, rc), s6 = smoothstep(0.88, 0.96, rc);
    vec3 col = mix(cPupil, cBlue, s1);
    col = mix(col, cTeal, s2);
    col = mix(col, cBronze, s3);
    col = mix(col, cGreen, s4);
    col = mix(col, cOuter, s5);
    col *= fb;
    // Barbs: beyond the eye, long loose strands run back toward the shaft (below the eye),
    // fanning outward, catching the light in moving streaks.
    vec2 root = e - vec2(0.0, 3.2);
    float fan = atan(root.x, -root.y);
    float strands = 0.5 + 0.5 * sin(fan * 170.0 + 3.0 * gnoise(e * 2.5 + h.xy * 8.0));
    strands = pow(strands, 2.0);
    float sheen = 0.45 + 0.55 * pow(max(0.0, sin(fan * 7.0 - t * 1.6 + h.z * 6.3)), 2.0);
    // Barbs thin out toward the next feather, where the two overlap in a dark seam.
    float seam = smoothstep(0.0, 0.3, second - best);
    vec3 barbs = cBarb * (0.3 + 0.95 * strands) * sheen * (0.35 + 0.65 * seam) * smoothstep(2.4, 1.0, rc);
    col = mix(col, barbs, s6);
    // Each eye has a soft gloss where the light catches it.
    vec2 gl = e - vec2(-0.1, -0.16) - vec2(tiltF * 3.0, 0.0);
    col += vec3(0.9, 0.95, 1.0) * exp(-dot(gl, gl) * 28.0) * 0.08 * (1.0 - s6);
    return laid(col * 0.9, 0.36);
}
