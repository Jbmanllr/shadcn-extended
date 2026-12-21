# ADR-0033: Use React Aria for date and time controls

Accepted on 2026-12-13. Supersedes the temporal engines and picker interfaces in [ADR-0014](0014-composable-time-and-date-time-pickers.md), [ADR-0015](0015-standalone-time-package-and-stock-first-registry.md), [ADR-0028](0028-time-rules.md) and [ADR-0029](0029-picker-lifecycle.md). Removes the time workspace from [ADR-0031](0031-shadcn-extended-ui-namespace.md).

## Decision

Use React Aria Components for segmented date and time fields, calendar grids, range calendars and accessible lists of times. Use immutable values from `@internationalized/date` for arithmetic, display and time zone conversion. This exception to the Base UI rule is limited to the temporal pickers and their examples. Keep the existing shadcn Button, InputGroup, Popover, form integration and adaptive surfaces. The stock Calendar recipe remains independent.

The pre-release replacement retires the time package, free-text parser, scroll columns, custom roving navigation and tabbed range controls. A consumer installs a standalone field, a calendar or clock picker, or a combined picker. Date and time controls share segments. A single time picker has no calendar dependency. No global provider is required.

## Why compose the parts

The user can enter the date or time first. A local date and a clock time can still name zero or two instants. Preserve both inputs until the zone, bounds and occurrence identify one instant. Resolve with the library's earlier and later policies, round-trip to detect gaps, and require an explicit offset when both instants remain eligible. The [date-time resolver](../../registry/shadcn/ui/pickers/datetime/date-time-picker-base.ts) only imports the date library.

The [shared picker](../../registry/shadcn/ui/pickers/shared/temporal-picker.tsx) and its [session/form core](../../registry/shadcn/ui/pickers/shared/temporal-picker-core.tsx) own Selection Commit, committed-value form serialization, and the stock Popover trigger/content shell in one internal foundation. A staged edit, half range or unresolved time stays out of the committed form value. Segment navigation and editing belong to React Aria. Keep the picker root above a changing Surface to preserve complete draft values. An adaptive Surface owns its trigger and hosts the public Panel directly, retiring the internal `renderOverlay` callback from [ADR-0018](0018-adaptive-three-brick-architecture-and-surface-split-foundations.md).

## Scope

The [usage guide](../guides/date-and-time.mdx) covers value types and serialization. A plain clock time has no zone. The stock shadcn recipe keeps its own JavaScript Date contract. Facet loading remains independent because it owns query caching, deferred loading and pagination behavior outside the temporal controls.

## Amendment (2026-12-17): Scroll-wheel columns on React Aria

Re-introduces scroll-wheel time selection via a single shared `TimeWheel` primitive in `time-picker-base.tsx`, exposed through `TimePickerWheel`, `TimeRangePickerWheel`, and `DateTimePickerTimeWheel`. Each column (hour, minute, optional second, and locale-driven AM/PM) is rendered with React Aria `ListBox` / `ListBoxItem` and `@internationalized/date` `Time` rules (`minValue`, `maxValue`, overnight windows, `minuteStep`, `isTimeUnavailable`, `granularity`, `hourCycle`, and `DateTimePicker` DST gap/occurrence checks) rather than reviving the retired `@shadcn-extended/time` package or `picker-roving-navigation` engine. Columns use CSS scroll-snap with a fixed center selection band, user-initiated scroll-settle selection, direct click/tap (WCAG 2.2 SC 2.5.7), `prefers-reduced-motion` instant scroll, and `data-base-ui-swipe-ignore="y"` for drawer swipe isolation.

## Amendment (2026-12-21): Popup unmount transition cleanup, unified DateFieldControl, and incomplete-segment Clear/Reset

- **Popup unmount transition cleanup:** `TemporalPickerContent` sets `transition-none`, and `usePopupTransitionCleanup` in [temporal-picker.tsx](../../registry/shadcn/ui/pickers/shared/temporal-picker.tsx) attaches to both `TemporalPickerContent` and `TemporalPickerPanel` via a stable callback ref to flush in-flight descendant transitions on unmount (without dispatching synthetic `transitioncancel` events on inline ref churn while open), preventing React Aria's internal `transitionsByElement` from retaining detached DOM subtrees or listeners (`886fbe0d`, `8145ae59`).
- **Locale hydration stability:** `TemporalPickerValue` defaults `suppressHydrationWarning` on locale-formatted text spans to absorb V8 vs. Apple ICU date-time separator differences across SSR and WebKit hydration (`886fbe0d`).
- **Unified picker date-field validation:** Shared `DateFieldControl` in [calendar-adapter.tsx](../../registry/shadcn/ui/pickers/datetime/calendar-adapter.tsx) routes `DatePicker`, `DateRangePicker`, and `DateTimePicker` through `validationBehavior="aria"` so `TemporalValidationAlert` remains the single validation alert while standalone `DateField` retains its own validation (`de4dd6a1`).
- **Incomplete-segment Clear/Reset:** `TemporalPickerClear` and `TemporalPickerReset` in [temporal-picker-core.tsx](../../registry/shadcn/ui/pickers/shared/temporal-picker-core.tsx) enable whenever `incomplete === true` (while keeping invalid `required` Clear/Reset disabled) so partial typed segments cannot deadlock the default footer (`6da20066`).
