import QtQuick
import org.kde.plasma.configuration

// The settings window's pages, in the order they're listed.
ConfigModel {
    ConfigCategory { name: "Card"; icon: "view-list-details"; source: "config/ConfigCard.qml" }
    ConfigCategory { name: "Panel icon"; icon: "preferences-desktop-icons"; source: "config/ConfigPanel.qml" }
    ConfigCategory { name: "Look"; icon: "preferences-desktop-theme-global"; source: "config/ConfigLook.qml" }
    ConfigCategory { name: "Calendar"; icon: "view-calendar"; source: "config/ConfigCalendar.qml" }
    ConfigCategory { name: "Reminders"; icon: "notifications"; source: "config/ConfigReminders.qml" }
    ConfigCategory { name: "Updates"; icon: "system-software-update"; source: "config/ConfigUpdates.qml" }
}
