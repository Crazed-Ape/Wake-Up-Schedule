import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM
import org.kde.plasma.plasmoid

// Settings > Panel icon: what the icon in the panel shows, its text and moon, its colours and alert,
// and what the mouse does over it. (Only this page's settings are listed: see ConfigCard.qml.)
KCM.SimpleKCM {
    property alias cfg_panelStyle: panelStyle.currentIndex
    property alias cfg_panelContent: panelContent.currentIndex
    property alias cfg_panelCountdown: panelCountdown.checked
    property alias cfg_panelFontSize: panelFontSize.value
    property alias cfg_panelTextGap: panelTextGap.value
    property alias cfg_panelBold: panelBold.checked
    property alias cfg_panelSystemFont: panelSystemFont.checked
    property alias cfg_panelMoonScale: panelMoonScale.value
    property alias cfg_panelGap: panelGap.value
    property alias cfg_panelTextOnMoon: panelTextOnMoon.value
    property alias cfg_panelMoonShadow: panelMoonShadow.value
    property alias cfg_panelTint: panelTint.checked
    property alias cfg_panelAlert: panelAlert.currentIndex
    property alias cfg_panelAlertLead: panelAlertLead.value
    property alias cfg_panelAlertMorning: panelAlertMorning.checked
    property alias cfg_panelMiddleClick: panelMiddleClick.checked
    property alias cfg_panelWheel: panelWheel.checked
    // The Windows app shows these pages too (windows/); there a few words change and Plasma-only parts hide.
    readonly property bool onWindows: Plasmoid.windowsApp === true

    // Which layouts have a moon, text, or text drawn over the moon.
    readonly property bool hasText: panelStyle.currentIndex !== 4
    readonly property bool hasMoon: panelStyle.currentIndex !== 3
    readonly property bool textOnMoon: panelStyle.currentIndex === 2 || panelStyle.currentIndex === 8

    Kirigami.FormLayout {
        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "What it shows" }
        QQC2.ComboBox {
            id: panelStyle
            Kirigami.FormData.label: "Layout:"
            model: [
                "Moon and words  (Sleep 9:50 PM)",
                "Moon and time  (9:50 PM)",
                "Big moon behind the time  (narrowest with a time)",
                "Time only  (9:50 PM)",
                "Moon only",
                "Bedtime over alarm  (two lines)",
                "Time over countdown  (big moon, two lines)",
                "Bedtime, alarm and event in a row",
                "Sleep meter  (hours on the moon, bedtime over alarm)"
            ]
        }
        QQC2.ComboBox {
            id: panelContent
            Kirigami.FormData.label: "Time shown:"
            enabled: hasText
            model: ["Whatever is next (bedtime, then sleep left, then the next step)", "Always the bedtime"]
        }
        QQC2.CheckBox {
            id: panelCountdown
            enabled: hasText
            text: "Before bedtime, count down instead (2h 10m)"
        }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Text" }
        QQC2.SpinBox {
            id: panelFontSize
            Kirigami.FormData.label: "Size:"
            enabled: hasText
            from: 0; to: 32
            textFromValue: value => value === 0 ? (onWindows ? "Fit the taskbar" : "Fit the panel") : value + " px"
            valueFromText: text => parseInt(text) || 0
        }
        QQC2.SpinBox {
            id: panelTextGap
            Kirigami.FormData.label: "Between pieces:"
            enabled: hasText
            from: 0; to: 30
            textFromValue: value => value + " px"
            valueFromText: text => parseInt(text) || 0
        }
        QQC2.CheckBox { id: panelBold; Kirigami.FormData.label: "Style:"; enabled: hasText; text: "Bold" }
        QQC2.CheckBox { id: panelSystemFont; enabled: hasText; text: "Use the desktop's font" }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Moon" }
        SliderRow {
            id: panelMoonScale
            Kirigami.FormData.label: "Size:"
            enabled: hasMoon
            from: 40; to: 100; stepSize: 5; note: onWindows ? "of the taskbar" : "of the panel"
        }
        QQC2.SpinBox {
            id: panelGap
            Kirigami.FormData.label: "Gap to the text:"
            enabled: hasMoon && hasText
            from: -40; to: 40
            textFromValue: value => value + " px"
            valueFromText: text => parseInt(text) || 0
        }
        Hint { text: "Below zero, the text slides over the moon. The moon stays underneath, and the text gets a dark outline so it stays readable." }
        SliderRow {
            id: panelTextOnMoon
            Kirigami.FormData.label: "Text on the moon:"
            enabled: textOnMoon
            from: 20; to: 120; stepSize: 2; note: "of the way down"
        }
        SliderRow {
            id: panelMoonShadow
            Kirigami.FormData.label: "Shadow:"
            enabled: hasMoon && Plasmoid.configuration.effects
            from: 0; to: 100; stepSize: 5
        }
        Hint { visible: !Plasmoid.configuration.effects; text: "The moon's shadow needs Look > Lighting, shadows and animations." }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Colour and alert" }
        QQC2.CheckBox {
            id: panelTint
            Kirigami.FormData.label: "Colour:"
            text: "Colour it by how the night is going"
        }
        Hint { text: (onWindows ? "Off: always white." : "Off: always the panel's own text colour.") + " On: gold moon before bedtime, green fading to red as sleep runs short, mint during the morning routine." }
        QQC2.ComboBox {
            id: panelAlert
            Kirigami.FormData.label: "Alert:"
            model: ["None", "Turn red", "Pulse slowly", "Red and pulsing"]
        }
        RowLayout {
            Kirigami.FormData.label: "Starts:"
            enabled: panelAlert.currentIndex > 0
            QQC2.SpinBox { id: panelAlertLead; from: 0; to: 180; stepSize: 5 }
            QQC2.Label { text: panelAlertLead.value === 0 ? "minutes before bedtime (so: at bedtime)" : "minutes before bedtime"; opacity: 0.7 }
        }
        QQC2.CheckBox {
            id: panelAlertMorning
            enabled: panelAlert.currentIndex > 0
            text: "Also in the morning, once only the event is left"
        }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Mouse" }
        QQC2.CheckBox {
            id: panelMiddleClick
            Kirigami.FormData.label: "Switch schedules:"
            text: "Middle-click the icon for the next one"
        }
        QQC2.CheckBox {
            id: panelWheel
            text: "Scroll over the icon"
        }
    }
}
