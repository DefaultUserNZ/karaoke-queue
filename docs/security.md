# Security risk assessment

Last reviewed: 13 December 2026, for version 1.3.8. Review again whenever a release changes how phones, the DJ console or the player connect, and at least once a year.

Karaoke Queue runs on one computer at a venue. Singers' phones and the big screens connect to it over the venue's local network. It has no accounts, no cloud service and no internet connection on the night.

## What needs protecting

| Asset | Where it lives | Why it matters |
|---|---|---|
| The DJ console and player controls | `/dj`, `/player`, `/api/dj/*`, `/api/player/*`, `/media/*` | Anyone with them can skip, decline, play files or change settings mid-show. |
| Singers' names and song requests | `data/queue.json` on the DJ's computer | Personal information, kept only for the night's queue. |
| The DJ PIN | `data/config.json`, or the `DJ_PIN` setting | Protects the DJ console. |
| The song files | The DJ's drive (read only) | Licensed tracks; the app must never let phones download them. |
| The downloads people install | GitHub Releases | A tampered installer would run on the DJ's computer. |

## Risks and how they're handled

| # | Risk | Likelihood / impact | How it's handled | Left over |
|---|---|---|---|---|
| R1 | Someone on the Wi-Fi guesses the DJ PIN | Medium / High | PIN of 4–8 digits. **From 1.3.8:** 10 wrong PINs from one address in 5 minutes locks it out for 5 minutes. Tested in `test/server.test.js`. | A 4-digit PIN can still be watched over a shoulder. Use 6+ digits, and change it if it's been shared. |
| R2 | The PIN or traffic is read on the network | Medium / Medium | Optional HTTPS (`HTTPS_PORT`) with a self-signed certificate. | Plain HTTP is the default, so the PIN crosses the Wi-Fi unencrypted. Use a Wi-Fi network you control with WPA2/WPA3. Player windows carry the PIN in their address. |
| R3 | Phones download song files or read server files | Low / High | Phones get titles and artists only, never file paths (tested). Pages are served only from `public/`, and attempts to reach files outside it return 404 (tested). Song media needs the PIN. | — |
| R4 | A phone floods the queue | Medium / Low | A limit of songs per singer (`MAX_PER_SINGER`), 5 requests a minute per phone, and the DJ approves every request. | Names are not verified; the DJ decides. |
| R5 | The app is exposed to the internet | Low / High | The documentation says local network only. Docker runs as a non-root user (checked in CI). | Depends on how it's set up; don't port-forward it. |
| R6 | Singers' details kept longer than needed | Low / Low | Only a name and song choice are kept, only on the DJ's computer. **Clear** in the DJ console's History panel removes finished, declined and cancelled requests. | Clearing at the end of each event is up to the DJ. |
| R7 | A tampered or wrongly built download | Low / High | **From 1.3.8:** releases are built by GitHub Actions from tagged code, with SHA-256 checksums and signed build provenance, as a draft that a person publishes. Actions are pinned to exact commits. | No paid Apple or Windows code signing, so the operating system warns on install. |
| R8 | A vulnerable dependency | Medium / Medium | The server has no runtime dependencies. Dependabot opens update pull requests for Electron, the build tools, Actions and the Docker base image, and GitHub alerts on known vulnerabilities. | Electron updates need testing before release. |
| R9 | A change breaks the app before a show | Medium / Medium | Every change goes through a pull request, with automated tests on Linux and Windows and a Docker check. `main` is protected. | The tests don't cover the player screens or the desktop app; check those by hand (see [RELEASING.md](../RELEASING.md)). |
| R10 | The song drive fails | Medium / High | Not handled by the app. | Keep a second copy of the song drive and test restoring from it (see [RELEASING.md](../RELEASING.md)). |

## Changing this document

Update the table when a risk changes. Do it in the same pull request as the change that affects it.
