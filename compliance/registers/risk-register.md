# Risk register

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-13 |
| Next review: | 2027-12-11 |
| Maps to | ISO clauses 6.1.2, 8.2, 8.3; SOC 2 CC3.2, CC3.3 |


Method: [risk management methodology](../policies/09-risk-management-policy.md). L = likelihood, I = impact (1-5).

| ID | Risk | L | I | Score | Treatment / controls | Decision |
|---|---|---|---|---|---|---|
| R1 | Someone on the venue Wi-Fi guesses the DJ PIN and takes over the console (folder browsing, queue control) | 3 | 4 | **12** (Medium) | Implemented in this change: constant-time PIN check, 15-minute lockout per address after 10 wrong PINs, new installs get a 6-digit PIN. Remaining: recommend a longer PIN in the README | Treat |
| R2 | Mac and Windows installers are unsigned / not notarized; users are told to bypass Gatekeeper/SmartScreen and cannot verify integrity | 3 | 4 | **12** (Medium) | Publish SHA-256 checksums with every release and GitHub build-provenance attestations; sign/notarize when budget allows | Treat |
| R3 | Owner's GitHub account is taken over and a malicious release is published to every DJ | 2 | 5 | **10** (Medium) | Hardware-key or app-based 2FA, recovery codes offline. **2026-12-13:** branch protection on `main` (pull request and passing checks required, no force-push or deletion) and protection for `v*` release tags. Releases are drafts until the owner publishes them | Treat |
| R4 | Electron 33 is past end of support; Chromium vulnerabilities in the desktop app | 2 | 3 | **6** (Low) | Dependabot for npm. **Fixed 2026-12-13 in pull request #2:** upgraded to Electron 45.7.0 and electron-builder 26.18.1, with node-tar pinned to 8.1.8; `npm audit` went from 1 critical / 12 high to 0 critical / 0 high. 11 moderate advisories remained in the build tooling (glob/minimatch). **2026-12-13:** npm overrides move the two vulnerable minimatch copies (9.0.9 in @electron/universal, 10.2.6 in app-builder-lib) to 11.0.13, past every listed advisory; the safe 3.x and 5.x copies are unchanged; an Apple Silicon test build packaged byte-for-byte the same app files. **Accepted:** glob 7.2.3 (GHSA-c6wh-w8c3-cv3g, absolute `ignore` pattern bypassed when the path contains braces). It is used only by @electron/asar and rimraf 2 at build time; neither passes an `ignore` option, asar's glob is only reached when building a universal app, which this project does not do, and the only fixed version (glob 14) has a different interface that would break both. **Risk owner (the owner) approved this acceptance on 2026-12-13**; Dependabot alert #3 was dismissed that day as "vulnerable code is not actually used", with a comment pointing here. Revisit when electron-builder moves off glob 7, or by 2027-03-13. Nothing from glob or minimatch ships in the app. Installers are now built on clean GitHub runners with SHA-256 checksums | Treat |
| R5 | Traffic on the venue LAN is plain HTTP, so the DJ PIN can be sniffed on open Wi-Fi | 3 | 3 | **9** (Medium) | Optional HTTPS listener (HTTPS_PORT) with self-signed cert exists; README to recommend a WPA2/WPA3 network and HTTPS for remote DJ devices | Treat |
| R6 | Venue Wi-Fi password is shown to guests on the join screen and stored in plain text in config.json | 5 | 1 | **5** (Low) | By design: it is the guest network password, shown on screen so guests can join. Documented for DJs | Accept |
| R7 | Exposing the server to the internet (e.g. Cloudflare Tunnel) widens the attack surface | 2 | 4 | **8** (Medium) | README warns this needs a stronger PIN; lockout now uses the tunnel's forwarded client address | Treat |
| R8 | Owner's Mac (build machine) is compromised and builds are tampered with | 2 | 5 | **10** (Medium) | FileVault, OS updates, no admin use for daily work. **Done 2026-12-12/13:** release builds run on GitHub Actions runners with SHA-256 checksums and build provenance (pull request #6), and run the tests first | Treat |

| R9 | A change breaks the app (song names, queue, PIN checks) and it reaches a DJ before a show | 3 | 3 | **9** (Medium) | **2026-12-13:** automated tests of song naming, folder scanning, the request and decline flow, PIN checks and lockout, path-traversal protection and security headers, run on every pull request on Linux and Windows and before every release build. The player screens and desktop app are still checked by hand (RELEASING.md) | Treat |
| R10 | The DJ's song library drive fails or is lost, so shows can't run | 3 | 4 | **12** (Medium) | Second copy of the song drive kept apart from the DJ gear, updated when songs are added, and checked by playing songs from it; see the [backup policy](../policies/06-business-continuity-and-backup.md) | Treat |
| R11 | Folder names, settings or a request header containing line breaks add fake lines to the server log, misleading a DJ who reads it after a problem (found by CodeQL as 6 "log injection" alerts, open since 2026-12-11) | 1 | 2 | **2** (Low) | **Fixed 2026-12-13:** every value from outside the code is passed through `logSafe()`, which removes line breaks and replaces other control characters, before it is logged; covered by a test. CodeQL confirmed 0 alerts on the fix (released in 1.3.10). Lesson: open CodeQL alerts are now checked alongside Dependabot alerts when reporting the security status | Treat |

Residual risk after the planned treatments is accepted by the owner, 2026-12-11. R9 and R10 added 2026-12-13.
