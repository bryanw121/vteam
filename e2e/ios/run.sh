#!/usr/bin/env bash
# The iPhone app run (#493), called by .github/workflows/ios-app.yml: boots a simulator, installs the
# Release build, warms it up and runs the same Maestro flows as Android (e2e/android/flows). On a
# failure it writes the visible screen to the job summary. Sets `failure` in $GITHUB_OUTPUT:
# `crash` when the app itself crashed (#723, e2e/mobile/crash.mjs: never the environment, never
# retried), `environment` when the app never reached Events in warm-up, `flows` when a flow failed;
# and `detail`, the line the job's error shows.
set -uo pipefail

APP=${1:?path to the .app}
OUT=test-results/ios
SUMMARY=${GITHUB_STEP_SUMMARY:-/dev/stdout}
mkdir -p "$OUT"
touch "$OUT/started"
# One line saying how the app crashed, from this run's logs and the simulator's crash reports; fails when it didn't.
crashed() {
  local reports=()
  while IFS= read -r f; do reports+=("$f"); done < <(find "$HOME/Library/Logs/DiagnosticReports" -name 'VTeam*.ips' -newer "$OUT/started" 2>/dev/null)
  [ ${#reports[@]} -gt 0 ] && cp "${reports[@]}" "$OUT/"
  node e2e/mobile/crash.mjs "$@" ${reports[@]+"${reports[@]}"}
}
note() { echo "$1" | tee -a "$SUMMARY"; }
fail() {
  echo "failure=$1" >> "${GITHUB_OUTPUT:-/dev/null}"
  echo "detail=${2:-}" >> "${GITHUB_OUTPUT:-/dev/null}"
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

if ! maestro --device "$UDID" test e2e/android/flows/_warmup.yaml --test-output-dir "$OUT/warmup" 2>&1 | tee "$OUT/warmup.log"; then
  sleep 5 # the crash report is written a moment after the crash
  if CRASH=$(crashed "$OUT/warmup.log"); then
    note "### iPhone app: CRASH, $CRASH"
    fail crash "$CRASH"
  fi
  note "### iPhone app: environment, the app never reached Events in warm-up"
  fail environment
fi

# One flow at a time, so a failure is described (screen and app log, in the job log) while its
# screen is still showing: run together, the description was of whichever flow ran last (Dec 4 2026).
# ONLY_FLOW and TIMES (the workflow's inputs) run one flow many times on one build: a flow that fails
# now and then needs many tries to catch, and the build alone takes half an hour (#723).
FAILED=0
FAILED_FLOWS=""
RAN=0
for FLOW in e2e/android/flows/0*.yaml; do
  case "$(basename "$FLOW" .yaml)" in "${ONLY_FLOW:-}"*) ;; *) continue ;; esac
  for TRY in $(seq 1 "${TIMES:-1}"); do
    RAN=$((RAN + 1))
    NAME=$(basename "$FLOW" .yaml)
    [ "${TIMES:-1}" -gt 1 ] && NAME="$NAME-try$TRY"
    SINCE=$(date '+%Y-%m-%d %H:%M:%S')
    if ! maestro --device "$UDID" test "$FLOW" --exclude-tags android-only -e EVENT_ID="$EVENT_ID" \
        --format junit --output "$OUT/report-$NAME.xml" --test-output-dir "$OUT/$NAME" 2>&1 | tee "$OUT/$NAME.log"; then
      FAILED=1
      FAILED_FLOWS="${FAILED_FLOWS:+$FAILED_FLOWS, }$NAME"
      node -e '
        const x = require("fs").readFileSync(process.argv[1], "utf8")
        for (const m of x.matchAll(/<testcase[^>]*name="([^"]*)"[^>]*>\s*<failure[^>]*message="([^"]*)"/g)) console.log(`- **${m[1]}**: ${m[2]}`)
      ' "$OUT/report-$NAME.xml" | tee -a "$SUMMARY" 2>/dev/null || true
      # What the flow itself was reading, before a fresh Maestro looks: the two can differ
      # (02-guest-event-link, Dec 18 2026: the game page was up and the flow never saw it).
      echo "::group::What $NAME saw"
      xcrun simctl spawn "$UDID" log show --start "$SINCE" --predicate 'process CONTAINS "maestro-driver"' --style compact > "$OUT/$NAME-driver.txt" 2>/dev/null || true
      node e2e/mobile/flow-saw.mjs "$OUT/$NAME" "$OUT/$NAME-driver.txt" | tee -a "$SUMMARY" || true
      echo "::endgroup::"
      echo "::group::Screen and app log after $NAME failed"
      maestro --device "$UDID" hierarchy 2>/dev/null | node e2e/ios/describe-screen.js "Screen after $NAME failed" | tee -a "$SUMMARY"
      xcrun simctl spawn "$UDID" log show --last 2m --predicate 'process == "VTeam"' --style compact 2>/dev/null | tail -30
      echo "::endgroup::"
      # Each step with its time: the screen above is read by a fresh Maestro, after the flow gave up, so
      # it can show what the flow never saw (02-guest-event-link, Dec 16 2026).
      echo "::group::Steps of $NAME"
      find "$OUT/$NAME" -name 'maestro.log' -exec grep -hE ' (RUNNING|COMPLETED|FAILED|SKIPPED|WARNED)$|Exception|Retry' {} + 2>/dev/null | cut -c1-240 | tail -80
      echo "::endgroup::"
    fi
  done
done
# A mistyped `flow` or `times` runs nothing, which must not read as "all flows passed".
if [ "$RAN" = 0 ]; then
  note "### iPhone app: no flow ran (flow '${ONLY_FLOW:-}', times '${TIMES:-1}')"
  fail flows "No flow ran: no file in e2e/android/flows starts with '${ONLY_FLOW:-}', or times is not 1 or more"
fi
if [ "$FAILED" = 1 ]; then
  if CRASH=$(crashed "$OUT"/0*.log); then
    note "### iPhone app: CRASH, $CRASH (during $FAILED_FLOWS)"
    fail crash "$CRASH, during $FAILED_FLOWS"
  fi
  note "### iPhone app: a flow failed"
  fail flows "Failed: $FAILED_FLOWS"
fi
note "### iPhone app: all flows passed ($RAN run in all)"
