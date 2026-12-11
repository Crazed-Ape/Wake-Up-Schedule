# Android: the plan

Nothing here is built yet. `docs/ANDROID_PLAN.md` checks the same plan against Android and Google Play as they
were in December 2026 and lists where the two differ. This is the plan the owner can pick from, so the Android version can start the day
it's wanted. It follows `PLATFORMS.md` (a native app, the shared logic run inside it) and fills in the details.
Where a fact about Android isn't settled, it says so; check those before building.

## What it should do

The same promise as the other versions, shaped for a phone:

1. **Home Screen widget:** bedtime, sleep left and the next step, in the night's colours, with AM and PM spelled out
   and the key time large. Sizes from a 2×1 strip to a 4×2 card with the steps.
2. **On the lock screen:** Android phones have no lock-screen widgets (recent Android versions brought them back on
   tablets only, as far as I know: check on the owner's phone), so the lock screen gets an **ongoing notification**
   instead: "Bed 9:50 PM" before bedtime,
   "Sleep now: 6h 50m" counting down after it, the next step in the morning. A notification's timer counts down
   by itself, so it stays right without the app waking up every minute.
3. **The card:** the app's one screen is the card: event time, hours of sleep, steps, schedules, night off.
4. **Alarms in one tap:** "Set my alarms" puts the morning's alarms in the phone's Clock app.
5. **Calendar following, reminders and updates** as on the desktop.

## The shared logic

`package/contents/code/timeline.js` holds every rule about times; the phone must give the same answers. Three ways:

| Way | How | For | Against |
|:--|:--|:--|:--|
| A. JavaScript inside the app | Jetpack's JavaScriptEngine (a sandboxed V8 from the phone's WebView), or a small engine such as QuickJS bundled in | The very same file, built in like the iPhone script; a fix reaches Android with the next build | Calls are asynchronous (JavaScriptEngine) or need a native library (QuickJS); a little slower to start |
| B. Kotlin copy, checked against the original | Rewrite the rules in Kotlin; a test runs both on thousands of cases (`tests/` already fuzzes the rules) and fails on any difference | Fast, simple, no engine | Two copies to keep in step; the test is what keeps them honest |
| C. Kotlin from TypeScript | Not worth it for one 600-line file | | |

⭐ **A with JavaScriptEngine**, falling back to B if the engine is missing on old phones. The widget never runs the
logic itself: the app works out the next day's times once (and whenever something changes) and hands the widget
plain numbers and words, so the widget stays instant.

Calendar following doesn't need `calendar.js` on Android: the phone's own calendar store (`CalendarContract`) already
expands repeating events, as the iPhone's does. It needs the calendar permission, asked for only when it's switched on.

## Alarms: who rings them

| Way | How | For | Against |
|:--|:--|:--|:--|
| A. The Clock app | `AlarmClock.ACTION_SET_ALARM` with "skip the Clock screen", one per alarm; needs only a permission granted at install | The alarms you already trust, with your own sounds; nothing for this app to keep running | Clearing yesterday's alarms has no general way: `ACTION_DISMISS_ALARM` exists but Clock apps differ in what they do with it, so old alarms may pile up (needs testing on the owner's phone) |
| B. The app rings them itself | `AlarmManager.setAlarmClock()` and a full-screen alarm screen | Complete control: it can clear and reset every night by itself, follow the calendar on its own, never pile up | It must be a real alarm clock (sound, snooze, full-screen over the lock screen); Android 12 to 14 added permissions for exact alarms and full-screen screens, which a sideloaded app gets but which the Play Store only allows for alarm apps |

⭐ **A first** (it's what the owner asked for: alarms in the phone's own Clock app, set in one tap), with a test on the
owner's phone of what happens to old alarms. B only if A piles alarms up.

## Building and installing

1. **Language and screens:** Kotlin, Jetpack Compose for the card, Jetpack Glance for the widget. Minimum Android 8
   (API 26), which covers nearly every phone in use.
2. **Look:** the card's colours come from one hue like `Theme.qml`; the same fonts (DM Mono, Outfit, Nunito,
   Poppins) ship inside, as on the desktop.
3. **Building:** GitHub Actions on a Linux runner (no special machine), as `PLATFORMS.md` says: Gradle builds a signed
   APK on every merge and attaches it to the release, like the Windows installer. The signing key is a repository
   secret the owner makes once; losing it means people must reinstall, so it needs a backup.
4. **Installing, as close to one tap as Android allows:** a link on the download page; the phone asks once to allow
   installs from the browser, then "Install". Updates: the app checks the releases once a day and offers "Update
   now", which opens the new APK's install screen (Android always shows that screen for sideloaded apps).
5. **Google's developer verification** for apps installed outside the Play Store (dates in `PLATFORMS.md`): before it
   reaches the owner's country, the APK must come from a verified developer account. That's a one-time identity
   check for the owner (and possibly a fee); worth doing before the first public release.

## Order of work, each step usable on its own

1. The card screen with the shared logic, saving on the phone. (The try-out shows what it covers.)
2. The Home Screen widget, fed by the app.
3. The ongoing notification for the lock screen, and its on/off switch.
4. "Set my alarms" through the Clock app, tested on the owner's phone.
5. Calendar following, then reminders.
6. Signed release builds from GitHub Actions, the download page's Android box, in-app update.

Rough size: steps 1 to 4 are about the size of the Windows app (a few thousand lines); 5 and 6 about half that again.

## Picks for the owner, before building

1. Who rings the alarms: the Clock app (⭐, as asked) or the app itself?
2. The shared logic: JavaScript inside the app (⭐) or a Kotlin copy with a matching test?
3. The lock screen: an ongoing notification with a live countdown (⭐), or nothing there?
4. Getting it: an APK from the download page (⭐ to start), or the Play Store later (a `$25` one-time developer fee
   when last known, and Google's review)?
5. Which phone and Android version to test on first.
