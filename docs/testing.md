# Testing & CI Policy

Canonical test tiers, role gates, CI policy, and visual verification rules for **shadcn-extended**. Exact script definitions live in `package.json`.

Use the [adaptive device checklist](testing/adaptive-device-checks.md) to record iPhone Safari, VoiceOver, NVDA and native input results separately from automated browser checks.

## Verification tiers

- **T0 (edit loop):** run targeted unit tests (`pnpm vitest run --project unit <path>`) and `pnpm typecheck` before running full `pnpm check:t1` after signature or API edits.
- **T1 (`pnpm check:t1`):** fast local gate covering the quality floor and register, formatting, linting, architecture invariants (including Core Purity Rules C1–C3), typecheck, registry validation/invariants, and unit tests (including both Vite/Rolldown tree-shaking gates: `menu-treeshaking.test.ts` and `surface-treeshaking.test.ts`). Run `pnpm registry:sync` first whenever files or manifests under `registry/core/` or `registry/shadcn/` change.
- **T2 (`pnpm check:t2`):** heavy ready gate adding Playwright/axe browser tests, registry build, and CLI install verification.
- **T3 (`pnpm check:t3`):** multi-style gate adding multi-style CLI install verification (`pnpm verify:cli:multi-style`).
- **Docs T1 (`pnpm docs:check:t1`):** fast gate for `@shadcn-extended/docs` covering formatting, ESLint, `deslop`, typecheck, root `registry:check`, registry/doc parity tests, and docs unit tests including resolution of the root Nova primitives.
- **Docs T2 (`pnpm docs:check:t2`):** heavy docs gate adding full static build (`apps/docs/build`), static artifact audit, `wrangler dev` Playwright/axe E2E (`test:e2e`), and live `react-router dev` regression smoke (`test:e2e:dev`).

Use [ADR-0025](adr/0025-unit-test-mounts.md) to choose between Node, jsdom and browser tests. For mounted root unit tests, use `createTestRoot` or `renderHook` from [the shared client fixture](../tests/setup/react-client.ts).

## Role gates

