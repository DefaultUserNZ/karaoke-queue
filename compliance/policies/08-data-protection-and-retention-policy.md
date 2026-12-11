# Data protection, classification and retention policy

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-11 |
| Next review: | 2027-12-11 |
| Maps to | ISO 5.12-5.14, 5.31, 5.33, 5.34, 7.14, 8.10, 8.24; SOC 2 CC6.7, C1.1, C1.2 |


## What personal information exists

We (the developer) do not run the service and receive no data from it. Each DJ runs their own copy on their own computer, which stores `queue.json` (singer names as typed, a random device id per phone, song requests), `config.json` (DJ PIN, venue name, venue Wi-Fi name and password for the join QR code, song folders), a logo, and a song index. The DJ is the controller of that data. The ISMS scope for this product is therefore the secure development, build and distribution of the software, plus secure defaults for the people who run it.

## Classification

| Level | Meaning | Examples | Handling |
|---|---|---|---|
| Public | Meant to be published | Website, README, released apps, public source | Integrity matters: change process, checksums |
| Internal | Not secret, not for publishing | Private source code, build scripts, this ISMS where the repo is private | Private repository, MFA |
| Confidential | Harm if disclosed | Tokens, signing keys, passwords, recovery codes, any user personal information | Password manager/keychain only; never in git, logs or tickets |

## Legal obligations

| Obligation | How it is met |
|---|---|
| NZ Privacy Act 2020 (IPPs 1-13) | Collect only what's needed; data stays with the user; privacy notice; breach notification in the incident plan |
| GDPR (if EU residents use it) | Same minimisation; no tracking or analytics; third parties (fonts, hosting) disclosed in the privacy notice |
| Spotify / Apple developer terms | Followed; no storing of Spotify content or tokens server-side |
| Open-source licences | Licence files kept with bundled third-party code |

## Retention

| Data | Kept | Deleted by |
|---|---|---|
| User personal information | Not held by us | User, on their own device |
| Security reports and incident records | 3 years | Owner |
| Evidence log and compliance records | 3 years (git history) | Owner |
| Hosting logs | Supplier default (not exported unless an incident) | Supplier |

## Encryption

Optional HTTPS listener with a self-signed certificate (generated on first use). DJ PIN compared in constant time. Devices use full-disk encryption; backups are encrypted.

## Disposal

Devices are erased (Erase All Content and Settings) before sale or disposal; record it in the evidence log.
