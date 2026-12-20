#!/usr/bin/env bash
# Starts a fresh Appium for ios-pull.mjs and waits until it answers:
#   bash e2e/mobile/start-appium.sh <log file>
# Any Appium already running is ended first: it may still be opening a session that its client
# gave up on, and two sessions reset the same simulator under each other (#723).
set -euo pipefail

pkill -9 -f 'appium --log' || true
pkill -9 xcodebuild || true # WebDriverAgent, started by that Appium

# Appium hangs up on a request after 600 s by default, and opening the first session is one
# request: at 10 minutes the check lost a session that was nearly open. Longer than SESSION_LIMIT_MS.
appium --log "$1" --keep-alive-timeout 1800 &

for _ in $(seq 1 60); do
  curl -sf http://127.0.0.1:4723/status > /dev/null && exit 0
  sleep 1
done
echo "::error::Appium did not answer on :4723"
exit 1
