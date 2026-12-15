# shadcn-extended architecture

A consumer installs selected source files into a Base UI project. The installed files use the project's aliases, primitives and theme. The temporal controls use React Aria and @internationalized/date. The static docs site is another consumer and also publishes the registry. A change can therefore affect source imports, installed contents, retained JavaScript and copied examples differently.

## Dependency direction

Arrows group source dependencies by consumer. The file-level queries below include tooling and individual test imports. This map was rebuilt from tracked files, TypeScript resolution, manifests and the workspace scripts starting at `a4f81f68` and refreshed after the closed rounds in the [work log](agents/architecture-progress.md). Direct edges matter. In particular, pickers consume Adobe values directly and a demo can compose stock primitives without a registry wrapper.

```mermaid
flowchart TD
  site[Docs routes, previews and components] --> recipes[Recipes and playgrounds]
  site --> generated[Generated catalog, sources and demos]
  generated --> demos[Registry examples]
  recipes --> generated
  recipes --> demos
  recipes --> ui[Style Target UI]
  demos --> ui
  site --> ui
  detector[Optional GridIntersections] --> grid[Grid]
  demos --> detector
  demos --> grid
  grid --> corners[CornerMarks]
  container[Container] --> corners
  demos --> container
  ui --> stock[Stock Nova and src/lib/utils]
  ui --> core[Core hooks and libraries]
  demos --> providers[Adaptive, ByInput, ResponsiveProvider]
  site --> providers
  site --> stock
  site --> core
  demos --> core
  demos --> stock
  recipes --> stock
  recipes --> providers
  providers --> core
  recipes --> core
  ui --> time[Adobe date and time]
  demos --> time
  recipes --> time
  build[Docs preparation and static build] --> registry[Registry assembly and manifest scan]
  build --> generated
  build --> recipes
  build --> content[MDX and recipe metadata]
  site --> addressing[CLI addressing policy]
  registry --> addressing
  checks[Unit, browser and CLI checks] --> registry
  checks --> tools[CSS syntax and process cleanup]
  audits[Docs static audit and E2E] --> tools
  checks --> time
  checks --> core
  checks --> site
  checks --> ui
```

Use these queries on the checkout to get every direct edge. Keep their results in scratch space. A stored graph would drift on the next import.

```sh
mkdir -p .scratch
node scripts/dependency-graph.mjs > .scratch/workspace.json
node --input-type=module > .scratch/install.json <<'JS'
import fs from 'node:fs'
import { normalizeRegistryDependencyName } from './scripts/lib/registry-scan.mjs'
const { items } = JSON.parse(fs.readFileSync('registry.json', 'utf8'))
const graph = Object.fromEntries(items.map(item => [
  item.name, (item.registryDependencies ?? []).map(normalizeRegistryDependencyName)
]))
console.log(JSON.stringify(graph, null, 2))
JS
```

- [Workspace scan](../scripts/dependency-graph.mjs) follows imports, re-exports, type references and literal lazy recipe globs. Query `imports[file]` for dependencies and filter values containing that file for direct callers. Run `pnpm --filter @shadcn-extended/docs prepare-registry` to include generated demos. Raw source text, stylesheets, virtual modules, arbitrary computed loads and router-generated types are outside the executable source census.
- [Item manifests](../registry/) own paths, targets, dependencies, CSS and install metadata. [Assembly](../scripts/build-registry.mjs) writes [registry.json](../registry.json). An install edge to a name outside the item set requests a stock primitive. The separate `dependencies` field identifies npm requirements. The 28 public UI items consist of 26 Style Target components and two headless entries, `Adaptive` and `ByInput`. One item can install multiple files. For example, `use-responsive-surface` installs `ResponsiveProvider`.
- [Registry checks](../scripts/check-registry-invariants.mjs) match imports to declared dependencies. [Capability isolation](../scripts/lib/capability-isolation.mjs) checks the installation closure. [Bundle tests](../tests/unit/registry/) measure what the bundler retains. An acyclic import graph alone proves neither of the latter two properties.

[ADR-0031](adr/0031-shadcn-extended-ui-namespace.md) places all shadcn-extended UI under `@ui/shadcn-extended/`. The `extended-checkbox` registry item installs `shadcn-extended/checkbox.tsx` next to the stock dependency at `checkbox.tsx` in the consumer's UI directory. Both export `Checkbox`.

## Build and runtime boundaries

