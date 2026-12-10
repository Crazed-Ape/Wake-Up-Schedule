import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM
import org.kde.plasma.plasmoid

// Settings > Updates. (Only this page's settings are listed: see ConfigCard.qml.)
KCM.SimpleKCM {
    property alias cfg_autoUpdateCheck: autoUpdateCheck.checked
    // The Windows app shows these pages too (windows/); there a few words change and Plasma-only parts hide.
    readonly property bool onWindows: Plasmoid.windowsApp === true

    Kirigami.FormLayout {
        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Updates" }
        QQC2.CheckBox {
            id: autoUpdateCheck
            Kirigami.FormData.label: "Check:"
            text: "Look for a newer version once a day, when the card opens"
        }
        Hint { text: onWindows ? "The check asks the project's releases page on GitHub and sends nothing about you. Off: it only checks when you click the version number at the bottom of the card. Updating downloads the new installer and runs it; your schedules and settings stay. This copy's version is on the Windows page." : "The check reads one small file from raw.githubusercontent.com and sends nothing about you. Off: it only checks when you click the version number at the bottom of the card. This copy's version is on the About page." }
    }
}
