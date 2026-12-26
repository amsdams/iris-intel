# Contributing

Start with the [project goal and definition of done](README.md), [roadmap](docs/ROADMAP.md),
[IITC porting doctrine](docs/iitc-iris/port-plan.md) and [architecture](docs/iitc-iris/architecture.md).
Use the Node 26 LTS version in `.nvmrc` and run `npm ci`. Commit the root lockfile when dependency resolution changes.

## Development

| Command                               | Purpose                                                               |
| ------------------------------------- | --------------------------------------------------------------------- |
| `npm run dev`                         | Build the unpacked extension and rebuild on changes to its inputs.   |
| `npm run dev:wb` / `npm run build:wb` | Serve/build the component workbench.                                  |
| `npm run build`                       | Build the active core and application workspaces.                     |
| `npm run lint` / `npm run typecheck`  | Workspace lint (including CSS) / types.                               |
| `npm run test -w packages/iitc-core`  | Example focused workspace check.                                      |
| `npm run clean`                       | Remove generated application output.                                  |

Load `apps/iitc-iris/dist` after the watcher reports a completed build. Reload the extension after each rebuild.
Stop the watcher before running another command that builds into the same output directory.

Keep appearance, message contracts, persisted keys and lifetimes stable unless the task explicitly changes them.
CI workflow edits must pin external actions to verified commit SHAs with version comments, avoid persisted checkout
credentials, isolate signing secrets from unsigned/PR calls and validate syntax/signing trigger paths.

## Testing

| Change             | Required verification                                                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documentation only | `git diff --check`; local paths/anchors and incoming links to retired files. No app tests/builds.                                                        |
| Application/core   | Focused tests and affected lint/type checks during editing; `npm run check` when the batch settles.                                                      |
| UI/map behavior    | Use `npm run test:browser:smoke:reuse` or focused cases during iteration. Run the full `npm run test:browser` suite on the combined batch before opening the PR. |
| Native host        | Appropriate debug/release Android check below; device checks for auth, permissions and WebView behavior.                                                 |

`npm run check` includes release/build/architecture gates, workspace lint/types/tests, browser-test/CSS lint and workbench build.
CI runs the full browser suite when the web app, core, browser tests, or shared build inputs change. Other application
builds run the browser smoke suite.
Run `git diff --check` before handoff. Use focused checks at each small checkpoint and run the applicable broad suites
once on the combined batch. After failures, rerun affected cases first. Repeat broad suites when shared changes or
unresolved concerns justify them. Do not write tests that only repeat markup/style constants.
See [browser testing](tests/browser/README.md) for fixture/assertion contracts.
Chrome fixtures do not prove live Intel, Firefox, native keyboard/auth, routing-app or device behavior. Use the
[friends checklist](docs/iitc-iris/friends-testing.md) for device acceptance; compilation alone is not acceptance.

## Packaging and local downloads

Build downloadable artifacts when requested for testing or a release handoff, not after each edit/review.

