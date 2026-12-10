// Jellyfish: moon jellies drifting through dark open water, lit from above. Each bell is clear
// as glass, so it shows mostly at its edges, where light skims the curved surface. Inside it,
// four horseshoe gonads glow, and faint canals run out to the rim. Under it trail frilled oral
// arms and a fringe of fine tentacles. Each jelly swims by its own beat: a quick squeeze that
// pushes it up, then a slow relax, the tentacles lagging behind. Farther jellies sit smaller and
// hazier behind the near ones, motes of marine snow drift through, and shafts of light reach
// down from the surface.

// One jelly's look at w. Returns its colour weight in .rgb (premultiplied by how much it covers)
// and its cover in .a.
vec4 jelly(vec2 w, vec2 at, float r, vec3 h, float t, float haze) {
    // The beat: a quick squeeze (a quarter of the cycle), then a slow relax.
    float beat = fract(t * (0.18 + 0.08 * h.x) + h.y);
    float squeeze = smoothstep(0.0, 0.22, beat) * (1.0 - smoothstep(0.22, 1.0, beat));
    // The jelly bobs: the squeeze lifts it, and it sinks a little as it relaxes.
    at.y += r * (0.18 * (beat - 0.5) - 0.12 * squeeze);
    float bw = r * (1.0 - 0.17 * squeeze);
    float bh = r * (0.54 + 0.16 * squeeze);
    // A slow tilt as it drifts.
    float tilt = 0.18 * sin(t * 0.13 + h.z * 6.3);
    vec2 q = w - at;
    q = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * q;
    vec2 d = q / vec2(bw, bh);
    vec3 cover = vec3(0.0);
    float alpha = 0.0;
    // The bell: a dome above the rim (d.y < 0), clear in the middle and bright where its surface
    // turns away from us.
    float rr = length(vec2(d.x, min(d.y, 0.0)));
    float margin = 0.06 * (1.0 - d.x * d.x) + 0.015 * sin(d.x * 40.0 + h.x * 9.0);
    float inside = smoothstep(1.02, 0.97, rr) * smoothstep(margin + 0.03, margin - 0.02, d.y);
    if (inside > 0.0) {
        float edge = pow(smoothstep(0.45, 1.0, rr), 2.2);
        // Light from above: the top of the dome is a touch brighter.
        float top = smoothstep(0.1, -1.0, d.y);
        // Radial canals: faint lines out from the centre of the dome.
        float ang = atan(d.x, -d.y - 0.15);
        float canals = smoothstep(0.92, 1.0, 0.5 + 0.5 * cos(ang * 16.0)) * smoothstep(0.2, 0.7, rr);
        // The four gonads: horseshoes round the centre, seen at a slant, each open to the rim.
        float gonad = 0.0;
        for (int k = 0; k < 4; k++) {
            float ka = (float(k) + 0.5) * PI * 0.5 + 0.2 * sin(t * 0.2 + h.x * 6.3);
            vec2 gc = vec2(cos(ka) * 0.3, -0.42 + sin(ka) * 0.15);
            vec2 g = (d - gc) * vec2(1.0, 1.9);
            float ring = smoothstep(0.05, 0.0, abs(length(g) - 0.15));
            // The horseshoe's gap faces away from the centre.
            float open = smoothstep(-0.2, 0.5, dot(normalize(g + 1e-4), -normalize(gc - vec2(0.0, -0.42) + 1e-4)));
            gonad = max(gonad, ring * open);
        }
        // The subumbrella: the bell's underside, seen through it as a second, fainter dome.
        float under = smoothstep(0.08, 0.0, abs(length(vec2(d.x, (d.y + 0.05) * 1.25)) - 0.78)) * step(d.y, 0.0);
        float glass = 0.1 + 0.75 * edge + 0.18 * top + 0.22 * canals + 0.25 * under;
        vec3 bellCol = mix(themed(-0.03, 0.55, 0.62), vec3(0.85, 0.92, 1.0), 0.2);
        vec3 gonadCol = themed(0.06, 0.95, 0.6);
        // The rim itself is a bright, thin line of tissue.
        float rim = smoothstep(0.05, 0.0, abs(d.y - margin)) * smoothstep(1.05, 0.85, abs(d.x));
        cover = (bellCol * glass + gonadCol * gonad * 0.9 + bellCol * rim * 0.7) * inside;
        alpha = inside * (0.18 + 0.5 * edge + 0.5 * gonad);
    }
    // Below the rim: four frilled oral arms and the fine tentacles round the margin. Both hang
    // down and lag, swaying the other way when the bell squeezes.
    float below = q.y - bh * margin;
    if (below > -2.0 && below < r * 3.0) {
        float drag = (squeeze - 0.3) * 0.25;
        for (int i = 0; i < 4; i++) {
            float k = float(i);
            float len = r * (1.3 + 0.35 * fract(h.z * 7.0 + k * 0.37));
            float s = clamp(below / len, 0.0, 1.0);
            float x0 = bw * (k - 1.5) * 0.12;
            float sway = r * (0.16 * sin(below / (r * 0.55) - t * 0.9 + k * 1.7 + h.x * 6.3) * s
                       + drag * s * s * (k - 1.5) * 0.6);
            float width = r * (0.09 + 0.05 * sin(below / (r * 0.09) + k)) * (1.0 - 0.7 * s);
            float arm = smoothstep(width, width * 0.4, abs(q.x - x0 - sway)) * (1.0 - s) * step(0.0, below);
            // Frills: the arms' ruffled edges catch the light.
            float frill = 0.6 + 0.4 * sin(below / (r * 0.05) + q.x / (r * 0.04));
            cover += themed(0.02, 0.6, 0.6) * arm * 0.55 * frill;
            alpha = max(alpha, arm * 0.38);
        }
        for (int i = 0; i < 9; i++) {
            float k = float(i);
            float u = (k / 8.0) * 2.0 - 1.0;
            float len = r * (1.6 + 1.1 * fract(h.x * 13.0 + k * 0.61));
            float s = clamp(below / len, 0.0, 1.0);
            float x0 = bw * u * 0.96;
            float sway = r * (0.12 * sin(below / (r * 0.7) - t * 1.1 + k * 0.9 + h.y * 6.3) * s
                       - drag * u * s * 0.9);
            float line = smoothstep(1.6, 0.3, abs(q.x - x0 - sway)) * (1.0 - s) * step(0.0, below);
            cover += themed(-0.02, 0.5, 0.7) * line * 0.6;
            alpha = max(alpha, line * 0.45);
        }
    }
    return vec4(cover * (1.0 - haze), alpha * (1.0 - 0.5 * haze));
}

