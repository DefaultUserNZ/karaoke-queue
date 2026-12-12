# Access control policy

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-11 |
| Next review: | 2027-12-11 |
| Maps to | ISO 5.15-5.18, 6.5, 8.2-8.5, 8.18; SOC 2 CC6.1-CC6.3 |


## Principles

Least privilege, named accounts only, MFA everywhere it is offered, and a quarterly review.

## Accounts in scope

| Account | Used for | Protection |
|---|---|---|
| GitHub (`DefaultUserNZ`) | Source, CI, releases | Passkey or security key preferred, otherwise authenticator-app 2FA; recovery codes offline |
| Apple ID / Apple Developer | Xcode, signing, TestFlight | 2FA (mandatory) |
| Domain registrar and DNS | `soundbitch.nz` and subdomains | 2FA, registrar lock |
| Hosting | None operated by us. Source and releases on GitHub (public). | 2FA; API tokens scoped to one project with an expiry |
| Password manager | All of the above | Strong master password + 2FA; emergency kit stored offline |

## Rules

- Personal access tokens are fine-grained, limited to the repositories they need, and expire within 90 days.
- GitHub Actions use the default `GITHUB_TOKEN` with read-only permissions unless a job needs more.
- Branch protection on `main`: changes through pull requests, required status checks must pass, no force pushes.
- Admin rights on the build Mac are used only for installs and updates.
- Any collaborator gets the lowest GitHub role that works, is recorded here first, and is removed the day the
  work ends.

## Quarterly access review

Check and record in the evidence log:
GitHub collaborators, deploy keys, SSH keys, personal access tokens, authorised OAuth/GitHub apps, Actions secrets,
hosting API tokens, DNS/registrar users, and Apple Developer team members. Remove anything unused.
