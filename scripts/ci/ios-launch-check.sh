#!/usr/bin/env bash
# Opens a Release simulator build on a brand-new simulator (no update cache, so it runs the code
# bundled into the app, exactly as App Review's fresh install does) and fails unless the app is
# still running after 30 seconds. Dec 19 2026: build 23 was rejected for crashing on launch.
#   bash scripts/ci/ios-launch-check.sh path/to/App.app
set -euo pipefail
APP="${1:?usage: ios-launch-check.sh App.app}"
BUNDLE=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP/Info.plist")
OUT=launch-check
mkdir -p "$OUT"

RUNTIME=$(xcrun simctl list runtimes -j | node -e "
  const r = JSON.parse(require('fs').readFileSync(0, 'utf8')).runtimes.filter(x => x.isAvailable && x.platform === 'iOS')
  console.log(r.at(-1)?.identifier ?? '')")
DEVTYPE=$(xcrun simctl list devicetypes -j | node -e "
  const d = JSON.parse(require('fs').readFileSync(0, 'utf8')).devicetypes.filter(x => /iPhone \d+( Pro)?$/.test(x.name))
  console.log(d.at(-1)?.identifier ?? '')")
[ -n "$RUNTIME" ] && [ -n "$DEVTYPE" ] || { echo "::error::No iOS simulator runtime or iPhone type on this runner"; exit 1; }

UDID=$(xcrun simctl create launch-check "$DEVTYPE" "$RUNTIME")
trap 'xcrun simctl shutdown "$UDID" >/dev/null 2>&1 || true; xcrun simctl delete "$UDID" >/dev/null 2>&1 || true' EXIT
xcrun simctl boot "$UDID"
xcrun simctl bootstatus "$UDID" -b >/dev/null
xcrun simctl install "$UDID" "$APP"

START=$(date +%s)
LAUNCH=$(xcrun simctl launch "$UDID" "$BUNDLE")
PID=${LAUNCH##*: }
echo "Launched $BUNDLE (pid $PID); waiting 30 s"
sleep 30
xcrun simctl io "$UDID" screenshot "$OUT/after-30s.png" >/dev/null 2>&1 || true

CRASHES=$(find ~/Library/Logs/DiagnosticReports -newermt "@$START" \( -name '*.ips' -o -name '*.crash' \) 2>/dev/null | xargs grep -l "$BUNDLE" 2>/dev/null || true)
if [ -n "$CRASHES" ] || ! kill -0 "$PID" 2>/dev/null; then
  echo "::error::The app did not stay open on a fresh install (crashed or quit within 30 s). App Review would reject this build."
  for f in $CRASHES; do cp "$f" "$OUT/"; head -60 "$f"; done
  xcrun simctl spawn "$UDID" log show --last 2m --predicate "process CONTAINS 'VTeam' OR process CONTAINS 'vteam'" > "$OUT/device.log" 2>/dev/null || true
  tail -80 "$OUT/device.log" || true
  exit 1
fi
echo "Still running after 30 s on a fresh install."
