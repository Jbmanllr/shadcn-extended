# Issue #450 Spike — Live Breakpoint Overrides for `Grid`

> **Status:** Exploratory spike on branch `spike/grid-live-breakpoints-450` (base commit `1ba80ad8`, including `#483` / PR `#484`). Isolated under `research/grid-live-breakpoints-450/` with zero changes to `registry/`, `apps/docs/`, `src/`, `tests/`, `GLOSSARY.md`, `docs/`, or `registry.json`.

## Executive Recommendation

Adopt **Mechanism C** — the **Mechanism A explicit CSS `@scope` donut + shared `document.adoptedStyleSheets` full-ladder engine** (`<GridBreakpointScope>` and `useGridBreakpointScope`) paired with an **optional, separately packaged `<ResponsiveProviderGridBridge>`** building on `#483` (`ResponsiveProvider.overriddenBreakpoints`).

Why Mechanism C wins decisively on real Chromium and WebKit measurements:

1. **Zero ongoing runtime cost on resizes (`0` reads, `0` observers, `0` listeners, `0` DOM writes):** Once a scope's `@scope` rule block is committed to the single ref-counted `CSSStyleSheet` in `document.adoptedStyleSheets`, every viewport resize, container resize, and `root font-size` change is evaluated natively by the browser's CSS engine. Across three opted-in **Grids** over three consecutive resizes (`600 -> 790 -> 900 -> 790`), Mechanism A/C measured **`0` geometry reads, `0` observers, `0` `matchMedia` subscriptions, and `0` DOM property writes** in both Chromium and WebKit, versus **`4` observers (`1` `ResizeObserver` + `3` `MutationObserver`s), `7` `matchMedia` listeners, and `9` DOM writes** (scaling $O(\text{grids} + \text{responsive cells})$) for Mechanism B.
2. **Exact CSS spec fidelity on `16px <-> 20px` `root font-size` changes:** Native `@media` and `@container` queries automatically preserve the CSS spec split (viewport `@media` uses UA initial `16px`; container `@container` uses computed `<html>` `font-size`) with `0` JS work. Mechanism B (`ResizeObserver`) structurally fails on fixed-box containers (`width: 500px; height: 80px`), staying permanently stale at `md` (`3` columns) when `html { font-size: 20px }` shifts `29rem` from `464px` to `580px`, and on auto-height text containers fires accidentally via text `blockSize` growth, triggering `getComputedStyle` reads and `ResizeObserver loop completed with undelivered notifications` errors.
3. **Full `GridIntersections` (`GI1`–`GI19`) and base `Grid` (`GR1`–`GR18`) preservation:** Un-opted-in base `Grid` ships **`0 B`** of override or Core code, keeps `0` React Flight client references, and preserves scripts-disabled first paint. Opted-in Grids with `<GridIntersections>` keep `GI1`–`GI19` green in both Chromium and WebKit — including `GI15 = 0`, `GI16 = 0`, and `GI17 = 0` on priority-only responsive **Grid Mark** flips inside fixed-column Grids.
4. **Strict CSP (`style-src 'self'`) & zero-Core standalone packaging:** `CSSStyleSheet.replaceSync()` + `document.adoptedStyleSheets` passes under `default-src 'none'; style-src 'self'` (zero `'unsafe-inline'`, zero `nonce`) in both Chromium and WebKit while `<style>` tags are blocked. Keeping `<ResponsiveProviderGridBridge>` in its own module (`responsive-provider-grid-bridge.tsx`) ensures standalone Mechanism A ships **`0 B`** of `registry/core/` (`6,869 B` gzip-9 including `GRID_BREAKPOINTS`), while opting into the bridge adds only **`+299 B`** gzip-9 (`7,168 B` gzip-9 total).

---

## Side-by-Side Comparison Matrix

All runtime, browser, CSP, and bundle figures below were directly executed in Chromium, WebKit, Node/jsdom unit suites, and Rolldown (`minify: true`, React external, gzip level 9) on `spike/grid-live-breakpoints-450`.

