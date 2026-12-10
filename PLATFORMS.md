# Platforms: what exists, what's planned

One repo, one shared core, a thin layer per system, and a download site (`docs/`) that offers each.

## The shared core

1. **Logic:** `package/contents/code/timeline.js` and `calendar.js`. Plain JavaScript with no UI: every version uses these files, never a copy that drifts. The web try-out and the iPhone script get `timeline.js` built in by `tools/build_docs.py`; the Windows app loads them as they are.
2. **Backgrounds:** `shaders/`, one file per background. Plasma and Windows run them compiled (`tools/build_shaders.py`); the try-out and the iPhone run the same sources with WebGL2, built into `docs/try/backgrounds.js` and the iPhone script by `tools/build_docs.py`. A new background reaches every version with those two builds.
3. **The card:** every QML file under `package/contents/ui/` except `main.qml` and `Runner.qml` uses plain Qt only. The Windows app reuses them unchanged.
4. **Settings and their defaults:** `package/contents/config/main.xml`, read by every version.
5. **Rule:** a shared file never imports anything from KDE (`org.kde.*`), except the settings pages, which the Windows app loads with small stand-ins (`windows/stand-ins/`). The Windows app's self-test fails on any QML warning, so a shared file that starts needing KDE shows up there.

## Linux (KDE Plasma 6): done

`package/`, installed by `install.sh`, or as `docs/downloads/wake-up-schedule.plasmoid` from the site.

## Web try-out: done

`docs/try/`: the card drawn in HTML, with the widget's own logic and its moving backgrounds (the same controls: the picker, Flow, the Angle dial, Animation and Strength, and colours of your own). No install, no account; saves on the device. No panel icon, widgets, alarms, reminders or calendar. It's the way in for anyone curious, on any device. Where the browser has no WebGL2, the painted night sky stands in, as on the widget; where the device asks for less motion, the background holds still.

## Windows: built, waiting for its first run on Windows (the owner's pick: the full card plus text on the taskbar, from the start)

`windows/` (how it's built and what can break: `windows/README.md`). It builds and passes its self-test on Linux; its GitHub Actions build is `.github/workflows/windows.yml`.

1. **What it is:** a small Qt app (Qt Quick, the same QML card) that lives in the system tray, opens the card as a borderless popup, and also shows the moon and text on the taskbar like the Plasma panel icon.
2. **Taskbar text:** Windows 11 has no supported way to put things in the taskbar, so it's a small always-on-top window placed over a free part of the taskbar, kept in place when the taskbar, the screen or Explorer changes, and hidden for fullscreen apps. This part can break with a Windows update; the tray icon and card keep working if it does, and it can be switched off.
3. **The thin Windows layer:** downloads (Qt's network, instead of curl), notifications (Windows notifications, instead of notify-send), settings (Qt's settings storage, with the same keys and defaults as `main.xml`), starting with Windows, the settings window (the six pages, without Kirigami), and updates (download the new installer).
4. **Windows 10:** the same app. Qt 6 supports Windows 10 version 1809 or later, up to Qt 6.12, the last Qt version for Windows 10.
5. **Building:** GitHub Actions on a Windows runner builds the installer on every merge and attaches it to a release; the site links to the newest. Nobody needs a Windows machine to build it, only to try it.

## iPhone: Scriptable now (the owner's pick), a real app maybe later

1. **Now:** `iphone/Wake-Up.js` in Scriptable, set up from `docs/iphone/`. It's built from `iphone/widget.js` and the shared logic (so a logic fix reaches the phone too), carries the version number, and updates itself: once a day its menu checks the repo, and a newer version is one tap.
2. **Backgrounds on the iPhone:** a still picture behind the Home Screen widgets, since a widget can't animate. The app draws it in a hidden web page with the same shaders and saves it; the widgets only read it. The menu picks the background, its strength and another moment of it; Flow, Angle and Animation have nothing to move here. The Lock Screen keeps iOS's own look.
3. **Later, if people use it:** a real iPhone app (`$99` a year, built in the cloud, TestFlight first, the App Store last). It would run the same JavaScript logic through JavaScriptCore. Real alarms (AlarmKit) need iOS 26, which the iPhone XR can't run.

## Android: planned, not started

The detailed plan, with the choices to make before building: `android/PLAN.md`; what was checked against Android and Google Play in December 2026, and where the two differ: `docs/ANDROID_PLAN.md`.

1. **Shape:** a native Android app (Kotlin) with a Home Screen widget, the card as its main screen, and the shared JavaScript logic run inside it (a small JavaScript engine such as QuickJS), so the rules stay the same everywhere. Qt for Android could reuse the QML card, but Home Screen widgets have to be native either way, so native throughout is simpler.
2. **Alarms:** Android lets an app create alarms in the phone's own Clock app directly, so it can set the whole morning's alarms with one tap and no Shortcuts-style workaround.
3. **Getting it to people:** an APK on the site to start (one download, then "allow this source" once), the Play Store later if it's worth it. Google's developer verification for apps installed from outside the Play Store starts in a few countries from September 2026 and goes global in 2027, so the APK route will need a verified developer account by then.
4. **Building:** GitHub Actions can build Android apps on Linux runners, so no special machine is needed.

## The download site

`docs/`, published with GitHub Pages (Settings > Pages > Deploy from a branch > `main`, `/docs`). Pages needs the repo to be public, or the organization on a paid plan. Generated files are rebuilt with `python3 tools/build_docs.py`; `--check` fails when they're out of date.
