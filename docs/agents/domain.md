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

Plan `-core` / `-parts` / `-content` / `-controls` / `-root` / `-items` module splits once a UI file approaches ~1,500 lines — ahead of the blocking 2,000-line `deslop-please` limit.
