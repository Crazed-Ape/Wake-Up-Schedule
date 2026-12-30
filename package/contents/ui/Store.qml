import QtQuick
import "../code/timeline.js" as TL
import "../code/calendar.js" as CAL

// The widget's state: what is saved, what time it is, and every change the
// views can ask for. Views read from here and call these functions; they
// never write the saved settings themselves.
//
// Several schedules can be saved. One is active: its contents are the live
// properties below (eventMin, steps...), and editing the card edits it.
// `schedules` holds all of them; the active one's entry is refreshed from
// the live properties whenever anything is saved.
Item {
    id: store
    visible: false

    // The saved settings (Plasmoid.configuration). Keys: contents/config/main.xml
    required property var cfg
    // True while the card is open: the clock then ticks every second.
    property bool active: false

    // ---- the active schedule (saved) ----
    property int eventMin: TL.DEFAULT_EVENT
    property int sleepHours: TL.DEFAULT_SLEEP
    property string title: TL.DEFAULT_TITLE
    property string eventLabel: TL.DEFAULT_EVENT_LABEL
    // 0 to 5 are the built-in colours, 6 and up the custom ones.
    property int paletteIndex: TL.DEFAULT_PALETTE
    property var days: []                 // weekdays this schedule switches itself on for
    // The steps, earliest first. Roles: label, before (minutes before the event).
    readonly property ListModel steps: ListModel {}
    // Goes up whenever a step's time changes, so bindings that read
    // neighbouring steps know to run again.
    property int revision: 0

    // ---- shared by every schedule (saved) ----
    property var schedules: []            // see TL.defaultSchedule() for the shape
    property int activeIndex: 0
    property var customColors: []         // [{ h, s, l }]
    property var recentEvents: []         // event times used before, newest first
    property bool ripple: true
    readonly property bool use24h: cfg.use24h
    property var offDays: []              // weekdays (of the event) that never need a schedule
    property var nightOverride: null      // the one-off switch: { day, off }, or null
    property var ownTimeSet: null         // your own time for the next event while following a calendar: { at, min }, or null
    // ---- following a calendar (ui/CalendarFeed.qml fills these in) ----
    property bool calendarWanted: false   // Settings > Calendar is on and has a link
    property var calendarEvents: []
    property string calendarProblem: ""
    property string lastCalendarKey: ""   // the followed event a schedule was last picked for
    property var firedNotices: ({})       // reminders already sent, by key (see TL.noticesDue)
    property double calendarSynced: 0

    // ---- not saved ----
    property int nowMin: 0
    property int weekday: 0               // 0 Sunday to 6 Saturday
    // Tests set these to hold the clock still. -1: the real time and day.
    property int fixedNow: -1
    property int fixedDay: -1
    property int fixedDate: -1            // days since 1970
    property int todayNumber: 0           // days since 1970, local time
    // -1: nothing selected. Otherwise the index of the step being edited.
    property int selectedIndex: -1
    property bool editingEvent: false
    property bool pickingColor: false
    property bool pickingBackground: false
    property bool managingSchedules: false
    // What Undo would bring back (everything, as text), and what to call it.
    property string undoState: ""
    property string undoLabel: ""

    // Something worth telling the user. canUndo: offer the Undo button with it.
    signal notice(string message, bool canUndo)
    // A reminder for the desktop (Settings > Reminders); main.qml sends it with notify-send.
    signal remind(string title, string body, bool urgent)

    // ---- worked out ----
    readonly property int presetCount: TL.PALETTE.length
    readonly property var colors: TL.colorAt(paletteIndex, customColors)
    readonly property bool colorIsCustom: paletteIndex >= presetCount && paletteIndex - presetCount < customColors.length
    readonly property bool canAddColor: customColors.length < TL.MAX_CUSTOM_COLORS
    readonly property bool canAddSchedule: schedules.length < TL.MAX_SCHEDULES
    readonly property int alarmBefore: { revision; return steps.count ? steps.get(0).before : 0 }
    // The calendar event being followed right now, or null: { min, title, start, at }.
    readonly property var calEvent: {
        if (!calendarWanted) return null
        return CAL.nextEvent(calendarEvents, nowMs, { match: cfg.calendarMatch, lookahead: cfg.calendarLookahead, early: cfg.calendarEarly })
    }
    // The event time and name in use: the calendar's while one is followed, otherwise your own.
    // (eventMin and eventLabel stay yours: editing them changes your own time, kept for nights the calendar has nothing.)
    // Your own time for the next event, set while following a calendar: it wins until it starts.
    readonly property var ownTime: calendarWanted ? TL.liveOwnTime(ownTimeSet, nowMs) : null
    readonly property var ownVsCalendar: TL.ownTimeVsCalendar(ownTime, calEvent)
    // Editing the time while following changes only the next event (Settings > Calendar > When I change the time).
    readonly property bool editsOnce: calendarWanted && cfg.calendarEditOnce
    readonly property int liveEventMin: ownTime ? ownTime.min : calEvent ? calEvent.min : eventMin
    readonly property string liveEventLabel: !ownTime && calEvent && cfg.calendarUseTitle && calEvent.title ? calEvent.title : eventLabel
    readonly property bool fromCalendar: !ownTime && calEvent !== null
    // Following, but nothing in the window: a night off if Settings say so.
    readonly property bool calendarEmpty: calendarWanted && !calEvent && calendarEvents.length > 0
    // The event's moment: the next time the clock reads liveEventMin (your own time and the
    // calendar's already know theirs). Bedtime, the alarm and the steps count back from it in
    // real minutes, so the nights the clocks change come out right (TL.statusAt).
    readonly property double eventMs: ownTime ? ownTime.at : calEvent ? calEvent.start : TL.nextAt(nowMs, liveEventMin)
    readonly property int bedtimeMin: TL.clockBefore(eventMs, alarmBefore + sleepHours * 60)
    // This moment in milliseconds, to the minute: the real clock, or the test clock (readClock sets it).
    // From the real clock, not from nowMin, because the hour the clocks go back happens twice.
    property double nowMs: 0
    // The calendar events after the followed one, for the card's list (Settings > Calendar > Upcoming).
    readonly property var upcomingEvents: calendarWanted && cfg.calendarUpcoming > 0
        ? CAL.upcoming(calendarEvents, nowMs, { days: cfg.calendarUpcomingDays, max: cfg.calendarUpcoming + 1, match: cfg.calendarUpcomingAll ? "" : cfg.calendarMatch })
              .filter(function (e) { return !calEvent || e.start !== calEvent.at })   // the one already followed is shown above
              .slice(0, cfg.calendarUpcoming) : []
    readonly property var status: { revision; return TL.statusAt(nowMs, eventMs, liveEventMin, stepArray(), sleepHours) }
    // Is the next event's night off? (A weekday that's always off, the one-off switch, or an empty calendar.)
    readonly property var night: TL.nightOff(offDays, nightOverride, todayNumber, weekday, nowMin, status.wallUntilEvent)
    // Your own time for the next event always means a schedule: it overrides any night off.
    readonly property bool calendarOff: calendarEmpty && cfg.calendarMissing === 1
    readonly property bool nightOff: !ownTime && (night.off || calendarOff)
    readonly property var headline: {
        if (nightOff) return TL.offHeadline(liveEventMin, liveEventLabel, night.weekday, use24h, sleepHours)
        revision
        return TL.headline(status, liveEventMin, stepArray(), sleepHours, liveEventLabel, use24h,
                           { bedtimeOnly: cfg.panelContent === 1, countdown: cfg.panelCountdown })
    }
    // The panel icon's alert: past bedtime (or a set time before it), or late in the morning.
    readonly property bool alert: !nightOff && cfg.panelAlert > 0 && TL.alertNow(status, cfg.panelAlertLead, cfg.panelAlertMorning, steps.count)
    readonly property bool liveSleep: !nightOff && TL.showLiveSleep(cfg.liveSleepMode, status)
    readonly property bool canAdd: { revision; return TL.canAddStep(stepArray()) }
    // Recent event times, without the one in use right now.
    readonly property var otherRecentEvents: recentEvents.filter(m => m !== eventMin).slice(0, 4)
    readonly property var eventSteps: TL.stepPair(cfg.eventButtonSteps)   // [big, small] minutes
    readonly property var rowSteps: TL.stepPair(cfg.rowButtonSteps)

    function stepArray() {
        var out = []
        for (var i = 0; i < steps.count; i++)
            out.push({ label: steps.get(i).label, before: steps.get(i).before })
        return out.length ? out : TL.defaultSteps()
    }
    function clock(min) { return TL.fmtClock(min, use24h) }
    function clockLine(min) { return TL.fmtClockLine(min, use24h) }
    function duration(mins) { return TL.fmtDuration(mins) }
    function weekdayName(day) { return TL.DAY_NAMES[day] }
    function stepClock(index) { revision; return TL.clockBefore(eventMs, steps.get(index).before) }
    // The clock time `before` minutes ahead of the event.
    function clockBefore(before) { return TL.clockBefore(eventMs, before) }
    function gapAfter(index) { revision; return index >= 0 && index < steps.count ? TL.gapAfter(stepArray(), index) : 0 }

    // ---- the active schedule ----
    function setEvent(min) {
        if (editsOnce) { setOwnTime(min); return }
        eventMin = TL.mod(Math.round(min)); save()
        if (fromCalendar) notice("Your calendar sets " + clockLine(liveEventMin) + " tonight. This changed your own time, used when it has nothing.", false)
    }
    function nudgeEvent(delta) { setEvent((editsOnce ? liveEventMin : eventMin) + delta) }
    // Your own time for the next event only: pinned to the next moment the clock reads `min`.
    function setOwnTime(min) {
        var was = ownTime
        var at = TL.nextAt(nowMs, min)
        ownTimeSet = { at: at, min: TL.mod(Math.round(min)) }
        save()
        var when = dayWord(at) + " " + clockLine(ownTimeSet.min)
        var msg = "Your time for " + when + ", this once."
        // A nudge across the present moment moves it to tomorrow: say so, never silently.
        if (was && Math.abs(at - was.at) > 12 * 3600000) msg = "That time has passed today, so it's for " + when + "."
        if (ownVsCalendar.first) msg += " Your calendar's " + calEvent.title + " at " + clockLine(calEvent.min) + " is skipped."
        else if (calEvent) msg += " Then your calendar takes over (" + calEvent.title + ")."
        else msg += " Then your calendar takes over."
        notice(msg, false)
    }
    function clearOwnTime() {
        if (!ownTimeSet) return
        ownTimeSet = null
        save()
        notice(nightOff ? "Back to your calendar: night off, no alarm for " + TL.DAY_NAMES[night.weekday] + "."
               : calEvent ? "Back to your calendar: " + calEvent.title + " at " + clockLine(calEvent.min) + "."
               : "Back to your calendar: nothing coming up, using your own time.", false)
    }
    // "today", "tomorrow" or a weekday, for a moment in ms.
    function dayWord(ms) {
        var d = Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / 86400000) - todayNumber
        return d === 0 ? "today" : d === 1 ? "tomorrow" : TL.DAY_NAMES[new Date(ms).getDay()]
    }
    function setSleepHours(hours) { sleepHours = TL.clamp(Math.round(hours), TL.MIN_SLEEP, TL.MAX_SLEEP); save() }
    function setTitle(text) { title = text; save() }
    function setEventLabel(text) { eventLabel = text; save() }
    function setRipple(on) { ripple = on; save() }
    function setStepLabel(index, text) { steps.setProperty(index, "label", text); save() }

    // Moves a step to `before` minutes ahead of the event.
    // Returns false when a limit stopped it short.
    function moveStepTo(index, before) {
        var result = TL.moveStep(stepArray(), index, before, ripple)
        for (var i = 0; i <= index; i++)
            if (steps.get(i).before !== result.steps[i].before)
                steps.setProperty(i, "before", result.steps[i].before)
        revision++
        save()
        return !result.clamped
    }
    // delta is in clock minutes: +5 makes the step five minutes later.
    function nudgeStep(index, delta) { return moveStepTo(index, steps.get(index).before - delta) }
    // Moves a step to a clock time, read as the time closest to where it is now.
    function setStepClock(index, clockMin) {
        var before = TL.mod(TL.clockAt(eventMs) - stepClock(index)), shift = TL.mod(clockMin - stepClock(index))
        if (shift > TL.DAY / 2) shift -= TL.DAY
        return moveStepTo(index, TL.realBefore(eventMs, before - shift))
    }
    function addStep() {
        var result = TL.addStep(stepArray())
        if (!result) return
        steps.insert(result.index, result.steps[result.index])
        revision++
        selectedIndex = result.index
        editingEvent = false
        save()
    }
    function removeStep(index) {
        if (!TL.canRemoveStep(stepArray(), index)) return
        remember("Removed “" + steps.get(index).label + "”")
        selectedIndex = -1
        steps.remove(index)
        revision++
        save()
        notice(undoLabel, true)
    }
    // Puts the active schedule back to the built-in one (its colour and days stay).
    function resetSchedule() {
        remember("“" + title + "” reset")
        var fresh = TL.defaultSchedule()
        fresh.color = paletteIndex
        fresh.days = days
        apply(fresh)
        save()
        notice(undoLabel, true)
    }

    // ---- several schedules ----
    // The active schedule as it stands right now.
    function snapshot() {
        return TL.cleanSchedule({ title: title, eventMin: eventMin, sleepHours: sleepHours, eventLabel: eventLabel,
                                  steps: stepArray(), color: paletteIndex, days: days })
    }
    // Every schedule, with the active one up to date.
    function allSchedules() {
        var list = schedules.slice()
        list[activeIndex] = snapshot()
        return list
    }
    function apply(s) {
        var wasLoading = loading
        loading = true
        eventMin = s.eventMin
        sleepHours = s.sleepHours
        title = s.title
        eventLabel = s.eventLabel
        paletteIndex = s.color
        days = s.days
        fillSteps(s.steps)
        editingEvent = false
        loading = wasLoading
    }
    function switchTo(index) {
        if (index < 0 || index >= schedules.length || index === activeIndex) return
        schedules = allSchedules()
        activeIndex = index
        apply(schedules[index])
        save()
    }
    // +1 the next schedule, -1 the one before, going round.
    function cycle(step) {
        if (schedules.length < 2) return
        switchTo((activeIndex + step + schedules.length) % schedules.length)
        notice("“" + title + "” · " + (activeIndex + 1) + " of " + schedules.length, false)
    }
    // Saves a copy of what's showing as a new schedule, and switches to it.
    function saveAsNew() {
        if (!canAddSchedule) return
        var list = allSchedules(), copy = snapshot()
        copy.title = TL.freshTitle(list, title)
        copy.days = []
        list.push(copy)
        schedules = list
        activeIndex = list.length - 1
        apply(copy)
        save()
    }
    function removeSchedule(index) {
        if (schedules.length < 2 || index < 0 || index >= schedules.length) return
        var list = allSchedules()
        remember("Removed “" + list[index].title + "”")
        list.splice(index, 1)
        var next = index < activeIndex ? activeIndex - 1 : Math.min(activeIndex, list.length - 1)
        var changed = index === activeIndex
        schedules = list
        activeIndex = next
        if (changed) apply(list[next])
        save()
        notice(undoLabel, true)
    }
    function toggleDay(index, day) {
        var list = TL.toggleDay(allSchedules(), index, day)
        schedules = list
        days = list[activeIndex].days
        // Don't switch right now just because a day was ticked: start following from the next change of day.
        cfg.lastPlanningDay = TL.planningDay(weekday, nowMin)
        save()
    }
    // If the day to plan for has changed and a schedule has claimed the new day, switch to it.
    function followTheDay() {
        var day = TL.planningDay(weekday, nowMin)
        if (day === cfg.lastPlanningDay) return
        cfg.lastPlanningDay = day
        var index = TL.scheduleForDay(allSchedules(), day)
        if (index < 0 || index === activeIndex) return
        switchTo(index)
        notice("Switched to “" + title + "” for " + TL.DAY_NAMES[day], false)
    }

    // ---- nights off ----
    // Flips the next event's night between "schedule on" and "night off".
    function toggleNight() {
        // Your own time is on: switching off drops it (back to whatever the calendar says).
        if (ownTime) { clearOwnTime(); return }
        // Off only because the calendar has nothing: switching on uses your time for the next event.
        if (nightOff && calendarOff) { setOwnTime(eventMin); return }
        nightOverride = TL.flipNight(night)
        save()
        notice(nightOff ? "Night off: no wake-up for " + TL.DAY_NAMES[night.weekday] : "Schedule back on for " + TL.DAY_NAMES[night.weekday], false)
    }
    function toggleOffDay(day) {
        offDays = offDays.indexOf(day) >= 0 ? offDays.filter(d => d !== day) : offDays.concat([day]).sort()
        save()
    }

    // ---- undo (one level) ----
    function remember(label) {
        undoState = JSON.stringify({ schedules: allSchedules(), activeIndex: activeIndex })
        undoLabel = label
    }
    function undo() {
        if (!undoState) return
        var was = JSON.parse(undoState)
        schedules = was.schedules
        activeIndex = was.activeIndex
        apply(schedules[activeIndex])
        undoState = ""
        undoLabel = ""
        save()
    }

    // ---- selection ----
    function select(index) { selectedIndex = (selectedIndex === index ? -1 : index); editingEvent = false }
    function toggleEventEditor() { selectedIndex = -1; editingEvent = !editingEvent; if (!editingEvent) noteEvent() }
    function clearSelection() { selectedIndex = -1; if (editingEvent) noteEvent(); editingEvent = false }
    // Called when the card closes.
    function putAway() { clearSelection(); pickingColor = false; pickingBackground = false; managingSchedules = false; noteEvent() }

    // ---- recent event times ----
    function noteEvent() {
        if (recentEvents.length && recentEvents[0] === eventMin) return
        recentEvents = TL.pushRecent(recentEvents, eventMin)
        save()
    }

    // ---- colours ----
    function setPalette(index) { paletteIndex = Math.max(0, index); save() }
    // Adds a custom colour that starts as a copy of the current one, and picks it.
    function addCustomColor() {
        if (!canAddColor) return
        customColors = customColors.concat([TL.cleanColor(colors)])
        paletteIndex = presetCount + customColors.length - 1
        save()
    }
    // part is "h", "s" or "l".
    function tuneCustomColor(part, value) {
        if (!colorIsCustom) return
        var list = customColors.slice(), i = paletteIndex - presetCount
        var c = { h: list[i].h, s: list[i].s, l: list[i].l }
        c[part] = value
        list[i] = TL.cleanColor(c)
        customColors = list
        save()
    }
    function removeCustomColor() {
        if (!colorIsCustom) return
        var gone = paletteIndex, list = customColors.slice()
        list.splice(gone - presetCount, 1)
        customColors = list
        // Other schedules point at colours by position: keep them pointing at the same ones.
        schedules = allSchedules().map(function (s) {
            var out = TL.cleanSchedule(s)
            if (out.color === gone) out.color = TL.DEFAULT_PALETTE
            else if (out.color > gone) out.color -= 1
            return out
        })
        paletteIndex = list.length ? presetCount + Math.min(gone - presetCount, list.length - 1) : TL.DEFAULT_PALETTE
        save()
    }

    // ---- loading and saving ----
    property bool loading: false
    // What was last written, to tell our own saves from someone else's changes.
    property string written: ""

    function fillSteps(list) {
        steps.clear()
        for (var i = 0; i < list.length; i++) steps.append(list[i])
        selectedIndex = -1
        revision++
    }
    function load() {
        loading = true
        var list = TL.parseSchedules(cfg.schedules)
        if (!list.length) {
            // Nothing saved in the current form: start from what version 1.1 saved, or the built-in schedule.
            list = [TL.cleanSchedule({ title: cfg.title, eventMin: cfg.eventMinutes, sleepHours: cfg.sleepHours, eventLabel: cfg.eventLabel,
                                       steps: cfg.steps ? TL.parseSteps(cfg.steps) : TL.defaultSteps(), color: cfg.paletteIndex, days: [] })]
        }
        schedules = list
        activeIndex = TL.clamp(cfg.activeSchedule, 0, list.length - 1)
        customColors = TL.parseColors(cfg.customColors)
        recentEvents = TL.parseRecent(cfg.recentEvents)
        offDays = TL.parseDays(cfg.offDays)
        nightOverride = TL.parseOverride(cfg.nightOverride)
        ownTimeSet = TL.parseOwnTime(cfg.ownTime)
        ripple = cfg.ripple
        apply(list[activeIndex])
        written = cfg.schedules
        loading = false
    }
    // Saving waits a moment, so holding a button doesn't write on every tick.
    function save() { if (!loading) saveTimer.restart() }
    function saveNow() {
        saveTimer.stop()
        loading = true
        schedules = allSchedules()
        written = JSON.stringify(schedules)
        cfg.schedules = written
        cfg.activeSchedule = activeIndex
        cfg.customColors = JSON.stringify(customColors)
        cfg.recentEvents = JSON.stringify(recentEvents)
        cfg.ripple = ripple
        cfg.offDays = JSON.stringify(offDays)
        cfg.nightOverride = nightOverride ? JSON.stringify(nightOverride) : ""
        cfg.ownTime = ownTimeSet ? JSON.stringify(ownTimeSet) : ""
        loading = false
    }
    function readClock() {
        var d = new Date()
        nowMin = fixedNow >= 0 ? fixedNow : d.getHours() * 60 + d.getMinutes()
        weekday = fixedDay >= 0 ? fixedDay : d.getDay()
        todayNumber = fixedDate >= 0 ? fixedDate : Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000)
        nowMs = fixedNow >= 0 || fixedDate >= 0 ? new Date(1970, 0, 1 + todayNumber, 0, nowMin).getTime() : Math.floor(d.getTime() / 60000) * 60000
        if (!loading && schedules.length > 1) followTheDay()
        // Once your own time has started (or the calendar is no longer followed), it's gone for good.
        if (!loading && ownTimeSet && !ownTime) { ownTimeSet = null; save() }
        if (!loading) { followCalendar(); checkReminders() }
    }
    // Switches to the schedule the followed event asks for (Settings > Calendar > Schedules
    // by event), once per event, so switching back by hand sticks until the next event.
    function followCalendar() {
        if (!cfg.calendarSwitch || !calEvent || ownTime || schedules.length < 2) return
        var key = calEvent.at + "|" + calEvent.title
        if (key === lastCalendarKey) return
        lastCalendarKey = key
        var index = TL.scheduleForEvent(TL.parseScheduleMap(cfg.calendarScheduleMap), allSchedules(), calEvent.title)
        if (index < 0 || index === activeIndex) return
        switchTo(index)
        notice("Switched to “" + title + "” for " + calEvent.title, false)
    }
    onCalendarEventsChanged: if (!loading) followCalendar()
    // Sends the desktop reminders that are due (Settings > Reminders).
    function checkReminders() {
        if (!cfg.notifyOn || nightOff) return
        var eventAt = Math.round(eventMs / 60000)   // the event's own minute: one key for the whole night, clock change or not
        var due = TL.noticesDue(status, stepArray(), sleepHours, liveEventLabel, eventAt,
                                { soon: cfg.notifySoon, bedtime: cfg.notifyBedtime, repeat: cfg.notifyRepeat, steps: cfg.notifySteps },
                                firedNotices, use24h, liveEventMin)
        if (!due.length) return
        var f = firedNotices
        due.forEach(function (n) { f[n.key] = true; remind(n.title, n.body, n.urgent && cfg.notifyUrgent) })
        firedNotices = f
    }


    Timer { id: saveTimer; interval: 400; onTriggered: store.saveNow() }
    Timer {
        interval: store.active ? 1000 : 15000
        running: true; repeat: true; triggeredOnStart: true
        onTriggered: store.readClock()
    }
    // If the saved schedules change and it wasn't this code that wrote them
    // (another copy of the widget, a restored settings file), load them.
    // A change that only repeats what was last written is ignored, so nothing
    // on the card is ever rebuilt while you're typing in it.
    Connections {
        target: store.cfg
        function onSchedulesChanged() {
            if (!store.loading && store.cfg.schedules !== store.written) Qt.callLater(store.load)
        }
    }
    Component.onCompleted: { load(); readClock() }
    Component.onDestruction: if (saveTimer.running) saveNow()
}
