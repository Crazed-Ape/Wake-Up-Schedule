import QtQuick
import QtQuick.Layouts
import QtQuick.Controls as QQC2

// Stands in for Kirigami's FormLayout in the Windows app, so the settings pages shared with Plasma
// (package/contents/ui/config) load unchanged. Each row's Kirigami.FormData.label goes in the left
// column, right-aligned, with the control to its right; a row marked isSection becomes a bold heading
// across both columns. Rows hide together with their control.
GridLayout {
    id: form
    columns: 2
    columnSpacing: 12
    rowSpacing: 8
    width: parent ? parent.width : implicitWidth

    Component {
        id: rowLabel
        QQC2.Label {
            property Item field
            visible: field ? field.visible : true
            Layout.alignment: Qt.AlignRight | Qt.AlignVCenter
            horizontalAlignment: Text.AlignRight
        }
    }
    Component {
        id: sectionLabel
        QQC2.Label {
            property Item field
            property bool first: false
            visible: field ? field.visible : true
            Layout.columnSpan: 2
            Layout.fillWidth: true
            Layout.topMargin: first ? 0 : 16
            font.bold: true
            font.pointSize: Qt.application.font.pointSize + 2
        }
    }

    // Puts a label before each control. The controls are moved after their labels by taking them out of
    // the layout and putting them back, which adds them at the end.
    Component.onCompleted: {
        var items = []
        for (var i = 0; i < children.length; i++) items.push(children[i])
        for (var j = 0; j < items.length; j++) {
            var item = items[j], data = host.formData(item)
            // A drop-down as wide as its longest choice, as in Plasma, instead of cutting it off.
            if (item.implicitContentWidthPolicy !== undefined) item.implicitContentWidthPolicy = QQC2.ComboBox.WidestText
            if (data.isSection) sectionLabel.createObject(form, { text: data.label, field: item, first: j === 0 })
            else rowLabel.createObject(form, { text: data.label, field: item })
            item.parent = null
            item.parent = form
        }
    }
}
