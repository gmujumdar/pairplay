# PairPlay requirements

Dec 17, 2026 · @Girish

## Purpose and users

PairPlay (“Fair play, every pair.”) is a web app that makes fair doubles pairings for a group session of any court or table sport, such as badminton, tennis, pickleball, padel or table tennis. It works round by round and keeps a points table.

- **Who uses it:** one organiser, on one phone. Players do not log in; they look at the organiser’s screen or are told.
- **What it does:** tracks who is present, picks who sits out, makes pairs for every court, records winners, and keeps points.
- **Works offline:** it can be added to the phone’s home screen like an app and keeps working with no signal in the hall.
- **What it does not do:** run singles games, keep game scores (like 21-18), balance teams by skill, or run on players’ own phones.

## How a session runs

All courts start and finish each round together. The steps are:

1. The organiser (one of the players, on their own phone) opens the app. Ticking the first player starts tonight’s session; the court count starts at the usual number and can be changed in the header.
2. The organiser picks players from the saved list (points carry over, so names are kept) or adds new names.
3. The organiser ticks players as they arrive. The app keeps this tick-in order, and the Players list shows players in that order (never alphabetical).
4. Players who want a break can be marked “sit out next round” (volunteer): one tap on the Sit button on that player’s row.
5. The organiser taps **Make round**. The app picks who sits out, then fills each court with two pairs.
6. Before any result is entered, the organiser can tap **Reshuffle** if something looks wrong. Reshuffle gives everyone new partners whenever any other line-up allows it.
7. After the games, the organiser taps the winning pair on each court.
8. Repeat from step 5 until the night ends. Players can join or leave between rounds.
9. The organiser taps End session, shown at the top of the Tonight screen. If a backup is due, the app offers to save one, then shows the Points screen. Its rounds, results and points are saved.

## Pairing rules

Teams are random, but the app avoids repeats. When rules clash, it follows them in this order:

1. **Sit-out rules come first** (next section).
2. **No repeat partners.** Two players who were partners earlier in the session should not be partners again.
3. **No repeat opponents.** Facing the same player again should be rare.
4. **Otherwise random.** Points and skill play no part in pairing.

Repeats will become unavoidable in long sessions. For example, with 8 players each person has only 7 possible partners, so by round 8 someone must repeat. When that happens, the app picks the pairs that have played together the fewest times, and longest ago.

## Sitting out

Nobody sits out twice until every present player has sat out once. Then the count starts again.

- **How many sit:** players present minus 4 for each court used. Example: 14 players, 2 courts means 8 play and 6 sit.
- **Volunteers first:** players marked “sit out next round” fill the sit-out spots first. Volunteering counts as their sit turn, the same as being picked.
- **Then by turn:** remaining spots go to those who have sat out the fewest times; among them, whoever arrived last sits first. So every round the sit-out order runs from the last arrival back to the first, then starts again.
- **Round 1:** first come, first play: the players ticked in last sit out. The same last-to-first order continues in every later round.
- **No back-to-back sits** unless the player volunteered.

## Results and points

Each winner gets +50 and each loser gets -50 by default. Points carry over from one session to the next. A Settings screen holds global choices: sport (changes only wording, such as “table” instead of “court” for table tennis), time zone (India by default), 12- or 24-hour time, points for a win and a loss, usual number of courts, court names (for example A, B; courts without a name show their number), backup reminder, and backup and restore.

- The organiser taps the winning pair on each court. No game scores are entered.
- Sitting out earns 0 points.
- A game that is stopped or not finished can be marked “no result”: 0 points for all four.
- The organiser can fix a wrongly entered result at any time during the session.
- A points table shows, for each player, games played tonight, points tonight, and their running points total across all sessions. The app also keeps each player’s all-time games played. Tapping a column heading sorts the table by that column; tapping it again turns the order round (added 1 Jan 2027). The # column always shows the place by total points.
- Every player’s total starts at 0 (no points from before PairPlay are entered) and can go below zero.
- Points are only for the table. They never affect pairing.

## Partners and attendance

Added 18 Dec 2026. Worked out from results already saved, so past sessions count too.

- **Partner table, tonight:** a grid with player names along the rows and the columns. Each cell shows how that pair did as partners tonight, in game order: W or L, comma separated when they partnered more than once (for example “W, W”). Empty when they did not partner. Players not playing tonight are left out.
- **Partner table, all time:** the same grid across every session. Cells show wins and losses as counts (for example “5W 2L”), since a list of every game would get too long.
- **Attendance:** each player’s days attended, across all sessions. A day counts when the player was ticked in that session, even if they did not play a game. Two sessions on the same date count as one day (rare).
- Hidden players are included. Games marked “no result” do not count. In a game with a swap, only the players on court at the end count, the same as for points.
- No “best pairs” ranking.

