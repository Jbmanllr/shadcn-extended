# Systheme architecture map

Start with the [domain vocabulary](../GLOSSARY.md), [layer rules](agents/domain.md) and [decisions](adr/). The [work log](agents/architecture-progress.md) records the audit baseline and remaining choices.

## Dependency direction

Run `node scripts/dependency-graph.mjs` at the repository root for the file-level graph. The JSON `imports` object maps each Git-visible TypeScript or JavaScript file outside root dot directories to its direct dependencies. Resolved workspace modules use repository paths. Package imports, raw text, CSS and unresolved generated inputs retain their specifiers. The command reports cycles on stderr and exits nonzero. The graph covers literal imports, type references, re-exports and the preview route’s single-pattern lazy recipe glob. Run `pnpm --filter @systheme/docs prepare-registry` first to include generated catalog and demo modules. It cannot infer runtime-computed imports, framework routing or filesystem reads.

Read arrows as “uses”. A module can skip layers while respecting the same direction. The diagram groups modules by responsibility. The installer uses a different graph. Each item in [registry.json](../registry.json) lists the files it owns, external packages and other registry items it installs.

```mermaid
flowchart TD
  routes[Docs routes and shell] --> views[Components, playgrounds and recipes]
  routes --> catalog[Catalog and site libraries]
  views --> catalog
  views --> demos[Examples]
  views --> ui[Style Target UI]
  catalog --> families[Families and generated catalog]
  families --> demos
  demos --> ui
  ui --> stock[Root Nova primitives]
  ui --> foundation[Selection Commit UI]
  views --> providers[Adaptive, ByInput, ResponsiveProvider]
  providers --> hooks[Core hooks]
  ui --> hooks
  foundation --> core[Core libraries]
  hooks --> core
  core --> time[Time package subpaths]
  ui --> time
  build[Static build] --> catalog
  build --> content[MDX, examples and generated sources]
  prepare[Docs preparation] --> assembly[Registry assembly and rewriting]
  assembly --> manifests[Item manifests]
  checks[Registry checks] --> assembly
  checks --> scanner[Source scanner]
```

[ADR-0017](adr/0017-systheme-modular-architecture-and-rebrand.md) sets the layer rules. [ADR-0019](adr/0019-composable-adaptive-unification-and-wrapper-retirement.md) retires the older wrapper taxonomy. [ADR-0023](adr/0023-single-nova-docs.md) replaces the docs mirrors with the same CLI-owned stock files that tests load. Consumer installs still target the consumer's own primitives. Historical counts and retired names in earlier decisions describe those revisions.

## State and change ownership

