# Information security policy

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-11 |
| Next review: | 2027-12-11 |
| Maps to | ISO 5.1, 5.2, 5.4, 5.10, 6.3, 6.7, 7.7, 7.9, 8.1; SOC 2 CC1, CC2, CC3.1 |


## Purpose

Protect the confidentiality, integrity and availability of the product, its source code and any information
users trust us with, in proportion to a one-person business.

## Commitments

- Meet legal, regulatory and contractual obligations (see the data protection policy).
- Keep user data on the user's own device wherever possible; collect nothing we don't need.
- Assess risk yearly and when something significant changes, and treat it through the controls in the
  Statement of Applicability.
- Improve continually: incidents, audit findings and failed checks lead to corrective actions.

## Roles

The **owner** is Security Lead, developer, release manager, incident lead and privacy officer, and approves
every policy. If anyone else is ever given access, their role and access are recorded in the access control
policy before access is granted.

## Acceptable use and devices

- Work devices: full-disk encryption (FileVault), firewall on, automatic OS updates, screen lock within 5 minutes,
  Find My / remote wipe enabled.
- Software is installed only from the vendor, the Mac App Store, or a package registry (npm, Homebrew, SwiftPM).
- Secrets (tokens, keys, certificates) are kept in the password manager or the OS keychain, never in the repository.
- Public Wi-Fi is fine for work because all services use TLS; never disable certificate warnings.
- No confidential information is printed or left on screen in public places.

## Training

The owner completes a yearly refresher (for example OWASP Top 10, CERT NZ guidance, the supplier security
docs) and records it in the evidence log.

## Compliance and review

Compliance is checked monthly (automated) and quarterly (self-review), recorded in the evidence log. This
policy and all topic policies are reviewed at least every 12 months, after a major incident, or when the
product changes significantly. A yearly management review covers: status of actions, changes in context,
incidents, check results, risk register, and opportunities to improve.

An independent review (a peer developer or an external auditor) is planned yearly from 2027.
