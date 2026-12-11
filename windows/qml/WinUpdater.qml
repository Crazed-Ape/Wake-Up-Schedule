import QtQuick
import "../../package/contents/code/version.js" as Version

// The Windows counterpart of package/contents/ui/Updater.qml, with the same properties, so the card's
// version line (VersionBar.qml) works unchanged. It asks the project's GitHub releases for the newest
// version (once a day when the card opens, if Settings > Updates allows, or when the version is clicked),
// and "Update now" downloads that release's own installer (by its version, checked against the SHA-256
// GitHub lists for it) and runs it quietly: it replaces this copy and starts the new one, keeping every
// setting. There's no clone to install from on Windows.
Item {
    id: updater
    visible: false

    required property var cfg
    property string installed: ""
    property string checkUrl: "https://api.github.com/repos/" + Version.REPO + "/releases/latest"
    // The newest release's installer and its SHA-256, from the last check ("" until then).
    property string installerUrl: ""
    property string installerSha: ""
    property bool installAfterCheck: false

    property string state: "idle"     // idle, checking, current, available, offline, updating, failed
    property string latest: ""
    property string detail: ""
    readonly property string cloneState: "none"
    readonly property string cloneVersion: ""
    readonly property string clonePath: ""
    readonly property bool cloneReady: false
    property string installing: ""
    property string lastCommand: ""
    readonly property bool available: state === "available"
    readonly property bool busy: state === "checking" || state === "updating"
    readonly property bool canInstall: true
    readonly property bool canRestartShell: false
    readonly property string checkTip: "Check GitHub for a newer version"
    readonly property string pageUrl: Version.PAGE_URL + "/releases/latest"

    function checkIfDue() {
        if (state === "idle" && Version.isNewer(cfg.latestSeenVersion, installed)) {
            latest = cfg.latestSeenVersion
            state = "available"
        }
        if (cfg.autoUpdateCheck && !busy && Version.dueForCheck(cfg.lastUpdateCheck, Date.now()))
            check()
    }
    function checkEverything() { check() }
    // The check in progress, given up on after 30 seconds (it then says "no answer").
    property var request: null
    Timer { id: giveUp; interval: 30000; onTriggered: if (updater.request) updater.request.abort() }
    function check() {
        if (busy) return
        state = "checking"
        detail = ""
        var request = new XMLHttpRequest()
        updater.request = request
        giveUp.restart()
        request.onreadystatechange = function () {
            if (request.readyState !== XMLHttpRequest.DONE) return
            giveUp.stop()
            updater.request = null
            updater.cfg.lastUpdateCheck = String(Date.now())
            var found = "", asset = null
            try {
                var release = request.status === 200 ? JSON.parse(request.responseText) : {}
                found = String(release.tag_name || "").replace(/^v/, "")
                asset = (release.assets || []).filter(function (a) { return a.name === "WakeUpSchedule-Setup.exe" })[0] || null
            } catch (e) {}
            var wanted = updater.installAfterCheck
            updater.installAfterCheck = false
            if (!Version.parse(found)) {
                updater.detail = request.status === 404 ? "not reachable while the repo is private" : "no answer"
                updater.state = "offline"
                return
            }
            updater.installerUrl = asset ? String(asset.browser_download_url || "") : ""
            updater.installerSha = asset && asset.digest ? String(asset.digest).replace(/^sha256:/, "") : ""
            updater.cfg.latestSeenVersion = found
            updater.latest = found
            // A newer version without its installer yet (the build still running) isn't offered.
            updater.state = Version.isNewer(found, updater.installed) && updater.installerUrl ? "available" : "current"
            if (wanted && updater.available) updater.install()
        }
        request.open("GET", checkUrl)
        request.setRequestHeader("Accept", "application/vnd.github+json")
        request.send()
    }
    function install() {
        if (!available) return
        // Offered from the version seen yesterday: ask GitHub again for the installer's address first.
        if (!installerUrl) { installAfterCheck = true; state = "idle"; check(); return }
        installing = latest
        state = "updating"
        lastCommand = "download " + installerUrl
        host.downloadInstaller(installerUrl, installerSha)
    }
    // Called when the download or the installer's start went wrong (host.installerFailed).
    function failed(why) { detail = why; state = "failed" }
    function checkClone() {}
    function installFromClone() {}
    function restartShell() {}
}
