# Domain Docs

How agents should consume this repo's domain documentation, layer boundaries, structural budgets, and showcase demo rules.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root.
- **`docs/adr/`**: read ADRs that touch the area you're about to work in.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (`@base-ui/react/autocomplete` command engine), but worth reopening because…_

## Repository layout

Unidirectional 3-layer multi-target DAG: `apps/docs/ -> registry/<target>/examples/ -> registry/<target>/ui/{overlays,menus,navigation,pickers}/ -> registry/<target>/ui/foundation/ -> registry/core/providers/ -> registry/core/hooks/ -> registry/core/lib/ -> packages/time/` (all cross-file imports under `registry/` use `@/*` aliases, never relative paths; sibling `registry/<other-target>/` trees never import each other; `examples/` and `apps/docs/` import public component entry points, never internal split modules; `registry/core/` is statically enforced style-agnostic by Core Purity Rules C1–C3 per [ADR-0017](../adr/0017-systheme-modular-architecture-and-rebrand.md)).

- **Style Target** (defined exclusively in [ADR-0017](../adr/0017-systheme-modular-architecture-and-rebrand.md) and here, never in `GLOSSARY.md`): a sibling presentation layer under `registry/<target>/`—currently `registry/shadcn/` shipped as `shadcn-systheme`, with future sibling targets such as pure `tailwind`, pure `css`, or Google Stitch `DESIGN.md`/CSS tokens—pairing `registry/core/` with one styling ecosystem via flat registry assembly, zero cross-target imports, and zero runtime styling adapters.
- **Surface Module** (defined exclusively in [ADR-0018](../adr/0018-adaptive-three-brick-architecture-and-surface-split-foundations.md) and here, never in `GLOSSARY.md`): an isolated internal implementation module binding an adaptive component to one **Surface** (such as `drawer-surface`, `sheet-surface`, `action-sheet-drawer-surface`, or opt-in `action-sheet-sheet-surface`) with zero cross-surface imports, distinct from the domain **Surface** presentation form and from non-overlay `<Adaptive>` layout branches.
- **Stock Primitive** (also **Host Primitive**; defined exclusively in [ADR-0002](../adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0018](../adr/0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), and here, never in `GLOSSARY.md`): an unmodified upstream `shadcn/ui` Base UI component file in `src/components/ui/` wrapped by `registry/shadcn/` across **Native Surfaces**, **Drawers**, and **Sheets** alike, distinct from a component's domain **Native Surface** (which may have no stock counterpart, such as a docked inspector panel).
- `packages/time/` — `@systheme/time`, zero-dependency workspace package beneath the registry (`packages/time/ <- registry/core/ <- registry/<target>/`).
- `registry/core/lib/` — `.ts`-only style-agnostic pure TypeScript engines, state primitives, RSC-safe leaves (`lib/{navigation,pickers,runtime}/`), and co-located leaf store/context hooks (`keyboard-shortcut-store`, `responsive-filters-context`, `bar-retraction-lock-context`, `input-capability-context`) when strict isolation forbids pulling `hooks/` (Rules C1–C3 enforced by `scripts/lib/core-purity-invariants.mjs` + `eslint.config.js`; `import type` `@base-ui/react/*` subpaths and headless `react-day-picker` helpers permitted).
- `registry/core/hooks/` — `.ts`-only style-agnostic reactive TypeScript hooks depending only on `registry/core/lib/` and `registry/core/hooks/`.
- `registry/core/providers/` — style-agnostic headless React context providers (`responsive-provider.tsx`, consumer target `@ui/responsive-provider.tsx`) depending only on `react` and `registry/core/lib/` (zero intrinsic DOM/SVG JSX or `className`/`style`).
- `registry/shadcn/ui/foundation/` — shared internal `shadcn/ui` foundations (`responsive-menu-parts.tsx` 17 `/*#__PURE__*/` creators, zero top-level JSX purity, single-file pure `responsive-drilldown.tsx`; may import only `core/{lib,hooks,providers}/`, `shadcn/ui/foundation/`, and stock `src/components/ui/`).
- `registry/shadcn/ui/{overlays,menus,navigation,pickers}/` — 30 public components for `shadcn-systheme` (`23` `Systheme*` + `7` unprefixed) plus intra-family internal foundations (`nav-indicator-classes.ts`, `ui/navigation/navbar/`, `ui/pickers/{shared,date,time,datetime}/`; `98` total items assembled into flat root `registry.json`).
- `registry/shadcn/examples/` — 30 runnable registry demos (`23` `systheme-*-demo` + `7` unprefixed; top `shadcn` target layer).
- `src/components/ui/`, `src/hooks/use-mobile.ts`, `src/hooks/use-highlighted-code.ts`, and `src/lib/highlighter.tsx` — stock `shadcn/ui` CLI output (read-only; 63 Base UI primitives plus Shiki highlighting helpers).
- `apps/docs/` — `@systheme/docs`, static Fumadocs Base UI documentation site, 93-component unified visual catalog (30 `shadcn-systheme` + 63 stock across 9 families), 10 loader-free `/families*` interactive showcase routes (lazy-loaded per family under `apps/docs/src/families/` obeying the acyclic DAG `.generated <- families <- lib <- (components, build) <- routes`), `/preview/*` simulator, and `/playgrounds/*` workbenches (`apps/docs/ -> registry/ -> src/`; synced `apps/docs/src/styled-ui/` and `styles/style-*.css` mirror all 63 stock primitives via `sync:styles`, per [ADR-0016](../adr/0016-static-docs-site-and-multi-style-preview.md) and [ADR-0017](../adr/0017-systheme-modular-architecture-and-rebrand.md); `root.tsx` + `lib/style-preference.ts` are the single owner of host `<html>` style/scope/sidebar attributes and preference URL sync, while `/preview/*` owns its isolated iframe).

