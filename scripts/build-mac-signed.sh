#!/bin/sh
# Builds the Mac app signed with a Developer ID (paid Apple Developer account) and, if a
# notary profile is set, notarised by Apple, so it opens on other Macs without a warning.
# The normal `npm run dist:mac` stays ad-hoc signed and needs none of this.
#
# Settings, in the environment or in a git-ignored sign.local at the repo root:
#   DEVELOPER_ID="Developer ID Application: Your Name (TEAMID)"   (see: security find-identity -v -p codesigning)
#   NOTARY_PROFILE=kq-notary   (made once with: xcrun notarytool store-credentials kq-notary --team-id TEAMID)
# Extra arguments are passed on to electron-builder.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[ -f sign.local ] && . ./sign.local
if [ -z "$DEVELOPER_ID" ]; then
  echo "refusing: set DEVELOPER_ID (or put it in sign.local)" >&2; exit 1
fi
security find-identity -v -p codesigning | grep -qF "\"$DEVELOPER_ID\"" || {
  echo "refusing: certificate not in keychain: $DEVELOPER_ID" >&2; exit 1; }
if [ -n "$NOTARY_PROFILE" ]; then
  export APPLE_KEYCHAIN_PROFILE="$NOTARY_PROFILE"
else
  echo "Note: no NOTARY_PROFILE, so the app is signed but not notarised; other Macs will warn on first open." >&2
fi
# electron-builder takes the certificate name without its "Developer ID Application: " prefix.
npx electron-builder --mac --publish never \
  -c.mac.identity="${DEVELOPER_ID#Developer ID Application: }" -c.mac.hardenedRuntime=true "$@"
# electron-builder signs and notarises the app but leaves the DMG around it unsigned.
sh "$ROOT/scripts/notarise-dmgs.sh"
