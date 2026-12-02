# AGENTS.md

Open-source responsive component registry for `shadcn/ui` targeting Base UI (`@base-ui/react`).

## Release status

`pre-release` (no external installed base).

## Boundaries

- Target `@base-ui/react` exclusively for all primitives and drawers; do not introduce `@radix-ui/*`, `vaul`, `motion/react`, or `cmdk` dependencies.
- Author registry code under `registry/base/` by wrapping unmodified official `shadcn/ui` (Base UI) primitives (per [ADR-0002](docs/adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md), with documented exceptions) to adapt across **Breakpoints** into **Native Surface**, **Drawer**, and **Sheet** (plus **Input Capability** for **Hybrid Components**).
- Treat `src/components/ui/` as read-only stock `shadcn/ui` CLI output; never edit files there directly.

## Verification

- After editing manifests or files under `registry/base/`, run `pnpm registry:sync` before verification — `pnpm registry:validate` and `pnpm registry:check` are read-only and fail on a stale `registry.json`.
- Quick gate: `pnpm check:t1` (Prettier, ESLint with `@shadcn/lint`, `pnpm deslop`, `tsc`, `registry:validate`, `registry:check`, unit tests). Ready gate: `pnpm check:t2` (adds Playwright/axe `test:browser`, `registry:build`, `verify:cli`, `build`). Multi-style gate: `pnpm check:t3`.
- Fix `deslop-please` findings from first principles along the unidirectional layers (`lib/` <- `hooks/` <- `ui/` <- `examples/`, `dev/` -> `registry/` -> `src/`); keep `.deslop-please.allow` limited to read-only stock `src/components/ui/`.

## Agent skills

### Issue tracker

When creating, reading, triaging, or tracking issues or specs in `Jbmanllr/shadcn-extended`, use the `gh` CLI and read [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

When applying or mapping triage labels, use the default five-role vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`) defined in [docs/agents/triage-labels.md](docs/agents/triage-labels.md).

### Domain docs

Before exploring the codebase, naming domain concepts, or proposing architectural changes, check the single-context layout (`GLOSSARY.md` and `docs/adr/` at the repo root) per [docs/agents/domain.md](docs/agents/domain.md).

## TypeScript

- Before reading or editing `.ts` or `.tsx` files, read and follow [typescript-best-practices](/Users/jb/.agents/skills/typescript-best-practices/SKILL.md).

## React

- When writing, reviewing, or refactoring React web code, read and follow [vercel-react-best-practices](/Users/jb/.agents/skills/vercel-react-best-practices/SKILL.md).
- When creating components or changing effects, read and follow [writing-react-effects](/Users/jb/.agents/skills/writing-react-effects/SKILL.md).
- When designing component interfaces, compound components, or context providers, read and follow [vercel-composition-patterns](/Users/jb/.agents/skills/vercel-composition-patterns/SKILL.md).

## shadcn/ui

- Before adding, updating, customizing, wrapping, or reviewing shadcn/ui components, forms, or registries, read and follow both [shadcn](/Users/jb/.agents/skills/shadcn/SKILL.md) and [shadcn-guardrails](/Users/jb/.agents/skills/shadcn-guardrails/SKILL.md).
