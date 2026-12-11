// Black opal: play-of-colour. Inside an opal, tiny spheres of silica sit in regular grains; each
// grain diffracts one colour of light, set by its spacing and the angle you look at it from. As
// the stone tilts (the animation), grains flash on and off and their colours slide along the
// spectrum, over a dark body with a little milky haze. A polished dome catches a soft highlight.

// The grains: cells of a jittered grid whose borders are bent, giving the patchwork ("harlequin")
// and flame shapes of real opal. Returns the nearest grain's id (xy) and the distance to its border (z).
vec3 grains(vec2 p) {
    vec2 id = floor(p), f = fract(p);
    float d1 = 8.0, d2 = 8.0;
    vec2 best = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j));
            vec2 at = o + 0.5 + 0.45 * (hash22(id + o + 2.0) - 0.5) * 2.0;
            vec2 dv = f - at;
            float d = dot(dv, dv);
            if (d < d1) { d2 = d1; d1 = d; best = id + o; }
            else if (d < d2) { d2 = d; }
        }
    }
    return vec3(best, sqrt(d2) - sqrt(d1));
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    // Bend the grain borders with smooth noise so they look grown, not tiled.
    vec2 bend = vec2(fbm3(w / 160.0), fbm3(w / 160.0 + 7.3));
    // Grains grow drawn out along the stone's layers, which gives the flame shapes.
    vec2 gp = vec2(w.x / 40.0, w.y / 24.0) + 2.2 * bend;
    vec3 g = grains(gp);
    vec3 h = hash32(g.xy);
    // Each grain's lattice: its spacing (which colours it can show) and which way it faces.
    // Neighbouring grains grew alike, so spacing drifts slowly across the stone.
    float spacing = 0.55 + 0.55 * (0.5 + 0.5 * fbm3(g.xy / 7.0)) + 0.3 * h.x;
    vec2 facing = (hash22(g.xy + 9.0) - 0.5) * 1.7;
    // The tilt of the stone: a slow sway, plus the curve of the polished dome across the card.
    vec2 uv = px / size - 0.5;
    vec2 tilt = 0.6 * vec2(sin(t * 0.21) + 0.4 * sin(t * 0.53 + 1.0), cos(t * 0.17) + 0.4 * sin(t * 0.41 + 2.0)) + uv * vec2(0.9, 0.6);
    // Inside a grain the angle changes a little from side to side, so its colour runs in a gradient.
    vec2 inGrain = fract(gp) - 0.5;
    vec2 view = tilt + inGrain * 0.55;
    // Bragg's law: the colour moves with the angle; brightness peaks when the lattice faces you.
    float align = 1.0 - length(facing - view * 0.8) * 0.7;
    float flash = smoothstep(0.0, 0.9, align);
    flash = flash * flash;
    float hueShift = spacing * 1.05 + 0.25 * dot(facing - view, vec2(0.7, 0.7));
    vec3 fire = hsl2rgb(fract(tone.x + hueShift - 0.35), 0.95, 0.55);
    fire = colorize(fire, 0.15);
    // Faint rolling bands across each grain, and pinpoints of colour (pinfire).
    float ang = h.y * PI;
    float stria = 0.85 + 0.15 * sin(dot(w, vec2(cos(ang), sin(ang))) * (0.35 + 0.3 * h.z) + 4.0 * bend.x + t * 0.3);
    vec2 pc = floor(w / 5.0);
    vec2 pin = (fract(w / 5.0) - 0.25 - 0.5 * hash22(pc + 3.0)) * 5.0;
    float pins = exp(-dot(pin, pin) * 1.5) * step(0.88, hash12(pc)) * smoothstep(0.2, 0.8, align);
    // Borders between grains are a touch darker.
    float edge = smoothstep(0.0, 0.05, g.z);
    vec3 body = themed(0.0, 0.5, 0.025) + themed(0.0, 0.25, 0.1) * 0.35 * smoothstep(-0.2, 0.6, fbm(w / 90.0));
    vec3 col = body + fire * (flash * stria * (0.65 + 0.35 * edge) * 1.25 + pins * 0.6);
    // A polished dome: one broad, soft highlight that slides as the stone tilts.
    vec2 hl = uv - vec2(-0.18, -0.3) + tilt * 0.12;
    col += vec3(0.9, 0.93, 1.0) * exp(-dot(hl, hl) * 9.0) * 0.07;
    return laid(col, 0.2);
}