| Dimension                                                                              | Mechanism A (`@scope` donut + `adoptedStyleSheets`)                                                                                                                                         | Mechanism B (`JsGridBreakpointScope`: `matchMedia` + `ResizeObserver`)                                                                                                                                               | Mechanism C (Mechanism A engine + decoupled `ResponsiveProviderGridBridge`)                                                                       |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Un-opted-in base `Grid` bundle impact (Rolldown)**                                   | **`0 B`** (`0` override / Core modules)                                                                                                                                                     | **`0 B`** (`0` override / Core modules)                                                                                                                                                                              | **`0 B`** (`0` override / Core modules)                                                                                                           |
| **Un-opted-in base `Grid` contracts (`GR1`–`GR18`, `PE*`, `CM*`)**                     | Unchanged; scripts-disabled first paint intact                                                                                                                                              | Unchanged; scripts-disabled first paint intact                                                                                                                                                                       | Unchanged; scripts-disabled first paint intact                                                                                                    |
| **Standalone opt-in bundle (Rolldown, gzip-9, incl. `GRID_BREAKPOINTS` 15,255 B raw)** | **`29,379 B` raw / `6,869 B` gzip-9** (`0 B` Core)                                                                                                                                          | **`33,055 B` raw / `7,985 B` gzip-9** (`+1,116 B` gzip-9 vs A; `0 B` Core)                                                                                                                                           | **`30,352 B` raw / `7,168 B` gzip-9** (`+299 B` gzip-9 vs A; depends on `#483` Core)                                                              |
| **3-Grid resizes (`600 -> 790 -> 900 -> 790`): `geometryReads`**                       | **`0`** (Chromium & WebKit)                                                                                                                                                                 | `0` on pure viewport resize; **`+2` `getComputedStyle` reads per container `ResizeObserver` firing** (plus mount discovery reads)                                                                                    | **`0`** (Chromium & WebKit)                                                                                                                       |
| **3-Grid active observers (`RO` / `MO`)**                                              | **`0`** (Chromium & WebKit)                                                                                                                                                                 | **`4`** (`1` `ResizeObserver` + `3` `MutationObserver`s; Chromium & WebKit)                                                                                                                                          | **`0`** in Grid override engine (Chromium & WebKit)                                                                                               |
| **3-Grid active `matchMedia` listeners**                                               | **`0`** (Chromium & WebKit)                                                                                                                                                                 | **`7`** (`5` shared + `2` distinct queries across 2 viewport scopes; Chromium & WebKit)                                                                                                                              | **`0`** in Grid override engine (Core hooks subscribe only where used)                                                                            |
| **3-Grid `domPropertyWrites` (mount + 3 resizes, 0 resp. cells)**                      | **`0`** (Chromium & WebKit)                                                                                                                                                                 | **`9`** (`3` mount + `6` resize; `13+` on a single crossing with 12 responsive cells — $O(\text{grids} + \text{cells})$)                                                                                             | **`0`** (Chromium & WebKit)                                                                                                                       |
| **Per-cell subscriptions**                                                             | **`0`**                                                                                                                                                                                     | **`0`** (but per-cell inline `style.setProperty` writes on every crossing + `WeakMap` backup/restore)                                                                                                                | **`0`**                                                                                                                                           |
| **Managed `adoptedStyleSheets` (3 active scopes -> teardown)**                         | **`1` shared sheet (`3` `@scope` rules) -> `0` sheets / `0` rules**                                                                                                                         | `0` sheets -> `0` sheets                                                                                                                                                                                             | **`1` shared sheet when Core overrides Grid viewport keys (`0` when inert) -> `0`**                                                               |
| **`GridIntersections` sync (`GI1`–`GI19`, Chromium & WebKit)**                         | **100% intact:** `FixedCqGrid` & `FixedVpGrid` priority flips measure `GI1=1, GI2=0, GI4=0, GI6=0, GI7=0, GI15=0, GI16=0, GI17=0`; `RespVpGrid` measures `GI4<=1, GI6=0`; teardown `GI19=0` | Works via `MutationObserver` + inline writes on `[data-grid-mark-tiers]`, but couples inline `style` mutations to React's own inline `style` ownership                                                               | **100% intact** (identical `@scope` engine to Mechanism A)                                                                                        |
| **Strict CSP (`default-src 'none'; style-src 'self'`)**                                | **PASS** (Chromium & WebKit; `upsertScopeRule` via `adoptedStyleSheets` succeeds while inline `<style>` is blocked)                                                                         | **PASS** for JS `element.style.setProperty` (CSSOM inline mutations allowed; SSR `style="..."` attrs would violate `style-src-attr 'none'`)                                                                          | **PASS** (Chromium & WebKit; identical `adoptedStyleSheets` engine)                                                                               |
| **`16px <-> 20px` `root font-size` parity (Chromium & WebKit)**                        | **PASS (`0` JS work):** viewport `@media` follows UA `16px`; container `@container` follows computed `<html>` `20px` <-> `16px`                                                             | **FAIL (structural gap):** fixed-box container (`500x80px`) never fires `ResizeObserver` -> stays stale at `md` (`3` cols); auto-height text box triggers `ResizeObserver loop` error + `4` `getComputedStyle` reads | **PASS (`0` JS work)**                                                                                                                            |
| **WebKit `@scope` on `display: contents` inside flex parents**                         | **PASS** (Chromium & WebKit; direct `flex-1` `480px` layout + direct `<Grid {...scopeProps} />` root attachment verified)                                                                   | N/A (`display: contents` wrapper works, but no `@scope`)                                                                                                                                                             | **PASS** (Chromium & WebKit)                                                                                                                      |
| **Nested scopes, partial merge, `null` reset, order independence**                     | **PASS** (explicit donut `@scope (root) to (limit)` is DOM-scoped and stylesheet-order independent)                                                                                         | **PASS** (via `closest("[data-js-grid-bp-scope]")` ownership checks, but requires manual `MutationObserver` & backup-store juggling)                                                                                 | **PASS** (inherits nested `GridBreakpointScope` & `ResponsiveProvider` seamlessly)                                                                |
| **Sync with Core hooks (`useBreakpointTier`, `Adaptive`)**                             | Manual (consumer passes same viewport thresholds to both)                                                                                                                                   | Manual (consumer passes same viewport thresholds to both)                                                                                                                                                            | **Automatic** for viewport **Breakpoints** via `<ResponsiveProviderGridBridge>` on `#483`, keeping **Container Breakpoints** strictly independent |
| **SSR + React 19 Hydration**                                                           | **PASS:** `0` recoverable errors, `0` console errors; pre-hydration host CSS -> post-hydration `useLayoutEffect` activation                                                                 | **PASS** in SSR, but relies on post-mount DOM scraping + inline style writes                                                                                                                                         | **PASS:** `0` recoverable errors, `0` console errors                                                                                              |

