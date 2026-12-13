# Supplier register

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.1 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-13 |
| Next review: | 2027-12-11 |
| Maps to | ISO 5.19-5.23; SOC 2 CC9.2 |


| Supplier | Purpose | Data it sees | Assurance | Criticality |
|---|---|---|---|---|
| GitHub | Source code hosting, issues, Actions CI, release downloads | Source code, release binaries, commit metadata | SOC 1/2 Type 2 and ISO 27001 reports via GitHub Trust Center | High |
| Apple | Developer tools, macOS/iOS platform | Build machine data, app binaries (if distributed via App Store/TestFlight) | Apple platform security guide; ISO 27001 for iCloud | Medium |
| Cloudflare | Hosts and serves soundbitch.nz (Pages), DNS | Public website files; visitors' IP addresses and request logs | SOC 2 Type 2 and ISO 27001 reports via Cloudflare Trust Hub | Medium |

Exit plans: source can move to any git host; static pages to any static host; Docker images to any registry.
Review each High supplier's latest report every 12 months and note it in the evidence log.
