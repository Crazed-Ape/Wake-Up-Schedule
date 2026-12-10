import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami

// A slider with its value written beside it. It shrinks with the window instead of being cut off.
RowLayout {
    property alias value: slider.value
    property alias from: slider.from
    property alias to: slider.to
    property alias stepSize: slider.stepSize
    property string suffix: "%"
    property string note: ""          // after the number, such as "of the panel"
    QQC2.Slider {
        id: slider
        Layout.fillWidth: true
        Layout.minimumWidth: Kirigami.Units.gridUnit * 6
        Layout.maximumWidth: Kirigami.Units.gridUnit * 14
    }
    QQC2.Label {
        text: Math.round(slider.value) + parent.suffix + (parent.note ? " " + parent.note : "")
        Layout.minimumWidth: Kirigami.Units.gridUnit * 3
    }
}
