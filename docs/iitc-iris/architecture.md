# Architecture and invariants

The [porting doctrine](port-plan.md) owns behavioral reference/deviations; this guide owns implementation boundaries.

## Dependencies and ownership

- `packages/iitc-core` owns pure parsing, normalization, geometry, ordering, aggregation and request/cache planning.
  No production dependencies, browser/DOM/Preact/Leaflet/extension APIs or app message imports.
- `apps/iitc-iris` owns UI, workflows, transport, auth, timers, Leaflet and browser integration. Shared `ui/` primitives
  do not import features. ESLint enforces import/re-export/dynamic/type boundaries; deliberate changes require rule updates.
- Features own their components/styles/helpers/tests under `map/`, `portals/`, `agent/`, `comm/`, `system/`; `shell/`
  coordinates navigation. Extract pure stable facades, not JSX/gestures/layer mutation or forwarding-only wrappers.
  Preserve intentional effect registration, persistence and setter/cancellation ordering when moving ownership.
- Draw Tools requires command-specific fields at send time and checks incoming bridge payloads before dispatch.
  The drawing runtime owns edit rules and the IITC JSON format. Same-page origin checks identify the window,
  and credentials/version/CSRF stay in page-owned Intel transport. Endpoint-specific empty/error/auth handling remains explicit.
- App assembly receives/adapts state; the page runtime composes current-map owners. Queue/cache sessions are pure;
  network/timers/render publication stay in their coordinator. Features read other owners through explicit callbacks.
- `map/leaflet/` and `map/maplibre/` own the concrete map adapters and their camera and overlay integration. Feature
  workflows stay in their feature directories and use typed camera and overlay contracts. Feature-specific Canvas
  rendering keeps its existing owner under `map/entities/`.
- Prefer direct typed owners and existing registries over a global store, generic dispatcher, activation engine or
  plugin framework without a concrete consumer. Menu placement, layer visibility and processing activation are separate.
  Layers control objects/visibility; highlighters restyle visible portal markers. Split features that do both.

## Map renderer contracts

- `MapBackend` owns camera commands, viewport events, and disposal. IRIS zoom uses a 256-pixel world at zoom zero.
  Backends translate their native zoom and coordinates before reporting a viewport. The shared viewport workflow
  handles cookies, URL state, UI updates, and Intel refresh. The map lifetime uses the adapter's removal subscription.
- `MapContextPicker` takes local CSS pixel coordinates and returns a waypoint, portal, link, field, or map coordinate.
  IRIS owns what a hit does. A renderer can use native feature queries or projected geometry. Settings and the current
  entity snapshot decide which hits are eligible.
- `MapEntityRenderer` accepts normalized snapshots and tile diagnostics. Selection, Draw Tools and Search have typed
  overlay contracts for their own interactions. The workflow owns IDs, visibility, editing rules, and persistence.
  The adapter owns its layers, drawing order, native objects, and resource cleanup.
- Leaflet Canvas keeps its existing incremental layer reconciliation and pane ordering under the entity feature.
  MapLibre's entity adapter creates GeoJSON snapshots for style sources and replays them after style reload. Its DOM
  overlays handle features such as tracker popups and drawing markers. The remaining renderer differences to measure
  include full source updates on MapLibre and Leaflet's projected hit testing on dense views.
- Standard browser and Android packages include the engine selector and two lazily loaded runtime entries. Leaflet is
  the default and the fallback when MapLibre fails to start or loses WebGL. Engine preference and basemap are stored
  locally. The active viewport, selected portal and feature snapshots are handed over in memory. Tilt and bearing
  belong to the MapLibre session.

