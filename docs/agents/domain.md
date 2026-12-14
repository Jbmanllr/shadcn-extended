# Domain Docs

How agents should consume this repo's domain documentation, layer boundaries, structural budgets, and showcase demo rules.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in.
- Before work that runs on a shared path, read the [shared paths inventory](../adr/0022-shared-path-cost-contracts.md#shared-paths), the relevant path's cost contract and its rows in the [Quality register](../testing.md#quality-register).

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (`@base-ui/react/autocomplete` command engine), but worth reopening because…_

## Repository layout

Follow the [dependency direction](../architecture.md#dependency-direction). The docs and examples use public UI entry points, including `Adaptive` and `ByInput` in Core. A Style Target can depend on Core and its own foundations. Sibling targets cannot import one another. Install UI under `@ui/shadcn-extended/` per [ADR-0031](../adr/0031-shadcn-extended-ui-namespace.md). Within `registry/`, use `@/*` aliases for cross-file imports. Keep package imports on their published subpaths.

[ADR-0024](../adr/0024-workspace-dependencies.md) separates the workspace import graph from the registry installation graph. Check both when moving a module. [ADR-0017](../adr/0017-modular-architecture-and-rebrand.md) and [ADR-0018](../adr/0018-adaptive-three-brick-architecture-and-surface-split-foundations.md) define Core Purity Rules C1–C3.

- **Style Target** (defined exclusively in [ADR-0017](../adr/0017-modular-architecture-and-rebrand.md) and here, never in `GLOSSARY.md`): a sibling presentation layer under `registry/<target>/`—currently `registry/shadcn/` shipped as `shadcn-extended`, with future sibling targets such as pure `tailwind`, pure `css`, or Google Stitch `DESIGN.md`/CSS tokens—pairing `registry/core/` with one styling ecosystem via flat registry assembly, zero cross-target imports, and zero runtime styling adapters.
- **Stock Primitive** (also **Host Primitive**; defined exclusively in [ADR-0002](../adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0018](../adr/0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), and here, never in `GLOSSARY.md`): an unmodified upstream `shadcn/ui` Base UI component file in `src/components/ui/` wrapped by `registry/shadcn/` across **Native Surfaces**, **Drawers**, and **Sheets** alike, distinct from a component's domain **Native Surface** (which may have no stock counterpart, such as a docked inspector panel).
- Date and time controls use React Aria and `@internationalized/date` under [ADR-0033](../adr/0033-adobe-date-and-time.md). Other controls and all drawers retain Base UI.
- `registry/core/lib/` — `.ts`-only style-agnostic pure TypeScript engines, overlay contracts (`lib/overlay/`: `adaptive-handle.ts`, `overlay-surface-contract.ts`), state primitives, RSC-safe leaves (`lib/{navigation,overlay,pickers,runtime}/`), and co-located leaf store/context hooks (`keyboard-shortcut-store`, `bar-retraction-lock-context`, `input-capability-context`, `responsive-config-context`) when strict isolation forbids pulling `hooks/` (Rules C1–C3 enforced by `scripts/lib/core-purity-invariants.mjs` + `eslint.config.js`; `import type` `@base-ui/react/*` subpaths and headless `react-day-picker` helpers permitted).
- `registry/core/hooks/` — `.ts`-only style-agnostic reactive TypeScript hooks (`13` public hooks including `use-breadcrumb-collapse` and `use-staged-value`, plus grouped internal navigation hooks under `hooks/navigation/`) depending on React, `registry/core/lib/` and `registry/core/hooks/`.
- `registry/core/providers/` — style-agnostic headless React components and providers: public Brick 1 `registry:ui` branch primitives `adaptive.tsx` (`@ui/shadcn-extended/adaptive.tsx`) and `by-input.tsx` (`@ui/shadcn-extended/by-input.tsx`, classified into `"layout"` in docs), plus headless `responsive-provider.tsx` (`@ui/shadcn-extended/responsive-provider.tsx`), depending only on `react`, `registry/core/hooks/`, and `registry/core/lib/` (zero intrinsic DOM/SVG JSX or `className`/`style`).
- `registry/shadcn/ui/foundation/` — shared internal `shadcn/ui` foundation (`selection-commit.tsx`; may import only `core/{lib,hooks,providers}/`, `shadcn/ui/foundation/`, and stock `src/components/ui/`).
- `registry/shadcn/ui/{controls,layout,overlays,menus,navigation,pickers}/` — 22 `shadcn`-target public components (`Checkbox` under `ui/controls/`, `Section` under `ui/layout/`, `AlertDrawer`, `DrawerKeyboardShell`, `Drilldown` under `ui/overlays/`, `MenuList` under `ui/menus/`, `ActionBar`, `BreadcrumbOverflowList`, `NavLink` and `NavSection` (`nav-entries`), `NavList`, `NavigationMenuOverflowList`, `Navbar`, `ScrollProgress` under `ui/navigation/`, and `CommandPanel`, `DateField`, `DatePicker`, `DateRangePicker`, `TimeField`, `DateTimePicker`, `FacetedFilter`, `TimePicker`, `TimeRangePicker` under `ui/pickers/`, combining with Brick 1 `Adaptive` and `ByInput` in `registry/core/providers/` for `24` public UI components across six categories `controls`, `layout`, `overlays`, `menus`, `navigation`, `pickers`) plus intra-family internal foundations (`nav-indicator-classes.ts`, `overflow-list.tsx`, `ui/navigation/navbar/`, `ui/pickers/{datetime,facets,shared,time}/`) and `registry/shadcn/styles/` (`2` zero-JS `registry:style` items `adaptive-overlay-css` and `patterns`; `89` total registry items assembled into flat root `registry.json`: `24` public UI, `10` internal UI, `2` styles, `24` demos, `13` hooks, `16` lib).
- `registry/shadcn/examples/` — 24 runnable registry demos (`action-bar-demo`, `adaptive-demo`, `alert-drawer-demo`, `breadcrumb-overflow-list-demo`, `by-input-demo`, `command-panel-demo`, `date-field-demo`, `date-picker-demo`, `date-range-picker-demo`, `time-field-demo`, `date-time-picker-demo`, `drawer-keyboard-shell-demo`, `drilldown-demo`, `extended-checkbox-demo`, `faceted-filter-demo`, `menu-list-demo`, `nav-entries-demo`, `nav-list-demo`, `navbar-demo`, `navigation-menu-overflow-list-demo`, `scroll-progress-demo`, `section-demo`, `time-picker-demo`, `time-range-picker-demo`; top `shadcn` target layer).
- `src/components/ui/`, `src/hooks/use-mobile.ts`, `src/hooks/use-highlighted-code.ts`, and `src/lib/highlighter.tsx` — stock `shadcn/ui` CLI output (read-only; only the Base UI primitives and helpers needed by the registry, site, demos and tests).
- `apps/docs/` — `@shadcn-extended/docs`, static Fumadocs Base UI documentation site, catalog of 24 public shadcn-extended components in six categories, interactive recipes, `/preview/*` simulator, and `/playgrounds/*` workbenches (`apps/docs/ -> registry/ -> src/`). The docs and tests resolve `@/components/ui/*` directly to the root Nova primitives per [ADR-0023](../adr/0023-single-nova-docs.md). The [boot script](../../apps/docs/src/lib/boot-script.ts) applies the initial theme before paint. [The root](../../apps/docs/src/root.tsx) handles theme query changes. [Preferences](../../apps/docs/src/lib/preferences.ts) defines the supported values and storage keys. Each preview iframe owns its document.

## Structural budgets & showcase coupling

- **`deslop-please` hard limits** (enforced on `ts` and `js`, including `tests/`, `scripts/`, and `apps/docs/`):
  - **2,000 lines/file** — plan `-core` / `-parts` / `-content` / `-controls` / `-root` / `-items` splits (or test suite splits) around ~1,500 lines (near-cap hotspots: `registry/core/lib/navigation/bar-axis-engine.ts`, `apps/docs/src/playgrounds/adaptive-builder/codegen/recipe.ts`).
  - **15 members/directory** — count source files and subdirectories holding source files. Exclude `.d.mts` declarations. Check the directory before adding a file. Near the cap, move at least two existing files into a cohesive subdirectory first. Update the corresponding registry aliases in `tsconfig.json` under `compilerOptions.paths`. [The alias plugin](../../scripts/lib/vite-aliases.mjs) reads these paths for Vitest and the docs app. Keep consumer `@ui/shadcn-extended/` and `@lib/` manifest targets unchanged.
- **Shared showcase smoke & docs demos:** all 24 shipped demos mount together in `tests/components/foundation/showcase-smoke.test.tsx` under `<h1> -> <h2> (tier) -> <h3> (DemoCard)` and render inside `apps/docs/` previews. Keep every demo's ARIA landmark `aria-label` globally unique per role (component-scoped, e.g. `"Workspace"` rather than `"Primary"` — enforced in `tests/unit/registry/registry-docs.test.ts`), and start embedded demo headings at `<h4>` (or `render={<h4 />}`).
