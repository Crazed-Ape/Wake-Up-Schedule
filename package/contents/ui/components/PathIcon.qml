import QtQuick
import QtQuick.Shapes

// A small line icon drawn from an SVG path, in any colour.
Item {
    id: icon
    property string path
    property real boxWidth: 14
    property real boxHeight: boxWidth
    property color color: "white"
    property real stroke: 1.5
    property bool filled: false

    implicitWidth: boxWidth
    implicitHeight: boxHeight

    Shape {
        anchors.centerIn: parent
        width: icon.boxWidth
        height: icon.boxHeight
        scale: Math.min(icon.width / icon.boxWidth, icon.height / icon.boxHeight)
        preferredRendererType: Shape.CurveRenderer
        ShapePath {
            strokeColor: icon.filled ? "transparent" : icon.color
            strokeWidth: icon.stroke
            fillColor: icon.filled ? icon.color : "transparent"
            capStyle: ShapePath.RoundCap
            joinStyle: ShapePath.RoundJoin
            PathSvg { path: icon.path }
        }
    }
}
