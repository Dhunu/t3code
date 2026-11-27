#!/bin/sh
# Builds Forge for this Mac and replaces /Applications/Forge.app, leaving T3 Code alone.
# Usage: pnpm forge:install. Forge has no signed update feed, so this is how it updates.
set -eu
cd "$(dirname "$0")/.."
# Vite+ and rustup live outside the default PATH on this machine.
export PATH="$HOME/.local/share/vite-plus/bin:/opt/homebrew/opt/rustup/bin:$HOME/.cargo/bin:$PATH"

rm -f release/Forge-*
node scripts/build-desktop-artifact.ts --platform mac --target dmg
zip=$(ls release/Forge-*-arm64.zip)

if pgrep -f "/Applications/Forge.app/Contents/MacOS/Forge" >/dev/null; then
  osascript -e 'tell application id "dev.angelsaikia.forge" to quit'
  i=0
  while pgrep -f "/Applications/Forge.app/Contents/MacOS/Forge" >/dev/null; do
    i=$((i + 1))
    [ "$i" -gt 30 ] && { echo "forge-install: Forge did not quit; close it and re-run." >&2; exit 1; }
    sleep 1
  done
fi

rm -rf /Applications/Forge.app
ditto -x -k "$zip" /Applications
# Local unsigned build: clear quarantine so Gatekeeper opens it.
xattr -dr com.apple.quarantine /Applications/Forge.app
open -a /Applications/Forge.app
echo "forge-install: installed $(basename "$zip" .zip) and reopened Forge."
