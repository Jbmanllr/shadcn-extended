# AGENTS.md

Open-source responsive component registry for `shadcn/ui` targeting Base UI (`@base-ui/react`).

## Release status

`pre-release` (no external installed base).

## Orientation

- Before exploring the codebase, naming domain concepts, or proposing architectural changes, read `GLOSSARY.md` and relevant ADRs in `docs/adr/` per [docs/agents/domain.md](docs/agents/domain.md).
- When reviewing changes (including `code-review`), enforce the judgement rules in [CODING_STANDARDS.md](CODING_STANDARDS.md).

## Boundaries

- Target `@base-ui/react` exclusively for all primitives and drawers; do not introduce `@radix-ui/*`, `vaul`, `motion`, `framer-motion`, or `cmdk` dependencies.
- Author registry code under `registry/base/` by wrapping unmodified official `shadcn/ui` (Base UI) primitives (per [ADR-0002](docs/adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md), with documented exceptions) to adapt across **Breakpoints** into **Native Surface**, **Drawer**, and **Sheet** (plus **Input Capability** for **Hybrid Components**).
- Treat `src/components/ui/` as read-only stock `shadcn/ui` CLI output; never edit files there directly.

## Verification

- After editing manifests or files under `registry/base/`, run `pnpm registry:sync` before verification — `pnpm registry:validate` and `pnpm registry:check` are read-only and fail on a stale `registry.json`.
- Follow [docs/testing.md](docs/testing.md) for tier gates (`pnpm check:t1` quick, `pnpm check:t2` ready, `pnpm check:t3` multi-style, `pnpm test:browser:webkit` — exact sub-scripts in `package.json`), active CI watching, and `pnpm dev:clean`. When GitHub Actions hits its spending/billing cap or fails to start jobs, immediately run the target gate locally (`pnpm check:t2`, plus `pnpm verify:cli:multi-style` / `pnpm test:browser:webkit` when applicable) without stalling or asking.
- When `pnpm deslop` reports findings, refactor along the dependency direction (`examples/ -> ui/ -> hooks/ -> lib/` under `registry/base/`; `dev/ -> registry/ -> src/`); keep `.deslop-please.allow` limited to read-only stock `src/components/ui/`.

## Agent skills

### Issue tracker

When creating, reading, triaging, or tracking issues or specs in `Jbmanllr/shadcn-extended`, use the `gh` CLI and read [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

When applying or mapping triage labels, use the default five-role vocabulary in [docs/agents/triage-labels.md](docs/agents/triage-labels.md).

## TypeScript

- Before reading or editing `.ts` or `.tsx` files, read and follow [typescript-best-practices](~/.agents/skills/typescript-best-practices/SKILL.md).

## React

- When writing, reviewing, or refactoring React web code, read and follow [vercel-react-best-practices](~/.agents/skills/vercel-react-best-practices/SKILL.md).
- When creating components or changing effects, read and follow [writing-react-effects](~/.agents/skills/writing-react-effects/SKILL.md).
- When designing component interfaces, compound components, or context providers, read and follow [vercel-composition-patterns](~/.agents/skills/vercel-composition-patterns/SKILL.md).

## shadcn/ui

- Before adding, updating, customizing, wrapping, or reviewing shadcn/ui components, forms, or registries, read and follow both [shadcn](~/.agents/skills/shadcn/SKILL.md) and [shadcn-guardrails](~/.agents/skills/shadcn-guardrails/SKILL.md).
