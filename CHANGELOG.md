# Changes

## Unreleased

1. **Eight more moving backgrounds,** twenty-three in all, drawn and coloured like the others, so the colour sliders recolour them and Flow, Angle, Animation and Strength work the same way:
   1. **Dunes:** wind-rippled sand at dusk seen from above: long shaded slip faces, ripple marks creeping downwind, veils of blowing sand and the odd glinting grain.
   2. **Silk:** shot silk stirring in a draught, the card's colour where a fold faces you and a neighbouring hue where it turns away, with a gloss along each fold.
   3. **Marble:** polished black marble with long pale veins and fine hairlines tinted with your colour, and a window's reflection gliding across that makes tiny crystals sparkle.
   4. **Flame maple:** a dyed, lacquered curly-maple top. Bands of light roll across the grain as the board tilts, the way figured maple shimmers on a guitar.
   5. **Agate:** slices of banded agate, some with a hollow of tiny crystals at the core, lit from behind by a lamp that wanders.
   6. **Backlit leaf:** a leaf held up to the sun, its veins and cells glowing, swaying a little, with shadows passing over it.
   7. **Peacock:** a peacock's train up close. The eyes and the loose barbs around them shimmer as the feathers quiver.
   8. **Jellyfish:** moon jellies pulsing through deep water, each at its own beat, with drifting specks and shafts of light from above.
2. **Aurora and Rainy window are drawn anew,** replacing the versions in 1.13.0:
   1. **Aurora:** curtains of light over a dark sky, sharp and bright along the bottom and fading up into a second colour, with rays sliding along them and brightenings that run their length; brighter where a curtain folds.
   2. **Rainy window:** rain on glass over a city's blurred lights; small drops bead up and dry, big ones hold, then slip down in jerks and leave a trail. Each drop shows a small, upside-down view of the lights behind it.
