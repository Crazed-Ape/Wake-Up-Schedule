// Pool light: the floor of a swimming pool on a sunny day. The ripples on the surface act as moving
// lenses that bend sunlight into a bright net of caustics on the tiles. Here the net is worked out
// the way the optics do it: light gathers where the surface curves to focus it, so brightness is how
// much each patch of light is squeezed (the inverse of the area it spreads over). Red and blue
// refract a little differently, so the brightest lines have faint coloured fringes. Through the
// moving water the tile grid itself wobbles.

float surface(vec2 p, float t) {
    float h = 0.0;
    h += 0.22 * sin(dot(p, vec2(0.0402, 0.0161)) + t * 1.10);
    h += 0.20 * sin(dot(p, vec2(-0.0201, 0.0455)) + t * 0.93);
    h += 0.16 * sin(dot(p, vec2(0.0551, -0.0289)) + t * 1.37);
    h += 0.14 * sin(dot(p, vec2(-0.0383, -0.0478)) + t * 1.21);
    h += 0.42 * fbm3(p / 85.0 + vec2(t * 0.12, -t * 0.09));
    return h;
}

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    // Curvature of the surface from nine samples.
    float e = 3.0;
    float c = surface(w, t);
    float xp = surface(w + vec2(e, 0.0), t), xm = surface(w - vec2(e, 0.0), t);
    float yp = surface(w + vec2(0.0, e), t), ym = surface(w - vec2(0.0, e), t);
    float pp = surface(w + vec2(e, e), t), pm = surface(w + vec2(e, -e), t);
    float mp = surface(w + vec2(-e, e), t), mm = surface(w + vec2(-e, -e), t);
    float hxx = (xp - 2.0 * c + xm) / (e * e);
    float hyy = (yp - 2.0 * c + ym) / (e * e);
    float hxy = (pp - pm - mp + mm) / (4.0 * e * e);
    vec2 slope = vec2(xp - xm, yp - ym) / (2.0 * e);
    // How much the light is concentrated, for red, green and blue.
    vec3 k = vec3(0.97, 1.0, 1.035) * 880.0;
    vec3 det = (1.0 - k * hxx) * (1.0 - k * hyy) - k * k * hxy * hxy;
    // Where the determinant crosses zero the light folds over itself: the bright lines of the net.
    vec3 caus = min(1.0 / max(abs(det), vec3(0.04)), vec3(10.0));
    // The tiles, seen through the moving surface.
    vec2 tp = w + slope * 140.0;
    float tile = 26.0;
    vec2 g = tp / tile, id = floor(g), f = fract(g);
    vec2 edge = min(f, 1.0 - f) * tile;
    float grout = smoothstep(0.4, 1.6, min(edge.x, edge.y));
    float vary = hash12(id) * 0.12;
    vec3 tileCol = themed(-0.02 + vary * 0.2, 0.9, 0.5 + vary);
    vec3 groutCol = themed(0.0, 0.3, 0.72);
    vec3 floorCol = mix(groutCol, tileCol, grout);
    // Glaze: a faint sheen on each tile, darker toward its edges.
    floorCol *= 0.9 + 0.12 * smoothstep(0.0, 6.0, min(edge.x, edge.y));
    // Water absorbs red first, so the floor is tinted and dimmed by its depth.
    vec3 water = themed(0.0, 0.9, 0.22);
    vec3 lit = floorCol * (0.45 + 0.3 * caus) + vec3(1.0, 0.98, 0.9) * max(caus - 3.0, vec3(0.0)) * 0.04;
    vec3 col = mix(water, lit, 0.8);
    // Light dapples drifting overhead: shade from the surface's swells.
    col *= 0.85 + 0.15 * smoothstep(-0.6, 0.6, c);
    return laid(col * 0.85, 0.2);
}