// A layer of jellies, one at most in each cell, the cells rising slowly through the water.
vec4 swarm(vec2 w, float cellSize, float r, float rise, float t, float seed, float haze) {
    w.y += t * rise;
    vec2 g = floor(w / cellSize);
    vec3 col = vec3(0.0);
    float a = 0.0;
    // Tentacles hang well below a bell, so look at the cells above too.
    for (int j = -2; j <= 1; j++) {
        for (int i = -1; i <= 1; i++) {
            vec2 c = g + vec2(float(i), float(j));
            vec3 h = hash32(c + seed);
            if (h.z < 0.35) continue;
            vec2 at = (c + 0.5 + 0.55 * (hash22(c * 1.7 + seed) - 0.5)) * cellSize;
            float size = r * (0.75 + 0.45 * h.x);
            vec4 one = jelly(w, at, size, h, t, haze);
            col = col * (1.0 - one.a) + one.rgb;
            a = max(a, one.a);
        }
    }
    return vec4(col, a);
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 uv = px / size;
    // Open water: darker with depth, a faint pale cast toward the surface.
    vec3 deep = themed(0.0, 0.85, 0.035);
    vec3 shallow = themed(-0.04, 0.8, 0.12);
    vec3 col = mix(shallow, deep, smoothstep(-0.1, 1.0, uv.y));
    // Shafts of light from the surface, slanting and slowly shifting with the waves overhead.
    vec2 wr = world(px, 0.15);
    float rays = pow(0.5 + 0.5 * gnoise(vec2((wr.x + wr.y * 0.35) / 70.0, t * 0.06)), 3.0)
               * (0.6 + 0.4 * gnoise(vec2(wr.x / 300.0 + t * 0.02, 2.0)));
    col += themed(-0.05, 0.5, 0.5) * rays * smoothstep(1.1, -0.1, uv.y) * 0.18;
    // Far jellies: smaller, slower, half lost in the blue.
    vec4 far = swarm(world(px, 0.55), 170.0, 26.0, 7.0, t, 3.0, 0.55);
    col = col * (1.0 - far.a * 0.5) + far.rgb * 0.55;
    // Marine snow: specks drifting down through the water, a few out of focus.
    vec2 ws = world(px, 0.8) + vec2(4.0 * sin(t * 0.21), -t * 5.0);
    vec2 sc = floor(ws / 34.0);
    vec2 sp = (sc + hash22(sc + 2.0)) * 34.0;
    float speck = smoothstep(1.3, 0.2, length(ws - sp)) * step(0.72, hash12(sc + 5.0));
    vec2 bc = floor(ws / 110.0);
    vec2 bp = (bc + hash22(bc + 8.0)) * 110.0;
    float blur = smoothstep(6.0, 1.0, length(ws - bp)) * step(0.8, hash12(bc + 3.0));
    col += themed(-0.03, 0.3, 0.7) * (speck * 0.35 + blur * 0.08);
    // Near jellies.
    vec4 near = swarm(world(px, 1.0), 300.0, 56.0, 11.0, t, 11.0, 0.0);
    col = col * (1.0 - near.a * 0.45) + near.rgb * 0.85;
    return laid(col, 0.4);
}
