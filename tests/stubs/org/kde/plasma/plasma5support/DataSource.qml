import QtQuick
// Stands in for Plasma's command runner. When the test provides `fakeShell`, the command goes to it
// (it runs the widget's own scripts for real, inside a throwaway home folder). Otherwise it reports success.
QtObject {
    id: source
    property string engine
    property var connectedSources: []
    signal newData(string sourceName, var data)
    function connectSource(command) {
        var result = typeof fakeShell !== "undefined" ? fakeShell.run(command) : { code: 0, out: "installed" }
        Qt.callLater(() => source.newData(command, { "exit code": result.code, stdout: result.out, stderr: "" }))
    }
    function disconnectSource(command) {}
}
