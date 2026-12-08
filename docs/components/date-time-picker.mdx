# DateTimePicker

Standalone non-responsive date-and-time picker (`Date | undefined`) pairing unmodified host `shadcn/ui` `Popover`, `Calendar` (`react-day-picker` v10), `Button`, and `InputGroup` primitives with inline `DateTimePickerPanel`, all four `Time*` **Time Views** (`TimeColumns`, `TimeSlots`, `TimeList`, and contextual `TimeInput`), pure `Presets`, `Now`, hardened **DST Disambiguation**, **Selection Commit**, native HTML `<form>` integration, and `useDateTimePicker()`.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Zero dependency on responsive overlays (`Drawer`, `Sheet`, `ResponsiveOverlay`, `ResponsivePopover`, `ResponsivePickerFrame`, `ResponsivePickerShell`), `DatePickerBase`, `Tabs` / `PickerTabs`, `useResponsiveSurface`, or `useInputCapability`.
- Official host primitives (`popover`, `calendar`, `button`, `input-group`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/date-time-picker
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/date-time-picker-demo
```

## Usage

### Side-by-Side Popover (`"immediate"` Selection Commit & Pure Presets)

Because `DateTimePickerFooter` hides automatically in `"immediate"` **Selection Commit** mode, place an explicit `DateTimePickerClear` outside the footer (for example in the header) or render `<DateTimePickerFooter visibility="always">` so users can always clear or jump to `Now`:

```tsx
import { useState } from "react"
import { CalendarClockIcon } from "lucide-react"

import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerClear,
  DateTimePickerContent,
  DateTimePickerDescription,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerNow,
  DateTimePickerPreset,
  DateTimePickerPresets,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerTitle,
  DateTimePickerTrigger,
  DateTimePickerValue,
} from "@/components/ui/date-time-picker"
import { resolveWallDateTime } from "@shadcn-extended/time/dst"

export function Example() {
  const [value, setValue] = useState<Date | undefined>(
    () => new Date("2026-06-15T14:30:00.000Z"),
  )

  return (
    <DateTimePicker
      value={value}
      onValueChange={setValue}
      timeZone="America/New_York"
      locale="en-US"
      hourCycle={12}
      minuteStep={15}
    >
      <DateTimePickerTrigger className="w-60">
        <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
        <DateTimePickerValue placeholder="Pick date & time" />
      </DateTimePickerTrigger>
      <DateTimePickerContent align="start">
        <DateTimePickerHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <DateTimePickerTitle>Schedule kickoff</DateTimePickerTitle>
              <DateTimePickerDescription>
                America/New_York · 12-hour format
              </DateTimePickerDescription>
            </div>
            <DateTimePickerClear size="sm" variant="ghost" />
          </div>
        </DateTimePickerHeader>
        <DateTimePickerPresets aria-label="Quick schedules">
          <DateTimePickerPreset
            resolveOnSelect={({ todayParts, timeZone }) => {
              const resolved = resolveWallDateTime(
                {
                  ...todayParts,
                  hour: 9,
                  minute: 0,
                  second: 0,
                },
                { timeZone },
              )
              return resolved.epochMs !== undefined
                ? new Date(resolved.epochMs)
                : undefined
            }}
          >
            Today 9:00 AM
          </DateTimePickerPreset>
        </DateTimePickerPresets>
        <div className="flex flex-col sm:flex-row">
          <DateTimePickerCalendar />
          <div className="flex flex-col gap-2 border-t border-border p-3 sm:border-t-0 sm:border-l">
            <DateTimePickerTimeInput containerClassName="w-44" />
            <DateTimePickerTimeColumns />
          </div>
        </div>
        <DateTimePickerFooter visibility="always">
          <DateTimePickerNow className="mr-auto" />
        </DateTimePickerFooter>
      </DateTimePickerContent>
    </DateTimePicker>
  )
}
```

### Inline `DateTimePickerPanel` with 2D `TimeSlots`

```tsx
import { useState } from "react"

import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerClear,
  DateTimePickerDescription,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerTimeSlots,
  DateTimePickerTitle,
} from "@/components/ui/date-time-picker"

export function InlinePanelExample() {
  const [value, setValue] = useState<Date | undefined>(
    () => new Date("2026-06-16T13:00:00.000Z"),
  )

  return (
    <DateTimePicker
      value={value}
      onValueChange={setValue}
      timeZone="America/New_York"
      minTime="09:00"
      maxTime="12:30"
      minuteStep={30}
    >
      <DateTimePickerPanel>
        <DateTimePickerHeader>
          <DateTimePickerTitle render={<h4 />}>
            Consultation slot
          </DateTimePickerTitle>
          <DateTimePickerDescription>
            Choose a day and morning slot inline.
          </DateTimePickerDescription>
        </DateTimePickerHeader>
        <div className="flex flex-col sm:flex-row">
          <DateTimePickerCalendar />
          <div className="border-t border-border p-3 sm:border-t-0 sm:border-l">
            <DateTimePickerTimeSlots className="grid-cols-2" />
          </div>
        </div>
        <DateTimePickerFooter visibility="always">
          <DateTimePickerNow className="mr-auto" />
          <DateTimePickerClear />
        </DateTimePickerFooter>
      </DateTimePickerPanel>
    </DateTimePicker>
  )
}
```

### Native `<form>` Integration (`"iso-utc"` Default)

```tsx
import { Button } from "@/components/ui/button"
import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerContent,
  DateTimePickerTimeColumns,
  DateTimePickerTimeInput,
  DateTimePickerTrigger,
  DateTimePickerValue,
} from "@/components/ui/date-time-picker"

