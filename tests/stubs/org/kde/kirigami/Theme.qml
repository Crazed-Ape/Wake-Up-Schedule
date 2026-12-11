pragma Singleton
import QtQuick
// textColor and backgroundColor are writable so render.py can draw the panel icon on a light panel too.
QtObject { property color textColor: "#fcfcfc"; property color backgroundColor: "#31363b"; readonly property font defaultFont: Qt.font({ family: "Noto Sans" }) }
