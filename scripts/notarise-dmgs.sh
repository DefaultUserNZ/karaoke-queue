#!/bin/sh
# Signs every dist/*.dmg with the Developer ID, has Apple notarise it, staples the ticket and
# checks it with Gatekeeper. electron-builder only signs and notarises the app inside the DMG;
# this does the DMG itself, so it opens on other Macs with no "unidentified developer" step.
# Run by build-mac-signed.sh after the build, or on its own on DMGs already in dist/.
# Uses DEVELOPER_ID and NOTARY_PROFILE from the environment or sign.local (see build-mac-signed.sh).
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[ -f sign.local ] && . ./sign.local
if [ -z "$DEVELOPER_ID" ]; then
  echo "refusing: set DEVELOPER_ID (or put it in sign.local)" >&2; exit 1
fi
log="$(mktemp)"
trap 'rm -f "$log"' EXIT
found=0
for dmg in dist/*.dmg; do
  [ -f "$dmg" ] || continue
  found=1
  echo "== $dmg"
  codesign --force --sign "$DEVELOPER_ID" --timestamp "$dmg"
  codesign --verify --strict "$dmg"
  if [ -n "$NOTARY_PROFILE" ]; then
    xcrun notarytool submit "$dmg" --keychain-profile "$NOTARY_PROFILE" --wait > "$log" 2>&1 || true
    if ! grep -q "status: Accepted" "$log"; then
      cat "$log" >&2
      echo "notarisation failed for $dmg (details: xcrun notarytool log <id> --keychain-profile $NOTARY_PROFILE)" >&2
      exit 1
    fi
    xcrun stapler staple "$dmg"
    spctl -a -t open --context context:primary-signature -v "$dmg"
  fi
done
[ "$found" = 1 ] || { echo "no DMGs in dist/" >&2; exit 1; }
[ -n "$NOTARY_PROFILE" ] || echo "Note: no NOTARY_PROFILE, so the DMGs are signed but not notarised." >&2
