# Business continuity and backup plan

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-11 |
| Next review: | 2027-12-11 |
| Maps to | ISO 5.29, 5.30, 7.10, 8.6, 8.13, 8.14; SOC 2 CC9.1, A1.1-A1.3 |


## Recovery objectives

| What | RTO (back within) | RPO (lose at most) |
|---|---|---|
| Source code and compliance records | 1 day | Last push to GitHub |
| Hosted site / release downloads | 1 day | Last deployment / release |
| Owner's build machine | 3 days | Last Time Machine backup (daily) |

## Backups

Source: GitHub + Time Machine. Releases: GitHub Releases keeps every version. User data: on each DJ's own machine (`data/` folder or `karaoke-data` volume), which they back up.

**SoundBitch's song library** (the karaoke drive the app indexes) is kept as a second copy on another drive,
stored apart from the DJ gear. Update the copy whenever songs are added, for example
`rsync -a "/Volumes/<song drive>/" "/Volumes/<backup drive>/"`, and play a few songs from it each quarter.

Time Machine disks are encrypted. A second copy of the repository (e.g. `git bundle` stored in an encrypted
cloud drive) is made at each release.

## If something fails

- **GitHub unavailable:** keep working locally; releases wait. Mirror can be pushed to another git host.
- **Hosting unavailable:** redeploy the static folder or Docker image to another host and repoint DNS.
- **Build Mac lost/broken:** restore from Time Machine or re-clone; signing material from the password manager.
- **Owner unavailable:** the password manager emergency kit lets a nominated person reach the accounts to keep
  the product available or take it down safely.

The same security controls (MFA, HTTPS, change process) apply during recovery.

## Test

Once a year: restore the repository from the bundle and the site from source on a clean machine, and time it.
Record the result in the evidence log.
