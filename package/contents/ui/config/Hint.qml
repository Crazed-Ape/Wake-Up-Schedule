import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami

// A short grey explanation under a setting. It wraps to the window, so nothing is cut off.
QQC2.Label {
    Layout.fillWidth: true
    Layout.maximumWidth: Kirigami.Units.gridUnit * 24
    wrapMode: Text.WordWrap
    opacity: 0.7
    font: Kirigami.Theme.smallFont
}
