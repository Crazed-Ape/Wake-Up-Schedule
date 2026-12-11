// Ferrofluid: a pool of black magnetic liquid with a magnet moving slowly beneath it, seen at a low
// angle. Where the field is strong the surface rises into a hexagonal field of spikes (the Rosensweig
// instability): cones with sharp tips and concave flanks that grow, shrink and sway as the field
// changes; where it fades they sink back into a glossy, rippling pool. The liquid is as black and
// shiny as wet ink, so all you see is the studio around it reflected in its curves: two coloured
// softboxes, an overhead strip light and a bright point near the camera.

const float SPACING = 34.0;
const float ROW = 14.7;            // rows of the hexagonal grid, foreshortened by the low view
const float TILT = 0.52;           // how far the camera looks down (radians, about 30 degrees)

// The studio, seen in a reflection heading in direction r (camera space: x right, y up, z toward you).
// The lights are far brighter than the room, as real softboxes are, so even a few percent of
// reflection shows them clearly.
vec3 studio(vec3 r) {
    vec3 col = themed(0.0, 0.4, 0.03) * (0.4 + 0.6 * max(r.y, 0.0));
    // A big glowing backdrop behind the pool: the pool mirrors it, and the spikes stand dark against it.
    col += themed(0.06, 0.9, 0.4) * smoothstep(0.55, 0.97, dot(r, normalize(vec3(0.0, 0.86, -0.5)))) * 5.0;
    // Two softboxes, small and bright: on each cone their reflection runs up the flank as a stripe.
    col += themed(0.0, 1.3, 0.62) * smoothstep(0.955, 0.985, dot(r, normalize(vec3(-0.62, 0.45, 0.64)))) * 16.0;
    col += themed(0.47, 1.1, 0.58) * smoothstep(0.96, 0.988, dot(r, normalize(vec3(0.7, 0.3, 0.65)))) * 11.0;
    // A long strip light overhead and behind: on the rippled pool it breaks into thin wavy lines.
    // It sits just past where the still pool would reflect it, so only the ripples catch it.
    col += vec3(0.85, 0.9, 1.0) * smoothstep(0.9955, 0.9992, dot(r, normalize(vec3(0.0, 0.784, -0.621)))) * 2.2;
    // A low backlight behind the pool, which outlines every spike in a thin bright rim.
    col += themed(0.1, 0.6, 0.8) * smoothstep(0.9, 0.975, dot(r, normalize(vec3(0.0, 0.2, -0.98)))) * 3.0;
    // The bright point of a lamp near the camera: a sharp glint on every tip that faces it.
    col += vec3(1.0) * pow(max(dot(r, normalize(vec3(-0.2, 0.25, 0.95))), 0.0), 260.0) * 14.0;
    return col;
}

// How strongly the magnet pulls here: a broad, slow field, with a gentle pulse.
float pull(vec2 p, float t) {
    return smoothstep(-0.24, 0.26, fbm3(p / 340.0 + vec2(t * 0.035, -t * 0.028)) + 0.1 * sin(t * 0.45));
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    float ca = cos(TILT), sa = sin(TILT);
    // The flat pool: up, with small ripples, in camera space.
    float rip = fbm3(w / vec2(26.0, 11.0) + vec2(t * 0.12, t * 0.07));
    vec3 up = vec3(0.0, ca, sa);
    vec3 n = normalize(up + vec3(0.06 * rip, 0.0, 0.11 * fbm3(w / vec2(30.0, 13.0) - t * 0.08)));
    float covered = 0.0;
    float ao = 1.0;
    // Spikes: the nearer rows (lower on screen) are in front, so go from far to near and keep the last
    // one that covers this pixel. Tall spikes reach up over the rows behind them.
    // The field changes slowly (over hundreds of pixels), so it's read once here and used for every
    // spike near this pixel: cheap enough for a laptop's graphics.
    float a0 = (pull(w + vec2(0.0, 25.0), t) - 0.12) / 0.88;
    float row0 = floor(w.y / ROW);
    for (int k = 0; k < 6; k++) {
        float row = row0 + float(k);
        float shift = mod(row, 2.0) * 0.5;
        float col0 = floor(w.x / SPACING - shift + 0.5);
        for (int i = -1; i <= 1; i++) {
            vec2 c = vec2((col0 + float(i) + shift) * SPACING, row * ROW);
            // Below a threshold field the surface stays smooth; above it, spikes grow with the field.
            float a = a0;
            if (a < 0.02) continue;
            float hgt = a * SPACING * 1.75;
            float R = SPACING * (0.26 + 0.24 * a);
            // Each spike sways a little, its tip more than its base.
            float sway = sin(t * 0.8 + c.x * 0.031 + c.y * 0.05) * R * 0.18 * a;
            float v = (c.y - w.y) / hgt;                  // 0 at the base, 1 at the tip
            if (v > 1.0 || v < -0.22) continue;
            float cx = c.x + sway * max(v, 0.0) * max(v, 0.0);
            float r = v >= 0.0 ? R * pow(1.0 - v, 1.7) : R * sqrt(max(0.0, 1.0 - pow(v / 0.22, 2.0)));
            float u = (w.x - cx) / max(r, 0.001);
            if (abs(u) >= 1.0) continue;
            // The cone's surface: around its axis by u, and leaning back by its flank's steepness,
            // which is steep near the tip and shallow at the skirt.
            float beta = v >= 0.0 ? mix(1.05, 0.22, pow(v, 0.6)) : mix(1.05, 1.45, -v / 0.22);
            float side = u, front = sqrt(1.0 - u * u);
            vec3 horiz = side * vec3(1.0, 0.0, 0.0) + front * vec3(0.0, -sa, ca);
            n = normalize(cos(beta) * horiz + sin(beta) * up);
            covered = 1.0;
            ao = mix(1.0, 0.5 + 0.5 * smoothstep(-0.2, 0.5, v), a);
        }
    }
    // Reflection of the studio, with a glossy dielectric's Fresnel: little head-on, a lot at a glance.
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    float fres = 0.07 + 0.93 * pow(1.0 - max(n.z, 0.0), 5.0);
    vec2 uv = px / size;
    // Farther away (higher on the card) the pool is seen at a lower angle, so it mirrors more.
    vec3 col = studio(r) * fres * ao * mix(1.0, mix(1.35, 0.55, uv.y), 1.0 - covered);
    col = col / (1.0 + col * 0.5);
    col += themed(0.0, 0.5, 0.012);
    return laid(col, 0.55);
}