3. **The card's text stays readable over every background.** Over a moving background, the title, the event time and the steps sit on a soft panel of the card's own colour, darkened, and every letter has a faint dark glow round it. The panels are faint at the usual Strength and grow more solid as it goes up. Where shaders can't run, the panels are there without the glow.
4. **Brighter small print for everyone:** notes, step gaps, captions and the AM or PM beside each time now read at 4.5:1 or better on every preset card colour. Large print (Settings > Card > Reading) still makes them a step bigger and a step brighter, and the AM or PM beside each step now follows it too.
5. The backgrounds panel still fits: twenty-three and Off fill six rows of four in a one-column card, and three rows of eight in a wide one.
6. The backgrounds' test checks every background in the list has a name, a blurb, its shader and its compiled file, and the card's test checks the panels, the glow and the small print's contrast.
7. **The last of the small print reads at 4.5:1 too.** "Asleep by" on the sleep panel does on every card colour. Over a moving background, the softer words in the card's colour (the "schedules" link, the event's date line) and the dimmest small print are lifted to the captions' brightness, and the version line at the bottom gets a panel of its own.
8. **Pool light is a little dimmer at the usual Strength,** in line with Black opal, so the text over its bright net stays readable. At full Strength it's as bright as before.
9. **The backgrounds in the try-out.** The browser try-out draws the same moving backgrounds as the widget, from the widget's own shaders (built in by `tools/build_docs.py`, so a new background arrives with a rebuild), with the same controls: the sparkle button beside the colours opens a picker with a live preview of each, Flow, the Angle dial (it clicks every 45°; Shift turns freely; double-click for 0), Animation and Strength. Colours of your own, with Hue, Strength and Brightness sliders, as on the widget. Where the browser has no WebGL2 the painted night sky stands in, and where the device asks for less motion the background holds still.
10. **iPhone: a background behind the Home Screen widgets,** as a still picture (a widget can't animate): Menu > Background picks it, its strength and "Another moment". The app draws it in a hidden web page with the same shaders when the look changes, and the widgets read the saved picture; with none saved they keep the plain colour. Over a picture the widget sits on a darker gradient and its tinted words are lighter, and a bright background is toned down behind the words, so grey words keep a contrast of 4.5 to 1. The Lock Screen keeps iOS's own look.
11. **Credits:** the noise functions the backgrounds share (from David Hoskins, MIT licence) now carry their notice in `shaders/common.glsl`, and `NOTICE.md` lists everyone else's code and fonts. The Windows app installs Qt's licence (LGPL-3.0) beside itself, and its settings' About section links to it.
12. **The When to Sleep box is a little see-through,** so a moving background shows faintly behind it, and **it folds to one row:** the chevron at its top right leaves the moon, when to be asleep by, the hours of sleep and how long until bedtime. Click the row or its chevron to open it again; the card remembers which way you left it.
13. **A Text boxes slider** (backgrounds panel, and Settings > Look) sets how solid the dark boxes behind the words are, from 100% (as before) down to off. The glow round the letters stays, so the words stay readable.
14. The iPhone setup page drops its Done buttons: five short steps read fine as a plain list.
15. **The download site has a new front page.** It opens with the browser version: a headline, one button and a phone showing the real card, with your own device's app right under it and every other device folded into one row each. The page no longer guesses at a device it can't recognise; it just lists the four the app comes for.
16. **The site calls the web page "the browser version"** and marks it as a page that opens in your browser, drawn icons replace the emoji, and a still night sky with a few slow twinkles sits behind every page.
17. **The browser version has the see-through, foldable When to Sleep box and the Text boxes slider** too, a palette icon on its colour button, and a pill-shaped way back to the downloads.
18. **The phone on the front page is alive.** Its screen plays the card by itself, the way a sleepy person would use it: slow scrolling with pauses, and now and then a tap on a time, a colour, a background or the sleep box. It leans toward the pointer, and the invitation in front of it wakes up as the pointer comes near, more over the phone and most over the invitation itself. The light circling the invitation now moves in every browser. With less motion asked for, all of it holds still.
19. **The phone on the front page has twin lights, a reflection and answers a push.** Two soft lights, one gold and one blue, follow each other round its invitation; the invitation and the pointer are faintly reflected in the glass, the pointer set well off and soft, as an arrow or a hand to match the real one; a click on the phone gives it a gentle push that swings back and settles, and only its invitation opens the browser version; and the card now fills the phone's screen from the very top.
20. **The phone on the front page answers only a nearby pointer, and a click on it sounds.** It reacts only while the pointer is on it or right beside it, and it can turn further, the same amount to either side of facing you, before it settles back at its usual angle. A click bumps it from the point of the click: in the middle it goes straight back, near an edge that edge swings away, and each click makes a small tap sound to match. The lights round its invitation are dimmer and slower while the pointer is away, softer, and trail longer tails. With less motion asked for, it holds still and stays silent.
21. **A new app icon, and the app's name is the front page's headline.** The icon is a gold crescent moon inside a ring that runs round like a clock to an arrowhead, without the old green dot; it replaces the old icon as the browser tab icon, the Home Screen and install icons, and the Windows program's icon, in every size (`tools/make_web_icons.py` draws them all from one drawing). On the front page the icon and the name Wake-Up Schedule are now the headline, with "Plan the night from the morning." under them and a clearer line below: "When should you be asleep tonight? Set when you need to be somewhere tomorrow, and it works back through your morning to the answer."
22. **The phone on the front page opens with a quick tour.** About a second after the page loads, its screen spends 40 seconds showing every main thing the card does, never still for more than 2 seconds: the event time, the night off, the hours of sleep, LIVE and PLAN, folding the sleep box, changing a step's time, adding and removing a step, the clock, a colour and a background. The order follows the card from top to bottom, but each part's order, buttons and amounts are random, so it plays differently every time. A switch it flips, such as the night off, is put back only after it has done something else, so it rarely undoes itself straight away. Every tour changes the background once (now and then to a second one a couple of seconds later), usually with a colour changed just before or after it; a colour change sometimes has a second thought and moves on to another colour, never one it has already shown. Then it slows to its usual sleepy pace until the page is loaded again. Whenever it is about to sit still for more than 2 seconds, it scrolls back to the top first. In its slower part too, a colour or background it has just picked is now and then swapped for another after a short look, a few times at most.
23. **The browser version's top row stays put.** The row with the colour, background and 12h/24h buttons now stays at the top of the screen while the schedule scrolls under it, in the browser version and on the front page's phone. Opening the colours or backgrounds from further down scrolls up to show them, and closing them goes back to where you were.
24. **The installed browser version keeps clear of the phone's status row.** Where the page runs under the phone's clock and battery, as from an iPhone's Home Screen, it starts below them and the top row stops below them too, with its colour carried up behind the clock. Where the phone keeps its status row to itself, nothing changes.
25. **The phone on the front page has a status row:** the time now, in your own 12 or 24 hour style, with signal, Wi-Fi and battery beside the camera. It turns dark on the lighter card colours so it stays readable.
26. **Typed times understand more ways of writing them:** "6 p.m.", "5:50 a.m.", "noon", "midnight", "6h30" and "6h" now work wherever you type a time (browser, Plasma and Windows). Before, some were refused and the box ran out of room for others.
27. **Nights the clocks change are right in the browser version and on iPhone.** Bedtime, the time left and each step were an hour off on those two nights. Every version now also says when your event's time is skipped that night, or when an alarm's time comes twice and which of the two it is. On iPhone, the alarms menu warns about that alarm.
28. **Faint words are readable.** The title bar's words turn dark on the yellow and green cards, the chosen AM or PM in the browser version's time editor is dark on its pale button, and a night off dims the plan less, so you can still read it.
29. **A short night's red, orange and green are lighter,** so the bedtime and the hours of sleep stand out on the dark box. The moons in the panel and the tray keep their colours.
30. **Browser version: the time editor's Set button works on a narrow screen.** The panel moved as you pressed it, so the press was lost and only Enter set the time.
31. **Windows: the About section says more:** that the app is free software under the GPL with a link to its page, what stays on your PC and the two things it goes online for.

## 1.13.0

1. **Eight more moving backgrounds,** fifteen in all, each coloured from the card's colour like the first seven and moved by the same Flow, Angle and Animation controls:
   1. **Aurora:** curtains of the northern lights over a starry sky, hanging from a sharp lower edge that folds like a ribbon, made of fine rays that flicker and lean as they rise, with a different hue high up where the air is thinnest.
   2. **Rainy window:** a night city out of focus behind misted glass. Drops sit, grow and slide down in fits and starts, wiping a clear path and leaving a trail; each one is a lens showing the lights behind it upside down, with a dark rim, a bright crescent at its foot and a glint on top.
   3. **Ferrofluid:** black magnetic liquid seen at a low angle. Where the magnet beneath it pulls, the surface rises into a hexagonal field of spikes that grow, sway and sink as the magnet moves; the glossy pool mirrors a glowing backdrop, and the studio's lights run up each spike as coloured stripes.
   4. **Pool light:** the floor of a sunny swimming pool. The bright net of caustics is worked out from how the rippling surface focuses the light, with faint colour fringes where red and blue bend differently, and the tiles wobble through the water.
   5. **Lava lamp:** wax blobs rising when warm and sinking when cool, stretching as they go, merging and pinching apart, lit from the bulb below.
   6. **Liquid crystal:** a nematic liquid crystal under a polarising microscope. Dark brushes sweep out from the defects where the molecules twist; everywhere else the crystal splits the light into interference colours that flow as it warms and cools, and the stage turns slowly.
   7. **Cymatics:** sand on a plate driven by a speaker. At each resonance the sand gathers on the lines where the plate stays still; the tone moves on, the sand dances loose and settles into the next figure, and grains jitter wherever the plate moves.
   8. **Kaleidoscope:** coloured glass chips and beads tumbling in oil, seen through three mirrors that repeat them into a seamless pattern. Overlapping chips mix their colours, and each reflection is a touch dimmer.
2. The backgrounds panel shows all fifteen as live previews: four across in a one-column card, eight across in a wide one.

## 1.12.0

1. **Clock-change nights count real hours.** On the two nights a year the clocks change, bedtime moves so the hours of sleep are real hours (an hour earlier the night the clocks go forward, later the night they go back), and the card says the clocks change tonight. Every other night is unchanged.
2. **The panel icon stays readable** on light panels and side panels: a colour that would be hard to read against the panel is darkened or lightened, keeping its hue, and on a panel at the side of the screen the icon settles on one layout and stays inside the panel. The Windows taskbar text keeps its colours readable the same way.
3. **Calendar following is on from the start.** Nothing changes until a calendar link is pasted.
4. **iPhone: big times on the Lock Screen.** A new default layout puts the time that matters in big type with AM or PM, the alarm under it and the countdown in words; no backing plate unless asked; circles that can hold bedtime or the alarm; the line above the clock with the weather. The old layouts stay in the menu. Following a calendar gains "only events named", "be there early by" and "your own time, just this once". Updates install by themselves (or only tell you, or not at all), and the menu can go back to the version before. `iphone/ALARMS.md` says how to build the alarm shortcut.
5. **The download page puts your own device first,** in large type, with steps for the iPhone (on the Home Screen in a minute, or the Lock Screen widget), Android (installed from Chrome) and Linux. The Windows button turns on with its first release.
6. **The try-out's time editor:** tap any time for one sheet with it in large type, how far it is from now, nudges, AM and PM buttons, "Set to now", times used before and typing; the steps above follow, as on the card. Larger times throughout.
7. The design labs for the iPhone widgets and the iPhone setup steps are kept in the repo (`labs/`, `iphone/setup-steps/`), and the examples say "Shift".

## 1.11.0

1. **Windows 10 and 11.** The same card, logic and settings, as a small program: the moon and the next thing that matters on the taskbar beside the clock (the same nine layouts as the panel icon), a moon in the tray coloured by how the night is going, the card by the clock, reminders as Windows notifications, calendar following and its own updates. The installer needs no answers and no administrator password, starts with Windows and opens the card. `windows/README.md` says how it works and what to expect.
2. **Larger, brighter small print** (Settings > Card > Reading, off at first): the card's notes, step gaps, captions and the AM or PM beside each time a step bigger and lighter. The big times stay as they are.
3. **iPhone: the same logic, and updates itself.** The iPhone script is now built from the widget's own logic, so a fix reaches the phone too, and it carries the version number. Once a day its menu looks for a newer version; when there is one, it's the first thing in the menu, one tap away. The morning Lock Screen line keeps AM or PM on the alarm that rang.
4. **Calendar:** a repeating event that began more than about ten years ago is found again (it was skipped), and calendars full of old repeats are read about 200 times faster. Every-other-week repeats follow the calendar's week start (Monday when it doesn't say), a repeat's last day given as a date is included, and `webcal://` links work.
5. Saving the card as a picture works when the Pictures folder's path has spaces in it, and goes to the home folder when there is no Pictures folder.
6. The calendar line's "Last read" time follows the 24-hour setting.
7. The download site offers Windows, and its Plasma download (which was missing) is there.

