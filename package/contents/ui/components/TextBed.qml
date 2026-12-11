import QtQuick

// A soft panel behind a block of the card's text, so the text stays readable over a moving
// background. It is the card's own colour, darkened (Theme's `bed`), solid in the middle and fading
// out over `feather` pixels at its edge. Give it the text's area plus a margin; `strength` is how
// solid its middle is, from 0 (not there) to 1.
//
// The fade is drawn as a few rounded rectangles laid one inside the next, each adding a little, so
// it needs no shader and looks the same wherever the card is drawn.
Item {
    id: bed
    required property var theme
    property real strength: 0
    property real feather: 10
    property real radius: 14
    readonly property int steps: 8

    visible: strength > 0.005

    // How solid the bed is after `k` of the layers, from the edge in: an S-curve from 0 to `strength`.
    function cover(k) {
        var t = k / bed.steps
        return bed.strength * t * t * (3 - 2 * t)
    }

    Repeater {
        model: bed.steps
        Rectangle {
            required property int index
            readonly property real inset: bed.feather * index / (bed.steps - 1)
            x: inset; y: inset
            width: Math.max(0, bed.width - 2 * inset)
            height: Math.max(0, bed.height - 2 * inset)
            radius: Math.max(0, bed.radius - inset / 2)
            color: bed.theme.bed
            // This layer's share, so that the layers so far add up to cover(index + 1).
            opacity: {
                var before = bed.cover(index), after = bed.cover(index + 1)
                return before >= 1 ? 0 : (after - before) / (1 - before)
            }
        }
    }
}
