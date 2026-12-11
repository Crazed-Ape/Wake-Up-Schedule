import QtQuick
import QtQuick.Controls as QQC2

// Stands in for KCMUtils' SimpleKCM: a settings page that scrolls when it's taller than the window.
QQC2.ScrollView {
    id: page
    default property alias content: holder.data
    // Windows' own style moves the page's edge in when the scroll bar shows. If the page's width followed
    // that edge, a page tall enough to scroll would get narrower, rewrap its hints and change its own
    // height, which decides whether the bar shows: a binding loop. So the bar's room stays free always.
    readonly property real barRoom: QQC2.ScrollBar.vertical ? QQC2.ScrollBar.vertical.width : 0
    contentWidth: availableWidth
    contentHeight: holder.implicitHeight
    clip: true
    Item {
        id: holder
        x: 20; y: 16
        width: page.width - page.leftPadding - page.barRoom - 40
        implicitHeight: childrenRect.height + 32
    }
}
