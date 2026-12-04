# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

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

- `registry/base/lib/` — pure utilities and state primitives (leaf layer).
- `registry/base/hooks/` — reactive hooks depending only on `lib/` and other `hooks/`.
- `registry/base/ui/{foundation,overlays,menus,navigation,pickers}/` — shared and public adaptive components.
- `registry/base/examples/` — registry demo components (top registry layer).
- `src/components/ui/` — stock `shadcn/ui` CLI output (read-only).
- `dev/` — local showcase app (`dev/ -> registry/ -> src/`).

## Structural budgets & showcase coupling

- **`deslop-please` hard limits** (enforced on `ts` and `js`, including `tests/` and `scripts/`):
  - **2,000 lines/file** — plan `-core` / `-parts` / `-content` / `-controls` / `-root` / `-items` splits (or test suite splits) around ~1,500 lines.
  - **15 source files/directory** — `registry/base/ui/pickers/` is at 15/15 and `registry/base/lib/` is at 14/15; group into sub-families (for example `pickers/{date,facets}/`, `lib/{overlay,pickers}/`) on the next addition and add matching entries to `tsconfig.json` `compilerOptions.paths` (consumer `@ui/`/`@lib/` manifest targets stay unchanged).
- **Shared `dev/App.tsx` showcase page:** all 23 demos mount together under `<h1> -> <h2> (tier) -> <h3> (DemoCard)`. Keep every demo's ARIA landmark `aria-label` globally unique (component-scoped, e.g. `"Workspace"` rather than `"Primary"`), and start embedded demo headings at `<h4>` (or `render={<h4 />}`).
