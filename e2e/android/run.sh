#!/usr/bin/env bash
# The Android app run (#361), called by .github/workflows/android-app.yml inside
# the emulator. Installs the APK, warms the app up, runs the flows, and on any
# failure writes what was on screen to the log and the job summary (artifacts
# can't be opened from a phone or a cloud session). Sets `failure` in
# $GITHUB_OUTPUT: `crash` when the app itself crashed (#723, e2e/mobile/crash.mjs:
# never retried), `environment` when the app never reached Events in warm-up
# (the workflow re-runs those once), `flows` when a flow failed; and `detail`, the
# line the job's error shows.
set -uo pipefail

OUT=test-results/android
SUMMARY=${GITHUB_STEP_SUMMARY:-/dev/stdout}
mkdir -p "$OUT"

note() { echo "$1" | tee -a "$SUMMARY"; }

describe() {
  local heading=$1
  echo "::group::Screen: $heading"
  adb shell dumpsys window | grep -E 'mCurrentFocus|mFocusedApp' | tee -a "$OUT/focus.txt" || true
  adb shell dumpsys activity processes 2>/dev/null | grep -iE 'not ?responding|ANR' | head -5 || true
  # ICMP can be blocked even when HTTPS works, so this is a hint, not a verdict.
  if adb shell ping -c 1 -W 3 uifolvbwtrbcmfrvelnl.supabase.co >/dev/null 2>&1; then
    echo "network: ping to beta answered"; local net="ping to beta answered"
  else
    echo "network: ping to beta got no answer (ICMP may just be blocked)"; local net="ping to beta got no answer (ICMP may just be blocked)"
  fi
  adb exec-out uiautomator dump /dev/tty 2>/dev/null | sed 's/UI hierchary dumped to.*//' > "$OUT/screen.xml" || true
  node e2e/android/describe-screen.js "$heading" < "$OUT/screen.xml" | tee "$OUT/screen.md"
  echo "::endgroup::"
  {
    cat "$OUT/screen.md"
    echo "- Focus: \`$(adb shell dumpsys window | grep -m1 mCurrentFocus | tr -d '\r' | sed 's/^ *//')\`"
    echo "- Network: $net"
    echo
    echo '<details><summary>Last app log lines</summary>'
    echo
    echo '```'
    adb logcat -d -s ReactNativeJS:V AndroidRuntime:E 2>/dev/null | tail -40
    echo '```'
    echo '</details>'
    echo
  } >> "$SUMMARY"
}

# One line saying how the app crashed, from the device log and the given logs; fails when it didn't.
crashed() {
  adb logcat -d -b main,crash > "$OUT/crash-logcat.txt" 2>/dev/null || true
  node e2e/mobile/crash.mjs "$OUT/crash-logcat.txt" "$@"
}

fail() {
  echo "failure=$1" >> "${GITHUB_OUTPUT:-/dev/null}"
  echo "detail=${2:-}" >> "${GITHUB_OUTPUT:-/dev/null}"
  adb logcat -d > "$OUT/logcat.txt" 2>/dev/null || true
  exit 1
}

adb install -r apk/app-release.apk || { note "### Android app: install failed"; fail environment; }

# The Pixel Launcher (NexusLauncher) is the one app that kept answering "isn't
# responding" on the emulator (Nov 24) and nothing here needs a home screen:
# Maestro launches vteam directly. Turn it off and close any dialog it left.
adb shell pm disable-user --user 0 com.google.android.apps.nexuslauncher >/dev/null 2>&1 || true
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true

# Warm-up: the first launch on a fresh emulator (180 s, system dialogs dismissed).
if ! maestro test e2e/android/flows/_warmup.yaml --test-output-dir "$OUT/warmup" 2>&1 | tee "$OUT/warmup.log"; then
  if CRASH=$(crashed "$OUT/warmup.log"); then
    note "### Android app: CRASH, $CRASH"
    fail crash "$CRASH"
  fi
  note "### Android app: environment, the app never reached Events in warm-up"
  describe "Warm-up: app never reached Events"
  fail environment
fi

# One flow at a time, so a failure is described while its own screen is still showing (#723: run
# together, the Events header failed every night from Dec 9 2026 and the log described the sign-up
# screen of whichever flow ran last).
# A flow that passed only because a step was tried again says so (#723, e2e/mobile/retried.mjs).
FAILED_FLOWS=""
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
  NAME=$(basename "$FLOW" .yaml)
  # ONLY_FLOW (the workflow's `flow` input): just the flows whose name starts with it.
  case "$NAME" in "${ONLY_FLOW:-}"*) ;; *) continue ;; esac
  RAN=$((RAN + 1))
  if ! maestro test "$FLOW" --exclude-tags ios-only -e EVENT_ID="$EVENT_ID" -e JOIN_EVENT_ID="${JOIN_EVENT_ID:-}" --format junit --output "$OUT/report-$NAME.xml" --test-output-dir "$OUT/$NAME" 2>&1 | tee "$OUT/$NAME.log"; then
    if on_trial "$NAME"; then
      echo "::warning title=Android app: a flow on trial failed::$NAME"
    else
      FAILED_FLOWS="${FAILED_FLOWS:+$FAILED_FLOWS, }$NAME"
    fi
    node -e '
      const x = require("fs").readFileSync(process.argv[1], "utf8")
      for (const m of x.matchAll(/<testcase[^>]*name="([^"]*)"[^>]*>\s*<failure[^>]*message="([^"]*)"/g)) console.log(`- **${m[1]}**: ${m[2]}`)
    ' "$OUT/report-$NAME.xml" 2>/dev/null | tee -a "$SUMMARY" || true
    describe "After $NAME failed"
  elif LINE=$(node e2e/mobile/retried.mjs "$OUT/$NAME"); then
    LATE_FLOWS="${LATE_FLOWS:+$LATE_FLOWS, }$NAME"
    note "- $NAME passed only after a retry: $LINE"
    echo "::warning title=Android app: passed only after a retry::$NAME: $LINE"
  fi
done
# A mistyped `flow` runs nothing, which must not read as "all flows passed".
if [ "$RAN" = 0 ]; then
  note "### Android app: no flow ran (flow '${ONLY_FLOW:-}')"
  fail flows "No flow ran: none starts with '${ONLY_FLOW:-}'"
fi
if [ -n "$FAILED_FLOWS" ]; then
  if CRASH=$(crashed "$OUT"/[0-9]*.log); then
    note "### Android app: CRASH, $CRASH (during $FAILED_FLOWS)"
    fail crash "$CRASH, during $FAILED_FLOWS"
  fi
  note "### Android app: a flow failed"
  fail flows "Failed: $FAILED_FLOWS"
fi
note "### Android app: all flows passed${LATE_FLOWS:+ (only after a retry: $LATE_FLOWS)}"
