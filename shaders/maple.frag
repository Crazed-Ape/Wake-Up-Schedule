// Flame maple: a dyed, lacquered curly-maple top, like a guitar's. Its fibres don't run straight;
// they ripple up and down in waves across the board. Each ripple's rising side catches the light
// and its falling side looks dark, so bright and dark bands ("flames") lie across the grain, and as
// the board tilts under the light (the animation) they swap places and seem to roll: the
// three-dimensional shimmer called chatoyance. The dye soaks deepest where the end grain shows, and
// a deep clear coat carries one soft reflection.

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    // The grain runs down the board, wandering a little as the tree grew.
    float across = w.x + 22.0 * fbm3(vec2(w.x / 300.0, w.y / 1100.0));
    // The curl. Its wavelength drifts along the board, and the flames bend, slant and taper, so
    // they read as flames rather than lines.
    float wave = 30.0 + 12.0 * fbm3(vec2(w.x / 420.0, w.y / 600.0 + 3.0));
    float bend = 30.0 * fbm3(vec2(w.x / 260.0 + 7.0, w.y / 900.0))
               + 7.0 * gnoise(vec2(w.x / 70.0, w.y / 160.0))
               + w.x * 0.1 * fbm3(vec2(w.x / 900.0, w.y / 700.0 + 5.0))
               // Across the grain the curl slips a little from one bundle of fibres to the next,
               // so a flame breaks and steps instead of running straight across like a seam.
               + 13.0 * gnoise(vec2(across / 26.0, w.y / 600.0)) + 4.0 * gnoise(vec2(across / 9.0, w.y / 300.0 + 2.0));
    // Fibres: inside a flame the light is streaky along the grain, and each flame's edge is ragged.
    float fibre = fbm3(vec2(across / 5.0, w.y / 140.0));
    float ripple = (w.y + bend) / wave * TAU + 0.7 * fibre;
    // How strongly the fibres curl here: the flames come and go along their length.
    float figure = smoothstep(-0.25, 0.55, fbm(vec2(w.x / 130.0 + 11.0, (w.y + bend) / 220.0)));
    // Each flame is as strong as the curl was where it formed, so neighbouring bands differ.
    figure *= 0.55 + 0.45 * smoothstep(-0.5, 0.5, gnoise(vec2(ripple / TAU * 0.8, w.x / 240.0)));
    // The board tilts slowly under the light, sliding which side of each ripple shines.
    float tilt = 1.3 * sin(t * 0.31) + 0.5 * sin(t * 0.67 + 1.3);
    float slope = sin(ripple + tilt + 0.6 * sin(across / 95.0));
    // A ripple's lit side is a broad glow that falls off softly, like light inside the wood.
    float lit = 0.5 + 0.5 * slope;
    lit = lit * lit * (3.0 - 2.0 * lit);
    float sheen = mix(0.38, lit, figure) * (0.82 + 0.18 * fibre + 0.1 * gnoise(vec2(across / 2.0, w.y / 60.0)));
    // Fine grain lines, uneven in weight, rippling a little with the fibres.
    float lines = smoothstep(0.55, 0.95, abs(gnoise(vec2(across / 4.0 + 0.4 * slope, w.y / 260.0))));
    // Growth rings, quarter-sawn into broad, faint stripes down the board.
    float rings = 0.5 + 0.5 * sin(across / 46.0 + 3.0 * fbm3(vec2(across / 180.0, w.y / 1400.0)));
    // The dye: the card's colour, darkest where it soaked into the end grain of a flame.
    vec3 deep = themed(-0.02, 1.0, 0.08);
    vec3 mid = themed(0.0, 0.95, 0.28);
    vec3 bright = themed(0.03, 0.75, 0.62);
    vec3 col = mix(deep, mid, smoothstep(0.0, 0.55, sheen));
    col = mix(col, bright, smoothstep(0.55, 1.0, sheen) * (0.85 + 0.15 * rings));
    col *= 0.9 + 0.1 * rings;
    // The dye took unevenly: long streaks down the board, darker and lighter.
    col *= 0.82 + 0.36 * smoothstep(-0.5, 0.5, fbm3(vec2(across / 38.0, w.y / 900.0 + 4.0)));
    col *= 1.0 - 0.15 * lines;
    // Under the dye the wood is pale gold; it glimmers through on the brightest ripples.
    col += vec3(1.0, 0.86, 0.6) * pow(sheen, 5.0) * figure * 0.08;
    // The clear coat: a long, soft reflection of a window, sliding as the board tilts.
    vec2 uv = px / size - 0.5;
    float window = exp(-pow((uv.x * 0.75 + uv.y * 0.4 - 0.12 * sin(t * 0.31)) * 4.0, 2.0));
    col += vec3(0.85, 0.9, 1.0) * window * 0.045;
    return laid(col * 0.85, 0.42);
}
