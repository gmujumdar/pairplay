# PairPlay

**Fair play, every pair.** A web app that makes fair doubles pairings for a group session of any court or table sport (badminton, tennis, pickleball, padel, table tennis).

- Picks who sits out: nobody sits twice until everyone has sat once. Volunteers go first; late arrivals go first in round 1.
- Pairs everyone else, avoiding repeat partners first and repeat opponents second.
- Keeps points (+50 win, −50 loss by default) and games played, carried over between sessions.
- Runs offline on the organiser's phone. No server, no login. Data stays on the device, with a backup file to move it.

## Status

Build step 1 of 5: the rules (sit-out, pairing, points) with tests. Screens come next.

## Commands

```sh
npm install
npm test          # rule tests
npm run dev       # local preview
npm run build     # production build into dist/
```

## Code layout

- `src/rules/` — sit-out, pairing and points logic. No screen code; every function is tested.
- `tests/rules/` — Vitest tests.
