import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM
import org.kde.plasma.plasmoid

// Settings > Card: how the card reads, how its buttons move times, and its size.
// Each cfg_ property is tied by Plasma to the entry of the same name in contents/config/main.xml.
// Only this page's settings are listed: Plasma writes back every cfg_ property a page has when
// you press Apply, so listing the card's own data here could undo changes made on the card meanwhile.
KCM.SimpleKCM {
    property alias cfg_use24h: use24h.checked
    property alias cfg_largePrint: largePrint.checked
    property alias cfg_eventButtonSteps: eventButtonSteps.currentIndex
    property alias cfg_rowButtonSteps: rowButtonSteps.currentIndex
    property alias cfg_liveSleepMode: liveSleepMode.currentIndex
    property alias cfg_cardSize: cardSize.currentIndex
    property alias cfg_cardWidth: cardWidth.value
    property alias cfg_cardHeight: cardHeight.value
    property alias cfg_cardOnlyPopup: cardOnlyPopup.checked
    // The Windows app shows these pages too (windows/); there a few words change and Plasma-only parts hide.
    readonly property bool onWindows: Plasmoid.windowsApp === true

    Kirigami.FormLayout {
        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Times" }
        QQC2.CheckBox {
            id: use24h
            Kirigami.FormData.label: "Clock:"
            text: "24-hour (21:50 instead of 9:50 PM)"
        }
        QQC2.ComboBox {
            id: eventButtonSteps
            Kirigami.FormData.label: "Event time buttons:"
            model: ["30 and 15 minutes", "15 and 5 minutes", "10 and 5 minutes", "5 and 1 minutes"]
        }
        QQC2.ComboBox {
            id: rowButtonSteps
            Kirigami.FormData.label: "Step buttons:"
            model: ["30 and 15 minutes", "15 and 5 minutes", "10 and 5 minutes", "5 and 1 minutes"]
        }
        Hint { text: "How far the big and small buttons move a time. Scrolling over a time moves it by the smaller amount; hold Shift for one minute at a time, or type the time." }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Reading" }
        QQC2.CheckBox {
            id: largePrint
            Kirigami.FormData.label: "Small print:"
            text: "Larger and brighter"
        }
        Hint { text: "Makes the card's notes, gaps between steps, captions and the AM or PM beside each time bigger and easier to read. The big times stay as they are. Settings > Panel icon > Text sets the panel's own size." }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Sleep panel" }
        QQC2.ComboBox {
            id: liveSleepMode
            Kirigami.FormData.label: "Goes live:"
            model: ["Never (always the plan)", "Whenever under 8 hours of sleep are left", "Only once the bedtime has passed"]
        }
        Hint { text: "Live shows the sleep you'd get if you fell asleep this minute, counting down. The LIVE / PLAN switch on the sleep panel flips it for the moment." }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Size" }
        QQC2.ComboBox {
            id: cardSize
            Kirigami.FormData.label: "Size:"
            model: ["Fit the content automatically", "The size I set"]
        }
        RowLayout {
            Kirigami.FormData.label: "Width:"
            enabled: cardSize.currentIndex === 1
            QQC2.SpinBox { id: cardWidth; from: 360; to: 1000; stepSize: 20 }
            QQC2.Label { text: cardWidth.value >= 680 ? "px · two columns" : cardWidth.value > 460 ? "px · snaps to 460 or 680" : "px · one column"; opacity: 0.7 }
        }
        RowLayout {
            Kirigami.FormData.label: "Tallest:"
            enabled: cardSize.currentIndex === 1
            QQC2.SpinBox { id: cardHeight; from: 420; to: 1600; stepSize: 20 }
            QQC2.Label { text: "px, then it scrolls"; opacity: 0.7 }
        }
        Hint {
            text: cardSize.currentIndex === 0
                ? "One column, as tall as its content. When that would be taller than the screen, two columns side by side (event and sleep on the left, steps on the right), so nothing needs scrolling."
                : "Or drag a bottom corner of the card. Double-click a corner to go back to fitting automatically."
        }

        Kirigami.Separator { visible: !onWindows; Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Popup window" }
        QQC2.CheckBox {
            id: cardOnlyPopup
            visible: !onWindows
            Kirigami.FormData.label: "Frame:"
            text: "Show only the card, with no frame around it"
        }
        Hint { visible: !onWindows; text: "Uses a window of the widget's own, with room for the card's shadow and glow. If it ever opens in the wrong place or won't take typing, switch this off to get Plasma's standard popup back." }
    }
}
