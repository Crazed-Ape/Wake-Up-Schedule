# The Wake-Up Alarms shortcut

The script can't make alarms itself: iOS only lets Shortcuts do that. So one shortcut, named **Wake-Up Alarms**,
asks the script for tonight's alarm times, deletes the old Wake-Up alarms in the Clock app, and makes the new ones.
Run it by hand, from the script's menu ("Set my alarms now"), or every evening on its own.

It only ever touches alarms whose label has "Wake-Up" in it. Don't use that word in your own alarms.

You need iOS 17 or later (for the Find Alarms and Create Alarm actions) and the Wake-Up script in Scriptable, run
once.

## Build it (about 5 minutes, once)

1. **Let Shortcuts delete alarms without asking.** Open Settings > Apps > Shortcuts > Advanced and turn on
   **Allow Deleting Without Confirmation**. Without it, iOS asks before each delete, and an automation at night
   would wait for you.
2. **Make the shortcut.** Open Shortcuts, tap **+**, tap the name at the top and call it exactly `Wake-Up Alarms`.
   The script looks for it by that name.
3. **Ask the script for the alarms.** Add **Run Script** (Scriptable). Script: `Wake-Up`. Parameter: type
   `alarms`. Turn **Run In App** off.
4. **Find the old Wake-Up alarms.** Add **Find Alarms**, tap **Add Filter**, and set it to **Label contains
   Wake-Up**. Check the filter is there before you run anything: without it, the next step deletes every alarm.
5. **Delete them.** Add **Delete Alarms**. It fills in the alarms from Find Alarms.
6. **Get the new list.** Add **Get Dictionary Value**. Set it to get the value for `alarms` in the **Run Script**
   result (tap the last field and pick Run Script's result).
7. **Go through it.** Add **Repeat with Each**, set to that Dictionary Value.
8. **Inside the Repeat, read the time and the label.** Add **Get Dictionary Value**: `time` in **Repeat Item**.
   Add another: `label` in **Repeat Item**.
9. **Make each alarm.** Still inside the Repeat, add **Create Alarm**. Time: the first Dictionary Value (the time).
   Label: the second (the label). No repeat.
10. **Test it.** Tap play, then open Clock > Alarms. Run it a second time and check again: each Wake-Up alarm
    should be there once, labelled with its step ("Wake-Up · Out of Bed").

## Run it every evening

1. In Shortcuts, tap **Automation**, then **+**, then **Time of Day**.
2. Pick **6:00 PM**, **Daily**, and **Run Immediately**. Turn **Notify When Run** off if it's shown. Tap **Next**
   and pick **Wake-Up Alarms**.
3. Add one or two later times the same way (9:00 PM, 11:00 PM) to catch late changes, like a shift moved in your
   calendar or a night off.

On a night off, or when no step has an alarm, the shortcut deletes the old Wake-Up alarms and makes none.

## What the script hands the shortcut

Run Script returns a dictionary. The keys the shortcut uses:

1. `alarms`: a list, earliest first, of `{ time, label }`. `time` is like `5:50 AM`; `label` is `Wake-Up · ` and
   the step's name (an extra alarm between two steps reads `Wake-Up · Out of Bed → Out of Shower`).
2. `alarmTimes`: the same times without labels. Shortcuts built before labels existed use this one, with the label
   `Wake-Up` on every alarm; they keep working.

Other keys, for automations of your own: `phase`, `nightOff`, `bedtime`, `alarm`, `event`, `alarmAt`,
`eventAt`, `minutesToBed`, `minutesToAlarm`, `windDown` and `windDownText` (give a number of hours as the
parameter, and `windDown` is true once bedtime is that close), `stepTimes` and `steps`.

## When something's wrong

1. **The script says "No word from Shortcuts".** The shortcut isn't named exactly `Wake-Up Alarms`, or Scriptable
   wasn't allowed to run it. Run the shortcut once from Shortcuts and allow what it asks.
2. **Every alarm disappeared.** The Find Alarms filter (step 4) is missing. Add it back before running again.
3. **Wake-Up alarms pile up.** The Delete Alarms step (step 5) is missing, or the filter doesn't say Wake-Up.
4. **The alarms all just say "Wake-Up".** The shortcut uses `alarmTimes` (the older build). Rebuild steps 6 to 9
   to get a label per step, or leave it: the times are the same.
5. **The automation didn't run.** Check it's set to **Run Immediately**, and that the phone was on.
