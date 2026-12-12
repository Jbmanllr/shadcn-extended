# Testing & CI Policy

Canonical test tiers, role gates, CI policy, and visual verification rules for **Systheme** (`shadcn-systheme`). Exact script definitions live in `package.json`.

Use the [adaptive device checklist](testing/adaptive-device-checks.md) to record iPhone Safari, VoiceOver, NVDA and native input results separately from automated browser checks.

## Verification tiers

- **T0 (edit loop):** run targeted unit tests (`pnpm vitest run --project unit <path>`) and `pnpm typecheck` (~1.5 s) before running full `pnpm check:t1` after signature or API edits.
- **T1 (`pnpm check:t1`):** fast local gate covering formatting, linting, architecture invariants (including Core Purity Rules C1–C3), typecheck, registry validation/invariants, and unit tests (including both Vite/Rolldown tree-shaking gates: `menu-treeshaking.test.ts` and `surface-treeshaking.test.ts`). Run `pnpm registry:sync` first whenever files or manifests under `registry/core/` or `registry/shadcn/` change.
- **T2 (`pnpm check:t2`):** heavy ready gate adding Playwright/axe browser tests, registry build, and CLI install verification.
- **T3 (`pnpm check:t3`):** multi-style gate adding multi-style CLI install verification (`pnpm verify:cli:multi-style`).
- **Docs T1 (`pnpm docs:check:t1`):** fast gate for `@systheme/docs` covering formatting, ESLint, `deslop`, typecheck, offline `sync:styles --check`, root `registry:check`, registry/doc parity tests, and docs unit tests. Root `pnpm docs:check:t1` builds `@systheme/time` automatically (`pnpm time:build`); run `pnpm time:build` first only before direct workspace commands (`pnpm --filter @systheme/docs <script>`) on a fresh checkout or after `pnpm dev:clean`.
- **Docs T2 (`pnpm docs:check:t2`):** heavy docs gate adding full static build (`apps/docs/build`), static artifact audit, `wrangler dev` Playwright/axe E2E (`test:e2e`), and live `react-router dev` regression smoke (`test:e2e:dev`). Root `pnpm docs:check:t2` builds `@systheme/time` automatically; direct `pnpm --filter @systheme/docs check:t2` needs `pnpm time:build` first on a fresh checkout or after `pnpm dev:clean`.

## Role gates