The private pnpm workspace uses TypeScript and ES modules. React 19 and Base UI provide component behavior. Tailwind and the root Nova primitives supply presentation. Vite, React Router and Fumadocs compile the site and MDX to Cloudflare static assets. The browser reads [addressing rules](../scripts/lib/registry-addressing.mjs) and generated metadata. Only tools load the [source scanner](adr/0026-module-references.md). Both workspaces share [lint policy and verification utilities](adr/0030-workspace-verification.md). [ADR-0019](adr/0019-composable-adaptive-unification-and-wrapper-retirement.md) explains why composition replaced the wrappers. [ADR-0023](adr/0023-single-nova-docs.md) explains the single Nova source.

## State and change ownership

| Change                                    | Authority and public entry                                                                                                                                                                                                         | State lifetime and constraints                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Grid placement and Guide Clipping         | [Grid](../registry/shadcn/ui/layout/grid/), [placement rules](adr/0032-grid-guides.md)                                                                                                                                             | The server can render guides and cells without client measurement. Container Breakpoints use the available width. [CornerMarks](adr/0035-corner-mark-cost-contract.md) owns shared decoration for standalone use, Container and Grid.                                                                                                            |
| Automatic Intersection Detection          | [GridIntersections](../registry/shadcn/ui/layout/grid-intersections/), [cost contract](adr/0036-grid-intersection-cost-contract.md)                                                                                                | Each enabled grid shares one coordinator and one geometry result across detectors. Changes to mark priority reuse geometry. The base Grid imports no detector.                                                                                                                                                                                   |
| Wall Time, Time Range, DST Disambiguation | [Date and time controls](guides/date-and-time.mdx) use React Aria and @internationalized/date                                                                                                                                      | [ADR-0033](adr/0033-adobe-date-and-time.md) separates local values, drafts and zoned instants.                                                                                                                                                                                                                                                   |
| Breakpoint and Input Capability           | [responsive-config](../registry/core/lib/runtime/responsive-config.ts), [responsive-engine](../registry/core/lib/responsive-engine.ts), [Core hooks](../registry/core/hooks/) and [providers](../registry/core/providers/)         | The provider scopes configuration and SSR defaults. The media store releases a query's listener with its last subscriber. Adaptive and ByInput select branches independently.                                                                                                                                                                    |
| Edge Direction and keyboard interaction   | [runtime primitives](../registry/core/lib/runtime/runtime-primitives.ts), [overlay contract](../registry/core/lib/overlay/overlay-surface-contract.ts), [roving core](../registry/core/lib/runtime/roving-core.ts)                 | Surface-specific defaults determine edge and swipe. Roving policies handle wrapping and disabled items. The shortcut store routes keys outside editable targets according to its caller's policy.                                                                                                                                                |
| Overlay Session                           | [useAdaptiveOverlay](../registry/core/hooks/use-adaptive-overlay.ts) and [overlay helpers](../registry/core/lib/overlay/)                                                                                                          | Keep open state, intent, focus, scroll and Selection Commit policy above changing Surfaces. A controlled dismissal request can be declined. Standalone useStagedValue has no registry dependencies. Preserve the session through a Surface Swap per [ADR-0020](adr/0020-overlay-session-continuity.md).                                          |
| Selection and forms                       | [selection-commit-core](../registry/core/lib/selection-commit-core.ts), [foundation](../registry/shadcn/ui/foundation/selection-commit.tsx), [picker controls](../registry/shadcn/ui/pickers/)                                     | The caller owns a controlled committed value. The [picker root](adr/0029-picker-lifecycle.md) owns an uncontrolled one and manages Staged Draft and Partial Selection separately. Only committed values reach the form proxy. useAdaptiveSelection reconciles cardinality.                                                                       |
| Menus, commands and navigation            | [MenuList](../registry/shadcn/ui/menus/menu-list.tsx), [Drilldown](../registry/shadcn/ui/overlays/drilldown.tsx), [navigation](../registry/shadcn/ui/navigation/), [CommandPanel](../registry/shadcn/ui/pickers/command-panel.tsx) | useDrilldown owns the view stack. Menu and navigation sessions retain paths across presentations. CommandPanel uses Base UI Autocomplete. ActionBar leaves overflow composition to the caller.                                                                                                                                                   |
| Bar Behavior and Navigation Overflow      | [navigation engines](../registry/core/lib/navigation/) and [hooks](../registry/core/hooks/navigation/)                                                                                                                             | Container stores pool scroll work. Navbar owns Retraction Locks. One cache and observer per measured list. Fit from cached numbers on allocation changes per [ADR-0022](adr/0022-shared-path-cost-contracts.md). Count-based Breadcrumb Collapse is separate.                                                                                    |
| Facet data and retry                      | [useAsyncFacetItems](../registry/core/hooks/use-async-facet-items.ts), [facet model](../registry/core/lib/facet-items.ts), [FacetedFilter](../registry/shadcn/ui/pickers/facets/)                                                  | Caller supplies the loader. Each hook owns query, page cache, abort controllers and request identities. Retry initial query and load-more separately. [TanStack Virtual](adr/0034-tanstack-facet-virtualization.md) owns the visible window. The optional hook maps grouped rows to selectable items.                                            |
| Design and accessibility                  | [Stock primitives](../src/components/ui/), [style manifest](../registry/shadcn/styles/), [theme](../src/index.css)                                                                                                                 | Pinned CLI owns stock files. Style Target owns JSX and functional styles. CSS mirror checks protect consumer installs. Core purity and semantic token rules apply per [ADR-0017](adr/0017-modular-architecture-and-rebrand.md).                                                                                                                  |
| Site preferences and preview              | [preferences](../apps/docs/src/lib/preferences.ts), [boot script](../apps/docs/src/lib/boot-script.ts), [preview protocol](../apps/docs/src/lib/preview-protocol.ts)                                                               | Before paint the script uses shared keys and choices. Root reconciles URL theme. Package manager and bookmarks have separate storage subscriptions and fallback semantics. Each iframe owns its document.                                                                                                                                        |
| Publishing and discoverability            | [Docs preparation](../apps/docs/scripts/prepare-registry.mjs), [build modules](../apps/docs/src/build/), [site configuration](../apps/docs/src/lib/site-config-core.mjs)                                                           | SITE_ENV and SITE_URL govern origin and indexing. REGISTRY_ORIGIN, REGISTRY_CLI_ADDRESSING and REGISTRY_DEP_PREFIX govern CLI output. Registry build also supports local paths and REGISTRY_HOMEPAGE. Static Markdown, search and SEO artifacts derive from docs and recipes.                                                                    |
| Copyable code                             | [Recipes](../apps/docs/src/recipes/), [Studio](../apps/docs/src/playgrounds/adaptive-builder/), [source loading](../apps/docs/src/lib/catalog/dependency-source.ts)                                                                | Recipe metadata selects runnable source. Studio configuration drives preview and code generation. Both use the [catalog planner](../apps/docs/src/lib/catalog/installation.ts) per [ADR-0027](adr/0027-installation-planning.md). The source loader validates item identity and files, shares pending requests and evicts failed ones for retry. |
| Operations and trust                      | [Workflows](../.github/workflows/), [quality floor](../scripts/quality/floor.ts), [local heavy lock](../scripts/with-heavy-lock.mjs)                                                                                               | Static site and library have no application account service, database or authorization layer. Deployment credentials belong to CI. Browser storage and network payloads can fail. Diagnostics include development warnings, route errors, same-origin preview messages, build errors and test reports.                                           |

## Where to prove a change

1. Trace the public entry and its reverse imports. For registry work also check the owning manifest, installation closure and stock controls. Check the consumer aliases. [tsconfig](../tsconfig.json) drives [Vite resolution](../scripts/lib/vite-aliases.mjs).
2. Keep a domain rule in the lowest module that already has its inputs. Keep DOM and presentation in the consuming layer. Follow [coding standards](../CODING_STANDARDS.md) for controlled transitions, keyboard handling and render props. Check [domain guidance](agents/domain.md) before splitting files.
3. Edit manifests at their source. Regenerate registry.json with `pnpm registry:sync` after registry changes and again after integrating concurrent manifest edits. Never hand-merge generated item bodies. Rebuild docs artifacts from the same checkout.
4. If adding a decision, update the [README index](../README.md) and regenerate the public catalog with `pnpm registry:sync`. The registry docs test checks both links.
5. Use [testing tiers](testing.md) and [the quality register](testing.md#quality-register). Node proves pure logic, server rendering and graph contracts. jsdom covers client lifetimes. Browser checks cover real layout, focus, gestures and accessibility. CLI fixtures exercise installed projects.

See the [audit log and task pool](agents/architecture-progress.md) for evidence, alternatives and decisions.
