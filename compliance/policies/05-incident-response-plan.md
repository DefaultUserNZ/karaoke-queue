# Incident response plan

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-11 |
| Next review: | 2027-12-11 |
| Maps to | ISO 5.5, 5.24-5.28, 6.8; SOC 2 CC7.3-CC7.5 |


## Reporting

Users and researchers report privately through GitHub's private vulnerability reporting (see `SECURITY.md`).
The owner acknowledges within 3 business days.

## Severity

| Sev | Example | Response |
|---|---|---|
| 1 | Malicious release or site published; account takeover; user data exposed | Start now, any hour |
| 2 | Exploitable vulnerability in a current release, no evidence of exploitation | Same or next day |
| 3 | Low-impact vulnerability, failed control, suspicious login blocked by MFA | Within a week |

## Steps

1. **Triage**: is it real, what is affected, what severity. Start a timeline in a private note.
2. **Contain**: revoke sessions and tokens, rotate keys, take down or roll back the affected release/deployment,
   mark a bad GitHub release as pre-release and remove its assets.
3. **Preserve evidence** before cleanup: export the GitHub security/audit log, hosting logs, copies of the
   affected artifacts with SHA-256 hashes.
4. **Eradicate and recover**: fix, rebuild from a clean checkout, redeploy, verify.
5. **Notify**: affected users via release notes / GitHub advisory / site notice. If personal information was
   exposed and serious harm is likely, notify the **NZ Privacy Commissioner** and affected people as soon as
   practicable (Privacy Act 2020, part 6); GDPR requires notifying the relevant EU authority within 72 hours
   where it applies. Report cyber incidents to **CERT NZ** (report.cert.govt.nz).
6. **Learn**: within 2 weeks write a short post-incident review (what happened, why, what changes) and update
   the risk register.

## Runbooks

- **GitHub account takeover:** recover via recovery codes, sign out all sessions, review security log, remove
  unknown keys/tokens/apps, check recent pushes, tags and releases against the local copy.
- **Hosting/DNS takeover:** recover account, rotate API tokens, roll back to the last known-good deployment,
  check DNS records.
- **Vulnerability report:** reproduce, score, fix per the vulnerability policy, publish a GitHub Security Advisory
  and credit the reporter if they agree.

All incidents (including false alarms) go in the evidence log.
