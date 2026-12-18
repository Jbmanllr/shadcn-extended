# Where a change belongs

Start with the artifact someone uses. The [registry](../registry/) ships editable source into a consumer’s project. The [documentation site](../apps/docs/) runs that source and publishes installation files, instructions and examples. A change to an import, an install dependency and a demo can therefore have three different effects.

## Dependency direction

An arrow means “imports from”. This diagram groups the allowed paths through the shipped code. The graph commands below trace individual files, tooling and tests.

```mermaid
flowchart TD
  routes[Site and preview routes] --> work[Playgrounds and recipes]
  routes --> catalog[Generated demo loaders]
  catalog --> examples[Runnable registry examples]
  routes --> ui[Public Style Target entries]
  work --> examples
  work --> ui
  examples --> ui
  examples --> providers[Adaptive, ByInput, ResponsiveProvider]
  work --> providers
  routes --> providers
  ui --> private[Style Target foundations and parts]
  ui --> stock[Stock Nova and host utilities]
  private --> stock
  routes --> stock
  examples --> stock
  work --> stock
  providers --> hooks[Core hooks]
  providers --> lib[Core libraries]
  hooks --> lib
  ui --> hooks
  ui --> lib
  private --> lib
  private --> hooks
  work --> hooks
  examples --> hooks
  routes --> hooks
```

- **Core** owns presentation-independent behavior. [Libraries](../registry/core/lib/) own pure decisions, store mechanics and context definitions. [Hooks](../registry/core/hooks/) bind them to React. [Providers](../registry/core/providers/) configure or select branches without styling them. The [purity checks](../scripts/lib/invariants/core-purity-invariants.mjs) enforce this boundary.
- **Style Target** code composes [unmodified stock components](../src/components/ui/) with Core and its own internal UI. Use the public component entry in examples, recipes and site code. Keep implementation parts local to their owner. A shared, installable foundation can still be private. The [scanner](../scripts/lib/registry-scan.mjs) identifies those items.
- **Consumer** code chooses a composition. For example, an Action Bar can host an overflow trigger without making a menu part of every Action Bar installation. Keep copied examples complete. [ADR-0019](adr/0019-composable-adaptive-unification-and-wrapper-retirement.md) explains the removal of adaptive wrappers.

### Trace a dependency

Run from the repository root. Docs preparation includes the otherwise ignored generated loaders. Use the clean-checkout scan without preparation when investigating whether a dependency comes from generation.

```sh
mkdir -p .scratch
pnpm --filter @shadcn-extended/docs prepare-registry
node scripts/dependency-graph.mjs > .scratch/workspace.json
```

Look up a path in `imports` for direct dependencies. For callers, find the keys whose arrays contain the path. Type references and re-exports count. The scanner expands literal Vite glob patterns, including arrays, exclusions and eager imports. Raw and URL views read assets. A filename-only lookup can also avoid importing the matching modules. Inspect arbitrary computed imports, plugin-specific aliases and transforms, virtual modules, CSS and generated router types separately. [TypeScript paths](../tsconfig.json) and the [Vite plugin](../scripts/lib/vite-aliases.mjs) determine how a consumer alias resolves in this workspace.

### Trace an installation

```sh
mkdir -p .scratch
node scripts/dependency-graph.mjs --installation > .scratch/installation.json
```

Look up an item name in `items`. Each entry lists direct `internal` item names, `host` stock components and normalized npm `packages`. Both commands write JSON to standard output and cycle diagnostics to standard error. A nonzero exit indicates failure. Use the [graph decision](adr/0024-workspace-dependencies.md) to distinguish a source cycle from an installation cycle.

1. Start at the item manifest. Each file has an owning item and a consumer target. A hook can install several files including a provider. The [installation namespace](adr/0031-shadcn-extended-ui-namespace.md) lets stock `checkbox` and `extended-checkbox` coexist even though both export `Checkbox`.
2. Follow internal registry dependencies, stock names and npm packages separately. A CSS-only edge can have no TypeScript import. [Assembly](../scripts/build-registry.mjs) produces the flat [index](../registry.json). Run `pnpm registry:sync` after registry edits. Keep authored rules in the manifest and verify the [stylesheet](../src/index.css) against that source.
3. [Registry checks](../scripts/check-registry-invariants.mjs) validate ownership, aliases, imports and dependency declarations. [Capability isolation](../scripts/lib/capability-isolation.mjs) checks the reachable installation. [Bundle tests](../tests/unit/registry/) inspect retained JavaScript. [CLI verification](../scripts/verify-cli-install.mjs) exercises installation in consumer projects.

## State and change ownership

### Interactive components

