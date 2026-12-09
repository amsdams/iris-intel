# Menu customization and tracker proposals

[The roadmap](../../ROADMAP.md) owns priority.

## Pinning

- System → Customize retains the `panelSettings` ID and stays directly accessible. Shortcuts in Selected, Map,
  Agent, COMM, and System can be pinned or moved into More tools. More tools sits at the trailing edge while the
  shortcuts scroll beside it on narrow screens. It appears when a tool is available there in the current context.
- The shortcuts previously shown directly in their menus start pinned. Counts, List, Viewport scores, Links, and
  Markers start under Map → More tools. The Details pin applies to portals, links, and fields. Map and portal
  Missions have separate pins.
- The `iitc-iris:menu-preferences:v2` preference stores `{pinnedTools}` in registry order and accepts an empty list.
  Older pin preferences keep their choices and pin newly customizable shortcuts by default. A legacy hidden-panel
  list puts formerly hidden tools under More tools and pins the other previously available tools.
- More tools keeps the current panel open until the user chooses a tool. Escape and Android Back close the chooser
  first and return focus to its button. Map and portal Missions entry points retain their own request sources.

## Deferred presets

Consider Compact with an empty pin list, Planning with every tool pinned, and Custom for other selections. Derive
the preset label from the saved pins. Use explicit user selection when changing placement.

## Player Tracker activation

- Separate from pinning/visibility; proposed Track players defaults on with explicit storage migration. Existing faction/
  zoom eligibility remains. Off skips location parsing/history allocation, clears visible pins/traces, removes only
  tracker polling interest and preserves retained history. Shared COMM/manual/history/send/portal activity continue.
- Reactivation means **no replay of already observed messages**, not an event-time cutoff. Keep bounded GUID delivery
  exclusions while off and seed from the retained public buffer. Newly observed delayed/older messages remain eligible.
  Use actual `guid`/`time` fields; no invented timestamp/client-clock filter. Define expiry/reset, repeated toggle,
  map replacement and late-response behavior; full reload starts a normal delivery session.
- Guard tracker delivery, not the entire shared public-message callback. No duplicate listeners/pollers or COMM coupling
  to tracker internals. Tests must cover migration/corruption, contextual access, retained buffers and shared consumers.

Analyze optimization separately: menu hiding does not make Portal Analysis lazy. Audit all consumers/invalidation before
changing publication. Draw Tools already skips disabled/empty crossing work; measure remaining costs and equivalent output.
