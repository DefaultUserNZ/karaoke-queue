#!/bin/bash
# Double-click in Finder to start the karaoke request server.
cd "$(dirname "$0")"

# --- settings (edit these) ---
export KARAOKE_ROOTS="/Volumes/Orico 256GB"   # separate several folders with ;
export PORT=8080
export DJ_PIN=""          # leave empty for a random PIN each start (shown below)
export AVG_SLOT_MIN=4.5   # minutes per singer until real timings are learned
export MAX_PER_SINGER=2   # songs one phone may have in the queue at once
export KARAOKE_APP=""     # app the DJ "Open" button uses, e.g. "KaraFun"; empty = macOS default for the file
export OPEN_FILE=lyrics   # lyrics = open the .cdg/.mcg/.zip, audio = open the .mp3
# export HTTPS_PORT=8443  # optional: self-signed HTTPS so phones can hold the screen awake (see README)

[ -z "$DJ_PIN" ] && unset DJ_PIN
exec node server.js
