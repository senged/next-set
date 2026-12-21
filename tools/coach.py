#!/usr/bin/env python3
"""Computer side of Next Set.
  coach.py build  --vault DIR --out DIR [--note TEXT]   Garmin data in the vault -> coach.json for the phone
  coach.py bundle --out DIR                              plan + coach + log -> start.json (phone import)
  coach.py export --log FILE... --to DIR                 log or backup JSON -> training-log.csv and .md
Reads the vault only; never writes to it unless --to points there."""
import argparse, csv, datetime as dt, json
from pathlib import Path

def load(p, d=None): return json.loads(p.read_text()) if p.exists() else d
def dump(p, o): p.write_text(json.dumps(o, indent=1, ensure_ascii=False))
now = lambda: dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

def build(a):
    v, out = Path(a.vault), Path(a.out); since = (dt.date.today() - dt.timedelta(days=60)).isoformat()
    acts = [dict(date=x["date"], sport=x["sport"], name=x["name"], min=x.get("moving_min"), avg_hr=x.get("avg_hr"),
                 max_hr=x.get("max_hr"), load=x.get("training_load"))
            for x in load(v / "22_Outdoors/_data/activities.json") if x["date"] >= since and x.get("moving_min")]
    keep = ("date", "resting_hr", "hrv_last_night", "sleep_h", "readiness", "body_battery_wake", "steps")
    days = [{k: r.get(k) for k in keep} for r in load(v / "23_Fitness/_data/garmin_daily.json")[-14:]]
    old = load(out / "coach.json", {})
    note = {"date": dt.date.today().isoformat(), "text": a.note} if a.note else old.get("note")
    dump(out / "coach.json", {"updated": now(), "note": note, "activities": acts, "daily": days})
    print(f"coach.json: {len(acts)} activities, {len(days)} days")

def bundle(a):
    o = Path(a.out); log = []
    for p in sorted((o / "log").glob("*.json")): log += load(p)
    dump(o / "start.json", {"app": "next-set", "v": 1, "exported": now(), "plan": load(o / "plan.json"), "coach": load(o / "coach.json"), "log": log})
    print(f"start.json: {len(log)} log records")

def export(a):
    recs = {}
    for f in a.log:
        d = load(Path(f)); d = d["log"] if isinstance(d, dict) else d
        for r in d:
            if r["id"] not in recs or r["updated"] > recs[r["id"]]["updated"]: recs[r["id"]] = r
    ws = sorted((r for r in recs.values() if r["type"] == "workout" and not r.get("deleted")), key=lambda r: (r["date"], r["id"]))
    to = Path(a.to); to.mkdir(parents=True, exist_ok=True)
    with open(to / "training-log.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow("date workout exercise set reps weight seconds minutes avg_hr temp_f feel note".split())
        for r in ws:
            for it in r["items"]:
                for i, s in enumerate(it["sets"], 1):
                    w.writerow([r["date"], r["name"], it["ex"], i] + [s.get(k, "") for k in ("reps", "weight", "sec", "min", "hr", "temp")] + [r.get("feel") or "", r.get("note") or ""])
    md = ["# Training log", ""]
    for r in reversed(ws):
        md += [f"## {r['date']}: {r['name']}", ""]
        for it in r["items"]:
            if not it["sets"]: continue
            parts = []
            for s in it["sets"]:
                parts.append(f"{s['reps']} reps" + (f" @ {s['weight']} lb" if s.get("weight") else "") if "reps" in s else f"{s['sec']} s" if "sec" in s else f"{s['min']} min")
            md.append(f"- {it['ex']}: " + ", ".join(parts))
        if r.get("feel"): md.append(f"- felt: {r['feel']}")
        if r.get("note"): md.append(f"- note: {r['note']}")
        md.append("")
    (to / "training-log.md").write_text("\n".join(md)); print(f"{len(ws)} workouts exported to {to}")

p = argparse.ArgumentParser(); sp = p.add_subparsers(dest="cmd", required=True)
b = sp.add_parser("build"); b.add_argument("--vault", required=True); b.add_argument("--out", required=True); b.add_argument("--note")
c = sp.add_parser("bundle"); c.add_argument("--out", required=True)
e = sp.add_parser("export"); e.add_argument("--log", nargs="+", required=True); e.add_argument("--to", required=True)
a = p.parse_args(); {"build": build, "bundle": bundle, "export": export}[a.cmd](a)
