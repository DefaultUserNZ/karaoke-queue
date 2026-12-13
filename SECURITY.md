# Security

## Reporting a problem

Please report security problems privately: open the **Security** tab of this repository and choose **Report a vulnerability**. Don't open a public issue for them.

You'll get a reply within 7 days. Fixes for confirmed problems ship in the next release, and the release notes say what was fixed once it's safe to.

## Supported versions

Only the latest release gets fixes. The app has no automatic updates, so install the newest version from [Releases](https://github.com/DefaultUserNZ/karaoke-queue/releases/latest).

## Checking a download

Each release from 1.3.8 on is built by GitHub Actions from this repository's code and includes:

- `SHA256SUMS.txt`: compare your file with `shasum -a 256 <file>` (Mac) or `certutil -hashfile <file> SHA256` (Windows).
- Signed build provenance: `gh attestation verify <file> --repo DefaultUserNZ/karaoke-queue` shows which commit and workflow built it.

The Mac app is ad-hoc signed and the Windows installer is unsigned, because there is no paid Apple or Windows signing certificate. That's why macOS and Windows warn about them; the checksums and provenance are how to confirm a download is genuine.

## How the app is meant to be run

Karaoke Queue is built for one venue's local network. Before running it, know that:

- Phones connect over plain HTTP on the venue Wi-Fi, or HTTPS with a self-signed certificate. Don't expose it to the internet.
- The DJ console and player are protected by a 4–8 digit PIN. Change the PIN if it has been shared, and use a Wi-Fi network you control.
- Singers' names and requests are kept in `data/queue.json` on the DJ's computer. Nothing is sent anywhere else.

The full risk assessment is in [docs/security.md](docs/security.md).
