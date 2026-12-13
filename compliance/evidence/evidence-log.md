# Evidence log

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.1 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-13 |
| Next review: | 2027-12-11 |
| Maps to | ISO clauses 7.5, 9.1-9.3, 10; SOC 2 CC4.1, CC4.2 |


Add a row each time a control runs. Auditors sample these entries, so link to the proof (a workflow run, a PR,
a screenshot in this folder).

| Date | Control | Activity | Result / link |
|---|---|---|---|
| 2026-12-11 | 5.1, 5.4 | Policies approved by owner (version 1.0) | This commit |
| 2026-12-11 | Clause 6.1.2 | Initial risk assessment | `registers/risk-register.md` |
| 2026-12-11 | 8.8, 8.25 | Security scanning, Dependabot and compliance-check workflows added | `.github/workflows/` |
| 2026-12-13 | 8.29 | Automated tests added (12 tests) and required on every pull request; release builds run them first | `.github/workflows/test.yml`, `test/` |
| 2026-12-13 | 8.32 | Branch protection on `main`: pull request required, 10 required checks (tests on Linux/Windows, Docker, CodeQL, secrets, dependency review, npm audit, compliance check), no force-push or deletion. Ruleset "Protect release tags" stops `v*` tags being moved or deleted | Settings export [`2026-12-13-github-settings-karaoke-queue.md`](2026-12-13-github-settings-karaoke-queue.md) (branch protection and rulesets) |
| 2026-12-13 | 8.8, 5.24, 6.8 | Dependabot alerts and security updates, dependency graph, secret scanning with push protection, and private vulnerability reporting turned on (dependency review could not run before the dependency graph was on) | Settings export [`2026-12-13-github-settings-karaoke-queue.md`](2026-12-13-github-settings-karaoke-queue.md) (code security) |
| 2026-12-13 | Clause 6.1.2 | Risk register reviewed: R9 (broken change) and R10 (song drive loss) added; R3, R8 updated | `registers/risk-register.md` |
| 2026-12-13 | 8.32, 5.17 | Website moved into git (`DefaultUserNZ/soundbitch-site`): Site check required on every pull request, `main` protected, merges deploy to Cloudflare Pages and the workflow confirms soundbitch.nz serves the commit. Deploy token limited to Cloudflare Pages: Edit on this account, expires 2027-12-13, held only in the `production` environment (deploys from `main` only); the owner created and stored it, it never passed through chat | Deploy run 49049340469; soundbitch-site Settings › Branches and Environments |
| 2026-12-13 | 5.19 | Cloudflare added to the supplier register | `registers/supplier-register.md` |
| 2026-12-13 | 8.32, 8.29 | Release 1.3.9 (SoundBitch credit, About box): built by GitHub Actions with tests first; all 5 checksums and build provenance verified for the Mac and Windows installers; Apple Silicon app signature valid, 0 Intel binaries; installed and About box checked. Hands-on checks not done before publishing, see CA-1 | [Release v1.3.9](https://github.com/DefaultUserNZ/karaoke-queue/releases/tag/v1.3.9), build run 49051016203, PR #13 |
| 2026-12-13 | 8.32 | First website change through the new process: pull request, Site check passed, merged, deployed, and the workflow confirmed soundbitch.nz served the commit | soundbitch-site PR #1, Deploy run on `main` |
| 2026-12-13 | Clause 10.2 | Corrective actions register started; CA-1 opened | `registers/corrective-actions.md` |
| 2026-12-13 | Clause 4.3 | ISMS scope extended to the soundbitch.nz website, with its controls and the decision not to run CodeQL/npm audit on it | `00-isms-scope.md` |
| 2026-12-13 | 8.29, 8.32 | Hands-on release checks on installed 1.3.9, done by the owner: a song played at volume 0 and the lyrics showed on the player; a song requested from a phone, declined from the DJ console, and the phone showed it as declined. All passed | Owner's report, 2026-12-13 |
| 2026-12-13 | Clause 10.2 | CA-1 closed by the owner after the 1.3.9 hands-on checks passed; effectiveness review due at the next release | `registers/corrective-actions.md` |
| 2026-12-13 | 8.8, 5.24 | Dependabot security updates turned on for soundbitch-site, found off while exporting its settings; now matches karaoke-queue | Settings export [`2026-12-13-github-settings-soundbitch-site.md`](2026-12-13-github-settings-soundbitch-site.md) |
| 2026-12-13 | 8.32, 8.8, 5.15, 5.17 | Settings of both repositories exported from the GitHub API by `scripts/export-github-settings.sh`, in place of screenshots: branch protection, rulesets, code security, environments, and secret names (never values). All match the records | [`2026-12-13-github-settings-karaoke-queue.md`](2026-12-13-github-settings-karaoke-queue.md), [`2026-12-13-github-settings-soundbitch-site.md`](2026-12-13-github-settings-soundbitch-site.md) |
| 2026-12-13 | 8.8, 8.28 | 6 CodeQL `js/log-injection` alerts triaged as low risk (R11) and fixed with `logSafe()` and a test; alerts close when CodeQL rescans `main` | This pull request; Security › Code scanning |
| 2026-12-13 | 8.29, 8.32 | Release 1.3.10 checks before publishing: tests, CodeQL (0 alerts after the log-injection fix), build on GitHub Actions, checksums and build provenance verified for the Mac and Windows installers, Apple Silicon app has 0 Intel binaries, installed on the DJ Mac with all 22,244 songs. Hands-on checks by the owner: a phone joined and its request reached Now Singing, and the player showed the lyrics (owner's screenshot, not stored here because it shows copyrighted lyrics); a second request from the phone arrived in the queue, was declined from the DJ console with the decline dialog, and History marked it Rejected (owner's screenshots); the phone then showed "Request declined" for that song ([screenshot](2026-12-13-1.3.10-phone-request-declined.png)). The other screenshots are kept by the owner, not stored here, because they show song lyrics. All passed | Build run 49060626571, PR #17 |
| 2026-12-13 | Clause 10.2 | CA-1 effectiveness review: release 1.3.10 had its hands-on evidence row logged before it was published. Effective | `registers/corrective-actions.md` |
| 2026-12-13 | 8.8 | Dependabot alerts triaged: 2 minimatch alerts fixed with scoped npm overrides to 11.0.13 (test build packaged identical app files); 1 glob alert accepted with reasons in R4 (build-time only, vulnerable option not used, fix would break the build) | Risk register R4; this pull request |
| 2026-12-13 | 8.32 | Release 1.3.11 checked before publishing: version PR #20 passed 13 checks; build run 49063026499 passed all 5 jobs (0 Intel binaries in the arm64 app); the 3 installers match SHA256SUMS.txt and their signed provenance; the arm64 app is 1.3.11 and validly signed; installed on the DJ Mac (1.3.10 moved to the Trash), started with 22,244 songs, phone page and logo served. Owner's hands-on checks passed, each shown in a screenshot: a phone request arrived ([1](2026-12-13-1.3.11-request-arrives.webp)), was accepted ([2](2026-12-13-1.3.11-request-accepted.webp)), loaded and played in the DJ console; a second request ([3](2026-12-13-1.3.11-second-request.webp)) was declined and the phone showed "Request declined" ([4](2026-12-13-1.3.11-phone-request-declined.png)). The Now Singing and decline-dialog screenshots are kept by the owner, not stored here, because they show the publisher's video artwork and lyrics | This pull request; build run 49063026499 |
| 2026-12-13 | 6.1.3, 8.8 | Risk owner approved acceptance of the remaining glob 7.2.3 advisory (GHSA-c6wh-w8c3-cv3g) on 2026-12-13. Dependabot alert #3 dismissed by DefaultUserNZ at 03:41 UTC as "not used", with a comment giving the reasons and pointing to R4. Open Dependabot alerts after dismissal: 0 | Risk register R4; Dependabot alert #3 on GitHub |
| 2026-12-13 | 8.32, 8.8, 5.15, 5.17 | December quarterly GitHub settings export run with `scripts/export-github-settings.sh` and compared with the previous export: no setting changed. Both repositories: pull request required on `main`, no force-push or deletion, Dependabot alerts and security updates, secret scanning and push protection on. karaoke-queue: 10 required checks, "Protect release tags" ruleset active. soundbitch-site: Site check required, `production` environment holds only `CLOUDFLARE_API_TOKEN`. Matches the records | [`2026-12-13-github-settings-karaoke-queue.md`](2026-12-13-github-settings-karaoke-queue.md), [`2026-12-13-github-settings-soundbitch-site.md`](2026-12-13-github-settings-soundbitch-site.md) |
|  | 5.18 | Quarterly access review | |
|  | 8.16 | Quarterly GitHub security log review | |
|  | 6.3 | Yearly security training | |
|  | 5.30 | Yearly restore test | |
|  | Clause 9.3 | Yearly management review | |

## Screenshots to capture once (put them in this folder)

- GitHub: Settings › Password and authentication showing 2FA / passkeys enabled
- Repository: Settings › Branches showing protection on `main` with required checks
- Repository: Settings › Code security showing Dependabot alerts and security updates on
- Hosting/DNS: account security page showing 2FA
