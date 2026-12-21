#!/usr/bin/env python3
"""Daily job: Garmin -> vault -> phone, and phone log -> iCloud Drive.

  daily.py --vault DIR [--data DIR] [--export DIR] [--py PYTHON]

Steps: pull Garmin into the vault, send coach.json to the private data repo, copy the phone's log out
as plain text. If Garmin fails, the log is still saved. Safe to run again at any time.
Exit code: 0 all fine, 1 something needs attention (each problem is printed as a PROBLEM line)."""
import argparse, json, shutil, subprocess, sys
from pathlib import Path

HOME, HERE = Path.home(), Path(__file__).resolve().parent
DOCS = HOME / "Library/Mobile Documents"
p = argparse.ArgumentParser()
p.add_argument("--data", type=Path, default=HERE.parent.parent / "next-set-data")
p.add_argument("--vault", type=Path, required=True)
p.add_argument("--export", type=Path, default=DOCS / "com~apple~CloudDocs/Next Set")
p.add_argument("--py", type=Path, default=HOME / ".venvs/outdoors/bin/python")
a = p.parse_args()
problems = []

def run(cmd, timeout=120, cwd=None):
    try:
        r = subprocess.run([str(c) for c in cmd], capture_output=True, text=True, timeout=timeout, cwd=cwd)
        return r.returncode, (r.stdout + r.stderr).strip()
    except subprocess.TimeoutExpired:
        return 1, f"timed out after {timeout} seconds"
    except OSError as e:
        return 1, str(e)

def problem(what, detail): problems.append(what); print(f"PROBLEM {what}: {detail[-500:]}")
def git(*args): return run(["git", *args], cwd=a.data)
def tool(name, *args): return run([sys.executable, HERE / "coach.py", name, *args])

# 1. Garmin into the vault. Later steps still run on failure, with the data already there.
for script, extra in (("garmin_sync.py", ["--days", "10"]), ("import_activities.py", []), ("build_health.py", [])):
    code, out = run([a.py, "-I", a.vault / "22_Outdoors/_data/tools" / script, *extra], timeout=600)
    if code: problem(script, out); break
    print(f"{script}: {out.splitlines()[-1] if out else 'ok'}")
garmin_ok = not problems

# 2. Latest phone log. Never build on a checkout with someone's unfinished edits in it.
code, dirty = git("status", "--porcelain", "--untracked-files=no")
if code or dirty: problem("data repo", dirty or "not a git checkout"); sys.exit(1)
code, out = git("pull", "--rebase", "--quiet")
pulled = not code
if code: git("rebase", "--abort"); problem("download from GitHub", out)

# 3. Fresh Garmin summary to the phone.
if garmin_ok and pulled:
    code, out = tool("build", "--vault", a.vault, "--out", a.data)
    if code: git("checkout", "--", "coach.json"); problem("Garmin summary", out)
    else:
        print(out)
        git("add", "coach.json"); git("commit", "--quiet", "-m", "Daily Garmin update")
if pulled:
    for _ in range(3):                       # the phone may save between our pull and push
        code, out = git("push", "--quiet")
        if not code: break
        git("pull", "--rebase", "--quiet")
    if code: problem("send to phone", out)

# 4. Plain-text copies in iCloud Drive.
logs = sorted((a.data / "log").glob("*.json"))
if logs:
    code, out = tool("export", "--log", *logs, "--to", a.export)
    if code: problem("plain-text log", out)
    else:
        print(out); raw = a.export / "raw"; raw.mkdir(parents=True, exist_ok=True)
        for f in [*logs, a.data / "plan.json"]: shutil.copyfile(f, raw / f.name)
        recs = [r for f in logs for r in json.loads(f.read_text()) if not r.get("deleted")]
        last = max((r["date"] for r in recs if r["type"] == "workout"), default="none")
        print(f"last workout logged: {last}")
print("ALL GOOD" if not problems else f"{len(problems)} PROBLEM(S): {', '.join(problems)}")
sys.exit(bool(problems))
