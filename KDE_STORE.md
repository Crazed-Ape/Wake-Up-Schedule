# The KDE Store listing (ready to paste)

Once the repo is public, putting the widget on the KDE Store (store.kde.org) lets anyone install it from Plasma
itself: right-click a panel > "Add or Manage Widgets" > "Get New" > search "Wake-Up Schedule" > Install. This is
the text and the files for that listing. It needs the owner's KDE Store account; nothing here has been sent
anywhere.

## Before the first upload

1. **The repo public** (the widget's own update check and the site need that too).
2. **A license.** The store asks for one, and the repo has no `LICENSE` file yet. The fonts inside are under the
   SIL Open Font License (their notices are in `package/contents/fonts/`), which allows shipping them with any
   license for the widget itself. Whichever license is picked, add it as `LICENSE` at the repo's root as well.
3. **The file to upload:** `docs/downloads/wake-up-schedule.plasmoid`, built by `python3 tools/build_docs.py` (it's
   the whole `package/` folder in one file, and always matches the version in `package/metadata.json`).

## The listing

**Category:** the Plasma 6 widgets (applets) category.

**Name:** Wake-Up Schedule

**Summary (one line):** Works back from an event time: when to be asleep, when the alarm rings, and each step
until you're out the door.

**Description:**

Give it the time something starts, and it works backwards: when to be asleep, when the alarm rings, and each step
until you're out the door. The moon in the panel shows the next thing that matters: your bedtime until then, how
much sleep is left after it, then the next step of the morning, with AM and PM always spelled out.

1. A card with the event time, hours of sleep and every step, each one a click to change; steps before a moved
   step keep their gaps.
2. After bedtime it goes live: the sleep you'd get if you fell asleep this minute, counting down, in green
   fading to red.
3. Several schedules, which can switch themselves by weekday; nights off with no alarm.
4. Follow a calendar (any iCal link, such as Google Calendar's secret address): the next shift sets the event
   time, and your bedtime and alarm move with it.
5. Desktop reminders before and after bedtime, and a panel alert.
6. Nine panel layouts, moving backgrounds, colours, and larger, brighter small print for easy reading.
7. Its own one-click updates from GitHub.

Also for Windows 10 and 11, for iPhone (as a Scriptable widget), and to try in any browser: see the project page.

**Version:** the `Version` in `package/metadata.json`.

**Tags:** sleep, alarm, bedtime, schedule, routine, calendar, clock

**Link to source / homepage:** https://github.com/Crazed-Ape/Wake-Up-Schedule

**Screenshots** (the store shows the first one largest): run `python3 tests/render.py /tmp/wakeup-pictures`
and pick from what it saves, for example `1_plan_afternoon.png` (the card), `15_live_sleep_11pm.png` (live sleep
after bedtime) and one of the panel layout pictures. Pictures from a real desktop look better, if there's time.

## Each new version

1. Raise the version, add to `CHANGELOG.md`, and run `python3 tools/build_docs.py` (as for any release).
2. On the store page, upload the new `docs/downloads/wake-up-schedule.plasmoid` and set the version; paste the
   version's part of `CHANGELOG.md` as the changelog.

A copy installed from the store is the same widget with the same ID, so its own update button (from GitHub) and
the store's updates both work; neither loses the schedules or settings.
