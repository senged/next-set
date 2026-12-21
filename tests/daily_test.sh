#!/bin/bash
# Runs the daily job against throwaway repos and a fake vault. Cases run side by side.
HERE=$(cd "$(dirname "$0")/.." && pwd); T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
export GIT_CONFIG_GLOBAL="$T/gitconfig"; git config --global user.name t; git config --global user.email t@example.com; git config --global init.defaultBranch main
REC='{"id":"a","type":"workout","date":"2030-01-02","updated":1,"name":"W","items":[{"ex":"dip","sets":[{"reps":8,"weight":0}]}]}'
setup() { # name
  D="$T/$1"; mkdir -p "$D/vault/22_Outdoors/_data/tools" "$D/vault/23_Fitness/_data"; cd "$D"
  echo '[]' > vault/22_Outdoors/_data/activities.json; echo '[{"date":"2030-01-02","readiness":61}]' > vault/23_Fitness/_data/garmin_daily.json
  for s in garmin_sync import_activities build_health; do echo "print('$s ok')" > "vault/22_Outdoors/_data/tools/$s.py"; done
  git init -q --bare hub.git; git clone -q hub.git seed 2>/dev/null; mkdir seed/log; echo "[$REC]" > seed/log/2030-01.json
  echo '{}' > seed/plan.json; echo '{"note":{"date":"2030-01-01","text":"keep me"}}' > seed/coach.json
  (cd seed && git add -A && git commit -qm seed && git push -q origin main); git clone -q hub.git data; }
go() { python3 "$HERE/tools/daily.py" --data data --vault vault --export out --py "$(command -v python3)" > run.txt 2>&1; code=$?; }
ok() { if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; cat run.txt; fi; }
hub() { git --git-dir=hub.git show "main:$1"; }

normal() { setup normal; go
  ok "normal run succeeds, sends Garmin, keeps the coach note" '[ $code = 0 ] && hub coach.json | grep -q "\"readiness\": 61" && hub coach.json | grep -q "keep me"'
  ok "log is exported as text and raw" 'grep -q "2030-01-02,W,dip,1,8" out/training-log.csv && [ -f out/raw/2030-01.json ]'
  go; ok "running twice is fine" '[ $code = 0 ]'; }
expired() { setup expired; echo 'import sys; sys.exit("Garmin session missing or expired")' > vault/22_Outdoors/_data/tools/garmin_sync.py; before=$(hub coach.json); go
  ok "expired Garmin login is reported, log still saved, old summary kept" '[ $code = 1 ] && grep -q "PROBLEM garmin_sync.py: .*expired" run.txt && [ -f out/training-log.md ] && [ "$(hub coach.json)" = "$before" ]'; }
race() { setup race
  cat > data/.git/hooks/pre-push <<H
#!/bin/bash
[ -f "$D/raced" ] && exit 0; touch "$D/raced"; unset GIT_DIR; cd "$D/seed" && echo '[]' > log/2030-02.json && git add -A && git commit -qm phone && git push -q origin main
H
  chmod +x data/.git/hooks/pre-push; go
  ok "phone saving mid-run: both changes survive" '[ $code = 0 ] && [ -f raced ] && hub log/2030-02.json >/dev/null && hub coach.json | grep -q readiness'; }
offline() { setup offline; mv hub.git gone.git; go
  ok "GitHub unreachable is reported, last known log still saved" '[ $code = 1 ] && grep -q "PROBLEM download" run.txt && [ -f out/training-log.md ]'
  mv gone.git hub.git; go; ok "next run recovers" '[ $code = 0 ]'; }
dirty() { setup dirty; echo '{"mine":1}' > data/plan.json; go
  ok "unfinished edits are left alone" '[ $code = 1 ] && grep -q mine data/plan.json'; }
for c in normal expired race offline dirty; do ( $c > "$T/$c.res" 2>&1 ) & done; wait
cat "$T"/*.res; ! grep -qE "FAIL|rror" "$T"/*.res && [ "$(cat "$T"/*.res | grep -c '^ok')" = 8 ] && echo "8 of 8"
