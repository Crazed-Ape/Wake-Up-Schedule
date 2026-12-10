import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM
import org.kde.plasma.plasmoid

// Settings > Reminders: desktop pop-ups around bedtime and the morning. (Only this page's settings are listed: see ConfigCard.qml.)
KCM.SimpleKCM {
    property alias cfg_notifyOn: notifyOn.checked
    property alias cfg_notifySoon: notifySoon.value
    property alias cfg_notifyBedtime: notifyBedtime.checked
    property alias cfg_notifyRepeat: notifyRepeat.value
    property alias cfg_notifySteps: notifySteps.checked
    property alias cfg_notifyUrgent: notifyUrgent.checked
    // The Windows app shows these pages too (windows/); there a few words change and Plasma-only parts hide.
    readonly property bool onWindows: Plasmoid.windowsApp === true

    Kirigami.FormLayout {
        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Desktop reminders" }
        QQC2.CheckBox {
            id: notifyOn
            Kirigami.FormData.label: "Reminders:"
            text: "Remind me about bedtime on this computer"
        }
        Hint { text: onWindows ? "None on a night off. They show as Windows notifications; right-click the moon in the tray or on the taskbar > Send a test reminder to try it." : "None on a night off. They use notify-send; right-click the widget > Send a test reminder to try it." }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "At night" }
        RowLayout {
            Kirigami.FormData.label: "Sleep soon:"
            enabled: notifyOn.checked
            QQC2.SpinBox { id: notifySoon; from: 0; to: 180; stepSize: 5 }
            QQC2.Label { text: notifySoon.value === 0 ? "(off)" : "minutes before bedtime"; opacity: 0.7 }
        }
        QQC2.CheckBox { id: notifyBedtime; Kirigami.FormData.label: "At bedtime:"; enabled: notifyOn.checked; text: "Remind me when bedtime comes" }
        RowLayout {
            Kirigami.FormData.label: "After bedtime:"
            enabled: notifyOn.checked
            QQC2.SpinBox { id: notifyRepeat; from: 0; to: 120; stepSize: 5 }
            QQC2.Label { text: notifyRepeat.value === 0 ? "(no repeats)" : "minutes apart, until the alarm"; opacity: 0.7 }
        }
        QQC2.CheckBox { id: notifyUrgent; Kirigami.FormData.label: "Stay on screen:"; visible: !onWindows; enabled: notifyOn.checked; text: "Bedtime reminders stay until I dismiss them" }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "In the morning" }
        QQC2.CheckBox { id: notifySteps; Kirigami.FormData.label: "Steps:"; enabled: notifyOn.checked; text: "Remind me at each step after the alarm" }
    }
}
