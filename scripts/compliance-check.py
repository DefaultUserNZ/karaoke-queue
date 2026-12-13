#!/usr/bin/env python3
"""Compliance check (ISO 27001 clause 9.1 / SOC 2 CC4.1).

Fails when a required ISMS document is missing, a review date has passed, the Statement of
Applicability doesn't cover all 93 ISO 27001:2022 Annex A controls, or SECURITY.md is missing.
Run locally with:  python3 scripts/compliance-check.py
"""
import csv, datetime, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
C = ROOT / "compliance"
REQUIRED = [
    "README.md", "00-isms-scope.md", "statement-of-applicability.csv", "soc2-control-matrix.csv", "review-calendar.md",
    "policies/01-information-security-policy.md", "policies/02-access-control-policy.md",
    "policies/03-secure-development-and-change-policy.md", "policies/04-vulnerability-management-policy.md",
    "policies/05-incident-response-plan.md", "policies/06-business-continuity-and-backup.md",
    "policies/07-supplier-management-policy.md", "policies/08-data-protection-and-retention-policy.md",
    "policies/09-risk-management-policy.md", "registers/asset-inventory.md", "registers/risk-register.md",
    "registers/supplier-register.md", "registers/corrective-actions.md", "evidence/evidence-log.md",
]
STATUSES = {"Implemented", "Partial", "Planned", "Not applicable"}
today = datetime.date.today()
errors, notes = [], []

for rel in REQUIRED:
    if not (C / rel).is_file():
        errors.append(f"missing compliance/{rel}")
if not (ROOT / "SECURITY.md").is_file():
    errors.append("missing SECURITY.md (vulnerability reporting, ISO 6.8 / SOC 2 CC2.3)")

for md in sorted(C.rglob("*.md")):
    m = re.search(r"\|\s*Next review:\s*\|\s*(\d{4}-\d{2}-\d{2})\s*\|", md.read_text())
    if not m:
        continue
    due = datetime.date.fromisoformat(m.group(1))
    rel = md.relative_to(ROOT)
    if due < today:
        errors.append(f"{rel}: review was due {due}")
    elif (due - today).days <= 30:
        notes.append(f"{rel}: review due {due}")

soa = C / "statement-of-applicability.csv"
if soa.is_file():
    rows = list(csv.DictReader(soa.open()))
    ids = {r["Control"] for r in rows}
    expected = {f"5.{i}" for i in range(1, 38)} | {f"6.{i}" for i in range(1, 9)} | \
               {f"7.{i}" for i in range(1, 15)} | {f"8.{i}" for i in range(1, 35)}
    for cid in sorted(expected - ids, key=lambda s: [int(x) for x in s.split(".")]):
        errors.append(f"SoA is missing Annex A control {cid}")
    for r in rows:
        if r["Status"] not in STATUSES:
            errors.append(f"SoA {r['Control']}: unknown status {r['Status']!r}")
        if r["Applicable"] == "No" and r["Status"] != "Not applicable":
            errors.append(f"SoA {r['Control']}: excluded but status is {r['Status']}")
        if not r["Implementation / justification"].strip():
            errors.append(f"SoA {r['Control']}: no implementation or justification")
    counts = {s: sum(r["Status"] == s for r in rows) for s in STATUSES}
    notes.append("SoA: " + ", ".join(f"{n} {s.lower()}" for s, n in counts.items()))
    notes += [f"open item: {r['Control']} {r['Title']} ({r['Status']})" for r in rows if r["Status"] in ("Partial", "Planned")]

for n in notes:
    print("note:", n)
for e in errors:
    print("FAIL:", e)
print(f"\n{'FAILED' if errors else 'PASSED'}: {len(errors)} problem(s)")
sys.exit(1 if errors else 0)
