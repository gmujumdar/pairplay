# PairPlay

**Fair play, every pair.** A web app that makes fair doubles pairings for a group session of any court or table sport (badminton, tennis, pickleball, padel, table tennis).

- Picks who sits out: nobody sits twice until everyone has sat once. Volunteers go first; late arrivals go first in round 1.
- Pairs everyone else, avoiding repeat partners first and repeat opponents second.
- Keeps points (+50 win, −50 loss by default) and games played, carried over between sessions.
- Runs offline on the organiser's phone. No server, no login. Data stays on the device, with a backup file to move it.

## Status

Build step 3 of 5 done: Players, Round, Swap, Points and Settings screens, with backup and restore. Round 1 is first come, first play. Live at https://gmujumdar.github.io/pairplay/ after each merge to `main`.

Coming next: offline and home screen install, tablet and laptop layouts (step 4); polish (step 5).

## Docs

- [Requirements](docs/requirements.md): what the app does and the decisions behind it
- [Design](docs/design.md): stack, screens, data model, sit-out and pairing logic, build plan
- [User guide](docs/user-guide.md): how to run a session with the app, step by step
- [Code tour](docs/code-tour.md): which files to read in order, TypeScript notes, running it on a Mac, exercises

These are copies of the shared Claude docs, updated when decisions change.

## Commands

```sh
npm install
npm test          # rule, data and screen tests
npm run test:e2e  # full session in a real browser, at phone and laptop sizes
npm run dev       # local preview
npm run build     # production build into dist/
```

## Code layout

- `src/rules/` — sit-out, pairing and points logic. No screen code; every function is tested.
- `src/store/` — app data and every change to it (add player, tick in, make round, record winner).
- `src/storage/` — saving to the browser's IndexedDB.
- `src/screens/` — Players and Round screens.
- `tests/` — Vitest tests for rules, data and screens; Playwright tests in `tests/e2e/`.