To evaluate a third renderer, implement these ports in an adapter directory, supply the existing shared feature
workflows, and build the entry independently of the other engines. Register its ID and label in the comparison build
and include its script, worker and assets in the relevant host packages. Run the same Portal Details, Draw Tools,
filter, popup, camera and disposal tests on the third entry. Reuse the comparison handover and recovery checks before
adding it to the comparison selector. A Leaflet entity renderer such as Glify would use the Leaflet camera and input
adapters and needs a renderer comparison within that backend. [Map engine acceptance plan](plans/map-renderer-comparison.md#interaction-acceptance)

The root minimatch override addresses a development-tool advisory. Reassess/remove it when upstream consumers adopt
patched versions; past audit counts do not establish current security. Recheck the Leaflet private seam on upgrades.

## Lifetimes, cancellation and storage

- Map replacement/disposal releases owned requests, timers, frames, listeners, gestures, canvases and WebGL resources
  idempotently. Page listeners/caches, selection/history, mission caches and accepted inventory/subscription data survive.
  Surviving owners read the current map through callbacks rather than capture old instances.
- Cancellation stops work; invalidation also rejects obsolete completions. Check generation/wanted tiles before session
  mutation, including artifact completion. Movement may keep useful old tile replies for cache/current wanted tiles.
- Clear removes layers before resetting references; resetting indexes alone is not teardown. Data changes invalidate
  hidden-layer caches. Filter-only updates retain layer identities; decoration visibility is independent of core filters.
- Leaflet 1.9's private canvas seam must cancel queued frames before synchronous redraw loses their handles; explicit
  and implicit renderers share it. Late image loads must not revive disposed overlays; image caches are bounded.
- Closing/hiding a panel retains its data/settings unless its explicit contract says otherwise. Panel cancellation
  leaves shared subscription work running; map disposal cancels it and returns loading subscription state to unknown.
- Optional preference failures leave the app usable. Owners retain keys, normalization/migration and serialization;
  do not conflate optional preferences with auth/session storage, Draw Tools errors or mission cache maintenance.
- The sheet registry defines each optional tool's menu, pin eligibility, and initial availability. Customize,
  menus, and panel navigation share the availability preference. Navigation falls back to Map for a disabled sheet,
  including a saved sheet opened on reload. Each feature owns its layer and action behavior.
- Draw Tools maps each drawing type to its tool ID and overlay setting. Portal Details checks availability by tool ID,
  and Layers uses that ID to decide whether to show the overlay checkbox. The checkbox updates the layer preference so
  users keep their map preferences and drawings when a tool is disabled. The drawing workflow supplies the available
  rows and actions to Portal Details. The shell supplies navigation callbacks.
  Portal insights use the current entity snapshot and stay out of persisted layers and settings backups.
- Mission details live 3 days; portal summaries live 3 weeks but enrich metadata only from valid shorter-lived details.
  Portal detail cache is page-scoped (12 entries); selected-GUID guards reject stale replies and accepted history updates
  the shared entity. Derive player/topology-dependent statistics from current state, not cached presentation values.

## Shared requests and truthful state

- COMM has one interested-channel poller with shared public requests for visible channels/tracker. History/foreground
  completion must not postpone deadlines. Material mutually padded bounds changes reset local public/faction cursors
  and reject old-area replies; alerts/tracker history have separate lifetimes. Navigation/readiness synchronize interest.
- The comparison page keeps one COMM runtime while swapping map engines. Reads use the active map lifetime. An outgoing
  send keeps its page-owned transport and acknowledgement ID. Handover resumes the next Intel map refresh at its
  existing deadline and replaces an interrupted viewport request with one for the current viewport.
- Invalid envelopes/timestamps cannot change buffers/cursors. Drafts are per channel; late acknowledgments cannot erase
  newer text. Pending sends survive closure. Display filters never change raw public tracker input; portal activity
  subscribes to loaded data and adds no polling. COMM does not reconstruct authoritative map entities.
- Inventory requires the shared C.O.R.E. check; malformed responses retry at most three attempts, valid-empty lists do
  not repeatedly retry. Failed/empty refreshes retain accepted items/counts. Unloaded values differ from loaded zero.
- Omitted score checkpoints are not zero observations; projections/timers use the received cycle and expire honestly.
  Passcode redemption is explicit with no hidden uncertain-result retry; static Profile data refreshes on reload.
- Diagnostics replace snapshots instead of merging obsolete retry/source fields, and reading them adds no requests.
  The page runtime applies map auth recovery transitions from request outcomes. Diagnostics reads the current recovery
  state when publishing or replaying snapshots.
  Freshness labels use actual timestamps/cache flags; runtime completion and animation-frame timings remain distinct.

## UI and host boundaries

- Components own appearance/interaction/responsive CSS; callers own placement. Shell/theme/map DOM infrastructure is
  shared. Use native elements, meaningful tokens/variants and bounded specificity; CSS imports do not provide scoping.
  Preserve game palettes independently of UI theme/text size; complete JSX/CSS/export migrations together.
- Native forms share empty/busy guards in controls and handlers; Button defaults to non-submitting. Keep essential
  headers/actions reachable, ordinary panels in one body scroller, and COMM history/composer scrolling intentional.
- Modal previews trap focus, restore inert state/connected-trigger focus and isolate shortcuts. Cancel deferred Search
  focus on navigation/replacement/unmount without cancelling a newer frame. Preserve portal reading/section preferences.
- Map style is independent of theme/text size. Keyboard/safe-area overlay repositioning does not resize the map.
  Clipboard feedback belongs to its initiating area; obsolete completions cannot overwrite newer feedback.
- Shared assets resolve through the host asset base. About includes visible credits and offline license notices in
  extension/APK builds. Do not fabricate extension APIs or privileged native bridges; see the [Android guide](../../apps/android/README.md).
- About reads the installed browser manifest and compares it with public release metadata on demand. Browser packages
  carry a build number in the display version. Both hosts resolve the rolling `latest` tag to a verified commit release
  and offer its download link. Legacy release URLs cover builds published before commit releases. On Android, About
  opens the existing native update dialog through a fixed user-activated navigation. The native App menu supports recovery.
