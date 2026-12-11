import QtQuick
import org.kde.plasma.plasma5support as P5Support

// Runs a shell command and reports how it ended. Kept in its own file, and
// loaded on demand, so the widget still works where this Plasma module is
// missing (it then offers the repo's web page instead of one-click updates).
P5Support.DataSource {
    id: runner
    engine: "executable"
    connectedSources: []
    signal finished(string command, int exitCode, string output)
    function run(command) { connectSource(command) }
    onNewData: (sourceName, data) => {
        disconnectSource(sourceName)
        finished(sourceName, data["exit code"], String(data.stdout || "").trim())
    }
}
