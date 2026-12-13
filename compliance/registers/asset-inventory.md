# Asset inventory

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.1 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-13 |
| Next review: | 2027-12-11 |
| Maps to | ISO 5.9, 5.12, 5.13; SOC 2 CC2.1, C1.1 |


## Software and information

| Asset | Location | Runs on / stored at | Classification | Owner |
|---|---|---|---|---|
| Queue server (Node.js, no runtime deps) | `server.js, indexer.js` | DJ's own computer or Docker host on the venue LAN | Public | Owner |
| Singer, DJ, player and poster pages | `public/` | Served by the queue server | Public | Owner |
| Desktop wrapper (Electron) | `desktop/, build/` | DJ's Mac/PC | Public | Owner |
| Docker image (node:22-alpine) | `Dockerfile, docker-compose.yml` | DJ's server/NAS | Public | Owner |
| Release artifacts (.dmg, .exe, Docker .tar) | `GitHub Releases` | GitHub | Public | Owner |
| Source code repository | `DefaultUserNZ/karaoke-queue` | GitHub | Public | Owner |
| Compliance records | `compliance/` | GitHub | Public | Owner |
| SoundBitch website (download page for releases) | `DefaultUserNZ/soundbitch-site` | GitHub; served by Cloudflare Pages | Public | Owner |
| Website deploy token (`soundbitch-site deploy`, Cloudflare Pages: Edit, expires 2027-12-13) | GitHub Actions secret, `production` environment | GitHub | Confidential | Owner |
| Secrets (tokens, signing material, recovery codes) | Password manager / keychain | Owner devices | Confidential | Owner |
| User personal information | Users' own devices | Not held by us | Confidential | User |

## Devices

| Device | Use | Controls |
|---|---|---|
| Owner's Mac | Development, builds, releases | FileVault, firewall, auto-updates, screen lock, Time Machine (encrypted), Find My |
| Owner's phone | MFA authenticator, testing | Passcode/biometrics, auto-updates, Find My |

Update this file when a component, account or device is added or removed.