### Strict CSP Weighted Evaluation (`adoptedStyleSheets` vs `<style>` vs React 19 `<style precedence>`)

| Delivery Mechanism                                | Strict CSP `style-src 'self'` (no `'unsafe-inline'`, no `nonce`)                   | Live Threshold Editing Ergonomics (`md` keystrokes)                    | Teardown & Memory Safety                                      | Verdict                                                  |
| ------------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------- |
| **`document.adoptedStyleSheets` + `replaceSync`** | **Allowed** in Chromium, Safari 16.4+, and Firefox (verified in Proof 7)           | Single shared `CSSStyleSheet` updated atomically in place before paint | Ref-counted per `Document` (`WeakMap`); `0` sheets on unmount | **Selected**                                             |
| **Injected DOM `<style>` tag**                    | **Blocked** without `'unsafe-inline'` or per-request `nonce` (verified in Proof 7) | Creates/mutates DOM nodes inside `<head>` on every keystroke           | Requires manual DOM node lifecycle per scope                  | Rejected (CSP failure)                                   |
| **React 19 `<style href precedence>`**            | **Blocked** under `style-src 'self'` without `nonce`                               | Deduplicated by static `href`; unsuited for high-frequency live edits  | React retains hoisted `<style>` until unmount                 | Rejected (CSP failure + static-stylesheet design target) |

---

## Summary of the 7 Chromium + WebKit Proof Experiments

All 7 browser proofs live in [`tests/browser/grid-live-breakpoints.test.tsx`](tests/browser/grid-live-breakpoints.test.tsx), complemented by 29 Node/jsdom unit tests in [`tests/unit/scope-engine.test.ts`](tests/unit/scope-engine.test.ts) and [`tests/unit/js-resolver.test.ts`](tests/unit/js-resolver.test.ts).

