// Shared by every background. tools/build_shaders.py puts the header (the inputs, below) and this
// file in front of each background's own file, then compiles the result with qsb.
//
// Inputs, set by components/Backdrop.qml:
//   size      the item's size in pixels
//   flow      how far the background has travelled, in pixels (the Flow and Angle controls)
//   phase     the effect's own clock, in seconds at normal speed (the Animation control)
//   strength  0 to 1 (the Strength control)
//   tone      the card's colour: hue 0 to 1, saturation 0 to 1, lightness 0 to 1
//   corner    the card's corner radius, in pixels; nothing is drawn outside it
//   zoom      1 on the card; more in the small previews, so they show more of the pattern
//
// Every background defines `vec4 paint(vec2 px)`, returning a colour and how opaque it is
// (not premultiplied). main() below rounds the corners, dithers and premultiplies.

const float PI = 3.14159265;
const float TAU = 6.28318531;

// ---- hashing (no sine, so it holds up far from the origin) ----
// hash12, hash22 and hash32 are Dave Hoskins' "Hash without Sine" (https://www.shadertoy.com/view/4djSRW),
// used under the MIT License, whose notice goes with them:
//
//   Copyright (c)2014 David Hoskins.
//
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
//   associated documentation files (the "Software"), to deal in the Software without restriction,
//   including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
//   and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so,
//   subject to the following conditions:
//
//   The above copyright notice and this permission notice shall be included in all copies or substantial
//   portions of the Software.
//
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
//   LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN
//   NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
//   WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
//   SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
//
// The compiled backgrounds (package/contents/shaders/*.qsb) keep no comments, so NOTICE.md lists it too.
float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
}
vec3 hash32(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.xxy + p3.yzz) * p3.zyx);
}

// ---- noise ----
// Gradient noise, about -1 to 1, with quintic smoothing so its slopes are smooth too.
float gnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 ga = hash22(i) * 2.0 - 1.0;
    vec2 gb = hash22(i + vec2(1.0, 0.0)) * 2.0 - 1.0;
    vec2 gc = hash22(i + vec2(0.0, 1.0)) * 2.0 - 1.0;
    vec2 gd = hash22(i + vec2(1.0, 1.0)) * 2.0 - 1.0;
    float a = dot(ga, f), b = dot(gb, f - vec2(1.0, 0.0));
    float c = dot(gc, f - vec2(0.0, 1.0)), d = dot(gd, f - vec2(1.0, 1.0));
    return 1.45 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// Each octave is turned and scaled, which hides the grid.
const mat2 OCTAVE = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p) {
    float sum = 0.0, amp = 0.5;
    for (int i = 0; i < 5; i++) { sum += amp * gnoise(p); p = OCTAVE * p + vec2(1.7, 9.2); amp *= 0.5; }
    return sum;
}
float fbm3(vec2 p) {
    float sum = 0.0, amp = 0.5;
    for (int i = 0; i < 3; i++) { sum += amp * gnoise(p); p = OCTAVE * p + vec2(1.7, 9.2); amp *= 0.5; }
    return sum;
}

// ---- colour ----
vec3 hsl2rgb(float h, float s, float l) {
    vec3 rgb = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    return l + s * (rgb - 0.5) * (1.0 - abs(2.0 * l - 1.0));
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// The card's hue, turned by `dh` (in turns), at the card's saturation times `ds`, and lightness `l`.
vec3 themed(float dh, float ds, float l) { return hsl2rgb(fract(tone.x + dh + 1.0), clamp(tone.y * ds, 0.0, 1.0), l); }
// How colourful the card's colour is, 0 (grey) to 1, for scaling rainbow effects with it.
float vivid() { return smoothstep(0.02, 0.55, tone.y); }
// Pulls a colour's hue toward the card's, keeping its brightness. amount 0: unchanged; 1: all card hue.
vec3 colorize(vec3 c, float amount) {
    vec3 tint = hsl2rgb(tone.x, clamp(tone.y * 1.3, 0.0, 1.0), 0.5);
    tint *= luma(c) / max(luma(tint), 0.001);
    vec3 grey = vec3(luma(c));
    return mix(mix(grey, c, vivid()), tint, amount);
}

// Light of one wavelength (nanometres) as linear RGB, a smooth fit to the eye's response.
vec3 wavelengthRGB(float w) {
    float r = exp(-pow((w - 600.0) / 42.0, 2.0)) + 0.32 * exp(-pow((w - 440.0) / 22.0, 2.0));
    float g = exp(-pow((w - 548.0) / 44.0, 2.0));
    float b = exp(-pow((w - 452.0) / 30.0, 2.0));
    return vec3(r, g, b);
}
// The colour a thin film reflects (soap, an oxide layer), `d` nanometres thick with refractive
// index `n`, lit by white light: each wavelength's two reflections add or cancel by the path
// difference between them. A very thin film reflects nothing (it looks black).
vec3 thinFilm(float d, float n) {
    vec3 sum = vec3(0.0), norm = vec3(0.0);
    for (int i = 0; i < 9; i++) {
        float w = 405.0 + 290.0 * (float(i) + 0.5) / 9.0;
        vec3 eye = wavelengthRGB(w);
        sum += eye * (0.5 - 0.5 * cos(4.0 * PI * n * d / w));
        norm += eye;
    }
    return sum / norm;
}

// Light to be added over the card, as a colour and an opacity that give the same result when blended.
vec4 glow(vec3 light) {
    float a = clamp(max(light.r, max(light.g, light.b)), 0.0, 1.0);
    return vec4(light / max(a, 0.0001), a);
}

// A full-cover background laid over the card at the Strength setting. `calm` is how bright its
// detail is at the lowest strength: busy patterns sit low by default, so the card's small text
// stays easy to read, and come up to full colour at 100%.
// The curve is steep, so most of the range from the default (35%) up is for turning it up.
float rise() { return strength * sqrt(strength); }
vec4 laid(vec3 col, float calm) {
    return vec4(col * mix(calm, 1.0, rise()), mix(0.55, 1.0, strength));
}

// ---- shape ----
// 1 inside the card's rounded rectangle, 0 outside, with a soft one-pixel edge.
float cornerMask(vec2 px) {
    vec2 half_ = size * 0.5;
    vec2 q = abs(px - half_) - (half_ - corner);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
    return clamp(0.5 - d, 0.0, 1.0);
}
// Where a pixel is in the background's own world: zoomed, and moved by the flow.
// `depth` below 1 moves slower, for parallax.
vec2 world(vec2 px, float depth) { return (px - size * 0.5) * zoom + size * 0.5 - flow * depth; }
