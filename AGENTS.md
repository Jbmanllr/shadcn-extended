# AGENTS.md

Open-source responsive component registry for `shadcn/ui` targeting Base UI (`@base-ui/react`).

## Release status

`pre-release` (no external installed base).

## Orientation

- Before exploring the codebase, naming domain concepts, or proposing architectural changes, read `GLOSSARY.md` and relevant ADRs in `docs/adr/` per [docs/agents/domain.md](docs/agents/domain.md).
- When reviewing changes (including `code-review`), enforce the judgement rules in [CODING_STANDARDS.md](CODING_STANDARDS.md).

## Boundaries

- Target `@base-ui/react` exclusively for all primitives and drawers (forbidden packages are blocked by `pnpm registry:check`).
- Author registry code under `registry/base/` by wrapping unmodified official `shadcn/ui` (Base UI) primitives (per [ADR-0002](docs/adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md), with documented exceptions) to adapt across **Breakpoints** into **Native Surface**, **Drawer**, and **Sheet** (plus **Input Capability** for **Hybrid Components**).
- Treat `src/components/ui/` and `src/hooks/use-mobile.ts` as read-only stock `shadcn/ui` CLI output; never edit files there directly.
- Favor React 19 compound composition, render-time state derivation, split stable/volatile contexts, and event-driven mutations over prop-sync `useEffect`s or boolean prop proliferation (see [CODING_STANDARDS.md](CODING_STANDARDS.md) §§1, 6–8 and [ADR-0005](docs/adr/0005-tier2-selection-commit-and-picker-keyboard-hygiene.md)).

## Verification

- After editing manifests or files under `registry/base/`, run `pnpm registry:sync` before verification — `pnpm registry:validate` and `pnpm registry:check` are read-only and fail on a stale `registry.json`.
- When running tests, CI watches, local fallback gates on Actions billing limits, or `pnpm dev:clean`, follow [docs/testing.md](docs/testing.md) for verification tiers (root T0–T3 and docs `pnpm docs:check:t1` / `pnpm docs:check:t2`), targeted browser commands, and visual regression helpers.
- When adding files, splitting modules, editing showcase demos, or fixing `pnpm deslop` findings, follow [docs/agents/domain.md](docs/agents/domain.md) for layer direction, structural budgets, and shared demo landmark/heading rules.
- Keep `.deslop-please.allow` limited to read-only stock `src/components/ui/` (and `apps/docs/.deslop-please.allow` limited to synced `apps/docs/src/styled-ui/`); refactor authored code rather than adding suppressions.

## Agent skills

### Issue tracker

When creating, reading, triaging, or tracking issues or specs in `Jbmanllr/shadcn-extended`, use the `gh` CLI and read [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

When applying or mapping triage labels, use the default five-role vocabulary in [docs/agents/triage-labels.md](docs/agents/triage-labels.md).