export function FormExample() {
  return (
    <form>
      <DateTimePicker
        id="publish-at"
        name="publishAt"
        defaultValue={new Date("2026-06-18T18:00:00.000Z")}
        timeZone="America/New_York"
        formValueFormat="iso-utc"
        required
      >
        <label htmlFor="publish-at">Publish date &amp; time</label>
        <DateTimePickerTrigger>
          <DateTimePickerValue placeholder="Pick publish time" />
        </DateTimePickerTrigger>
        <DateTimePickerContent align="start">
          <div className="flex flex-col sm:flex-row">
            <DateTimePickerCalendar />
            <div className="flex flex-col gap-2 border-t border-border p-3 sm:border-t-0 sm:border-l">
              <DateTimePickerTimeInput />
              <DateTimePickerTimeColumns />
            </div>
          </div>
        </DateTimePickerContent>
      </DateTimePicker>
      <Button type="submit">Submit</Button>
      <Button type="reset" variant="outline">
        Reset
      </Button>
    </form>
  )
}
```

## Value Contract, SSR, Time Views, DST & Form Behavior

- **Read-only `TZDate` emission & `resolveWallDateTime`**: When a valid IANA `timeZone` is configured, `onValueChange` emits a `TZDate` (`instanceof Date` with `.timeZone`); when `timeZone` is omitted, it emits a native `Date`. Treat emitted `TZDate` values as **read-only** for display, formatting, and timestamp serialization (`.getTime()` / `.toISOString()`). Never mutate them with `date-fns/set` or wall-clock `new TZDate(y, m, d, ...)` (which leak host time zone on fall-back ambiguity and invert `-00:MM` offsets); instead compose wall-clock instants with `resolveWallDateTime` from `@shadcn-extended/time/dst`.
- **Explicit `timeZone` for deterministic SSR**: Pass an explicit IANA `timeZone` (for example `"America/New_York"` or `"UTC"`) whenever server-rendering `DateTimePicker` so server and client formatting stay identical regardless of server host time zone. Omitting `timeZone` formats in the host time zone, matching `ResponsiveDatePicker`.
- **Day clicks, **Wall Time** preservation & **Partial Selection****: Clicking a different day preserves the full existing **Wall Time** (including out-of-grid controlled seconds); only time edits truncate to **Time Granularity** and set milliseconds to `0`. Clicking the already-selected day is a strict no-op preserving date, **Wall Time**, and any chosen second fall-back occurrence. When `defaultTime` is omitted, clicking a day with no time enters a date-only **Partial Selection** (`state.isPartial === true`, `data-incomplete=""`) and keeps the overlay open without committing until a time is chosen; set `defaultTime` (e.g. `"09:00"`) for single-click date+time entry.
- **All four `Time*` **Time Views****:
  - `DateTimePickerTimeColumns` / `DateTimePickerTimeColumn`: Scrollable columns (`dir="ltr"`, `data-base-ui-swipe-ignore="y"`) with `ColumnGoal` retention, partial-hour DST snapping, and `{ close: false }`.
  - `DateTimePickerTimeSlots` / `DateTimePickerTimeSlot`: 2D spatial-roving slot grid (`aria-pressed`), supporting unified `children(slot)` or explicit `<DateTimePickerTimeSlot value />`, honoring `closeOnSelect` once date + time are complete.
  - `DateTimePickerTimeList`: Single-line WAI-ARIA `listbox`/`option` view with `Intl.Collator` typeahead, honoring `closeOnSelect` once date + time are complete.
  - `DateTimePickerTimeInput`: Contextual tolerant text input strictly supported inside `DateTimePickerContent` or `DateTimePickerPanel` (never external in v1; mounting outside returns `null` with `warnDevOnce`), always passing `{ close: false }`.
- **Hardened **DST Disambiguation****: Powered by zero-dependency `DateTimeHelpers` (`resolveWallDateTime` + `getDstGapsForDay`), bit-identical across host time zones:
  - **Wall-intent anti-drift**: Stores wall intent `(ymd, wallTime, occurrencePreference)` so moving across a spring-forward gap (for example March 7 `02:30` -> March 8 `03:30` EDT -> March 9) restores `02:30` on March 9.
  - **Partial-hour spring-forward (`Australia/Lord_Howe`)**: Keeps hour `02` enabled while disabling nonexistent minutes `00..29` (`aria-disabled="true"`, `data-dst-nonexistent=""`) and snapping to `02:30` via `nearestEnabledTime`. Nonexistent `TimeSlots` and `TimeList` rows carry the same attributes.
  - **Policies**: `dstDisambiguation` supports `"compatible"` (default), `"earlier"`, `"later"`, and `"reject"` (under `"reject"`, nonexistent transitions drop cleanly to date-only **Partial Selection** with `state.dst.status === "rejected-nonexistent"`).
  - **Ambiguous fall-back & bypass**: `useDateTimePicker()` exposes compact `state.dst` (`{ status, ambiguousCandidates }`) and `actions.setAmbiguousOccurrence("earlier" | "later")` without duplicating **Time View** rows. `actions.setValue(date)` accepts a concrete instant and bypasses **DST Disambiguation**.
- **Pure `Presets`, `Now`, bounds & atomic **Clear**/**Reset****: Static `DateTimePickerPreset` (`value?: Date`) is SSR-pure (`aria-current="true"`, auto-disabled when out of bounds); relative presets use click-only `resolveOnSelect({ now, todayParts, timeZone })` (never invoked during render/SSR, aligning `month` across year boundaries like Dec 31 -> Jan 1). `DateTimePickerNow` reads `getNow` on click, snaps via `nearestEnabledTime`, aligns `month`, and stays open (`{ close: false }`). `minDateTime`, `maxDateTime`, and `disabledDates` apply across `Calendar`, limit-day `TimeGrid`, `Now`, and `Preset`. **Clear** and **Reset** update date, time, **Partial Selection**, pending `TimeInput` text, and `ColumnGoal` atomically without closing (`Reset` also realigns uncontrolled `month`).
- **Selection Commit & `"immediate"` clearing**: Defaults to `"immediate"` (`IMMEDIATE_COMMIT_DEFAULTS`) with opt-in `commitMode="staged"` (`dismissPolicy="discard"`). Because `DateTimePickerFooter` renders `null` in `"immediate"` mode, place `DateTimePickerClear` outside the footer or pass `<DateTimePickerFooter visibility="always">`.
- **Inline `DateTimePickerPanel` & `readOnly`**: `DateTimePickerPanel` renders `<div role="group">`, hides `DateTimePickerClose`, keeps `requestClose` a no-op while closed, hides the clock trigger on inline `TimeInput`, wires root `id` precedence and scoped `Title`/`Description` IDs (including function-form `render` without sticky feedback loops), centers active columns and resets `ColumnGoal` on mount, and guards all edits when `readOnly` is set.
- **Native `<form>` integration & `formValueFormat`**: Renders a single `sr-only` `PickerFormField` proxy (`name`, `form`, `required`, `disabled`, `readOnly`, `inputRef`, `aria-invalid` — zero boolean `invalid` prop).
  - `formValueFormat` defaults to **`"iso-utc"`** (`Date.prototype.toISOString.call(value)`), contrasting with `TimePicker`'s **Wall Time** `"HH:mm"` submission because date-time values represent concrete UTC instants.
  - `"iso-offset"` formats with the active `timeZone`'s exact offset (`YYYY-MM-DDTHH:mm:ss±HH:MM`, warning via `warnDevOnce` if `timeZone` is missing); a pure function `(value, { timeZone }) => string` supports custom serialization.
  - On **Partial Selection**, `setCustomValidity(labels.incompleteDateTimeError)` targets any visible `DateTimePickerTimeInput` first and falls back to the `sr-only` proxy only when no visible input is mounted, clearing `setCustomValidity("")` on both once complete or empty.
  - Native `<form>` `reset` restores uncontrolled defaults and realigns `month`, or discards drafts and restores the controlled value symmetrically when controlled.

## Composable Parts & Hook

Exports 24 composable parts plus `useDateTimePicker()` (strictly no `DateTimePickerTabs`, keeping `picker-tabs` and `tabs` out of the non-responsive bundle):

- `DateTimePicker`, `DateTimePickerTrigger`, `DateTimePickerValue`, `DateTimePickerContent`, `DateTimePickerPanel`, `DateTimePickerHeader`, `DateTimePickerTitle`, `DateTimePickerDescription`, `DateTimePickerClose`
- `DateTimePickerCalendar`, `DateTimePickerTimeColumns`, `DateTimePickerTimeColumn`, `DateTimePickerTimeSlots`, `DateTimePickerTimeSlot`, `DateTimePickerTimeList`, `DateTimePickerTimeInput`
- `DateTimePickerPresets`, `DateTimePickerPreset`, `DateTimePickerFooter`, `DateTimePickerNow`, `DateTimePickerApply`, `DateTimePickerClear`, `DateTimePickerReset`, `DateTimePickerCancel`
- `useDateTimePicker()` returning `{ state, actions, meta }`
