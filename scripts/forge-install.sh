#!/bin/sh
# Builds Forge for this Mac and replaces /Applications/Forge.app, leaving T3 Code alone.
# Usage: pnpm forge:install. Forge has no signed update feed, so this is how it updates.
set -eu
cd "$(dirname "$0")/.."
# Vite+ and rustup live outside the default PATH on this machine.
export PATH="$HOME/.local/share/vite-plus/bin:/opt/homebrew/opt/rustup/bin:$HOME/.cargo/bin:$PATH"

# Sign with one fixed self-signed certificate so the keychain's "Always Allow" for
# "Forge Safe Storage" survives rebuilds (an ad-hoc signature changes every build).
# Its own keychain, so unlocking it never needs the login password.
SIGN_DIR="$HOME/.forge/signing"
SIGN_KC="$SIGN_DIR/forge-signing.keychain-db"
ensure_signing_identity() {
  mkdir -p "$SIGN_DIR" && chmod 700 "$SIGN_DIR"
  [ -f "$SIGN_DIR/keychain-password" ] || (umask 077 && openssl rand -hex 24 >"$SIGN_DIR/keychain-password")
  pw=$(cat "$SIGN_DIR/keychain-password")
  if [ ! -f "$SIGN_DIR/cert.pem" ] || [ ! -f "$SIGN_KC" ]; then
    rm -f "$SIGN_KC"
    printf '[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=Forge Local\n[ext]\nbasicConstraints=critical,CA:false\nkeyUsage=critical,digitalSignature\nextendedKeyUsage=critical,codeSigning\n' >"$SIGN_DIR/cert.cnf"
    (umask 077 && openssl req -x509 -newkey rsa:2048 -nodes -keyout "$SIGN_DIR/key.pem" \
      -out "$SIGN_DIR/cert.pem" -days 3650 -config "$SIGN_DIR/cert.cnf" 2>/dev/null)
    p12pw=$(openssl rand -hex 12)
    openssl pkcs12 -export -legacy -inkey "$SIGN_DIR/key.pem" -in "$SIGN_DIR/cert.pem" -name "Forge Local" \
      -out "$SIGN_DIR/id.p12" -passout "pass:$p12pw" 2>/dev/null
    security create-keychain -p "$pw" "$SIGN_KC"
    security set-keychain-settings "$SIGN_KC"
    security unlock-keychain -p "$pw" "$SIGN_KC"
    security import "$SIGN_DIR/id.p12" -k "$SIGN_KC" -P "$p12pw" -T /usr/bin/codesign >/dev/null
    security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$pw" "$SIGN_KC" >/dev/null
    rm -f "$SIGN_DIR/key.pem" "$SIGN_DIR/id.p12"
  fi
  security unlock-keychain -p "$pw" "$SIGN_KC"
  SIGN_ID=$(openssl x509 -in "$SIGN_DIR/cert.pem" -noout -fingerprint -sha1 | sed 's/.*=//; s/://g')
}
ensure_signing_identity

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
# Local build: clear quarantine so Gatekeeper opens it, then re-sign with the fixed identity.
xattr -dr com.apple.quarantine /Applications/Forge.app
# An Apple-issued identity (its SHA-1 in ~/.forge/signing/identity) carries a team ID, which the
# keychain's partition list needs; a self-signed one is recorded per build, so it asks again.
if [ -s "$SIGN_DIR/identity" ]; then
  codesign --force --deep --sign "$(cat "$SIGN_DIR/identity")" /Applications/Forge.app
else
  codesign --force --deep --sign "$SIGN_ID" --keychain "$SIGN_KC" /Applications/Forge.app
fi
open -a /Applications/Forge.app
echo "forge-install: installed $(basename "$zip" .zip) and reopened Forge."
