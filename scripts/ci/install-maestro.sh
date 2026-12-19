#!/usr/bin/env bash
# Installs Maestro (the phone flows' driver) and says which version, in every workflow that uses it.
# One place, so a version can be held: set MAESTRO_VERSION here when a release breaks us. Dec 7 2026:
# the installer took whatever was newest, the iPhone screenshots stopped being found after a release,
# and no log said which version had run.
set -euo pipefail
curl -fsSL "https://get.maestro.mobile.dev" | bash > /tmp/maestro-install.log 2>&1 || { cat /tmp/maestro-install.log; exit 1; }
echo "$HOME/.maestro/bin" >> "$GITHUB_PATH"
export MAESTRO_CLI_NO_ANALYTICS=1
echo "::notice title=Maestro::$("$HOME/.maestro/bin/maestro" --version 2>/dev/null | tail -1)"
