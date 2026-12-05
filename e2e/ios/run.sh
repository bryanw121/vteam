#!/usr/bin/env bash
# The iPhone app run (#493), called by .github/workflows/ios-app.yml: boots a simulator, installs the
# Release build, warms it up and runs the same Maestro flows as Android (e2e/android/flows). On a
# failure it writes the visible screen to the job summary. Sets `failure` in $GITHUB_OUTPUT:
# `environment` when the app never reached Events in warm-up, `flows` when a flow failed.
set -uo pipefail

APP=${1:?path to the .app}
OUT=test-results/ios
SUMMARY=${GITHUB_STEP_SUMMARY:-/dev/stdout}
mkdir -p "$OUT"
note() { echo "$1" | tee -a "$SUMMARY"; }
fail() {
  echo "failure=$1" >> "${GITHUB_OUTPUT:-/dev/null}"
  xcrun simctl io booted screenshot "$OUT/last-screen.png" >/dev/null 2>&1 || true
  # The screen as text in the job log too (the summary and screenshot need the job page). Flow
  # failures were described as they happened (below).
  if [ "$1" = environment ] && [ -n "${UDID:-}" ]; then
    echo "::group::Screen when it failed"
    maestro --device "$UDID" hierarchy 2>/dev/null | node e2e/ios/describe-screen.js | tee "$OUT/screen.md"
    echo "::endgroup::"
    cat "$OUT/screen.md" >> "$SUMMARY" 2>/dev/null || true
  fi
  xcrun simctl spawn booted log show --last 3m --predicate 'process == "VTeam"' --style compact 2>/dev/null | tail -40 > "$OUT/app-log.txt" || true
  { echo '<details><summary>Last app log lines</summary>'; echo; echo '```'; cat "$OUT/app-log.txt"; echo '```'; echo '</details>'; } >> "$SUMMARY"
  exit 1
}

# The newest available iPhone simulator.
UDID=$(xcrun simctl list devices available -j | node -e '
  const d = JSON.parse(require("fs").readFileSync(0, "utf8")).devices
  const phones = Object.entries(d).filter(([rt]) => rt.includes("iOS")).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .flatMap(([, list]) => list).filter(x => /^iPhone \d+( Pro)?$/.test(x.name))
  if (!phones.length) process.exit(1)
  console.log(phones[phones.length - 1].udid)')
[ -n "$UDID" ] || { note "### iPhone app: no iPhone simulator on this runner"; fail environment; }
xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b >/dev/null || { note "### iPhone app: the simulator never booted"; fail environment; }
xcrun simctl install "$UDID" "$APP" || { note "### iPhone app: install failed"; fail environment; }

if ! maestro --device "$UDID" test e2e/android/flows/_warmup.yaml --test-output-dir "$OUT/warmup"; then
  note "### iPhone app: environment, the app never reached Events in warm-up"
  fail environment
fi

# One flow at a time, so a failure is described (screen and app log, in the job log) while its
# screen is still showing: run together, the description was of whichever flow ran last (Dec 4 2026).
FAILED=0
for FLOW in e2e/android/flows/0*.yaml; do
  NAME=$(basename "$FLOW" .yaml)
  if ! maestro --device "$UDID" test "$FLOW" --exclude-tags android-only -e EVENT_ID="$EVENT_ID" \
      --format junit --output "$OUT/report-$NAME.xml" --test-output-dir "$OUT/$NAME"; then
    FAILED=1
    node -e '
      const x = require("fs").readFileSync(process.argv[1], "utf8")
      for (const m of x.matchAll(/<testcase[^>]*name="([^"]*)"[^>]*>\s*<failure[^>]*message="([^"]*)"/g)) console.log(`- **${m[1]}**: ${m[2]}`)
    ' "$OUT/report-$NAME.xml" | tee -a "$SUMMARY" 2>/dev/null || true
    echo "::group::Screen and app log after $NAME failed"
    maestro --device "$UDID" hierarchy 2>/dev/null | node e2e/ios/describe-screen.js "Screen after $NAME failed" | tee -a "$SUMMARY"
    xcrun simctl spawn "$UDID" log show --last 2m --predicate 'process == "VTeam"' --style compact 2>/dev/null | tail -30
    echo "::endgroup::"
  fi
done
if [ "$FAILED" = 1 ]; then
  note "### iPhone app: a flow failed"
  fail flows
fi
note "### iPhone app: all flows passed"
