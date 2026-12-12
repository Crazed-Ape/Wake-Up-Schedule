import QtQuick
import "../../code/timeline.js" as TL
import "Icons.js" as Icons

// "When to Sleep": pick the hours, see when to be asleep by, and (new) how
// that compares with the time right now.
Item {
    id: banner
    required property var theme
    required property var store
    // True in the saved picture: only the result is shown, none of the controls.
    property bool exporting: false
    // False while the popup is closed, so the glow isn't animating unseen.
    property bool lively: true
    // How solid the panel and its glow are, 0 to 1 (Settings > Look > Text boxes). Even at 1 the panel
    // is a little see-through, so a moving background shows faintly behind it.
    property real boxes: 1
    // Folded to one row: when to be asleep by, the hours of sleep, and how long until bedtime.
    property bool folded: false
    signal foldClicked()
    readonly property bool compact: folded && !exporting

    readonly property var status: store.status
    // Live: showing the sleep you'd get if you fell asleep this minute, instead of the plan.
    // The settings decide when that's offered; the LIVE / PLAN switch flips it for now.
    property bool preferPlan: false
    readonly property bool liveOffered: store.liveSleep && !exporting
    readonly property bool live: liveOffered && !preferPlan
    readonly property int liveMinutes: status.untilAlarm
    readonly property int shownHours: live ? Math.floor(liveMinutes / 60) : store.sleepHours
    readonly property var look: TL.sleepLook(shownHours)
    onLiveOfferedChanged: if (!liveOffered) preferPlan = false
    implicitHeight: compact ? fold.implicitHeight + 18 : column.implicitHeight + 30

    // The dark panel with its coloured glow from one side.
    Canvas {
        id: backdrop
        anchors.fill: parent
        property var look: banner.look
        property real boxes: banner.boxes
        onLookChanged: requestPaint()
        onBoxesChanged: requestPaint()
        onWidthChanged: requestPaint()
        onHeightChanged: requestPaint()
        onPaint: {
            var ctx = getContext("2d")
            ctx.reset()
            ctx.beginPath()
            ctx.roundedRect(0, 0, width, height, 12, 12)
            ctx.clip()
            ctx.globalAlpha = banner.exporting ? 1 : 0.78 * boxes
            ctx.fillStyle = banner.theme.bannerBase
            ctx.fillRect(0, 0, width, height)
            ctx.globalAlpha = 1
            var side = look.left ? look.left : look.right
            var rgb = look.border[0] + "," + look.border[1] + "," + look.border[2]
            ctx.save()
            ctx.translate(look.left ? -0.05 * width : 1.05 * width, height / 2)
            ctx.scale(side.rx / 100 * width, side.ry / 100 * height)
            var glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
            glow.addColorStop(0, "rgba(" + rgb + "," + side.a * boxes + ")")
            glow.addColorStop(1, "rgba(" + rgb + ",0)")
            ctx.fillStyle = glow
            ctx.fillRect(-1, -1, 2, 2)
            ctx.restore()
        }
    }
    Rectangle {
        anchors.fill: parent
        radius: 12
        color: "transparent"
        border.width: 1; border.color: banner.theme.line
    }
    Rectangle {   // light catching the lower lip, so the panel reads as set into the card
        visible: banner.theme.fx
        x: 14; width: parent.width - 28; height: 1
        anchors.bottom: parent.bottom
        color: Qt.rgba(1, 1, 1, 0.07)
    }

    // ---- folded: one row ----
    Item {
        id: fold
        visible: banner.compact
        x: 14; y: 9
        width: parent.width - 23
        implicitHeight: 32
        height: implicitHeight
        readonly property var s: banner.status
        readonly property bool late: !banner.live && s.phase === "late"
        Row {
            anchors.verticalCenter: parent.verticalCenter
            width: parent.width - foldOpen.width - 8
            spacing: 8
            clip: true
            PathIcon { anchors.verticalCenter: parent.verticalCenter; width: 18; height: 18; boxWidth: 24; path: Icons.moon; filled: true; color: "#f5d97a" }
            Text {
                textFormat: Text.PlainText
                anchors.verticalCenter: parent.verticalCenter
                text: banner.store.nightOff ? "Night off" : banner.live ? "Asleep now" : fold.late ? "Sleep now for" : "Asleep by"
                color: banner.theme.accentSoft
                font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(12); font.weight: Font.DemiBold
            }
            ClockText {
                visible: !banner.store.nightOff && !fold.late
                anchors.verticalCenter: parent.verticalCenter
                theme: banner.theme; store: banner.store
                minutes: banner.live ? banner.store.nowMin : banner.store.bedtimeMin
                size: 17; color: banner.look.color; periodColor: Qt.alpha(banner.look.color, 0.75)
            }
            Text {
                textFormat: Text.PlainText
                visible: !banner.store.nightOff && fold.late
                anchors.verticalCenter: parent.verticalCenter
                text: TL.fmtDuration(fold.s.sleepIfNow)
                color: banner.look.color
                font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(15)
            }
            Rectangle {
                visible: !banner.store.nightOff
                anchors.verticalCenter: parent.verticalCenter
                width: hrsText.implicitWidth + 14; height: 18; radius: 9
                color: "transparent"
                border.width: 1; border.color: Qt.alpha(banner.look.color, 0.6)
                Text {
                    id: hrsText
                    textFormat: Text.PlainText
                    anchors.centerIn: parent
                    text: (banner.live && banner.liveMinutes < 60 ? banner.liveMinutes + "m" : banner.shownHours + "h") + " sleep"
                    color: banner.look.color
                    font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(10); font.weight: Font.DemiBold
                }
            }
            Text {
                textFormat: Text.PlainText
                anchors.verticalCenter: parent.verticalCenter
                text: banner.store.nightOff ? "no alarm needed"
                    : banner.live ? "" : fold.s.phase === "plan" ? "in " + TL.fmtDuration(fold.s.untilSleep)
                    : fold.late ? "bedtime passed" : "alarm went off"
                color: banner.theme.dim
                font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(10)
            }
        }
        MouseArea {
            anchors.fill: parent
            cursorShape: Qt.PointingHandCursor
            onClicked: banner.foldClicked()
        }
        FoldButton { id: foldOpen; theme: banner.theme; onClicked: banner.foldClicked(); anchors.right: parent.right; anchors.verticalCenter: parent.verticalCenter; open: false }
    }

    Column {
        id: column
        visible: !banner.compact
        x: 17; y: 14
        width: parent.width - 34
        spacing: 10

        Item {
            visible: !banner.exporting
            width: parent.width; height: 24
            Row {
                spacing: 9
                PathIcon { width: 22; height: 22; boxWidth: 24; path: Icons.moon; filled: true; color: "#f5d97a" }
                Text {
                    textFormat: Text.PlainText
                    anchors.verticalCenter: parent.verticalCenter
                    text: "When to Sleep"
                    color: banner.theme.accent
                    font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(19); font.weight: Font.Medium
                }
            }
            FoldButton { id: foldClose; theme: banner.theme; onClicked: banner.foldClicked(); visible: !banner.exporting; anchors.right: parent.right; anchors.verticalCenter: parent.verticalCenter; open: true }
            // Shown only while there's a live reading to offer. Click to flip between the two views.
            Rectangle {
                id: mode
                visible: banner.liveOffered
                anchors.right: foldClose.visible ? foldClose.left : parent.right; anchors.rightMargin: foldClose.visible ? 8 : 0; anchors.verticalCenter: parent.verticalCenter
                width: modeRow.implicitWidth + 16; height: 20; radius: 10
                color: banner.live ? Qt.alpha(banner.look.color, 0.16) : "transparent"
                border.width: 1; border.color: banner.live ? banner.look.color : banner.theme.line
                Row {
                    id: modeRow
                    anchors.centerIn: parent
                    spacing: 5
                    Rectangle {
                        id: pulse
                        visible: banner.live
                        anchors.verticalCenter: parent.verticalCenter
                        width: 6; height: 6; radius: 3
                        color: banner.look.color
                        SequentialAnimation on opacity {
                            running: pulse.visible && banner.lively && banner.theme.fx
                            loops: Animation.Infinite
                            NumberAnimation { to: 0.3; duration: 800; easing.type: Easing.InOutSine }
                            NumberAnimation { to: 1; duration: 800; easing.type: Easing.InOutSine }
                        }
                    }
                    Text {
                        textFormat: Text.PlainText
                        text: banner.live ? "LIVE" : "PLAN"
                        color: banner.live ? banner.look.color : banner.theme.dim
                        font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(10); font.weight: Font.Medium; font.letterSpacing: 1
                    }
                }
                MouseArea {
                    id: modeArea
                    anchors.fill: parent; anchors.margins: -4
                    hoverEnabled: true
                    cursorShape: Qt.PointingHandCursor
                    onClicked: banner.preferPlan = !banner.preferPlan
                }
                Tip {
                    theme: banner.theme; shown: modeArea.containsMouse
                    text: banner.live ? "Showing the sleep left if you fell asleep now. Click for the plan." : "Showing the plan. Click for the sleep left right now."
                }
            }
        }

        HoursSelector {
            visible: !banner.exporting
            width: parent.width
            theme: banner.theme
            hours: banner.store.sleepHours
            fill: banner.live ? banner.liveMinutes / 60 : banner.store.sleepHours
            color: banner.look.color
            onPicked: hours => banner.store.setSleepHours(hours)
        }

        Item {
            width: parent.width
            height: 50

            Column {
                anchors.verticalCenter: parent.verticalCenter
                spacing: 1
                Text {
                    textFormat: Text.PlainText
                    text: banner.live ? "Asleep now" : "Asleep by"
                    color: banner.theme.accentSoft
                    font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(13); font.weight: Font.DemiBold; font.letterSpacing: 0.6
                }
                ClockText {
                    theme: banner.theme; store: banner.store
                    minutes: banner.live ? banner.store.nowMin : banner.store.bedtimeMin
                    size: 21; color: banner.look.color; periodColor: Qt.alpha(banner.look.color, 0.75)
                }
            }

            PathIcon {
                anchors.centerIn: parent
                width: 20; height: 14; boxWidth: 20; boxHeight: 14
                path: Icons.arrow; stroke: 3
                color: banner.theme.accent
            }

            Row {
                anchors.right: parent.right
                anchors.verticalCenter: parent.verticalCenter
                spacing: 8
                Item {
                    width: count.implicitWidth; height: count.implicitHeight
                    anchors.verticalCenter: parent.verticalCenter
                    Canvas {
                        id: halo
                        readonly property var glow: banner.look.glow
                        visible: glow !== undefined && !banner.exporting
                        width: glow ? glow.size : 0; height: width
                        anchors.centerIn: parent
                        onWidthChanged: requestPaint()
                        onPaint: {
                            var ctx = getContext("2d")
                            ctx.reset()
                            var g = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2)
                            g.addColorStop(0, "rgba(255,255,255,0.82)")
                            g.addColorStop(0.28, "rgba(255,255,255,0.52)")
                            g.addColorStop(0.54, "rgba(255,255,255,0.18)")
                            g.addColorStop(0.72, "rgba(255,255,255,0.05)")
                            g.addColorStop(0.86, "rgba(255,255,255,0)")
                            ctx.fillStyle = g
                            ctx.fillRect(0, 0, width, height)
                        }
                        opacity: glow ? glow.base : 0
                        SequentialAnimation {
                            running: halo.visible && banner.lively && banner.theme.fx
                            loops: Animation.Infinite
                            ParallelAnimation {
                                NumberAnimation { target: halo; property: "opacity"; to: halo.glow ? halo.glow.base * 2.2 : 0; duration: halo.glow ? halo.glow.dur / 2 : 1000; easing.type: Easing.InOutSine }
                                NumberAnimation { target: halo; property: "scale"; to: halo.glow ? halo.glow.scale : 1; duration: halo.glow ? halo.glow.dur / 2 : 1000; easing.type: Easing.InOutSine }
                            }
                            ParallelAnimation {
                                NumberAnimation { target: halo; property: "opacity"; to: halo.glow ? halo.glow.base : 0; duration: halo.glow ? halo.glow.dur / 2 : 1000; easing.type: Easing.InOutSine }
                                NumberAnimation { target: halo; property: "scale"; to: 1; duration: halo.glow ? halo.glow.dur / 2 : 1000; easing.type: Easing.InOutSine }
                            }
                        }
                    }
                    Text {
                        textFormat: Text.PlainText
                        visible: banner.theme.fx
                        x: 0; y: 2.5
                        text: count.text
                        color: Qt.rgba(0, 0, 0, 0.55)
                        font: count.font
                    }
                    Text {
                        id: count
                        textFormat: Text.PlainText
                        // Live and under an hour left: the big number is minutes.
                        text: !banner.live ? banner.store.sleepHours : banner.liveMinutes < 60 ? banner.liveMinutes : banner.shownHours
                        color: banner.look.color
                        font.family: banner.theme.bigFont; font.pixelSize: banner.theme.fs(34); font.weight: Font.Bold
                    }
                }
                Column {
                    anchors.verticalCenter: parent.verticalCenter
                    spacing: 2
                    Text {
                        textFormat: Text.PlainText
                        text: !banner.live ? (banner.store.sleepHours === 1 ? "hour" : "hours")
                            : banner.liveMinutes < 60 ? "minutes"
                            : (banner.shownHours === 1 ? "hour " : "hours ") + (banner.liveMinutes % 60) + "m"
                        color: banner.look.color
                        font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(12); font.weight: Font.DemiBold; font.letterSpacing: 1
                    }
                    Text {
                        textFormat: Text.PlainText
                        text: "of sleep"
                        color: banner.theme.accentSoft
                        font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(12); font.weight: Font.DemiBold; font.letterSpacing: 1
                    }
                }
            }
        }

        // What the plan means right now.
        Rectangle {
            id: nowBox
            visible: !banner.exporting
            width: parent.width
            height: nowLine.implicitHeight + 12
            radius: 7
            color: Qt.rgba(1, 1, 1, 0.045 * banner.boxes)
            readonly property color lateColor: TL.sleepLook(Math.floor(banner.status.sleepIfNow / 60)).color
            Row {
                id: nowLine
                x: 9
                anchors.verticalCenter: parent.verticalCenter
                width: parent.width - 18
                spacing: 7
                Rectangle {
                    width: 6; height: 6; radius: 3
                    anchors.verticalCenter: parent.verticalCenter
                    color: banner.live ? banner.look.color
                         : banner.status.phase === "late" ? nowBox.lateColor
                         : banner.status.phase === "plan" ? banner.theme.accent : banner.theme.dim
                }
                Text {
                    width: parent.width - 13
                    wrapMode: Text.WordWrap
                    textFormat: Text.StyledText
                    color: banner.theme.label
                    font.family: banner.theme.mono; font.pixelSize: banner.theme.fs(11)
                    text: {
                        var s = banner.status, st = banner.store
                        if (st.nightOff) return "Night off. No bedtime or alarm for " + st.weekdayName(st.night.weekday) + "."
                        return line(s, st) + (s.clockChange > 0 ? "<br>Clocks go forward an hour tonight."
                                            : s.clockChange < 0 ? "<br>Clocks go back an hour tonight." : "")
                    }
                    // The hours here are real hours, so a night the clocks change says why they look off.
                    function line(s, st) {
                        var target = "your " + st.sleepHours + "h bedtime (" + st.clockLine(st.bedtimeMin) + ")"
                        if (banner.live)
                            return s.phase === "plan" ? "<b>" + TL.fmtDuration(s.untilSleep) + "</b> until " + target
                                                      : target.charAt(0).toUpperCase() + target.slice(1) + " was <b>" + TL.fmtDuration(st.sleepHours * 60 - s.sleepIfNow) + "</b> ago"
                        if (s.phase === "plan")
                            return "<b>" + TL.fmtDuration(s.untilSleep) + "</b> until bedtime"
                        if (s.phase === "late")
                            return "Past bedtime. Sleep now: <font color=\"" + nowBox.lateColor + "\"><b>"
                                 + TL.fmtDuration(s.sleepIfNow) + "</b></font>"
                        return "Alarm's gone off. <b>" + TL.fmtDuration(s.untilEvent) + "</b> until the event"
                    }
                }
            }
        }
    }
}
