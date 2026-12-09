# AGENTS.md

Open-source modular adaptive component ecosystem (**Systheme**) whose `shadcn/ui` Base UI (`@base-ui/react`) **Style Target** is `shadcn-systheme`.

## Release status

`pre-release` (no external installed base).

## Orientation

- Before exploring the codebase, naming domain concepts, or proposing architectural changes, read `GLOSSARY.md` and relevant ADRs in `docs/adr/` (including [ADR-0017](docs/adr/0017-systheme-modular-architecture-and-rebrand.md)) per [docs/agents/domain.md](docs/agents/domain.md).
- When authoring or reviewing code (including `code-review`), enforce the judgement rules in [CODING_STANDARDS.md](CODING_STANDARDS.md).

## Boundaries

- Target `@base-ui/react` exclusively for all primitives and drawers (forbidden packages are blocked by `pnpm registry:check`).
- Author registry code under `registry/core/` (style-agnostic libraries, hooks, and headless providers enforced by Core Purity Rules C1–C3) and `registry/shadcn/` (`shadcn-systheme` **Style Target**: `Systheme*` adaptive wrappers, 7 unprefixed components, and demos) by wrapping unmodified official `shadcn/ui` (Base UI) primitives (per [ADR-0002](docs/adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md) and [ADR-0017](docs/adr/0017-systheme-modular-architecture-and-rebrand.md), with documented exceptions) to adapt across **Breakpoints** into **Native Surface**, **Drawer**, and **Sheet** (plus **Input Capability** for **Hybrid Components**).
- Treat `src/components/ui/`, `src/hooks/use-mobile.ts`, `src/hooks/use-highlighted-code.ts`, `src/lib/highlighter.tsx`, and synced `apps/docs/src/{styled-ui/,styles/style-*.css}` as read-only upstream output (regenerate docs mirrors via `sync:styles`, never hand-edit).

## Verification

- After editing manifests or files under `registry/core/` or `registry/shadcn/`, run `pnpm registry:sync` before verification — `pnpm registry:validate` (freshness + shadcn schema) and `pnpm registry:check` (freshness + full invariants) are read-only and fail on a stale `registry.json`.
- When running tests, CI watches, local fallback gates on Actions billing limits, or `pnpm dev:clean`, follow [docs/testing.md](docs/testing.md) for verification tiers (root T0–T3 and docs `pnpm docs:check:t1` / `pnpm docs:check:t2`), targeted browser commands, and visual regression helpers.
- When adding files, splitting modules, editing showcase demos, or fixing `pnpm deslop` findings, follow [docs/agents/domain.md](docs/agents/domain.md) for layer direction, structural budgets, and shared demo landmark/heading rules.
- Keep `.deslop-please.allow` limited to read-only stock `src/components/ui/` (and `apps/docs/.deslop-please.allow` limited to synced `apps/docs/src/styled-ui/`); refactor authored code rather than adding suppressions.

## Agent skills

### Issue tracker

When creating, reading, triaging, or tracking issues or specs in `Jbmanllr/systheme`, use the `gh` CLI and read [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

When applying or mapping triage labels, use the default five-role vocabulary in [docs/agents/triage-labels.md](docs/agents/triage-labels.md).
