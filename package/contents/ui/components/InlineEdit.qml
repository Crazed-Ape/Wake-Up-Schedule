import QtQuick

// A piece of text you can click and retype (a row's name, the title).
//
// The rule that keeps typing predictable: while you are typing in it, the
// field belongs to you. Nothing outside writes into it, moves the cursor or
// rebuilds it. It reports every change through edited(), and only takes
// `value` back in once you've left it.
TextEdit {
    id: field
    property string value
    property int maxLines: 3
    signal edited(string text)

    wrapMode: TextEdit.Wrap
    selectByMouse: !readOnly
    activeFocusOnPress: !readOnly
    height: Math.min(contentHeight, Math.ceil(font.pixelSize * 1.45 * maxLines))
    clip: true

    function takeValue() { if (text !== value) text = value }
    Component.onCompleted: takeValue()
    onValueChanged: if (!activeFocus) takeValue()
    onActiveFocusChanged: if (!activeFocus) takeValue()
    onTextChanged: if (activeFocus && text !== value) edited(text)

    Keys.onReturnPressed: focus = false
    Keys.onEnterPressed: focus = false
    Keys.onEscapePressed: focus = false
}
