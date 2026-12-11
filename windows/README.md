# Wake-Up Schedule for Windows

The full card, the moon and text on the taskbar, and the moon in the tray, on Windows 10 (version 1809 or later)
and Windows 11. It's the Plasma widget's own card and logic, run by a small Qt program instead of by Plasma.

## Installing

1. Download `WakeUpSchedule-Setup.exe` from the newest release (the download page links it).
2. Double-click it. There are no questions and no administrator prompt: it installs for you alone, starts with
   Windows, and opens the card when it's done.
3. The first time, Windows may say "Windows protected your PC", because the installer isn't signed (a signing
   certificate costs money every year). Click "More info", then "Run anyway". On a new Windows 11 PC with Smart App
   Control switched on, an unsigned program may be blocked outright; until the app is signed, the only way past
   that is switching Smart App Control off (Windows Security > App & browser control), which on many Windows 11
   versions can't be switched back on without resetting Windows, so it's better to wait for a signed version there.

Updating: click "Update to v…" at the bottom of the card, or run a newer installer. Your schedules and settings
stay. Removing: Settings > Apps > Installed apps > Wake-Up Schedule > Uninstall. Settings are kept in
`%APPDATA%\Wake-Up Schedule\settings.ini`, the calendar copy and a small log in `%LOCALAPPDATA%\Wake-Up Schedule`.

## Using it

1. **The card:** click the moon on the taskbar or in the tray. It opens by the clock, like Windows' own panels,
   and goes away when you click elsewhere (the pin keeps it open). Everything on it works as in the Plasma widget
   (README, "Using it").
2. **The taskbar text:** the moon and the next thing that matters, just left of the clock. Settings > Taskbar
   text has the same nine layouts and options as the Plasma panel icon. Middle-click it for the next schedule.
   On a light taskbar it sits on a dark pill so its colours stay readable.
3. **Right-click** the taskbar text or the tray moon: open the card, night off, back to the calendar, read the
   calendar now, a test reminder, the next schedule, settings, quit.
4. **Settings:** the same six pages as on Plasma (Card, Taskbar text, Look, Calendar, Reminders, Updates) plus
   Windows: the taskbar text on or off and how far from the tray, starting with Windows, and where the log is.
5. **Reminders** are Windows notifications. Clicking one opens the card. Windows decides how long they stay, so
   Plasma's "stay on screen until dismissed" setting isn't offered here.

## How it's built

```
windows/
  src/main.cpp           starts the app: one copy per user, settings, the QML, the log
  src/Settings.*         the saved settings, shaped like Plasma's Plasmoid.configuration; keys, types and
                         defaults are read from package/contents/config/main.xml and config/windows.xml
  src/Host.*             what QML can't do: files in the app's folders, downloading the installer
  src/taskbar_win.cpp    Windows only: where the taskbar and tray are, full-screen apps, starting with Windows
  src/taskbar_other.cpp  stand-ins for those, for the Linux build used in testing
  src/FormData.h         Kirigami's FormData, for the shared settings pages
  qml/App.qml            the Windows counterpart of main.qml: tray, menu, card, taskbar text, settings
  qml/CardWindow.qml     the card's window by the tray
  qml/TaskbarText.qml    the taskbar text's window
  qml/SettingsWindow.qml the settings pages, filled and saved like Plasma's settings window
  qml/ConfigWindows.qml  the Windows page
  qml/WinCalendarFeed.qml, WinUpdater.qml   Qt's networking in place of curl and the Plasma updater
  qml/SelfTest.qml       --selftest: opens every window, checks it, saves pictures
  stand-ins/             small stand-ins for the KDE pieces the shared settings pages import
  config/windows.xml     the Windows-only settings
  icons/                 tray moons (tools/make_icons.py) and the program icon (tools/make_web_icons.py)
  installer/             the Inno Setup script
```

Nothing in `package/` is copied: the installed app keeps the same `package/` and `windows/` folders beside the
program, so a fix to the card or its logic reaches Windows with the next build.

GitHub Actions builds it with `.github/workflows/windows.yml`: on every pull request that touches `package/` or
`windows/` it builds, runs the self-test on a real Windows desktop and keeps the installer as the run's
artifact; on `main` it releases a new version number with its installer.

To build it yourself on Windows: Qt 6.8 or later (with Qt Quick) and Visual Studio 2022, then

```
cmake -S windows -B build -A x64 -DCMAKE_PREFIX_PATH=C:\Qt\6.8.3\msvc2022_64
cmake --build build --config Release
cmake --install build --config Release --prefix dist
windeployqt --release --qmldir windows/qml --qmldir package/contents/ui dist/WakeUpSchedule.exe
dist\WakeUpSchedule.exe --selftest selftest --data selftest\data
```

It also builds and runs on Linux for development, with Qt 6.8 or later (`taskbar_other.cpp` pretends there's a taskbar; Ubuntu 24.04's own Qt is 6.4, too old for the card):

```bash
cmake -S windows -B /tmp/wus-build -G Ninja && ninja -C /tmp/wus-build
WAKEUP_ROOT=$PWD QT_QPA_PLATFORM=offscreen /tmp/wus-build/WakeUpSchedule --selftest /tmp/wus-shots --data /tmp/wus-data
```

`WAKEUP_LIGHT_TASKBAR=1` pretends the taskbar is light, to see the pill.

The installer carries everything the program needs, Microsoft's Visual C++ runtime included, so it runs on a
fresh Windows with nothing else installed. The build checks that by installing it, running the self-test on the
installed copy with none of the build's own Qt in reach, and uninstalling it.

## What can break

Windows has no supported way to put text on the taskbar. The taskbar text is a small window kept on top of it,
placed by the notification area's position (`TrayNotifyWnd`, which Windows 11 still has). If a Windows update
changes that, the text may sit in the wrong place or hide; the tray moon and the card keep working, Settings >
Windows can move the text or switch it off, and the log says what the app found.
