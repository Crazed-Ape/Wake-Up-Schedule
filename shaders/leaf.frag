// Backlit leaf: a leaf held up to the sun, seen close. Light shining through the blade shows its
// plumbing: side veins sweeping out from the midrib, a finer net of veins between them, and the
// small pillowed islands of leaf (areoles) they enclose, each glowing with the light it passes.
// The veins are thicker, so they show as darker lines against the glow. The leaf sways in a
// breeze, and the soft shadows of other leaves drift across it while the sun's bright spot wanders.

// Distance to the nearest border of a jittered cell grid, the cell's id, and the distance to its centre.
vec4 net(vec2 p, float seed) {
    vec2 id = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    vec2 best = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec2 at = o + 0.5 + 0.8 * (hash22(id + o + seed) - 0.5);
            float d = length(f - at);
            if (d < d1) { d2 = d1; d1 = d; best = id + o; }
            else if (d < d2) { d2 = d; }
        }
    }
    return vec4(d2 - d1, best, d1);
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w0 = world(px, 1.0);
    // The breeze: the leaf flexes a little, so everything on it shifts and bends together.
    vec2 sway = 6.0 * vec2(sin(t * 0.9 + w0.y / 300.0), cos(t * 0.7 + w0.x / 340.0)) * (0.6 + 0.4 * sin(t * 0.23));
    vec2 w = w0 + sway;
    // Side veins: long curves running out from the midrib (off the card, up and left) toward the
    // edge, roughly parallel, branching now and then.
    vec2 dir = normalize(vec2(0.82, 0.57));
    float along = dot(w, dir), side = dot(w, vec2(-dir.y, dir.x));
    float curve = side + 26.0 * fbm3(vec2(along / 420.0, side / 900.0)) + 0.18 * along * sin(along / 900.0);
    float spacing = 92.0;
    float sv = abs(fract(curve / spacing) - 0.5) * spacing;            // pixels from the nearest side vein
    // Each side vein thins as it runs out toward the leaf's edge, unevenly.
    float thick = 1.4 + 1.3 * (0.5 + 0.5 * gnoise(vec2(along / 260.0, floor(curve / spacing) * 3.7)));
    float sideVein = smoothstep(thick + 1.6, thick - 0.6, sv);
    // The net between them, at two sizes: larger meshes of tertiary veins, and the small areoles.
    vec2 warp = 0.18 * vec2(gnoise(w / 70.0), gnoise(w / 70.0 + 3.1));
    // Tertiary veins mostly cross between the side veins, so their mesh is drawn out that way.
    mat2 toVein = mat2(dir.x, -dir.y, dir.y, dir.x);
    vec2 wa = toVein * w;
    vec4 big = net(vec2(wa.x / 30.0, wa.y / 52.0) + warp, 3.0);
    vec4 small = net(w / 10.0 + warp * 2.0, 9.0);
    float tert = smoothstep(0.07, 0.02, big.x);
    float quat = smoothstep(0.09, 0.03, small.x);
    // Inside each areole the blade bulges a little, so it glows most at its middle.
    float pillow = 1.0 - smoothstep(0.0, 0.75, small.w);
    float areoleShade = 0.85 + 0.3 * hash12(small.yz);
    // The light reaching the leaf: the sun's bright spot wandering across, and the blurred shadows of
    // leaves higher up, drifting with the breeze.
    vec2 uv = px / size - 0.5;
    vec2 sun = vec2(0.28 * sin(t * 0.11), 0.25 * cos(t * 0.09 + 1.0));
    float hot = exp(-dot(uv - sun, uv - sun) * 3.5);
    vec2 sp = w0 / 230.0 + vec2(t * 0.05, -t * 0.03) + 0.12 * vec2(sin(t * 0.6), cos(t * 0.5));
    float shadow = smoothstep(-0.05, 0.35, fbm(sp));
    float light = (0.45 + 0.9 * hot) * (1.0 - 0.6 * shadow);
    // Colour: light through the blade comes out in the card's colour (a green leaf on a green
    // card); thicker tissue along the veins passes less of it and looks deeper and darker.
    vec3 glow = themed(0.0, 0.95, 0.44);
    vec3 warm = themed(0.06, 0.9, 0.6);
    vec3 col = mix(glow, warm, hot * 0.5) * light * areoleShade * (0.8 + 0.2 * pillow);
    // Tiny cells in the blade give the glow a faint grain.
    col *= 0.92 + 0.08 * hash12(floor(w / 2.0));
    // The veins carry little of the leaf's colour, so the light comes through them paler and
    // warmer: a glowing net. The thick side veins have darker walls; the finest veins are faint.
    vec3 veinCol = themed(0.09, 0.55, 0.72) * light;
    col = mix(col, veinCol, quat * 0.3);
    col = mix(col, veinCol, tert * 0.55);
    float wall = smoothstep(thick + 3.5, thick + 1.2, sv) * (1.0 - sideVein);
    col *= 1.0 - 0.45 * wall;
    col = mix(col, veinCol * 1.1, sideVein * 0.85);
    return laid(col * 0.75, 0.3);
}
