import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM
import "../../package/contents/ui/config"
import "../../package/contents/code/version.js" as Version

// Settings > Windows: the taskbar text's place, starting with Windows, and where the log is.
// Built like the shared pages (same stand-ins), with the settings from windows/config/windows.xml.
KCM.SimpleKCM {
    property alias cfg_taskbarText: taskbarText.checked
    property alias cfg_taskbarTextShift: taskbarTextShift.value
    // Starting with Windows lives in Windows' own list of startup apps, not in the settings file.
    function applyExtra() { if (host.startWithWindows !== startup.checked) host.startWithWindows = startup.checked }

    Kirigami.FormLayout {
        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Taskbar" }
        QQC2.CheckBox {
            id: taskbarText
            Kirigami.FormData.label: "Taskbar text:"
            text: "Show the moon and its text on the taskbar"
        }
        RowLayout {
            Kirigami.FormData.label: "Move it left:"
            enabled: taskbarText.checked
            QQC2.SpinBox { id: taskbarTextShift; from: 0; to: 1200; stepSize: 10 }
            QQC2.Label { text: "pixels, to clear other icons"; opacity: 0.7 }
        }
        Hint { text: "It sits just left of the clock and the tray icons, and looks the way Settings > Taskbar text says. Windows has no official place for text on the taskbar, so an update to Windows could move or hide it; the moon in the tray always works, and right-clicking either one gives the same menu." }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Starting" }
        QQC2.CheckBox {
            id: startup
            Kirigami.FormData.label: "Start:"
            text: "Start Wake-Up Schedule when I sign in to Windows"
            checked: host.startWithWindows
        }
        Hint { text: "It starts in the tray, without opening the card, so reminders and the taskbar text are there from the moment you sign in." }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "About" }
        QQC2.Label { Kirigami.FormData.label: "Version:"; text: "v" + host.version }
        RowLayout {
            Kirigami.FormData.label: "Log:"
            QQC2.Label { text: host.logPath; elide: Text.ElideMiddle; Layout.maximumWidth: Kirigami.Units.gridUnit * 18 }
            QQC2.Button { text: "Open its folder"; onClicked: Qt.openUrlExternally(host.logFolderUrl) }
        }
        Hint { text: "What the app noticed while running, for working out a problem. It holds no schedule or calendar contents." }
        RowLayout {
            Kirigami.FormData.label: "Source:"
            QQC2.Label { text: "free software, under the GPL-3.0 or later" }
            QQC2.Button { text: "Open its page"; onClicked: Qt.openUrlExternally(Version.PAGE_URL) }
        }
        Hint { text: "Your schedules and settings stay on this PC. The app goes online for two things: to read your calendar's link, if you gave it one, and to look on GitHub for a newer version, which sends nothing about you (Settings > Updates turns the daily look off)." }
        RowLayout {
            Kirigami.FormData.label: "Made with:"
            QQC2.Label { text: "Qt 6, under the LGPL-3.0" }
            // The licence texts sit beside this page in the installed folder (windows\licenses).
            QQC2.Button { text: "Licences"; onClicked: Qt.openUrlExternally(Qt.resolvedUrl("../licenses/")) }
        }
        Hint { text: "Wake-Up Schedule uses Qt's libraries, unchanged. The Licences folder has the GPL's text, Qt's licence, where its source is, and the notices for the fonts and backgrounds." }
    }
}
