# Menu customization and tracker proposals

[The roadmap](../../ROADMAP.md) owns priority.

## Pinning

- System → Customize retains the `panelSettings` ID and stays directly accessible. Shortcuts in Selected, Map,
  Agent, COMM, and System can be pinned or moved into More tools. More tools sits at the trailing edge while the
  shortcuts scroll beside it on narrow screens. It appears when a tool is available there in the current context.
- Customize lists Drawn links, Drawn markers, Portal counts, Portals list, and Viewport scores under Optional tools.
  All five start enabled and can be pinned under Pin optional shortcuts → Map. Links and Markers start pinned.
  Counts, List, and Viewport scores start under Map → More tools. Pin default shortcuts groups its controls by menu as well.
  Saved drawings and overlay preferences survive disabling a drawing tool.
- Default tools are available from their menus. The Details pin applies to portals, links, and fields. Map and portal
  Missions have separate pins.
- The `iitc-iris:menu-preferences:v2` preference stores `{pinnedTools}` in registry order and accepts an empty list.
  Older pin preferences keep their choices and pin newly customizable shortcuts by default. A legacy hidden-panel
  list puts formerly hidden tools under More tools and pins the other previously available tools.
- More tools keeps the current panel open until the user chooses a tool. Escape and Android Back close the chooser
  first and return focus to its button. Map and portal Missions entry points retain their own request sources.

## Presets and backup

- Compact clears the pin list, Planning pins all configurable shortcuts, and other combinations display as Custom.
  Restore defaults restores the original shortcuts and enables the five optional tools.
- Settings backup copies pins, optional tool availability, layer toggles, the portal highlighter, theme, text size, and base layer as local JSON.
  Paste a current IRIS settings backup and select Restore settings to apply recognized values. The panel reports restored
  groups and skipped entries. Draw Tools copies and imports links and markers using its separate IITC Draw Tools JSON format.
  [IITC options](https://github.com/IITC-CE/ingress-intel-total-conversion/pull/980)

## Player Tracker activation

- Track players in Layers defaults on for existing and new installs. Existing faction/
  zoom eligibility remains. Off skips location parsing/history allocation, clears visible pins/traces, removes only
  tracker polling interest and preserves retained history. Shared COMM/manual/history/send/portal activity continue.
- COMM delivers newly added public rows to the tracker. While paused, the tracker remembers recent GUIDs so a later
  area refresh cannot normally replay them. Newly observed messages remain eligible even if their timestamps are older.
  Tracker history expires on its existing three-hour window, survives map replacement, and starts fresh on reload.
- Guard tracker delivery, not the entire shared public-message callback. No duplicate listeners/pollers or COMM coupling
  to tracker internals. Tests must cover migration/corruption, contextual access, retained buffers and shared consumers.

Analyze optimization separately: menu hiding does not make Portal Analysis lazy. Audit all consumers/invalidation before
changing publication. Draw Tools already skips disabled/empty crossing work; measure remaining costs and equivalent output.
