pragma Singleton
import QtQuick

// Stands in for Kirigami.Theme. The notes under settings use smallFont; on Windows it's the normal size
// (they're already greyed out), so nothing in the settings is hard to read.
QtObject {
    readonly property font defaultFont: Qt.application.font
    readonly property font smallFont: Qt.application.font
}
