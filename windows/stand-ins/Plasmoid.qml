pragma Singleton
import QtQuick

// Stands in for Plasma's Plasmoid in the settings pages: its configuration is the Windows app's settings.
// windowsApp lets a shared page leave out what only applies inside Plasma (on Plasma it's undefined).
QtObject {
    readonly property var configuration: appSettings
    readonly property bool windowsApp: true
}
