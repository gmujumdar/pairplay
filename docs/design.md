# PairPlay design

Dec 17, 2026 · @Girish

How PairPlay (“Fair play, every pair.”) will be built: an offline web app for doubles in any court or table sport, with no server, hosted on GitHub Pages. Requirements are in the separate requirements doc.

## Tech stack

Every part is small and widely used. The whole app should be under about 100 KB.

| Part | Choice | Why |
| --- | --- | --- |
| Language | TypeScript | JavaScript with checks that catch mistakes early |
| Screens | Preact | About 4 KB; loads fast on cheap phones |
| Styling | Plain CSS, phone’s built-in font | No extra downloads; adjusts to any screen |
| Saved data | IndexedDB, via idb-keyval | Built into every browser; room for years of history |
| Offline and install | Web app manifest + service worker (vite-plugin-pwa) | Home screen icon; works with no signal |
| Build | Vite | Turns the code into plain files |
| Tests | Vitest (rules), Playwright (screens) | Proves pairing and screens work before release |
| Hosting | GitHub Pages, published by GitHub Actions | Free; each approved change goes live automatically |

## How the parts fit

The rules are kept apart from the screens, so they can be tested on their own.

1. **Screens** (Preact) show data and send the organiser’s taps to the store.
2. **Store** holds the current state (roster, tonight’s session, points) and is the only part that changes it.
3. **Rules** are plain functions with no screen code: pick who sits out, make pairs, add up points. Given the same input and the same random seed, they always give the same answer, which makes them easy to test.
4. **Storage** saves the store to IndexedDB after every change, and loads it when the app opens.
5. **Backup** turns the whole store into one JSON file, and reads it back.
6. **Service worker** keeps a copy of the app’s files on the phone so it opens with no signal.

## Screens

