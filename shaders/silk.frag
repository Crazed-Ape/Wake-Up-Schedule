// Silk: a hanging length of shot silk, stirring in a draught. Shot silk is woven with threads of one
// colour one way and another colour the other, so it changes colour as it turns: the card's colour where
// a fold faces you, a neighbouring hue where it turns away. Its smooth threads give it a glossy sheen
// along the ridge of each fold, deep shade in the creases between, and fine slubs in the weave.

// Height of the cloth, in pixels: rounded folds hanging down with sharp creases between, gathering and
// parting down its length, swaying slowly.
float drape(vec2 p, float t) {
    float x = p.x + 70.0 * fbm3(vec2(p.y / 560.0, t * 0.03)) + 26.0 * gnoise(vec2(p.y / 240.0 + 4.0, t * 0.05));
    float a = x / 24.0 + 0.8 * sin(t * 0.21 + p.y / 320.0);
    float b = x / 13.5 + 1.3 + 1.1 * sin(t * 0.27 + p.y / 190.0 + 2.0);
    float h = 18.0 * pow(0.5 + 0.5 * sin(a), 0.6) + 7.0 * pow(0.5 + 0.5 * sin(b), 0.7);
    // A diagonal pull, and big slow billows where the draught catches it.
    h += 4.0 * sin((x * 0.7 + p.y * 0.5) / 15.0 + t * 0.35);
    h += 24.0 * fbm3(vec2(p.x / 320.0 - t * 0.04, p.y / 440.0 + t * 0.02));
    return h;
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    float h0 = drape(w, t);
    vec3 n = normalize(vec3(h0 - drape(w + vec2(1.0, 0.0), t), h0 - drape(w + vec2(0.0, 1.0), t), 1.0));
    vec3 view = vec3(0.0, 0.0, 1.0);
    vec3 light = normalize(vec3(-0.55, -0.35, 0.76));
    vec3 half_ = normalize(light + view);

    // Soft light that wraps a little round each fold, as it does on cloth.
    float diffuse = clamp((dot(n, light) + 0.25) / 1.25, 0.0, 1.0);
    // The sheen: a tight gloss on the ridges and a broad glow round it. Silk's threads stretch the
    // highlight down the fold, so it's measured mostly across the fold.
    vec3 m = normalize(vec3(n.x, n.y * 0.35, n.z));
    float nh = max(dot(m, half_), 0.0);
    float gloss = pow(nh, 60.0), glowing = pow(nh, 9.0);

    // Shot colour: the card's colour face-on, turning to a neighbouring hue where the cloth turns away.
    float facing = n.z;
    vec3 face = themed(0.0, 1.15, 0.46);
    vec3 turned = themed(0.16 * vivid() + 0.02, 1.1, 0.36);
    vec3 cloth = mix(turned, face, smoothstep(0.8, 0.985, facing));

    // Slubs: thicker threads here and there, fine streaks across the weave.
    float slub = gnoise(vec2(w.x / 46.0, w.y / 1.7)) * smoothstep(0.2, 0.8, gnoise(vec2(w.x / 130.0, w.y / 9.0)));

    vec3 col = cloth * (0.03 + 0.36 * diffuse * diffuse) * (1.0 + 0.1 * slub);
    col += mix(cloth, vec3(1.0), 0.5) * (0.42 * gloss + 0.1 * glowing) * (0.3 + 0.7 * diffuse);
    return laid(col, 0.32);
}
