# Nonconformities and corrective actions

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-13 |
| Last reviewed: | 2026-12-13 |
| Next review: | 2027-12-13 |
| Maps to | ISO 27001 clause 10.2; SOC 2 CC4.2, CC7.4 |


Record each time a policy or procedure was not followed, or a control failed, and what was done about it.
Close an entry only when the fix is in place and has worked once.

| ID | Date | What happened | Cause | Correction (now) | Corrective action (stop it recurring) | Status |
|---|---|---|---|---|---|---|
| CA-1 | 2026-12-13 | Release 1.3.9 was published without the hands-on checks in RELEASING.md section 2 step 5 (play a song at volume 0 and check the lyrics; request and decline a song from a phone). The automated checks, checksums, provenance and the About box were checked. | Under time pressure, the release was treated as low risk because only text and branding changed, and nothing records that the hands-on checks were done before publishing. | Owner runs the hands-on checks on the installed 1.3.9 and logs them in the evidence log. If either fails, mark the release as not latest and fix it in a new release. | RELEASING.md now asks for an evidence log row with the hands-on checks before **Publish release**. | **Closed 2026-12-13** by the owner: hands-on checks on 1.3.9 passed and are logged; the RELEASING.md step is in place. Effectiveness review still due: the next release must have its hands-on evidence row before it is published (see review calendar) |
