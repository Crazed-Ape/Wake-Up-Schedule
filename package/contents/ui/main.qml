import QtQuick
import QtQuick.Layouts
import org.kde.kirigami as Kirigami
import org.kde.plasma.core as PlasmaCore
import org.kde.plasma.plasmoid

// Wake-Up Schedule, a Plasma 6 panel widget.
//
// How it fits together:
//   code/timeline.js   every rule about times and steps, with no UI (tests/ covers it)
//   code/version.js    where the repo is, and how version numbers compare
//   ui/Store.qml       the state: loads and saves settings, knows the time, applies changes
//   ui/Theme.qml       every colour and font, worked out from the chosen colour
//   ui/Updater.qml     checks the repo for a newer version and installs it
//   ui/CompactView     the moon and text in the panel
//   ui/FullView        the card, built from ui/components
//   config/            the saved settings (main.xml) and the settings window
//
// In a panel the card opens in a window of the widget's own, because Plasma's
// standard popup always draws a frame around its contents and the card is
// meant to stand alone. Settings > Card > Popup window switches back to the standard popup.
// On the desktop there is no popup: the card itself is the widget.
PlasmoidItem {
    id: root

    Plasmoid.backgroundHints: PlasmaCore.Types.NoBackground | PlasmaCore.Types.ConfigurableBackground // plasma-only
    Plasmoid.icon: "weather-clear-night" // plasma-only
    Plasmoid.onActivated: root.toggle() // plasma-only
    // Right-click the widget for the night switch, without opening the card.
    Plasmoid.contextualActions: [ PlasmaCore.Action { text: "Night off (no wake-up for " + schedule.weekdayName(schedule.night.weekday) + ")"; icon.name: "weather-clear-night"; checkable: true; checked: schedule.nightOff; onTriggered: schedule.toggleNight() }, PlasmaCore.Action { text: "Back to the calendar (drop my time)"; icon.name: "edit-undo"; visible: schedule.ownTime !== null; onTriggered: schedule.clearOwnTime() }, PlasmaCore.Action { text: "Read the calendar now"; icon.name: "view-calendar"; visible: calendar.wanted; onTriggered: calendar.refresh() }, PlasmaCore.Action { text: "Send a test reminder"; icon.name: "notifications"; visible: root.cfg.notifyOn; onTriggered: reminders.send("Wake-Up Schedule", "Reminders work. " + schedule.headline.long, root.cfg.notifyUrgent) } ] // plasma-only

    readonly property var cfg: Plasmoid.configuration
    readonly property bool inPanel: Plasmoid.formFactor === PlasmaCore.Types.Horizontal || Plasmoid.formFactor === PlasmaCore.Types.Vertical
    readonly property bool ownWindow: inPanel && cfg.cardOnlyPopup
    readonly property bool open: ownWindow ? (windowLoader.item ? windowLoader.item.visible : false) : (expanded || !inPanel)
    property bool pinned: false
    // The count-up on the event time plays once, the first time the card opens.
    property bool introPlayed: false
    signal firstOpen()

    preferredRepresentation: inPanel ? compactRepresentation : fullRepresentation
    activationTogglesExpanded: false
    hideOnWindowDeactivate: !pinned
    // Plain text: the sub text carries the calendar's event title, which anyone who sends an invite writes.
    toolTipTextFormat: Text.PlainText
    toolTipMainText: schedule.schedules.length > 1 ? schedule.title.replace(/\n/g, " ") + " (" + (schedule.activeIndex + 1) + " of " + schedule.schedules.length + ")" : "Wake-Up Schedule"
    toolTipSubText: (schedule.nightOff ? schedule.headline.long : schedule.headline.long + "\n" + schedule.liveEventLabel + " at " + schedule.clockLine(schedule.liveEventMin) + (schedule.ownTime ? " (your time, this once)" : schedule.fromCalendar ? " (from your calendar)" : ""))
                    + (updates.cloneReady ? "\nYour clone has a newer copy to install" : updates.available ? "\nVersion " + updates.latest + " is available" : "")

    function toggle() {
        if (ownWindow) windowLoader.item.visible = !windowLoader.item.visible
        else expanded = !expanded
    }
    function close() {
        if (ownWindow) windowLoader.item.visible = false
        else expanded = false
    }
    function openSettings() {
        Plasmoid.internalAction("configure").trigger()
    }
    // Anything else that asks Plasma to expand the widget gets the card's own window instead.
    onExpandedChanged: if (expanded && ownWindow) { expanded = false; windowLoader.item.visible = true }
    onOpenChanged: {
        if (!open) { schedule.putAway(); return }
        updates.checkIfDue()
        updates.checkClone()
        if (!introPlayed) { introPlayed = true; firstOpen() }
    }

    Theme {
        id: look
        h: schedule.colors.h; s: schedule.colors.s; l: schedule.colors.l
        fx: root.cfg.effects
        light: root.cfg.lighting / 100
        largePrint: root.cfg.largePrint
        overMotion: root.cfg.showStars
    }
    CalendarFeed {
        id: calendar
        cfg: root.cfg
    }
    Store {
        id: schedule
        cfg: root.cfg
        active: root.open
        calendarWanted: calendar.wanted
        calendarEvents: calendar.events
        calendarProblem: calendar.problem
        calendarSynced: calendar.lastSync
    }
    Notifier { id: reminders }
    Connections {
        target: schedule
        function onRemind(title, body, urgent) { reminders.send(title, body, urgent) }
    }
    Updater {
        id: updates
        cfg: root.cfg
        installed: Plasmoid.metaData.version
    }

    compactRepresentation: CompactView {
        theme: look
        store: schedule
        layout: root.cfg.panelStyle
        vertical: Plasmoid.formFactor === PlasmaCore.Types.Vertical
        tint: root.cfg.panelTint
        bold: root.cfg.panelBold
        fontSize: root.cfg.panelFontSize
        moonScale: root.cfg.panelMoonScale
        moonGap: root.cfg.panelGap
        moonShadow: root.cfg.panelMoonShadow
        textGap: root.cfg.panelTextGap
        textOnMoon: root.cfg.panelTextOnMoon
        middleClickSwitches: root.cfg.panelMiddleClick
        wheelSwitches: root.cfg.panelWheel
        systemFont: root.cfg.panelSystemFont ? Kirigami.Theme.defaultFont.family : ""
        textColor: Kirigami.Theme.textColor
        panelColor: Kirigami.Theme.backgroundColor
        updateWaiting: updates.available || updates.cloneReady
        alert: schedule.alert
        alertRed: root.cfg.panelAlert === 1 || root.cfg.panelAlert === 3
        alertPulse: root.cfg.panelAlert === 2 || root.cfg.panelAlert === 3
        Layout.minimumWidth: vertical ? -1 : wantedLength
        Layout.preferredWidth: vertical ? -1 : wantedLength
        Layout.maximumWidth: vertical ? -1 : wantedLength
        Layout.minimumHeight: vertical ? wantedLength : -1
        Layout.preferredHeight: vertical ? wantedLength : -1
        Layout.maximumHeight: vertical ? wantedLength : -1
        onClicked: root.toggle()
    }

    // The card, set up the same way wherever it is shown.
    component Card: FullView {
        id: face
        theme: look
        store: schedule
        updater: updates
        pinned: root.pinned
        showStars: root.cfg.showStars
        starStrength: root.cfg.starStrength
        background: root.cfg.background
        backgroundFlow: root.cfg.backgroundFlow
        backgroundAngle: root.cfg.backgroundAngle
        backgroundMotion: root.cfg.backgroundMotion
        textBoxes: root.cfg.textBoxes
        sleepFolded: root.cfg.sleepFolded
        onLookEdited: (key, value) => root.cfg[key] = value
        shadowStrength: root.cfg.cardShadow
        glowStrength: root.cfg.cardGlow
        shadowSize: root.cfg.cardShadowSize
        sizeMode: root.cfg.cardSize
        manualWidth: root.cfg.cardWidth
        manualHeight: root.cfg.cardHeight
        onResized: (w, h) => { if (w < 0) root.cfg.cardSize = 0; else { root.cfg.cardWidth = w; root.cfg.cardHeight = h; root.cfg.cardSize = 1 } }
        showing: root.open
        onPinClicked: root.pinned = !root.pinned
        onSettingsClicked: root.openSettings()
        onCloseRequested: root.close()
        Connections { target: root; function onFirstOpen() { face.playIntro() } }
    }

    // On the desktop, or in Plasma's standard popup.
    fullRepresentation: Card {
        pinned: root.inPanel && root.pinned
        // Fitting itself: exactly its size. Set by hand: Plasma's popup (and the desktop) may resize it
        // between the narrowest and widest the layout allows, never taller than its content.
        readonly property bool byHand: sizeMode === 1
        Layout.minimumWidth: byHand ? narrowest : implicitWidth
        Layout.preferredWidth: implicitWidth
        Layout.maximumWidth: byHand ? widest : implicitWidth
        Layout.minimumHeight: Math.min(implicitHeight, 420)
        Layout.preferredHeight: implicitHeight
        Layout.maximumHeight: byHand ? contentHeight : implicitHeight
    }

    // In a panel: a borderless, see-through window that holds only the card and its shadow.
    Loader {
        id: windowLoader
        active: root.ownWindow
        sourceComponent: PlasmaCore.Dialog {
            visible: false
            visualParent: root
            location: Plasmoid.location
            type: PlasmaCore.Dialog.AppletPopup
            backgroundHints: PlasmaCore.Dialog.NoBackground
            hideOnWindowDeactivate: !root.pinned
            flags: Qt.WindowStaysOnTopHint
            onVisibleChanged: if (visible) Qt.callLater(requestActivate)
            mainItem: Card {
                shadowRoom: true
                width: implicitWidth
                height: implicitHeight
            }
        }
    }
}
