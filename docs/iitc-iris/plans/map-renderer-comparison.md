# Independent map backends and renderer comparison

Compare Leaflet Canvas and standalone MapLibre for IRIS. Each backend owns its camera, basemap, rendering and input.
Leaflet remains available in IRIS. The MapLibre-only build runs the core shared map workflows without Leaflet.

## Architecture

### Current IRIS

```mermaid
flowchart TB
    App["IRIS UI and workflows<br/>Portal Details · Draw Tools · Layers"]
    Intel["Intel requests and entity cache"]
    Runtime["Page map runtime"]

    subgraph LeafletMap["Leaflet map"]
        Input["Camera · mouse and touch input"]
        Canvas["Leaflet Canvas<br/>Portals · links · fields"]
        Overlays["Leaflet overlays and gestures<br/>Selection rings · ranges · drawings"]
        Base["Basemap controller<br/>Raster OSM or MapLibre OpenFreeMap"]
    end

    App <-->|Actions and status| Runtime
    Intel <-->|Viewport and entities| Runtime
    Runtime <--> Input
    Runtime --> Canvas
    Runtime <--> Overlays
    Runtime --> Base
```

### Independent backends

```mermaid
flowchart TB
    subgraph Shared["Shared IRIS application"]
        App["Portal Details · Draw Tools · Layers"]
        State["Intel requests and cache<br/>Selection · filters · saved drawings"]
        App <--> State
    end

    Contract["Shared map contracts<br/>Camera and lifecycle · picking<br/>Entity snapshots · feature overlays"]
    State <--> Contract

    subgraph LeafletBackend["Leaflet backend"]
        Leaflet["Leaflet camera and input<br/>Raster OSM · hit testing · drawing interaction"]
        Leaflet --> Render["Entities: Canvas or optional Glify"]
        Leaflet --> LeafletOverlays["Selection · ranges · drawings"]
    end

    subgraph MapLibreBackend["Standalone MapLibre backend"]
        MapLibre["MapLibre camera and input<br/>Raster OSM or OpenFreeMap · hit testing · drawing interaction"]
        MapLibre --> Style["MapLibre layers<br/>Entities · selection · ranges · drawings"]
    end

    Contract <-->|Leaflet mode| Leaflet
    Contract <-->|MapLibre mode| MapLibre
```

Each standalone build loads one backend. The comparison build activates one backend at a time and hands off through
shared IRIS state.

