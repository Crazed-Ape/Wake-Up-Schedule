import QtQuick
import QtQuick.Window
import "../../package/contents/ui"

// The moon and text on the taskbar, like the Plasma widget's panel icon: the same CompactView, with the
// same nine layouts and settings (Settings > Taskbar text).
//
// Windows has no supported place for this, so it's a small borderless window kept on top of the taskbar,
// just left of the notification area (above it, on a taskbar at the side of the screen). It checks where
// the taskbar is every second, so it follows the taskbar, the screen and a restarted Explorer; it hides
// while the taskbar is tucked away or a full-screen app is in front. On a light taskbar it sits on a dark
// pill, so its colours stay readable.
Window {
    id: win
    required property var theme
    required property var store
    required property var updater
    required property var app
    required property var menu

    title: "Wake-Up Schedule taskbar text"
    flags: Qt.FramelessWindowHint | Qt.Tool | Qt.WindowStaysOnTopHint | Qt.WindowDoesNotAcceptFocus
    color: "transparent"
    // Shown and hidden by hand rather than bound, since Windows can hide a tool window by itself.
    readonly property bool wanted: app.cfg.taskbarText && placed && !hiddenForFullScreen
    onWantedChanged: wanted ? show() : hide()

    property bool placed: false
    property bool hiddenForFullScreen: false
    property bool lightBar: false
    property string edge: "bottom"
    readonly property bool vertical: edge === "left" || edge === "right"
    readonly property int pillPad: lightBar ? 8 : 2

    // Where it went last, for the self-test.
    property var lastBar: ({})

    function place() {
        var bar = host.taskbar()
        lastBar = bar
        if (!bar.found || bar.autoHidden) { placed = false; return }
        edge = bar.edge
        lightBar = host.taskbarIsLight()
        hiddenForFullScreen = host.fullScreenAppInFront()
        var shift = Math.max(0, app.cfg.taskbarTextShift), gap = 6
        if (vertical) {
            width = Math.round(bar.width)
            height = Math.ceil(compact.wantedLength) + pillPad * 2
            x = Math.round(bar.x)
            y = Math.max(Math.round(bar.y), Math.round(bar.trayY - height - gap - shift))
        } else {
            height = Math.round(bar.height)
            width = Math.ceil(compact.wantedLength) + pillPad * 2
            y = Math.round(bar.y)
            x = Math.max(Math.round(bar.x), Math.round(bar.trayX - width - gap - shift))
        }
        placed = true
        if (wanted && !visible) show()
        host.keepOnTop(win)
    }

    Timer {
        interval: 1000
        running: win.app.cfg.taskbarText
        repeat: true
        triggeredOnStart: true
        onTriggered: win.place()
    }
    // The taskbar can come forward without taking the focus (no hook sees that): back on top within half a second.
    Timer {
        interval: 500
        running: win.visible
        repeat: true
        onTriggered: host.keepOnTop(win)
    }
    // Clicking the taskbar brings it to the front, over this window: put this back on top at once.
    Connections {
        target: host
        function onTaskbarRaised() { host.keepOnTop(win) }
    }
    Component.onCompleted: host.watchTaskbar(win)
    // A new layout or text changes its length: place it again straight away.
    Connections {
        target: compact
        function onWantedLengthChanged() { if (win.placed) Qt.callLater(win.place) }
    }

    Rectangle {   // the pill behind it on a light taskbar
        visible: win.lightBar
        anchors.fill: parent
        anchors.margins: win.vertical ? 4 : 6
        radius: 8
        color: Qt.rgba(0.06, 0.07, 0.13, 0.88)
        border.width: 1
        border.color: Qt.rgba(1, 1, 1, 0.08)
    }

    CompactView {
        id: compact
        x: win.vertical ? 0 : win.pillPad
        y: win.vertical ? win.pillPad : 0
        width: win.vertical ? win.width : win.width - win.pillPad * 2
        height: win.vertical ? win.height - win.pillPad * 2 : win.height
        theme: win.theme
        store: win.store
        layout: win.app.cfg.panelStyle
        vertical: win.vertical
        tint: win.app.cfg.panelTint
        bold: win.app.cfg.panelBold
        fontSize: win.app.cfg.panelFontSize
        moonScale: win.app.cfg.panelMoonScale
        moonGap: win.app.cfg.panelGap
        moonShadow: win.app.cfg.panelMoonShadow
        textGap: win.app.cfg.panelTextGap
        textOnMoon: win.app.cfg.panelTextOnMoon
        middleClickSwitches: win.app.cfg.panelMiddleClick
        wheelSwitches: win.app.cfg.panelWheel
        systemFont: win.app.cfg.panelSystemFont ? Qt.application.font.family : ""
        textColor: "#ffffff"
        // What's behind the text: the dark pill on a light taskbar, Windows' dark taskbar otherwise. The panel
        // view keeps its colours readable against it.
        panelColor: win.lightBar ? Qt.rgba(0.06, 0.07, 0.13, 1) : "#202020"
        updateWaiting: win.updater.available
        alert: win.store.alert
        alertRed: win.app.cfg.panelAlert === 1 || win.app.cfg.panelAlert === 3
        alertPulse: win.app.cfg.panelAlert === 2 || win.app.cfg.panelAlert === 3
        onClicked: win.app.toggle()
    }
    // Right-click: the tray's menu. It's opened at the taskbar text (with no item to open it at, Qt's native
    // Windows menu has no window and crashes), with the text made the foreground window first, as Windows
    // needs for a menu to close when you click elsewhere.
    MouseArea {
        anchors.fill: parent
        acceptedButtons: Qt.RightButton
        onClicked: { host.bringToFront(win); win.menu.open(compact) }
    }
}
