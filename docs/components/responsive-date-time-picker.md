# ResponsiveDateTimePicker

3-**Surface** responsive date-and-time picker (`Date | undefined`, emitting read-only `TZDate` when `timeZone` is set) adapting across **Popover** (**Native Surface**), **Drawer**, and **Sheet** via **Resolution Cascade**. Pairs `DateTimePickerBase`, `ResponsivePickerShell`, and pure-CSS `0 px` `ResponsiveDateTimePickerTabs` over unmodified host `shadcn/ui` `Popover`, `Drawer`, `Sheet`, `Tabs`, `Calendar`, `Button`, and `InputGroup` primitives.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`popover`, `drawer`, `sheet`, `tabs`, `calendar`, `button`, `input-group`) are resolved from your project's configured `base-*` style and never overwritten.
- Strict capability isolation excludes `use-input-capability`, `responsive-action-sheet`, `responsive-command`, and `date-picker-base`.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-date-time-picker
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-date-time-picker-demo
```

## Usage

### 3-Surface Tabs, Staged Mobile Commit & DST Disambiguation

```tsx
import { useState } from "react"
import { CalendarClockIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDateTimePicker,
  ResponsiveDateTimePickerApply,
  ResponsiveDateTimePickerCalendar,
  ResponsiveDateTimePickerCancel,
  ResponsiveDateTimePickerClear,
  ResponsiveDateTimePickerContent,
  ResponsiveDateTimePickerDescription,
  ResponsiveDateTimePickerFooter,
  ResponsiveDateTimePickerHeader,
  ResponsiveDateTimePickerNow,
  ResponsiveDateTimePickerTab,
  ResponsiveDateTimePickerTabPanel,
  ResponsiveDateTimePickerTabs,
  ResponsiveDateTimePickerTabsList,
  ResponsiveDateTimePickerTimeColumns,
  ResponsiveDateTimePickerTitle,
  ResponsiveDateTimePickerTrigger,
  ResponsiveDateTimePickerValue,
  useDateTimePicker,
} from "@/components/ui/responsive-date-time-picker"
import { resolveWallDateTime } from "@shadcn-extended/time/dst"

const FALLBACK_INSTANT = new Date(
  resolveWallDateTime(
    { year: 2026, month: 11, day: 1, hour: 1, minute: 30, second: 0 },
    { timeZone: "America/New_York", disambiguation: "earlier" },
  ).epochMs!,
)

function DstOccurrenceToggle() {
  const { state, actions } = useDateTimePicker()
  if (state.dst.status !== "ambiguous") return null

  return (
    <div className="flex items-center gap-2 px-3 pb-2 text-xs">
      <span>DST occurrence:</span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => actions.setAmbiguousOccurrence("earlier")}
      >
        Earlier
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => actions.setAmbiguousOccurrence("later")}
      >
        Later
      </Button>
    </div>
  )
}

