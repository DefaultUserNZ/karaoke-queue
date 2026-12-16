# Karaoke Request Queue

A "restaurant buzzer" for karaoke night. Singers scan a QR code, search the songbook on their phone,
enter their name and join the queue. The DJ accepts and loads requests from a console. The singer's
phone shows their place in line and an estimated wait, and buzzes when they're up.
A built-in karaoke player plays the music and shows the lyrics on as many screens as you like.

<p align="center">
  <img src="docs/images/singer-search.png" width="250" alt="Singer's phone: searching the songbook">
  &nbsp;
  <img src="docs/images/singer-ticket.png" width="250" alt="Singer's phone: ticket with place in line and wait time">
</p>

![DJ console with the now-singing card, player controls, live lyrics preview and the request queue](docs/images/dj-console.png)

![Join screen for a TV: Wi-Fi QR code, request QR code, now singing and up next](docs/images/join-screen.png)

<p align="center">
  <img src="docs/images/player-lyrics.png" width="32%" alt="Lyrics screen showing CD+G lyrics with the colour wipe">
  <img src="docs/images/player-next-up.png" width="32%" alt="Player screen when a song is loaded: singer, song and countdown">
  <img src="docs/images/player-coming-up.png" width="32%" alt="Player screen between songs: Wi-Fi and request QR codes with the up-next list">
</p>
<p align="center"><sub>Player screens: lyrics · singer's name and countdown when a song is loaded · QR join screen between songs</sub></p>

<p align="center">
  <img src="docs/images/join-screen-portrait.png" width="24%" alt="Join screen on a portrait screen: both QR codes side by side above now singing and up next">
  <img src="docs/images/player-next-up-portrait.png" width="24%" alt="Portrait player screen: Get ready, singer's name, song and countdown">
</p>
<p align="center"><sub>On a portrait (rotated) screen: QR join screen · countdown. Every screen resizes to fit, from 720p to 4K, with no scrolling.</sub></p>

There are three ways to run it. Pick one. Phones always connect over the same Wi-Fi as the computer running it.

These links always download the [latest release](../../releases/latest) · [release notes and older versions](../../releases)

