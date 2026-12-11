pragma Singleton
import QtQuick

// Stands in for Kirigami.Units: only the size the settings pages measure their sliders and notes in.
QtObject {
    readonly property int gridUnit: Math.round(fontInfo.height)
    readonly property int smallSpacing: 4
    readonly property int largeSpacing: 8
    readonly property FontMetrics fontInfo: FontMetrics { font: Qt.application.font }
}
