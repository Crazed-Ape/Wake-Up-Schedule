import QtQuick
import QtQuick.Layouts

// Stands in for Kirigami's Separator. In the settings pages it only ever starts a section, whose heading
// FormLayout.qml draws; this is the thin line under that heading.
Rectangle {
    Layout.columnSpan: 2
    Layout.fillWidth: true
    implicitHeight: 1
    color: Qt.rgba(0.5, 0.5, 0.5, 0.35)
}
