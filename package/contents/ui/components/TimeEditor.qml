import QtQuick
import "../../code/timeline.js" as TL

// Changes one clock time, three ways:
//   - the buttons step it earlier or later (hold to keep going);
//   - type a time in the middle ("6:10", "610", "6p", "18:10") and press Enter;
//   - scroll over the middle, or press Up/Down in it (Shift: one minute).
// It owns no time itself: it shows `minutes` and reports what was asked.
//
// Typing rules, so the field never surprises you:
//   - clicking puts the cursor where you clicked; nothing is selected for you;
//   - what you type is left exactly as typed until you press Enter or leave;
//   - a small note under the field says how it will be read ("sets 6:40 AM"),
//     or that it isn't a time;
//   - Enter or leaving sets the time; Escape puts the old time back.
Item {
    id: editor
    required property var theme
    required property var store
    property int minutes: 0
    property int bigStep: 30
    property int smallStep: 15
    // What a screen reader calls the time field ("Event time", or the step's name).
    property string name: "Time"
    // Take the keyboard as soon as it opens (it was opened from the keyboard).
    property bool takeFocus: false

    signal nudged(int delta)      // minutes later (+) or earlier (-)
    signal typed(int minutes)     // a clock time, minutes after midnight
    signal escaped()              // Escape with nothing typed: the owner closes the editor

    // Put the keyboard in the time field, with the cursor at the end.
    function focusField() { input.forceActiveFocus(); input.cursorPosition = input.text.length }
    Component.onCompleted: if (takeFocus) Qt.callLater(focusField)

    // Call when a limit stopped the change: the field blinks red.
    function refuse() { refusal.restart() }

    implicitHeight: 31
    implicitWidth: strip.implicitWidth

    Row {
        id: strip
        anchors.horizontalCenter: parent.horizontalCenter
        spacing: 6

        NudgeButton { theme: editor.theme; amount: -editor.bigStep; onNudged: a => editor.nudged(a) }
        NudgeButton { theme: editor.theme; amount: -editor.smallStep; onNudged: a => editor.nudged(a) }

        Rectangle {
            id: field
            width: 104; height: 30; radius: 8
            color: editor.theme.fieldBg
            border.width: 1
            border.color: input.activeFocus ? editor.theme.glowEdge : editor.theme.fieldEdge

            TextInput {
                id: input
                anchors.fill: parent
                horizontalAlignment: TextInput.AlignHCenter
                verticalAlignment: TextInput.AlignVCenter
                color: editor.theme.text
                selectionColor: editor.theme.titleBar
                selectedTextColor: editor.theme.text
                font.family: editor.theme.numberFont; font.pixelSize: editor.theme.fs(15); font.weight: Font.DemiBold; font.variableAxes: ({ "wght": 600 })
                selectByMouse: true
                maximumLength: 9
                activeFocusOnTab: true
                Accessible.role: Accessible.EditableText
                Accessible.name: editor.name + ", type a time"
                Accessible.description: "Up and Down move it " + editor.smallStep + " minutes, Shift one minute. Enter sets it, Escape puts it back."

                // True from your first keystroke until the time is set or put back.
                property bool typing: false
                readonly property int reading: typing ? TL.parseClock(text, editor.minutes) : -1

                function show() { typing = false; text = editor.store.clockLine(editor.minutes) }
                function commit() {
                    if (!typing) return
                    var min = reading
                    if (min < 0) editor.refuse()
                    else if (min !== TL.mod(editor.minutes)) editor.typed(min)
                    show()
                }
                Component.onCompleted: show()
                onTextEdited: typing = true
                onActiveFocusChanged: if (!activeFocus) commit()
                onAccepted: commit()
                // Escape puts back what you typed; with nothing typed, it closes the editor.
                Keys.onEscapePressed: { if (typing) show(); else editor.escaped() }
                Keys.onUpPressed: event => editor.nudged((event.modifiers & Qt.ShiftModifier) ? 1 : editor.smallStep)
                Keys.onDownPressed: event => editor.nudged((event.modifiers & Qt.ShiftModifier) ? -1 : -editor.smallStep)
            }
            WheelHandler {
                acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
                onWheel: wheel => {
                    var step = (wheel.modifiers & Qt.ShiftModifier) ? 1 : editor.smallStep
                    editor.nudged(wheel.angleDelta.y > 0 ? step : -step)
                }
            }
            Rectangle {
                id: flash
                anchors.fill: parent
                radius: parent.radius
                color: "transparent"
                border.width: 2; border.color: editor.theme.danger
                opacity: 0
                SequentialAnimation {
                    id: refusal
                    NumberAnimation { target: flash; property: "opacity"; to: 1; duration: 60 }
                    NumberAnimation { target: flash; property: "opacity"; to: 0; duration: 420 }
                }
            }
            // How what you've typed will be read. It floats, so the card doesn't resize as you type.
            Rectangle {
                visible: input.typing && input.activeFocus
                anchors.horizontalCenter: parent.horizontalCenter
                anchors.top: parent.bottom; anchors.topMargin: 4
                z: 50
                width: note.implicitWidth + 14; height: note.implicitHeight + 6
                radius: 6
                color: "#0d0d15"
                border.width: 1; border.color: input.reading < 0 ? editor.theme.danger : editor.theme.line
                Text {
                    id: note
                    anchors.centerIn: parent
                    text: input.text.trim() === "" ? "type a time" : input.reading < 0 ? "not a time" : "Enter sets " + editor.store.clockLine(input.reading)
                    color: input.reading < 0 && input.text.trim() !== "" ? editor.theme.danger : editor.theme.label
                    font.family: editor.theme.mono; font.pixelSize: editor.theme.fs(10)
                }
            }
        }

        NudgeButton { theme: editor.theme; amount: editor.smallStep; onNudged: a => editor.nudged(a) }
        NudgeButton { theme: editor.theme; amount: editor.bigStep; onNudged: a => editor.nudged(a) }
    }

    // A button, the wheel or another part of the card changed the time: show it,
    // unless you're in the middle of typing one.
    onMinutesChanged: if (!input.typing) input.show()
    Connections { target: editor.store; function onUse24hChanged() { if (!input.typing) input.show() } }
}