- **Implementer done:** run `pnpm registry:sync` (when `registry/core/` or `registry/shadcn/` changed), `pnpm check:t1`, and `pnpm docs:check:t1` whenever docs-affecting paths (`apps/docs/`, `docs/**/*.mdx`, `registry/`, `scripts/`, `src/components/ui/`, `src/lib/`, `src/hooks/`, `src/index.css`, `.github/workflows/`, or root workspace/tsconfig/prettier manifests) changed. Run a targeted browser test file only when strictly needed to prove a DOM/CSS/layout change (`pnpm test:browser <path>` — both with and without `--` work), always serialized via `scripts/with-heavy-lock.mjs` (which wraps `pnpm test:browser`, `pnpm test:browser:webkit`, `pnpm verify:cli`, `pnpm verify:cli:multi-style`, and `@shadcn-extended/docs` E2E scripts automatically across worktrees; `CI=true` skips lock acquisition only while Playwright's Chromium/WebKit binary preflight still runs). Leave full `check:t2`, `check:t3`, and `docs:check:t2` to the ready gate.
- **Merger:** merge and push; `.githooks/pre-push` enforces `pnpm check:t1` locally and also runs `pnpm docs:check:t1` on pushes to `main` or diffs touching docs-affecting paths. Reuse passing checks on an unchanged `HEAD` instead of re-running them.
- **Ready gate:** run once per PR to `main`, never duplicated locally and on CI.

## Quality register

[ADR-0022](adr/0022-shared-path-cost-contracts.md) identifies the shared paths, their owners and their cost contracts. This register supplies the values for checks. The **Enforced** table lists established limits. Each overflow row includes the observed maximum for each public host.

### Floor

Apply these rules to the complete diff, including staged changes and new files. Run `pnpm quality:check` in T1. It checks the register and compares the candidate against the merge base with `origin/main`, including the index, working tree and non-ignored untracked files. Use `pnpm quality:check <base>` or set `QUALITY_BASE` for another target. Exit 0 passes. Exit 1 reports a violation and exit 2 an inspection failure. The merge gate requires the T1 verdict.

- Add no suppression comments. Two forms are permitted for specific purposes. A negative type test may use `@ts-expect-error` with the contract it proves. A single-line `eslint-disable-next-line shadcn/require-static-classes` may preserve or test Base UI's function-valued `className` when the comment explains why the stock primitive needs it. Keep every other rule active.
- Leave no unimplemented stub or empty catch in place of required behavior. Keep secrets out of source.
- Record any skipped, removed or weakened test, including a removed assertion. Name the replacement when moving coverage to a different interface.
- Record edits to the checks themselves, including command definitions, the diff guard and the register check. Follow the limit rules below for any weakening.

For an allowed change that the floor would flag, use a `Quality-change: <file or row>: <reason>` commit trailer. Use the repository-relative file path, or the row ID for a numerical increase. When moving coverage, include `replacement: <path>` in the reason and add assertions at that path. Reviewers check the reason against the spec and ADR. A trailer cannot authorize a higher ceiling, an exception or a floor violation.

### Enforced

| Dimension                                                          | Rule                                                                                          | Checked by                                                                                   | Runs at                                   |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Root TypeScript diagnostics                                        | 0 errors                                                                                      | `pnpm typecheck`                                                                             | Implementer done, T1                      |
| Docs TypeScript diagnostics                                        | 0 errors                                                                                      | `pnpm --filter @shadcn-extended/docs typecheck`                                              | Implementer done, Docs T1 when applicable |
| OV1 · Width observers per list lifetime                            | ADR ceiling 1, 0 remaining after teardown (NavigationMenu 1, Breadcrumb 1)                    | `pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement` | Merge gate, T2                            |
| OV2 · Inline-size reads per affected box per batch                 | ADR ceiling 1, 0 per unaffected box (NavigationMenu 1, Breadcrumb 1)                          | `pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement` | Merge gate, T2                            |
| OV3 · Computed-style reads per affected source per batch           | ADR ceiling 1, 0 per unaffected source (NavigationMenu 1, Breadcrumb 1)                       | `pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement` | Merge gate, T2                            |
| OV4 · Geometry and style reads per width-only update               | ADR ceiling 0 including row, entries, trigger and separators (NavigationMenu 0, Breadcrumb 0) | `pnpm test:browser overflow-measurement` and `pnpm test:browser:webkit overflow-measurement` | Merge gate, T2                            |
| OV5 · Configuration parses or compilations per width-only update   | ADR ceiling 0 (NavigationMenu 0, Breadcrumb 0)                                                | `pnpm test:unit overflow-measurement`                                                        | T1                                        |
| OV6 · Breakpoint subscriptions and media listeners added per entry | ADR ceiling 0 of each (NavigationMenu 0, Breadcrumb 0)                                        | `pnpm test:unit overflow-measurement`                                                        | T1                                        |

For [#434](https://github.com/Jbmanllr/shadcn-extended/issues/434), Chromium and WebKit observed the same OV1–OV4 maxima. OV2 counts each entry, trigger, separator and gap sensor individually. The row’s delivered allocation supplies the available width. OV3 counts each style source individually. The reporter compares each engine’s observed maxima with these public counts. Controlled and prototype results do not establish public baselines.

Use T1 for deterministic configuration and subscription checks. At the merge gate, run the public compositions in Chromium and WebKit through at least three consecutive width-only changes per list. Verify actual collection and execution for both hosts in each engine. Count each update separately. Check initial measurement, local and global invalidation, recovery and teardown separately from width-only changes. Exercise each list with and without adaptive presentation and both lists together.

The Vitest reporter checks the complete measurement file inventory at collection and each case result at execution. It requires separate evidence from Core and each installed list. Add `navigation-menu-overflow-measurement.test.tsx` or `breadcrumb-overflow-measurement.test.tsx` under both navigation test directories (unit tests can use `.ts`). Start a suite or case name with `NavigationMenu overflow measurement` or `Breadcrumb overflow measurement` and use `checkOverflow` for the operations above. Both browser projects must also collect the shared header in `header-overflow-measurement.test.tsx`. CI compares the case identities from Chromium and WebKit when both jobs run.

### Planned Grid rendering limits

[ADR-0032](adr/0032-grid-guides.md#work-per-grid-render) assigns the work below to the base grid. These are pending targets. The [prototype comparisons](testing/grid-parity.md#work-per-grid-render) do not establish installed component baselines.

| Work per render of one grid                                                       | Ceiling |
| --------------------------------------------------------------------------------- | ------- |
| Row count evaluations for a fixed layout                                          | 1       |
| Client breakpoint subscriptions for base grid layout                              | 0       |
| Query scope wrappers for simple static grids and viewport grids                   | 0 each  |
| Query scope wrappers for a grid with container queries                            | 1       |
| Additional scope wrappers for marks or clipping                                   | 0       |
| Extra copies of content or guide sets per additional breakpoint                   | 0       |
| Guide elements and guide geometry calculations for each axis excluded by `guides` | 0 each  |
| Per-cell decorative elements for continuous guides on a regular grid              | 0       |
| Cut geometry calculations and cut elements on an axis with no eligible cuts       | 0 each  |
| Mark placement calculations and mark elements with all marks off                  | 0 each  |
| Gutter reference elements when no guide or mark can use them                      | 0       |
| Extra guide elements after pinning the first cell in a filled single-span grid    | 0       |
| Extra elements and client calculations for placement conflicts                    | 0 each  |
| Extra elements and client calculations for asymmetric guide insets                | 0 each  |
| Client geometry reads and observers with detection absent                         | 0 each  |

Count eligible decorations across all declared widths, including those a theme can reveal. Check [continuous guide growth](testing/grid-parity.md#interior-guide-axes) against rows plus columns. Count content, explicit marks, cutouts and segmented strokes separately. Before delivery, record the shared path, executable counters, commands, tiers and measured values. Track byte costs separately for shared assets and for each rendered grid.

Installed base `Grid` verification (pending promotion into `### Enforced` once responsive, clipping, and mark slices land):

- **T1 (`pnpm test:unit layout` — `tests/unit/layout/grid.test.tsx`, `tests/unit/layout/grid-responsive.test.tsx`):** observed `1` fixed row evaluation (`GR1`, plus unchanged-geometry reuse across responsive tiers), `0` client breakpoint subscriptions (`GR2`), `0` static and viewport query scope wrappers (`GR3`), at most `1` container query scope wrapper (`GR4`, including a responsive `GridCell` inside a fixed-count container `Grid`), `0` duplicate content or guide sets per additional breakpoint (`GR6`), `0` excluded-axis guide elements/evaluations on `12 × 3` (`13`/`11`/`2`/`0`, `GR7`), `0` per-cell continuous decorations (`GR8`, retaining `18`/`58`/`198` on `10 × 10`/`30 × 30`/`100 × 100` empty/full/first-cell-pinned and `28` on `20 × 10` with 100 two-column spans), `0` cut/mark work (`GR9`/`GR10`), `0` gutter refs on `1 × 1` (`GR11`), `0` extra guides after pinning (`GR12`), `0` placement conflict elements (`GR13`), `0` added square DOM nodes across both `grid-square` forms, `0` corner extras per breakpoint (`CM3`), `0` React Flight client references, `0 B` of detector/Section/Container/Sheet/responsive-engine client code in production Rolldown bundles, and Tailwind v4 compilation of all 13 container + 5 viewport keys, `29rem`/`51rem` overrides, removed variants, custom container keys (`card`/`wide`), and `@theme static` publication vs `useBreakpointValue` (each counter verified with +1 negative controls).
- **T2 (`pnpm test:browser layout` and `pnpm test:browser:webkit layout` — `tests/components/layout/grid.test.tsx`, `tests/components/layout/grid-responsive.test.tsx`):** verified `0` client geometry reads, `0` observers (`ResizeObserver`, `MutationObserver`, `IntersectionObserver`), and `0` `matchMedia`/resize subscriptions across mounted base and responsive/square `Grid` hosts through resizes, `0`/`1`/`4px` frame width invariance near `448px`, scripts-disabled first paint, and visual/token updates (`GR15`, verified with +1 negative controls).

### Planned page edge limits

Count the work specific to [drawing page edges](adr/0032-grid-guides.md#edge-rendering) per `Section`, `Container` or `Grid` host. Each host owns its own rules, rails or frame. Keep the optional intersection detector and the container query scope in their respective budgets.

| Additional work per host for edges                                    | Ceiling |
| --------------------------------------------------------------------- | ------- |
| Wrappers dedicated to drawing edges                                   | 0       |
| Decorative elements dedicated to sides excluded by props              | 0       |
| Client geometry reads, observers and subscriptions for painting edges | 0 each  |
| Client JavaScript shipped solely for painting edges                   | 0 bytes |

These are pending targets. Verify the [page edge cases](testing/grid-parity.md#page-edges) with the installed primitives and record executable checks and counts before delivery. A CSS-hidden side remains eligible when its prop allows it.

Installed `Section` and `Container` verification (staged for promotion into `### Enforced` alongside `Grid` once all three page-edge hosts land):

- **T1 (`pnpm test:unit layout` — `tests/unit/layout/section.test.tsx`, `tests/unit/layout/container.test.tsx`):** across three `Section` hosts (`rules` off/on) and three `Container` hosts (`rails` off/on, excluding independently counted corner marks), observed `0` edge wrappers (`PE1`), `0` excluded-side decorative elements (`PE2`), and `0 bytes` of edge-only client JavaScript (`PE4`) in production Rolldown bundles (each counter verified with an extra-operation negative control).
- **T2 (`pnpm test:browser layout` and `pnpm test:browser:webkit layout` — `tests/components/layout/section.test.tsx`, `tests/components/layout/container.test.tsx`):** across three mounted `Section` hosts (`rules` off/on) and three mounted `Container` hosts (`rails` off/on) through consecutive resizes in Chromium and WebKit, observed `0` edge wrappers (`PE1`), `0` excluded-side elements (`PE2`), `0` client geometry reads, `0` observers (`ResizeObserver`, `MutationObserver`, `IntersectionObserver`), and `0` `matchMedia` subscriptions (`PE3`, each counter verified with an extra-operation negative control).

Installed `Grid` page-edge verification (pending promotion into `### Enforced` once `Container` lands alongside the shared layout checks):

- **T1 (`pnpm test:unit layout` — `tests/unit/layout/grid.test.tsx`):** across three `Grid` hosts with `frame` off/partial/on, observed `0` edge wrappers (`PE1`), `0` excluded-side decorative elements (`PE2`), and `0 bytes` of edge-only client JavaScript in production Rolldown bundles (`PE4`), with +1 negative controls.
- **T2 (`pnpm test:browser layout` and `pnpm test:browser:webkit layout` — `tests/components/layout/grid.test.tsx`):** across three mounted `Grid` hosts through resizes and `0`/`1`/`4px` frame width toggles, observed `0` client geometry reads, `0` observers, and `0` subscriptions (`PE3`), with +1 negative controls.

### Planned corner mark limits

The [shared corner renderer](adr/0032-grid-guides.md#standalone-corner-marks) serves standalone hosts, `Container` and `Grid`. [ADR-0035](adr/0035-corner-mark-cost-contract.md) approves the shared path. These targets cover corner decoration alone and await verification on the installed components.

| Work per box                                                        | Ceiling | Checked by                                                       | Tier           | Standalone `CornerMarks` | `Container`    |
| ------------------------------------------------------------------- | ------- | ---------------------------------------------------------------- | -------------- | ------------------------ | -------------- |
| CM4 · Client geometry reads, observers and subscriptions            | 0 each  | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 | 0 each                   | 0 each         |
| CM2 · Corner elements and placement calculations when omitted       | 0 each  | `pnpm test:unit layout`                                          | T1             | 0 each                   | 0 each         |
| CM1 · Elements for all four corners when enabled                    | 1       | `pnpm test:unit layout`                                          | T1             | 1                        | 1              |
| CM3 · Additional elements per breakpoint or suppressed corner       | 0       | `pnpm test:unit layout`                                          | T1             | 0                        | 0              |
| CM5 · Client module references added to server-only composition     | 0       | `pnpm test:unit layout`                                          | T1             | 0                        | 0              |
| CM6 · Client JavaScript added to server-only composition            | 0 bytes | `pnpm test:unit layout`                                          | T1             | 0 bytes                  | 0 bytes        |
| CM7 · Additional layouts on a color-only change                     | 0       | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` | Merge gate, T2 | 0                        | 0              |
| CM8 · Shared CSS per installation (gzip level 9)                    | 768 B   | `pnpm test:unit layout`                                          | T1             | 686 B                    | 686 B (shared) |
| CM9 · Direct client import JS with React external (gzip level 9)    | 256 B   | `pnpm test:unit layout`                                          | T1             | 93 B                     | 5 B delta      |
| CM10 · Raw HTML per default decoration without overrides/collisions | 96 B    | `pnpm test:unit layout`                                          | T1             | 76–81 B                  | 76–81 B        |

Check at least three boxes per entry point with and without marks. Require one copy of the drawing rules per installation. Standalone `CornerMarks` counts (`tests/unit/layout/corner-marks.test.tsx`, `tests/components/layout/corner-marks.test.tsx`), `Container` counts (`tests/unit/layout/container.test.tsx`, `tests/components/layout/container.test.tsx`), and base `Grid` counts (`CM1=1`, `CM2=0`, `CM3=0`, `CM4=0`, `CM5=0`, `CM6=0 B`, `CM10<=96 B` in `tests/unit/layout/grid.test.tsx` and `tests/components/layout/grid.test.tsx`) are verified at T1 and T2 (Chromium and WebKit), with negative controls proving each counter catches one extra operation. Promotion into `### Enforced` remains staged until responsive, clipping, and mark slices finish across all three installed entry points under ADR-0035.

On the [reference resize workload](testing/grid-parity.md#corner-mark-performance), target under 1 ms of additional median main-thread rendering work for 100 visible decorations. At 4× CPU slowdown, aim for a 95th percentile below 25 ms between animation frames at 100 when the undecorated control meets that target. Report 400 as a stress case. Keep timings diagnostic. Verify the installed counters, build sizes and commands before promoting these targets to enforced rows.

### Planned Grid intersection limits

[ADR-0032](adr/0032-grid-guides.md#optional-intersection-detection) defines the optional detector. [ADR-0036](adr/0036-grid-intersection-cost-contract.md) assigns measurement to one owner per grid. The limits await verification on the installed component.

| Work owned by `GridIntersections`                                  | Ceiling   |
| ------------------------------------------------------------------ | --------- |
| Live resize observers per enabled grid                             | 1         |
| Observers owned by an individual cell                              | 0         |
| Observers, reads, calculations and marks added by a duplicate      | 0 each    |
| Batched intersection calculations per grid per animation frame     | 1         |
| Independent geometry calculations per mark                         | 0         |
| Geometry reads per affected cell per update                        | 1         |
| Geometry reads per unaffected cell per update                      | 0         |
| Intersection recalculations per color-only change                  | 0         |
| Geometry reads per guide opacity change                            | 0         |
| Intersection recalculations per guide opacity change               | 0         |
| New observers per guide opacity change                             | 0         |
| Geometry reads per mark appearance change                          | 0         |
| Intersection recalculations per mark appearance change             | 0         |
| New observers per mark appearance change                           | 0         |
| Geometry reads per mark priority change                            | 0         |
| Intersection recalculations per mark priority change               | 0         |
| New observers per mark priority change                             | 0         |
| Detector-triggered React updates for unchanged results             | 0         |
| Live observers and geometry reads while disabled or after teardown | 0 of each |

Before delivery, add the [Grid checks](testing/grid-parity.md#performance) and record the commands, tiers and measured counts with the shared path. Keep manual marks in the disabled case.

Installed `GridIntersections` verification (pending promotion into `### Enforced` once `#464` lands and PR 2 Chromium/WebKit browser gates run):

- **T1 (`pnpm test:unit layout` — `tests/unit/layout/grid-intersections.test.tsx`):** verifies `GI1`–`GI19` ceilings (`1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0`) via `checkGridIntersections` with +1 negative controls across every counter, `28` guides on `20 × 10` with `0/1/2` detectors, positive React Flight client control against `0`-ref base `Grid`, and Rolldown bundle isolation proving `0 B` of detector code in base `Grid`.
- **T2 (`pnpm test:browser layout` and `pnpm test:browser:webkit layout` — `tests/components/layout/grid-intersections.test.tsx`):** checks live `GI1`–`GI19` ceilings across mount, same-frame burst, three consecutive resizes, single affected cell, color/opacity/pattern/token/finish/priority controls, duplicate ownership takeover, teardown, scripts-disabled output, and +1 live browser negative controls in both Chromium and WebKit.

### Exceptions

| ID  | Rule | Path | Reason | Owner | Expires |
| --- | ---- | ---- | ------ | ----- | ------- |

There are no active exceptions.

### Changing and checking limits

- Compare each count with its recorded value, with zero tolerance. Keep elapsed time and memory as observations tied to a specific setup. Each enforced row needs a number, a command that fails above it and a tier. A project-defined counter must detect a deliberately added operation in its own tests.
- Tighten a limit in the change that improves it. Adding a row, promoting it or expanding its coverage needs no approval. During parallel work only the merger updates the recorded baseline. A spec may name added work within the ADR ceiling. Record the higher value in the same change with a `Quality-change` trailer.
- Get owner approval in a separate change before exceeding a ceiling, removing or demoting a row, changing its command or tier, narrowing its inputs or counters, weakening these rules, or adding or extending an exception. Update the ADR for a higher ceiling. Keep exceptions scoped to an owner and expiry date, normally 90 days. An expired exception fails the gate.
- The merge check rejects a missing command, an expired exception, any shared path or contractual count without a row, or any limit above its ADR ceiling. Commands must read this register or prove their values match it. Treat unmeasured rows as pending until their checks exist.

## Single-location heavy verification & active CI watch

With `.github/workflows/ci.yml` enabled, run heavy suites (`pnpm check:t2` / `pnpm check:t3` / `pnpm docs:check:t2`) in one place only:

1. **Delegate heavy verification to GitHub Actions:** after `pnpm check:t1` (and `pnpm docs:check:t1` when docs-affecting paths changed) pass locally, push the PR branch without running `pnpm check:t2`, `pnpm check:t3`, or `pnpm docs:check:t2` locally. The same single-location rule applies to direct pushes to `main` when CI is healthy — skip redundant local heavy suites (`pnpm check:t2`, `pnpm docs:check:t2`, `pnpm verify:cli`, `pnpm test:browser:webkit`) right before pushing directly to `main`, since `push` to `main` runs the full CI matrix. Repo-markdown-only PRs (not site MDX or `apps/docs/`) skip heavy `t2`/`t3`/`docs-t2` jobs automatically in CI.
2. **Watch CI immediately:** find the run for the pushed commit with `gh run list --branch <branch> --commit <full-sha> --workflow ci.yml --json databaseId`. Attach `gh run watch <run-id> --exit-status --compact --interval 15` in the background. On failure, inspect logs with `gh run view <run-id> --log-failed`, fix the root cause, push, and watch again. Never leave a red CI run unaddressed.
3. **Automatic local fallback on credit exhaustion (do not block or ask the user):** if GitHub Actions fails to start or errors due to exhausted credits, minutes, spending limit, or billing (for example, an instant 0 s failure with a billing/spending-limit annotation, or Actions unavailable/disabled), immediately fall back to running the target gate locally under `scripts/with-heavy-lock.mjs` matching `.github/workflows/ci.yml`:
   - On pushes to `main` (any non-PR event) or changes touching `package.json`, `pnpm-lock.yaml`, or `.github/workflows/`, run the **full pipeline**: `pnpm check:t2`, `pnpm verify:cli:multi-style`, `pnpm test:browser:webkit`, `pnpm docs:check:t1`, and `pnpm docs:check:t2`.
   - On PR branches, mirror `.github/workflows/ci.yml`:
     - **Repo-markdown-only PRs** (`docs/**/*.{md,txt}`, root `*.md`, `LICENSE`): run `pnpm check:t1` only.
     - **Non-playground docs-only PRs** (site MDX or `apps/docs/` outside `apps/docs/src/playgrounds/`): run `pnpm check:t1`, `pnpm docs:check:t1`, and `pnpm docs:check:t2` (skip T2 browser/build/CLI, WebKit, and T3).
     - **Playground-only PRs** (`apps/docs/src/playgrounds/` without registry/code changes): run `pnpm check:t1`, `pnpm test:browser`, `pnpm test:browser:webkit`, `pnpm docs:check:t1`, and `pnpm docs:check:t2` (skip T2 build/CLI and T3).
     - **All other PRs:** run `pnpm check:t2`, plus:
       - `pnpm verify:cli:multi-style` when changes touch `registry/`, `scripts/`, `registry.json`, `components.json`, `pnpm-workspace.yaml`, `src/components/ui/`, `src/lib/`, `src/hooks/`, or `src/index.css`;
       - `pnpm test:browser:webkit` when changes touch `apps/docs/src/playgrounds/`, navigation/runtime/overlay/selection-commit/picker/layout core or UI modules (`registry/core/lib/{navigation,overlay,runtime,pickers}/`, `responsive-engine`, `selection-commit-core`, `registry/core/hooks/navigation/`, `registry/core/hooks/use-{adaptive-overlay,overlay-outside-dismiss,responsive-surface}`, `registry/core/providers/`, `registry/shadcn/{ui,examples}/{navigation,layout}/`, `registry/shadcn/styles/patterns.manifest.json`, `registry/shadcn/ui/foundation/selection-commit`, `registry/shadcn/ui/overlays/{drawer-keyboard-shell,alert-drawer}`, `registry/shadcn/ui/pickers/{shared,time,datetime}/`, `registry/shadcn/examples/pickers/{time,datetime}/`), `src/index.css`, `tests/components/{foundation,overlays}/*-webkit.test.*`, `tests/components/{navigation,pickers/{time,datetime}}/`, `tests/{components,unit}/layout/`, `tests/setup/`, `vitest.config.ts`, `tests/unit/**/*overflow-measurement*`, `scripts/quality/`, `scripts/with-heavy-lock*`, or `scripts/lib/process-group.mjs`;
       - `pnpm docs:check:t1 && pnpm docs:check:t2` when docs-affecting paths changed.
   - Report the fallback clearly in the PR/handoff and continue delivery without stalling.

If the Chromium or WebKit preflight fails locally, install the missing browser once with `pnpm exec playwright install chromium` or `pnpm exec playwright install webkit`.

## Visual verification hygiene

- **Clean dev server:** stop any existing `:5173` listener, then run `pnpm dev:clean` (clears build/Vite/docs caches per root `package.json`) so `@shadcn-extended/docs` stays on canonical `http://localhost:5173` (matching `DEFAULT_SITE_URL` and the user's tab).
- **Isolated browser smokes:** run autonomous visual checks in an isolated headless browser (e.g., headless `agent-browser` saving temporary screenshots to a scratch folder). Never hijack or interact with the user's open browser preview tab.
- **Computed-CSS regression helpers:** assert layout and painted-style invariants in browser tests with the shared helpers in `tests/setup/browser-helpers.ts`:
  - `expectFocusRingUnclipped` — walks all ancestors up to `document.documentElement` (respecting `fixed`/`absolute` containing blocks), checks every X/Y clipping ancestor (`overflow !== "visible"`), and asserts `minClearancePx` (default `3`) clearance on each clipped axis.
  - `expectVisuallyChecked` — verifies checked indicators paint a non-transparent computed background (catching broken attribute variants).
  - `expectCenteredVerticalSeparator` — verifies vertical `<Separator>` elements render visible height and vertical centering inside flex containers.
