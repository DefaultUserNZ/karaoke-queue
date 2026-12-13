# Karaoke Queue: ISO 27001 and SOC 2 compliance kit

This folder is the information security management system (ISMS) for Karaoke Queue: the policies, registers,
Statement of Applicability and SOC 2 control matrix an auditor asks for, kept in git next to the code so every
change has a history. It was put together without paid compliance software.

## What this does and doesn't give you

**It gives you** the documented controls for ISO/IEC 27001:2022 (all 93 Annex A controls assessed) and the SOC 2
Security, Availability and Confidentiality criteria, plus free automation in `.github/` that produces ongoing
evidence (dependency updates, code and secret scanning, a monthly compliance check).

**It does not make you certified.** Nobody can be "ISO 27001 certified" or "SOC 2 compliant" from software alone:

- **ISO 27001 certification** is issued by an accredited certification body after a Stage 1 and Stage 2 audit.
- **A SOC 2 report** is an attestation signed by a licensed CPA firm. A Type 1 looks at one date; a Type 2 covers
  3 to 12 months of evidence that the controls actually ran.

Those audits are the only part that costs money. Until a customer asks for a report, the free path is:

1. Run the controls here for at least 3 months and log evidence in [`evidence/evidence-log.md`](evidence/evidence-log.md).
2. Answer security questionnaires with the [Statement of Applicability](statement-of-applicability.csv),
   [SOC 2 matrix](soc2-control-matrix.csv) and policies ("aligned with ISO 27001 / SOC 2", not "certified").
3. When a customer requires a report, book the audit. This folder is what the auditor will review.

## Free tools that work with this folder

| Tool | What it is | Use it for |
|---|---|---|
| [CISO Assistant Community](https://github.com/intuitem/ciso-assistant-community) | Open-source GRC app, self-hosted with Docker | Load the ISO 27001:2022 and SOC 2 frameworks, import the SoA, track risks and audits with a dashboard |
| [Probo](https://github.com/getprobo/probo) | Open-source compliance platform, free when self-hosted | Policies, controls, vendors and a public trust page |
| [Comp AI](https://github.com/trycompai/comp) | Open-source Vanta/Drata alternative, self-hosted | Policy and evidence tracking with integrations |
| GitHub (free) | Dependabot, secret scanning, Actions | The automated evidence in `.github/` |

None of them are required: the markdown and CSV files here are the source of truth and import into any of them.

## Contents

| File | ISO 27001 | SOC 2 |
|---|---|---|
| [00-isms-scope.md](00-isms-scope.md) | Clauses 4.1-4.4 | System description |
| [statement-of-applicability.csv](statement-of-applicability.csv) | Clause 6.1.3 d), Annex A | CC5.1 |
| [soc2-control-matrix.csv](soc2-control-matrix.csv) | Annex A mapping | CC1-CC9, A1, C1 |
| [policies/](policies/) | 5.1 and topic policies | CC1, CC2, CC5.3 |
| [registers/asset-inventory.md](registers/asset-inventory.md) | 5.9, 5.12 | CC2.1, C1.1 |
| [registers/risk-register.md](registers/risk-register.md) | Clauses 6.1.2, 8.2, 8.3 | CC3.2 |
| [registers/supplier-register.md](registers/supplier-register.md) | 5.19-5.23 | CC9.2 |
| [registers/corrective-actions.md](registers/corrective-actions.md) | Clause 10.2 | CC4.2, CC7.4 |
| [evidence/evidence-log.md](evidence/evidence-log.md) | Clauses 9.1-9.3, 10 | CC4.1 |
| [review-calendar.md](review-calendar.md) | Clause 9 | CC4.1 |

`scripts/compliance-check.py` (run monthly by `.github/workflows/compliance-check.yml`) fails if a file is
missing, a review date has passed or the SoA is incomplete.
