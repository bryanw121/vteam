#!/usr/bin/env bash
# Screenshots of the real iPhone app on the simulator (Dec 4 2026: things were cut off and
# misplaced on iPhone that no web check could see). Opens every screen in routes.txt by
# vteam:// link, in dark and light, at the default text size and at extra large, as a guest
# and then signed in, and writes PNGs to ios-shots/<scheme>-<size>/<name>.png.
#
# Links are opened through Maestro, which taps "Open" on iOS's "Open in "VTeam"?" prompt
# (#544: `simctl openurl` stopped at that prompt, so all 92 shots were the Events tab under it,
# and the run stayed green). check-shots.py then fails the run when a folder's shots are mostly
# the same picture, and a failed sign-in fails it too instead of only warning.
# Env: SIM (simulator udid), EVENT_ID, MAESTRO_E2E_USERNAME / _PASSWORD.
set -uo pipefail
OUT=${OUT:-ios-shots}
APP_ID=com.vteamvolleyball.app
FLOWS=$(mktemp -d)
mkdir -p "$OUT"
FAILED=0
touch "$FLOWS/started"
LOG="$FLOWS/maestro.log"

# One Maestro flow per folder: open each link, accept the prompt, let it settle, screenshot.
flow() { # <dir> <signed-in: 0|1>
  local dir=$1 signed=$2 file="$FLOWS/$1.yaml"
  printf 'appId: %s\n---\n' "$APP_ID" > "$file"
  while read -r name path; do
    [[ -z "$name" || "$name" == \#* ]] && continue
    if [[ "$name" == @* ]]; then [[ $signed == 1 ]] || continue; name=${name#@}; fi
    path=${path//\$EVENT_ID/$EVENT_ID}
    cat >> "$file" <<YAML
- openLink: vteam://${path#/}
- extendedWaitUntil:
    visible: ".*Open in.*VTeam.*"
    timeout: 8000
    optional: true
- runFlow:
    when:
      visible: ".*Open in.*VTeam.*"
    commands:
      - tapOn: "Open"
- waitForAnimationToEnd:
    timeout: 6000
- takeScreenshot: shot__${dir}__${name}
YAML
  done < e2e/ios/routes.txt
  echo "$file"
}

relaunch() {
  xcrun simctl terminate "$SIM" "$APP_ID" >/dev/null 2>&1 || true
  xcrun simctl launch "$SIM" "$APP_ID" >/dev/null
  sleep 15
}

shoot() { # <dir> <signed-in: 0|1>
  local dir=$1 file try link
  mkdir -p "$OUT/$dir"
  file=$(flow "$1" "$2")
  # A link the simulator never opened ends the folder with the rest of its screens missing (#723):
  # one more try for that, and for nothing else. A crash is named at the end, from $LOG.
  for try in 1 2; do
    maestro --device "$SIM" test --test-output-dir "$FLOWS/out-$dir-$try" "$file" 2>&1 | tee "$FLOWS/$dir-$try.log" | tee -a "$LOG" && break
    if ! link=$(node e2e/mobile/link-stuck.mjs "$FLOWS/out-$dir-$try" "$FLOWS/$dir-$try.log") || node e2e/mobile/crash.mjs "$FLOWS/$dir-$try.log"; then
      echo "::error::screenshots failed in $dir"; FAILED=1; break
    fi
    if [ "$try" = 2 ]; then echo "::error::screenshots failed in $dir: the simulator didn't open $link, twice in a row (environment)"; FAILED=1; break; fi
    echo "::warning::$dir: the simulator didn't open $link; taking the folder's screenshots once more"
    relaunch
  done
  # Maestro writes screenshots to the working directory or the output directory, by version.
  # Any depth: Maestro has moved them between releases, and with a depth limit every folder came out
  # empty from Dec 7 to 15 2026 while the log said each shot was taken (#723).
  find . "$FLOWS" "$HOME/.maestro/tests" -path ./node_modules -prune -o -path "./$OUT" -prune -o -name "shot__${dir}__*.png" -print0 2>/dev/null | while IFS= read -r -d '' png; do
    base=$(basename "$png" .png); mv "$png" "$OUT/$dir/${base#shot__${dir}__}.png"
  done
}

look() { # <appearance> <content size>
  xcrun simctl ui "$SIM" appearance "$1"
  xcrun simctl ui "$SIM" content_size "$2"
  relaunch
}

# Guest
for scheme in dark light; do
  for size in large extra-extra-large; do
    look "$scheme" "$size"
    shoot "guest-$scheme-$size" 0
  done
done

# Signed in: a failed sign-in fails the run (its "signed-in" shots would show Sign in).
xcrun simctl ui "$SIM" appearance dark
xcrun simctl ui "$SIM" content_size large
if maestro --device "$SIM" test e2e/ios/sign-in.yaml 2>&1 | tee -a "$LOG"; then
  for size in large extra-extra-large; do
    look dark "$size"
    shoot "signed-in-dark-$size" 1
  done
else
  echo "::error::sign-in flow failed; no signed-in shots"
  FAILED=1
fi
ls -R "$OUT" | head -200
# A virtual environment: the runner's own Python refuses pip installs (PEP 668).
python3 -m venv "$FLOWS/venv" && "$FLOWS/venv/bin/pip" install --quiet pillow
"$FLOWS/venv/bin/python" e2e/ios/check-shots.py "$OUT" || FAILED=1
# The app crashing is the first thing to say, whatever else failed (#723).
CRASHES=$(find "$HOME/Library/Logs/DiagnosticReports" -name 'VTeam*.ips' -newer "$FLOWS/started" 2>/dev/null)
if CRASH=$(node e2e/mobile/crash.mjs "$LOG" $CRASHES); then
  echo "::error title=iPhone: the app crashed::CRASH on iPhone: $CRASH. Not the environment: look at it before the next build."
  FAILED=1
fi
exit $FAILED
