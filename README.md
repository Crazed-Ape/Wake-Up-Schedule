# Wake-Up Schedule 🤙

A KDE Plasma 6 panel widget. Give it the time something starts, and it works backwards: when to be asleep, when the alarm rings, and each step until you're out the door. The moon in the panel shows the next thing that matters ("9:50 PM" until bedtime, then how much sleep is left, then the next step of the morning).

## Install

You need Plasma 6. Run these as yourself in a normal terminal (no sudo, and not from inside a sandbox, which would install it for the wrong user).

```bash
git clone https://github.com/Crazed-Ape/Wake-Up-Schedule.git
cd Wake-Up-Schedule
./install.sh
```

Then right-click a panel, choose "Add or Manage Widgets", search for "Wake-Up Schedule" and drag it onto the panel. It also works dropped on the desktop, where the card itself is the widget.

`./install.sh` only copies the `package` folder to `~/.local/share/plasma/plasmoids/io.github.crazedape.wakeup/`. Nothing else on the system changes.

Without a terminal: download [`docs/downloads/wake-up-schedule.plasmoid`](docs/downloads/wake-up-schedule.plasmoid) (the whole widget in one file), then right-click a panel > "Add or Manage Widgets" > "Get New" > "Install Widget From Local File…" and pick it. That copy doesn't offer "Install from your clone"; it updates from GitHub instead.

## Other systems and the download site

`docs/` is a small website: one place to try it in a browser (`docs/try/`), download the Plasma widget as a single file, download the Windows version, and set up the iPhone version (`docs/iphone/`, using `iphone/Wake-Up.js` in Scriptable). Android is planned. What exists and what's planned for each system is in `PLATFORMS.md`.

The Windows 10 and 11 version (`windows/`) runs this same card, logic and settings pages, with the moon and text on the taskbar and in the tray, and installs with one double-click: `windows/README.md`.

