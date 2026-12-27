# Next Set

An offline phone app that says what to train today, why, and what to skip, then logs it. Static web app, no build step, no dependencies.

- **This repo holds no personal data.** The plan, injury limits, Garmin summary and log are data files in `private/` (git-ignored) and on the phone.
- `src/engine.js` is the coach: pure functions, tested. `src/library.js` is the exercise list. `src/sync.js` syncs with a private GitHub repo.

## Data (plain JSON)
| File | Written by | Holds |
|---|---|---|
| `plan.json` | computer | weekly targets, sessions, knee stages, heart rate zones. Bump `updated` on every edit. |
| `plan.json` → `strategy` | computer | optional: the written "why" on the Plan tab (see below) |
| `coach.json` | computer | Garmin activities, daily readiness, a coach note |
| `log/YYYY-MM.json` | phone | workouts, check-ins, stage changes |

### Strategy text
The Plan tab works out Now, Next and the session list from the plan itself. Only the reasons are written by hand, in `plan.json`:
```json
"strategy": { "goal": "...", "principles": [{ "title": "...", "text": "..." }], "reviewed": "YYYY-MM-DD", "change": { "date": "YYYY-MM-DD", "text": "..." } }
```
Each session can also have a `why`. On every plan edit, re-read the strategy, fix what no longer holds, then set `reviewed` and `change`. If `updated` is later than `reviewed`, the app says the text may be out of date. This text is personal, so it belongs in the private data repo, never here.

### Heavy and light days
Give a session `"cycle": { "from": "YYYY-MM-DD", "before": "light", "order": ["heavy", "light"] }`, and give each exercise that has a heavy version `"heavy": { "lo": 3, "hi": 5, "rest": 180 }` under `exercises`. The modes take turns each time the session is done. Workouts save their `mode`, and heavy and light weights progress separately.

### Traveling without a gym
`place` on sessions and exercises can include `travel`: only a wall, a stair, a chair and a loaded backpack. The phone offers it as "Travel, no gym" and keeps it on until changed. Sessions that are only for travel stay out of sight the rest of the time.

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
