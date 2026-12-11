import QtQuick

// A night sky inside the card, kept faint. A few of the stars twinkle while
// `twinkling` is on.
Item {
    id: sky
    property int stars: 150
    property int twinklers: 9
    property real radius: 20
    property bool twinkling: true

    // The same sky every time: a tiny seeded random number generator.
    function scatter(seed) {
        var s = seed
        return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646 }
    }

    // Painted once, on a sheet taller than the card ever gets, and shown through
    // this item's clip. So the card changing height never repaints the stars.
    // No star sits within `radius` of the left or right edge, which keeps them
    // inside the card's rounded corners whatever its height.
    clip: true
    Canvas {
        width: parent.width
        height: 1100
        onWidthChanged: requestPaint()
        onPaint: {
            var ctx = getContext("2d"), rnd = sky.scatter(20261114)
            ctx.reset()
            ctx.fillStyle = "#ffffff"
            for (var i = 0; i < sky.stars; i++) {
                ctx.globalAlpha = 0.35 + rnd() * 0.6
                ctx.beginPath()
                ctx.arc(sky.radius + rnd() * (width - 2 * sky.radius), 4 + rnd() * (height - 8), 0.4 + rnd() * 1.1, 0, Math.PI * 2)
                ctx.fill()
            }
        }
    }
    Repeater {
        model: sky.twinklers
        Rectangle {
            id: star
            required property int index
            readonly property var rnd: sky.scatter(977 + index * 131)
            x: sky.radius + rnd() * (sky.width - 2 * sky.radius); y: 50 + rnd() * 600
            width: 2.6; height: 2.6; radius: 1.3
            color: "white"
            opacity: 0
            SequentialAnimation on opacity {
                running: sky.visible && sky.twinkling
                loops: Animation.Infinite
                PauseAnimation { duration: 1500 + star.index * 1370 % 7000 }
                NumberAnimation { to: 1; duration: 700; easing.type: Easing.InOutSine }
                NumberAnimation { to: 0; duration: 700; easing.type: Easing.InOutSine }
                PauseAnimation { duration: 2500 + star.index * 911 % 5000 }
            }
        }
    }
}
