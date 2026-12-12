import QtQuick

// A clock time: big digits, then a small AM or PM.
Row {
    id: clock
    required property var theme
    required property var store
    property int minutes: 0
    property color color: theme.time
    property color periodColor: theme.period
    property real size: 18
    spacing: 3

    readonly property var parts: store.clock(minutes)
    Text {
        id: digits
        textFormat: Text.PlainText
        text: clock.parts.text
        color: clock.color
        font.family: clock.theme.numberFont; font.pixelSize: clock.size; font.weight: Font.DemiBold; font.variableAxes: ({ "wght": 600 })
        font.letterSpacing: 0.2
    }
    Text {
        textFormat: Text.PlainText
        visible: text !== ""
        text: clock.parts.period
        color: clock.periodColor
        anchors.baseline: digits.baseline
        font.family: clock.theme.mono; font.pixelSize: Math.round(clock.size * (clock.theme.largePrint ? 0.7 : 0.6)); font.weight: Font.DemiBold
        font.letterSpacing: 0.5
    }
}
