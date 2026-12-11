import QtQuick

// Shows desktop reminders with notify-send (part of libnotify), through Runner.qml like
// the updater. A missing notify-send shows nothing and breaks nothing.
Item {
    id: notifier
    property int sent: 0
    function quoted(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'" }
    function send(title, body, urgent) {
        if (!runner.item) return
        sent++
        // The trailing comment keeps each command unique, so the same reminder can run twice.
        runner.item.run("notify-send -a 'Wake-Up Schedule' -i weather-clear-night " + (urgent ? "-u critical " : "")
                        + quoted(title) + " " + quoted(body) + " # wakeup-reminder " + sent)
    }
    Loader { id: runner; source: "Runner.qml" }
}