| Proof                                                                                                 | What Was Verified in Both Chromium and WebKit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Executed Result                               |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| **Proof 1 — Fixed-width `790px` multi-tier sibling cascade & input survival**                         | Two sibling viewport Grids (`columns={{ base: 1, sm: 2, md: 3, lg: 4 }}`, solid hero cell with **Guide Clipping** & `unitCell`, responsive **Grid Mark**, and **Automatic Intersection Detection**). Moving `md` `768px -> 816px` on Preview 1 drops Preview 1 to `sm` (`2` cols, unclipped vertical line 2, `--_sq-a: 1`, mark `(2,2)`, auto-marks synced) while Preview 2 stays `md` (`3` cols). Moving `md` to `850px` and resizing `600 -> 700 -> 860 -> 1100 -> 790` keeps `lg` (`1024px`) beating overridden `md`. Clearing restores `md` (`3` cols). Uncontrolled `<input>` node identity, `"Edited"` value, focus, and selection `[1, 4]` survive every transition. Mechanism B comparison confirms `domPropertyWrites > 0` and active listeners/observers, cleaning up to `0` on unmount.                                                                                                                                                                                                               | **PASS** (Chromium `1097ms`, WebKit `1043ms`) |
| **Proof 2 — Nested donut scopes, mode independence & order independence**                             | Outer scope (`viewport={{ sm: "600px", md: "816px" }}`, `container={{ md: "30rem" }}`) wraps Child A (`viewport={{ md: "768px" }}`, inherits outer `sm=600px`), Child B (`viewport={null}`, resets viewport to host `sm=640px, md=768px` while container stays independent), and Child C (`viewport={{ md: null }}`, clears only `md` while inheriting `sm=600px`). Mutating outer `md` `816px -> 840px` _after_ inner scopes mount proves stylesheet update-order independence (`@scope ... to ([data-grid-bp-vp])` prevents outer leaks into Child A/B/C at `620px`, `790px`, `825px`, and `850px`). Container Grids switch solely on `460px -> 480px` regardless of viewport width (`620px`–`850px`).                                                                                                                                                                                                                                                                                                         | **PASS** (Chromium `560ms`, WebKit `574ms`)   |
| **Proof 3 — `@scope` on `display: contents` inside flex parents & direct host attachment**            | Default `<GridBreakpointScope>` (`display: contents`) inside a `600px` flex row (`120px` sidebar + `flex-1` Grid) preserves `480px` Grid width across `undefined -> { md: "816px" } -> undefined`. `useGridBreakpointScope` verified both on an existing flex parent (`0` wrapper nodes) AND spread directly onto `<Grid {...scopeProps} />` in both viewport mode (`[data-slot="grid"]`) and responsive container mode (`[data-slot="grid"]` inside `[data-slot="grid-scope"]`), proving `:where(:scope)` direct-root parity.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | **PASS** (Chromium `310ms`, WebKit `306ms`)   |
| **Proof 4 — Exact `px`/`rem` threshold boundaries & `16px <-> 20px` `root font-size` parity**         | Exact `815px`/`816px` (`md: "816px"` and `md: "51rem"`) and `479px`/`480px` (`container md: "30rem"`) transitions verified. Toggling `html { font-size: 16px -> 20px -> 16px }` proves Mechanism A viewport `@media (width >= 51rem)` stays anchored to UA `16px` (`816px`), while Mechanism A container `@container grid-space (width >= 29rem)` immediately drops from `3` cols (`464px <= 500px`) to `2` cols (`580px > 500px`) and recovers on `16px` with **`{ geometryReads: 0, observers: 0, subscriptions: 0 }`**. Isolated Mechanism B fixed-box container (`500px x 80px`) proves the structural `ResizeObserver` gap (remains stale at `3` cols at `20px`).                                                                                                                                                                                                                                                                                                                                           | **PASS** (Chromium `505ms`, WebKit `501ms`)   |
| **Proof 5 — Host `@theme` (`sm: 42rem`), deleted `lg`, custom `card` key & cross-origin fallback**    | Replaces document stylesheets with a custom host theme (`sm: 42rem`, `md: 48rem`, `lg` omitted/`initial`, custom container key `card: 22rem`). Overriding only `md: "816px"` preserves host `sm` (`672px`, not default `640px`), keeps deleted `lg` inactive even at `1200px`, and preserves custom container key `card` (`352px`) while allowing live override `card: "400px"`. Injecting a simulated cross-origin stylesheet whose `cssRules` getter throws `DOMException("SecurityError")` falls back cleanly to `:root --breakpoint-sm: 42rem` + defaults without throwing.                                                                                                                                                                                                                                                                                                                                                                                                                                  | **PASS** (Chromium `850ms`, WebKit `781ms`)   |
| **Proof 6 — `GridIntersections` sync (`GI1`–`GI19`), 3-Grid runtime counters & teardown**             | Tests three Grids with `<GridIntersections>`: fixed-column container Grid (no `[data-slot="grid-scope"]`; `[data-slot="grid"]` itself carries `@container/grid-space`), fixed-column viewport Grid, and responsive solid-cut viewport Grid. Verifies `[data-grid-mark-tiers]` resets to `1px` (never `0px`), priority-only flips meet `GI1=1, GI2=0, GI4=0, GI6=0, GI7=0, GI15=0, GI16=0, GI17=0`, responsive cut recalculation meets `GI4<=1, GI6=0`, and teardown meets `GI19=0`. Across 3 independent opted-in Grids over `600 -> 790 -> 900 -> 790`, Mechanism A records `0` observers, `0` subscriptions, `0` geometry reads, `1` shared adopted sheet (`3` rules) -> `0` on unmount; Mechanism B records `4` observers (`1` RO + `3` MO), `7` `matchMedia` listeners, and `9` DOM property writes -> `0` active on unmount.                                                                                                                                                                                | **PASS** (Chromium `1231ms`, WebKit `1218ms`) |
| **Proof 7 — Strict CSP, SSR/hydration, scripts-disabled invariance, validation & Mechanism C bridge** | (1) `srcdoc` iframe with `default-src 'none'; style-src 'self'` blocks inline `<style>` while real `scope-engine` `upsertScopeRule` / `removeScopeRule` updates viewport & container Grids via `adoptedStyleSheets` (`1` managed sheet -> `0` on cleanup); (2) `renderToString` + `hydrateRoot` produces `0` recoverable/console errors, keeps pre-hydration host CSS, and activates override seamlessly post-hydration; (3) scripts-disabled iframe confirms base `Grid` invariance with zero override attributes; (4) `""`, `"abc"`, `"-5px"` emit dev warnings and fall back without losing input focus/selection, while non-ascending `md: "70rem" >= lg` warns and preserves static key cascade order (`lg` wins at `1200px`); (5) Mechanism C `<ResponsiveProviderGridBridge>` on `#483` overrides `:root --breakpoint-md: 51rem` with local `<ResponsiveProvider breakpoints={{ md: "55rem" }}>`, switching `useBreakpointTier` and `<Grid>` together at `880px` and adopting `0` stylesheets when inert. | **PASS** (Chromium `1016ms`, WebKit `998ms`)  |

### Real Browser Quirks Discovered & Resolved During Verification

1. **Mechanism B `ResizeObserver` dual failure mode under `html { font-size: 20px }` (Proof 4):** Running real Chromium and WebKit revealed two complementary flaws in `ResizeObserver`-based container overrides:
   - On an **auto-height text Grid** (`width: 500px`, no fixed height), changing `html { font-size: 16px -> 20px }` unexpectedly fires `ResizeObserver` via text `blockSize` growth (`+2` `getComputedStyle` reads), switching `3` cols -> `2` cols, which changes height again mid-pass and triggers `[Error: ResizeObserver loop completed with undelivered notifications.]` (`+4` total reads across 2 passes).
   - On a **fixed-box Grid** (`width: 500px; height: 80px`), neither `inlineSize` nor `blockSize` changes, so `ResizeObserver` never fires at all and the Grid remains permanently stale at `3` cols.
   - Isolating Mechanism A from Mechanism B during Proof 4's page-global `createLayoutRuntimeCounter()` check confirmed Mechanism A handles both cases natively with `0` geometry reads, `0` observers, `0` subscriptions, and zero `ResizeObserver` loop warnings.