| Command                                         | Result                                                                                                           |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm run package` (`npm run release` alias)     | Build Chrome ZIP and Firefox XPI locally; does not publish.                                                      |
| `npm run package:firefox:review`                | Build an unsigned Firefox XPI and a matching source ZIP for Mozilla review from the working tree.                |
| `npm run android:check`                         | Native tests/lint and debug APK.                                                                                 |
| `npm run android:release`                       | Native release tests/lint and signed APK; signing setup required.                                                |
| `npm run android:bundle`                        | Native release tests/lint and signed Play AAB; does not submit it.                                               |
| `npm run serve` (`npm run android:serve` alias) | Existing ZIP/XPI/APK downloads on port 6969; prints a same-Wi-Fi URL, builds nothing. `PORT` overrides the port. |

Extension packages are under `apps/iitc-iris/builds/`. The Firefox review command adds its pair to that directory.
Standard packaging commands replace the directory.
Unpacked output is under `apps/iitc-iris/dist/`.
Android output paths, SDK/signing setup and update constraints are in [the Android guide](apps/android/README.md).
The standard browser and Android builds include both map engines. Use the isolated Android fixture for scripted
renderer verification that resets drawings or settings. [Map renderer test commands](docs/iitc-iris/plans/map-renderer-comparison.md#running-the-map-engine-tests)
Browser builds, extension packaging and Android asset preparation share outputs: run them sequentially.
After a successful build with unchanged production inputs, avoid rebuilding:

```sh
npm run test:browser:reuse -- tests/browser/portal-details.smoke.mjs
npm run package:reuse
IRIS_REUSE_WEB_BUILD=1 npm run android:check
```

Reuse verifies source/configuration/lockfile/environment and output fingerprints; stale or modified assets fail.
Test-only edits do not invalidate production assets. Refresh with `npm run build -w apps/iitc-iris` when needed.
Package/sign once after final validation. An artifact rebuild from validated, unchanged inputs needs freshness/archive
checks rather than another complete test round. Check the requested archive/APK exists and matches the intended version.

## Pull requests, versions, and releases

Start an agreed batch on one branch from current `main` and make one focused commit per change. Share a testable
checkpoint after each change and continue on the same branch. The tester can check individual commits or test the
combined branch in one go. Open one PR after the tester accepts the combined branch. Merge through the PR after the
applicable CI checks pass. Use this workflow for small fixes and repository maintenance too.

Record user-visible app changes under Unreleased as their PRs merge. Several PRs can ship through the rolling alpha
under the current app version. Each published build records its source commit, and Android also gets an increasing
build code.

When a batch warrants a new numbered alpha, bump the version once in a release PR before final testing. Use a patch
bump for a batch of fixes and a minor bump for a feature batch:

```sh
npm run version:bump -- X.Y.Z
```

The helper updates the root and app package versions, extension manifest, lockfile, and Android version base. It preserves
the Android alpha and source suffix. Move the release entries into a dated version section in the changelog in the same PR.
Compare APK codes with previously shared builds and record overrides in the Android guide. Label uncommitted builds
`-dirty`. Preserve the app ID, signing key, and increasing codes so updates retain data.

Pushes to `main` publish successful app builds. CI uploads and verifies the ZIP, XPI, signed APK, and Android update
metadata on a draft `iris-build-<commit>` release before making it public. Then it refreshes the stable download URLs
on the [rolling release](https://github.com/amsdams/iris-intel/releases/tag/latest), verifies their digests, and advances
the `latest` tag. Update checks use that tag to find the verified commit release. Reruns reuse an already published
commit release. The stable download URLs remain available for earlier installations.

Manual runs have a separate queue and produce unsigned test artifacts. Known docs-only changes run validation and
skip artifact and signing jobs. Permanent Firefox installation requires Mozilla signing. Build Play AABs locally using
the [Play readiness guide](docs/iitc-iris/plans/play-store-readiness.md).

### Sign a Firefox release

Generate credentials on [Mozilla's API credentials page](https://addons.mozilla.org/en-US/developers/addon/api/key/)
with an account that can manage IITC IRIS. In GitHub, store the JWT issuer as the Actions secret
`WEB_EXT_API_KEY` and the JWT secret as `WEB_EXT_API_SECRET`.

After a new version is on `main`, run **Actions → Sign Firefox release → Run workflow** with that version.
The workflow submits the XPI and matching sources to Mozilla for unlisted signing and uploads the signed XPI
as the `iitc-iris-firefox-signed` Actions artifact. Enable **publish** to also update
`iitc-iris-firefox-signed.xpi` on the explicit rolling `latest` release. The workflow checks GitHub's reported
digest before replacing the public download. The version must be newer than any signed XPI already under that name.
If the run times out waiting for review, check that version in Mozilla's Developer Hub and download the signed
file there when it is available. Each version can only be submitted once.

## Dependency maintenance

[Dependabot](.github/dependabot.yml) groups weekly npm/workspace and Android Gradle/wrapper updates, plus monthly
GitHub Actions updates, with one open routine PR per ecosystem and a seven-day release cooldown. Major upgrades
are manual, including security fixes that require a major; review alerts separately. npm security PRs have their own group
and bypass the cooldown/schedule when GitHub's dependency graph, Dependabot alerts and security updates are enabled.
Merge after review and existing PR checks; updates are not auto-merged. Keep action SHAs pinned, verify Gradle/AGP/JDK
compatibility and wrapper checksum, and refresh affected notices. Node/JDK major and Android SDK pins stay manual.
Gradle version PRs cover updates from the project files. The standalone
[Gradle submission workflow](.github/workflows/gradle-dependency-submission.yml) sends resolved dependencies to
GitHub for Dependabot alerts. Verify its results in the [release audit](docs/iitc-iris/release-audit.md).
Use `npm audit` / `npm audit --omit=dev` to distinguish tooling from shipped dependencies; avoid forced fixes/downgrades.

## Refreshing the website screenshots

Install Google Chrome, `curl` and the WebP encoder `cwebp`, then run from the repository root:

```sh
npm run screenshots
npm run screenshots -- --android emulator-5554
npm run screenshots -- --shot inventory --out /tmp/iris-screenshot-preview
```

The first command builds the browser app and refreshes its gallery. The second also builds, installs and captures the
debug APK on the specified emulator. Use a dedicated English-language emulator with no Intel account and a
1080 × 2160 display at 440 dpi. Find its serial with `adb devices`; set the display with
`adb -s emulator-5554 shell wm size 1080x2160` and `adb -s emulator-5554 shell wm density 440` if needed.
The emulator can stay offline because the script fetches public OpenFreeMap tiles on the host.
Pass `--apk /path/to/app-debug.apk` with `--android` to capture an existing debug build.

To capture the map comparison gallery, install the separate **IRIS Map Fixture** APK using the
[Map fixture device instructions](docs/iitc-iris/plans/map-renderer-comparison.md#running-the-map-engine-tests). Unlock the device and run
`npm run screenshots -- --android-map-fixture SERIAL`. The capture uses synthetic Intel responses and public map tiles,
resets layer and drawing preferences in the fixture profile, and crops to the fixture WebView. Pass `--out` to review
the images before updating the gallery.

Both hosts render the sample Intel responses in [the screenshot fixture](scripts/screenshot-fixture.mjs).
The Westerkerk photo is by [A,Ocram (CC0)](https://commons.wikimedia.org/wiki/File:Westerkerk_(Amsterdam).jpg).
Pass `--help` to list screen names, or repeat `--shot` to recapture a subset. Successful captures replace the matching
WebP files in [site/screenshots](site/screenshots/) unless you pass `--out`. Review the images and their captions and
alternative text in [the homepage](site/index.html) before committing or publishing.

## Documentation maintenance

Done belongs in CHANGELOG, active/future work in the roadmap, lasting rules in their owning guide. Replace stale
entries rather than append session diaries. Create a separate plan only for selected complex work; preserve its
remaining requirements and decisions before retiring it. Do not duplicate source-file inventories, test totals,
artifact hashes, temporary log paths or local download addresses. Keep evidence in reports/CI/review records and
preserve unrelated edits and ignored personal captures. Privacy/attribution and operational compatibility constraints
remain maintained documents even when they overlap product descriptions.
