import QtQuick
import "../../code/timeline.js" as TL

// The card's moving background: one of the shaders in contents/shaders, coloured from the card's
// colour. It drifts in the direction the Flow and Angle controls set, and its effect plays at the
// pace the Animation control sets. Both only run while `running` is on.
//
// Where shaders can't run (software rendering, or a shader that fails to load), it falls back to
// the old painted night sky, which needs neither.
Item {
    id: backdrop
    required property var theme
    property string kind: TL.DEFAULT_BACKGROUND
    property real strength: 0.35          // 0 to 1
    property real flow: 0                 // -100 (up, fast) to 100 (down, fast), before the angle turns it
    property real angle: 0                // degrees, clockwise
    property real motion: TL.DEFAULT_MOTION
    property bool running: true
    // False while the card is put away: the clocks are tidied then, where no one can see a jump.
    property bool awake: true
    property real corner: 20
    property real zoom: 1
    // A fixed moment to show instead of the running clock (the small previews), or -1.
    property real still: -1

    // The effect's clock, in seconds at normal pace, and how far the background has travelled.
    property real phase: 20
    property real travelX: 0
    property real travelY: 0
    readonly property real speed: TL.flowSpeed(flow)
    readonly property var heading: TL.flowHeading(angle)
    readonly property real rate: TL.motionRate(motion)

    readonly property bool usingShader: GraphicsInfo.api !== GraphicsInfo.Software && shader.status !== ShaderEffect.Error

    onAwakeChanged: if (!awake) { phase = phase % 3600; travelX = travelX % 8192; travelY = travelY % 8192 }

    FrameAnimation {
        running: backdrop.running && backdrop.visible && backdrop.still < 0 && backdrop.usingShader
                 && (backdrop.rate > 0 || backdrop.speed !== 0)
        onTriggered: {
            var dt = Math.min(frameTime, 0.1)   // after a stall, carry on rather than leap
            backdrop.phase += dt * backdrop.rate
            if (backdrop.speed !== 0) {
                backdrop.travelX += backdrop.heading.x * backdrop.speed * dt
                backdrop.travelY += backdrop.heading.y * backdrop.speed * dt
            }
        }
    }

    ShaderEffect {
        id: shader
        anchors.fill: parent
        visible: backdrop.usingShader
        // Read by the shader by name (see tools/build_shaders.py).
        property real phase: backdrop.still >= 0 ? backdrop.still : backdrop.phase
        property real strength: backdrop.strength
        property real corner: backdrop.corner
        property real zoom: backdrop.zoom
        property size size: Qt.size(width, height)
        property point flow: Qt.point(backdrop.travelX, backdrop.travelY)
        property vector4d tone: Qt.vector4d(backdrop.theme.h / 360, backdrop.theme.s / 100, backdrop.theme.l / 100, 0)
        fragmentShader: Qt.resolvedUrl("../../shaders/" + TL.cleanBackground(backdrop.kind) + ".frag.qsb")
        onStatusChanged: if (status === ShaderEffect.Error) console.warn("wakeup: background", backdrop.kind, "failed:", log)
    }

    Loader {
        anchors.fill: parent
        active: !backdrop.usingShader
        sourceComponent: Starfield {
            opacity: Math.max(0.05, backdrop.strength) * 0.6
            radius: backdrop.corner
            twinkling: backdrop.running
        }
    }
}
