import QtQuick
import "../code/version.js" as Version

// Knows the installed version, and finds newer ones in two places:
//   - the repo on GitHub (once a day, or when asked): `state`, `latest`
//   - your own clone of the repo on this computer (every time the card opens,
//     no network): `cloneState`, `cloneVersion`, `clonePath`
// Either can be installed with one click.
//
// state:  "idle"       nothing checked yet
//         "checking"   asking the repo
//         "current"    this is the newest
//         "available"  `latest` is newer
//         "offline"    the check failed (see `detail`)
//         "updating"   downloading and installing
//         "updated"    installed; Plasma has to restart to load it
//         "failed"     the install failed (see `detail`)
Item {
    id: updater
    visible: false

    required property var cfg
    // The version in this copy's metadata.json.
    property string installed: ""
    // Tests point these somewhere else.
    property url checkUrl: Version.METADATA_URL
    property string archiveUrl: Version.ARCHIVE_URL

    property string state: "idle"
    property string latest: ""
    property string detail: ""
    // Your clone: "unknown" until checked, then "none" (no clone on record), "missing"
    // (the folder is gone), "same" (nothing to install) or "differs" (it can be installed).
    property string cloneState: "unknown"
    property string cloneVersion: ""
    property string clonePath: ""
    readonly property bool cloneReady: cloneState === "differs" && state !== "updating" && state !== "updated"
    // What an install in progress, or just finished, is putting in.
    property string installing: ""
    // The last shell command it ran, for troubleshooting.
    property string lastCommand: ""
    readonly property bool available: state === "available"
    readonly property bool busy: state === "checking" || state === "updating"
    // False where Plasma's command runner is missing: then Update opens the web page.
    readonly property bool canInstall: runner.status === Loader.Ready
    // The card's button that restarts the Plasma shell (the Windows app has no shell to restart).
    readonly property bool canRestartShell: canInstall
    // What clicking the version number checks, for its tooltip.
    readonly property string checkTip: "Check your clone and GitHub for a newer version"
    readonly property string pageUrl: Version.PAGE_URL

    // Called when the popup opens: checks at most once a day, and only if allowed.
    function checkIfDue() {
        if (state === "idle" && Version.isNewer(cfg.latestSeenVersion, installed)) {
            latest = cfg.latestSeenVersion
            state = "available"
        }
        if (cfg.autoUpdateCheck && !busy && state !== "updated" && Version.dueForCheck(cfg.lastUpdateCheck, Date.now()))
            check()
    }
    // What clicking the version does: look at your clone, and ask GitHub.
    function checkEverything() { checkClone(); check() }
    function check() {
        if (busy) return
        state = "checking"
        detail = ""
        var request = new XMLHttpRequest()
        request.onreadystatechange = function () {
            if (request.readyState !== XMLHttpRequest.DONE) return
            var found = (request.status === 200 || request.status === 0) ? Version.versionIn(request.responseText) : ""
            // Whatever the answer, the daily check has had its turn: a repo that can't be
            // reached (private, offline) is asked once a day, not at every opening.
            updater.cfg.lastUpdateCheck = String(Date.now())
            if (!found) {
                updater.detail = request.status === 404 ? "not reachable while the repo is private" : "no answer"
                updater.state = "offline"
                return
            }
            updater.cfg.latestSeenVersion = found
            updater.latest = found
            updater.state = Version.isNewer(found, updater.installed) ? "available" : "current"
        }
        request.open("GET", checkUrl)
        request.send()
    }
    function install() {
        if (!available) return
        if (!canInstall) { Qt.openUrlExternally(pageUrl); return }
        installing = latest
        state = "updating"
        lastCommand = "bash '" + script("update.sh") + "' '" + archiveUrl + "'"
        runner.item.run(lastCommand)
    }
    function script(name) { return String(Qt.resolvedUrl("../scripts/" + name)).replace(/^file:\/\//, "") }
    // Looks at your clone. Local and quick, so it runs every time the card opens.
    function checkClone() {
        if (!canInstall || busy) return
        runner.item.run("bash '" + script("clone.sh") + "' check")
    }
    function installFromClone() {
        if (!cloneReady || !canInstall) return
        installing = cloneVersion
        state = "updating"
        lastCommand = "bash '" + script("clone.sh") + "' install"
        runner.item.run(lastCommand)
    }
    // Plasma keeps the old version in memory until its shell restarts.
    function restartShell() {
        if (!canInstall) return
        lastCommand = "systemctl --user restart plasma-plasmashell.service"
        runner.item.run(lastCommand)
    }

    Loader {
        id: runner
        source: "Runner.qml"
    }
    Connections {
        target: runner.item
        function onFinished(command, exitCode, output) {
            if (command.indexOf("clone.sh' check") >= 0) {
                var lines = output.split("\n"), first = (lines[0] || "none").split(" ")
                updater.cloneState = ["none", "missing", "same", "differs"].indexOf(first[0]) >= 0 ? first[0] : "none"
                updater.cloneVersion = first[1] || ""
                updater.clonePath = lines[1] || ""
                return
            }
            if (updater.state !== "updating") return
            if (exitCode === 0) {
                updater.state = "updated"
                if (command.indexOf("clone.sh' install") >= 0) updater.cloneState = "same"
            }
            else { updater.detail = output || "The update didn't finish."; updater.state = "failed" }
        }
    }
}
