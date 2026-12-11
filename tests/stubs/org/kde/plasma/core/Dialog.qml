import QtQuick
// Stands in for Plasma's borderless window: shows its main item under the panel strip.
Item {
    enum BackgroundHints { NoBackground, StandardBackground, SolidBackground }
    enum WindowType { Normal, AppletPopup }
    default property alias mainItem: holder.data
    property var visualParent
    property int location
    property int type
    property int backgroundHints
    property bool hideOnWindowDeactivate
    property int flags
    property int activations: 0
    function requestActivate() { activations++ }
    y: 60
    Item { id: holder }
}