## Arrivals, joining and leaving

Players can join or leave at any time; changes take effect from the next round.

- **Arriving:** the organiser ticks the player in. The tick-in order is kept. Ticked before the first round means on time; after that means late.
- **Joining late:** the player enters the pool for the next round. They are the latest arrival, so they are first in line to sit out, then follow the normal last-to-first order.
- **Leaving:** the organiser marks the player as gone. They are left out of later rounds. Their points stay.
- **Swapping mid-game:** if a player has to stop during a game (for example, injury), the organiser can swap in someone who is sitting out or has just arrived. The swapped-in player’s sit turn still counts. Players can also trade places by choice: two players on the same court (changing partners) or on different courts. Swap is always offered for a game with no result yet, even when nobody is sitting out.
- **Coming back:** the organiser ticks them in again. Their sit-out and partner history for the night is kept.

## Groups, backup and reset

Added 1 Jan 2027. **All of this is in version 1.0.0.** An organiser who runs more than one group, for example two badminton groups and a pickleball group, keeps each one separate in the same app.

**Groups**

- Each group has its own players, sessions, points and partner table.
- Each group has its own sport, win and loss points, usual number of courts and court names. Time zone, time format and the backup reminder are shared by all groups.
- Player lists are separate. Someone who plays in two groups is in both lists, and their points never combine.
- The group name shows in the top band in place of the tagline. Tapping it opens the list of groups, to switch or add one. The tagline stays at the bottom of Settings.
- Groups cannot be switched while a session is running. The organiser ends the session first.
- A new group can start with an empty list or copy the names from another group. Copied players start at 0 points.
- Data saved before this feature becomes the first group. Nothing is lost.

**Backup and restore**

- The organiser chooses to back up this group only, or everything.
- Restore shows the groups in the file, and the organiser picks which to bring back. Groups not picked stay as they are.
- Backup files made before groups existed can still be restored, as one group.
- A damaged or incomplete file is refused, and nothing on the phone changes.

**Reset**

- The organiser chooses to reset this group only, or everything.
- Reset removes all players, sessions and points in what was chosen, and puts settings back to their defaults. There is no option to keep the players.
- The app suggests a backup first but does not force it. It shows the date of the last backup and how many sessions since then would be lost.
- To confirm, the organiser types the group’s name, or RESET for everything. Without a backup, a reset cannot be undone.
- Adding a group, restore and reset are also blocked while a session is running.

After one group is reset, it stays in the list, empty, ready to start fresh. It keeps only its name and sport. Resetting everything leaves one empty group.

**Delete group**

- A separate choice in Settings, below Reset. It removes the open group from the list, with everything in it.
- It works like reset: a backup is suggested, the organiser types the group’s name to confirm, and it is blocked while a session is running.
- It is always offered. If the only group is deleted, the app starts again with a new, empty group.
- If there are other groups, the app opens one of them.

## Edge cases

| Situation | What the app does |
| --- | --- |
| Fewer than 4 players | No round is made. The app says it needs at least 4. |
| Players not a multiple of 4 (e.g. 9 players, odd numbers) | Extras sit out under the sit-out rules. |
| More courts than needed (e.g. 10 players, 4 courts) | Uses only as many courts as full games allow (2 courts), 2 sit out. |
| Many extras (e.g. 14 players, 2 courts) | 6 sit each round. Everyone sits once before anyone sits twice. |
| More volunteers than sit-out spots | Volunteers who have sat the fewest times sit; the others play. |
| A player leaves in the middle of a game | The organiser can swap in a player who is sitting out, or end the game as “no result”. The player who left is out from the next round. |
| A result is not entered before the next round | The app warns. The organiser can go back and enter it, or mark “no result”. |
| A court becomes unavailable | The organiser changes the court count. It applies from the next round. |
| Repeat partners or opponents can’t be avoided | Picks the least repeated, least recent pairs (see Pairing rules). |
| Two players with the same name | The app asks for a different name, e.g. “Raj K”. |
| Phone screen refreshed or app closed | The session continues where it left off. |
| Organiser tries to switch group during a session | The app says to end the session first. |
| Everything is reset | The app starts again with one empty group. |

