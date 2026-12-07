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

shoot() { # <dir> <signed-in: 0|1>
  local dir=$1 file
  mkdir -p "$OUT/$dir"
  file=$(flow "$1" "$2")
  maestro --device "$SIM" test --test-output-dir "$FLOWS/out-$dir" "$file" || { echo "::error::screenshots failed in $dir"; FAILED=1; }
  # Maestro writes screenshots to the working directory or the output directory, by version.
  find . "$FLOWS" -maxdepth 4 -name "shot__${dir}__*.png" -print0 2>/dev/null | while IFS= read -r -d '' png; do
    base=$(basename "$png" .png); mv "$png" "$OUT/$dir/${base#shot__${dir}__}.png"
  done
}

look() { # <appearance> <content size>
  xcrun simctl ui "$SIM" appearance "$1"
  xcrun simctl ui "$SIM" content_size "$2"
  xcrun simctl terminate "$SIM" "$APP_ID" >/dev/null 2>&1 || true
  xcrun simctl launch "$SIM" "$APP_ID" >/dev/null
  sleep 15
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
if maestro --device "$SIM" test e2e/ios/sign-in.yaml; then
  for size in large extra-extra-large; do
    look dark "$size"
    shoot "signed-in-dark-$size" 1
  done
else
  echo "::error::sign-in flow failed; no signed-in shots"
  FAILED=1
fi
ls -R "$OUT" | head -200
python3 e2e/ios/check-shots.py "$OUT" || FAILED=1
exit $FAILED
