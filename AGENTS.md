# AGENTS.md

**shadcn-extended** is an open-source modular adaptive component registry for `shadcn/ui` Base UI (`@base-ui/react`).

## Release status

`pre-release` (no external installed base).

## Orientation

- Before exploring the codebase, naming domain concepts, or proposing architectural changes, read `GLOSSARY.md` and relevant ADRs in `docs/adr/` (including [ADR-0017](docs/adr/0017-modular-architecture-and-rebrand.md), [ADR-0018](docs/adr/0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), and [ADR-0019](docs/adr/0019-composable-adaptive-unification-and-wrapper-retirement.md)) per [docs/agents/domain.md](docs/agents/domain.md).
- When authoring or reviewing code (including `code-review`), enforce the judgement rules in [CODING_STANDARDS.md](CODING_STANDARDS.md).

## Boundaries

- Use `@base-ui/react` for primitives and drawers. [ADR-0033](docs/adr/0033-adobe-date-and-time.md) limits the React Aria exception to date and time controls. `pnpm registry:check` enforces these boundaries.
- Author registry code under `registry/core/` (style-agnostic libraries, 13 public hooks, and headless Brick 1 providers `Adaptive` / `ByInput` / `ResponsiveProvider` enforced by Core Purity Rules C1–C3) and `registry/shadcn/` (`shadcn-extended` **Style Target**: 22 unprefixed public UI components—additive control/layout/overlay/menu/navigation bricks plus standalone domain pickers & 4-edge navigation bars—10 internal UI foundations, 2 opt-in `registry:style` items (`adaptive-overlay-css`, `patterns`), and 24 runnable demos) by wrapping unmodified official `shadcn/ui` (Base UI) primitives (per [ADR-0002](docs/adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0017](docs/adr/0017-modular-architecture-and-rebrand.md), [ADR-0018](docs/adr/0018-adaptive-three-brick-architecture-and-surface-split-foundations.md), and [ADR-0019](docs/adr/0019-composable-adaptive-unification-and-wrapper-retirement.md), with documented exceptions). Install UI files under `@ui/shadcn-extended/` per [ADR-0031](docs/adr/0031-shadcn-extended-ui-namespace.md).
- Treat `src/components/ui/`, `src/hooks/use-mobile.ts`, `src/hooks/use-highlighted-code.ts`, and `src/lib/highlighter.tsx` as read-only upstream output. Regenerate with the pinned shadcn CLI. The docs and tests share the root Nova primitives per [ADR-0023](docs/adr/0023-single-nova-docs.md).

## Verification

- The quality bar lives in the [Quality register](docs/testing.md#quality-register). The project has no CONSTRAINTS.md. Read the register before writing code on a shared path. Follow its rules for limit changes. Tighten a limit in the same pull request. Loosen it only with the owner.
- After editing manifests or files under `registry/core/` or `registry/shadcn/`, run `pnpm registry:sync` before verification — `pnpm registry:validate` (freshness + shadcn schema) and `pnpm registry:check` (freshness + full invariants) are read-only and fail on a stale `registry.json`.
- When running tests, CI watches, local fallback gates on Actions billing limits, or `pnpm dev:clean`, follow [docs/testing.md](docs/testing.md) for verification tiers (root T0–T3 and docs `pnpm docs:check:t1` / `pnpm docs:check:t2`), targeted browser commands, and visual regression helpers.
- When adding files, splitting modules, editing showcase demos, or fixing `pnpm deslop` findings, follow [docs/agents/domain.md](docs/agents/domain.md) for layer direction, structural budgets, and shared demo landmark/heading rules.
- Keep `.deslop-please.allow` limited to read-only stock `src/components/ui/`. Refactor authored code rather than adding suppressions.

## Agent skills

### Issue tracker

When creating, reading, triaging, or tracking issues or specs in `Jbmanllr/shadcn-extended`, use the `gh` CLI and read [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

When applying or mapping triage labels, use the default five-role vocabulary in [docs/agents/triage-labels.md](docs/agents/triage-labels.md).
