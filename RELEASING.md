# Changing and releasing Karaoke Queue

The step-by-step procedure behind the [secure development and change policy](compliance/policies/03-secure-development-and-change-policy.md) (ISO 27001 5.37, 8.32 / SOC 2 CC8.1). Each step leaves a record on GitHub: the pull request, its checks, the tag and the release.

## 1. Make a change

1. Branch from `main`: `git switch -c short-description`
2. Make the change. Add or update tests in `test/` for what it does, then run them: `npm test`
3. If the change adds attack surface, update the [risk register](compliance/registers/risk-register.md) in the same change.
4. Push the branch and open a pull request. Fill in the template's security checklist.
5. Wait for the required checks: Tests (Linux and Windows), Docker image starts, CodeQL, secrets, dependency review and compliance check. `main` won't accept the pull request until they pass.
6. Read the whole diff, including any code an AI assistant wrote, then merge. The merge is the approval.

Dependabot's update pull requests go through the same steps.

## 2. Release a version

1. In a pull request, set the version: `npm version 1.2.3 --no-git-tag-version`. Merge it as above.
2. Tag the merged commit and push the tag:
   ```bash
   git switch main && git pull
   git tag v1.2.3 && git push origin v1.2.3
   ```
3. The **Build desktop apps** workflow runs the tests and builds the Mac, Windows and Docker files on clean GitHub runners. It fails if the Apple Silicon app contains Intel code. It then creates a **draft** release with `SHA256SUMS.txt` and signed build provenance.
4. Open the draft under Releases and replace "Release notes to follow." with what changed for DJs and singers.
5. Check the draft before publishing:
   - Install the Apple Silicon DMG. Open the DJ console, load a song **at volume 0**, and check the player screen shows the lyrics.
   - Scan the join QR code with a phone, request a song, decline it from the console, and check the phone shows it as declined.
   - Check the download matches: `shasum -a 256 Karaoke-Queue-mac-arm64.dmg` against `SHA256SUMS.txt`, or `gh attestation verify Karaoke-Queue-mac-arm64.dmg -R DefaultUserNZ/karaoke-queue`.
   - Add an evidence log row: date, version, and that these checks passed. Don't publish without it. If you skip a check, record it in the [corrective actions register](compliance/registers/corrective-actions.md).
6. Press **Publish release**. That's the release approval. It becomes the latest release, so the README and website download links point to it.
7. Add a row to the [evidence log](compliance/evidence/evidence-log.md) if the release changed a security control.

If a check fails: delete the draft and the tag (`git push --delete origin v1.2.3`), fix it in a new pull request, and start again.

## 3. Install on the DJ's Mac

1. On the DJ console, check the queue is empty, then quit Karaoke Queue.
2. Move the old **Karaoke Queue** from Applications to the Trash.
3. Open the new DMG and drag **Karaoke Queue** into Applications, then open it. If the song-naming rules changed, it rescans the songs by itself the first time.

## 4. Update the SoundBitch website

The Karaoke Queue page on soundbitch.nz shows the current version. The site lives in [DefaultUserNZ/soundbitch-site](https://github.com/DefaultUserNZ/soundbitch-site), and every merge to its `main` deploys automatically.

1. In soundbitch-site, branch from `main` and change the "Current version" line in `karaoke/index.html`.
2. Open a pull request. The **Site check** (broken links, nothing private) must pass.
3. Merge. The **Deploy** workflow publishes to Cloudflare Pages, then fails unless soundbitch.nz is serving that commit. Check its run is green.

The deploy uses the Cloudflare API token `soundbitch-site deploy` (Cloudflare Pages: Edit, this account only), stored as the `CLOUDFLARE_API_TOKEN` secret in the repository's `production` environment. It expires on 13 December 2027: before then, roll it in Cloudflare and store the new value with `gh secret set CLOUDFLARE_API_TOKEN --env production -R DefaultUserNZ/soundbitch-site`.

## 5. Back up the song drive

Keep a second copy of the song library drive, as set out in the [backup policy](compliance/policies/06-business-continuity-and-backup.md):

```bash
rsync -a "/Volumes/<song drive>/" "/Volumes/<backup drive>/"
```

Check both drive names before running it. Each quarter, play a few songs straight from the backup drive.

## 6. Mac App Store build (not live yet)

The Mac App Store version runs in Apple's App Sandbox. In that build (`process.mas`) the app:

- reads only the song folders the DJ picks with **Add folder**, and remembers each one as a security-scoped bookmark in `folder-access.json` next to its data folder;
- offers only the **System default app** for opening songs: VLC and "Other app…" are hidden;
- limits the web folder browser (DJ console on another device) to folders already added.

The DMG and Windows builds are unchanged.

Before the first build, once per Mac:

1. In the Apple Developer site, register the macOS App ID `app.karaokequeue.desktop`. Its app group (`4QMC7Z2TYN.app.karaokequeue.desktop`, in `build/entitlements.mas.plist`) starts with the Team ID, so it needs no registering.
2. Create **Apple Distribution** and **Mac Installer Distribution** certificates and install them in the login keychain.
3. Create a **Mac App Store** provisioning profile for the App ID and save it as `build/embedded.provisionprofile`. For local testing, also make a **macOS App Development** profile, saved as `build/development.provisionprofile` (both are git-ignored).

Then:

- `npm run dist:mas-dev` builds a sandboxed copy you can open on this Mac to test the folder access and the phones.
- `npm run dist:mas` builds the signed Apple Silicon `.pkg` in `dist/mas-arm64/` to upload with Apple's Transporter app.
- The Mac App Store gets the Apple Silicon build only. Intel Macs keep using `Karaoke-Queue-mac-x64.dmg` from the GitHub release, since the next macOS release drops Intel support.