Five screens; four are on a bottom tab bar (Tonight, Round, Points, Settings) and Swap opens from a court. A thin navy band with the PairPlay name and tagline stays at the top of every screen. Mock-ups: [PairPlay screens](https://claude.ai/artifact/24pRwbKLc2DEpKncefdgmb).

| Screen | Shows | Organiser can |
| --- | --- | --- |
| Players | Tonight screen: compact header with End session and court −/+; “Here” list in tick-in order with an arrival number and a Sit button; “Not here” list in the order added; Add player at the bottom; Make round button showing how many play and sit | Tick arrivals (the first tick starts the session); tap Sit; untick to mark as left; add a player; change courts; make the next round |
| Round | Who is sitting out, at the top; each court as a compact card with its two pairs and a ⋯ menu | Tap the winning pair; mark “no result”; fix a result; reshuffle (before any result); swap a player; make the next round |
| Swap a player | The four players on that court; then who to swap with: the two opponents on that court, players on other courts without a result, and players not playing this round (sitting out or just arrived) | Pick who moves and who they swap with; players on court trade places, a player from outside comes in |
| Points | Each player’s games played tonight, points tonight and running total, highest first, and days attended (all-time games played on tablet and laptop widths). Tap a heading to sort by it, tap again to reverse; the choice is not saved, and # stays the place by total. Below it, a Partners grid with a Tonight / All time switch | See the date of the last backup |

**Settings screen** (applies to every session on this phone). It also has a Sport choice (badminton by default), which changes only wording, such as “table” instead of “court” for table tennis, and an About line with the app name and tagline:

| Setting | Default |
| --- | --- |
| Time zone | India (IST) |
| Time format | 12-hour (8:40 pm) |
| Points for a win / loss | +50 / −50 (a change applies from the next game) |
| Usual number of courts | 2 |
| Court names | Empty (courts show 1, 2, …). Comma separated, e.g. A, B; up to 12 letters each, no duplicates. Used in order; a court with no name shows its number. |
| Backup reminder | after 14 days |
| Save backup file / Restore | buttons |

Look: navy (#14213D) for text and structure, yellow (#FFC400) only for the main action on each screen, orange only for sitting out, red only for losses and errors. The phone’s own font, nothing downloaded; 26 px titles, 18–19 px names, 13–14 px labels. Settings also holds the roster (rename, hide). Main buttons are at least 48 px tall. Text is at least 14 px, with high contrast for use in a bright hall.

## Data model

Five kinds of record, plus one Settings record holding the values on the Settings screen. Points totals are worked out from game results, not stored, so a fixed result corrects every total automatically. Each game keeps the win and loss points in force when it was played, so changing the setting does not change past games.

| Record | Fields |
| --- | --- |
| Player | id, name (unique), hidden (yes/no) |
| Session | id, date, court count, list of attendance entries, list of rounds, ended (yes/no) |
| Attendance entry | player id, arrived at (time), on time (yes/no), left at (time or empty), sit-out count, wants to sit next (yes/no) |
| Round | number, list of games, list of players sitting out (with “volunteered” yes/no) |
| Game | court number, pair A (2 player ids), pair B (2 player ids), winner (A, B, or no result), swaps made |

Points for a player = the sum of each game’s win or loss points (+50 / −50 by default), across all sessions. Games played = games where the player was on court at the end, counted tonight and all time; “no result” games count as played. Days attended = the number of different session dates on which the player was ticked in (a tick undone before round 1 is already removed). Partner grid = for each pair of players, the games they played as partners that have a winner: tonight as W or L in game order, comma separated; all time as counts (“5W 2L”). Rows and columns are the players in the Points table order; the grid scrolls sideways on a phone with names fixed on the left. With no session running, Tonight shows the last session. Nothing new is stored: all of this is worked out from saved sessions.

## Sit-out logic

Runs first each round, before pairing.

1. **Who is playing:** everyone ticked in and not marked as left, kept in tick-in (arrival) order.
2. **How many sit:** players − (4 × courts used), where courts used = the smaller of the court count and players ÷ 4 (rounded down). Under 4 players: stop and show a message.
3. **Volunteers first:** players marked “sit next” fill the spots. If there are more volunteers than spots, those with the lowest sit-out count sit.
4. **Round 1:** no special rule needed: the arrival tie-break below already makes the last to arrive sit first.
5. **Then by fairness:** the remaining spots go to players with the lowest sit-out count, and among equals the latest arrival first (no random pick). A player who sat last round is skipped unless there is no other choice.
6. **Update counts:** each player who sits gets +1 to their sit-out count. A player joining after round 1 starts with a count equal to the lowest count among players already there; as the latest arrival they are first in line to sit.

## Pairing logic

The app tries many random line-ups and keeps the one with the lowest “repeat score”. Lower is better; 0 means no repeats at all.

1. Shuffle the playing players and split them into groups of 4, one per court. In each group, players 1 and 2 are one pair, 3 and 4 the other.
2. Work out the repeat score from tonight’s earlier games:
   - +100 for each pair who were partners before (times how often)
   - +10 for each two players who were opponents before (times how often)
   - +1 extra per repeat if it happened in the last round, so older repeats are preferred
3. Repeat steps 1 and 2 about 3,000 times and keep the line-up with the lowest score. If a score of 0 is found, stop early.
4. Reshuffle runs the same steps with a new random seed and the same sit-outs, counting the current line-up as already played, so it gives new partners (and opponents) whenever another line-up exists.

Partner repeats weigh 10 times more than opponent repeats, so the app gives up an opponent repeat before a partner repeat. This takes well under a second on a cheap phone.

**Results and swaps:** the winner gets +50 each, the loser −50 each. When a player is swapped mid-game, the players on court at the end of the game get the points. The swapped-in player’s sit-out still counts.

## Storage, offline and backup

All data stays on the one device, in the browser’s IndexedDB storage.

- **Saving:** the whole store is saved after every change, so closing or refreshing the app loses nothing.
- **Keeping data safe:** on first open, the app asks the browser to keep its storage permanently (`navigator.storage.persist`). On iPhone, adding the app to the home screen does the same job.
- **Backup:** “Save backup file” downloads one file, named like `pairplay-backup-2026-12-17.json`. “Restore” loads such a file and replaces all data after a confirm step. The Points screen shows the date of the last backup. When a backup is over 14 days old, a dot shows on the Settings tab and End session offers to save one. No banner during play.
- **Offline:** the service worker stores the app’s files on first visit. After that the app opens with no signal. A new version loads quietly the next time the app opens with signal.
- **Format version:** each saved file carries a version number, so later app versions can still read old backups.

**Dates and times:** India time (IST, UTC+05:30, `Asia/Kolkata`) by default, whatever the phone’s own setting. Shown as `17 Dec 2026` and `8:40 pm`. Saved in the backup file with the offset, e.g. `2026-12-17T20:40:00+05:30`, so a backup reads the same on any device. A session belongs to the IST date it started on, even if it runs past midnight.

## Groups, backup and reset

Added 1 Jan 2027. **All of this is in version 1.0.0.** The sections above describe the app before groups; this section says what changes. Mock-ups: [groups and reset screens](https://claude.ai/artifact/7FonxHtXKeQikbQQLmq8fa).

### Data

A new Group record sits above players and sessions. The pairing, sit-out and points rules do not change, because they only ever see one group.

| Record | Fields |
| --- | --- |
| Group | id, name (unique), players, sessions, current session, last backup date, and its own settings: sport, win and loss points, usual courts, court names |
| App | list of groups, which group is open, and the shared settings: time zone, time format, backup reminder days |

### Screens

| Screen | Change |
| --- | --- |
| Top band | Shows the group name instead of the tagline. Tap to open Groups. During a session it shows a lock, and tapping it says “End this session first to change group.” |
| Groups (new) | Lists the groups with player and session counts. Tap one to open it, or add a group. |
| New group (new) | Name, sport, and an empty list or names copied from another group. Copied players get new ids, so points never mix. |
| Settings | Split into “This group” and “All groups on this phone”. Rename the group here. |
| Save backup (new) | This group only, or everything |
| Restore (new) | Ticks for each group in the file, with session counts in the file and on the phone |
| Reset (new) | This group only, or everything; backup suggestion; typed confirmation |

### Moving today’s data

- On first open after the update, the saved data becomes the first group, called “My group” until it is renamed.
- The new data is saved under a new storage key. A browser tab still running the old version then cannot overwrite it.
- The old copy is kept as a safety net. It is deleted when the first group is reset or deleted, or when everything is reset.

### Backup and restore

- **File:** format 2, holding one or more groups. The name says what is inside, for example `pairplay-tuesday-badminton-2027-01-01.json` or `pairplay-all-2027-01-01.json`.
- **Checks:** a file with missing or wrong parts is refused before anything changes.
- **Matching:** a group in the file replaces the group with the same id on the phone, after a confirm step. If there is none, it is added. A format 1 file has no group, so the organiser chooses to add it as a new group or replace an existing one.
- **Running session:** a backup taken during a session restores with that session ended.
- **Last backup date:** kept for each group. It means a download was started; the browser does not tell the app whether the file was saved.

### Reset

1. Choose this group only, or everything.
2. See the last backup date and the number of sessions since then, with a button to save a backup. This step can be skipped.
3. Type the group’s name, or RESET for everything. The reset button stays off until the text matches, ignoring capitals and extra spaces.
4. The data is removed. A group that was reset stays in the list, empty, and stays open. It keeps its id, so a backup of it restores into the same group.

A reset group keeps only its name and sport, and its other settings go back to the defaults. Resetting everything removes all groups and starts with one empty group.

### Delete group

- A button in Settings below Reset, for the open group. Always shown. Deleting the only group leaves one new, empty group; the shared settings stay.
- Same backup suggestion and typed group name as Reset. Refused during a session.
- The group is removed from the list, and the first remaining group opens. A backup of a deleted group can still be restored; it comes back as an added group.

### Keeping data safe in Safari

Safari can delete a site’s saved data after seven days of browser use without a tap on that site ([MDN](https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)). The app asks the browser to keep its data, and Settings shows whether the browser agreed. It is not confirmed that this always stops Safari’s seven-day clean-up, so regular backups still matter. Safari and Chrome do not share data, so the organiser should use one browser.

### Tests

- Today’s data moves into the first group with the same players, points and sessions.
- Nothing done in one group changes another.
- Switching, adding, restore, reset and delete are refused during a session.
- Old backup files restore; damaged files are refused and change nothing.
- Restoring, resetting or deleting one group leaves the others as they were.
- Saving and restoring a file is tried by hand in both Safari and Chrome.

## Layout on phones, tablets and laptops

One layout that stretches, designed for the smallest phone first.

| Screen width | Layout |
| --- | --- |
| Under 600 px (phones) | One column; tab bar at the bottom; courts stacked |
| 600–1000 px (tablets) | Courts in 2 columns; tab bar at the bottom |
| Over 1000 px (laptops) | Content up to 1100 px wide and centred; courts in 3 columns |

Screens are tested at 360 px (small Android), 390 px (iPhone), 768 px (tablet) and 1280 px (laptop). Supported browsers: current Chrome, Safari, Firefox and Edge, plus their versions from roughly the last 5 years. The exact oldest phone is not known until tested.

## Testing, build and release

Every change is checked automatically before it goes live.

- **Rule tests (Vitest):** nobody sits twice before everyone sits once; volunteers sit first and it counts; the last to arrive sit first in every round, including players who join mid-session; no repeat partners while avoidable; points add up after fixes and swaps; 4 to 40 players with 1 to 8 courts never crash.
- **Screen tests (Playwright):** a full session run through at 360 px and 1280 px wide, including tick-in order, a swap, points, settings and a backup download.
- **Release:** code lives in a public GitHub repo. A change goes in through a pull request; GitHub Actions runs all tests, then publishes to GitHub Pages when the change is merged.

**App version:** kept in `package.json` and shown at the bottom of Settings. A new feature raises the middle number (1.0.0 to 1.1.0); a fix raises the last one (1.0.0 to 1.0.1). The tests on a pull request fail if the app changed and the version did not go up. Version 1.0.0 is the first with groups, reset and delete. The first step was also published as 1.0.0 for a short time on 1 January 2027, by mistake; groups then went out as 0.3.0.

## Code folder layout

```
pairplay/
  src/
    rules/        sit-out, pairing, points (no screen code)
    store/        app state and the actions that change it
    storage/      IndexedDB save/load, backup file
    screens/      Players, Round, Swap, Points, Settings
    styles.css
    main.tsx
  tests/
    rules/ store/ ui/   Vitest tests
    e2e/          Playwright tests
  public/         icons, manifest
  docs/         requirements.md, design.md (copies of these docs)
  .github/workflows/test.yml, deploy.yml
```

## Build plan

Five steps, each one usable and reviewed before the next.

1. **Rules:** sit-out, pairing and points as tested functions, no screens yet.
2. **Players and Round screens:** roster, arrivals, make round, record winners. Saved on the phone. First version to try at a real session.
3. **Swap, Points and backup:** swap mid-game, points table, save and restore file.
4. **Offline and home screen:** service worker, app icon, tablet and laptop layouts.
5. **Polish:** fixes from real use at a session.

Set-up done before step 1: created the GitHub repo `pairplay` and turned on GitHub Pages.

Status on 17 Dec 2026: steps 1 to 3 are done and live at https://gmujumdar.github.io/pairplay/ (repo gmujumdar/pairplay). Step 4 is next. This doc and the requirements doc are also kept in the repo under `docs/`.

**Groups, backup and reset (1 Jan 2027, all built).** Three parts, each reviewed before the next:

1. **Safer backup:** refuse damaged files, and show in Settings whether the browser protects the data.
2. **Groups:** move today’s data, add the group screens, and back up or restore one group or everything.
3. **Reset:** this group only, or everything.

Part 3 also includes Delete group.
