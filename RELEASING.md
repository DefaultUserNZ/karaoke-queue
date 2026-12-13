# Changing and releasing Karaoke Queue

How changes get from an idea to the DJ's computer. Each step leaves a record on GitHub: the pull request, its test results, the tag and the release.

## 1. Make a change

1. Branch from `main`: `git switch -c short-description`
2. Make the change. Add or update tests in `test/` for what it does.
3. Run the tests: `npm test`
4. If the change affects a risk in [docs/security.md](docs/security.md), update that table in the same change.
5. Push the branch and open a pull request. Say what changed and how you checked it.
6. CI runs the tests on Linux and Windows and checks the Docker image. `main` only accepts the pull request once those pass.
7. Read the pull request's changes once more, then merge it. That merge is the approval.

Dependabot's update pull requests go through the same steps.

## 2. Release a version

1. In a pull request, set the new version in `package.json` and `package-lock.json` (`npm version 1.2.3 --no-git-tag-version`). Merge it as above.
2. Tag the merged commit and push the tag:
   ```bash
   git switch main && git pull
   git tag v1.2.3 && git push origin v1.2.3
   ```
3. The **Release** workflow checks the tag matches `package.json` and runs the tests. It then builds the Mac, Windows and Docker files on GitHub's machines and creates a **draft** release with `SHA256SUMS.txt` and signed build provenance. It takes about 15 minutes.
4. Open the draft under Releases. Write the notes above the line it marks, describing what changed for DJs and singers.
5. Check by hand before publishing:
   - Download the Apple Silicon DMG and install it. Open the DJ console, load a song at volume 0, and check the player screen shows the lyrics.
   - Scan the join QR code with a phone, request a song, and check the ticket and alerts.
   - Compare the download with `SHA256SUMS.txt` (`shasum -a 256 <file>`).
6. Press **Publish release**. It becomes the latest release, so the README and website download links point to it.
7. Update the version line on the SoundBitch website (see section 4).

If a check fails, delete the draft and the tag (`git push --delete origin v1.2.3`), fix the problem in a new pull request and start again.

## 3. Install on the DJ's Mac

1. On the DJ console, make sure the queue is empty, then quit Karaoke Queue.
2. Move the old **Karaoke Queue** from Applications to the Trash.
3. Open the new DMG and drag **Karaoke Queue** into Applications.
4. Open it. If the song-naming rules changed, it rescans the songs by itself the first time.

## 4. The SoundBitch website

The website (soundbitch.nz) is its own repository. Changes go through a pull request there in the same way, and merging to `main` deploys to Cloudflare Pages automatically. Each deployment shows which commit it came from.

## 5. Back up the song drive

The app can't replace lost songs.

- Keep a second copy of the song drive on another drive, stored somewhere other than where the DJ gear lives.
- Update the copy whenever songs are added: `rsync -a --delete "/Volumes/Orico 256GB/" "/Volumes/<backup drive>/"`. Check the drive names first, because `--delete` removes files from the backup that aren't on the source.
- Every few months, play a few songs straight from the backup drive to check it works.
