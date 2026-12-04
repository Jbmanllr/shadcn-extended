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

Unidirectional registry layers: `examples/ -> ui/{overlays,menus,navigation,pickers}/ -> ui/foundation/ -> hooks/ -> lib/` (all cross-file imports under `registry/base/` use `@/*` aliases, never relative paths; `examples/` and `dev/` import public component entry points, never internal split modules).

- `registry/base/lib/` — pure utilities and state primitives (leaf layer).
- `registry/base/hooks/` — reactive hooks depending only on `lib/` and other `hooks/`.
- `registry/base/ui/foundation/` — shared internal UI foundations (may import only `lib/`, `hooks/`, `ui/foundation/`, and stock `src/components/ui/`).
- `registry/base/ui/{overlays,menus,navigation,pickers}/` — public adaptive components.
- `registry/base/examples/` — registry demo components (top registry layer).
- `src/components/ui/` and `src/hooks/use-mobile.ts` — stock `shadcn/ui` CLI output (read-only).
- `dev/` — local showcase app (`dev/ -> registry/ -> src/`).

## Structural budgets & showcase coupling

- **`deslop-please` hard limits** (enforced on `ts` and `js`, including `tests/` and `scripts/`):
  - **2,000 lines/file** — plan `-core` / `-parts` / `-content` / `-controls` / `-root` / `-items` splits (or test suite splits) around ~1,500 lines.
  - **15 members/directory (source files + subdirectories holding source files)** — `registry/base/ui/pickers/`, `registry/base/lib/` (14 files + `navigation/`), `tests/unit/foundation/`, and `tests/components/navigation/` are at the 15-member cap; before adding another file to a full directory, move at least two existing files into sub-families (for example `pickers/{date,facets}/`, `lib/{overlay,pickers}/`) and add matching entries to `tsconfig.json` `compilerOptions.paths` (loaded by `vite.config.ts`; consumer `@ui/`/`@lib/` manifest targets stay unchanged).
- **Shared `dev/App.tsx` showcase page:** all shipped demos mount together under `<h1> -> <h2> (tier) -> <h3> (DemoCard)`. Keep every demo's ARIA landmark `aria-label` globally unique per role (component-scoped, e.g. `"Workspace"` rather than `"Primary"` — enforced in `tests/unit/registry/registry-docs.test.ts`), and start embedded demo headings at `<h4>` (or `render={<h4 />}`).
