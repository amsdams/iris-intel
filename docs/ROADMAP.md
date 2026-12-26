# Project state and roadmap

**State:** friends alpha, 0.7.1 on main. The independent map backend work is in preparation for 0.8.0.
`main` includes linked portal previews, local drawing actions in Portal Details, and Portal insights badges and filters.
The changelog records the merged feature batches. Firefox Nightly feedback covered the watchlist and Machina display.
Successful app builds from `main` publish to the rolling [latest release](https://github.com/amsdams/iris-intel/releases/tag/latest).
Done/release history lives in [CHANGELOG](../CHANGELOG.md); goals and completion criteria live in [README](../README.md).

The [release audit](iitc-iris/release-audit.md) verified the published APK, update metadata and browser archives
and exercised settings backup restoration. It also records the successful Gradle dependency submission and alert
resolution. The maintainer accepted Search and Passcode keyboard actions on Android, small-screen menus, settings
backup, live COMM, and session recovery based on hands-on testing and the automated coverage review.

## Next

- **MapLibre acceptance.** The standard builds have a saved opt-in MapLibre setting, with Leaflet as the default
  and recovery path. Check live Locate permission, long sessions and dense vector basemaps before revisiting the default.
  [Map renderer comparison](iitc-iris/plans/map-renderer-comparison.md#comparison-results)

Collect feedback from other users before expanding portal analysis or standardizing tool switches across Customize.
Keep major Preact/Vite/Vitest/TypeScript/Stylelint upgrades separate, including peer ranges and Leaflet's private
canvas seam.

## Later

- **Codebase maintainability.** Apply the Draw Tools bridge pattern to other commands when a change benefits from
  stricter payload checks. Give shared workflows clear feature owners as they change and cover the affected behavior
  with focused regression tests. [Architecture and invariants](iitc-iris/architecture.md)

- **Automate Android security pin cleanup after the next stable Android Gradle Plugin (AGP) release.** On AGP
  upgrade PRs, including Dependabot PRs, resolve the AGP build-script and Android Lint classpaths in a temporary
  checkout with each security override removed in turn. Report which overrides can be removed and generate a cleanup
  patch for the same PR when every affected classpath resolves a patched version or drops the affected dependency.
  Use the existing Android checks to validate the cleanup. Start with HttpClient, which resolved to 4.5.14 for AGP
  while Lint still resolved 4.5.6 through HttpMime.
  Confirm the patched dependency graph after the change lands on `main`. [Dependency submission workflow](../.github/workflows/gradle-dependency-submission.yml)

- **Android release checks.** Check the update prompt from build `1978` when the next signed APK ships. The signing
  key is backed up and the restore test is deferred. [Release audit](iitc-iris/release-audit.md)
- **Browser distribution.** The Firefox signing and update decision is deferred.

Keep the current feature set focused. Defer Draw Tools parity, mission planning and additional map analysis until
user feedback identifies a concrete need. Prioritize making existing tools easier to find and use on small screens.

Revisit accepted workflows when a relevant change or a reproducible problem justifies it.

| Area | Remaining options / constraints |
| --- | --- |
| Test gaps | Expand CI browser coverage when needed. Add visual baselines and workbench compositions for concrete gaps. |
| Tracker | Nearby marker overlaps and player-level inference remain optional. |
| Missions | Personal completion/waypoint checklist, distance-to-start, uniques/history and consistent First/waypoint focus. |
| Draw Tools | Polygon/circle UI, edit events/handles, Snap import cleanup, palette/options, stock `pls` and dependent APIs. |
| COMM | Consider grouped events if testers identify a need. |
| Map / planning | Distance, minimap/scale/zoom controls, privacy/KML, richer search/context actions, and tidy/fly/done workflows. If testers want multi-stop planning, consider a reorderable list of selected portals that builds on the existing directions handoff. [Portal Route](https://github.com/mdiehn/iitc-plugin-portal-route) |
| Analysis / styles | Additional columns/export and high-level, ornament, ownership/weakness, inactive/moved, bookmark/uniques highlighters. |
| Extensibility | Public plugin/hooks/toolbox/layer/highlighter/Leaflet.draw APIs only for a concrete consumer; compare core/plugins and guard consequential bridge payloads. |

## Evidence and regression watch

- The [picomatch advisory](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) was withdrawn. The separate minimatch override
  still covers an older transitive consumer. Current npm advisory evidence is in the [release audit](iitc-iris/release-audit.md).
- Inventory: observe valid-empty/C.O.R.E./cross-device availability without inventing shared quota or cooldown rules.
- Map: investigate concrete cache/retry/overlap/idle mismatches using the [comparison runbook](../tests/browser/README.md#live-iitc-comparison).
  Live stale fallback after retry exhaustion and resonator compass orientation lack separate live acceptance.
- Events: obtain sanitized non-empty artifact/shard samples; fixtures do not establish live event parity.
- Performance: check dense key/image overlays on device; measure bridge copies, analysis publication, marker replacement,
  drawings/crossings and tracker traces before optimizing. Faction subgroup nesting previously worsened paint timing.
- Portal labels on dense maps. Compare pan-to-label timing and label placement on the same viewport before changing
  IRIS's existing canvas and collision lookup. [IITC-CE #1015](https://github.com/IITC-CE/ingress-intel-total-conversion/pull/1015)
- Coverage/accessibility: tracker zoom-9 override and COMM coverage feedback remain deferred. Check focus, contrast,
  long content, gestures/reduced motion and Firefox native controls opportunistically; UI polish is not exhaustive acceptance.
- Cache policy audit, if selected: keys, TTLs, invalidation, persistence and stale policy across feature owners.

## Blocked / paused

Play expansion is paused by user request; an internal Play install passed user smoke. Resume only when selected,
using the [distribution checklist](iitc-iris/plans/play-store-readiness.md): supported auth, permission/access,
app-signing compatibility, privacy/deletion declarations and actual account testing requirements remain unresolved.
Saved passwords, CI AAB delivery and Play-specific update help remain open. Background monitoring/notifications and
native file import/export need separate scope; no production backend is assumed.

## History

Retired plans and feature notes are recoverable at `38520c7`, e.g.
`git show 38520c7:docs/iitc-iris/plans/index.md`. Earlier IRIS/Mini-IRIS code is available at the last pre-removal commit
`aae62a6e896ab30aa4608562af05d4e16b0614bb`. Ignored local captures are outside the maintained document set.