## Structural budgets & showcase coupling

- **`deslop-please` hard limits** (enforced on `ts` and `js`, including `tests/`, `scripts/`, and `apps/docs/`):
  - **2,000 lines/file** — plan `-core` / `-parts` / `-content` / `-controls` / `-root` / `-items` splits (or test suite splits) around ~1,500 lines.
  - **15 members/directory (source files + subdirectories holding source files)** — keep sub-families grouped (`registry/core/lib/`: `12/15`, `lib/navigation/`: `9/15`, `lib/pickers/`: `3/15`, `lib/runtime/`: `10/15`, `core/hooks/`: `11/15`, `core/providers/`: `1/15`; `registry/shadcn/ui/foundation/`: `10/15`, `ui/menus/`: `4/15` with `systheme-context-menu-core.tsx`, `ui/navigation/`: `11/15` with `nav-indicator-classes.ts` + `navbar/` at `5/15`, `ui/overlays/`: `7/15`, `ui/pickers/`: `12/15` across `combobox: 4/15`, `date: 5/15`, `datetime: 9/15`, `facets: 8/15`, `shared: 6/15`, `time: 11/15`; `tests/unit/registry/`: `8/15` with `core-purity.test.ts` and `menu-treeshaking.test.ts`; `apps/docs/src/lib/`: `15/15`); before adding another file to a directory near the 15-member cap, move at least two existing files into a cohesive sub-family and add matching entries to `tsconfig.json` `compilerOptions.paths` (loaded by `scripts/lib/vite-aliases.mjs` for `vitest.config.ts` and `apps/docs/vite.config.ts`; consumer `@ui/`/`@lib/` manifest targets stay unchanged).
- **Shared showcase smoke & docs demos:** all 30 shipped demos mount together in `tests/components/foundation/showcase-smoke.test.tsx` under `<h1> -> <h2> (tier) -> <h3> (DemoCard)` and render inside `apps/docs/` previews. Keep every demo's ARIA landmark `aria-label` globally unique per role (component-scoped, e.g. `"Workspace"` rather than `"Primary"` — enforced in `tests/unit/registry/registry-docs.test.ts`), and start embedded demo headings at `<h4>` (or `render={<h4 />}`).
