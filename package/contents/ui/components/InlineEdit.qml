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
    // What a screen reader calls it ("Rename Wake up", "Schedule name").
    property string name
    signal edited(string text)

    // Tab reaches it to rename from the keyboard, and Tab leaves it again (it doesn't type a tab).
    activeFocusOnTab: !readOnly
    Accessible.role: Accessible.EditableText
    Accessible.name: name
    Keys.onTabPressed: nextItemInFocusChain(true).forceActiveFocus(Qt.TabFocusReason)
    Keys.onBacktabPressed: nextItemInFocusChain(false).forceActiveFocus(Qt.BacktabFocusReason)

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
