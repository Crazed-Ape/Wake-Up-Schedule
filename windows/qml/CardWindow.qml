import QtQuick
import QtQuick.Window
import "../../package/contents/ui"

// The card in a borderless, see-through window of its own, opened by the tray or the taskbar text and
// placed in the corner by the notification area, like Windows' own flyouts. It goes away when you click
// elsewhere, unless it's pinned, and stays anchored to its corner as it grows and shrinks.
Window {
    id: win
    required property var theme
    required property var store
    required property var updater
    required property var app

    title: "Wake-Up Schedule"
    flags: Qt.FramelessWindowHint | Qt.Tool | (app.pinned ? Qt.WindowStaysOnTopHint : 0)
    color: "transparent"
    width: face.implicitWidth
    height: face.implicitHeight

    // When it last went away by losing focus: a click on the tray or taskbar text that took the focus
    // away from it shouldn't open it again straight after.
    property double hiddenAt: 0
    // Which corner it's held to (set by showNear), so it grows away from the taskbar.
    property bool fromBottom: true
    property bool fromRight: true
    property real cornerX: 0
    property real cornerY: 0

    function toggle() {
        if (visible) hide()
        else if (Date.now() - hiddenAt > 400) showNear()
    }
    function showNear() {
        var bar = host.taskbar(), gap = 12, pad = face.pad
        var ax = bar.areaX, ay = bar.areaY, aw = bar.areaWidth, ah = bar.areaHeight
        fromRight = bar.edge !== "left"
        fromBottom = bar.edge !== "top"
        // The card's own edge (inside its shadow) sits `gap` pixels in from the work area's corner.
        cornerX = fromRight ? ax + aw - gap + pad : ax + gap - pad
        cornerY = fromBottom ? ay + ah - gap + pad : ay + gap - pad
        follow()
        show()
        raise()
        requestActivate()
        host.bringToFront(win)
    }
    function follow() {
        x = Math.round(fromRight ? cornerX - width : cornerX)
        y = Math.round(fromBottom ? cornerY - height : cornerY)
    }
    onWidthChanged: if (visible) follow()
    onHeightChanged: if (visible) follow()
    onActiveChanged: if (!active && visible && !app.pinned) { hiddenAt = Date.now(); hide() }

    FullView {
        id: face
        width: implicitWidth
        height: implicitHeight
        theme: win.theme
        store: win.store
        updater: win.updater
        shadowRoom: true
        showing: win.visible
        pinned: win.app.pinned
        showStars: win.app.cfg.showStars
        starStrength: win.app.cfg.starStrength
        background: win.app.cfg.background
        backgroundFlow: win.app.cfg.backgroundFlow
        backgroundAngle: win.app.cfg.backgroundAngle
        backgroundMotion: win.app.cfg.backgroundMotion
        textBoxes: win.app.cfg.textBoxes
        sleepFolded: win.app.cfg.sleepFolded
        onLookEdited: (key, value) => win.app.cfg[key] = value
        shadowStrength: win.app.cfg.cardShadow
        glowStrength: win.app.cfg.cardGlow
        shadowSize: win.app.cfg.cardShadowSize
        sizeMode: win.app.cfg.cardSize
        manualWidth: win.app.cfg.cardWidth
        manualHeight: win.app.cfg.cardHeight
        onResized: (w, h) => {
            if (w < 0) win.app.cfg.cardSize = 0
            else { win.app.cfg.cardWidth = w; win.app.cfg.cardHeight = h; win.app.cfg.cardSize = 1 }
        }
        onPinClicked: win.app.pinned = !win.app.pinned
        onSettingsClicked: win.app.openSettings(0)
        onCloseRequested: win.hide()
        Connections { target: win.app; function onFirstOpen() { face.playIntro() } }
    }
}
