#!/usr/bin/env bash
# Screenshots of the real iPhone app on the simulator (Dec 4 2026: things were cut off and
# misplaced on iPhone that no web check could see). Opens every screen in routes.txt by
# vteam:// link, in dark and light, at the default text size and at extra large, as a guest
# and then signed in, and writes PNGs to ios-shots/<scheme>-<size>/<name>.png.
# Env: SIM (simulator udid), EVENT_ID, MAESTRO_E2E_USERNAME / _PASSWORD.
set -uo pipefail
OUT=${OUT:-ios-shots}
APP_ID=com.vteamvolleyball.app
mkdir -p "$OUT"

shoot() { # <dir> <signed-in: 0|1>
  local dir=$1 signed=$2
  mkdir -p "$OUT/$dir"
  while read -r name path; do
    [[ -z "$name" || "$name" == \#* ]] && continue
    if [[ "$name" == @* ]]; then [[ $signed == 1 ]] || continue; name=${name#@}; fi
    path=${path//\$EVENT_ID/$EVENT_ID}
    xcrun simctl openurl "$SIM" "vteam://${path#/}" || true
    sleep 6
    xcrun simctl io "$SIM" screenshot "$OUT/$dir/$name.png" >/dev/null 2>&1 || echo "no shot: $dir/$name"
  done < e2e/ios/routes.txt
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

# Signed in
xcrun simctl ui "$SIM" appearance dark
xcrun simctl ui "$SIM" content_size large
maestro --device "$SIM" test e2e/ios/sign-in.yaml || echo "::warning::sign-in flow failed; signed-in shots will show the sign-in prompt"
for size in large extra-extra-large; do
  look dark "$size"
  shoot "signed-in-dark-$size" 1
done
ls -R "$OUT" | head -200
