# Next Set

An offline phone app that says what to train today, why, and what to skip, then logs it. Static web app, no build step, no dependencies.

- **This repo holds no personal data.** The plan, injury limits, Garmin summary and log are data files in `private/` (git-ignored) and on the phone.
- `src/engine.js` is the coach: pure functions, tested. `src/library.js` is the exercise list. `src/sync.js` syncs with a private GitHub repo.

## Data (plain JSON)
| File | Written by | Holds |
|---|---|---|
| `plan.json` | computer | weekly targets, sessions, knee stages, heart rate zones. Bump `updated` on every edit. |
| `coach.json` | computer | Garmin activities, daily readiness, a coach note |
| `log/YYYY-MM.json` | phone | workouts, check-ins, stage changes |

## Commands
```bash
npm test
python3 tools/dev-server.py 8790      # http://localhost:8790/?nosw  (&date=YYYY-MM-DD previews a day)
python3 tools/coach.py build --vault VAULT --out private --note "..."
python3 tools/coach.py bundle --out private      # private/start.json, for "Load start file"
python3 tools/coach.py export --log private/log/*.json --to private/export
```

## Daily job
`python3 tools/daily.py --vault VAULT` pulls Garmin into the vault, sends the summary to the phone through the private data repo (expected next to this folder as `next-set-data`), and writes `training-log.csv`, `training-log.md` and the raw JSON to iCloud Drive/Next Set. It prints `PROBLEM` lines and exits 1 if anything needs attention.

## Deploy
Bump `VERSION` in `sw.js` and `src/app.js`, push to `main`, GitHub Pages serves the root. Phones pick it up the second time the app opens.
