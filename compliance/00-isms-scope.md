# ISMS scope and context

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.1 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-13 |
| Next review: | 2027-12-11 |
| Maps to | ISO 27001 clauses 4.1-4.4, 5.1-5.3; SOC 2 system description |


## Organisation

A sole-trader software business in New Zealand. One person (the owner) designs, builds, releases and supports
the product and holds every ISMS role. There are no employees, offices or data centres.

## Product in scope

A karaoke request queue: singers scan a QR code on the venue Wi-Fi, search the songbook and join the queue; the DJ runs the queue from a console and a built-in karaoke player. It is self-hosted software: a Node.js server with no runtime dependencies, packaged as a Mac app and a Windows app (Electron) and as a Docker image, distributed through GitHub Releases.

Repository: `DefaultUserNZ/karaoke-queue` (public (MIT licence)).

Website: `DefaultUserNZ/soundbitch-site` (public), served at soundbitch.nz by Cloudflare Pages. It is where DJs read about the product and find the download link, so it is in scope: a tampered page could point DJs to a fake installer.

| Component | Where in the repo | Runs on | Criticality |
|---|---|---|---|
| Queue server (Node.js, no runtime deps) | `server.js, indexer.js` | DJ's own computer or Docker host on the venue LAN | High |
| Singer, DJ, player and poster pages | `public/` | Served by the queue server | High |
| Desktop wrapper (Electron) | `desktop/, build/` | DJ's Mac/PC | High |
| Docker image (node:22-alpine) | `Dockerfile, docker-compose.yml` | DJ's server/NAS | Medium |
| Release artifacts (.dmg, .exe, Docker .tar) | `GitHub Releases` | GitHub | High |
| Website (soundbitch.nz) | `DefaultUserNZ/soundbitch-site` | Cloudflare Pages, deployed by GitHub Actions | Medium |

## Data

We (the developer) do not run the service and receive no data from it. Each DJ runs their own copy on their own computer, which stores `queue.json` (singer names as typed, a random device id per phone, song requests), `config.json` (DJ PIN, venue name, venue Wi-Fi name and password for the join QR code, song folders), a logo, and a song index. The DJ is the controller of that data. The ISMS scope for this product is therefore the secure development, build and distribution of the software, plus secure defaults for the people who run it.

Personal information involved: Singer names (first names or nicknames typed on a phone) and a random device id, held only on the DJ's own machine.

## Scope statement

> The information security management system covering the design, development, build, release and (where
> operated by us) hosting of Karaoke Queue, including the owner's devices and accounts used for that work.

**Excluded:** the end users' own devices and networks, and suppliers' infrastructure (covered by their own
ISO 27001 / SOC 2 reports, see the supplier register). For SOC 2 these suppliers are *carved out*
subservice organisations.

## Website controls

The website is static HTML and images: no code runs on a server, no forms, no logins and no visitor data beyond Cloudflare's own request logs. Its controls are sized to that:

- Changes go through a pull request. A required **Site check** finds broken links and anything that should not be published (secrets, key files, archives); `main` is protected (no force-push or deletion).
- Every merge deploys automatically and the workflow fails unless soundbitch.nz serves that commit.
- The deploy token can only edit Cloudflare Pages on this account, expires yearly, and is usable only by workflows on `main` (the `production` environment).
- GitHub secret scanning with push protection, Dependabot alerts, Dependabot security updates and weekly Dependabot updates for the workflow's actions are on.
- **Not used, by decision:** CodeQL and npm audit, because the site has no application code or dependencies to analyse. Revisit if scripts or a build step are added.

As for the product, one person makes and approves every change, so segregation of duties (5.3) is replaced by the required automated check, branch protection and the GitHub audit log.

## Interested parties (clause 4.2)

| Party | What they need |
|---|---|
| Users (couples, DJs, singers, venues) | Their data stays private; the software is safe to install and run |
| Business customers / venues | Evidence of security practice (questionnaires, possibly a SOC 2 report) |
| Platform providers (Apple, Spotify, GitHub, Cloudflare) | Compliance with their developer and acceptable use terms |
| NZ Privacy Commissioner; EU regulators where EU residents use the product | Compliance with the Privacy Act 2020 and GDPR |

## Security objectives (clause 6.2)

1. No security incident that exposes user data or ships a tampered release. Measure: incident log.
2. Critical/high dependency vulnerabilities fixed within 7/30 days. Measure: Dependabot history.
3. Every change to `main` passes the automated security checks. Measure: workflow history.
4. All policies reviewed on time. Measure: compliance-check workflow.