2. **Global rAF tracking across concurrent Grids (Proof 6):** `trackGridIntersectionsReads()` counts `rafExecuted` window-globally rather than per-`gridEl`. When `FixedVpGrid` (priority-only responsive **Grid Mark**) and `RespVpGrid` (track + **Guide Clipping** recalculation) shared one button toggle, `RespVpGrid`'s legitimate `GI4 = 1` recalculation rAF appeared in `FixedVpGrid`'s `GI16` snapshot. Separating their toggle controls verified that `FixedVpGrid` itself incurs **`0` reads, `0` rAFs, and `0` new observers** (`GI15 = GI16 = GI17 = 0`), while `RespVpGrid` batches cleanly into `GI4 <= 1`, `GI6 = 0`.
3. **Rolldown `createContext` side-effect coupling in Mechanism A vs C:** Co-locating `ResponsiveProviderGridBridge` inside `grid-breakpoint-scope.tsx` caused standalone Mechanism A imports to retain `965 B` (raw rendered) of `registry/core/` (`use-responsive-surface.ts`, `responsive-engine.ts`, `responsive-config.ts`) due to module-level `createContext` calls in `responsive-config.ts`. Splitting `ResponsiveProviderGridBridge` into [`prototypes/responsive-provider-grid-bridge.tsx`](prototypes/responsive-provider-grid-bridge.tsx) reduced standalone Mechanism A's Core footprint to **`0 B`**, locked by a Rolldown unit test in [`tests/unit/scope-engine.test.ts`](tests/unit/scope-engine.test.ts).
4. **Cascade layer fidelity in strict-CSP iframe harness (Proof 7):** Tailwind v4 places base `[data-slot="grid"]` declarations inside `@layer components` and responsive utilities inside `@layer utilities`. Declaring `@layer components, utilities;` in the CSP iframe's base adopted sheet replicates real host layering so unlayered `@scope` blocks cleanly override `@layer utilities` without interfering with static inline styles.

### Commands to Reproduce

```bash
# 1. Spike TypeScript check (0 errors)
pnpm exec tsc --noEmit -p research/grid-live-breakpoints-450/tsconfig.json

# 2. Spike unit & Rolldown bundle isolation tests (29/29 tests)
pnpm exec vitest run --config research/grid-live-breakpoints-450/vitest.spike.config.ts --project spike-unit

# 3. Spike Chromium proof suite (7/7 proofs — serialized with repo heavy lock)
node scripts/with-heavy-lock.mjs pnpm exec vitest run --config research/grid-live-breakpoints-450/vitest.spike.config.ts --project spike-chromium

# 4. Spike WebKit proof suite (7/7 proofs — run sequentially after Chromium)
node scripts/with-heavy-lock.mjs pnpm exec vitest run --config research/grid-live-breakpoints-450/vitest.spike.config.ts --project spike-webkit

# 5. Root repository gates (zero regressions)
pnpm check:t1
pnpm docs:check:t1
pnpm quality:check 1ba80ad8
```

---

## Verified Engineering Traps & Contracts

Every item below is encoded in the prototypes and locked by Chromium, WebKit, and unit assertions:

