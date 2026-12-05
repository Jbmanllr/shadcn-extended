# ADR-0014: Composable Time, Time-Range, and Date-Time Pickers, Pure Temporal Engines, and Pure-CSS Mobile Tabs

- **Status:** Accepted
- **Date:** 2026-12-05
- **Source:** [Issue #165](https://github.com/Jbmanllr/shadcn-extended/issues/165), [Issue #166](https://github.com/Jbmanllr/shadcn-extended/issues/166)
- **Related:** [ADR-0001](0001-responsive-resolution-engine-and-api.md), [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md), [ADR-0004](0004-registry-architecture-and-verification.md), [ADR-0005](0005-tier2-selection-commit-and-picker-keyboard-hygiene.md), [ADR-0008](0008-responsive-select-adapted-listbox-and-value-resolution.md), [ADR-0009](0009-architectural-governance-and-layer-enforcement.md), [ADR-0011](0011-facet-filter-and-header-architectural-normalization.md), [ADR-0013](0013-architectural-entropy-normalization-and-enforceable-invariants.md)

## Context

Stock `shadcn/ui` and `@base-ui/react` ship no composable **Wall Time**, **Time Range**, or date-and-time picker primitives, and `react-day-picker` v10 is date-only (`useSingle` overwrites wall time on day click and clears selection on same-day re-click). Building six public picker entry points (`TimePicker`, `ResponsiveTimePicker`, `TimeRangePicker`, `ResponsiveTimeRangePicker`, `DateTimePicker`, and `ResponsiveDateTimePicker`) exposed five architectural hazards:

1. **Dependency leakage and manifest cycles:** Pure **Wall Time** pickers must never pull `date-fns`, `react-day-picker`, `Calendar`, `Drawer`, or `Sheet`, single-time and non-responsive `DateTimePicker` must never pull stock `Tabs`, and sharing host `Calendar` wrapping across date and date-time pickers would create a `date-picker-base <-> calendar-adapter` cycle if neutral formatting helpers stayed coupled to `DatePickerBase`.
2. **Host-TZ leakage and DST defects:** Wall-clock `new TZDate(y, m, d, ...)` and `date-fns/set` leak host TZ on fall-back ambiguity, shift `startOfDay` across zones (`America/Santiago` under `TZ=Australia/Lord_Howe`), corrupt DST-free zones (`America/Phoenix`), and invert `-00:MM` offsets (`@date-fns/tz@1.5.0`), while invalid dates (`new Date(NaN)`) and malformed `timeZone` strings throw `RangeError`.
3. **Safari input/button races and mobile gesture collisions:** Typing into a time `<input>` and immediately clicking `Apply`, `Clear`, `Reset`, or `Cancel` races `blur` against button activation; scrolling `Columns` inside a bottom **Drawer** can accidentally swipe-dismiss the **Drawer**; and `<input>` fonts below `16 px` trigger iOS Safari auto-zoom.
4. **Mobile Date+Time double scroll and tab-bar jump:** Stacking stock `Calendar` (`aspect-square` cells `~450 px` tall) above a scrollable **Time View** overflows `375×548` Safari iOS viewports with double vertical scroll, while toggling `display: none` tabs shifts the tab bar by `99–248 px` and JS height measurement fails on `defaultActiveTab="time"`, `showWeekNumber`, or custom `classNames`.
5. **DOM and render performance traps:** Arbitrary `1 min` steps generate up to `1,440` options, yet default virtualization or `content-visibility: auto` breaks native browser focus/scroll-into-view, keyboard roving, and measured popover sizing for typical `24–96` option pickers.

## Decision

### 1. Two-Stage DRY Picker Foundations & Strict Capability Isolation

Split shared picker infrastructure into capability-scoped, acyclic leaves and internal UI foundations (`INTERNAL_UI_ITEMS`, zero widening of `SHARED_INTERNAL_UI_ALLOWLIST` — every consumer imports canonical entry points):

- **Pure runtime & picker `registry:lib` leaves:**
  - **`ReactUtils` (`react-utils`, Tier 1):** Zero-dependency React 19 ref and layout-effect utilities (`mergeRefs`, `useMergedRefs`, `useIsomorphicLayoutEffect`), shared by `ResponsiveOverlay` (preserving re-exports), `FacetedFilter`, `CalendarAdapter`, and the new picker foundations. Zero-dep hooks (`use-nav-indicator`, `use-virtual-keyboard`) and `ScrollProgress` retain local copies to stay dependency-free.
  - **`PickerRovingNavigation` (`picker-roving-navigation`, Tier 2):** Zero-dependency pure roving focus, typeahead, and scroll-overflow engine (`ActiveOptionStore` for `useSyncExternalStore`, 1D and 2D grid roving resolvers, cached `Intl.Collator(undefined, { usage: "search", sensitivity: "base" })` + NFC/2-digit-numeric/AM-PM typeahead, duck-typed DOM adapters with zero `instanceof Element`, and zero-re-render `syncScrollOverflowAttributes`). Shared across all **Time Views** and `ResponsiveSelect`'s `AdaptedListbox` (eliminating duplicate roving/typeahead logic without altering `ResponsiveSelect` behavior).
  - **`TimeGrid` (`time-grid`, Tier 2):** Zero-dependency pure TypeScript **Wall Time** engine (zero React, DOM, `date-fns`, or `react-day-picker`) implementing canonical 24-hour **Wall Time** (`"HH:mm"` / `"HH:mm:ss"` / `null`), `00:00:00`-anchored step grids, O(1) field-by-field ceiling `hasEnabledTime` (no `86,400`-second scans), **Overnight Window** (`min > max`) circular `nearestEnabledTime` with `min` tie-break, `ColumnGoal` target preservation across constrained `Columns` navigation, chronological `enumerateGridTimes` (`isNextDay`), NFKC/Arabic-Indic/Persian tolerant `parseTimeInput`/`resolveTypedTime`, **Sticky Duration** window-offset arithmetic (`shiftTimeBySeconds` with `dayOffset`), and SSR-safe UTC `Intl.DateTimeFormat.formatToParts` formatting under a bounded `MAX_FORMATTER_CACHE_SIZE = 64` cache.
  - **`DateTimeHelpers` (`datetime-helpers`, Tier 2):** Zero-dependency, RSC-safe pure temporal engine (zero React, `date-fns`, `react-day-picker`, DOM, or host-TZ coupling):
    - `isValidDate` (strict finite ECMAScript `TimeClip` bounds) and bounded-cache `normalizeTimeZone` (rejecting empty/whitespace strings, malformed `"UTC+2"`/`"GMT+2"` zones, and `-00:MM` offsets with `warnDevOnce`).
    - `getWallDateTimeParts` using bounded-cache `Intl.DateTimeFormat.formatToParts` (`hourCycle: "h23"`, mapping `24 -> 0`) and `setUTCFullYear`/`setUTCHours` (never `Date.UTC` year `0..99` remapping).
    - Publicly exported hardened `±24 h` TC39 Temporal-aligned **DST Disambiguation** resolver `resolveWallDateTime` (`"compatible"` | `"earlier"` | `"later"` | `"reject"`), verified at `0 / 531,960` mismatches against `Temporal.ZonedDateTime.from` across 418 IANA zones (1900–2040), bit-identical across host time zones.
    - Proven envelope spring-forward gap detector `getDstGapsForDay` probing `[UTC(J) - 14 h, UTC(J+1) + 12 h]` split at `+25 h` with second-precision bisection under a bounded `MAX_DST_GAP_CACHE_SIZE = 128` cache, verified at `0 / 10,419` missed gap days across 418 zones (1970–2040), including partial-hour gaps (`Australia/Lord_Howe`) and all 5 skipped dateline days (`Pacific/Apia` -> `[0, 86400]`).
  - **`CalendarDateHelpers` (`calendar-date-helpers`, Tier 2):** Acyclic neutral calendar formatting and timezone helper module (`FULL_DATE_FORMAT_OPTIONS`, bounded-cache `getCachedDateTimeFormat`, `formatDateValue`, `getTodayInTimeZone`, `startOfMonthInTimeZone`) depending solely on `datetime-helpers`, subpath `date-fns/*`, and `react-day-picker` (`TZDate`) — breaking the `date-picker-base <-> calendar-adapter` cycle and keeping `EdgeDirection` and `ResponsiveEngine` out of neutral calendar helpers.
- **Shared internal UI foundations (`INTERNAL_UI_ITEMS`):**
  - **`PickerShell` (`picker-shell`):** Containerless non-responsive picker shell owning `SelectionCommit`, single opt-in `aria-live="polite"`, host `Popover` (with `Popover.Close`), inline `Panel` (`role="group"`, enforcing the four inline guards), `PickerValue`, `PickerPresets`/`PickerPreset`, `PickerFooter`, and opt-in `PickerFormField`/`usePickerFormField` (single root `<form>` `reset` coordinating `N` hidden 24-hour or ISO proxies).
  - **`ResponsivePickerShell` (`responsive-picker-shell`):** Composes `PickerShell` inside `ResponsivePopover`, `ResponsivePickerFrame` (preserving single inset owner per [ADR-0013](0013-architectural-entropy-normalization-and-enforceable-invariants.md) with zero extra wrapper DOM), and `useTouchSafeInitialFocus`.
  - **`PickerTabs` (`picker-tabs`):** Isolates unmodified host `Tabs` (`registryDependencies: ["tabs"]`) exclusively to tabbed pickers (`TimeRangePicker`, `ResponsiveTimeRangePicker`, `ResponsiveDateTimePicker`), adding `min-h-11` (`44 px`) adapted tab sizing, `keepMounted` panel default, and active `[role="tabpanel"]:not([hidden])` `initialFocus` bounding. Single-time pickers (`TimePicker`, `ResponsiveTimePicker`) and non-responsive `DateTimePicker` forbid `picker-tabs`/`tabs`.
  - **`CalendarAdapter` (`calendar-adapter`):** Props-driven shared wrapper around unmodified host `Calendar` serving `DatePickerBase`, `DateTimePicker`, and `ResponsiveDateTimePicker` (superseding context-coupled calendar wrapping), standardizing uniform `44 px` adapted mobile cells (`aspect-auto h-(--cell-size) min-h-11` on `day_button` and `showWeekNumber`-branched `:nth-child(2)`/`:first-child` left selection radius on `day`) while preserving `aspect-square` on **Native Surface** `Popover` (see [ADR-0002](0002-shared-overlay-runtime-and-host-primitive-wrapping.md) Exception 7).
  - **`TimePickerBase`, `TimeRangePickerBase`, and `DateTimePickerBase`:** Split React 19 `use()` contexts (`Config`, `Actions`, `Committed`, `Display`, `Container`) with render-injected scroll-body adapters, wall-intent `DateTimeDraft` (`ymd`, `wallTime`, `occurrencePreference`, `resolvedDate`) preventing DST drift across day clicks, and zero direct `SelectionCommitContext` reads inside **Time Views**.

### 2. Multi-Input Flush/Discard Contract (Rejecting `suppressNextBlurFlush`)

Extend `useSelectionCommit` with an `N`-input `PendingInputController` registry (`flushPendingInput`, `discardPendingInput`, `hasDirtyPendingInput`) exposed on `UseSelectionCommitResult` — **never** on `SelectionCommitMeta` (preserving exact `Object.keys(commit.meta) === ["activeSurface", "edge"]` and `ResponsiveFiltersContext` compatibility):

- `commit()` invokes `flushPendingInput()` before reading the draft snapshot and aborts on `false` (unparseable text), making `flushPendingInput()` the sole emitter of `onInvalidInput`.
- `discard()`, `cancel()`, `Clear`, `Reset`, `Now`, view picks, and `<form>` `reset` invoke `discardPendingInput()`, clearing local edit text, invalid flags, and `setCustomValidity("")` without spurious blur errors.
- `handleOpenChange()` checks consumer `onOpenChange` and `!details.isCanceled` before mutating or discarding, and blocks unintended dismissal under `dismissPolicy="prevent"` whenever any registered input reports `hasDirtyPendingInput() === true`.
- `onMouseDown(e => e.preventDefault())` on discard actions plus `relatedTarget?.closest("[data-time-picker-discard-input]")` for keyboard activation eliminates the Safari blur-vs-click race cleanly without fragile boolean `suppressNextBlurFlush` flags.

### 3. Deferred Detached Overlay `handle` in v1

Responsive time and date-time pickers (`ResponsiveTimePicker`, `ResponsiveTimeRangePicker`, `ResponsiveDateTimePicker`) defer `createResponsiveOverlayHandle<Payload>()` in v1, while still relaying controlled `triggerId`, `open`/`onOpenChange`, `finalFocus`, and `actionsRef` (supporting multi-trigger coordination such as `TimeRangePicker`'s dual `"from"`/`"to"` triggers without expanding `ResponsiveOverlayController`).

### 4. No Default Virtualization or `content-visibility: auto`

`TimeSlots` and `TimeList` render standard DOM items without virtualization, `content-visibility: auto`, or `contain-intrinsic-size`:

- Standard picker grids (`24–96` items at `15–60 min` steps) render instantaneously with exact native focus, `offsetTop` centering, and popover layout measurements.
- Fine-grained grids emit `warnDevOnce` above `288` items (`5 min` full-day step) and enforce a safe default cap of `maxItems = 1440` (`1 min` full-day step, also warning once, with an explicit `maxItems` opt-out prop) so misconfigured `secondStep={1}` grids (`86,400` slots) cannot freeze the browser.

### 5. Pure-CSS `0 px` `ResponsiveDateTimePickerTabs` Layout

In `ResponsiveDateTimePickerTabs` (`layout="auto" | "tabs" | "side-by-side"`), adapted **Drawer** and **Sheet** **Surfaces** render `Date` and `Time` panels via pure CSS rather than JS height measurement (which breaks under Tailwind v4 `[hidden] { display: none !important }` when `defaultActiveTab="time"`, `showWeekNumber`, or custom `classNames` are active):

- The tabs body container uses `relative flex min-h-0 flex-1 flex-col`.
- The `Date` `TabsPanel` mounts with `keepMounted` and `hidden={false}` (neutralizing `[hidden] { display: none }` while Base UI retains `data-hidden=""`, `inert`, and `tabIndex={-1}`), styled with `data-[hidden]:invisible data-[hidden]:pointer-events-none max-h-full overflow-y-auto`, reserving the exact calendar geometry in document flow.
- The `Time` `TabsPanel` mounts with `keepMounted` and `absolute inset-0 flex min-h-0 flex-col overflow-y-auto` directly over the reserved slot, pairing with `--time-picker-rows: 3` under `@media (max-height: 600px)` for `0 px` tab-bar shift and zero double vertical scroll at `375×548`.
- Auto-advance from `Date` to `Time` honors `useTouchSafeInitialFocus` (preventing surprise mobile OSK opens on `TimeInput`) and moves keyboard focus into the target panel _before_ `inert` engages on the departed panel.

### 6. Native `<form>` Proxy with `formValueFormat="iso-utc"` Default

- `DateTimePicker` and `ResponsiveDateTimePicker` default `formValueFormat` to **`"iso-utc"`** (`Date.prototype.toISOString.call(value)`), rejecting `"iso-local"` because host-local serialization without an offset is ambiguous across servers and DST transitions. Consumers requiring explicit timezone offsets opt into `"iso-offset"` (with a valid `timeZone`, emitting `warnDevOnce` if omitted) or supply a render-pure formatter `(value, { timeZone }) => string`. This contrasts explicitly with `TimePicker` and `TimeRangePicker`, whose hidden proxies submit canonical 24-hour **Wall Time** strings (`"HH:mm"` / `"HH:mm:ss"`).
- On **Partial Selection**, `setCustomValidity` prioritizes any visible `<input>` (`TimeInput`) and falls back to the `sr-only` `PickerFormField` proxy only when no visible input exists, clearing `setCustomValidity("")` on both once complete or empty.

## Consequences

- **Strict bundle isolation:** Installing `time-picker` or `time-range-picker` excludes `date-fns`, `react-day-picker`, `calendar`, `drawer`, `sheet`, and responsive runtimes; installing `time-picker` or `responsive-time-picker` or `date-time-picker` excludes `tabs`; and `datetime-helpers`, `time-grid`, `picker-roving-navigation`, and `react-utils` have zero registry dependencies.
- **Deterministic cross-TZ temporal correctness:** Wall-clock reading, spring-forward gap disabling, fall-back `earlier`/`later` candidate switching, and retroactive `ResponsiveDatePicker`/`ResponsiveDateRangePicker` month alignment behave identically regardless of host OS timezone.
- **Mobile ergonomics without JS layout hacks:** Free-scrolling `Columns` with `data-base-ui-swipe-ignore="y"`, CSS opt-in `--time-picker-scroll-snap`, uniform `44 px` adapted calendar cells, `>= 16 px` coarse inputs, and pure-CSS `0 px` `ResponsiveDateTimePickerTabs` deliver native-feeling touch behavior verified across Chromium, WebKit (`time-picker-webkit` and `date-time-picker-webkit`), and `#playground/time-pickers`.
