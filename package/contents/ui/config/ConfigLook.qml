import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.kcmutils as KCM
import org.kde.plasma.plasmoid
import "../../code/timeline.js" as TL

// Settings > Look: lighting, shadows, glow and the moving background. (Only this page's settings are listed: see ConfigCard.qml.)
KCM.SimpleKCM {
    property alias cfg_effects: effects.checked
    property alias cfg_lighting: lighting.value
    property alias cfg_cardShadow: cardShadow.value
    property alias cfg_cardShadowSize: cardShadowSize.value
    property alias cfg_cardGlow: cardGlow.value
    property alias cfg_showStars: showStars.checked
    property alias cfg_starStrength: starStrength.value
    // The Windows app shows these pages too (windows/); there a few words change and Plasma-only parts hide.
    readonly property bool onWindows: Plasmoid.windowsApp === true
    property string cfg_background: TL.DEFAULT_BACKGROUND
    property alias cfg_backgroundFlow: backgroundFlow.value
    property alias cfg_backgroundAngle: backgroundAngle.value
    property alias cfg_backgroundMotion: backgroundMotion.value
    property alias cfg_textBoxes: textBoxes.value

    Kirigami.FormLayout {
        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Lighting and shadows" }
        QQC2.CheckBox {
            id: effects
            Kirigami.FormData.label: "Effects:"
            text: "Lighting, shadows and animations"
        }
        SliderRow { id: lighting; Kirigami.FormData.label: "Lighting:"; enabled: effects.checked; from: 0; to: 150; stepSize: 5 }
        SliderRow { id: cardShadow; Kirigami.FormData.label: "Card shadow:"; enabled: effects.checked; from: 0; to: 100; stepSize: 5; note: "dark" }
        SliderRow { id: cardShadowSize; Kirigami.FormData.label: "Shadow size:"; enabled: effects.checked; from: 10; to: 48; stepSize: 2; suffix: " px" }
        SliderRow { id: cardGlow; Kirigami.FormData.label: "Coloured glow:"; enabled: effects.checked; from: 0; to: 100; stepSize: 5 }
        Hint { text: onWindows ? "Changes show as soon as you press Apply. The taskbar moon's shadow is under Taskbar text > Moon." : "Changes show as soon as you press Apply. The card's shadow and glow need Card > Popup window > \"Show only the card\", which leaves clear space around the card to draw them in. The panel moon's shadow is under Panel icon > Moon." }

        Kirigami.Separator { Kirigami.FormData.isSection: true; Kirigami.FormData.label: "Background" }
        QQC2.CheckBox {
            id: showStars
            Kirigami.FormData.label: "Background:"
            text: "A moving background inside the card"
        }
        QQC2.ComboBox {
            Kirigami.FormData.label: "Which:"
            enabled: showStars.checked
            model: TL.BACKGROUNDS.map(b => b.name)
            currentIndex: TL.backgroundIndex(cfg_background)
            onActivated: index => cfg_background = TL.BACKGROUNDS[index].id
        }
        Hint { text: TL.BACKGROUNDS[TL.backgroundIndex(cfg_background)].blurb + "." }
        SliderRow { id: starStrength; Kirigami.FormData.label: "Strength:"; enabled: showStars.checked; from: 5; to: 100; stepSize: 5 }
        SliderRow { id: backgroundFlow; Kirigami.FormData.label: "Flow:"; enabled: showStars.checked; from: -TL.FLOW_LIMIT; to: TL.FLOW_LIMIT; stepSize: 1; suffix: ""; note: value === 0 ? "(still)" : value < 0 ? "(up, before the angle turns it)" : "(down, before the angle turns it)" }
        SliderRow { id: backgroundAngle; Kirigami.FormData.label: "Angle:"; enabled: showStars.checked; from: 0; to: 359; stepSize: 1; suffix: "°"; note: "(" + TL.describeFlow(backgroundFlow.value, value) + ")" }
        SliderRow { id: backgroundMotion; Kirigami.FormData.label: "Animation:"; enabled: showStars.checked; from: 0; to: 100; stepSize: 1; suffix: ""; note: value === 0 ? "(paused)" : "(" + TL.motionRate(value).toFixed(1) + "× its normal pace)" }
        SliderRow { id: textBoxes; Kirigami.FormData.label: "Text boxes:"; enabled: showStars.checked; from: 0; to: 100; stepSize: 5; note: value === 0 ? "(off: the words keep only their soft glow)" : "(the dark boxes behind the words)" }
        Hint { text: "The sparkle button on the card's title bar has all of these too, with a live preview of each background in your colour; it can be open beside the colours. Animations stop while the card is closed, and when Effects is off." }
    }
}