## 1.10.0

1. **Seven moving backgrounds** for the card, each drawn live on the graphics card and coloured from the card's own colour, so the colour sliders recolour them as you drag:
   1. **Night sky:** the stars, now at three depths (the far ones drift slower), with a faint band of the galaxy and a few that shimmer.
   2. **Galaxy goo:** glossy goo packed with holographic glitter that oozes and folds over itself; dark lanes curl through it, and flakes flash as they tilt toward the light.
   3. **Lava:** plates of crust drifting on molten rock, glowing along their cracks, with ropy folds in the melt and bubbles that swell and pop.
   4. **Soap film:** a soap bubble's skin, with real thin-film interference colours that drain into bands and swirl.
   5. **Ink in water:** two inks billowing and curling through dark water, glowing where they thin to wisps.
   6. **Black opal:** play-of-colour, each grain flashing and sliding through the spectrum as the stone tilts.
   7. **Bismuth:** stepped hopper crystals with a rainbow oxide, under a light that circles overhead.
2. **A backgrounds panel:** the new sparkle button beside the colours button opens it, and it can be open together with the colours. Each background has a live preview in your colour, plus an Off tile.
3. **Flow** (-100 to 100, still at 0): which way the background drifts and how fast; -100 races straight up, 100 straight down. **Angle**, a dial from 0 to 359 degrees, turns that direction clockwise; its arrow shows where it's heading. **Animation** sets the pace of the effect itself (the oozing, bubbling, shimmer), from paused to about 2.8 times normal. **Strength** (the old star brightness) sets how much shows: the default keeps the busy ones calm behind the text, and 100% is full colour. Every pattern moves seamlessly, with no edges or repeats.
4. The controls take a scroll, the arrow keys once clicked (Shift for bigger steps), and a double-click to go back to the default. The dial clicks to every 45 degrees; hold Shift to turn it freely.
5. The same settings are in Settings > Look > Background.
6. Opening the colours, backgrounds or schedules now eases their contents in.
7. Animations stop while the card is closed or Effects is off. Where Plasma draws without the graphics card, the old painted night sky shows instead, and the panel says so.