| Change                              | Edit here                                                                                                                                                                                                                                                                                                                         | State and lifetime                                                                                                                                                                                                                                                                                                                |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Breakpoint or Input Capability      | [Responsive configuration](../registry/core/lib/runtime/responsive-config.ts), [Resolution Cascade](../registry/core/lib/responsive-engine.ts), [media queries](../registry/core/lib/runtime/media-query-store.ts)                                                                                                                | ResponsiveProvider scopes defaults and the server snapshot. Adaptive selects by width, ByInput by pointer capability. The last subscriber releases a query listener. A missing branch below its first tier differs from the Default Fallback Surface.                                                                             |
| Overlay Session or Surface Swap     | [Controller](../registry/core/hooks/use-adaptive-overlay.ts), [handle and focus](../registry/core/lib/overlay/), [outside dismissal](../registry/core/hooks/use-overlay-outside-dismiss.ts)                                                                                                                                       | The owner can veto a request. Preserve intent, focus and Selection Commit during a swap. Route outside presses through the document’s stack. See [session continuity](adr/0020-overlay-session-continuity.md).                                                                                                                    |
| Selection or form submission        | [Temporal session & form proxy](../registry/shadcn/ui/pickers/shared/temporal-picker-core.tsx), [Temporal Picker](../registry/shadcn/ui/pickers/shared/temporal-picker.tsx)                                                                                                                                                       | The caller owns a controlled value. Otherwise the root owns it. Only committed values reach the form. Keep Partial Selection apart from a Staged Draft. The standalone [draft hook](../registry/core/hooks/use-staged-value.ts) has its own installation boundary.                                                                |
| Date, Wall Time or Time Range       | [Temporal controls](../registry/shadcn/ui/pickers/shared/temporal-picker.tsx), [time model](../registry/shadcn/ui/pickers/time/time-picker-model.ts), [time views & scroll wheel](../registry/shadcn/ui/pickers/time/time-picker-base.tsx), [instant resolution](../registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts) | React Aria owns field, listbox, wheel and calendar interaction. Immutable Adobe values retain date and clock inputs until bounds and DST Disambiguation allow a commit. [ADR-0033](adr/0033-adobe-date-and-time.md) limits this exception to temporal controls.                                                                   |
| Facet data                          | [Item model](../registry/core/lib/facet-items.ts), [query hook](../registry/core/hooks/use-async-facet-items.ts), [windowing hook](../registry/core/hooks/use-virtual-facet-list.ts)                                                                                                                                              | The consumer supplies the loader. Each hook owns its cache, invalidation and abort controllers. Retry the initial query and the next page independently. [TanStack Virtual](adr/0034-tanstack-facet-virtualization.md) owns the visible window.                                                                                   |
| Menu, navigation or command         | [Menu List](../registry/shadcn/ui/menus/menu-list.tsx), [Nav List](../registry/shadcn/ui/navigation/nav-list.tsx), [Drilldown](../registry/core/hooks/use-drilldown.ts), [Command Panel](../registry/shadcn/ui/pickers/command-panel.tsx)                                                                                         | `useDrilldown` stores the path, derived `lastPoppedView` and back-navigation guards ([ADR-0041](adr/0041-drilldown-seams-and-back-guards.md)); `<Drilldown>` owns focus restoration and orphan-view retreat. Menu and navigation compose that stack with their host. Command Panel delegates interaction to Base UI Autocomplete. |
| Bar Behavior or Navigation Overflow | [Bar axes](../registry/core/lib/navigation/bar-axis-engine.ts), [visibility](../registry/core/lib/navigation/bar-visibility.ts), [scroll runtime](../registry/core/lib/navigation/scroll-state-runtime.ts), [measurement](../registry/core/lib/navigation/overflow-measurement.ts)                                                | Scroll work is pooled by container. Navbar holds Retraction Locks. One observer and cache serve a measured list. Width-only updates reuse measurements. [Breadcrumb Collapse](../registry/core/hooks/use-breadcrumb-collapse.ts) works by count.                                                                                  |

### Layout and design

[Section](../registry/shadcn/ui/layout/section.tsx) groups content. [Container](../registry/shadcn/ui/layout/container.tsx) owns width and Frame Rails. Either can stand alone. [CornerMarks](adr/0035-corner-mark-cost-contract.md) draws shared decoration. The [style items](../registry/shadcn/styles/) provide optional overlay rules and patterns. The [stock source](adr/0023-single-nova-docs.md) is CLI-owned.

