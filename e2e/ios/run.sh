#!/usr/bin/env bash
# The iPhone app run (#493), called by .github/workflows/ios-app.yml: boots a simulator, installs the
# Release build, warms it up and runs the same Maestro flows as Android (e2e/android/flows). On a
# failure it writes the visible screen to the job summary. Sets `failure` in $GITHUB_OUTPUT:
# `crash` when the app itself crashed (#723, e2e/mobile/crash.mjs: never the environment, never
# retried), `environment` when the app never reached Events in warm-up or the simulator twice didn't
# open a flow's link (e2e/mobile/link-stuck.mjs; no other failed flow is tried again), `flows` when a flow failed;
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

run_flow() { # <name>; runs $FLOW
  SINCE=$(date '+%Y-%m-%d %H:%M:%S')
  maestro --device "$UDID" test "$FLOW" --exclude-tags android-only -e EVENT_ID="$EVENT_ID" -e JOIN_EVENT_ID="${JOIN_EVENT_ID:-}" \
    --format junit --output "$OUT/report-$1.xml" --test-output-dir "$OUT/$1" 2>&1 | tee "$OUT/$1.log"
}
# The link the simulator never opened, when that is what ended this flow. A crash is never that.
link_stuck() { # <name>
  local link
  link=$(node e2e/mobile/link-stuck.mjs "$OUT/$1" "$OUT/$1.log") || return 1
  sleep 5 # the crash report is written a moment after the crash
  crashed "$OUT/$1.log" >/dev/null && return 1
  echo "$link"
}

# What the flow itself was reading, and each of its steps.
saw() { # <name>
  echo "::group::What $1 saw"
  xcrun simctl spawn "$UDID" log show --info --start "$SINCE" --predicate 'process CONTAINS "maestro-driver"' --style compact > "$OUT/$1-driver.txt" 2>/dev/null || true
  node e2e/mobile/flow-saw.mjs "$OUT/$1" "$OUT/$1-driver.txt" | tee -a "$SUMMARY" || true
  # When the phone was given a vteam:// link and when the app got it: in 02-guest-event-link the game page
  # came about 68 s after "Open", twice (Dec 25 and 26 2026), and nothing said which side held it.
  # Whether a tap reached the server: on Dec 27 2026 Publish was tapped, nothing was posted, and no log said
  # if the app had asked. Times are the simulator's (UTC), as in the steps.
  echo "#### What the app asked the server (sent and answered, newest last)"
  xcrun simctl spawn "$UDID" log show --info --start "$SINCE" --style compact \
    --predicate 'process == "VTeam" AND (eventMessage CONTAINS "sent request" OR eventMessage CONTAINS "received response" OR eventMessage CONTAINS "finished with error")' \
    2>/dev/null | cut -c1-230 | tail -40 || true
  echo "#### The link's way to the app"
  xcrun simctl spawn "$UDID" log show --info --start "$SINCE" --style compact \
    --predicate '(process == "SpringBoard" OR process == "VTeam" OR process == "lsd") AND (eventMessage CONTAINS[c] "vteam://" OR eventMessage CONTAINS[c] "openURL" OR eventMessage CONTAINS "UIOpenURL" OR eventMessage CONTAINS "Attempt to present")' \
    2>/dev/null | cut -c1-260 | head -60 || true
  echo "::endgroup::"
}
steps() { # <name>
  echo "::group::Steps of $1"
  node e2e/mobile/flow-saw.mjs steps "$OUT/$1" || true
  echo "::endgroup::"
}
# A flow that passed only because a step was tried again is a near miss, said on the run's page with
# what the flow saw (#723): "[Passed]" alone hid them, so a green night proved less than it seemed.
passed() { # <name>
  local line code=0
  line=$(node e2e/mobile/retried.mjs "$OUT/$1") || code=$?
  [ "$code" = 2 ] && echo "$1: Maestro kept no log, so a retried step can't be seen"
  [ "$code" = 0 ] || return 0
  LATE_FLOWS="${LATE_FLOWS:+$LATE_FLOWS, }$1"
  note "- $1 passed only after a retry: $line"
  echo "::warning title=iPhone app: passed only after a retry::$1: $line"
  saw "$1"
  steps "$1"
}

