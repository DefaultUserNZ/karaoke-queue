# Risk register

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-11 |
| Next review: | 2027-12-11 |
| Maps to | ISO clauses 6.1.2, 8.2, 8.3; SOC 2 CC3.2, CC3.3 |


Method: [risk management methodology](../policies/09-risk-management-policy.md). L = likelihood, I = impact (1-5).

| ID | Risk | L | I | Score | Treatment / controls | Decision |
|---|---|---|---|---|---|---|
| R1 | Someone on the venue Wi-Fi guesses the DJ PIN and takes over the console (folder browsing, queue control) | 3 | 4 | **12** (Medium) | Implemented in this change: constant-time PIN check, 15-minute lockout per address after 10 wrong PINs, new installs get a 6-digit PIN. Remaining: recommend a longer PIN in the README | Treat |
| R2 | Mac and Windows installers are unsigned / not notarized; users are told to bypass Gatekeeper/SmartScreen and cannot verify integrity | 3 | 4 | **12** (Medium) | Publish SHA-256 checksums with every release and GitHub build-provenance attestations; sign/notarize when budget allows | Treat |
| R3 | Owner's GitHub account is taken over and a malicious release is published to every DJ | 2 | 5 | **10** (Medium) | Hardware-key or app-based 2FA, recovery codes offline, branch protection on main, tag protection for releases | Treat |
| R4 | Electron 33 is past end of support; Chromium vulnerabilities in the desktop app | 2 | 3 | **6** (Low) | Dependabot for npm. **Fixed 2026-12-13 in pull request #2:** upgraded to Electron 45.7.0 and electron-builder 26.18.1, with node-tar pinned to 8.1.8; `npm audit` went from 1 critical / 12 high to 0 critical / 0 high. 11 moderate advisories remain in the build tooling (glob/minimatch), due by 2027-03-13. Installers are now built on clean GitHub runners with SHA-256 checksums | Treat |
| R5 | Traffic on the venue LAN is plain HTTP, so the DJ PIN can be sniffed on open Wi-Fi | 3 | 3 | **9** (Medium) | Optional HTTPS listener (HTTPS_PORT) with self-signed cert exists; README to recommend a WPA2/WPA3 network and HTTPS for remote DJ devices | Treat |
| R6 | Venue Wi-Fi password is shown to guests on the join screen and stored in plain text in config.json | 5 | 1 | **5** (Low) | By design: it is the guest network password, shown on screen so guests can join. Documented for DJs | Accept |
| R7 | Exposing the server to the internet (e.g. Cloudflare Tunnel) widens the attack surface | 2 | 4 | **8** (Medium) | README warns this needs a stronger PIN; lockout now uses the tunnel's forwarded client address | Treat |
| R8 | Owner's Mac (build machine) is compromised and builds are tampered with | 2 | 5 | **10** (Medium) | FileVault, OS updates, no admin use for daily work; move release builds to GitHub Actions runners with provenance | Treat |

Residual risk after the planned treatments is accepted by the owner, 2026-12-11.
