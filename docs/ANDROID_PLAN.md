# Wake-Up Schedule on Android: the plan

A plan only: no Android code exists yet. It builds on the Android part of [PLATFORMS.md](../PLATFORMS.md),
and checks that plan against what Android and Google Play look like in December 2026.

A second, more detailed design plan is [`android/PLAN.md`](../android/PLAN.md). The two
agree on the shape (a Kotlin app, Jetpack Glance, the shared logic run inside the app, alarms in the Clock app).
This file adds what was checked this month: library versions, Lock Screen widgets on Pixel phones, and the free
way to share an app with friends. "Where the two plans differ", near the end, lists the differences, so they can
be folded into one file when both are reviewed.

## The short version

1. **Today:** Android users can already add the try-out to their Home Screen from Chrome. It opens like an app,
   with its own icon, and runs the widget's real logic. It has no Home Screen widget and sets no alarms.
2. **Recommended next:** a small native app (written in Kotlin, Android's main language) with a Home Screen
   widget. It runs the same shared logic file as every other version, and sets the morning's alarms in the
   phone's own Clock app with one tap.
3. **Getting it to friends:** sign it with Google's free *limited distribution* developer account and share the
   install file (the APK) from the download page. The Play Store can come later if more people want it.
4. **Effort:** about four or five focused build sessions, plus one test on a real Android phone, plus one
   sign-up that only the owner can do.

## What a full Android version needs to do

The same jobs as the iPhone and Plasma versions:

1. Show bedtime, the alarm and the next step at a glance, on the Home Screen (and the Lock Screen where the
   phone allows it), with AM and PM spelled out.
2. Let you change the event time quickly, starting from the current time, like the try-out's time editor.
3. Set the morning's alarms in the phone's own Clock app, so they ring even if the app is closed.
4. Follow the same rules as every other version, by running the shared logic file
   (`package/contents/code/timeline.js`) rather than a copy rewritten in another language.

## The options

| Option | What friends get | Shared logic | Effort | Cost |
|:--|:--|:--|:--|:--|
| A. The installable try-out (done) | An app icon that opens the card; no widget, no alarms | The same file, in the browser | Done | None |
| B. The try-out wrapped as a Play Store app (a "Trusted Web Activity") | The same as A, but from the Play Store | The same file | 1 session | `$25` plus the Play testing rule below |
| C. A native app with a widget (recommended) | A Home Screen widget, the card as the app's main screen, one-tap alarms | The same file, run inside the app | 4 to 5 sessions | Free for up to 20 phones (see below) |
| D. A native app with the logic rewritten in Kotlin | The same as C | A second copy that can drift from the others | 5 to 6 sessions, plus keeping two copies in step | As C |

B adds little: it's the same page in a Play Store wrapper, still with no widget or alarms. D breaks the project's
rule that every version runs one shared logic file. So the real choice is between staying at A for now and
building C.

## How option C would work

1. **The widget:** built with Jetpack Glance, Google's library for Home Screen widgets. Its latest stable version
   is 1.2.0, released August 26, 2026 ([Glance releases](https://developer.android.com/jetpack/androidx/releases/glance)).
   The widget shows clock times (bedtime, the alarm, the next step) rather than a countdown, so it only has to
   redraw when one of those moments passes, not every minute. That keeps the battery cost close to zero.
2. **The shared logic:** run with AndroidX JavaScriptEngine, which runs JavaScript in a sandbox using the
   phone's own WebView engine, so the app ships no engine of its own. Its latest stable version is 1.1.1,
   released September 23, 2026, which also fixed `JavaScriptSandbox.isSupported()` giving wrong answers
   ([JavaScriptEngine releases](https://developer.android.com/jetpack/androidx/releases/javascriptengine?hl=en)).
   The app checks `isSupported()` on start. If a phone can't run the sandbox (an old WebView), the fallback is a
   small bundled engine such as QuickJS, which PLATFORMS.md first proposed; which QuickJS library to use was not
   checked in this run.
3. **Alarms:** the app asks the phone's Clock app to create each alarm, with Android's standard "set alarm"
   request (`AlarmClock.ACTION_SET_ALARM`, with the hour, minute and a label), so the alarms live in the Clock app
   and ring like any other ([AlarmClock reference](https://developer.android.com/reference/android/provider/AlarmClock)).
   The app needs only the ordinary "set an alarm" permission, not the special permission for exact alarms.
   One thing to test on a real phone first, as `android/PLAN.md` also says: there's no reliable way to clear
   yesterday's alarms in every Clock app, so old alarms may pile up.
4. **The Lock Screen:** Pixel phones got Lock Screen widgets back with Android 16 QPR2, and Android Authority
   reports that any widget can go there ([Android Authority](https://www.androidauthority.com/android-16-qpr2-lock-screen-widgets-pixel-phones-how-use-3621781/)).
   Unverified: whether other phone makers allow it, and whether the widget needs any extra setting for it. On
   phones without Lock Screen widgets, `android/PLAN.md`'s idea fits: an ongoing notification ("Bed 9:50 PM",
   then the sleep left counting down by itself), which shows on any Lock Screen.
5. **Building it:** GitHub Actions builds the APK on every release, as PLATFORMS.md planned, and attaches it to
   the release. The download page's Android box then links the newest APK, the same way the Windows box will
   link the newest installer.

## Getting it onto friends' phones

Android now checks who made an app before it installs from outside the Play Store:

1. **When:** from September 30, 2026 in Brazil, Indonesia, Singapore and Thailand, on certified phones running
   Android 8 or newer, and around the world in 2027 ([Android developer verification](https://developer.android.com/developer-verification)).
   Friends in the United States can still install an unverified APK today; in 2027 they won't, without the
   workaround in point 4.
2. **Free account for small groups:** a *limited distribution* account is free, needs no government ID, and
   shares any number of apps with a small group of phones. Google's March 2026 announcement and its Developer
   Console help say up to 20 phones ([Developer Console help](https://support.google.com/android-developer-console/answer/16561738?hl=en),
   [Android Developers Blog](https://android-developers.googleblog.com/2026/03/android-developer-verification.html?hl=en));
   the verification page now says up to 50. Check the number at sign-up.
3. **Full account:** `$25` once, for sharing with anyone ([Developer Console help](https://support.google.com/android-developer-console/answer/16561738?hl=en)).
4. **The workaround for unverified apps:** a one-time "advanced flow" in the phone's settings: turn on developer
   mode, restart, wait one day, confirm with a fingerprint or PIN, and then unverified apps can be installed with
   a warning ([Android Developers Blog](https://android-developers.googleblog.com/2026/03/android-developer-verification.html?hl=en)).
   That's too much to ask of friends who only try easy things, so it's no plan for them.
5. **The Play Store:** the same `$25` account, but a personal account made after November 13, 2023 must first run
   a closed test with at least 12 testers, opted in for at least 14 days in a row, before the app can be
   published ([Play Console help](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)).
   Worth it only if the app should reach people outside the owner's circle.

So the recommended route is the free limited distribution account: friends download the APK from the download
page, Android lets it in because it's signed by a verified developer, and nobody pays anything. Opening the
account is the owner's step: it's a new account in their name.

## Steps and effort

| Step | What gets made | Needs | Effort |
|:--|:--|:--|:--|
| 1 | The app's skeleton: the card as its main screen, the shared logic running through the sandbox, and the existing logic tests run against it | Nothing new | 1 session |
| 2 | The Home Screen widget (Glance), redrawn at bedtime, the alarm and each step | Step 1 | 1 to 2 sessions |
| 3 | One-tap alarms in the Clock app, and the time editor built around now | Step 1 | 1 session |
| 4 | GitHub Actions builds and signs the APK and attaches it to a release; the download page links it | Step 1, and a signing key kept as a repository secret | 1 session |
| 5 | A test on a real Android phone: install, widget, alarms, Lock Screen on a Pixel | Someone with an Android phone | 30 minutes of their time |
| 6 | The limited distribution account, and the app registered to it | The owner's own sign-up | The owner's 15 minutes |

Steps 2 and 3 can run side by side. Nothing here needs a Mac or special hardware: Android builds run on GitHub's
Linux runners.

## Where the two plans differ

1. **The Lock Screen:** `android/PLAN.md` says phones have no Lock Screen widgets (tablets only) and plans an
   ongoing notification instead. Since Android 16 QPR2, Pixel phones do have them (source above). Both are worth
   doing: the widget on Pixels, the notification everywhere else.
2. **Sharing the app:** `android/PLAN.md` expects a one-time identity check and "possibly a fee" before verification
   reaches the owner's country. This file adds the free limited distribution account, which needs no ID and no fee
   for a small group, and the Play Store's 12-tester rule.
3. **Library versions:** this file names the current stable versions (Glance 1.2.0, JavaScriptEngine 1.1.1); the
   other plan names the libraries without versions.

## What to decide

1. **Whether to build option C now,** or stay with the installable try-out (option A) until the Windows version
   ships.
2. **How to share it:** the free limited distribution account (recommended), the `$25` full account, or the Play
   Store.

## Not checked in this run

1. Which QuickJS library would make the best fallback, if the sandbox turns out to be missing on some phones.
2. Lock Screen widgets on phones other than Pixels.
3. Whether the limited distribution limit is 20 or 50 phones today (Google's pages disagree).
4. The try-out's install steps on a real Android phone: the steps on the download page follow Chrome's documented
   behavior (installing from the menu works without a service worker since Chrome 108 on Android,
   [Chrome for Developers](https://developer.chrome.com/blog/update-install-criteria)), but no Android phone was
   used.