After changing the widget's logic, the iPhone script, a background or the version, run `python3 tools/build_docs.py` so the site's copies match. The iPhone script is built the same way: edit `iphone/widget.js` (the phone's own part), and the build adds the shared logic and the version to make `iphone/Wake-Up.js`. The try-out and the iPhone draw the backgrounds from the widget's own `shaders/`, which the build puts into `docs/try/backgrounds.js` and the iPhone script.

Other people's code, fonts and libraries in the project, and their licences: `NOTICE.md`.

## Update

Any one of these:

1. **From your clone, with a button:** `git pull` in the clone, then open the card. The bottom line becomes "Install v… from your clone". Click it, confirm, then click "Restart Plasma shell now" (panels blink for a few seconds; open windows are untouched). This works on a private repo and never touches the network. It needs `./install.sh` to have been run from that clone once, which records where the clone is.
2. **From the clone, by hand:** `git pull && ./install.sh`, then `systemctl --user restart plasma-plasmashell.service`.
3. **From GitHub, with a button** (public repos only): when the repo has a newer version, the bottom line becomes "Update to v…".

Plasma keeps the old version in memory until its shell restarts, which is why all three end with a restart. Your schedules, colours and settings are kept.

How the clone check works: each time the card opens, the widget compares the clone's `package` folder with the installed copy, file by file. If they differ, the button appears, even when the version number is the same. If you move or delete the clone, the button simply stops appearing; run `./install.sh` from the new place to point it there.

About the check: once a day, when you open the card, the widget reads `package/metadata.json` from this repo on raw.githubusercontent.com. It sends nothing about you. Settings > Updates turns the daily check off; clicking the version number checks on demand. The check and the one-click update only work while this repo is public. While it's private, the version line says it can't check, and you update from the clone instead. If you run an application firewall, expect it to ask about `plasmashell` reaching raw.githubusercontent.com, and `curl` reaching github.com when you update.

## Remove

```bash
./install.sh --remove
```

## Using it

1. **Open and close:** click the moon. Escape closes it. The pin in the title bar keeps it open when you click elsewhere.
2. **Event time:** click the big time. The buttons move it by 30 and 15 minutes (hold to keep going). Scroll over the field for 15, hold Shift for one minute, or type ("6:10", "610", "6p", "18:10") and press Enter. Times you've used before appear underneath as chips.
3. **Hours of sleep:** click or drag along the bar of eight cells. "Asleep by" follows.
4. **A step's time:** click the row. The same editor opens under it. By default the steps above it move too, so their gaps stay the same (make the shower longer, and the alarm gets earlier). The chain button switches to moving that step alone. A step can't pass its neighbour or go more than 12 hours before the event: the field blinks red at a limit.
5. **Typing a time:** click where you want the cursor. What you type is left alone until you press Enter or click away; a note under the field says how it will be read. Escape puts the old time back.
6. **Names:** click any name, or the title, to rename it. Enter finishes.
7. **Add or remove steps:** the + adds one in the widest gap. Hover a row for its ×. Removing offers Undo for a few seconds.
8. **Colours:** the droplet button opens them. + makes a colour of your own, with sliders.
9. **Backgrounds:** the sparkle button beside it opens the backgrounds, with a live preview of each in your colour (it can be open with the colours, so you can try a colour against a moving background). Twenty-three of them: Night sky, Galaxy goo, Lava, Soap film, Ink in water, Black opal, Bismuth, Aurora, Rainy window, Ferrofluid, Pool light, Lava lamp, Liquid crystal, Cymatics, Kaleidoscope, Dunes, Silk, Marble, Flame maple, Agate, Backlit leaf, Peacock and Jellyfish, or Off. **Flow** sets which way it drifts and how fast (-100 straight up, fast; 0 still; 100 straight down, fast), the **Angle** dial turns that direction clockwise (drag it; it clicks every 45°, Shift turns freely), **Animation** sets the pace of the effect itself, and **Strength** how much shows. Scroll over any of them, or click one and use the arrow keys; double-click puts it back.
10. **Save as a picture:** the down-arrow button writes a PNG of the plan to your Pictures folder.
11. **Settings:** the sliders button (or right-click the widget > Configure), in six pages: **Card** (clock, button steps, larger small print, the sleep panel, size, popup window), **Panel icon** (what it shows, text, moon, colour and alert, mouse), **Look** (lighting, shadows, glow, the background), **Calendar**, **Reminders** and **Updates**.
12. **The version line** at the bottom: click it to check your clone and GitHub. While the repo is private it can only check the clone, and says so.
13. **Night off:** the switch under the event time takes the next night off (no bedtime, no alarm, the panel says "Off"). It switches itself back on once that event has passed. Right-click the widget for the same switch. For weekdays that never need a schedule, tick them under "Nights off" in the schedules list; the switch can still turn one of those on for a single night.
14. **Restart the Plasma shell:** the circular-arrow button in the title bar, after a confirmation. Handy after installing an update.
15. **From the keyboard:** Tab and Shift+Tab move through every button, row, switch and chip on the card, with a ring round the one you're on; Space or Enter presses it. On the event time or a step, it opens the editor with the cursor in the time field; Up and Down move the time, Escape closes it again. Left and Right change the hours of sleep. Ctrl+Z presses Undo while the message shows. A screen reader hears each part's name, role and state.

### Schedules

A schedule is everything on the card: title, event time, hours of sleep, steps and colour. Click "schedules" under the title to open the list.

1. **Save another:** "Save a copy as new" copies what's showing into a new schedule and switches to it. Rename it by editing the title.
2. **Switch:** click one in the list; or use the arrows beside the title; or middle-click the moon in the panel; or, if you turn it on in settings, scroll over the moon.
3. **Edits save by themselves** into whichever schedule is showing. There is no separate save step.
4. **Days:** tick days of the week on a schedule and it switches itself on for them. It happens at noon the day before, since by the afternoon the next thing to plan is tomorrow morning. A day belongs to one schedule. Switching by hand afterwards sticks until the day changes.
5. **Remove or reset:** the × on a row, or "Reset this one". Both can be undone for a few seconds.

### What it tells you about right now

1. Under the event time: "tomorrow · in 17h 30m".
2. In the sleep panel: how long until bedtime. Once fewer than 8 hours of sleep are left it goes **live**: "Asleep now", the sleep you'd get if you fell asleep this minute, counting down, in the colour for that much sleep. The LIVE / PLAN switch flips between that and the plan.
3. After the alarm: finished steps dim, and a "now" marker sits in the gap you're in, with the time left to the next step.
4. In the panel: nine layouts, from just the moon to bedtime, alarm and event side by side. Its colour follows the night: gold before bedtime, green fading to red as sleep runs short, mint during the morning.

### Following a calendar

Settings > Calendar makes the next event in a calendar the event time, so a new shift moves your bedtime and alarm by itself.

1. **The link:** in Google Calendar on the web, open Settings, pick your calendar under "Settings for my calendars", open "Integrate calendar", and copy "Secret address in iCal format". Paste it into "iCal link"; following is on from the start, so the calendar is used as soon as the link is in. Anyone with that link can read the calendar; it's kept in this widget's settings on this computer only, and "Reset" on that Google page makes a new one if it ever leaks.
2. **What counts:** timed events in the next 24 hours (or fewer, under "Look ahead"). All-day and cancelled events are skipped. "Only events named" narrows it to titles containing any of your words, such as `Shift, Work`.
3. **Early:** "Be there early by" moves the event time before the calendar's start, for a commute or clocking in.
4. **Nothing coming up:** your own event time, or a night off with no alarm.
5. Under the event time, "Calendar: Shift" says the calendar is in use. Point at it for when it was last read. Google can take a while to show a change in the iCal link; right-click the widget > "Read the calendar now" reads it again at once.
6. Repeating events (daily or weekly), skipped dates and moved occurrences are understood. Times are read in this computer's time zone.
7. **Upcoming:** the next few events after the followed one are listed under it. Set how many (0 hides the list), how many days ahead, and whether to list every event or only the ones the name filter follows.
8. **Schedules by event:** with "Switch to a schedule picked by the event's title" on, each line `word = schedule` picks that schedule when the event's title contains the word, such as `Shift = Work`. The first matching line wins; a line naming a schedule you don't have is skipped.
9. **Your own time, this once:** while following, changing the event time on the card sets it for the next event only. It wins over the calendar and over a night off until it starts, then it's gone and the calendar takes over again. A chip under the time says "Your time, this once · today 12:00 PM" with "✕ use calendar" to drop it early; right-click > "Back to the calendar" does the same. If the calendar has an event before yours, the card names it in amber as skipped. A day off with nothing on the calendar: tap "Night off · calendar has nothing · use my time", then set the time. Untick "Changing the time" (Settings > Calendar) to have edits change your own time instead, as before 1.7.0.

### Reminders and the panel alert

1. **Reminders** (Settings > Reminders, off at first) pop up on this computer: "Sleep soon" a set time before bedtime (0 for none), one at bedtime, then again every few minutes until the alarm (0 for no repeats), and, if you like, one at each step after the alarm. Bedtime ones can stay on screen until you dismiss them. Nothing comes on a night off. They need `notify-send` (libnotify), which Plasma desktops normally have; right-click the widget > "Send a test reminder".
2. **Alert** (Settings > Panel icon > Colour and alert, "None" at first): the moon and text turn red, pulse slowly, or both, once bedtime has passed. "Starts" moves that earlier; "Also in the morning" adds the time after your last step, when only the event is left. "None" turns it off.

### The card's size

1. **Fit the content automatically** (Settings > Card > Size, the default): one column as tall as its content, or two columns side by side (event and sleep left, steps right) when one column would be taller than the screen.
2. **The size I set:** drag a bottom corner of the card. 680 pixels wide or more shows two columns; widths between 460 and 680 snap to the nearer of the two. The height you drag to is the most it gets before it scrolls. Double-click a corner to go back to fitting automatically.

## If the popup misbehaves

The card opens in its own borderless window, because Plasma's standard popup always draws a frame. If it opens in the wrong place, or won't take typing, turn off Settings > Card > Popup window > "Show only the card" to use Plasma's standard popup instead.

To see the widget's own messages while you reproduce a problem:

```bash
journalctl --user -f -u plasma-plasmashell | grep -i wakeup
```

## For changing it

```
package/                        what gets installed
  metadata.json                 name, ID, and the version number (the only place it's written)
  contents/
    code/timeline.js            every rule about times, steps, schedules, colours and panel text; no UI
    code/version.js             where the repo is; comparing version numbers
    code/calendar.js            reading an iCal calendar and picking the event to follow; no UI
    config/main.xml             the saved settings and their defaults
    config/config.qml           lists the settings pages
    fonts/                      DM Mono, Outfit, Nunito, Poppins (Open Font License)
    shaders/*.frag.qsb          the backgrounds, compiled; built from shaders/ by tools/build_shaders.py
    shaders/effects/*.frag.qsb  the glow round the card's text over a background, compiled the same way
    scripts/update.sh           what "Update to v…" runs (downloads from GitHub)
    scripts/clone.sh            what "Install from your clone" runs (compares and installs, no network)
    ui/
      main.qml                  the only file that talks to Plasma
      Store.qml                 state: loads, saves, knows the time, applies changes
      Theme.qml                 every colour and font, from one hue
      Updater.qml, Runner.qml   version check and install
      CalendarFeed.qml          downloads the followed calendar (curl) and keeps the last copy
      Notifier.qml              desktop reminders (notify-send)
      CompactView.qml           the moon and text in the panel
      FullView.qml              the card
      components/               one file per part of the card
      config/Config*.qml        the settings window's pages: Card, Panel icon, Look, Calendar, Reminders, Updates
      config/Hint.qml, SliderRow.qml   the grey notes and the sliders those pages share
shaders/
  common.glsl                   noise, colour, thin-film interference: shared by every background
  *.frag                        one file per background (stars, galaxy, lava, soap, ink, opal, bismuth, aurora, rain, ferro, pool, lamp, crystal, cymatics, kaleido, dunes, silk, marble, maple, agate, leaf, peacock, jelly)
  effects/textglow.frag         the glow round the card's text over a background (a whole shader, compiled as it is)
tools/
  build_shaders.py              compiles shaders/ into package/contents/shaders (needs qsb; see the file)
  build_docs.py                 builds the download site's generated files
tests/
  test_timeline.js              node tests/test_timeline.js
  test_version.js               node tests/test_version.js
  test_calendar.js              node tests/test_calendar.js
  test_dst.js                   node tests/test_dst.js   (the nights the clocks change)
  test_try_api.js               node tests/test_try_api.js   (every shared name the browser try-out calls exists)
  test_backgrounds.js           node tests/test_backgrounds.js   (the try-out's and iPhone's backgrounds match shaders/ and build)
  settings_pages.py             python3 tests/settings_pages.py   (every settings page loads; stand-ins in settings_stubs/)
  render.py                     runs the real widget against stand-in Plasma modules, checks it, saves pictures
  a11y.py                       the same, from the keyboard only, reading what a screen reader would hear
  stubs/                        those stand-ins
install.sh                      install, upgrade, remove
```

The rule that keeps it easy to extend: **views never change saved data themselves.** They read from `Store` and call its functions (`moveStepTo`, `addStep`, `setSleepHours`…). `Store` asks `timeline.js` what the result should be, and saves.

Where common changes go:

1. **Another built-in colour:** one line in `PALETTE` in `timeline.js`.
2. **Limits** (12 hours, 1-minute gap, 1 to 8 hours of sleep, custom colour ranges): the constants at the top of `timeline.js`.
3. **Built-in steps:** `defaultSteps()` in `timeline.js`.
4. **Button steps:** `STEP_PAIRS` in `timeline.js` (the choices), `eventButtonSteps` and `rowButtonSteps` in `config/main.xml` (the defaults).
5. **A setting:** an `<entry>` in `config/main.xml`, a `cfg_` line and a control on the settings page it belongs to (`config/Config*.qml`; never list a setting on a page that doesn't show it, since Apply writes back every `cfg_` property a page has), then read it as `root.cfg.name` in `main.qml`.
6. **What the panel says:** `headline()` in `timeline.js`; how it's laid out: `CompactView.qml` (a new layout is one more `Component` there, one more name in `kind`, and one more line in the settings list).
7. **Another background:** a `.frag` file in `shaders/` defining `vec4 paint(vec2 px)` (see `common.glsl` for what it gets), one line in `BACKGROUNDS` in `timeline.js`, then `python3 tools/build_shaders.py` and `python3 tools/build_docs.py`, which gives it to the try-out and the iPhone too.
8. **A new part of the card:** a file in `ui/components/` that takes `theme` and `store`, placed in `FullView.qml`. Anything clickable gets a `Press` beside its `MouseArea` (the same action, a name for screen readers), or `tests/a11y.py` fails.

Releasing a version: raise `Version` in `package/metadata.json`, add to `CHANGELOG.md`, push to `main`. Installed copies see it at their next check.

Running the tests (the Python ones need `pip install PySide6-Essentials`):

```bash
node tests/test_timeline.js && node tests/test_version.js
node tests/test_calendar.js && node tests/test_dst.js
node tests/test_try_api.js && node tests/test_backgrounds.js
python3 tests/render.py /tmp/wakeup-pictures
python3 tests/a11y.py /tmp/wakeup-pictures
python3 tests/settings_pages.py
python3 tools/build_docs.py --check
python3 tools/build_shaders.py --check
node iphone/test_widget.js
```

`render.py` normally draws without a graphics card, where the backgrounds fall back to the painted night sky. To check the shaders themselves, run it on a display with OpenGL, for example a virtual one: `QT_QUICK_BACKEND= QT_QPA_PLATFORM=xcb xvfb-run -a python3 tests/render.py /tmp/wakeup-pictures` (the title-bar icons may not show under xvfb's software OpenGL; they do on a real desktop).

The Windows app has its own check, `--selftest` (`windows/README.md`), which also loads every settings page and the card.

## License

Wake-Up Schedule is under the GPL-3.0-or-later license: see [LICENSE](LICENSE). Parts made by others keep their own licenses, listed in [NOTICE.md](NOTICE.md).
