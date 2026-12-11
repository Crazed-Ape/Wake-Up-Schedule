#version 440
// A soft glow round the card's text, in a dark shade of the card's colour, so the letters keep
// their edges over a moving background. FullView.qml puts it on the layers that hold the text.
//
// Each pixel looks around it for the nearest ink (anything drawn in the layer), at three distances
// in twelve directions, and takes the strongest, weaker the further away: a glow that is solid right
// against a stroke and fades out about 5 pixels from it. The layer itself is drawn on top, unchanged.
layout(location = 0) in vec2 qt_TexCoord0;
layout(location = 0) out vec4 fragColor;
layout(std140, binding = 0) uniform buf {
    mat4 qt_Matrix;
    float qt_Opacity;
    vec4 shade;      // the glow's colour, premultiplied: rgb times its strength, and that strength
    vec2 pixel;      // one pixel of the item, as a step in qt_TexCoord0
};
layout(binding = 1) uniform sampler2D source;

void main() {
    vec4 ink = texture(source, qt_TexCoord0);
    float near = 0.0;
    for (int i = 0; i < 12; ++i) {
        float t = float(i) * 0.5235988;   // 30 degrees
        vec2 d = vec2(cos(t), sin(t)) * pixel;
        near = max(near, texture(source, qt_TexCoord0 + d * 1.5).a);
        near = max(near, texture(source, qt_TexCoord0 + d * 3.0).a * 0.75);
        near = max(near, texture(source, qt_TexCoord0 + d * 4.5).a * 0.4);
    }
    // The layer over its glow, both premultiplied.
    fragColor = (ink + shade * near * (1.0 - ink.a)) * qt_Opacity;
}
