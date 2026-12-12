# Secure development and change management policy

| | |
|---|---|
| Product | Karaoke Queue (`DefaultUserNZ/karaoke-queue`) |
| Owner | Owner / Security Lead |
| Version | 1.0 |
| Approved | 2026-12-11 |
| Last reviewed: | 2026-12-11 |
| Next review: | 2027-12-11 |
| Maps to | ISO 5.3, 5.8, 5.21, 5.32, 5.37, 8.9, 8.11, 8.12, 8.19, 8.25-8.33; SOC 2 CC3.4, CC5.2, CC8.1 |


## Architecture principles

1. Keep user data on the user's own device. Add a server-side store only after a privacy review.
2. No user accounts unless the feature truly needs them.
3. Prefer no runtime dependencies; every dependency must be justified and pinned with a lockfile.
4. Secure by default: protected admin functions, minimal network exposure, safe defaults in config files.
5. Treat all input (form fields, files, query strings, plan/song files) as untrusted: validate, size-limit,
   normalise paths, encode output.

## Change process

1. Work on a branch and open a pull request using the template (security checklist included).
2. Required automated checks: static analysis, secret scanning, dependency review, compliance check.
3. The owner reviews the diff, including any code written by AI assistants or outside contributors, which are
   treated as untrusted until reviewed.
4. Merge to `main` only with green checks. Tag the release and write release notes.
5. **Emergency fix:** may be merged before checks finish if users are at risk; the PR must say why, and the
   checks must be run and pass afterwards.

Because one person does every step, segregation of duties is replaced by the required automated checks, branch
protection and the git/GitHub audit trail.

## Release and deployment

Releases are built on the owner's Mac (`npm run dist:mac`, `npm run dist:win`, `docker build`) and attached to a GitHub Release.

Release checklist: version bumped, changelog written, checks green, build made from a clean checkout of the tag,
SHA-256 checksums published for every downloadable file, smoke test of the installed build.

## Secure coding standard

OWASP Top 10 and the OWASP ASVS Level 1 checklist. In particular: path traversal protection on any file
access, request size limits, constant-time comparison for secrets, rate limits on authentication,
security headers on every HTTP response, and no secrets in code, logs or URLs that are shared.

## Environments and test data

Development happens locally; production is the published site or release. Test data is synthetic only.

## Supply chain

Dependencies come from the official registry or vendor (e.g. the Spotify iOS SDK from Spotify). Dependabot
proposes updates; they go through the same change process. Third-party licences are kept with the code.

## Static analysis

This repository is public, so GitHub CodeQL code scanning and secret scanning are free and enabled by `.github/workflows/security.yml`.