See the [renderer contracts and third-engine checklist](../architecture.md#map-renderer-contracts) for adapter ownership
and the steps required to add another candidate.

- IRIS owns Intel requests and cache, entity snapshots, visibility and highlighter rules, selected GUIDs, panels, and
  Draw Tools editing rules and storage. Keep backend code in `apps/iitc-iris`. Pass plain coordinates, settled bounds,
  entity IDs and gestures at the boundary. Share pure geometry, including geodesics and longitude wrapping, where both
  backends need it. Keep Leaflet and MapLibre objects and events inside their respective adapters. [Architecture](../architecture.md)
- Each backend implements camera commands and viewport events, hit testing, layer order and overlays. It converts map input
  into the same selection, context and drawing actions. The MapLibre path owns its feature picking, selection and range
  visuals, and Draw Tools previews and pointer handling. Use GUIDs for MapLibre features and keep Glify indices in the
  Leaflet adapter. Preserve drawing-mode gesture priority and the existing Draw Tools JSON format.
- Provide Leaflet-only and MapLibre-only entry points. Run Leaflet-only with raster OSM and no MapLibre runtime.
  Run MapLibre-only with raster OSM and vector OpenFreeMap and no Leaflet runtime, Glify, or Leaflet bridge. Check the
  loaded module graph for both builds so an indirect import through selection, geometry or Draw Tools fails the check.
  The existing Leaflet plus MapLibre basemap combination can be measured separately as the current IRIS configuration.
- Start with Leaflet on a fresh profile. Restore the saved engine and basemap on subsequent launches.
  Transfer the viewport, selection and drawings through shared state, and give input to one backend at a time. Apply
  the latest entity snapshot on handover and discard superseded completions. Dispose old listeners, frames and GPU resources.
  Leaflet can recover from a Glify failure with Canvas. Standalone MapLibre should surface an unavailable WebGL state or
  reconnect after context restoration without losing drawings. A build with both may offer Leaflet as a recovery path.

## Implementation phases

### 1. Record the Leaflet baseline

- [ ] Compare current click, context and drawing behavior with IITC-CE core and Draw Tools. Record the reference revision
  and intentional differences. [IITC porting doctrine](../port-plan.md)
- [ ] Trace Leaflet dependencies through camera and viewport requests, entity rendering, selection, context menus,
  Draw Tools and the other interactive overlays. Identify the existing tests and fill gaps for real map gestures.
- [ ] Capture the Canvas baseline on the shared fixture. Record the viewport, layer settings, entity counts and update
  sequence so the same cases can run after the refactor and on MapLibre.

### 2. Prepare the architecture with Leaflet

- [x] Define the `MapBackend` contract from the existing Leaflet paths. Cover camera commands, settled viewport events,
  entity and overlay updates, hits by GUID, drawing gestures, resize and disposal. Use plain coordinates and typed actions.
- [x] Introduce a Leaflet adapter and `createLeafletBackend()` factory. Wire the current app through it in small changes,
  starting with camera and requests, then entity hits and Portal Details, then Draw Tools and remaining overlays.
- [ ] Move Leaflet layer construction, projection, event translation, hit testing and resource cleanup into the adapter.
  Keep existing request and selection lifetimes, highlighter rules, drawing edits and saved drawing format in their IRIS owners.
- [x] Add the Leaflet-only entry with raster OSM. Check that the module graph excludes MapLibre and its bridge.
- [ ] Exercise the existing IRIS startup path with OpenFreeMap in the desktop browser regression suite.
- [ ] **Phase gate.** Pass the Leaflet browser regression suite and repeat the core portal and drawing workflows on
  Android. Compare with the baseline for viewport requests, tap priority and saved drawings. Start the standalone
  MapLibre adapter after this gate passes.

### 3. Build the standalone MapLibre workflow

- [x] Add a MapLibre-only entry and `createMapLibreBackend()` using MapLibre GL JS directly. Start with raster OSM and
  check the module graph for Leaflet, Glify and the Leaflet bridge.
- [ ] Implement camera commands and settled viewport events. Verify that real pan and zoom load the expected Intel data.
  Draw portals, pick a portal by GUID, and drive the existing Portal Details workflow with selection and range overlays.
- [x] Implement map gestures and previews for a link between two portals and for a marker. Use the shared drawing
  workflow to create, edit and delete both on the standalone MapLibre path on Android.
- [ ] Verify reload restores the drawings and switching portals rejects late details in the desktop browser regression suite.

### 4. Complete parity and test switching

- [ ] Add MapLibre links, fields, highlighters and remaining overlays. Verify hit ordering, geodesic geometry, world
  wrapping and antimeridian links. Exercise OpenFreeMap and reapply IRIS layers after a basemap style change.
- [ ] Prototype Glify for portals inside the Leaflet adapter. Exercise portal selection, highlighter changes and Draw
  Tools with Canvas and Glify. Extend to links and fields if the portal trial warrants it.
- [x] Add the comparison build's backend controller. Initialize through the selected factory, hand over the viewport and
  latest entity state, route input to one backend at a time, and dispose the previous backend. Verify WebGL failure on Android.
- [x] Cover superseded engine loads and failed activation in controller tests. Verify failed activation restores the latest
  snapshot of the previous engine.
- [x] Keep one COMM owner for the comparison page, preserve the next Intel refresh deadline, and restart a viewport
  fetch interrupted by a switch. Verify readiness and rollback even if startup or teardown throws.
- [ ] Exercise switching while an Intel request is in flight in the browser or on a phone.
- [ ] Run the interaction matrix in both standalone builds and the handover cases in the comparison build. Benchmark
  the proven paths against Canvas and record the Android evidence and the decision for each candidate.

## Running the map engine tests

The standard browser and Android packages offer **Map engine** under **System → Customize**. Leaflet is the default
and the WebGL recovery path. A successful manual engine selection and the current basemap survive a reload. The
Leaflet runtime uses the existing OpenFreeMap bridge for vector basemaps, so both engines offer the same basemaps
under **System → Appearance**.
The picker includes **OpenFreeMap Bright** and **Topo**, which uses [OpenTopoMap-R raster tiles](https://openmaps.fr/tile-usage-policy.html).
**Transit Light** and **Transit Dark** emphasize railway tracks, trams, metro lines, stations and ferry crossings.
**Explore** highlights footpaths, pedestrian areas, footbridges, steps and mapped landmarks. All three styles
are packaged with IRIS and use OpenFreeMap vector tiles in both engines.
In MapLibre, **3D** tilts the map and displays OSM-derived buildings at close zoom. In 3D, Ctrl-drag with the mouse or
use two fingers to tilt and rotate. The compass resets north while keeping the tilt. **2D** resets tilt and bearing
while keeping the current center and zoom. Camera rotation and tilt gestures pause while a drawn link is in progress
or a marker label is being edited. The building layer follows basemap changes.
Vite checks the module graph of the standalone builds. Use the raster Leaflet build to test without WebGL.

```sh
npm exec --workspace iitc-iris -- vite build --config vite.page-map.config.ts --mode leaflet-raster
IRIS_LEAFLET_RASTER_ONLY=1 npm run test:browser -- tests/browser/map-view.smoke.mjs tests/browser/map-selection.smoke.mjs tests/browser/portal-details.smoke.mjs tests/browser/map-entities.smoke.mjs
```

The browser fixture server uses the standard two-engine build by default. Set `IRIS_MAPLIBRE_ONLY=1` to boot standalone
MapLibre for manual checks. Some browser assertions inspect Leaflet objects directly. Use the device journey below to
compare observable behavior across both backends.

Use `npm run package` for Chrome and Firefox. Load the standard XPI temporarily in Firefox Nightly. Use the
[standard Android build](../../../apps/android/README.md) for manual testing. A phone running the signed IRIS release
needs a release-signed update. Select MapLibre under **System → Customize → Map engine** in any of these builds.

The automated journey runs against the separate **IRIS Map Fixture** app. It uses synthetic Intel responses and
resets the fixture's settings and drawings. The fixture defaults to both engines. To exercise one engine in isolation,
set `IRIS_ANDROID_MAP_FIXTURE_MODE=leaflet` or `IRIS_ANDROID_MAP_FIXTURE_MODE=maplibre` before assembly and pass the same
engine to the device check.

<img src="../../../site/screenshots/android-maplibre-engine.webp" alt="Customize panel with MapLibre GL selected in the Android comparison build" width="260" height="520">

The [project gallery](https://amsdams.github.io/iris-intel/#maplibre-screenshots-heading) also shows the MapLibre map and
Portal Details on the same phone with sample Intel data.

```sh
node scripts/android.mjs -I map-fixture.init.gradle :app:assembleDebug
adb -s SERIAL install -r apps/android/app/build/outputs/apk/debug/app-debug.apk
node scripts/check-map-engine-device.mjs SERIAL compare
```

With the two-engine fixture installed, set `IRIS_MAP_ENGINE_BENCH=1` on the device check to replay the dense pan fixture.
It uses 2,400 portals, 600 links and 200 fields with raster OSM, level labels, 20 drawn links and 20 drawn markers. It
reports frame intervals for two measured runs after a warm-up. Treat those intervals as frame-pacing observations and
record the device and WebView alongside them.

Glify remains a separate Leaflet experiment. The current comparison uses Leaflet Canvas and standalone MapLibre GL.
The MapLibre comparison covers portal, link and field rendering, Portal Details, level labels, Draw Tools, Search and Missions.
Both engines share the level-label collision rule and glyph, the saved drawing pin artwork and line styles, and the
portal selection ring dimensions. Locate follows IITC-CE `8e5b0ff5` `core/code/search.js` for an explicit recenter at
zoom 13. MapLibre now uses IRIS's existing foreground location action and shows the same pin and accuracy area. The
comparison build retains the location in memory when switching engines. MapLibre uses reduced opacity for hidden mission
waypoints.

The MapLibre runtime implements inventory-backed Key counts, Portal Insights badges and filters, Player Tracker with
faction filters, trails and grouped popups, Portal Details activity, Ornaments, Artifacts and Tile debug. The engines
share badge artwork, the tracker history and grouping rules, decoration selection and tile debug colors. The comparison
build hands over loaded inventory, tracker history and tile diagnostics. OpenFreeMap load failure can fall back to
OpenStreetMap in MapLibre. The Android fixture covers these overlays and tracker interactions with synthetic data.

## Interaction acceptance

Run the same browser cases for each standalone backend and for Leaflet with Glify enabled. Use actual map clicks and
context gestures with fixture-backed responses. Assert the visible UI, selected GUID, request behavior and stored
drawings. Verify the active backend in the harness so fallback cannot satisfy a normal case. Run cross-backend handover
cases in the comparison build. Reuse the [browser fixture and assertion rules](../../../tests/browser/README.md).

| Workflow | Required proof |
| --- | --- |
| Portal Details | Click a known portal and verify its name, selection ring and details. Open a nearby portal, then let the first response arrive late. Verify that the active panel keeps the correct portal. Switch with Portal Details open and verify the same selection, range overlay and request lifecycle. |
| Draw Tools | Start a drawn link from a portal, finish it at another portal, and create a marker through the map workflow. Verify the visible line and SVG pin are controlled by their own layer toggles. From Portal Details, edit a marker label and link color, then delete an individual item. Verify geometry and saved data across a renderer switch and reload. |
| Level labels | Toggle Level labels off and on. Verify rendered level glyphs, including after switching engines, and that a hidden portal or placeholder has no label. |
| Hit priority and visibility | Exercise overlapping portals, links, fields and local drawings with mouse clicks and context actions. Check empty-map behavior. Change a faction or level filter and a highlighter. Verify the expected visuals and that a hidden feature cannot intercept a tap. |
| Other map entry points | Focus a search result or mission waypoint and verify it selects the intended portal. Follow a linked portal from Portal Details. Verify pan and zoom request the correct viewport and switching at equivalent bounds sends no duplicate Intel map request. |
| Overlay parity | Inventory the interactive overlays in the current map runtime. Exercise player tracker popups, mission navigation and location recentering where enabled. Check labels and decorations, draw overlays and active selection together. Record an unported interaction as a parity gap. |
| Switching and recovery | Switch repeatedly while fixture map data is arriving. Simulate failed initialization and WebGL context loss. Verify the backend uses the latest snapshot, gestures fire once, and selection and drawings survive recovery. Check basemap changes supported by each backend and verify MapLibre restores IRIS layers after style changes. |
| Android WebView | On a physical phone, run both standalone paths. Repeat portal tap and details, long press, link and marker creation, and an overlapping-entity tap. Background and resume with a portal selected. Exercise switching during pinch or pan in the comparison build. Record the device and WebView version. |

Extend the existing [map selection](../../../tests/browser/map-selection.smoke.mjs),
[Portal Details](../../../tests/browser/portal-details.smoke.mjs) and
[map entities](../../../tests/browser/map-entities.smoke.mjs) suites. Record applicable passes, failures and missing
device evidence for each renderer.

## Performance and decision

- Replay the same dense fixture and update sequence with each candidate on desktop and a representative Android phone.
  Use the common raster OSM basemap, equivalent bounds and scale, the same device pixel ratio and matching overlays.
  Measure vector OpenFreeMap separately. Record visible entity counts and separate startup from warmed pan, pinch and update runs.
- Compare median and 95th-percentile frame times, entity update latency, portal tap-to-details latency with controlled
  fixture responses, and memory or active WebGL contexts where measurable. Report the run count and variability.
- Declare a backend viable after the dependency isolation checks and required interaction cases pass in the browser and
  on the phone. Report performance gains and regressions relative to Canvas separately.

### Comparison results

| Check | Evidence |
| --- | --- |
| Backend independence | The standalone Vite builds reject imports from the other engine. Both runs on the physical Android phone verified only their own engine was active. |
| Core workflows | On a CPH2415 running Android 15 and WebView 158.0.8127.92, both standalone builds passed fixture-backed Portal Details, long press, drawing creation, editing and deletion, Search, and Missions. |
| Handover and recovery | On the same phone, switching Leaflet → MapLibre → Leaflet preserved viewport, selected portal and drawings without another Intel viewport request. Forced WebGL context loss recovered to Leaflet with drawings intact. Controller tests cover superseded engine loads and failed activation. |
| 0.8.0 comparison build | The physical Android fixture passed the full comparison journey after the shared renderer refactor, including an in-flight COMM send, engine switching, and overlay restoration after a basemap change. |
| Standard package and settings | The normal Chrome ZIP, Firefox XPI and Android APK include both runtimes. A physical WebView reload restored the selected MapLibre engine and Explore basemap. |
| Refresh and COMM handover | Unit tests cover carrying the refresh deadline forward and restarting interrupted viewport fetches. The Android comparison fixture held a synthetic COMM send across an engine switch and verified the original acknowledgement and a distinct ID for the next send, with exactly two test requests. |
| Latest overlay changes | Firefox Nightly manual testing covered panning, zooming, entities, drawings and map interactions. Automated coverage checks level-label collision and selection/drawing styles. The Android comparison fixture passed level labels, independent drawing layer toggles and overlay restoration after a fixture-backed MapLibre basemap change. |
| Tracker popup stacking | The Android comparison fixture confirmed the MapLibre Player Tracker popup paints above an overlapping ornament and artifact. Decoration stacking is scoped to the map canvas so their ordering stays intact under popups. |
| Locate | Overlay tests verify the MapLibre location pin, accuracy area and cleanup. The Android comparison fixture passed Locate and round-trip handover with simulated browser geolocation. Live foreground permission remains open. |
| Additional overlays and diagnostics | Both engines compile with the shared key-count glyphs, tracker state and decoration rules. Unit tests cover key and tracker snapshot handover. The Android comparison fixture passed inventory-backed labels, Portal Insights, loaded decorations, tile debug, grouped tracker history and Portal Details activity. |
| Dense pan before the overlay changes | On the CPH2415 with the raster OSM fixture and synthetic Intel data (2,400 portals, 600 links, 200 fields), two warmed runs gave Leaflet Canvas a 25.1 ms median and 33.4–33.5 ms p95 frame interval. MapLibre gave 8.4 ms for both. |
| 0.8.0 dense pan with overlays | On the same phone and WebView, the raster fixture added level labels, 20 drawn links and 20 drawn markers. In two warmed runs, Leaflet Canvas measured 25.2–33.4 ms median and 41.8–41.9 ms p95. MapLibre measured 8.4 ms median and 8.5–16.7 ms p95. Live vector basemap measurements and desktop performance remain open. |

### Recommendation

Keep Leaflet Canvas as the default and WebGL recovery path. Offer standalone MapLibre as a saved opt-in under
**System → Customize**. The Android result warrants further testing on dense maps and the independent MapLibre runtime
has demonstrated the core Portal Details and Draw Tools workflows.

| Candidate | Benefits and costs |
| --- | --- |
| Leaflet Canvas | Keeps established overlays and works without WebGL on raster OSM. Frame intervals rose on the dense Android fixture. |
| Standalone MapLibre | Owns input, camera, vector basemaps and WebGL entity layers. Faster warmed pan on the initial Android fixture. Requires WebGL recovery, style reload handling, and interaction and overlay parity checks on both engines. |
| Leaflet + Glify | Could accelerate Leaflet entities while retaining its camera, input and other overlays. Adds another WebGL path and needs its own picking and recovery checks. Glify performance remains unmeasured. |

Before changing the default, repeat the overlay-inclusive benchmarks and measure startup, entity updates and portal
taps. Live foreground Locate permission and long-session testing remain open. Defer Glify until there is a measured
need to improve the Leaflet path.

Before merging the opt-in release, confirm the browser fixtures in CI and smoke-test live Intel sign-in,
foreground Locate permission, and background/resume on the current Android build. Before publishing Android,
verify that a release-signed APK updates the existing app and retains user data.