[Grid](../registry/shadcn/ui/layout/grid/) resolves placement for viewport or Container Breakpoints. The server can render guides and apply Guide Clipping without measuring the browser. The optional [GridIntersections](../registry/shadcn/ui/layout/grid-intersections/) depends on Grid. Its coordinator shares a result per enabled grid. Changing mark priority reuses that geometry. Read the [Grid design](adr/0032-grid-guides.md), [detector contract](adr/0036-grid-intersection-cost-contract.md) and [quality register](testing.md#quality-register) before changing this work.

## Build and runtime boundaries

| Stage   | Owner                                                                                                                                                                | Inputs, outputs and failure handling                                                                                                                                                                                                                                  |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prepare | [Registry preparation](../apps/docs/scripts/prepare-registry.mjs)                                                                                                    | Read the registry and authored docs. Generate catalog data, demo loaders and source references. Rebuild generated files locally.                                                                                                                                      |
| Compose | [Recipes](../apps/docs/src/recipes/), [Studio](../apps/docs/src/playgrounds/adaptive-builder/), [installation planner](../apps/docs/src/lib/catalog/installation.ts) | Preview and copied code consume the same configuration. The planner removes dependencies installed transitively. The [source loader](../apps/docs/src/lib/catalog/dependency-source.ts) shares pending requests and evicts failed ones for retry.                     |
| Publish | [Prerender](../apps/docs/react-router.config.ts), [build modules](../apps/docs/src/build/), [audit](../apps/docs/scripts/audit-static-build.mjs)                     | React Router and Fumadocs produce static HTML, Markdown and search data. Build tools emit sitemap, metadata and social cards. Check actual files against expected inputs, including preview pages.                                                                    |
| Run     | [Preferences](../apps/docs/src/lib/preferences.ts), [preview bridge](../apps/docs/src/lib/preview/bridge.ts)                                                         | Apply the initial theme before paint via the anti-FOUC boot script. The root handles URL changes. Each iframe owns its document and validates messages. Bookmarks and package manager preferences retain local in-memory snapshots when storage reads or writes fail. |

[Site configuration](../apps/docs/src/lib/site-config-core.mjs) reads `SITE_ENV` and `SITE_URL` for publication and indexing. `REGISTRY_ORIGIN`, `REGISTRY_CLI_ADDRESSING` and `REGISTRY_DEP_PREFIX` control installation addresses. The [prefix policy](../scripts/lib/registry-addressing.mjs) distinguishes hosted URLs, namespaces and local build paths. Registry assembly also accepts `REGISTRY_HOMEPAGE`.

The site serves static assets. It has no application account service, database or server-side permission model. The [workflows](../.github/workflows/) own deployment credentials and preview cleanup. Keep development warnings, route failures, local preview telemetry, build diagnostics and test reports in their respective environments.

### Editing a page or preview

- [Component metadata](../apps/docs/src/lib/catalog/metadata.ts) decodes the custom fields of an MDX page. [Category definitions](../apps/docs/src/shared/catalog.ts) supply the display order and labels. Keep these inputs independent of the catalog they produce.
- Add a [playground](../apps/docs/src/lib/catalog/playgrounds.ts) with its source paths so the sitemap can date it. Recipes and demos already have their own preview names. Register any [standalone frame](../apps/docs/src/lib/catalog/preview-demos.ts) with its host and route. The [static audit](../apps/docs/scripts/lib/expected-routes.mjs) derives expected pages before looking at emitted files.
- [Preview widths](../apps/docs/src/shared/breakpoints.ts) come from Core. Width labels use a 16px rem estimate. Inside the frame, media queries determine the active Breakpoint.

### Toolchain and enforcement

The [root package](../package.json) owns registry tooling and consumer verification. The [site package](../apps/docs/package.json) owns application dependencies and publication. Use the [pnpm workspace](../pnpm-workspace.yaml) and frozen [lockfile](../pnpm-lock.yaml) for both. The [workspace checker](../scripts/check-registry-invariants.mjs) verifies package membership and forbidden resolutions. Registry items declare the packages their consumers install independently of this workspace.

| Concern          | Mechanism                                                                                                                                                                                                                | Failure to investigate                                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Source direction | [Root lint](../eslint.config.js), [site lint](../apps/docs/eslint.config.js), [module analysis](../scripts/deslop-please.mjs) and [graph tests](../tests/unit/registry/invariants/registry-invariants-workspace.test.ts) | A package or directory can introduce a back edge even when no individual file has a cycle. Keep generated types upstream of shared data, then application logic, components and routes. |
| Shipped source   | [Registry assembly](../scripts/build-registry.mjs), [capabilities](../scripts/lib/capability-isolation.mjs) and the [CLI fixtures](../scripts/lib/verify-cli-fixtures.mjs)                                               | Check file ownership, target paths, style dependencies and optional code pulled into a consumer.                                                                                        |
| Runtime          | [Unit fixtures](adr/0025-unit-test-mounts.md), [production measurements](../tests/setup/layout/production.ts) and [browser tests](../tests/components/)                                                                  | Use Node for decisions and emitted artifacts, jsdom for mounted state and real browser engines for layout, input and paint.                                                             |
| Shared costs     | [Quality floor](../scripts/quality/check.ts), [limits](../scripts/quality/limits.ts), and [register](testing.md#quality-register)                                                                                        | Check the complete diff against the trusted base. Keep each counted operation with its owner.                                                                                           |
| Publication      | [Static audit](../apps/docs/scripts/audit-static-build.mjs) and [site journeys](../apps/docs/tests/browser/)                                                                                                             | Check expected pages, previews and assets. Social cards use [one PNG reader](../apps/docs/src/lib/seo/png-validator.ts) with separate cache and publication budgets.                    |

## Working in parallel

Split changes by the authority above. Coordinate edits to a public type, shared cost limit or consumer target before splitting callers across branches. Keep host primitives read-only. Reassemble the index after merging manifest changes. For a new ADR, link the latest entry from the [README](../README.md) and refresh the generated catalog.

Use the [testing policy](testing.md) for role-specific gates and the [work log](agents/architecture-progress.md) for this audit’s measurements, decisions and open work.