- **Implementer done:** run `pnpm registry:sync` (when `registry/core/` or `registry/shadcn/` changed), `pnpm check:t1`, and `pnpm docs:check:t1` whenever docs-affecting paths (`apps/docs/`, `docs/**/*.mdx`, `registry/`, `scripts/`, `packages/time/`, `src/components/ui/`, `src/lib/`, `src/hooks/`, `src/index.css`, `.github/workflows/`, or root workspace/tsconfig/prettier manifests) changed. Run a targeted browser test file only when strictly needed to prove a DOM/CSS/layout change (`pnpm test:browser <path>` — both with and without `--` work), always serialized via `scripts/with-heavy-lock.mjs` (which wraps `pnpm test:browser`, `pnpm test:browser:webkit`, `pnpm verify:cli`, `pnpm verify:cli:multi-style`, and `@systheme/docs` E2E scripts automatically across worktrees; `CI=true` skips lock acquisition only while Playwright's Chromium/WebKit binary preflight still runs). Leave full `check:t2`, `check:t3`, and `docs:check:t2` to the ready gate.
- **Merger:** merge and push; `.githooks/pre-push` enforces `pnpm check:t1` locally and also runs `pnpm docs:check:t1` on pushes to `main` or diffs touching docs-affecting paths. Reuse passing checks on an unchanged `HEAD` instead of re-running them.
- **Ready gate:** run once per PR to `main`, never duplicated locally and on CI.

## Single-location heavy verification & active CI watch

With `.github/workflows/ci.yml` enabled, run heavy suites (`pnpm check:t2` / `pnpm check:t3` / `pnpm docs:check:t2`) in one place only:

1. **Delegate heavy verification to GitHub Actions:** after `pnpm check:t1` (and `pnpm docs:check:t1` when docs-affecting paths changed) pass locally, push the PR branch without running `pnpm check:t2`, `pnpm check:t3`, or `pnpm docs:check:t2` locally. The same single-location rule applies to direct pushes to `main` when CI is healthy — skip redundant local heavy suites (`pnpm check:t2`, `pnpm docs:check:t2`, `pnpm verify:cli`, `pnpm test:browser:webkit`) right before pushing directly to `main`, since `push` to `main` runs the full CI matrix. Repo-markdown-only PRs (not site MDX or `apps/docs/`) skip heavy `t2`/`t3`/`docs-t2` jobs automatically in CI.
2. **Watch CI immediately:** locate the triggered run (`gh run list --branch <branch> --limit 1 --json databaseId`) and attach `gh run watch <run-id> --exit-status --interval 30 >/dev/null`. On failure, inspect logs with `gh run view <run-id> --log-failed`, fix the root cause, push, and watch again. Never leave a red CI run unaddressed.
3. **Automatic local fallback on credit exhaustion (do not block or ask the user):** if GitHub Actions fails to start or errors due to exhausted credits, minutes, spending limit, or billing (for example, an instant 0 s failure with a billing/spending-limit annotation, or Actions unavailable/disabled), immediately fall back to running the target gate locally under `scripts/with-heavy-lock.mjs` matching `.github/workflows/ci.yml`:
   - On pushes to `main` (any non-PR event) or changes touching `package.json`, `pnpm-lock.yaml`, or `.github/workflows/`, run the **full pipeline**: `pnpm check:t2`, `pnpm verify:cli:multi-style`, `pnpm test:browser:webkit`, `pnpm docs:check:t1`, and `pnpm docs:check:t2`.
   - On PR branches, mirror `.github/workflows/ci.yml`:
     - **Repo-markdown-only PRs** (`docs/**/*.{md,txt}`, root `*.md`, `LICENSE`): run `pnpm check:t1` only.
     - **Non-playground docs-only PRs** (site MDX or `apps/docs/` outside `apps/docs/src/playgrounds/`): run `pnpm check:t1`, `pnpm docs:check:t1`, and `pnpm docs:check:t2` (skip T2 browser/build/CLI, WebKit, and T3).
     - **Playground-only PRs** (`apps/docs/src/playgrounds/` without registry/code changes): run `pnpm check:t1`, `pnpm test:browser`, `pnpm test:browser:webkit`, `pnpm docs:check:t1`, and `pnpm docs:check:t2` (skip T2 build/CLI and T3).
     - **All other PRs:** run `pnpm check:t2`, plus:
       - `pnpm verify:cli:multi-style` when changes touch `packages/time/`, `registry/`, `scripts/`, `registry.json`, `components.json`, `pnpm-workspace.yaml`, `src/components/ui/`, `src/lib/`, `src/hooks/`, or `src/index.css`;
       - `pnpm test:browser:webkit` when changes touch `packages/time/`, `apps/docs/src/playgrounds/`, navigation/runtime/overlay/selection-commit/picker core or UI modules (`registry/core/lib/{navigation,overlay,runtime,pickers}/`, `responsive-engine`, `selection-commit-core`, `registry/core/hooks/navigation/`, `registry/core/hooks/use-{adaptive-overlay,overlay-outside-dismiss,responsive-surface}`, `registry/core/providers/`, `registry/shadcn/{ui,examples}/navigation/`, `registry/shadcn/ui/foundation/selection-commit`, `registry/shadcn/ui/overlays/{drawer-keyboard-shell,alert-drawer}`, `registry/shadcn/ui/pickers/{shared,time,datetime}/`, `registry/shadcn/examples/pickers/{time,datetime}/`), `src/index.css`, `tests/components/{foundation,overlays}/*-webkit.test.*`, `tests/components/{navigation,pickers/{time,datetime}}/`, `tests/setup/`, `vitest.config.ts`, or `scripts/with-heavy-lock*`;
       - `pnpm docs:check:t1 && pnpm docs:check:t2` when docs-affecting paths changed.
   - Report the fallback clearly in the PR/handoff and continue delivery without stalling.

If the Chromium or WebKit preflight fails locally, install the missing browser once with `pnpm exec playwright install chromium` or `pnpm exec playwright install webkit`.

## Visual verification hygiene

- **Clean dev server:** stop any existing `:5173` listener, then run `pnpm dev:clean` (clears build/Vite/docs caches per root `package.json`) so `@systheme/docs` stays on canonical `http://localhost:5173` (matching `DEFAULT_SITE_URL` and the user's tab).
- **Isolated browser smokes:** run autonomous visual checks in an isolated headless browser (e.g., headless `agent-browser` saving temporary screenshots to a scratch folder). Never hijack or interact with the user's open browser preview tab.
- **Computed-CSS regression helpers:** assert layout and painted-style invariants in browser tests with the shared helpers in `tests/setup/browser-helpers.ts`:
  - `expectFocusRingUnclipped` — walks all ancestors up to `document.documentElement` (respecting `fixed`/`absolute` containing blocks), checks every X/Y clipping ancestor (`overflow !== "visible"`), and asserts `minClearancePx` (default `3`) clearance on each clipped axis.
  - `expectVisuallyChecked` — verifies checked indicators paint a non-transparent computed background (catching broken attribute variants).
  - `expectCenteredVerticalSeparator` — verifies vertical `<Separator>` elements render visible height and vertical centering inside flex containers.