## 1.9.0

1. **Settings in six pages** instead of one long one, listed down the side of the settings window: **Card** (clock, button steps, sleep panel, size, popup window), **Panel icon** (what it shows, text, moon, colour and alert, mouse), **Look** (lighting, shadows, glow, stars), **Calendar** (connect, which event, your own time, upcoming events, schedules by event), **Reminders** (at night, in the morning) and **Updates**. Each page is split into titled sections.
2. Things that belong together now sit together: the panel moon's shadow moved from the card's look to Panel icon > Moon; the note about the panel's colours now sits under "Colour it by how the night is going" instead of under the alert; the calendar's read interval sits with the link.
3. Sliders and notes shrink with the window instead of being cut off at its right edge, and notes are in the smaller grey type.
4. Pressing Apply no longer writes back the card's own data (schedules, nights off, your own time and the like), which the old single page listed. A change made on the card while the settings window was open could be undone by Apply.

## 1.8.0

1. **The card fits its content by itself** (Settings > Card > Size, the default): one column as tall as what's on it. When one column would be taller than the screen allows, it shows two columns side by side instead (event time and sleep on the left, the steps on the right), so nothing needs scrolling. It checks again whenever the content changes, with a little slack so it never flips back and forth at the edge.
2. **Or the size you set:** drag a bottom corner of the card to resize it (the grips show when you point at a corner). From 680 pixels wide it shows two columns; widths between 460 and 680, where one column would look stretched and two would be cramped, snap to the nearer of the two. The height you drag to is the tallest it gets before scrolling; it never grows taller than its content. Double-click a corner to go back to fitting itself. Width and tallest height can also be typed in Settings > Card.
3. In Plasma's standard popup and on the desktop, Plasma's own resizing works the same way while the size is set by hand.

