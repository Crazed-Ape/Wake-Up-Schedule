import QtQuick
import "Icons.js" as Icons

// The line at the bottom of the card: which version this is, and, when the
// repo has a newer one, the button that installs it.
Item {
    id: bar
    required property var theme
    required property var updater
    // Asked before anything is downloaded.
    property bool confirming: false
    property bool confirmingClone: false
    // How solid the panel behind the version is over a moving background (FullView's bedStrength).
    // The buttons that take its place have their own backgrounds.
    property real bedStrength: 0

    implicitHeight: column.implicitHeight + 18
    onVisibleChanged: { confirming = false; confirmingClone = false }

    // Inside the bar, so the glow round its letters and the panel come and go together. Its fade is
    // short, so the line sits on the solid middle without the bar growing much.
    TextBed {
        theme: bar.theme
        strength: version.visible ? bar.bedStrength : 0
        feather: 6; radius: 10
        x: column.x + version.x - 14; y: column.y + version.y - 6
        width: version.width + 28; height: version.height + 12
    }

    Column {
        id: column
        width: parent.width
        y: 6
        spacing: 7

        // ---- the version, which is also the "check now" button ----
        Text {
            id: version
            anchors.horizontalCenter: parent.horizontalCenter
            visible: !bar.updater.available && !bar.updater.cloneReady && bar.updater.state !== "updated" && bar.updater.state !== "updating"
            color: versionArea.containsMouse ? bar.theme.label : bar.theme.dim
            font.family: bar.theme.mono; font.pixelSize: bar.theme.fs(10)
            text: {
                var v = "v" + (bar.updater.installed || "?"), u = bar.updater
                var clone = u.cloneState === "same" ? "matches your clone" : u.cloneState === "missing" ? "your clone has moved" : ""
                switch (u.state) {
                case "checking": return v + " \u00b7 checking\u2026"
                case "current": return v + " \u00b7 up to date" + (clone ? ", " + clone : "")
                // GitHub couldn't be asked. If the clone was, that's the answer that matters.
                case "offline": return v + " \u00b7 " + (clone ? clone + " (GitHub: " + u.detail + ")" : u.detail)
                case "failed": return v + " \u00b7 " + u.detail
                default: return v
                }
            }
            width: Math.min(implicitWidth, bar.width - 40)
            horizontalAlignment: Text.AlignHCenter
            wrapMode: Text.WordWrap
            MouseArea {
                id: versionArea
                anchors.fill: parent; anchors.margins: -6
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: bar.updater.checkEverything()
            }
            Press {
                id: versionPress
                theme: bar.theme; ringInset: -5
                name: "Check for updates"
                description: version.text
                onActivated: bar.updater.checkEverything()
            }
            Tip { theme: bar.theme; shown: versionArea.containsMouse || versionPress.activeFocus; text: bar.updater.checkTip }
        }

        // ---- your clone has something newer (after a git pull) ----
        Rectangle {
            id: cloneOffer
            anchors.horizontalCenter: parent.horizontalCenter
            visible: bar.updater.cloneReady && !bar.confirmingClone
            width: cloneRow.implicitWidth + 20; height: 24; radius: 12
            border.width: 1; border.color: cloneArea.containsMouse ? bar.theme.glowEdge : bar.theme.alarmDot
            gradient: Gradient {
                GradientStop { position: 0; color: bar.theme.lift(bar.theme.fieldBg, 1.5) }
                GradientStop { position: 1; color: bar.theme.fieldBg }
            }
            Row {
                id: cloneRow
                anchors.centerIn: parent
                spacing: 6
                PathIcon { anchors.verticalCenter: parent.verticalCenter; width: 11; height: 11; path: Icons.up; color: bar.theme.alarm }
                Text {
                    text: bar.updater.cloneVersion !== bar.updater.installed
                          ? "Install v" + bar.updater.cloneVersion + " from your clone  (you have v" + bar.updater.installed + ")"
                          : "Your clone has changes: install them"
                    color: bar.theme.alarmLabel
                    font.family: bar.theme.mono; font.pixelSize: bar.theme.fs(10); font.weight: Font.Medium
                }
            }
            MouseArea {
                id: cloneArea
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: bar.confirmingClone = true
            }
            Press { theme: bar.theme; ringRadius: 14; name: "Install from your clone"; onActivated: bar.confirmingClone = true }
        }
        Column {
            visible: bar.updater.cloneReady && bar.confirmingClone
            width: parent.width
            spacing: 7
            Text {
                x: 28; width: parent.width - 56
                horizontalAlignment: Text.AlignHCenter
                wrapMode: Text.WrapAtWordBoundaryOrAnywhere
                color: bar.theme.label
                font.family: bar.theme.mono; font.pixelSize: bar.theme.fs(10)
                text: "This installs the copy in " + bar.updater.clonePath + " over this one. Nothing is downloaded. Your schedules and colours stay."
            }
            Row {
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 8
                TextButton { theme: bar.theme; strong: true; text: "Install it"; onClicked: { bar.confirmingClone = false; bar.updater.installFromClone() } }
                TextButton { theme: bar.theme; text: "Not now"; onClicked: bar.confirmingClone = false }
            }
        }

        // ---- a newer version is out ----
        Rectangle {
            id: offer
            anchors.horizontalCenter: parent.horizontalCenter
            visible: bar.updater.available && !bar.updater.cloneReady && !bar.confirming
            width: offerRow.implicitWidth + 20; height: 24; radius: 12
            border.width: 1; border.color: offerArea.containsMouse ? bar.theme.glowEdge : bar.theme.alarmDot
            gradient: Gradient {
                GradientStop { position: 0; color: bar.theme.lift(bar.theme.fieldBg, 1.5) }
                GradientStop { position: 1; color: bar.theme.fieldBg }
            }
            Row {
                id: offerRow
                anchors.centerIn: parent
                spacing: 6
                PathIcon { anchors.verticalCenter: parent.verticalCenter; width: 11; height: 11; path: Icons.up; color: bar.theme.alarm }
                Text {
                    text: "Update to v" + bar.updater.latest + "  (you have v" + bar.updater.installed + ")"
                    color: bar.theme.alarmLabel
                    font.family: bar.theme.mono; font.pixelSize: bar.theme.fs(10); font.weight: Font.Medium
                }
            }
            MouseArea {
                id: offerArea
                anchors.fill: parent
                hoverEnabled: true
                cursorShape: Qt.PointingHandCursor
                onClicked: bar.confirming = true
            }
            Press { theme: bar.theme; ringRadius: 14; name: "Update to v" + bar.updater.latest; onActivated: bar.confirming = true }
        }
        Column {
            visible: bar.updater.available && !bar.updater.cloneReady && bar.confirming
            width: parent.width
            spacing: 7
            Text {
                x: 28; width: parent.width - 56
                horizontalAlignment: Text.AlignHCenter
                wrapMode: Text.WordWrap
                color: bar.theme.label
                font.family: bar.theme.mono; font.pixelSize: bar.theme.fs(10)
                text: bar.updater.canInstall
                      ? "This downloads v" + bar.updater.latest + " from github.com/Crazed-Ape/Wake-Up-Schedule and installs it over this one. Your schedule and colours stay."
                      : "One-click updating isn't available on this system. This opens the widget's page, where the README says how to update."
            }
            Row {
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 8
                TextButton { theme: bar.theme; strong: true; text: bar.updater.canInstall ? "Update now" : "Open the page"; onClicked: { bar.confirming = false; bar.updater.install() } }
                TextButton { theme: bar.theme; text: "Not now"; onClicked: bar.confirming = false }
            }
        }

        // ---- installing, and after ----
        Text {
            anchors.horizontalCenter: parent.horizontalCenter
            visible: bar.updater.state === "updating"
            text: "Downloading and installing v" + bar.updater.latest + "…"
            color: bar.theme.label
            font.family: bar.theme.mono; font.pixelSize: bar.theme.fs(10)
        }
        Column {
            visible: bar.updater.state === "updated"
            width: parent.width
            spacing: 7
            Text {
                x: 28; width: parent.width - 56
                horizontalAlignment: Text.AlignHCenter
                wrapMode: Text.WordWrap
                color: bar.theme.alarmLabel
                font.family: bar.theme.mono; font.pixelSize: bar.theme.fs(10)
                text: "v" + bar.updater.installing + " is installed. Plasma keeps running the copy it already loaded (v" + bar.updater.installed + ") until its shell restarts: panels blink for a few seconds, open windows are untouched."
            }
            TextButton {
                anchors.horizontalCenter: parent.horizontalCenter
                theme: bar.theme; strong: true
                text: "Restart Plasma shell now"
                onClicked: bar.updater.restartShell()
            }
        }
    }
}
