pragma Singleton
import QtQuick
QtObject {
    property int formFactor: 2      // Horizontal panel. 0: on the desktop.
    property int location: 4
    property QtObject metaData: QtObject { property string version: "1.13.0" }
    property int configureClicks: 0
    function internalAction(name) { return { trigger: function () { configureClicks++ } } }
    property QtObject configuration: QtObject {
        property string schedules: ""
        property string offDays: ""
        property string nightOverride: ""
        property int activeSchedule: 0
        property int lastPlanningDay: -1
        property int panelMoonScale: 80
        property int panelGap: 5
        property int panelTextGap: 4
        property int panelTextOnMoon: 74
        property bool panelMiddleClick: true
        property bool panelWheel: false
        property int eventButtonSteps: 0
        property int rowButtonSteps: 0
        property int liveSleepMode: 1
        property int eventMinutes: 450
        property int sleepHours: 8
        property string title: "Pre-event Timeline"
        property string eventLabel: "Start of Event"
        property string steps: ""
        property int paletteIndex: 4
        property string customColors: ""
        property string recentEvents: ""
        property bool ripple: true
        property bool use24h: false
        property bool largePrint: false
        property int panelStyle: 1
        property int panelContent: 0
        property bool panelCountdown: false
        property int panelFontSize: 0
        property bool panelBold: true
        property bool panelTint: true
        property bool panelSystemFont: false
        property bool cardOnlyPopup: true
        property int cardSize: 0
        property int cardWidth: 380
        property int cardHeight: 860
        property bool showStars: true
        property int starStrength: 35
        property string background: "stars"
        property int backgroundFlow: 0
        property int backgroundAngle: 0
        property int backgroundMotion: 50
        property int textBoxes: 100
        property bool sleepFolded: false
        property bool effects: true
        property int lighting: 60
        property int cardShadow: 60
        property int cardGlow: 50
        property int cardShadowSize: 26
        property int panelMoonShadow: 45
        property bool autoUpdateCheck: false
        property bool calendarFollow: false
        property string calendarUrl: ""
        property string calendarMatch: ""
        property int calendarEarly: 0
        property int calendarLookahead: 24
        property int calendarMissing: 0
        property bool calendarEditOnce: true
        property string ownTime: ""
        property bool calendarUseTitle: true
        property int calendarRefreshMinutes: 30
        property int calendarUpcoming: 3
        property int calendarUpcomingDays: 7
        property bool calendarUpcomingAll: false
        property bool calendarSwitch: false
        property string calendarScheduleMap: ""
        property int panelAlert: 0
        property int panelAlertLead: 0
        property bool panelAlertMorning: true
        property bool notifyOn: false
        property int notifySoon: 30
        property bool notifyBedtime: true
        property int notifyRepeat: 15
        property bool notifySteps: false
        property bool notifyUrgent: true
        property string lastUpdateCheck: ""
        property string latestSeenVersion: ""
    }
}
