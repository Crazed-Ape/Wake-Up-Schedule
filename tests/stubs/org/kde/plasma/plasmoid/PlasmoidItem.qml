import QtQuick
Item {
    property Component compactRepresentation
    property Component fullRepresentation
    property Component preferredRepresentation
    property bool expanded: false
    property bool activationTogglesExpanded: true
    property bool hideOnWindowDeactivate: true
    property string toolTipMainText
    property string toolTipSubText
    property int toolTipTextFormat: Text.AutoText
    property alias fullItem: fullLoader.item
    property alias compactItem: compactLoader.item
    property real panelThickness: 50
    // The panel sizes the icon from its Layout hints in a later layout pass, as Plasma's panel does, not
    // through a binding, so the icon's own size requests can't loop back through it. A panel on the left
    // or right edge sets the width and gives the icon the height it asks for; a top or bottom one the reverse.
    Loader { id: compactLoader; sourceComponent: parent.compactRepresentation; onLoaded: parent.layoutCompact() }
    function layoutCompact() {
        var it = compactLoader.item
        if (!it) return
        var vertical = Plasmoid.formFactor === 3
        compactLoader.width = vertical ? panelThickness : it.wantedLength
        compactLoader.height = vertical ? it.wantedLength : panelThickness
    }
    Connections { target: compactLoader.item; function onWantedLengthChanged() { Qt.callLater(layoutCompact) } }
    Connections { target: Plasmoid; function onFormFactorChanged() { Qt.callLater(layoutCompact) } }
    onPanelThicknessChanged: Qt.callLater(layoutCompact)
    Loader { id: fullLoader; active: parent.expanded || parent.preferredRepresentation === parent.fullRepresentation; sourceComponent: parent.fullRepresentation; y: 60 }
}