| | Best for | Download |
|---|---|---|
| **Mac app** | the DJ's Mac laptop | [`Karaoke-Queue-mac-arm64.dmg`](https://github.com/DefaultUserNZ/karaoke-queue/releases/latest/download/Karaoke-Queue-mac-arm64.dmg) — Apple Silicon, M1–M4<br>[`Karaoke-Queue-mac-x64.dmg`](https://github.com/DefaultUserNZ/karaoke-queue/releases/latest/download/Karaoke-Queue-mac-x64.dmg) — older Intel Macs<br>Needs macOS 13 Ventura or later |
| **Windows app** | a Windows PC or laptop | [`Karaoke-Queue-win-x64.exe`](https://github.com/DefaultUserNZ/karaoke-queue/releases/latest/download/Karaoke-Queue-win-x64.exe) |
| **Docker** | an always-on PC, server or NAS | [`karaoke-queue-docker-amd64.tar`](https://github.com/DefaultUserNZ/karaoke-queue/releases/latest/download/karaoke-queue-docker-amd64.tar) — most PCs and NAS boxes<br>[`karaoke-queue-docker-arm64.tar`](https://github.com/DefaultUserNZ/karaoke-queue/releases/latest/download/karaoke-queue-docker-arm64.tar) — Raspberry Pi, Apple Silicon<br>or build it yourself with `docker-compose.yml` |

## Mac app

1. Open the `.dmg` and drag **Karaoke Queue** onto **Applications**.
2. The first time, **right-click the app → Open → Open**. The app isn't notarized by Apple, so a normal double-click is blocked once. If it still won't open, go to System Settings → Privacy & Security and click **Open Anyway**.
   If you copied the `.dmg` to another Mac and it says the app is "damaged", run this once:
   ```bash
   xattr -cr "/Applications/Karaoke Queue.app"
   ```
3. Allow incoming connections if macOS asks, so phones can reach it.

## Windows app

1. Run `Karaoke-Queue-win-x64.exe`. If SmartScreen warns about an unknown publisher, click **More info → Run anyway** (the installer isn't code-signed).
2. Choose where to install it. It adds Start-menu and desktop shortcuts.
3. When Windows Firewall asks, allow **Private networks**. Without that, phones can't connect.

## Using the desktop app (Mac and Windows)

- It opens straight into the DJ console, already logged in. Click **＋ Choose song folder** to pick your drive using the normal folder chooser.
- The server runs while the app is open. Closing the DJ window asks whether to quit, because quitting disconnects phones. The app also keeps the computer from sleeping while it runs.
- The **Karaoke** menu has:
  - **DJ Console** (⌘/Ctrl+1)
  - **Join Screen** (⌘/Ctrl+2)
  - **Join Screen on Second Display** (⌘/Ctrl+3). This opens full screen on the TV or projector.
  - **Print Join Poster**
  - **Singer Address & DJ PIN** (to use the DJ console from a tablet or phone too)
  - **Open Data Folder**
- **Open** and **Finder/Explorer** on a request open the song file with whatever app your computer uses for that file type, so set your karaoke player as the default app for `.cdg`/`.mcg`/`.zip` files.
- It uses port 8080, or the next free port if that one is busy. The singer address shown in the window title is always correct.
- Settings, queue, logo and song list are stored in:
  - Mac: `~/Library/Application Support/Karaoke Queue/data`
  - Windows: `%APPDATA%\Karaoke Queue\data`

## Docker

Edit the three lines marked `←` in `docker-compose.yml`:
- your songs folder
- this computer's Wi-Fi address
- the same songs folder again, so the DJ sees real file paths

Then run:

```bash
docker compose up -d
```

Get the DJ PIN (or set `DJ_PIN` in the compose file):

```bash
docker logs karaoke-queue
```

The DJ console is at `http://<computer-address>:8080/dj`. The songs folder is mounted read-only at `/songs`. Settings and the queue are kept in the `karaoke-data` volume.

In Docker, **Open/Finder** buttons are hidden because the container can't open apps on your computer. Use **Copy path** and load the file in your karaoke player.

To use Docker on a machine without this source folder, copy the image `.tar` that matches the machine (most PCs and NAS boxes use `amd64`; Raspberry Pi and Apple Silicon use `arm64`) along with `docker-compose.yml`. Remove the `build: .` line from the compose file, then run:

```bash
docker load -i karaoke-queue-docker-amd64.tar
```

## Run from source (no install)

Double-click `start.command` on a Mac, or run:

```bash
node server.js
```

Song folders, port and PIN can be set at the top of `start.command` or as environment variables (`KARAOKE_ROOTS`, `PORT`, `DJ_PIN`, `DATA_DIR`, `PHONE_TIMEOUT_MIN`).

## Rebuilding the installers

```bash
npm install
```

```bash
npm run dist:mac
```

```bash
npm run dist:win
```

```bash
docker build -t karaoke-queue .
```

Both desktop builds run on this Mac; Windows doesn't need Wine. The Mac app is ad-hoc signed. For one-click opening on other Macs, sign and notarize it with an Apple Developer ID: put `DEVELOPER_ID` and `NOTARY_PROFILE` in a git-ignored `sign.local` (see `scripts/build-mac-signed.sh`) and run `npm run dist:mac:signed`. It signs and notarizes both the app and the DMGs; to redo just the DMGs already in `dist/`, run `sh scripts/notarise-dmgs.sh`. A Windows code-signing certificate removes the SmartScreen warning.

Official releases aren't built this way: GitHub Actions builds them from a version tag, with checksums and build provenance (see [RELEASING.md](RELEASING.md)).

## How it works

| Singer phone | DJ console |
|---|---|
| Search by title, artist or disc number. Typos are tolerated. Tap an artist name to see all of their songs | New requests glow and ding |
| Tap a song, enter a name, then **Send request** | **Accept**: the phone buzzes briefly ("in the queue") |
| Ticket shows *position in line*, *wait in minutes* and *approximate clock time* | Reorder with ⤒ ↑ ↓, or **Decline** with an optional note |
| "You're next!" buzz when they are next in line | **🎤 Load**: marks the song on stage, buzzes the singer and loads it into the karaoke player (see below) |
| Full-screen flashing **You're up!** alert, vibration and chime, repeated until tapped | **↗ App** opens the file in your chosen karaoke app. **Finder** shows the file. **Copy path** copies it |
| Can cancel their own request | **✓ Finished** or **Finish & load next** |

Other features:
- **Wait estimates** use the "minutes per singer" setting at first. After 3 songs they switch to the real average time between Loads.
- **Settings**: pause new requests, broadcast a message to every phone, add walk-up singers by hand, and rescan the drive after adding songs.
- The queue survives a restart because it is saved in `data/queue.json`.
- Limits: 2 active songs per phone, and the same phone cannot request the same song twice.

## DJ console extras

- **Song folders**: click **＋ Add drive / folder** to browse the Mac's drives (everything under `/Volumes`, plus your home folder) and pick any folder. Sub-folders are scanned too. You can list several folders, remove one with ✕, and press **↻ Rescan** after copying in new songs. The choice is saved in `data/config.json`, so it persists across restarts. When a folder is added or removed, the list is rebuilt straight away.
- **Branding & Wi-Fi**: set a venue or show name and upload a PNG or JPG logo (up to 5 MB). Phones and the join screen update live. Enter the guest Wi-Fi name, password and security type to get a "join Wi-Fi" QR code that iPhone and Android cameras recognise. Because it is shown on a public screen, use a guest network.
- **Join screen** (`/poster`) shows the Wi-Fi QR (step 1), the request-page QR (step 2), the singer now on stage and up to 6 next singers, all updating live. It sizes itself to the screen it's on (720p, 1080p or 4K, landscape or portrait) so everything fits with no scrolling: on a portrait screen the QR codes sit side by side above the queue, and if space is tight it shows fewer upcoming singers rather than cutting anything off.
  - **🖥 Second screen** opens it on your second monitor or TV. Chrome and Edge ask once for permission to place windows on other screens. Other browsers open a window for you to drag across. Press **F** or double-click for full screen.
  - **Open display** opens it in a normal tab.
  - **🖨 Print** opens a print layout with just the logo, the two QR codes and the Wi-Fi details.
- **Join screen text** (DJ console panel): edit the line under the title, each QR card's heading and the text under it, and an optional bottom line. You can use the fill-ins `{ssid}`, `{password}`, `{url}` and `{venue}`, which are shown in bold. A line whose fill-in is empty is hidden; for example, "Password {password}" disappears on an open network. You can also set your own **request page address** for the QR code, such as a friendlier name or an internet link. If you leave it blank, the Mac's Wi-Fi address is used.
- **Why there are two QR codes:** a phone handles one action per QR code. A Wi-Fi code only joins the network and cannot also open a web page. To get a single scan, see "One-scan options" below.
- The QR codes are drawn by a QR library built into the app ([qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator), MIT licence), so nothing needs internet: not the Mac, the screens or the phones.

## Karaoke player

The built-in player is the main way to run the show. One **player window** plays the song's sound (MP3, or the soundtrack of an MP4/video) through the sound output you choose and shows the lyrics or video. Any number of extra **lyrics screens** copy it in sync.

- **Second screen, automatically:** in the desktop app, the player opens full screen on your second display (TV or projector) at startup, and again whenever you press **Load** if it was closed. Turn this off under Karaoke player ▸ *Open the player on the second screen when I press Load*.
- **Sound output:** Karaoke player ▸ *Sound output* lists the sound devices of the computer running the player (built-in speakers, USB audio interface, mixer, HDMI to the TV, and so on). "System default" follows the computer's own setting. The choice is remembered by name. If that device is unplugged, the player falls back to the system default and the DJ console shows a warning. The desktop app lists devices straight away. In Chrome or Edge, click **Allow choosing the sound output** on the player window once, because browsers hide device names until you allow it.
- **Lyrics preview:** the Now Singing card shows a small live copy of the lyrics screen, so you can see what the singer sees.
- **Controls:** ▶ Play / ⏸ Pause (or the **Space** bar), ⏮ restart, ■ Stop, seek bar and volume.
- **More screens:** **＋ Lyrics screen** (⌘5), or **Player ▸ Add Lyrics Screen on** in the desktop app to pick a display. Any phone, tablet or smart-TV browser on the Wi-Fi can also open `http://<this computer>:8080/player` and enter the DJ PIN.
- Press **F** or double-click a player window for full screen.
- **Between songs** (and as soon as a song ends) the screens show the join screen: the Wi-Fi and request QR codes, now singing and up next.
- **When you press Load** the screens show the singer's name and song with a big countdown, then the song starts by itself. Every screen counts down together. Set the length under Karaoke player ▸ *Countdown length* (10 seconds by default), or turn it off to start songs yourself. Press **Hold** (or Space) during the countdown to stop it, and **Play** when the singer is ready.
- **Finish the singer when the song ends** marks the singer done and puts the QR join screen back up.

**Formats:** MP3+CDG, ZIP (MP3+CDG inside; unpacked to `data/cache` on first play), and MP4 and other video files play with lyrics or video: 4,692 of the 4,836 songs on the Orico drive. **144 songs only have a CAVS `.mcg` lyric file**, a closed, compressed format that only CAVS software reads. For those the player plays the MP3 and shows the singer and song title instead of lyrics. They're marked **MCG · music only** in the queue.

**External apps:** the only external player offered is **VLC**, which is given the CDG with the MP3 as its sound track, so lyrics and music play together. You can also choose the system default app, or **Other app…** with your own path and an argument template using `{file}`, `{lyrics}`, `{audio}`, `{video}` and `{folder}`. OpenKJ and KaraFun aren't offered: they only play songs from their own song lists and ignore a file handed to them by another program, so they would open empty. External apps aren't available in Docker.

## The song index

`indexer.js` walks the drive and pairs `.mp3` files with `.cdg`/`.mcg` files (and also takes `.zip`/video karaoke files).
Most songs on the Orico drive are numbered (`00001.mp3` + `00001.mcg`), so names are read from the catalog files in each folder:
`*.mpl` playlists (full names), `Juke*.txt` and `Scdg.cfg`. Files named like `SF12312 Artist - Title` or `Artist - Title` are parsed from the filename.

The `Karaoke` folder is an older copy of `_ALL SONGS_KARAOKE_DEC 2013`, so duplicate copies are hidden:
about 10,400 file pairs reduce to **4,836 unique songs**. The index is cached in `data/index.json`.
Press **Rescan drive** on the DJ console after adding songs.

To test the indexer alone:

```bash
node indexer.js "/Volumes/Orico 256GB"
```

## Keeping phones awake and buzzing: limits

- **Vibration** works on Android (Chrome or Firefox). iPhones do not allow websites to vibrate, so iPhones get the full-screen flashing alert and a chime instead.
- **Screen stay-awake** (Wake Lock) needs a secure page. Over plain `http://` on the Wi-Fi, the page works around this by playing a silent audio loop after the singer taps Send, and it reconnects instantly when the phone is unlocked. It shows the right status as soon as the screen comes back on. Singers should keep the page open.
- For a true stay-awake, set `HTTPS_PORT=8443` in `start.command`. A self-signed certificate is created in `data/`. Phones show a one-time "not private" warning that the singer must accept. After that the screen stays on while they have a song queued, and Android can also show a notification.

## Saving phone batteries

Phones only stay connected, keep the screen on and play the silent loop while they need to.

- **Timeout:** a phone with nothing in the queue disconnects after 30 minutes. Change it under **Settings → Phone timeout** in the DJ console (0 = never), or with `PHONE_TIMEOUT_MIN`. A phone with a song waiting is never timed out, so it can still be buzzed.
- **Silent loop:** stops as soon as the singer has nothing left in the queue.
- **Wi-Fi lost:** the page retries more and more slowly (up to once a minute), stops the silent loop after 2 minutes and gives up after the timeout.
- **Drop:** the **Phones** panel in the DJ console lists connected phones. **Drop** disconnects one; **Drop idle** disconnects every phone with nothing in the queue.
- A disconnected page shows a "paused" screen and uses no network or audio. The singer taps **Reconnect** or sends a request to carry on.

## Files

- `server.js`: web server, queue, live updates (Server-Sent Events), wait estimates
- `indexer.js`: drive scanner and catalog reader
- `public/index.html`: singer page
- `public/dj.html`: DJ console
- `public/poster.html`: QR poster
- `public/player.html`, `public/cdg.js`: karaoke player and CD+G lyrics renderer
- `data/`: index cache, saved queue, settings, logo and the optional certificate (when run from source)
- `desktop/`: the Mac/Windows app wrapper (Electron)
- `build/`: app icon and packaging helper
- `Dockerfile`, `docker-compose.yml`: Docker image
- `dist/`: built installers and Docker images

## One-scan options

1. **Captive portal**: if the venue router supports a splash or captive-portal page (UniFi, Omada, OpenWrt and most hospitality routers do), set its portal URL to the request page. Guests scan only the Wi-Fi QR, and the phone pops the song search open automatically. Note that the iPhone's pop-up portal browser is limited, so guests may need to tap "open in Safari" for the buzzer to keep working.
2. **Make the request page reachable from the internet** (for example with a Cloudflare Tunnel), and put that address in "Request page address". One QR then works on mobile data, with no Wi-Fi needed. This needs a stronger DJ PIN, or DJ access limited to this Mac.

## Security

- The DJ console needs the DJ PIN. New installs get a 6-digit PIN; you can set your own (4–8 digits) in Settings. A device that enters the wrong PIN 10 times is locked out for 15 minutes (the computer running the app never is).
- Run it on a password-protected (WPA2/WPA3) Wi-Fi. Traffic on the venue network is plain HTTP unless you set `HTTPS_PORT`.
- To report a vulnerability, see [SECURITY.md](SECURITY.md). The security programme (ISO 27001 / SOC 2 controls) is in [`compliance/`](compliance/README.md).
- **Tests and releases:** `npm test` runs the automated tests (song naming, the request and decline flow, PIN checks and lockout, path traversal, security headers), with no `npm install` needed. GitHub runs them on every pull request, and `main` only accepts changes that pass them. How changes and releases are made: [RELEASING.md](RELEASING.md).

## Licence

[MIT](LICENSE). You're free to use, change and share it, including commercially, as long as the licence notice stays with the code. The bundled QR library (`public/vendor/qrcode-generator.js`) is also MIT, © Kazuhiko Arase.