1. **The `768px`–`816px` full-ladder law:** At `790px`, the host stylesheet's compiled `@layer utilities` `md:` rule (`>= 768px`) still matches. Emitting only the overridden `md: 816px` rule cannot neutralize the host `md:` rule, and emitting only a reset drops the Grid all the way to `base` instead of `sm`. An active scope MUST emit (a) an unlayered `:where(...)` `(0,0,0)` mode-scoped base reset (beating `@layer utilities` while losing to static inline `style` props like `columns={3}`) followed by (b) the **full active-tier cascade ladder** (`sm`, overridden `md`, `lg`, `xl`, `2xl`, …) in static key order.
2. **`[data-grid-mark-tiers]` MUST reset to `initial` (never `var(--_mxk-base, 0)`):** `GridIntersections` measures tier probes via `width: var(--_mxk-vp, 1px)` (or `--_mxk-cq`). Resetting `--_mxk-vp` to `var(--_mxk-base, 0)` evaluates to `0px`, which collapses the probe width to `0` (`tiers[Math.round(0) - 1] === undefined`) and permanently freezes `GridIntersections` tier tracking. Resetting `[data-grid-mark-tiers^="viewport:"]` / `[data-grid-mark-tiers^="container:"]` to `--_mxc-*: initial; --_mxk-*: initial;` lets `var(--_mxk-*, 1px)` fall back to `1px` (`"base"`).
3. **Six shared viewport/container custom properties:** `--_grid-cols`, `--_grid-rows`, `--_cut-v`, `--_cut-v-tier`, `--_cut-h`, and `--_cut-h-tier` are shared between viewport and container modes. Viewport resets MUST qualify `[data-responsive="viewport"]` and container resets MUST qualify `:not([data-responsive="viewport"])` so overriding one mode never resets the other.
4. **`:where(:scope)` direct-root & wrapper parity:** To support both `<GridBreakpointScope>` wrappers and zero-wrapper `<Grid {...scopeProps} />` host attachment, Step 1 base resets match both `:scope[data-slot="grid"]...` and descendant `[data-slot="grid"]...`, and Step 2 `columns`/`rows` tier rules emit `:where(:scope).<escaped>, .<escaped>`. On responsive container Grids (`[data-slot="grid-scope"] > [data-slot="grid"]`), `...props` lands on `[data-slot="grid"]`, which sits _inside_ `@container/grid-space`, so `@container grid-space (...)` still resolves its enclosing `[data-slot="grid-scope"]` cleanly.
5. **`container-name: grid-space` preservation & fixed-column Grids:** Never rename `grid-space` or introduce an extra container wrapper (which would leak nested Grids to outer containers). Fixed-column container Grids with a responsive **Grid Mark** render no `[data-slot="grid-scope"]` wrapper and instead place `@container/grid-space` directly on `[data-slot="grid"]`; both Mechanism A (`@container grid-space`) and `GridIntersections` handle this without special DOM wrappers.
6. **`display: contents` stability & focus survival:** `<GridBreakpointScope>` renders one permanent `<div style={{ display: "contents" }}>` wrapper across inactive (`undefined`), active (`{ md: "816px" }`), and host-reset (`null`) states, toggling only `data-grid-bp-vp` / `data-grid-bp-cq` attributes. Descendant `<Grid>` nodes, cells, uncontrolled `<input>` elements, focus, edited values, and text selection ranges are never remounted or disturbed.
7. **`rem` / `em` / `20px` `root font-size` spec split:** CSS Media Queries resolve `rem`/`em` against the UA initial font size (`16px`), ignoring author `html { font-size: 20px }`. CSS Container Queries resolve `rem` against the computed `<html>` font size (`20px`) and `em` against the container's computed font size. Emitting native `@media (width >= <length>)` and `@container grid-space (width >= <length>)` guarantees 100% browser spec fidelity without font-size observers.
8. **Same-origin CSSOM declaration-value discovery & cross-origin `SecurityError` caveat:** `discoverHostBreakpoints()` walks `document.styleSheets` (skipping `@scope` rules and the managed adopted sheet) and reads compiled Grid declaration values (`--_grid-cols: var(--_gc-<tier>)`, etc.) inside `@media` and `@container grid-space` rules rather than parsing brittle `selectorText`. This discovers customized host `@theme` widths (`sm: 42rem`), custom registered keys (`card: 22rem`), and deleted host variants (`--breakpoint-lg: initial`, omitted from CSSOM and therefore kept deleted).
   - **Cross-origin caveat:** If a host app serves its compiled Tailwind stylesheet from a cross-origin CDN without `crossorigin="anonymous"` and matching `Access-Control-Allow-Origin` headers, reading `sheet.cssRules` throws `SecurityError`. `discoverHostBreakpoints()` catches `SecurityError`, records `hadCrossOriginError: true`, and falls back to computed `:root` `--breakpoint-*` / `--container-*` tokens (`@theme static`) and canonical Tailwind v4 defaults. Under that fallback, non-`@theme static` custom widths and deleted host variants cannot be detected from CSSOM; apps loading cross-origin CSS should either enable CORS on the stylesheet or publish `@theme static`.
9. **Non-ascending overrides (`md >= lg`) & static delta compression:** `Grid` planners emit minimal per-tier deltas assuming the static ascending key order in `GRID_BREAKPOINTS`. If an editor temporarily moves `md` above `lg` (e.g., `md: "70rem"` while `lg` is `64rem`), the engine emits a deduplicated dev warning and **strictly preserves static key cascade order** in the generated `@scope` ladder (`md` emitted before `lg`), so `lg` continues to beat `md` above `1120px` and planner delta compression never drops cuts or marks.
10. **Arbitrary consumer Tailwind utility boundary:** Opt-in Grid breakpoint overrides govern **Grid**'s internal layout custom properties (`--_grid-cols`, `--_grid-rows`, `--_c-start-*`, `--_r-start-*`, `--_c-span-*`, `--_r-span-*`, `--_sq-a-*`, `--_cut-*`, `--_mx*-*`, `--_my*-*`). They intentionally do **not** rewrite arbitrary consumer Tailwind utilities such as `md:gap-6` or `md:hidden` (which remain compiled into the host stylesheet's `@layer utilities`). Consumers who also need responsive React branching or surface adaptation inside a preview should compose `<ResponsiveProvider>` + `<ResponsiveProviderGridBridge>` with Core's `Adaptive` / `ByBreakpoint` / `useBreakpointTier`.

---

## Recommended Consumer API & Precedence Contract

### 1. Public Surface (Two Decoupled Opt-In Entries)

Keep base `Grid` untouched and ship two opt-in registry items (or entry points) so standalone layout consumers incur zero Core dependency:

