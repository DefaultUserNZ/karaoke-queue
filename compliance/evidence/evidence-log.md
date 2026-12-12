# Evidence log

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-11 |
| Next review: | 2027-12-11 |
| Maps to | ISO clauses 7.5, 9.1-9.3, 10; SOC 2 CC4.1, CC4.2 |


Add a row each time a control runs. Auditors sample these entries, so link to the proof (a workflow run, a PR,
a screenshot in this folder).

| Date | Control | Activity | Result / link |
|---|---|---|---|
| 2026-12-11 | 5.1, 5.4 | Policies approved by owner (version 1.0) | This commit |
| 2026-12-11 | Clause 6.1.2 | Initial risk assessment | `registers/risk-register.md` |
| 2026-12-11 | 8.8, 8.25 | Security scanning, Dependabot and compliance-check workflows added | `.github/workflows/` |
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