# One flow at a time, so a failure is described (screen and app log, in the job log) while its
# screen is still showing: run together, the description was of whichever flow ran last (Dec 4 2026).
# ONLY_FLOW and TIMES (the workflow's inputs) run one flow many times on one build: a flow that fails
# now and then needs many tries to catch, and the build alone takes half an hour (#723).
FAILED=0
FAILED_FLOWS=""
STUCK_FLOWS=""
LATE_FLOWS=""
RAN=0
# A flow still in flows-new that fails in a full run is a warning, not a red run: it may be the flow that
# is wrong (move it to flows/ once it has passed a few nights). A crash, or a run of just that flow, counts.
on_trial() { # <name>
  case "$FLOW" in *flows-new*) ;; *) return 1 ;; esac
  [ -z "${ONLY_FLOW:-}" ] && ! crashed "$OUT/$1.log" > /dev/null
}
# flows-new: flows still to be proved on a device. Nightly and by hand only (NEW_FLOWS=1), never on a PR.
FLOWS=(e2e/android/flows/[0-9]*.yaml)
[ "${NEW_FLOWS:-0}" = 1 ] && FLOWS+=(e2e/android/flows-new/[0-9]*.yaml)
for FLOW in "${FLOWS[@]}"; do
  case "$(basename "$FLOW" .yaml)" in "${ONLY_FLOW:-}"*) ;; *) continue ;; esac
  # Maestro ignores --exclude-tags for a flow given by its file name: 10-android-back failed here every night.
  if grep -qE '^tags: \[.*android-only' "$FLOW"; then echo "$(basename "$FLOW" .yaml): Android only, not run"; continue; fi
  for TRY in $(seq 1 "${TIMES:-1}"); do
    RAN=$((RAN + 1))
    NAME=$(basename "$FLOW" .yaml)
    [ "${TIMES:-1}" -gt 1 ] && NAME="$NAME-try$TRY"
    run_flow "$NAME" && { passed "$NAME"; continue; }
    if LINK=$(link_stuck "$NAME"); then
      note "- $NAME: the simulator didn't open $LINK (no check failed); running the flow once more"
      NAME="$NAME-again"
      run_flow "$NAME" && { passed "$NAME"; continue; }
      if LINK=$(link_stuck "$NAME"); then
        note "- $NAME: the simulator didn't open $LINK again"
        STUCK_FLOWS="${STUCK_FLOWS:+$STUCK_FLOWS, }$NAME ($LINK)"
        continue
      fi
    fi
    if on_trial "$NAME"; then
      echo "::warning title=iPhone app: a flow on trial failed::$NAME"
    else
      FAILED=1
      FAILED_FLOWS="${FAILED_FLOWS:+$FAILED_FLOWS, }$NAME"
    fi
    node -e '
      const x = require("fs").readFileSync(process.argv[1], "utf8")
      for (const m of x.matchAll(/<testcase[^>]*name="([^"]*)"[^>]*>\s*<failure[^>]*message="([^"]*)"/g)) console.log(`- **${m[1]}**: ${m[2]}`)
    ' "$OUT/report-$NAME.xml" | tee -a "$SUMMARY" 2>/dev/null || true
    # What the flow itself was reading, before a fresh Maestro looks: the two can differ
    # (02-guest-event-link, Dec 18 2026: the game page was up and the flow never saw it).
    saw "$NAME"
    echo "::group::Screen and app log after $NAME failed"
    maestro --device "$UDID" hierarchy 2>/dev/null | node e2e/ios/describe-screen.js "Screen after $NAME failed" | tee -a "$SUMMARY"
    xcrun simctl spawn "$UDID" log show --last 2m --predicate 'process == "VTeam"' --style compact 2>/dev/null | tail -30
    echo "::endgroup::"
    # Each step with its time: the screen above is read by a fresh Maestro, after the flow gave up, so
    # it can show what the flow never saw (02-guest-event-link, Dec 16 2026).
    steps "$NAME"
  done
done
# A mistyped `flow` or `times` runs nothing, which must not read as "all flows passed".
if [ "$RAN" = 0 ]; then
  note "### iPhone app: no flow ran (flow '${ONLY_FLOW:-}', times '${TIMES:-1}')"
  fail flows "No flow ran: no flow starts with '${ONLY_FLOW:-}', or times is not 1 or more"
fi
if [ "$FAILED" = 1 ] || [ -n "$STUCK_FLOWS" ]; then
  DURING="$FAILED_FLOWS${STUCK_FLOWS:+${FAILED_FLOWS:+, }$STUCK_FLOWS}"
  if CRASH=$(crashed "$OUT"/[0-9]*.log); then
    note "### iPhone app: CRASH, $CRASH (during $DURING)"
    fail crash "$CRASH, during $DURING"
  fi
fi
if [ "$FAILED" = 1 ]; then
  note "### iPhone app: a flow failed"
  fail flows "Failed: $FAILED_FLOWS${STUCK_FLOWS:+. Links the simulator never opened, twice: $STUCK_FLOWS}"
fi
if [ -n "$STUCK_FLOWS" ]; then
  note "### iPhone app: environment, the simulator didn't open a link"
  fail environment "The simulator didn't open the link, twice in a row: $STUCK_FLOWS"
fi
note "### iPhone app: all flows passed ($RAN run in all${LATE_FLOWS:+; only after a retry: $LATE_FLOWS})"
