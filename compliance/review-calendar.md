# Review calendar

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.1 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-13 |
| Next review: | 2027-12-11 |
| Maps to | ISO clause 9; SOC 2 CC4.1 |


| When | What | Record in |
|---|---|---|
| Every pull request | Security checklist, automated checks | The PR |
| Monthly (automated, 1st) | Compliance check workflow | Actions run history |
| Weekly (automated) | Dependabot updates | Dependabot PRs |
| Quarterly (Mar, Jun, Sep, Dec) | Access review; GitHub security log review; open findings; run `scripts/export-github-settings.sh` and compare with the last export | Evidence log; the new settings exports |
| Yearly (December) | Policy review; risk assessment; supplier review; restore test; training; management review | Evidence log; bump each file's review dates |
| By 2027-12-13, then yearly | Roll the Cloudflare token `soundbitch-site deploy` before it expires (steps in RELEASING.md section 4) | Evidence log |
| Next release after 1.3.9 | CA-1 effectiveness review: confirm the evidence log has the hands-on checks row before the release was published | Corrective actions register; evidence log |
