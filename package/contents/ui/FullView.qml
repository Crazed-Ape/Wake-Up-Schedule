import QtQuick
import QtCore
import QtQuick.Window
import "components"
import "components/Icons.js" as Icons

// The card. This is the whole popup: there is nothing around it except, when
// `shadowRoom` is on, clear space for its shadow.
Item {
    id: view
    required property var theme
    required property var store
    required property var updater
    property bool pinned: false
    // The moving background (Settings > Look, or the backgrounds button): showStars turns it on.
    property bool showStars: true
    property real starStrength: 35      // 5 to 100
    property string background: "stars"
    property real backgroundFlow: 0     // -100 to 100
    property real backgroundAngle: 0    // 0 to 359
    property real backgroundMotion: 50  // 0 to 100
    // How solid the panels behind the text are, 0 (none) to 100 (as before): the TextBeds and the
    // When to Sleep box. The glow round the letters stays, so the words stay readable.
    property real textBoxes: 100
    // The When to Sleep box folded to one row (its chevron button, saved like the other look settings).
    property bool sleepFolded: false
    // Over a moving background the text gets a soft dark panel behind each block (TextBed) and a dark
    // glow round its letters, so even the small print keeps 4.5:1 however bright the background gets.
    // The panels grow more solid as Strength goes up: 0.3 up to 35, then with it, to 0.85 from 90.
    readonly property real bedStrength: showStars ? Math.max(0.3, Math.min(0.85, Math.max(5, Math.min(100, starStrength)) / 100 - 0.05)) * Math.max(0, Math.min(100, textBoxes)) / 100 : 0
    // The glow needs a shader, so it stays off where they can't run, and after one fails to load.
    property bool glowFailed: false
    readonly property bool glowOn: showStars && !glowFailed && GraphicsInfo.api !== GraphicsInfo.Software
    Component {
        id: textGlow
        ShaderEffect {
            // Read by shaders/effects/textglow.frag by name.
            property vector4d shade: Qt.vector4d(view.theme.textGlow.r * 0.92, view.theme.textGlow.g * 0.92, view.theme.textGlow.b * 0.92, 0.92)
            property size pixel: Qt.size(1 / Math.max(1, width), 1 / Math.max(1, height))
            fragmentShader: Qt.resolvedUrl("../shaders/effects/textglow.frag.qsb")
            onStatusChanged: if (status === ShaderEffect.Error) { console.warn("wakeup: text glow failed:", log); view.glowFailed = true }
        }
    }
    // A background setting changed on the card (key is its name in config/main.xml).
    signal lookEdited(string key, var value)
    // True in the widget's own window, where there's clear space to cast a shadow into.
    property bool shadowRoom: false
    // True while the popup is on screen. Animations only run then.
    property bool showing: true
    signal pinClicked()
    signal settingsClicked()
    signal closeRequested()

    // ---- size and layout ----
    // sizeMode 0: fit the content by itself (one column, or two when one would need scrolling);
    // 1: the size set by hand (dragging a corner, or Settings), with two columns from twoAt wide.
    property int sizeMode: 0
    property int manualWidth: 380
    property int manualHeight: 860
    signal resized(int w, int h)          // a corner was dragged (w < 0: back to fitting itself)
    readonly property int narrowest: 360
    readonly property int oneColumn: 380
    readonly property int widest: 1000
    readonly property int twoAt: 680      // this wide or more: two columns
    readonly property int columnMax: 460  // a column never gets wider than this; extra room is margin
    property real screenHeight: Screen.desktopAvailableHeight > 0 ? Screen.desktopAvailableHeight : 900
    readonly property real screenRoom: Math.max(420, screenHeight * 0.9)
    // Widths between one column's widest and two columns' narrowest are snapped out of when dragging.
    function snapWidth(w) {
        w = Math.max(narrowest, Math.min(widest, Math.round(w)))
        if (w > columnMax && w < twoAt) w = (w - columnMax < twoAt - w) ? columnMax : twoAt
        return w
    }
    // Fitting itself: two columns once one column would be taller than the screen allows.
    // Worked out a moment after anything changes (not as a binding: the layout it picks changes
    // the sizes it reads), with a little slack so it can't flip back and forth at the edge.
    property bool fitTwo: false
    function oneColumnHeight() { return cardColumn.height - body.height + leftCol.height + rightCol.height }
    function checkFit() {
        var need = oneColumnHeight(), room = screenRoom - pad * 2
        fitTwo = fitTwo ? need > room - 24 : need > room
    }
    onScreenRoomChanged: Qt.callLater(checkFit)
    onPadChanged: Qt.callLater(checkFit)
    Connections { target: leftCol; function onHeightChanged() { Qt.callLater(view.checkFit) } }
    Connections { target: rightCol; function onHeightChanged() { Qt.callLater(view.checkFit) } }
    Connections { target: cardColumn; function onHeightChanged() { Qt.callLater(view.checkFit) } }
    property real dragWidth: -1            // while a corner is being dragged
    property real dragHeight: -1
    readonly property int wantedWidth: dragWidth > 0 ? dragWidth : sizeMode === 1 ? snapWidth(manualWidth) : fitTwo ? 2 * oneColumn : oneColumn
    readonly property real heightLimit: dragHeight > 0 ? dragHeight : sizeMode === 1 ? Math.min(Math.max(420, manualHeight), screenRoom) : screenRoom
    // The card's width: what the window gives it (Plasma's popup can be resized by Plasma), else what it wants.
    readonly property real cardWidth: Math.max(narrowest, (width > 0 ? width : wantedWidth + pad * 2) - pad * 2)
    readonly property bool twoColumns: cardWidth >= twoAt
    readonly property real contentHeight: cardColumn.height
    // The shadow under the card: 0 to 100 each, and its size in pixels.
    property real shadowStrength: 60
    property real glowStrength: 50
    property int shadowSize: 26
    readonly property int pad: shadowRoom && theme.fx && (shadowStrength > 0 || glowStrength > 0) ? shadowSize : 0
    implicitWidth: wantedWidth + pad * 2
    implicitHeight: Math.min(cardColumn.height, heightLimit - pad * 2) + pad * 2

    function playIntro() { eventTime.playIntro() }
    onShowingChanged: if (showing && theme.fx) arrive.restart()

    focus: true
    Keys.onEscapePressed: {
        // The keyboard comes back to the card itself, so it isn't left on a part that just closed.
        if (store.selectedIndex >= 0 || store.editingEvent || store.pickingColor || store.pickingBackground || store.managingSchedules) { store.clearSelection(); store.pickingColor = false; store.pickingBackground = false; store.managingSchedules = false; view.forceActiveFocus() }
        else closeRequested()
    }
    // Ctrl+Z presses the message's Undo while it shows (a rename field's own Ctrl+Z comes first).
    Keys.onPressed: event => {
        if (event.key === Qt.Key_Z && (event.modifiers & Qt.ControlModifier) && toast.canAct) { toast.act(); event.accepted = true }
    }

    // ---- saving a picture ----
    // The picture is taken of a copy built off to the side (ExportSheet), so
    // nothing on the card moves, hides or resizes while it happens.
    function saveImage() { if (!sheetLoader.active) sheetLoader.active = true }
    // A folder's URL as a plain path: "file:///home/demo/Pictures" is "/home/demo/Pictures", and on Windows
    // "file:///C:/Users/demo/My%20Pictures" is "C:/Users/demo/My Pictures" (spaces and the like decoded).
    function localPath(url) { return decodeURIComponent(String(url).replace(/^file:\/\/(\/(?=[A-Za-z]:))?/, "")) }
    Item {
        width: 0; height: 0
        clip: true
        Loader {
            id: sheetLoader
            active: false
            sourceComponent: ExportSheet { theme: view.theme; store: view.store }
            onLoaded: shutter.start()
        }
    }
    Timer {
        id: shutter
        interval: 120
        onTriggered: {
            var sheet = sheetLoader.item
            var folder = view.localPath(StandardPaths.writableLocation(StandardPaths.PicturesLocation))
            var home = view.localPath(StandardPaths.writableLocation(StandardPaths.HomeLocation))
            var name = "wake-up-schedule-" + Qt.formatDateTime(new Date(), "yyyy-MM-dd-HHmmss") + ".png"
            var taken = sheet && sheet.grabToImage(function (result) {
                // No Pictures folder (it can be missing on a fresh system): the home folder instead.
                var where = result.saveToFile(folder + "/" + name) ? "Pictures" : result.saveToFile(home + "/" + name) ? "your home folder" : ""
                sheetLoader.active = false
                toast.show(where ? "Saved to " + where + ": " + name : "Couldn't save the picture to " + folder)
            }, Qt.size(sheet.width * 2, sheet.height * 2))
            if (!taken) { sheetLoader.active = false; toast.show("Couldn't take the picture") }
        }
    }

    Connections {
        target: view.store
        function onNotice(message, canUndo) {
            if (canUndo) toast.show(message, "Undo", function () { view.store.undo() })
            else toast.show(message)
        }
    }

    SoftShadow {
        visible: view.pad > 0
        anchors.fill: parent
        spread: view.pad
        radius: 20
        glow: view.theme.glow
        darkness: view.shadowStrength / 100
        glowStrength: view.glowStrength / 100
    }

    Item {
        id: card
        x: view.pad; y: view.pad
        width: view.cardWidth
        height: (view.height > 0 ? view.height : view.implicitHeight) - view.pad * 2
        transformOrigin: Item.Bottom
        ParallelAnimation {
            id: arrive
            NumberAnimation { target: card; property: "opacity"; from: 0; to: 1; duration: 170; easing.type: Easing.OutCubic }
            NumberAnimation { target: card; property: "scale"; from: 0.965; to: 1; duration: 220; easing.type: Easing.OutCubic }
        }

        Rectangle {   // the card's body: a touch lighter at the top, as if lit from above
            anchors.fill: parent
            radius: 20
            border.width: 1; border.color: view.theme.line
            gradient: Gradient {
                GradientStop { position: 0; color: view.theme.lift(view.theme.cardBg, 1.18) }
                GradientStop { position: 1; color: view.theme.sink(view.theme.cardBg, 1.12) }
            }
        }
        Backdrop {
            x: 1; y: 1; width: parent.width - 2; height: parent.height - 2
            visible: view.showStars
            theme: view.theme
            kind: view.background
            strength: Math.max(5, Math.min(100, view.starStrength)) / 100
            flow: view.backgroundFlow
            angle: view.backgroundAngle
            motion: view.backgroundMotion
            corner: 19
            running: view.showing && view.theme.fx
            awake: view.showing
        }

        Flickable {
            id: scroller
            anchors.fill: parent
            contentWidth: width
            contentHeight: cardColumn.height
            clip: contentHeight > height
            interactive: contentHeight > height
            boundsBehavior: Flickable.StopAtBounds

            // Clicking empty space puts away whatever was being edited.
            MouseArea {
                width: scroller.contentWidth; height: scroller.contentHeight
                onClicked: { view.forceActiveFocus(); view.store.clearSelection() }
            }

            Column {
                id: cardColumn
                width: parent.width

                // ---- title bar ----
                Item {
                    width: parent.width; height: 44
                    Rectangle {
                        anchors.fill: parent; anchors.margins: 1; anchors.bottomMargin: 0
                        radius: 19
                        gradient: Gradient {
                            GradientStop { position: 0; color: view.theme.lift(view.theme.titleBar, 1.22) }
                            GradientStop { position: 0.55; color: view.theme.titleBar }
                            GradientStop { position: 1; color: view.theme.titleBar }
                        }
                        Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 19; color: view.theme.sink(view.theme.titleBar, 1.06)
                            gradient: Gradient {
                                GradientStop { position: 0; color: view.theme.titleBar }
                                GradientStop { position: 1; color: view.theme.sink(view.theme.titleBar, 1.12) }
                            }
                        }
                        Rectangle { x: 16; y: 1; width: parent.width - 32; height: 1; color: view.theme.shine }
                    }
                    Rectangle { anchors.bottom: parent.bottom; x: 1; width: parent.width - 2; height: 1; color: view.theme.titleBarLine }
                    Rectangle { anchors.top: parent.bottom; x: 1; width: parent.width - 2; height: 7
                        gradient: Gradient { GradientStop { position: 0; color: view.theme.shade } GradientStop { position: 1; color: "transparent" } } }

                    Row {
                        x: 12; anchors.verticalCenter: parent.verticalCenter
                        spacing: 7
                        CircleButton {
                            theme: view.theme
                            iconPath: Icons.pin
                            on: view.pinned
                            tip: view.pinned ? "Pinned: stays open" : "Keep open"
                            name: "Keep open"; toggle: true
                            onClicked: view.pinClicked()
                        }
                        CircleButton {
                            theme: view.theme
                            iconPath: Icons.drop
                            on: view.store.pickingColor
                            tip: "Colours"
                            toggle: true
                            onClicked: view.store.pickingColor = !view.store.pickingColor
                        }
                        CircleButton {
                            theme: view.theme
                            iconPath: Icons.sparkle
                            on: view.store.pickingBackground
                            tip: "Background: pick one, and set how it moves"
                            name: "Background"; toggle: true
                            onClicked: view.store.pickingBackground = !view.store.pickingBackground
                        }
                    }
                    Text {
                        anchors.centerIn: parent
                        text: "WAKE-UP SCHEDULE"
                        color: view.theme.bright
                        style: view.theme.fx ? Text.Raised : Text.Normal
                        styleColor: Qt.rgba(0, 0, 0, 0.35)
                        // Small enough to fit between three buttons on each side, even at the narrowest card.
                        font.family: view.theme.mono; font.pixelSize: view.theme.fs(12); font.letterSpacing: 1.2
                    }
                    Row {
                        anchors.right: parent.right; anchors.rightMargin: 12; anchors.verticalCenter: parent.verticalCenter
                        spacing: 7
                        CircleButton {
                            theme: view.theme
                            iconPath: Icons.save
                            tip: "Save as a picture"
                            onClicked: view.saveImage()
                        }
                        CircleButton {
                            visible: view.updater.canRestartShell
                            theme: view.theme
                            iconPath: Icons.restart
                            tip: "Restart the Plasma shell"
                            onClicked: toast.show("Restart the Plasma shell? Panels blink for a few seconds.", "Restart", function () { view.updater.restartShell() })
                        }
                        CircleButton {
                            theme: view.theme
                            iconPath: Icons.sliders
                            tip: "Settings"
                            onClicked: view.settingsClicked()
                        }
                    }
                }

                ColorDrawer {
                    x: 1; width: parent.width - 2
                    theme: view.theme; store: view.store
                }
                BackgroundDrawer {
                    x: 1; width: parent.width - 2
                    theme: view.theme; store: view.store
                    shown: view.showStars
                    kind: view.background
                    strength: view.starStrength
                    flow: view.backgroundFlow
                    angle: view.backgroundAngle
                    motion: view.backgroundMotion
                    boxes: view.textBoxes
                    onEdited: (key, value) => view.lookEdited(key, value)
                }

                // ---- title, and the schedules behind it ----
                Item {
                    width: parent.width
                    height: title.height + 16 + setsLine.height + 12
                    readonly property bool several: view.store.schedules.length > 1

                    TextBed {
                        theme: view.theme; strength: view.bedStrength
                        width: Math.min(parent.width - 24, Math.max(title.contentWidth, setsLine.width) + 40)
                        x: Math.round((parent.width - width) / 2)
                        y: title.y - 8
                        // 14 below the schedules line, more than the fade, so it sits on the solid middle.
                        height: setsLine.y + setsLine.height + 14 - y
                    }
                    InlineEdit {
                        id: title
                        layer.enabled: view.glowOn; layer.effect: textGlow
                        x: 40; y: 16
                        width: parent.width - 80
                        maxLines: 2
                        value: view.store.title
                        horizontalAlignment: TextEdit.AlignHCenter
                        color: view.theme.text
                        selectionColor: view.theme.titleBar
                        selectedTextColor: view.theme.text
                        font.family: view.theme.titleFont; font.pixelSize: view.theme.fs(28); font.weight: Font.ExtraBold; font.variableAxes: ({ "wght": 800 })
                        onEdited: text => view.store.setTitle(text)
                        name: "Schedule name"
                    }
                    // With more than one schedule saved: step through them.
                    Repeater {
                        model: parent.several ? [-1, 1] : []
                        Item {
                            id: stepper
                            required property int modelData
                            x: modelData < 0 ? 10 : parent.width - 36
                            y: title.y + title.height / 2 - 13
                            width: 26; height: 26
                            Rectangle {
                                anchors.fill: parent; radius: 13
                                color: stepArea.containsMouse ? view.theme.buttonBg : "transparent"
                                border.width: 1; border.color: stepArea.containsMouse ? view.theme.bright : "transparent"
                            }
                            PathIcon {
                                anchors.centerIn: parent
                                width: 14; height: 14
                                path: stepper.modelData < 0 ? Icons.chevronLeft : Icons.chevronRight
                                stroke: 1.8
                                color: stepArea.containsMouse ? view.theme.text : view.theme.accentSoft
                            }
                            MouseArea {
                                id: stepArea
                                anchors.fill: parent
                                hoverEnabled: true
                                cursorShape: Qt.PointingHandCursor
                                onClicked: { view.forceActiveFocus(); view.store.switchTo((view.store.activeIndex + stepper.modelData + view.store.schedules.length) % view.store.schedules.length) }
                            }
                            Press {
                                id: stepPress
                                theme: view.theme; ringRadius: 16
                                name: stepper.modelData < 0 ? "Previous schedule" : "Next schedule"
                                onActivated: view.store.switchTo((view.store.activeIndex + stepper.modelData + view.store.schedules.length) % view.store.schedules.length)
                            }
                            Tip { theme: view.theme; shown: stepArea.containsMouse || stepPress.activeFocus; text: stepper.modelData < 0 ? "Previous schedule" : "Next schedule" }
                        }
                    }
                    Row {
                        id: setsLine
                        layer.enabled: view.glowOn; layer.effect: textGlow
                        anchors.horizontalCenter: parent.horizontalCenter
                        y: title.y + title.height + 6
                        spacing: 4
                        Text {
                            text: parent.parent.several ? "schedule " + (view.store.activeIndex + 1) + " of " + view.store.schedules.length : "schedules"
                            color: setsArea.containsMouse || view.store.managingSchedules ? view.theme.text : view.theme.accentSoft
                            font.family: view.theme.mono; font.pixelSize: view.theme.fs(10); font.letterSpacing: 0.6
                        }
                        PathIcon {
                            anchors.verticalCenter: parent.verticalCenter
                            width: 9; height: 9
                            path: Icons.chevronDown; stroke: 1.8
                            rotation: view.store.managingSchedules ? 180 : 0
                            color: setsArea.containsMouse || view.store.managingSchedules ? view.theme.text : view.theme.accentSoft
                        }
                    }
                    MouseArea {
                        id: setsArea
                        anchors.fill: setsLine; anchors.margins: -6
                        hoverEnabled: true
                        cursorShape: Qt.PointingHandCursor
                        onClicked: { view.forceActiveFocus(); view.store.managingSchedules = !view.store.managingSchedules }
                    }
                    Press {
                        id: setsPress
                        theme: view.theme
                        anchors.fill: setsLine
                        name: "Schedules: save, switch and remove"
                        description: parent.several ? "Schedule " + (view.store.activeIndex + 1) + " of " + view.store.schedules.length : ""
                        role: Accessible.ButtonDropDown
                        checkable: true; checked: view.store.managingSchedules
                        onActivated: view.store.managingSchedules = !view.store.managingSchedules
                    }
                    Tip { theme: view.theme; target: setsLine; shown: setsArea.containsMouse || setsPress.activeFocus; text: "Save, switch and remove schedules" }
                }

                ScheduleDrawer {
                    x: 1; width: parent.width - 2
                    theme: view.theme; store: view.store
                }

                // ---- the plan: one column, or two side by side (event and sleep left, steps right) ----
                Item {
                    id: body
                    width: parent.width
                    readonly property bool two: view.twoColumns
                    readonly property real colW: two ? Math.min(view.columnMax, (width - 1) / 2) : Math.min(width, view.columnMax)
                    height: two ? Math.max(leftCol.height, rightCol.height) : leftCol.height + rightCol.height
                    // Behind the event time's text (the sleep banner has its own panel), and behind the steps.
                    TextBed {
                        theme: view.theme; strength: view.bedStrength
                        x: leftCol.x + eventTime.textArea.x - 18; y: leftCol.y + eventTime.y + eventTime.textArea.y - 10
                        width: eventTime.textArea.width + 36; height: eventTime.textArea.height + 20
                    }
                    TextBed {
                        theme: view.theme; strength: view.bedStrength
                        opacity: rightCol.opacity
                        // 8 past the first and last rows, so they sit on the solid middle, not the fade.
                        // Drawn under both columns and the version line, so the overhang hides nothing.
                        x: rightCol.x + 8; y: rightCol.y + (body.two ? 8 : 0) - 8
                        width: rightCol.width - 16; height: rightCol.height - (body.two ? 10 : 2) + 16
                    }
                    Column {
                        id: leftCol
                        width: body.colW
                        x: body.two ? Math.round(body.width / 2) - body.colW : Math.round((body.width - body.colW) / 2)
                        EventTime {
                            id: eventTime
                            // Not while its time is being typed: the note under the box floats past its edge.
                            layer.enabled: view.glowOn && !view.store.editingEvent; layer.effect: textGlow
                            width: parent.width
                            theme: view.theme; store: view.store
                        }
                        Rectangle { x: 1; width: parent.width - 2; height: 1; color: view.theme.line }
                        Rectangle { x: 1; width: parent.width - 2; height: 1; color: view.theme.fx ? Qt.rgba(1, 1, 1, 0.04) : "transparent" }
                        Item { width: 1; height: 15 }
                        // On a night off the plan stays visible and editable, just quieter.
                        SleepBanner {
                            x: 20; width: parent.width - 40
                            opacity: view.store.nightOff ? 0.38 : 1
                            Behavior on opacity { NumberAnimation { duration: 180 } }
                            theme: view.theme; store: view.store
                            lively: view.showing
                            boxes: Math.max(0, Math.min(100, view.textBoxes)) / 100
                            folded: view.sleepFolded
                            onFoldClicked: view.lookEdited("sleepFolded", !view.sleepFolded)
                        }
                        Item { width: 1; height: body.two ? 16 : 10 }
                    }
                    // Between the two columns.
                    Rectangle {
                        visible: body.two
                        x: Math.round(body.width / 2); y: 14
                        width: 1; height: body.height - 28
                        color: view.theme.line
                    }
                    Column {
                        id: rightCol
                        layer.enabled: view.glowOn; layer.effect: textGlow
                        width: body.colW
                        x: body.two ? Math.round(body.width / 2) + 1 : leftCol.x
                        y: body.two ? 0 : leftCol.height
                        opacity: view.store.nightOff ? 0.38 : 1
                        Behavior on opacity { NumberAnimation { duration: 180 } }
                        Item { width: 1; height: body.two ? 16 : 0 }

                        Repeater {
                            model: view.store.steps
                            StepRow { theme: view.theme; store: view.store }
                        }
                        // ---- add a step ----
                        Item {
                            width: parent.width; height: 26
                            Rectangle {
                                id: add
                                anchors.centerIn: parent
                                width: 20; height: 20; radius: 10
                                readonly property bool lit: addArea.containsMouse && view.store.canAdd
                                opacity: view.store.canAdd ? 1 : 0.3
                                color: lit ? view.theme.fieldBg : "transparent"
                                border.width: 1; border.color: lit ? view.theme.glowEdge : view.theme.bright
                                PathIcon {
                                    anchors.centerIn: parent
                                    width: 10; height: 10
                                    path: Icons.plus
                                    color: add.lit ? view.theme.glowEdge : view.theme.bright
                                }
                                MouseArea {
                                    id: addArea
                                    anchors.fill: parent; anchors.margins: -5
                                    hoverEnabled: true
                                    cursorShape: Qt.PointingHandCursor
                                    onClicked: view.store.addStep()
                                }
                                Press {
                                    id: addPress
                                    theme: view.theme; ringRadius: 13
                                    name: "Add a step"
                                    description: view.store.canAdd ? "In the widest gap" : "No room left between the steps"
                                    onActivated: view.store.addStep()
                                }
                                Tip {
                                    theme: view.theme; shown: addArea.containsMouse || addPress.activeFocus
                                    text: view.store.canAdd ? "Add a step in the widest gap" : "No room left between the steps"
                                }
                            }
                        }

                        EventRow { theme: view.theme; store: view.store }
                        Item { width: 1; height: body.two ? 10 : 0 }
                    }
                }

                VersionBar {
                    layer.enabled: view.glowOn; layer.effect: textGlow
                    width: parent.width
                    theme: view.theme; updater: view.updater
                    bedStrength: view.bedStrength
                }
            }
        }

        Repeater {
            model: view.shadowRoom ? [[0, 1], [1, 1]] : []   // the bottom corners: the title bar has buttons at the top
            Item {
                id: grip
                required property var modelData
                readonly property int sx: modelData[0] ? 1 : -1
                readonly property int sy: modelData[1] ? 1 : -1
                width: 18; height: 18
                x: modelData[0] ? card.width - width : 0
                y: modelData[1] ? card.height - height : 0
                z: 70
                property point start
                property real w0
                property real h0
                Canvas {   // three short diagonal lines, only while the pointer is near
                    anchors.fill: parent
                    opacity: gripArea.containsMouse || gripArea.pressed ? 0.8 : 0
                    Behavior on opacity { NumberAnimation { duration: 120 } }
                    onPaint: {
                        var c = getContext("2d"); c.reset(); c.strokeStyle = view.theme.bright; c.lineWidth = 1.2
                        for (var i = 0; i < 3; i++) {
                            var d = 5 + i * 4
                            var ax = grip.sx > 0 ? width - 3 : 3, ay = grip.sy > 0 ? height - 3 : 3
                            c.beginPath(); c.moveTo(ax - grip.sx * d, ay); c.lineTo(ax, ay - grip.sy * d); c.stroke()
                        }
                    }
                }
                MouseArea {
                    id: gripArea
                    anchors.fill: parent
                    hoverEnabled: true
                    cursorShape: grip.sx === grip.sy ? Qt.SizeFDiagCursor : Qt.SizeBDiagCursor
                    onPressed: mouse => { grip.start = mapToGlobal(mouse.x, mouse.y); grip.w0 = view.cardWidth; grip.h0 = card.height }
                    onPositionChanged: mouse => {
                        if (!pressed) return
                        var p = mapToGlobal(mouse.x, mouse.y)
                        view.dragWidth = Math.max(view.narrowest, Math.min(view.widest, grip.w0 + (p.x - grip.start.x) * grip.sx))
                        view.dragHeight = Math.max(420, Math.min(view.screenRoom, grip.h0 + (p.y - grip.start.y) * grip.sy))
                    }
                    onReleased: {
                        if (view.dragWidth < 0) return
                        var w = view.snapWidth(view.dragWidth), h = Math.round(view.dragHeight)
                        view.dragWidth = -1; view.dragHeight = -1
                        view.resized(w, h)
                        toast.show("Size set by hand: " + w + " wide" + (w >= view.twoAt ? ", two columns" : "") + ". Double-click a corner to fit the content again.")
                    }
                    onDoubleClicked: { view.dragWidth = -1; view.dragHeight = -1; view.resized(-1, -1); toast.show("Fitting the content by itself again") }
                }
                Tip { theme: view.theme; shown: gripArea.containsMouse && !gripArea.pressed; text: "Drag to resize (two columns from " + view.twoAt + " wide). Double-click: fit the content by itself" }
            }
        }

        Toast {
            id: toast
            theme: view.theme
            anchors.horizontalCenter: parent.horizontalCenter
            // Just above the version line and its buttons.
            anchors.bottom: parent.bottom; anchors.bottomMargin: 40
            z: 60
        }
    }
}