## 1.7.0

1. **Your own time for one event while following a calendar.** Changing the event time on the card now sets it for the next event only: it wins over the calendar, and over a night off, until it starts, and then the calendar takes over again by itself. Nothing to remember to switch back.
2. It's pinned to one moment, not a clock time, so it can't jump to another day or come back after it's used. A later calendar read never moves it. Nudging it past the present moves it to tomorrow, and the card says so.
3. The card shows "Your time, this once · today 12:00 PM" with "✕ use calendar" to drop it early, and names in amber any calendar event before it that it skips. Right-click > "Back to the calendar" drops it too, and the tooltip says "(your time, this once)".
4. A night off only because the calendar has nothing turns back on from the card's night switch, with your own time for that one event.
5. Settings > Calendar > "Changing the time": untick it to have edits change your own fallback time instead, as before.
6. Messages at the bottom of the card wrap inside it instead of running past its edges, and stay up longer when they're long.

## 1.6.1

1. **The panel alert is off until you pick one.** In 1.6.0 it came on as red by default, so the moon and the time turned full red the moment bedtime passed, hiding the colours that show how much sleep is left. Settings > Panel icon > Alert still offers red, a pulse, or both.

## 1.6.0

1. **Upcoming events** under the event time: the next few after the one being followed (0 to 10 of them, 1 to 14 days ahead), only the ones the name filter follows or every event.
2. **Schedules by event:** lines like `Shift = Work` switch to the Work schedule when the followed event's title contains "Shift". It happens once per event, so switching back by hand sticks until the next one.
3. **Desktop reminders** (Settings > Reminders, off until switched on): "Sleep soon" a set time before bedtime, one at bedtime, then again every set number of minutes until the alarm, and optionally at each morning step. Bedtime ones can stay on screen until dismissed. None on a night off. They use `notify-send`; right-click > "Send a test reminder" tries it.
4. **Panel alert:** the panel icon turns red, pulses, or both, past bedtime (or a set number of minutes before it) and, if wanted, in the morning once only the event is left. "None" keeps the old look.

## 1.5.0

1. **Follow a calendar.** Settings > Calendar takes the event time from a calendar's iCal link, such as Google Calendar's "Secret address in iCal format". The next timed event in it becomes the event time, and bedtime, the alarm and every step move with it. Your own event time stays saved and is used whenever the calendar has nothing coming up.
2. Calendar settings: only follow events whose titles contain certain words; be there a set number of minutes early; how many hours ahead to look; what a night with nothing coming up means (your own time, or a night off with no alarm); whether the event takes the calendar event's name; and how often to read the calendar.
3. Under the event time, a line says where tonight's time came from ("Calendar: Shift"), or why the calendar isn't being used. Pointing at it shows when the calendar was last read and your own time.
4. Right-click the widget > "Read the calendar now" reads it at once. The last good copy is kept in `~/.cache/wake-up-schedule/calendar.ics`, so a missing network or a restart still has it.

## 1.4.1

1. **Night off.** A switch under the event time takes the next night off: no bedtime, no alarm, no live countdown, and the panel just says "Off". It turns itself back on once that event has passed. Weekdays can also be set as always off ("Nights off" in the schedules list), and the switch can turn one of those back on for a single night. Right-click the widget for the same switch without opening the card.
2. A small button in the card's title bar restarts the Plasma shell, after asking.
3. Tooltips show above the thing you're pointing at, so the mouse pointer no longer covers them. (Nothing in a window can be drawn over the pointer, so they move out from under it instead.) At the very top of the card, where there's no room above, they show below, far enough down to clear the pointer.