| Change                                                | Authoritative module and interface                                                                                                             | State lifetime and constraints                                                                                                                                                                                                                                             |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wall Time, Time Range, DST Disambiguation, Hour Cycle | `packages/time/src/{grid,range,dst,format}.ts` via the four package exports                                                                    | Pure calculations and bounded formatter caches. No React or browser dependency. Calendar adapters in Core translate to host dates.                                                                                                                                         |
| Breakpoint or Input Capability                        | `responsive-config` defaults, `responsive-engine` Resolution Cascade, `media-query-store`, `use-responsive-surface` and `use-input-capability` | Provider supplies SSR values. Branches share compiled tables and media subscriptions. An empty branch differs from an unspecified tier.                                                                                                                                    |
| Edge Direction and drawer swipes                      | `runtime-primitives`, `responsive-engine` and `overlay-surface-contract`                                                                       | One table maps anchors to stock swipe directions and back. The engine shares frozen variants. The contract owns change details and final focus. The hook keeps the documented exports.                                                                                     |
| Overlay Session                                       | `use-adaptive-overlay` with Core's overlay focus, safety, branch and handle modules                                                            | One controller above the changing Surface. A controlled owner can veto close. A Surface Swap transfers focus and retains the opening policy. The host owns native transitions.                                                                                             |
| Selection                                             | `selection-commit-core`, `selection-commit`, `picker-form-field`, `picker-shell` and picker roots                                              | Serialize committed values only. Keep Staged Draft and Partial Selection separate. The independent `useStagedValue` has no registry dependencies. `useAdaptiveSelection` handles cardinality across controls.                                                              |
| Time picker labels and validity                       | Internal `time-picker-base` and family controllers                                                                                             | The root publishes trigger presence to Panel subscribers. Explicit labels win. Mounted triggers own the shared root label. Date Time tracks the validity owner and Now separately. Time Range updates both validity owners together.                                       |
| Menu List, Nav List and Drilldown                     | `menu-list`, `nav-entries`, `nav-list`, `use-drilldown`                                                                                        | A list chooses presentation. The stack owns path and return focus. Links retain their navigation semantics.                                                                                                                                                                |
| Navigation Overflow and width-based breadcrumbs       | `overflow-measurement` and the two public list hosts                                                                                           | One cache and observer per list. [OV1–OV6](testing.md#quality-register) constrain measurement. Count-based Breadcrumb Collapse has a separate input and policy.                                                                                                            |
| Bar Behavior, geometry and Nav Indicator              | `bar-axis-engine`, `scroll-state-store`, `bar-retraction-lock-context`, `use-nav-indicator`, Navbar                                            | Resolve geometry from configuration. Share scroll observations by container. Locks are re-entrant. Action Bar composes its own external overflow.                                                                                                                          |
| Keyboard movement                                     | `roving-core` and `picker-roving-navigation`                                                                                                   | Active option and typeahead state belong to the interacting list. Pickers add spatial navigation, scrolling, numeric and period input.                                                                                                                                     |
| Facets and data access                                | `facet-items`, `useAsyncFacetItems`, `useVirtualFacetList`                                                                                     | Consumer supplies the fetcher. Each hook owns its LRU, expiry, abort signal and request sequence. Query retry and pagination retry retain distinct state. Virtualization takes no ownership of fetching.                                                                   |
| Styling and accessibility                             | Stock Nova, target UI, `adaptive-overlay-css`, Drawer and alert manifests                                                                      | Preserve Base UI contracts. Functional CSS mirrors in `src/index.css` are checked against manifests. Test focus, gestures, layout and contrast in a browser.                                                                                                               |
| Docs content and discovery                            | MDX, per-item manifests, `prepare-registry`, family taxonomy and catalog modules                                                               | Source metadata drives generated catalog, demos and sources. The static build renders routes, search, Markdown and SEO. Audit published artifacts independently.                                                                                                           |
| Manual installation                                   | `InstallTabs`, `lib/catalog/installation.ts` and `lib/catalog/dependency-source.ts`                                                            | The build computes dependency order in `build/registry-dependencies.ts`. Each disclosure owns open state and copy feedback. The page shares pending and successful responses by registry name. A failed read can be retried on reopen. A style item may contain CSS alone. |
| Docs state                                            | `root.tsx`, `preferences.ts`, `bookmarks.ts`, `package-manager-store.ts`, `preview-protocol.ts`                                                | Host owns theme, sidebar, direction and query sync. Storage can be unavailable. Bookmarks and package manager retain separate snapshots. Each preview owns its document and simulated input.                                                                               |
| Studio and recipes                                    | Adaptive builder catalog, model, stage and code generator, editable recipe files                                                               | The playground owns edits. The model resolves pairs and cascades. The stage renders them. Code generation emits copyable source. Check the preview and exported program together.                                                                                          |
| Hosting and configuration                             | `site-config-core.mjs`, `site-config.ts`, Vite definitions, registry build                                                                     | Validate environment and addressing before file changes. `cli-command.ts` selects registry targets. `families/package-manager.ts` owns the command grammar. CLI targets and rewritten dependencies can use different URL roots. A build may use local paths.               |
| Observability and recovery                            | Core development warnings, build diagnostics, audit and quality commands, heavy lock and E2E runner                                            | Deduplicate development warnings. Build failures propagate through exit status. Staging protects build output. Server readiness, port retry and stale lock recovery are process concerns.                                                                                  |
| Permissions                                           | Static Cloudflare assets, CI deployment job and preview cleanup workflow                                                                       | No application account database or login layer. CI starts with read access. Deployment owns scoped writes and Cloudflare credentials. Preview cleanup is limited to this repository's branches.                                                                            |

## Where to prove a change

- Exercise domain and store contracts in root Vitest. Use the existing browser projects for DOM behavior and the [device checklist](testing/adaptive-device-checks.md) for physical-device claims.
- For new registry files, update the owning manifest and run `pnpm registry:sync`. The scanner checks direct imports, dependency closure, layers, capability isolation, CSS and stock boundaries. Bundle fixtures check what survives tree shaking. The CLI fixtures install into real consumer layouts.
- Docs units check generated catalogs, exported recipes, preference persistence, routing and assets. The ready gate adds the static audit and browser journeys. Follow [testing policy](testing.md) for exact commands and scope.