export function SchedulePickerExample() {
  const [value, setValue] = useState<Date | undefined>(FALLBACK_INSTANT)

  return (
    <ResponsiveDateTimePicker
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
      value={value}
      onValueChange={setValue}
      timeZone="America/New_York"
      locale="en-US"
      hourCycle={12}
      minuteStep={15}
      drawerProps={{ showSwipeHandle: true }}
    >
      <ResponsiveDateTimePickerTrigger className="w-60">
        <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
        <ResponsiveDateTimePickerValue placeholder="Pick date & time" />
      </ResponsiveDateTimePickerTrigger>
      <ResponsiveDateTimePickerContent align="start">
        <ResponsiveDateTimePickerHeader>
          <ResponsiveDateTimePickerTitle>
            Schedule deployment
          </ResponsiveDateTimePickerTitle>
          <ResponsiveDateTimePickerDescription>
            Confirm staged edits on Drawer and Sheet, or edit live in Popover.
          </ResponsiveDateTimePickerDescription>
        </ResponsiveDateTimePickerHeader>
        <ResponsiveDateTimePickerTabs layout="auto">
          <ResponsiveDateTimePickerTabsList>
            <ResponsiveDateTimePickerTab value="date">
              Date
            </ResponsiveDateTimePickerTab>
            <ResponsiveDateTimePickerTab value="time">
              Time
            </ResponsiveDateTimePickerTab>
          </ResponsiveDateTimePickerTabsList>
          <ResponsiveDateTimePickerTabPanel value="date">
            <ResponsiveDateTimePickerCalendar />
          </ResponsiveDateTimePickerTabPanel>
          <ResponsiveDateTimePickerTabPanel value="time">
            <ResponsiveDateTimePickerTimeColumns />
            <DstOccurrenceToggle />
          </ResponsiveDateTimePickerTabPanel>
        </ResponsiveDateTimePickerTabs>
        <ResponsiveDateTimePickerFooter visibility="always">
          <ResponsiveDateTimePickerNow className="mr-auto" />
          <ResponsiveDateTimePickerClear />
          <ResponsiveDateTimePickerCancel />
          <ResponsiveDateTimePickerApply />
        </ResponsiveDateTimePickerFooter>
      </ResponsiveDateTimePickerContent>
    </ResponsiveDateTimePicker>
  )
}
```

## 3-Surface Resolution Cascade

`responsive` accepts a **Breakpoint** shorthand or a per-**Breakpoint** map over `"popover" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: inherits `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (bottom **Drawer**) below `md` and `"popover"` **Native Surface** at `md+`.
- **Mobile-first ascending Resolution Cascade**: unspecified higher **Breakpoints** inherit the nearest lower configured **Breakpoint**; switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).
- Configure overlay behavior declaratively with `modal`, `drawerProps`, and `sheetProps`. Detached `handle` is intentionally omitted in v1 — relay `triggerId`, `open`, and `actionsRef` instead. For inline embedded panels without responsive/tab runtimes, use `DateTimePicker` (`DateTimePickerPanel`).

## ResponsiveDateTimePickerTabs & Pure-CSS `0 px` Stability

- **`layout?: "auto" | "tabs" | "side-by-side"` (default `"auto"`):** resolved synchronously in render from `(layout, activeSurface)` — `"side-by-side"` on `"popover"` **Native Surface** (where `TabsList` returns `null` and both panels stay visible side-by-side) and `"tabs"` on **Drawer** and **Sheet**.
- **Pure-CSS `0 px` tab-bar stability (zero JS height measurement):** in `"tabs"` layout, `ResponsiveDateTimePickerTabs` mounts directly inside `ResponsivePickerFrame`, `TabsList` stays `shrink-0 min-h-11` in row 1, the Date `TabPanel` keeps `keepMounted` and `hidden={false}` (neutralizing Tailwind v4 `[hidden] { display: none }` while Base UI retains `data-hidden=""`, `inert`, and `tabIndex=-1`) with `data-[hidden]:invisible data-[hidden]:pointer-events-none max-h-full overflow-y-auto`, and the Time `TabPanel` uses `keepMounted` with `absolute inset-0 flex min-h-0 flex-col overflow-y-auto`. Switching between Date and Time moves the tab bar by `0 px` across `defaultActiveTab="time"`, `showWeekNumber`, multi-month calendars, custom `classNames`, and viewport resizes.
- **Live Surface swap continuity:** the root lifts `activeTab` (`activeTab` / `defaultActiveTab` / `onActiveTabChange`), visible `month`, **Staged Draft**, and `flushPendingInput`/`discardPendingInput` registration so resizing across **Drawer**, **Sheet**, and **Popover** preserves every in-progress edit without remount loss.
- **Focus-safe `Date -> Time` auto-advance (`autoAdvanceToTime`, default `true`):** when a day is selected on the Date tab in `"tabs"` layout, focus moves out of the Date panel _before_ `inert` engages on it and honors `useTouchSafeInitialFocus` (focusing the overlay popup instead of `<input>` under touch or `coarse` **Input Capability**, while moving keyboard focus straight into the destination Time view).

## Selection Commit (`STAGED_ADAPTED_COMMIT_DEFAULTS`)

- Defaults to `STAGED_ADAPTED_COMMIT_DEFAULTS` (`{ native: "immediate", drawer: "staged", sheet: "staged" }`) with `dismissPolicy="discard"`.
- When an adapted **Surface** runs in `"staged"` mode with `dismissPolicy !== "commit"` and no `ResponsiveDateTimePickerApply` button is mounted, a development-only `warnDevOnce` diagnostic alerts you so users are never trapped without a commit action.
- On **Native Surface** `"immediate"` mode, `SelectionCommitFooter` hides by default unless you pass `<ResponsiveDateTimePickerFooter visibility="always">` or place `<ResponsiveDateTimePickerClear />` outside the footer.

## Time Zones, DST Disambiguation & `resolveWallDateTime`

- **Explicit `timeZone` for SSR:** pass an explicit IANA `timeZone` (for example `"America/New_York"`) for deterministic server/client rendering. When a valid `timeZone` is active, `onValueChange` emits a read-only `TZDate` (`instanceof Date` with `.timeZone`).
- **Never mutate emitted `TZDate` with `date-fns/set` or wall-clock `new TZDate(y, m, d, ...)`:** compose wall-clock instants and presets with `resolveWallDateTime(parts, { timeZone, disambiguation })` from `@shadcn-extended/time/dst` (TC39 Temporal-aligned `±24 h` resolver with bit-identical results across host time zones).
- **`dstDisambiguation` (`"compatible"` default | `"earlier"` | `"later"` | `"reject"`):** preserves wall-clock intent across spring-forward and fall-back days, disables nonexistent times with `aria-disabled="true"` and `data-dst-nonexistent=""` (snapping partial-hour gaps such as `Australia/Lord_Howe`), drops cleanly to a date-only **Partial Selection** (`state.dst.status === "rejected-nonexistent"`) under `"reject"`, and exposes `state.dst` (`ambiguousCandidates`) plus `actions.setAmbiguousOccurrence("earlier" | "later")` via `useDateTimePicker()`.
- `actions.setValue(date)` accepts a concrete UTC instant and bypasses **DST Disambiguation**.

## Native `<form>` Integration

- Renders a single `sr-only` `PickerFormField` proxy (`name`, `form`, `required`, `disabled`, `readOnly`, `inputRef`, `id`, `"aria-invalid"`).
- **`formValueFormat`** defaults to `"iso-utc"` (`Date.prototype.toISOString()`, contrasting with `TimePicker`'s **Wall Time** `"HH:mm"`). Also supports `"iso-offset"` (requires valid `timeZone`) or a render-pure `(value, { timeZone }) => string` formatter.
- **Partial Selection validation:** applies `setCustomValidity(labels.incompleteDateTimeError)` prioritizing any visible `TimeInput` over the `sr-only` proxy and clears validity once complete or empty.
- **Symmetric `<form>` reset:** restores the controlled `value` (or uncontrolled `defaultValue`) cleanly, clears **Partial Selection**, discards pending text input, and realigns uncontrolled `month`.

## Mobile Ergonomics (`375×548`, Landscape, Coarse Touch & Safe Area)

- **Compact height (`@media (max-height: 600px)`):** sets `--time-picker-rows: 3` on `ResponsiveDateTimePickerTimeColumns` and trims header/tab/footer padding so `375×548` Safari iOS viewports and landscape sheets render with zero double vertical scroll.
- **Uniform `44 px` adapted calendar cells:** `CalendarAdapter` renders `aspect-auto h-(--cell-size) min-h-11` (`>= 44 px`, including 8-column `showWeekNumber` at `360 px`) with `showWeekNumber`-branched selection corner radii, while preserving `aspect-square` on **Native Surface** `Popover`.
- **Coarse touch & safe-area clearance:** interactive targets (`Tabs`, `Columns`, `Slots`, `Presets`, `Now`, `Footer`) meet `>= 44 px` (`48 px` for adapted `TimeList` rows), `TimeInput` applies `16 px` (`any-pointer-coarse:text-base`) to prevent iOS focus auto-zoom, and `ResponsivePickerFrame` owns bottom `env(safe-area-inset-bottom)` + `--drawer-keyboard-inset` clearance.

## Composable Parts & Exports

Exports 27 composable parts (mirroring `DateTimePicker` omitting `Panel`, plus `Tabs`, `TabsList`, `Tab`, and `TabPanel`) and `useDateTimePicker()` (import `resolveWallDateTime` canonically from `@shadcn-extended/time/dst`):

- `ResponsiveDateTimePicker`, `ResponsiveDateTimePickerTrigger`, `ResponsiveDateTimePickerValue`, `ResponsiveDateTimePickerContent`, `ResponsiveDateTimePickerHeader`, `ResponsiveDateTimePickerTitle`, `ResponsiveDateTimePickerDescription`, `ResponsiveDateTimePickerClose`
- `ResponsiveDateTimePickerTabs`, `ResponsiveDateTimePickerTabsList`, `ResponsiveDateTimePickerTab`, `ResponsiveDateTimePickerTabPanel`
- `ResponsiveDateTimePickerCalendar`, `ResponsiveDateTimePickerTimeColumns`, `ResponsiveDateTimePickerTimeColumn`, `ResponsiveDateTimePickerTimeSlots`, `ResponsiveDateTimePickerTimeSlot`, `ResponsiveDateTimePickerTimeList`, `ResponsiveDateTimePickerTimeInput`
- `ResponsiveDateTimePickerPresets`, `ResponsiveDateTimePickerPreset`, `ResponsiveDateTimePickerFooter`, `ResponsiveDateTimePickerNow`, `ResponsiveDateTimePickerApply`, `ResponsiveDateTimePickerClear`, `ResponsiveDateTimePickerReset`, `ResponsiveDateTimePickerCancel`
- `useDateTimePicker()` returning `{ state, actions, meta }`

## Base UI Quick Start Peer CSS

Base UI recommends adding the following peer CSS rules in your application's global stylesheet for reliable iOS Safari stacking and Drawer transitions:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```