```ts
// Entry 1: standalone `@ui/shadcn-extended/grid-breakpoint-scope` (0 Core dependency)
export type GridBreakpointOverrideMap<TKey extends string = string> = Readonly<
  Partial<Record<TKey, string | null | undefined>>
>

export type GridModeOverrideInput<TKey extends string = string> =
  GridBreakpointOverrideMap<TKey> | null | undefined

export interface GridBreakpointScopeOptions {
  viewport?: GridModeOverrideInput<GridViewportBreakpoint | (string & {})>
  container?: GridModeOverrideInput<GridContainerBreakpoint | (string & {})>
  breakpointTable?: Readonly<{
    viewport?: Readonly<Record<string, GridBreakpointClasses>>
    container?: Readonly<Record<string, GridBreakpointClasses>>
  }>
  targetDocument?: Document | null
}

export function GridBreakpointScope(
  props: GridBreakpointScopeOptions & {
    children?: ReactNode
    className?: string
  },
): ReactElement

export function useGridBreakpointScope(options?: GridBreakpointScopeOptions): {
  scopeProps: {
    "data-grid-bp-vp"?: string
    "data-grid-bp-cq"?: string
  }
  activeViewportScopeId: string | undefined
  activeContainerScopeId: string | undefined
  effectiveViewportOverrides: Readonly<Record<string, string>>
  effectiveContainerOverrides: Readonly<Record<string, string>>
}

// Entry 2: optional Core bridge `@ui/shadcn-extended/responsive-provider-grid-bridge`
// (depends on `#483` ResponsiveProvider + `grid-breakpoint-scope`)
export function ResponsiveProviderGridBridge(props: {
  children?: ReactNode
  container?: GridModeOverrideInput<GridContainerBreakpoint | (string & {})>
  breakpointTable?: GridBreakpointScopeOptions["breakpointTable"]
  className?: string
}): ReactElement
```

### 2. Consumer Ergonomics

```tsx
// Pattern A: Standalone live layout preview (0 Core dependency)
<GridBreakpointScope viewport={{ md: previewMd }} container={{ md: cardMd }}>
  <Grid responsive="viewport" columns={{ base: 1, sm: 2, md: 3, lg: 4 }}>
    {/* tracks, spans, Guide Clipping, Grid Marks & GridIntersections update live */}
  </Grid>
</GridBreakpointScope>

// Pattern B: Zero-wrapper host attachment (direct onto <Grid> or an existing flex container)
const { scopeProps } = useGridBreakpointScope({ viewport: { md: "816px" } })
<Grid {...scopeProps} responsive="viewport" columns={{ base: 1, sm: 2, md: 3 }} />

// Pattern C: Unified Core ResponsiveProvider + Grid subtree (requires #483)
<ResponsiveProvider breakpoints={{ md: "55rem" }}>
  <ResponsiveProviderGridBridge container={{ md: "30rem" }}>
    {/* Core hooks (useBreakpointTier, Adaptive) AND viewport Grids share md=55rem;
        Container Breakpoints stay strictly independent at md=30rem */}
  </ResponsiveProviderGridBridge>
</ResponsiveProvider>
```

### 3. Precedence & Nesting Contract

1. **Precedence chain (highest to lowest):**
   `closest local override` > `enclosing parent override` > `host @theme / @theme static` > `compiled Tailwind v4 defaults`.
2. **Per-key inheritance & reset semantics:**
   - Omitting a mode (`viewport={undefined}`) passes through the enclosing scope without creating a donut stop boundary.
   - Passing a partial map (`viewport={{ md: "816px" }}`) merges per-key over parent overrides (`sm` inherited from parent or host).
   - Passing `{ md: null }` clears only `md` back to host baseline while keeping inherited sibling overrides (if all inherited keys are cleared, emits a `"host"` stop boundary with `0` active CSS rules).
   - Passing `viewport={null}` or `container={null}` explicitly resets that mode to the host stylesheet via `data-grid-bp-vp="host"` / `data-grid-bp-cq="host"` (a donut `<limit>` that blocks enclosing scopes with `0` emitted CSS rules).
3. **Strict mode independence:** Viewport **Breakpoint** and **Container Breakpoint** use separate React contexts, separate DOM attributes (`data-grid-bp-vp` vs `data-grid-bp-cq`), and separate `@scope` blocks. Resetting or mutating one mode never affects or re-renders the other.
4. **Registered keys & live-editor hygiene:** Only keys registered in `GRID_BREAKPOINTS` (or `breakpointTable`) are accepted; unknown keys warn once in dev and are ignored. Invalid transient lengths (`""`, `"abc"`, `"-5px"`, `calc(...)`, CSS injection payloads) warn once in dev and fall back to the parent/host threshold without throwing or dropping focus.
5. **Alignment with `#483` (`ResponsiveProvider`):** Because `#483` (PR `#484`) tracks `overriddenBreakpoints` and gives explicit `ResponsiveProvider` overrides precedence over `:root` tokens while preserving sibling tiers, `<ResponsiveProviderGridBridge>` forwards _only_ explicitly overridden keys that exist in the active Grid viewport table and adopts `0` stylesheets whenever no Grid viewport keys are overridden.

### 4. Deferred Glossary Proposal

Per spike boundaries, `GLOSSARY.md` is intentionally unchanged until the owner approves a public API. If Mechanism C is promoted to a public registry feature, consider adding one canonical term:

