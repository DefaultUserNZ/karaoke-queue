# Risk management methodology

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-11 |
| Next review: | 2027-12-11 |
| Maps to | ISO clauses 6.1.2, 6.1.3, 8.2, 8.3; SOC 2 CC3.1-CC3.4 |


## Method

Each risk = threat + vulnerability + asset. Score **likelihood** and **impact** from 1 to 5; **risk = L x I**.

| Score | Likelihood | Impact |
|---|---|---|
| 1 | Rare (less than once in 10 years) | Negligible |
| 2 | Unlikely | Minor, fixed quickly, no user harm |
| 3 | Possible | Some users affected or inconvenienced |
| 4 | Likely | Many users affected, reputational damage |
| 5 | Almost certain (yearly or more) | User data exposed or malicious code shipped |

| Risk score | Level | Decision |
|---|---|---|
| 15-25 | High | Treat now; owner approval needed to accept |
| 8-14 | Medium | Treat within the next quarter or accept with reason |
| 1-7 | Low | Accept or treat when convenient |

Treatment options: **Treat** (add controls, linked to the Statement of Applicability), **Accept**, **Avoid**
(drop the feature), **Transfer** (e.g. to a supplier).

## When

At least yearly, after any Sev 1-2 incident, and when a change adds data, a supplier or attack surface (the PR
template asks). The owner approves the register and the residual risks.

See [the risk register](../registers/risk-register.md).
