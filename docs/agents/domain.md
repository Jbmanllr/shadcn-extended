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

Unidirectional registry layers: `registry/shadcn/examples/ -> registry/shadcn/ui/{overlays,menus,navigation,pickers}/ -> registry/shadcn/ui/foundation/ -> registry/core/providers/ -> registry/core/hooks/ -> registry/core/lib/` (all cross-file imports under `registry/` use `@/*` aliases, never relative paths; `examples/` and `apps/docs/` import public component entry points, never internal split modules; `registry/core/` is statically enforced style-agnostic by Core Purity Rules C1–C3).

- `packages/time/` — `@shadcn-extended/time`, zero-dependency workspace package beneath the registry (`packages/time/ <- registry/core/ <- registry/shadcn/`).
- `registry/core/lib/` — style-agnostic pure TypeScript utilities, state primitives, RSC-safe leaves (`lib/runtime/`), and co-located leaf store/context hooks (`keyboard-shortcut-store`, `responsive-filters-context`, `bar-retraction-lock-context`, `input-capability-context`) when strict isolation forbids pulling `hooks/`.
- `registry/core/hooks/` — style-agnostic reactive TypeScript hooks depending only on `core/lib/` and other `core/hooks/`.
- `registry/core/providers/` — style-agnostic headless React context providers (`responsive-provider.tsx`) depending only on `core/lib/` and `core/hooks/` (zero DOM JSX or `className`/`style`; installs to consumer `@ui/`).
- `registry/shadcn/ui/foundation/` — shared internal `shadcn/ui` foundations (may import only `core/lib/`, `core/hooks/`, `core/providers/`, `shadcn/ui/foundation/`, and stock `src/components/ui/`).
- `registry/shadcn/ui/{overlays,menus,navigation,pickers}/` — public adaptive components for the `shadcn` Style Target.
- `registry/shadcn/examples/` — registry demo components (top `shadcn` target layer).
- `src/components/ui/`, `src/hooks/use-mobile.ts`, `src/hooks/use-highlighted-code.ts`, and `src/lib/highlighter.tsx` — stock `shadcn/ui` CLI output (read-only; 63 Base UI primitives plus Shiki highlighting helpers).
- `apps/docs/` — `@shadcn-extended/docs`, static Fumadocs Base UI documentation site, 93-component unified visual catalog (30 extended + 63 stock across 9 families), 10 loader-free `/families*` interactive showcase routes (lazy-loaded per family under `apps/docs/src/families/` obeying the acyclic DAG `.generated <- families <- lib <- (components, build) <- routes`), `/preview/*` simulator, and `/playgrounds/*` workbenches (`apps/docs/ -> registry/ -> src/`; synced `apps/docs/src/styled-ui/` and `styles/style-*.css` mirror all 63 stock primitives via `sync:styles`, per [ADR-0016](../adr/0016-static-docs-site-and-multi-style-preview.md); `root.tsx` + `lib/style-preference.ts` are the single owner of host `<html>` style/scope/sidebar attributes and preference URL sync, while `/preview/*` owns its isolated iframe).

## Structural budgets & showcase coupling

- **`deslop-please` hard limits** (enforced on `ts` and `js`, including `tests/`, `scripts/`, and `apps/docs/`):
  - **2,000 lines/file** — plan `-core` / `-parts` / `-content` / `-controls` / `-root` / `-items` splits (or test suite splits) around ~1,500 lines.
  - **15 members/directory (source files + subdirectories holding source files)** — keep sub-families grouped (such as `ui/pickers/{date,facets}/`, `lib/{navigation,runtime}/`, `tests/unit/foundation/runtime/`, and `tests/components/navigation/navbar/`); before adding another file to a directory near the 15-member cap, move at least two existing files into a cohesive sub-family and add matching entries to `tsconfig.json` `compilerOptions.paths` (loaded by `scripts/lib/vite-aliases.mjs` for `vitest.config.ts` and `apps/docs/vite.config.ts`; consumer `@ui/`/`@lib/` manifest targets stay unchanged).
- **Shared showcase smoke & docs demos:** all 30 shipped demos mount together in `tests/components/foundation/showcase-smoke.test.tsx` under `<h1> -> <h2> (tier) -> <h3> (DemoCard)` and render inside `apps/docs/` previews. Keep every demo's ARIA landmark `aria-label` globally unique per role (component-scoped, e.g. `"Workspace"` rather than `"Primary"` — enforced in `tests/unit/registry/registry-docs.test.ts`), and start embedded demo headings at `<h4>` (or `render={<h4 />}`).