## 1.4.0

1. **AM and PM are spelled out** everywhere a time used to end in "a" or "p".
2. **Panel icon spacing.** Three settings: the gap between the moon and the text beside it (below zero, the text slides over the moon), the gap between separate pieces of text, and how far down the moon any text on it sits. Two rules hold whatever the numbers: the moon is always drawn underneath text, and pieces of text never cover each other.
3. **Look sliders.** Lighting strength, the card shadow's darkness and size, the coloured glow round the card, and the shadow under the panel's moon.
4. **Tooltips are always on top.** A tooltip is lifted to the top of the window while it shows, so nothing (the colour sliders, for one) can draw over it or cut it off.
5. **Clicking the version** now checks your clone as well as GitHub, and says "matches your clone" when it does. While the repo is private, GitHub can't be asked; that is now a note beside the answer instead of the whole answer.
6. Messages such as "Removed … Undo" sit just above the version line instead of on it.

## 1.3.0

1. **Install from your clone.** After a `git pull`, the bottom of the card offers "Install v… from your clone": one click installs it, a second restarts the Plasma shell. The widget compares the clone's `package` folder with the installed copy each time the card opens, so it also notices changes that didn't raise the version number. Nothing is downloaded and the network isn't touched. `install.sh` records where the clone is (`~/.config/wake-up-schedule/clone-path`), so run it once from the clone to switch this on.

## 1.2.0

1. **Schedules.** Save several complete setups (title, event time, hours of sleep, steps, colour) and switch between them: arrows beside the title, a list under it, middle-click on the panel icon, or optionally the scroll wheel. A schedule can claim days of the week and then switches itself on for them, at noon the day before. Edits always save into the schedule that's showing. A schedule from 1.1 is carried over as the first one.
2. **Live sleep.** When under 8 hours of sleep are left, the sleep panel shows what you'd get if you fell asleep this minute, counting down, with the bar part-filled to match. A LIVE / PLAN switch flips it; a setting chooses when it happens (never, under 8 hours, or only once the bedtime has passed).
3. **Time buttons** move by 30 and 15 minutes. Settings can change that separately for the event time and for steps. Scrolling moves by the smaller amount; Shift, or the arrow keys with Shift, by one minute.
4. **Typing fixed.** Text and time fields no longer change what you're typing. Clicking a time puts the cursor where you clicked instead of selecting everything; what you type stays as typed, with a note underneath saying how it will be read; Enter or clicking away sets it; Escape puts the old time back. Nothing on the card is rebuilt while you type.
5. **Panel icon.** The moon is bigger (a setting, 40 to 100% of the panel's thickness). "Big moon behind the time" puts the time over the moon's lower third. Four new layouts: bedtime over alarm, time over countdown, bedtime-alarm-event in a row, and a sleep meter.
6. Reset moved from the settings window to the schedules list ("Reset this one"), where it can be undone.

## 1.1.1

1. Fixed: any click that changed the card's height (opening a row, the event time or the colours) froze the card for a moment. The shadow under the card was being repainted and blurred on every resize; it is now drawn in a way that costs nothing to resize, and the stars are no longer repainted either.
2. The colour drawer opens at once instead of sliding, so the popup window resizes once, not on every frame.

## 1.1.0

1. The popup is now just the card: no frame or starry rectangle around it. It opens in a window of the widget's own (Settings > Popup switches back to Plasma's standard popup).
2. Stars show faintly inside the card instead (brightness is a setting).
3. The colour buttons moved into a drawer behind the droplet button in the title bar, and you can make your own colours with hue, strength and brightness sliders (up to 12).
4. Saving a picture no longer hides, moves or resizes anything on the card.
5. A Settings button on the card.
6. Panel icon: five layouts (the default is now moon + "9:50p"), "always show the bedtime", countdown instead of clock time, text size, bold, desktop font, and tinting on or off.
7. Lighting and depth: raised buttons that press in, a shadow under the card, a lit title bar, beads for the timeline dots, an opening animation. One setting turns all of it off.
8. Undo after removing a step or resetting. Event times you've used before appear as chips under the event time editor. Escape puts editing away, then closes the card.
9. The version number is shown at the bottom of the card, checked against the repo once a day, with a one-click update.

## 1.0.0

First version.