## Technical approach

The app is a single web page with no server or login, hosted free on GitHub Pages.

- **Web app:** opened from a link in any browser. It can be added to the home screen (recommended on iPhone) and then works without signal.
- **All devices:** the layout adjusts to the screen. Phones get one column; tablets and laptops show courts side by side. It is tested on Chrome (Android), Safari (iPhone) and desktop browsers.
- **Saved roster:** players are added once and kept on the phone. Each session the organiser only ticks who is here. Players can be renamed or hidden without losing points.
- **Data:** roster, points and history stay in the browser’s storage on that one device. Moving to another device uses Save backup file and Restore.
- **Hosting:** GitHub Pages serves only the app’s code, which is public. No player data is ever sent there.
- **Pairing:** each round the app tries a few thousand random line-ups and keeps the one with the fewest repeat partners and opponents.

| Part | Choice | Why |
| --- | --- | --- |
| Language | TypeScript (JavaScript with type checks) | Catches mistakes before they reach the phone |
| Screens | Preact | Tiny (about 4 KB), so it loads fast on a cheap phone |
| Styling | Plain CSS, phone’s built-in font | No extra downloads; adjusts to any screen |
| Saved data | Browser storage (IndexedDB, via idb-keyval) | Room for years of history; works offline |
| Offline and install | Web app manifest + service worker (vite-plugin-pwa) | Home screen icon; works with no signal |
| Backup | Download and load a JSON file | Move data to a new phone |
| Build | Vite | Simple, fast build into plain files |
| Tests | Vitest for pairing and sit-out rules; Playwright for screens at phone and laptop sizes | Proves the rules work before each release |
| Publishing | GitHub Actions to GitHub Pages | Every approved change goes live automatically |

Target: whole app under about 100 KB.

## Decisions

Decided (Girish, 17 Dec 2026):

1. **On-time cut-off:** anyone ticked in before the first round is on time.
2. **Late arrivals in round 1:** a late player who sits out round 1 has used their sit turn.
3. **Joining mid-session:** a newcomer is the latest arrival, so they sit out first (changed 17 Dec 2026; earlier they played straight away).
4. **Repeat history:** “no repeat partners” and “no repeat opponents” look at tonight’s session only.
5. **Points reset:** running totals never reset.

6) **Where data is kept:** only on the organiser’s phone. No login or hosting. A **Save backup file** button on the Settings screen saves everything to a file, and **Restore** loads it on a new phone.

7. **Round 1 order:** players are kept in tick-in order; in round 1 the first to arrive play and the last ticked in sit out.
8. **Starting points:** not needed. Totals start at 0.
9. **Players list order:** tick-in order, no alphabetical sorting. Players not here yet show in the order they were added.
10. **End session:** shown prominently at the top of the Players screen.

11) **Look and feel (UX review, 17 Dec 2026):** navy and yellow colours, the phone’s own font (nothing to download), no backup banner during play, arrival numbers instead of “On time”, rename and hide in Settings.

12. **Sit-out order in all rounds:** whoever came last sits out first, and the sequence continues back to the first arrival, then repeats (no random pick).

13) **Partners and attendance (18 Dec 2026):** add a partner W/L grid (tonight and all time) and days attended per player. No best-pairs ranking. This replaces the earlier choice to leave out a win/loss record.

14. **Court names (18 Dec 2026):** courts can be named in Settings, for example A, B. Names are used in order for courts 1, 2, and so on; a court with no name keeps its number.

15) **Swap and reshuffle (18 Dec 2026, after first live test):** swap is always available before a result, including players trading places on a court or across courts, and late arrivals coming in. Reshuffle never gives back the same pairs when another line-up is possible.

16. **Groups (1 Jan 2027):** each group has its own player list, even if a few players overlap. Switching groups is not allowed while a session is running. The group name replaces the tagline in the top band.
17. **Backup (1 Jan 2027):** back up one group only, or everything.
18. **Reset (1 Jan 2027):** removes everything in what was chosen, with no option to keep players. A group that is reset stays in the list, empty. A backup is suggested, not forced. The organiser must type a confirmation.

19) **Delete group (1 Jan 2027):** a separate button in Settings, below Reset. Always offered, even with only one group (changed the same day after testing). A reset group keeps its name and sport.

20. **App version (1 Jan 2027):** the version shows at the bottom of Settings, so it is clear what is being tested. It goes up with every change to the app. Version 1.0.0 is the first with groups, reset and delete.
