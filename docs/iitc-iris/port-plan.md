# IITC porting doctrine and compatibility

## Doctrine

**IITC-CE core and relevant plugins are the behavioral reference.** Before implementing or changing a feature,
inspect its corresponding core/plugin behavior: public names, payloads, ownership, lifecycle, mutation paths and hooks.
Preserve recognizable names (`comm`, `parseMsgData`, `portalDetails`, `getEntities`) and semantics where practical.
Existing IRIS behavior alone does not establish the contract; earlier IRIS/Mini-IRIS implementations are historical context.

Port behavior before optimizing. Typed modules, pure facades and a mobile UI may replace globals, DOM coupling or file
layout while retaining observable behavior. [Architecture](architecture.md) defines the app/core and lifetime boundaries.
Broad public plugin compatibility is not implied by using plugins as a behavioral reference.

For every intentional improvement or deviation, record **reference behavior, IRIS behavior, reason and validation
method** here (or in a selected feature's active plan). Compare against the reference before declaring parity; add
focused behavioral fixtures/diagnostics. Implementation changes that preserve behavior need no new deviation entry.
The [definition of done](../../README.md#definition-of-done) requires this comparison and explicit documentation.

Use the optional `reference/ingress-intel-total-conversion` checkout or the corresponding IITC-CE source; record the
revision in comparison evidence. Builds and normal tests must not depend on that ignored checkout.

## Reference map

Paths below are relative to the IITC-CE checkout; identify additional relevant plugins when extending a feature.
This is a source guide, not a list of promised plugin APIs.

| Area | Core / plugin sources |
| --- | --- |
| Requests / rendering | `core/code/map_request.js`, `map_cache.js`, `map_renderer.js`, `map_tiles.js`, `map_debug.js`, `request_handling.js`, `entity_decode.js`. |
| Portals / overlays | `core/code/portal.js`, `portal_details.js`, `portal_display.js`, `portal_display_tools.js`, `portal_marker.js`, `ornaments.js`, `sidebar.js`, `artifact.js`. |
| Geometry / drawing | `core/external/L.Geodesic.js`; `plugins/draw-tools.js`, `cross-links.js`, `plugins/external/` Leaflet.draw/geodesic/snap scripts; `core/code/boot.js` ColoredSvg. |
| Layers / analysis | `core/code/map.js`, `portal_highlighter.js`; `plugins/highlight-level-color.js`, `highlight-needs-recharge.js`, `highlight-portal-history.js`, `keys-on-map.js`, `portal-counts.js`, `portals-list.js`, `scoreboard.js`. |
| COMM / agent / missions | `core/code/comm.js`, `chat.js`, `sidebar.js`; `plugins/player-activity-tracker.js`, `keys.js`, `missions.js` and mission styles/images. |
| Extension / mobile | `core/code/hooks.js`; `plugins/external/L.Control.Pan.js`; mobile `share/IntentGenerator.java`, `IITC_WebView.java`, `IITC_WebViewClient.java`, `IITC_Mobile.java`, `UpdateChecker.java` and `prefs/AboutDialogPreference.java`. |

## Intentional differences

The rows below record existing decisions, not permission for unrelated changes. Recheck the relevant reference and
extend the row when changing its contract. Validation methods describe what to compare; live gaps remain in the roadmap.

| Reference → IRIS | Reason | Validation method |
| --- | --- | --- |
| Sidebar/dialog/toolbox → one Selected/Map/Agent/COMM/System sheet; tap selects without forcing details, with a separate orange ring. | Phone hierarchy and preserving faction/highlighter appearance. | Selection/context/pending-link flows, narrow layout, Back/focus and marker styling. |
| IITC toolbox actions → configurable secondary shortcuts with a trailing More tools chooser. | Keep common tools reachable on phones and give users control over shortcut placement. | Legacy preference migration, direct and overflow entry points, keyboard/Back focus, and Missions source selection. |
| Plugin presentation → compact Counts/List/Viewport scores; RES/ENL/MAC order, no List row numbers, left-aligned names. | Consistent dense tables; viewport scores remain separate from server Regional scores. | Compare filtered viewport totals/AP, neutral L0/chart proportions and ordering. |
| IITC's combined visit/capture and scout history modes → the same combined views plus individual visit and capture choices. One highlighter is active at a time. | The combined views use IITC's red and yellow fills and display a legend. Negative highlighters use IITC's zero-history default for map tiles. Loaded history takes precedence, and unknown history on other portals leaves them unhighlighted. | Combined colors and legends, map-tile history before and after selection, placeholders, and level/health at multiple zooms. |
| IITC-CE `8e5b0ff5` linked-portals plugin, core portal statistics and Draw Tools → Linked portals and local drawing tables in Portal Details, with AP and hack estimates above the advanced breakdown. | Put planning information next to the selected portal and keep loaded Intel links distinct from local drawings. Customize → Optional tools controls drawing tool availability in the Map menu and Portal Details. Layers → Detail overlays controls map visibility for enabled drawing tools. | Compare direction, endpoint navigation and distance using loaded links, and match markers and drawn vertices by coordinates. Check that hiding an overlay keeps drawings accessible, and disabling the tool hides it across panels. |
| IITC-CE `8e5b0ff5` plugin loading → switches for five bundled optional tools in Customize. | Change access to a tool immediately while retaining shortcut placement and drawing visibility preferences. | Verify availability for pinned and unpinned shortcuts, restored panels, and settings backups. |
| IITC-CE `8e5b0ff5` portal sidebar miscellaneous table → description lists for summary statistics, advanced statistics and portal facts. Mods and Resonators come first, followed by collapsible Details, Advanced statistics and Linked portals. | Keep portal properties paired with their values on narrow screens. Show AP totals and estimated hack timing once, and expose individual AP sources without a hover tooltip. | Check narrow layouts, section order, Details disclosure, the link range action and friendly, opposing and Machina AP. |
| IITC-CE linked portal map preview and Draw Tools editing modes → explicit Show link and Show on map actions, with a named origin and a distinct destination for drawn links. | Make preview and link creation usable on touch and keep the originating portal selected when viewing its live link. | Preview a hidden live link and a hidden drawing, check that layer settings remain intact, and try finishing a drawing at its current origin. |
| IITC-CE `8e5b0ff5` portal highlighters and Portals List AP estimates → optional map badges and composable portal filters under Layers. | Explore loaded topology, AP and portal status within the current session. Choose friendly deploy AP for open resonator slots or attack and capture AP from an attacker's perspective on either faction. One insight badge temporarily takes the place of key and level labels. | Toggle badges and filters, change Portal faction across all metrics, change loaded entities, clear filters, reload, and check that link and field layers keep their own visibility. |
| Manual `plugin.keys` values → authenticated inventory-backed key counts. | Use available live inventory, not duplicate manual data. | Unknown versus loaded-zero, no details-triggered fetch, retained counts after failed/empty refresh. |
| Bookmarks plugin → local Saved places in Map → Controls. | Keep named views and selected portal bookmarks together on phones. | Save and replace views, reopen portal bookmarks, reload, and remove entries. |
| Community inventory key table → searchable loaded portal keys with map navigation from key coordinates. | Find owned keys on a phone without another inventory request. | Low-count and unloaded portals, signed coordinate decoding, and retained results after refresh failures. |
| Reference move/hidden timing → Fast 250ms or IITC Delay (400ms + 1000ms when downloading); immediate hidden suspension. | Responsive default with a comparison mode and reduced hidden work. | Same-view/cache/retry diagnostics; visibility/idle/resume and both timing modes. |
| Reference COMM send handling → affirmative acknowledgment only; uncertain replies retain drafts and never auto-resend. | Prevent lost text or duplicate sends. | Malformed/error/late acknowledgments, newer drafts, channel switches and closure. |
| IITC-CE `8e5b0ff` colors COMM actors by team → IRIS also colors the Machina system nickname on neutral broadcasts. | Render Machina link events with missing faction metadata using the existing Machina color while retaining the protocol team. | Match the normalized nickname in a neutral system broadcast, verify the red actor in both themes, and check neutral and player-generated controls. |
| Passcode and address requests → abort when leaving the panel. Passcode shows an unconfirmed outcome and waits for explicit submission. | Free the form after interruption and avoid duplicate redemptions or stale address results. | Close and reopen while loading, late replies, and manual retry. |
| COMM system events → selected-portal activity from loaded public events for selected portal, capped at 100 plus total. | Reuse available data without extra polling or authoritative ownership claims. | GUID/exact-E6 matching, loaded buffers and unchanged request interest. |
| Missions plugin → explicit view requests, native source/navigation, no dashed connecting route for non-sequential missions. | Avoid automatic view fetching and implying an ordered route. | Request sources/counts, sorting/enrichment, sequential versus non-sequential geometry and zoom. |
| Global geodesic factories / Leaflet.draw toolbar → local geometry factories and native Links/Markers management. Portal Details also offers marker label editing, link recoloring and individual deletion. | Keep nearby local drawings manageable from the selected portal on phones. | Wrapped-world geometry, passive overlays, IITC JSON round-trip, correct item selection after list changes and appending imports without deduplication. |
| `cross-links.js` raw-longitude rejection → whole great-circle arc tests with wrapped equivalent endpoints. | Correct antimeridian crossings. | Wrapped crossings, shared anchors and degenerate arcs without false positives. |
| Reference base-map/plugin choices → OSM and OpenFreeMap Dark/Light; migrate CARTO preferences and fall back to OSM on unresolved vector failure. | Supported bundled providers with recovery. | Style failure/retry/replacement, preference migration and owned WebGL teardown. |
| Mobile provider substitutions → coordinate-only Google search, labelled Bing location, separate OSM pin and destination planner, generic Android `geo:` ACTION_VIEW. | Avoid Google title-as-place failures and app-specific coupling. | Exact valid-coordinate payloads and no-handler recovery; device handoff separately. Generic geo does not guarantee a pin or route. |
| IITC Mobile `8e5b0ff5` native About and optional startup update check → System About displays the installed version and checks on demand on both hosts. | Make rolling releases discoverable for unpacked extensions and sideloaded APKs. The Android shell retains its existing native updater and fallback menu. | Check browser releases with matching and newer build numbers, confirm no request on open, and verify the Android link invokes the native dialog from an Intel main-frame gesture. |
| IITC-CE `2faba640` right-side desktop sidebar → IRIS keeps its bottom menu and open panel together, with left, center and right positioning on wide screens. | Let users keep the center of the map visible while using tools or inspecting portals. | Verify both edge positions, the centered default and narrow layout, and preference persistence. |
| Global mutable request/render/plugin objects → pure queue/cache/session helpers, typed local registries and guarded runtime generations. | Explicit testable ownership. | Observable queue/cache/layer/lifetime behavior; returned-empty summary recovery remains a compatibility shim. |

## Compatibility boundaries

- Known metadata may style/label at any zoom; unknown is not false or zero. Wider-view omissions and padded fetch
  totals must not imply complete viewport coverage. Filters/highlighters do not retrieve missing data.
- Ornaments/artifacts are independent of faction/core portal visibility. Artifact fetching is separate from its visual
  toggle and deferred until initial map rendering. Unknown ornament IDs retain the reference image-URL fallback.
- Draw Tools converts IITC polygon/circle records but native editing/rendering supports links/markers only. Snap UX,
  stock `pls`, public Leaflet.draw/plugin hooks and arbitrary plugins are deferred until a concrete consumer is selected.
- Portal Details uses read-only Intel data. Draw Tools edits affect local drawings. Access/link ranges use geodesic geometry.
  Prime sharing uses the encoded GUID; QR is generated locally (`GEO:lat,lng`), without an external image service.
- Native registries/facades do not expose `window.plugin.*`, hook/toolbox/highlighter APIs or global `L.Geodesic*` factories.
- Normal operation uses live Intel. Fixtures/samples are development tools, not packaged diagnostic maps or empty-map
  fallbacks. Compare identical settings/data, viewport counts and dispatch → mutation → paint; JS timing or screenshots
  alone do not prove lifecycle/performance parity. Synthetic results are not live/device acceptance.
- [Browser/live comparison](../../tests/browser/README.md) owns procedures; [the roadmap](../ROADMAP.md) owns unverified
  parity and future scope. Keep evidence/revisions in reports or review records rather than session diaries here.
