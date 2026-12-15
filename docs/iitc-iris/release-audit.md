# Release audit

This audit covers the friends-alpha release from `f66e88d`, inspected on 2026-12-11. The [rolling release](https://github.com/amsdams/iris-intel/releases/tag/latest) can move to a newer commit. [Release CI](https://github.com/amsdams/iris-intel/actions?query=branch%3Amain) reported success for the audited build.

The original build exposed a mismatch between the rolling tag and the binary source. The first publish after the
workflow fix put the release notes, rolling tag and GitHub-generated source ZIP on `78c2aad`. The downloaded APK for
that build matches the pinned certificate and its update metadata, including version code `1963`.

| Area | Evidence | Remaining acceptance |
| --- | --- | --- |
| Android APK and updates | Downloaded the APK and update metadata from the live release. Their SHA-256 digests match GitHub's asset list. `apksigner` verified one signer with the pinned certificate. The APK and metadata agree on `io.github.amsdams.iris`, code `1960`, and name `0.6.1-alpha+f66e88d`. The code exceeds the previous documented local test floor of `1906`. The maintainer confirmed the signing key is backed up. | Check **App → Check for updates** from build `1978` when the next signed APK ships. The signing-key restore test is deferred. |
| Android permissions and handoffs | The APK declares internet and foreground coarse/fine location. It supports API 26 and targets API 36. The checked-in navigation and location policies passed their Java tests. Browser fixtures exercised portal directions and the Android `geo:` link. On an Android 17 phone, the maintainer confirmed the map stayed usable after denying location, Locate worked after granting approximate access, and portal directions opened in a map app with IRIS still usable on return. | Recovery when no app handles a map link is deferred. [Maintainer device checks](../../apps/android/README.md#maintainer-device-checks) |
| Browser distribution | Both archives match their published digests and contain extension version `0.6.1`. The main JS and CSS bundles match the APK byte-for-byte. Chrome uses the documented unpacked route. The Firefox XPI is unsigned and its manifest has no `update_url`. | A permanent Firefox install needs Mozilla signing. Choose AMO-listed updates or self-distribution with a stable HTTPS manifest and increasing versions. For a new submission, review Firefox consent requirements against Intel, tile, geolocation and address lookup requests, then verify an install and update in stable Firefox. [Self-distribution](https://extensionworkshop.com/documentation/publish/self-distribution/) · [Firefox data consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/) |
| Settings backup | The published browser build restored JSON after both a normal reload and clearing browser storage. Verified menu pins, the Fields layer, theme and text size. The maintainer accepted the workflow based on prior hands-on testing and the automated coverage review. The backup contains menu pins, layers, highlighter and appearance. Saved places, COMM watchlists, drawings and accounts have separate storage. | Complete. |
| Dependencies | `npm audit --omit=dev` reported zero findings. Full `npm audit` reported five moderate package entries tracing to three advisories in `css-what` through the dev-only Preact preset/prerender chain. GitHub's export after the standalone Gradle submission contained 147 Maven packages, including JUnit, Hamcrest and Android Gradle Plugin (AGP) 9.5.3. | Recheck the submitted dependency graph on the next stable AGP upgrade and verify which security constraints can be removed. [Gradle support in Dependabot](https://docs.github.com/en/code-security/reference/supply-chain-security/supported-ecosystems-and-repositories#gradle) · [CSS advisory 1](https://github.com/advisories/GHSA-4x64-245j-54h4) · [CSS advisory 2](https://github.com/advisories/GHSA-2xp8-p559-r942) · [CSS advisory 3](https://github.com/advisories/GHSA-9j36-46c5-8qff) |

Local evidence includes 22 Android JavaScript and release checks, 33 Java policy and update tests, workflow lint, and
10 Chromium fixture tests against the downloaded release bundle. Device acceptance remains open.

On 2026-12-12, ADB verified that an Android 17 phone had `io.github.amsdams.iris` version `0.6.1-alpha+96f402c`
(code `1978`). The installed APK's SHA-256 matched the rolling release, and Android recorded an October 30 first
install and December 11 update. The maintainer confirmed the session and settings survived the in-place update.
[Rolling release](https://github.com/amsdams/iris-intel/releases/tag/latest)

On that phone, the maintainer confirmed that the Search keyboard action key showed a magnifying glass, the Passcode
key showed an Enter arrow, and both keys submitted their fields.

An [OSV](https://osv.dev/) scan of the resolved Maven snapshot on 2026-12-11 matched nine advisories across eight
packages, all indirect dependencies of AGP 9.5.3. Track them through AGP updates. The separate
[Gradle 9.9.4 patch](https://docs.gradle.org/9.9.4/release-notes.html) updates the wrapper distribution and addresses
findings in Gradle itself.

The follow-up fixes removed the unused prerender dependency chain and added security constraints to the Android build
tooling. The Gradle dependency submission succeeded on `main` at `96f402c` after PR #31 merged. The maintainer reported
zero open Dependabot alerts after all ten tracked alerts were resolved manually. [Prerender removal](https://github.com/amsdams/iris-intel/pull/28) · [Final security PR](https://github.com/amsdams/iris-intel/pull/31) · [Successful submission run](https://github.com/amsdams/iris-intel/actions/runs/48878657157)
