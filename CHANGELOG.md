# Changelog

Notable changes, newest first. App changes use versions; website and maintenance work use dated entries.
Unreleased tracks changes for the next numbered alpha. The rolling
[latest release](https://github.com/amsdams/iris-intel/releases/tag/latest) can already include some of those changes.
Earlier prototype entries record development/testing milestones; 0.5.0 aligns Android and browser versions.

## Unreleased

## 0.8.0 — 2026-12-26

- Switch between Leaflet Canvas and MapLibre GL under System → Customize → Map engine in the standard builds.
  Leaflet starts by default. IRIS remembers the chosen renderer and basemap and carries over the viewport, selected
  portal and drawings when switching engines.
- Use MapLibre's 3D buildings, tilt and rotation, or choose Bright, Topo, Transit Light, Transit Dark and Explore
  basemaps under System → Appearance in either engine.
- Move the menu and panels to either side of wide screens under System → Appearance.
- Show visited and captured portals together, or show both visit and capture targets, under Map → Layers → Portal highlighter.
  Each combined mode includes a color legend.
- Match IITC's capture, visit, and scout history highlighters when a map tile omits history. Portal Details can
  refine the highlight after selection.

## 0.7.1 — 2026-12-18

- Install the Mozilla-signed extension directly in desktop Firefox 140 or later. The README, project site,
  and release notes link to the signed download.
- Keep feedback from the newest Jump submission visible for its full duration.

## 0.7.0 — 2026-12-18

- Find direct Android and Chrome downloads in the README, project site, and release notes.
- Check for Android or browser extension updates in System → About and see the installed version.
- Scan linked portals, local drawings and external map links in Portal Details tables. Rename saved markers,
  change drawn link colors, or delete drawings from the selected portal.
- Read portal statistics and facts as labeled values. The main summary shows AP and hack estimates, while
  Advanced statistics lists individual AP sources.
- Give Portal Details sections shared headings and spacing. Portal activity now uses expandable rows with dividers.
- Show Mods and Resonators before collapsible Details, with Linked portals below Advanced statistics.
- Enable Drawn links, Drawn markers, Portal counts, Portals list, and Viewport scores under System → Customize → Optional tools.
  Pin all five under Pin optional shortcuts → Map. Links and Markers start pinned and appear in Portal Details when
  drawings match the selected portal. Layers → Detail overlays keeps a separate map visibility preference.
- Preview a linked portal's live link without leaving the current portal selected, and briefly reveal a hidden
  drawing from its Portal Details row.
- Show the starting portal by name while drawing a link and require a different destination. Tap a portal's AP
  value in Portals List for the breakdown and see both AP estimates on friendly Portal Details.
- Try link, anchored field, and AP badges and portal filters under Map → Layers → Portal insights. Choose friendly
  deploy AP for open resonator slots or estimate attack and capture AP for either faction and Machina. Portal
  labels and filters have separate control groups below Detail overlays. Portal faction applies to portal markers, badges and
  thresholds. Insights use loaded map data and reset when IRIS reloads.
- Include the Machina reclaim bonus in Portal Details and Portals List AP estimates.
- Show Search and Go on phone keyboards for Search and Passcode.
- Pin shortcuts in any secondary menu through System → Customize. Unpinned shortcuts appear under More tools,
  which stays visible while the shortcut row scrolls. Existing hidden-panel preferences carry over.
- Cancel interrupted passcode and address requests so their panels can be used again without stale results.
- Cancel interrupted Missions requests when leaving the panel so reopening starts a fresh request.
- Use Node 26 LTS for local development and CI builds.
- Update the Android build toolchain to JDK 25 LTS and Android Gradle Plugin 9.5.2, and compile the Android app at Java 21.
- Search all loaded portal keys in Inventory and jump to the matching portals.
- Sort Inventory keys by distance from the map center and see loose and capsule quantities for each portal.
- Save named map views and bookmark selected portals under Map → Controls → Saved places.
- Pause player tracking under Map → Layers → Detail overlays while keeping faction settings and previously collected activity.
- Highlight loaded COMM messages from agents on a local watchlist and show the match count for the current view.
- Render the Machina nickname in red on neutral-tagged COMM system broadcasts, including link events.
- Pause automatic COMM polling during Intel authentication recovery and resume on the open channel afterward.
- Keep the selected and saved COMM tab when a delayed scroll requests history for the previous tab.
- Apply Compact or Planning pin presets and copy or restore a local settings backup in System → Customize.

## 2026-12-18 — Development maintenance

- Build both browser bundles and copy extension assets in development watch mode. Run the full browser suite in CI
  when web code or its shared build and test inputs change.
- Run manual builds separately from releases and build unsigned APKs for those runs. Verify release assets before
  publishing each build and use the verified build's download page for update checks.
- Sign numbered Firefox releases through a manual GitHub Actions workflow. It can update the public signed XPI
  after verifying the package and its upload digest.
- Wait for GitHub to expose release metadata and Pages artifacts, give Pages retries unique artifact names,
  and retry Android builds when Maven Central rate-limits dependency resolution.
- Validate Draw Tools bridge commands and keep portal drawing actions in the drawing workflow. Let the page runtime
  own map auth recovery while Diagnostics reports the current state.

## 2026-12-10 — CI and dependency maintenance

- Protected `main` with required PRs and GitHub Actions checks for validation, the extension build, and the unsigned Android build.
- Updated the Gradle wrapper to 9.9.3 and MapLibre GL to 6.20.0. The grouped npm update also includes Playwright, ESLint, `@types/chrome`, and `globals`.

## 2026-12-09 — Website and maintenance

- Published matching Android and mobile-browser screenshot galleries, added README previews, and added the `npm run screenshots` refresh command.
- Retired tagged-release automation. Successful app builds from `main` publish to the rolling alpha release, and version bumps are batched in release PRs.
- Updated development dependencies, including `cross-spawn` and the `minimatch` override for security fixes.

## 0.6.1 — 2026-11-21

- Keep headers above scrolling content in map tools, Diagnostics and the portal image preview.
  Use the panel background behind shared headers, align scrollbar spacing in portal details, and remove repeated titles.
- Fit focus rings inside field borders and use shared styling for compact filters and marker labels.
- Add a **Search address** button for online lookup, show a single clear button inside the Search field,
  and label the footer action **Clear search**.
- Split COMM and map-tile logic into smaller modules and separate browser and Android runtime responsibilities.

## 2026-11-18 — Dependency and Android maintenance

- Updated compatible Playwright, ESLint, typescript-eslint and MapLibre dependencies, including MapLibre's new dependency notice.
- Updated the Android Gradle wrapper to 8.14.7 for upstream security fixes, retaining AGP 8.13.2 and JDK 21.
- Added grouped Dependabot updates for npm workspaces, Android Gradle/wrapper and pinned GitHub Actions; major upgrades remain manual.
- Renamed the Android project folder to `apps/android` and kept CI support for older release tags.

## 2026-11-14 — Website and maintenance

- Clarified the homepage and README: integrated planning tools, a current Android download under 1 MB, and explicit alpha, plugin and iOS limits.
- Standardized the public description as “IRIS — Ingress Intel map for Android and browsers,” with IITC origins explained in the body text and credits.
- Published the [project homepage](https://amsdams.github.io/iris-intel/) with download, installation and privacy links; added GitHub discovery topics.
- Organized browser tests by behavior with shared strict request/error fixtures and navigation helpers; added quick smoke checks and browser-test linting while retaining regression coverage.
- CI now runs browser smoke before packaging, reuses verified web assets and caches Gradle dependencies; documentation/site-only changes skip app builds and signing without overlooking earlier unbuilt changes.
- Consolidated project goals, definition of done, roadmap and contributor procedures; retired redundant plans and feature inventories.
- Preserved IITC-CE core and relevant plugins as the behavioral reference, with explicit reasons and validation for intentional deviations.

## 0.6.0 — 2026-11-14

Published friends alpha; Android version base: `0.6.0-alpha`.

- More room in panels: request timings and technical metadata are grouped under System → Diagnostics → Panel details.
- Compact panel headers, an always-visible COMM summary, consistent scrollbars and simpler scrolling.
- Clearer Inventory totals/selected keys, mission source selection and list priorities; quieter surfaces and better long-name wrapping.
- Keyboard/safe-area-aware panels, a larger-text preference and clearer section headings.
- Compact Layers controls, focused Profile progress and meaningful initial/reward states.
- Data freshness/cache labels, feedback beside portal copy actions, and improved image-preview focus/closing behavior.

## 2026-11-13 — CI portability

- Fixed clean-checkout GitHub builds by replacing portal-statistics tests that required the ignored local IITC reference checkout with self-contained regression cases. IITC remains the behavioral reference.

## 0.5.0 — 2026-11-13

Published alpha, now superseded; Android version base: `0.5.0-alpha`.

- Clearer phone navigation, grouped Analysis/Draw tools, scroll hints and expandable panels.
- Portal Zoom, Navigate and Share actions; compact owner/health/resonator/key summary and cleaner statistics.
- Portal locations in Google Maps, Bing and OpenStreetMap, explicit OSM directions, and Android maps-app handoff.
- Ingress Prime links and local QR sharing; portal access/link-range circles and richer AP, energy and hack statistics.
- Full regional scoreboard with checkpoint history, charts and projections; global scores and ranked agents up front.
- Cancelled Scores requests recover on reopen; late failures cannot replace newer score or portal-detail results.
- More space for COMM, clearer active filters and errors, with technical information at the bottom.
- Consistent header spacing, readable touch controls and softer dark headers; fixes for Back/menu behavior and portal reading-position restoration.
- Updated compatible dependencies and addressed development-tool advisories; expanded browser and Android regression coverage.

## 0.4.1-alpha — 2026-10-21 to 2026-11-06

- Manual Android update checks and a direct link to the latest release.
- Portal-linked COMM activity, search/filtering of loaded messages and saved COMM views.
- Fresher map and player activity, improved search navigation, smoother labels and more reliable map recovery.
- Corrected Machina agent-name colors in COMM, including messages tagged neutral.
- Safer map replacement and late artifact responses, with clearer runtime ownership and more resilient local preference storage.
- Optional panel visibility settings and expanded About/credits information.
- Permanent Android app identity introduced on October 29; older prototype installations became a separate app.

## 0.4.0-alpha — 2026-10-21

- Friends alpha with the IRIS launcher name and a compact App menu for Reload, Recovery, Diagnostics and About.
- System, Dark and Light interface themes, independent of the chosen map style.

## 0.3.6–0.3.8-spike — 2026-10-21

- OpenFreeMap vector styles for dark/light maps, alongside OpenStreetMap.
- First signed Android APKs published alongside browser packages.
- Grouped overlapping player markers: tap a count marker, choose an agent, then inspect their activity.

## 0.3.0–0.3.5-spike — 2026-10-20 to 2026-10-21

- Automatic IRIS startup after sign-in, remembered IRIS/Stock Intel recovery mode, and Android Back/lifecycle handling.
- Locate with on-demand permission prompts and improved denial/retry behavior.
- Regional Google sign-in compatibility fixes and working player-marker popups on phones.

## 0.1.3–0.2.0-spike — 2026-10-20

- First working Android sign-in with a session retained after closing and reopening.
- Bundled IRIS map and UI on Android, including portal details, layers, COMM, missions and inventory.
