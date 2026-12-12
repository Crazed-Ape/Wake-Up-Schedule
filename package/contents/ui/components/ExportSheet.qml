import QtQuick

// What "Save as a picture" photographs: the title, the sleep banner and the
// timeline, with nothing you'd click. It is built off to the side just for
// the photo, so the card on screen never changes while a picture is saved.
Rectangle {
    id: sheet
    required property var theme
    required property var store

    width: 378
    height: column.height
    color: theme.cardBg

    Column {
        id: column
        width: parent.width
        Text {
            textFormat: Text.PlainText
            x: 28; width: parent.width - 56
            topPadding: 16
            text: sheet.store.title
            wrapMode: Text.Wrap
            maximumLineCount: 3; elide: Text.ElideRight
            color: sheet.theme.text
            font.family: sheet.theme.titleFont; font.pixelSize: sheet.theme.fs(28); font.weight: Font.ExtraBold; font.variableAxes: ({ "wght": 800 })
        }
        Item { width: 1; height: 16 }
        SleepBanner {
            x: 19; width: parent.width - 38
            theme: sheet.theme; store: sheet.store
            exporting: true
        }
        Item { width: 1; height: 10 }
        Repeater {
            model: sheet.store.steps
            StepRow { theme: sheet.theme; store: sheet.store; exporting: true }
        }
        EventRow { theme: sheet.theme; store: sheet.store; readOnly: true }
        Item { width: 1; height: 10 }
    }
}
