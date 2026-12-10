import QtQuick
import QtQuick.Controls as QQC2
import QtQuick.Layouts

// The settings window: the Plasma widget's own six pages (package/contents/ui/config), loaded unchanged
// with the stand-ins in windows/stand-ins, plus a Windows page. Like Plasma's settings window, each page's
// cfg_ properties are filled from the saved settings when it opens, and written back on OK or Apply, so
// a page only ever writes its own settings.
QQC2.ApplicationWindow {
    id: win
    title: "Wake-Up Schedule settings"
    width: 860
    height: 680
    minimumWidth: 620
    minimumHeight: 420
    visible: false

    readonly property string shared: "../../package/contents/ui/config/"
    readonly property var pages: [
        { name: "Card", file: shared + "ConfigCard.qml" },
        { name: "Taskbar text", file: shared + "ConfigPanel.qml" },
        { name: "Look", file: shared + "ConfigLook.qml" },
        { name: "Calendar", file: shared + "ConfigCalendar.qml" },
        { name: "Reminders", file: shared + "ConfigReminders.qml" },
        { name: "Updates", file: shared + "ConfigUpdates.qml" },
        { name: "Windows", file: "ConfigWindows.qml" }
    ]
    property int current: 0
    // Goes up each time the window opens, so every page reads the settings afresh.
    property int round: 0

    function showPage(index) {
        if (!visible) round++
        current = Math.max(0, Math.min(pages.length - 1, index))
        show()
        raise()
        requestActivate()
        host.bringToFront(win)
    }
    function fill(page) {
        host.configNames(page).forEach(function (name) {
            if (appSettings.isKnown(name)) page["cfg_" + name] = appSettings[name]
        })
    }
    function apply() {
        for (var i = 0; i < pages.length; i++) {
            var page = pageAt(i)
            if (!page) continue
            host.configNames(page).forEach(function (name) {
                if (appSettings.isKnown(name) && appSettings[name] !== page["cfg_" + name]) appSettings[name] = page["cfg_" + name]
            })
            if (typeof page.applyExtra === "function") page.applyExtra()
        }
        appSettings.sync()
    }
    // The loaded page at an index, for the self-test.
    function pageAt(index) { var loader = loaders.itemAt(index); return loader ? loader.item : null }

    RowLayout {
        anchors.fill: parent
        spacing: 0
        ListView {
            id: list
            Layout.fillHeight: true
            Layout.preferredWidth: 180
            model: win.pages
            currentIndex: win.current
            topMargin: 12
            delegate: QQC2.ItemDelegate {
                required property var modelData
                required property int index
                width: ListView.view.width
                text: modelData.name
                font.pointSize: Qt.application.font.pointSize + 1
                highlighted: index === win.current
                onClicked: win.current = index
            }
        }
        Rectangle { Layout.fillHeight: true; implicitWidth: 1; color: Qt.rgba(0.5, 0.5, 0.5, 0.3) }
        StackLayout {
            id: stack
            Layout.fillWidth: true
            Layout.fillHeight: true
            currentIndex: win.current
            Repeater {
                id: loaders
                model: win.pages
                Loader {
                    required property var modelData
                    required property int index
                    property int loadedRound: -1
                    // A page loads the first time it's shown after the window opens.
                    active: win.visible && (index === win.current || loadedRound === win.round)
                    source: modelData.file
                    onLoaded: { loadedRound = win.round; win.fill(item) }
                    onActiveChanged: if (!active) loadedRound = -1
                }
            }
        }
    }

    footer: QQC2.ToolBar {
        RowLayout {
            anchors.fill: parent
            anchors.margins: 6
            Item { Layout.fillWidth: true }
            QQC2.Button { text: "OK"; highlighted: true; onClicked: { win.apply(); win.close() } }
            QQC2.Button { text: "Apply"; onClicked: win.apply() }
            QQC2.Button { text: "Cancel"; onClicked: win.close() }
        }
    }
}
