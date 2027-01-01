# PairPlay code tour

Dec 18, 2026 · @Girish

## How to use this tour

Read the code in four stops, from the part with no web code in it to the part that puts the site online. The whole app is about 2,000 lines in 20 files under `src/`, so you can read all of it in an evening.

| Stop | Folder | What it does | Lines |
| --- | --- | --- | --- |
| 1. Rules | `src/rules/` | Who sits out, who pairs with whom, points | \~470 |
| 2. Data | `src/store/`, `src/storage/` | The saved data, every change to it, saving on the phone | \~620 |
| 3. Screens | `src/app.tsx`, `src/screens/` | What you see and tap | \~930 |
| 4. Build and deploy | `vite.config.ts`, `.github/workflows/` | Turns the code into a website and publishes it | \~80 |

Each stop builds on the one before. Rules know nothing about data or screens. Data uses rules. Screens use data. That one-way flow is the main design idea, and it is why the rules are easy to test.

The repo is [github.com/gmujumdar/pairplay](https://github.com/gmujumdar/pairplay). Line numbers below are from `main` on 18 Dec 2026 (after PR 15).

## Run it on your Mac

You need two tools: Git (to copy the code) and Node.js (to run the build and tests). Everything else installs into the project folder.

1. Open Terminal. Type `git --version`. If macOS offers to install the command line developer tools, accept.
2. Install Node.js 22 or newer with the LTS installer from [nodejs.org](https://nodejs.org). Check with `node -v`. The online build uses Node 22.
3. Copy the code and install its libraries:

```sh
git clone https://github.com/gmujumdar/pairplay.git
cd pairplay
npm install
```

4. Run the tests. You should see `76 passed` in about 2 seconds:

```sh
npm test
```

5. Start the app on your Mac. Open the address it prints (http://localhost:5173/pairplay/). Edit any file under `src/` and save: the page updates by itself.

```sh
npm run dev
```

6. Optional, the browser tests. These click through a whole session in a real browser at phone and laptop sizes. The first line downloads a test browser once:

```sh
npx playwright install chromium
npm run test:e2e
```

Useful extras: `npm test -- --watch` reruns tests on every save, and `npm run typecheck` checks types without running anything. Data you enter in the local app stays in that browser only; it does not touch your phone’s data.

For an editor, [VS Code](https://code.visualstudio.com) is the usual choice. Hover over any name to see its type, and Cmd-click to jump to where it is defined. That alone does most of the work of learning TypeScript.

## TypeScript, JSX and Preact in ten minutes

TypeScript is JavaScript with type labels. The labels are checked before the code runs and then stripped out, so at run time it is plain JavaScript in the browser.

**TypeScript, as used in this repo**

| You see | It means |
| --- | --- |
| `const x = 5` / `let y = 5` | A variable that can’t / can be reassigned. No `var` here. |
| `function f(a: number): string` | Parameter and return types, written after the name. |
| `(a, b) => a + b` | A short function (a lambda). Used everywhere for callbacks. |
| `interface Player { id: string; hidden: boolean }` | The shape of an object. No class needed: any object with those fields fits. |
| `type Winner = 'A' \| 'B' \| 'none' \| null` | A value that must be one of these. Like an enum, but plain strings. |
| `Record<PlayerId, number>` | A dictionary (map) from player id to number. |
| `[PlayerId, PlayerId]` | A fixed pair (tuple) of exactly two. |
| `a?.b` and `a ?? 0` | “`b` if `a` exists” and “`a`, or 0 if it is null or missing”. |
| `{ ...state, players: list }` | A copy of `state` with one field replaced. The repo never edits objects in place. |
| `const { state, run } = props` | Pulls fields out of an object into variables. |
| `` `Round ${n}` `` | A string with a value inserted. |
| `export` / `import { x } from './file'` | Each file is a module; only exported names are visible outside. |
| `async` / `await` / `Promise` | Code that waits, such as saving to the phone’s storage. |

**JSX** is HTML-like markup written inside code. `<button onClick={go}>Add</button>` becomes a function call that describes a button. Curly braces drop back into code: `{name}` inserts a value, `{list.map(p => <li>{p}</li>)}` makes a list, and `{done && <p>All in</p>}` shows something only when `done` is true. Files that contain JSX end in `.tsx`.

**Preact** is a small (about 4 KB) version of React, the most common library for web screens. Three ideas cover everything in this repo:

1. A screen is a function that takes data (“props”) and returns JSX. It holds no logic about badminton.
2. `useState` keeps a value that, when changed, makes Preact call the function again and redraw only what changed. You never touch the page directly.
3. `useEffect` runs code after the screen first appears, such as loading saved data.

If you know any UI toolkit with “redraw from state” (Flutter, SwiftUI, Jetpack Compose), this is the same idea.

## Stop 1: the rules (src/rules/)

This folder is the heart of the app and has no web code at all: plain functions that take data in and return data out. Read each file with its test open beside it.

1. `types.ts` (32 lines). The words of the domain: `Game` (court, `pairA`, `pairB`, `winner`, the points in force, any swaps), `SitOut` and `Round`. Read this first; every other file uses these.
2. `random.ts` (24 lines). A random number generator you can seed, plus a shuffle. A fixed seed gives the same “random” pairs every time, which is what lets the tests check exact results.
3. `sitout.ts` (103 lines), test `tests/rules/sitout.test.ts`. `pickSitOuts` works out how many must sit (players minus 4 per court), then sorts everyone by three keys: fewest sits so far, then did not sit last round, then latest arrival first. Volunteers are taken first. Look at the `byTurn` sort (around line 57): those three lines are the whole fairness rule.
4. `pairing.ts` (165 lines), test `tests/rules/pairing.test.ts`. `makePairs` shuffles the players up to 3,000 times, scores each line-up, and keeps the lowest score. A repeat partner costs 100, a repeat opponent 10, and a repeat from the round just before adds 1. It stops early on a perfect line-up (score 0); otherwise `improveBySwaps` tries swapping pairs of players to shave off the last repeats. This is a search, not a formula: simple to read, and fast enough for 40 players.
5. `points.ts` (66 lines), test `tests/rules/points.test.ts`. `computeStats` adds up points, games played, won and lost from the list of games. Totals are never saved; they are recalculated every time, so fixing an old result fixes every total. `swapPlayer` handles a mid-game swap.
6. `round.ts` (74 lines). `planRound` glues it together: pick sit-outs, then pair the rest. `reshuffleRound` re-pairs the same players, and refuses once a result is in.
7. `index.ts` re-exports all of the above, so other folders write `import { planRound } from '../rules'`.

How to read a test: `describe('sit-outs', ...)` groups tests, `it('refuses ...', () => {...})` is one test, and `expect(x).toBe(y)` is the check. `tests/rules/helpers.ts` has `playSession`, which plays a whole fake session of many rounds. Tests like “nobody sits twice before everyone has sat once” run it with 5 seeds and several player and court counts, then check every round. `robustness.test.ts` throws odd inputs at the rules.

To run only this stop’s tests: `npx vitest run tests/rules`.

## Stop 2: the saved data (src/store/, src/storage/)

All the app’s data is one object, `AppState`, saved whole on the phone after every change. There is no server and no database tables.

1. `src/store/types.ts` (76 lines). The shape of the data. `AppState` holds the `players` roster, all `sessions`, the current session id, and `settings`. A `Session` holds the date, court count, `attendance` (who ticked in, when, sit count, left or not) and its `rounds`. `defaultSettings` shows the defaults: India time, +50 / -50, 2 courts.
2. `src/store/actions.ts` (396 lines), tests in `tests/store/`. Every change the user can make is one function here: `addPlayer`, `toggleHere`, `makeRound`, `setWinner`, `swapInGame`, `updateSettings`, and so on. Each one takes the old state and returns a new state; nothing is changed in place. If the change is not allowed, it throws a `UserError` with a plain message that the screen shows. Read `toggleHere` (line 110) and `makeRound` (line 170): they show how the screen-level ideas (tick in, late joiner, volunteer) become inputs to the rules from Stop 1.
3. The bottom of `actions.ts` has read-only helpers for the Points screen: `pointsTable`, `sortPoints`, `daysAttended`, `partnerGrid`.
4. `src/store/time.ts` and `ids.ts`. Dates in the chosen time zone, and new ids.
5. `src/storage/storage.ts` (48 lines). Saving. `browserStorage` saves `AppState` in IndexedDB, a small database built into every browser, through the `idb-keyval` library (one key, `state`). `memoryStorage` does the same in memory for tests. `upgrade` fills in missing fields, so data saved by an older version still loads.
6. `src/storage/backup.ts` (71 lines). The backup file is the same `AppState` as JSON, with a small header. `readBackup` checks it really is a PairPlay file before loading it.

Why “return a new state” instead of editing it: the screen can tell something changed by a simple identity check, saving is one line, and tests can compare before and after. You will see `{ ...s, rounds: [...s.rounds, planned.round] }` a lot; it means “a copy of the session with one more round”.

## Stop 3: the screens (src/app.tsx, src/screens/)

The screens show the current `AppState` and, when you tap something, pass one function from Stop 2 to `run`. That is the whole loop:

1. You tap “Make round 2”.
2. The button calls `run(s => makeRound(s, rng()))`.
3. `run` calls `makeRound`, gets the new state, stores it with `setState`, and saves it to the phone.
4. Preact sees the new state and calls the screen functions again, so the page shows round 2.

Read in this order:

1. `index.html` and `src/main.tsx` (6 lines). The page is empty except `<div id="app">`. `main.tsx` draws `<App>` into it, giving it the real phone storage.
2. `src/app.tsx` (104 lines). Loads the saved state once (`useEffect`), defines `run` (line 43), keeps which tab is open (`useState`), and draws the name band, any error message, the current screen and the tab bar. `ScreenProps` at the bottom is what every screen receives: `state`, `run`, the clock `now`, `rng`, and `goTo` to switch tab.
3. `src/screens/Round.tsx` (152 lines). The best screen to study. It reads the current session, lists courts with `round.games.map(...)`, and each pair button calls `pick`, which calls `run(s => setWinner(...))`. Note `confirm(...)` in `next`: the browser’s built-in yes/no box.
4. Then `Players.tsx` (the Tonight tab), `Points.tsx`, `Swap.tsx` and `Settings.tsx` follow the same pattern. `words.ts` says “table” instead of “court” for table tennis, and gives each court its name from Settings.
5. `src/styles.css`. All the look: colours, sizes, layout. The JSX only sets `class` names; this file says what they look like.

The screen tests in `tests/ui/app.test.tsx` draw the whole `App` in a fake browser (happy-dom) with memory storage, a fixed clock and a fixed seed, then click buttons by their visible names, like a person would. `tests/e2e/session.spec.ts` does the same in a real browser with Playwright.

## Stop 4: build and publish

Browsers can’t run TypeScript or JSX, so Vite translates the code into plain JavaScript, and GitHub Actions does that on every merge and puts the result on GitHub Pages.

1. `package.json`. The project’s manifest: the libraries it uses (`dependencies` ship to the phone; `devDependencies` are only for building and testing) and the `scripts` that `npm run ...` runs. `package-lock.json` pins exact versions; you never edit it by hand.
2. `tsconfig.json`. TypeScript settings. `"strict": true` turns on the strict checks, and `"jsxImportSource": "preact"` says JSX means Preact.
3. `vite.config.ts` (8 lines). `base: '/pairplay/'` because the site lives at gmujumdar.github.io/pairplay/. `npm run build` type-checks, then writes the finished site to `dist/`: one HTML file, one CSS file and one JavaScript file of about 49 KB (17 KB compressed).
4. `.github/workflows/test.yml`. On every pull request, a GitHub server installs everything, type-checks, runs the unit tests, then the browser tests. This is the green tick on a PR.
5. `.github/workflows/deploy.yml`. On every merge to `main`, it runs the tests again, builds, and publishes `dist/` to GitHub Pages. You can watch both under the repo’s [Actions tab](https://github.com/gmujumdar/pairplay/actions).

Not built yet: offline use and “add to home screen” (build step 4) will add a plugin to `vite.config.ts` and an app manifest.

## Exercises

Each takes 10 to 20 minutes on your Mac. Run `npm test -- --watch` in one Terminal window so the tests rerun every time you save. When done, `git restore .` puts every file back as it was. Nothing you do here reaches the live app unless you push it.

- [ ] **Break the partner rule.** In `src/rules/pairing.ts`, change `PARTNER_REPEAT_COST = 100` to `1`, so a repeat partner is cheaper than a repeat opponent. Expect 3 pairing tests to fail, such as “gives 8 players on 2 courts a new partner every round for 7 rounds”. Read one failure message and find the line in the test that caught it.
- [ ] **Flip the sit-out order.** In `src/rules/sitout.ts`, in `byTurn`, swap `a` and `b` in the last line so the first arrival sits first. Expect 5 tests to fail across `tests/rules` and `tests/store`. Then run `npm run dev`, tick in 9 players on 2 courts, and see who sits out on the Round screen.
- [ ] **Write your own test.** In `tests/rules/sitout.test.ts`, add `it('uses 3 courts for 12 players', () => { expect(courtsUsed(12, 3)).toBe(3); });` inside the first `describe`. Then make it fail on purpose (`toBe(2)`) to see what a failure looks like.

I checked the first two on today’s code: both fail exactly the tests listed above, and all 76 pass again once the change is undone.
