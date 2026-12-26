# IRIS — Ingress Intel map for Android and browsers

IRIS (Ingress Reconnaissance & Intelligence System) is an independent, open-source Ingress Intel map for Android,
Chrome and Firefox. It integrates Intel and planning tools into one interface designed for small screens.
It is based on IITC-CE, with an independent mobile interface.
It is a friends alpha, unaffiliated with Niantic. Arbitrary IITC plugin compatibility, a native iOS app and broad
Play distribution are outside the current scope. Android sign-in uses an experimental WebView workaround.

## Download and try

| Platform | Download | Install |
| --- | --- | --- |
| Android 8.0+ | [Download signed Android APK](https://github.com/amsdams/iris-intel/releases/download/latest/iitc-iris-android.apk) | Open the APK on your device. See the [Android installation guide](docs/iitc-iris/friends-testing.md). |
| Chrome / Chromium | [Download Chrome ZIP](https://github.com/amsdams/iris-intel/releases/download/latest/iitc-iris-chrome.zip) | Extract the ZIP. In Extensions, enable Developer mode and choose Load unpacked, then select the folder containing `manifest.json`. |
| Desktop Firefox 140+ | [Install for Firefox](https://github.com/amsdams/iris-intel/releases/download/latest/iitc-iris-firefox-signed.xpi) | Open the Mozilla-signed XPI in Firefox and confirm the install prompt. |

[View rolling release notes](https://github.com/amsdams/iris-intel/releases/tag/latest)

Open `https://intel.ingress.com/` after loading the extension.
Open **System → About → Check for updates** to check your Android or browser build against the rolling release.

## Ingress Intel and planning tools

IRIS provides Portal Details, directions and sharing, missions, inventory, regional scores, COMM, Player Tracker, Draw Tools
and viewport analysis. UI theme and text size are independent of the basemap.

- Start with **Leaflet Canvas** or switch to **MapLibre GL** under **System → Customize → Map engine** for 3D buildings,
  tilt and rotation. IRIS remembers the engine and basemap. Choose OpenStreetMap, OpenFreeMap Bright, Topo, Transit Light,
  Transit Dark or Explore under **System → Appearance** in either engine.
- In **Agent → Inventory**, search loaded portal keys, sort by distance from the map center, and see loose and capsule counts.
- In **Map → Controls → Saved places**, save named views and bookmark selected portals on this device.
- In **Map → Layers → Portal insights**, show badges for loaded links, anchored fields, or estimated AP, and filter
  portals by those metrics, faction, health, and missing resonators. Attack + capture AP on a friendly portal
  estimates what an opponent could earn.
- In **Portal Details**, preview live links in **Linked portals** and edit or remove matching saved drawings in
  **Draw Tools**. Enable the drawing tools under **System → Customize → Optional tools** and control their map visibility under
  **Map → Layers → Detail overlays**.
- In **COMM → Filters → Watched agents**, mark chat and activity rows in the current view. Use **Map → Layers → Detail overlays → Track players** to pause player tracking while keeping COMM available.

### Screenshots

<img src="site/screenshots/android-map.webp" alt="IRIS on Android showing portals, links, and control fields on a dark map" width="260" height="520">

[See the Android and browser screenshot galleries](https://amsdams.github.io/iris-intel/#android-screenshots-heading).
[See the MapLibre comparison screenshots](https://amsdams.github.io/iris-intel/#maplibre-screenshots-heading).
The screenshots use sample Intel data.

[Project website](https://amsdams.github.io/iris-intel/) · [Privacy policy](https://amsdams.github.io/iris-intel/privacy/) ·
[Feedback](https://github.com/amsdams/iris-intel/issues) · [Support/privacy email](mailto:1sos.2play@gmail.com)

## Project setup

Use Node 26 LTS (`nvm install` and `nvm use`) and npm. Reference checkouts are optional and must not be required for builds or normal tests.

```sh
npm ci
npm run dev
```

Load `apps/iitc-iris/dist` using Chrome's Load unpacked or Firefox's temporary add-on loader (`manifest.json`).
Reload the extension after the watcher reports a completed build. See [Contributing](CONTRIBUTING.md#development) for
one-off builds and the component workbench.
Android builds use JDK 25 and the SDK described in the Android guide below.

[Renderer testing and comparison](docs/iitc-iris/plans/map-renderer-comparison.md) covers both engines and the Android fixture.

| Location | Responsibility |
| --- | --- |
| `apps/iitc-iris/` | TypeScript/Preact UI, browser integration and map runtimes. |
| `packages/iitc-core/` | UI-independent parsing, geometry, request/cache planning and domain logic. |
| `apps/android/` | Existing experimental WebView host; outside npm workspaces. |
| `scripts/` | Build, release and Android tooling. |
| `reference/` | Optional, ignored IITC-CE core/plugin comparison checkout. |

## Definition of done

- Agreed acceptance criteria are met; essential actions remain usable on small screens.
- Relevant changes follow the [IITC porting doctrine](docs/iitc-iris/port-plan.md), including core/plugin comparison
  and explicit documentation of improvements or deviations with their reason and validation method.
- Applicable checks pass under [the contributor procedure](CONTRIBUTING.md#testing); live/device claims have matching evidence.
- User-visible changes enter the changelog; affected documentation is updated without duplicating status or code.
- Requested artifacts come from validated inputs. User acceptance precedes merging or publishing.

## Project documents

| Document | Owns |
| --- | --- |
| [Roadmap](docs/ROADMAP.md) | Current state, in progress, next, later and blocked work. |
| [Changelog](CHANGELOG.md) | Done: versions, dates and notable changes. |
| [Contributor guide](CONTRIBUTING.md) | Development, testing, packaging and release procedures. |
| [IITC porting doctrine](docs/iitc-iris/port-plan.md) | Behavioral reference, comparison rules and intentional deviations. |
| [Architecture](docs/iitc-iris/architecture.md) | Package boundaries, ownership, lifetimes and UI contracts. |
| [Browser testing](tests/browser/README.md) | Fixtures, probes and live comparison. |
| [Android development](apps/android/README.md) | SDK, signing, identity and native security boundaries. |
| [Friends testing](docs/iitc-iris/friends-testing.md) | Installation, updates, recovery, device checks and data use. |
| [Menu proposal](docs/iitc-iris/plans/optional-features-plan.md) / [Play checklist](docs/iitc-iris/plans/play-store-readiness.md) | Deferred requirements and distribution blockers. |
| [Payload samples](docs/iitc-iris/fixtures/README.md) | Sanitized reference captures. |

[SKILL.md](SKILL.md) is the agent entry point. Keep each topic in its owning document; code/tests describe
implementation and verified behavior. Earlier applications and retired documentation remain in Git history.

## Attribution

[GPL-3.0](LICENSE). See [Credits](CREDITS.md) and [bundled notices](apps/iitc-iris/assets/licenses/) for IITC,
plugin authors, Leaflet and other sources. Preserve visible About credits and offline notices in both hosts.