- **Proposed term — Breakpoint Scope** _(avoid: breakpoint override wrapper, dynamic media scope, theme override)_: An opt-in subtree boundary that overrides one or more registered **Breakpoint** or **Container Breakpoint** threshold lengths for descendant **Grids** at runtime without modifying the host stylesheet or affecting sibling subtrees.

---

## Proposed Quality Register Rows (Pending Owner Sign-Off)

The rows below are **proposals only** (`docs/testing.md` and cost-contract ADRs `ADR-0032` / `ADR-0035` / `ADR-0036` / `ADR-0039` are untouched in this spike). If Mechanism C is adopted, add a dedicated ADR and promote these rows into `docs/testing.md#quality-register`:

| Dimension                                                                                   | Proposed Rule                                                                                            | Proposed Check                                                                           | Tier           |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | -------------- |
| **GB1 · Managed `adoptedStyleSheets` per document across active scopes**                    | ADR ceiling `1` while active, `0` when inactive or after teardown                                        | `pnpm test:unit layout` + `pnpm test:browser layout` + `pnpm test:browser:webkit layout` | T1, Merge / T2 |
| **GB2 · Client geometry and style reads per viewport or container resize after activation** | ADR ceiling `0` across at least 3 opted-in Grids over 3 consecutive resizes                              | `pnpm test:browser layout` and `pnpm test:browser:webkit layout`                         | Merge / T2     |
| **GB3 · Live observers (`RO`/`MO`/`IO`) and `matchMedia` listeners owned by scope engine**  | ADR ceiling `0` each (on mount, resize, and teardown)                                                    | `pnpm test:browser layout` and `pnpm test:browser:webkit layout`                         | Merge / T2     |
| **GB4 · Per-cell subscriptions and inline DOM property writes per resize**                  | ADR ceiling `0` each                                                                                     | `pnpm test:browser layout` and `pnpm test:browser:webkit layout`                         | Merge / T2     |
| **GB5 · Extra wrapper elements for `useGridBreakpointScope` host attachment**               | ADR ceiling `0` (`GridBreakpointScope` uses `1` stable `display: contents` node, `0` remounts on toggle) | `pnpm test:unit layout` + `pnpm test:browser layout` + `pnpm test:browser:webkit layout` | T1, Merge / T2 |
| **GB6 · Override/Core JS and React Flight client refs added to un-opted-in base `Grid`**    | ADR ceiling `0 B` / `0` modules (`GR1`–`GR18`, `PE1`–`PE4`, `CM1`–`CM10`, `GI1`–`GI19` unchanged)        | `pnpm test:unit layout` (Rolldown isolation gate)                                        | T1             |
| **GB7 · Core (`registry/core/`) bytes bundled into standalone `GridBreakpointScope`**       | ADR ceiling `0 B` (`ResponsiveProviderGridBridge` packaged separately)                                   | `pnpm test:unit layout` (Rolldown isolation gate)                                        | T1             |
| **GB8 · Inline `<style>` DOM elements injected by `GridBreakpointScope`**                   | ADR ceiling `0` (strict CSP `style-src 'self'` compliant)                                                | `pnpm test:browser layout` and `pnpm test:browser:webkit layout` (strict-CSP iframe)     | Merge / T2     |
| **GB9 · Redundant `CSSStyleSheet.replaceSync` calls on semantically unchanged re-renders**  | ADR ceiling `0`                                                                                          | `pnpm test:unit layout`                                                                  | T1             |

---

## Spike Inventory & Cleanup

Files contained exclusively under `research/grid-live-breakpoints-450/`:

- `README.md` — this comparative exploration report
- `tsconfig.json` — isolated spike TypeScript configuration
- `vitest.spike.config.ts` — isolated Vitest configuration (`spike-unit`, `spike-chromium`, `spike-webkit`)
- `prototypes/types.ts` — shared override & scope TypeScript contracts
- `prototypes/scope-engine.ts` — Mechanism A pure CSS `@scope` donut generator, same-origin CSSOM host discovery, length validation, and ref-counted `adoptedStyleSheets` manager
- `prototypes/grid-breakpoint-scope.tsx` — Mechanism A `<GridBreakpointScope>` (`display: contents`) and `useGridBreakpointScope` hook (`0 B` Core dependency)
- `prototypes/responsive-provider-grid-bridge.tsx` — Mechanism C optional decoupled `<ResponsiveProviderGridBridge>` layered on `#483`
- `prototypes/js-resolver-scope.tsx` — Mechanism B `<JsGridBreakpointScope>` (`matchMedia` + `ResizeObserver` + `MutationObserver` baseline comparison prototype)
- `tests/unit/scope-engine.test.ts` — 17 unit + Rolldown bundle isolation tests for Mechanism A & C
- `tests/unit/js-resolver.test.ts` — 12 unit tests for Mechanism B
- `tests/browser/grid-live-breakpoints.test.tsx` — 7 end-to-end Chromium & WebKit proof experiments

### Cleanup

Once this exploration is promoted into an ADR/implementation PR or archived, remove the entire spike cleanly in one command (zero external files reference this directory):

```bash
rm -rf research/grid-live-breakpoints-450/
```
