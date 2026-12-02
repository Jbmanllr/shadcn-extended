# AGENTS.md

Open-source responsive component registry for `shadcn/ui` targeting Base UI (`@base-ui/react`).

## Release status

`pre-release` (no external installed base).

## Orientation

- Before exploring the codebase, naming domain concepts, or proposing architectural changes, read `GLOSSARY.md` and relevant ADRs in `docs/adr/` per [docs/agents/domain.md](docs/agents/domain.md).
- When reviewing changes (`code-review` / `review-standards`), enforce the judgement rules in [CODING_STANDARDS.md](CODING_STANDARDS.md).

## Boundaries

- Target `@base-ui/react` exclusively for all primitives and drawers; do not introduce `@radix-ui/*`, `vaul`, `motion/react`, or `cmdk` dependencies.
- Author registry code under `registry/base/` by wrapping unmodified official `shadcn/ui` (Base UI) primitives (per [ADR-0002](docs/adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md), with documented exceptions) to adapt across **Breakpoints** into **Native Surface**, **Drawer**, and **Sheet** (plus **Input Capability** for **Hybrid Components**).
- Treat `src/components/ui/` as read-only stock `shadcn/ui` CLI output; never edit files there directly.

## Verification

- After editing manifests or files under `registry/base/`, run `pnpm registry:sync` before verification — `pnpm registry:validate` and `pnpm registry:check` are read-only and fail on a stale `registry.json`.
- Follow [docs/testing.md](docs/testing.md) for tier gates (`pnpm check:t1` quick, `pnpm check:t2` ready, `pnpm check:t3` multi-style — exact sub-scripts in `package.json`), active CI watching, automatic local fallback on GitHub credits exhaustion, and `pnpm dev:clean`.
- When `pnpm deslop` reports findings, refactor along the dependency direction (`examples/ -> ui/ -> hooks/ -> lib/` under `registry/base/`; `dev/ -> registry/ -> src/`); keep `.deslop-please.allow` limited to read-only stock `src/components/ui/`.

## Agent skills

### Issue tracker

When creating, reading, triaging, or tracking issues or specs in `Jbmanllr/shadcn-extended`, use the `gh` CLI and read [docs/agents/issue-tracker.md](docs/agents/issue-tracker.md).

### Triage labels

When applying or mapping triage labels, use the default five-role vocabulary in [docs/agents/triage-labels.md](docs/agents/triage-labels.md).

### Swarm

When coordinating or working in a swarm, follow [docs/agents/swarm.md](docs/agents/swarm.md).

## TypeScript

- Before creating, editing, or reviewing `.ts` or `.tsx` files, read and follow [typescript-best-practices](/Users/jb/.agents/skills/typescript-best-practices/SKILL.md).

## React

- When writing, reviewing, or refactoring React web code, read and follow [vercel-react-best-practices](/Users/jb/.agents/skills/vercel-react-best-practices/SKILL.md).
- When creating components or changing effects, read and follow [writing-react-effects](/Users/jb/.agents/skills/writing-react-effects/SKILL.md).
- When designing component interfaces, compound components, or context providers, read and follow [vercel-composition-patterns](/Users/jb/.agents/skills/vercel-composition-patterns/SKILL.md).

## shadcn/ui

- Before adding, updating, customizing, wrapping, or reviewing shadcn/ui components, forms, or registries, read and follow both [shadcn](/Users/jb/.agents/skills/shadcn/SKILL.md) and [shadcn-guardrails](/Users/jb/.agents/skills/shadcn-guardrails/SKILL.md).
