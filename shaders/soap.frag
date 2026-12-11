// Soap film: the skin of a giant soap bubble, seen against the dark. Its colours are real
// thin-film interference: light reflecting off the film's front and back adds or cancels by
// wavelength, so each thickness shows its own colour. Gravity drains the film into slowly sinking
// bands, while surface tension stirs it into swirls (the Marangoni effect). Where it thins to a few
// nanometres it turns black, just before a bubble would burst.

vec4 paint(vec2 px) {
    float t = phase;
    vec2 w = world(px, 1.0);
    vec2 p = w / 430.0;
    // Swirling: vortices that drift and turn, made by warping the plane with slowly moving noise.
    vec2 q = vec2(fbm3(p + vec2(0.0, 0.06 * t)), fbm3(p + vec2(4.7, 1.9) - vec2(0.05 * t, 0.0)));
    vec2 r = vec2(fbm(p + 1.9 * q + vec2(1.3, 7.1) + 0.04 * t), fbm(p + 1.9 * q + vec2(6.2, 2.4) - 0.035 * t));
    float swirl = fbm(p * 1.3 + 2.1 * r);
    // Thickness in nanometres: bands stacked by gravity (thicker lower down), sinking as it drains,
    // bent by the swirls.
    float band = w.y / 330.0 + 0.9 * swirl + 0.45 * r.x - 0.05 * t;
    float d = 260.0 + 210.0 * sin(TAU * band) + 90.0 * fbm3(p * 2.5 + r * 2.0);
    d = max(d, 0.0);
    vec3 film = thinFilm(d, 1.33);
    // Thin spots go black: the film reflects nothing below about 30 nm.
    float black = smoothstep(55.0, 20.0, d);
    film *= 1.0 - black;
    // Fine turbulence threads through the colour, like the streaks in a real film.
    film *= 0.9 + 0.2 * smoothstep(-0.4, 0.6, gnoise(w / 22.0 + r * 5.0));
    // A real film's colours are deep; stretch the contrast so they read that way on a dark card.
    film = pow(film, vec3(1.5)) * 1.6;
    film = colorize(film, 0.16);
    // The film is clear: what we see is its reflection of a soft window light, strongest at the top.
    vec2 uv = px / size;
    float lit = 0.55 + 0.45 * smoothstep(1.1, 0.0, uv.y) ;
    float window = exp(-pow((uv.x - 0.28) * 3.0, 2.0) - pow((uv.y - 0.18) * 4.0, 2.0));
    vec3 col = film * lit * 0.85 + vec3(0.9, 0.95, 1.0) * window * 0.07;
    return laid(themed(0.0, 0.6, 0.03) + col, 0.16);
}
