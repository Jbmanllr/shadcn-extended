# TimePicker

Standalone non-responsive **Wall Time** picker (`"HH:mm" | "HH:mm:ss" | null`) built over unmodified host `shadcn/ui` `Popover`, `Button`, and `InputGroup` primitives with inline `TimePickerPanel`, all four **Time Views** (`Columns`, `Slots`, `List`, and contextual `Input`), `Presets`, `Now`, **Selection Commit**, native HTML `<form>` submission and reset, and `useTimePicker()`.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Zero dependency on responsive overlays (`Drawer`, `Sheet`, `ResponsivePopover`), `Tabs`, `Calendar`, `date-fns`, or `react-day-picker`.
- Official host primitives (`popover`, `button`, `input-group`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/time-picker
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/time-picker-demo
```

## Usage

### Columns Popover

```tsx
import { useState } from "react"
import { ClockIcon } from "lucide-react"

import {
  TimePicker,
  TimePickerColumns,
  TimePickerContent,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerNow,
  TimePickerPreset,
  TimePickerPresets,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/time-picker"
import type { TimeValue } from "@shadcn-extended/time/format"

export function Example() {
  const [time, setTime] = useState<TimeValue>("09:30")

  return (
    <TimePicker
      value={time}
      onValueChange={setTime}
      locale="en-US"
      hourCycle={12}
    >
      <TimePickerTrigger>
        <ClockIcon data-icon="inline-start" aria-hidden="true" />
        <TimePickerValue placeholder="Pick a time" />
      </TimePickerTrigger>
      <TimePickerContent align="start">
        <TimePickerHeader>
          <TimePickerTitle>Meeting time</TimePickerTitle>
        </TimePickerHeader>
        <TimePickerPresets aria-label="Quick times">
          <TimePickerPreset value="09:00">9:00 AM</TimePickerPreset>
          <TimePickerPreset value="14:00">2:00 PM</TimePickerPreset>
        </TimePickerPresets>
        <TimePickerColumns />
        <TimePickerFooter visibility="always">
          <TimePickerNow className="mr-auto" />
        </TimePickerFooter>
      </TimePickerContent>
    </TimePicker>
  )
}
```

### 2D Slots Inline Panel

```tsx
import { useState } from "react"

import {
  TimePicker,
  TimePickerDescription,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerNow,
  TimePickerPanel,
  TimePickerSlots,
  TimePickerTitle,
} from "@/components/ui/time-picker"
import type { TimeValue } from "@shadcn-extended/time/format"

export function InlineSlotsExample() {
  const [time, setTime] = useState<TimeValue>("10:00")

  return (
    <TimePicker
      value={time}
      onValueChange={setTime}
      min="09:00"
      max="14:30"
      minuteStep={30}
    >
      <TimePickerPanel className="w-full max-w-sm">
        <TimePickerHeader>
          <TimePickerTitle>Appointment slots</TimePickerTitle>
          <TimePickerDescription>
            Navigate with 2D arrow keys and select with Enter or Space.
          </TimePickerDescription>
        </TimePickerHeader>
        <TimePickerSlots className="grid-cols-3" />
        <TimePickerFooter visibility="always">
          <TimePickerNow className="mr-auto" />
        </TimePickerFooter>
      </TimePickerPanel>
    </TimePicker>
  )
}
```

### Single-Line List Popover

```tsx
import {
  TimePicker,
  TimePickerContent,
  TimePickerList,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/time-picker"

export function ListExample() {
  return (
    <TimePicker
      defaultValue="14:30"
      locale="en-US"
      hourCycle={12}
      minuteStep={15}
    >
      <TimePickerTrigger className="w-44">
        <TimePickerValue placeholder="Select time" />
      </TimePickerTrigger>
      <TimePickerContent align="start" className="w-56">
        <TimePickerList />
      </TimePickerContent>
    </TimePicker>
  )
}
```

### External Input & Native `<form>` Integration

```tsx
import { Button } from "@/components/ui/button"
import {
  TimePicker,
  TimePickerColumns,
  TimePickerContent,
  TimePickerInput,
} from "@/components/ui/time-picker"

export function FormExample() {
  return (
    <form>
      <TimePicker id="standup" name="standupTime" defaultValue="10:00" required>
        <label htmlFor="standup">Standup time</label>
        <TimePickerInput />
        <TimePickerContent align="start">
          <TimePickerColumns />
        </TimePickerContent>
      </TimePicker>
      <Button type="submit">Save</Button>
      <Button type="reset" variant="outline">
        Reset
      </Button>
    </form>
  )
}
```

## Wall Time, Time Views, Selection Commit & Form Behavior

- **Canonical 24-hour Wall Time**: Values are strictly `"HH:mm"` (for `"hour"` and `"minute"` **Time Granularity**) or `"HH:mm:ss"` (for `"second"`), or `null` when empty, independent of displayed **Hour Cycle** (`12` or `24`) and structural `locale` formatting.
- **Columns Time View**: Renders `<div role="group" dir="ltr" data-base-ui-swipe-ignore="y">` ordered by locale `periodPosition`, free scroll by default with permanent `snap-center` and opt-in `--time-picker-scroll-snap` (automatically disabled under `prefers-reduced-motion: reduce`), zero-re-render overflow fades (`data-overflow-start`/`data-overflow-end`), roving `tabindex` per column (`loop: false` clamping at `00`/`23`), `ArrowUp`/`ArrowDown` with `ColumnGoal`, `ArrowLeft`/`ArrowRight`, `Home`/`End`, `PageUp`/`PageDown` (±5), 2-digit numeric and AM/PM typeahead, `Space`, `Enter`, `Alt+ArrowUp`, and `Escape`.
- **Slots Time View (`TimePickerSlots` / `TimePickerSlot`)**: Renders `<div role="group">` with `<button type="button" aria-pressed>` built on Base UI `Button` with full `render`/`nativeButton` parity (`min-h-9` fine / `min-h-11` coarse or adapted), overridable CSS grid (`grid grid-cols-1 gap-1.5`, zero JS `columns` prop), 2D spatial arrow roving (`Arrow*`, `Home`, `End`, manual `Enter`/`Space`), unified `children(slot: TimeSlotDescriptor)` (`{ value, parts, label, disabled, selected, isNextDay }`) and explicit `<TimePickerSlot value>` (auto-disabled when invalid), `disabledBehavior?: "disable" | "focusable" | "hide"` (`"disable"` default; `"focusable"` sets `aria-disabled="true"`), out-of-grid committed values rendered without active highlight while entering roving at `nearestEnabledTime` and never blocking `Apply`, and `{ close: closeOnSelect }`.
- **List Time View (`TimePickerList`)**: Renders `<div role="listbox">` with `<div role="option" aria-selected>` and `<CheckIcon aria-hidden="true">` (no `*ListItem`, unified `children(slot)`), `disabledBehavior?: "disable" | "hide"`, single-line rows (`whitespace-nowrap` with secondary `truncate`), cascade-safe row height (`--_tp-row-h: 2.25rem` fine / `2.75rem` coarse / `3rem` adapted, overridable via `--time-picker-list-row-height`), zero-re-render overflow fades (`syncScrollOverflowAttributes`), roving `tabindex`, `offsetTop` scrolling, `PageUp`/`PageDown` (±10), 500 ms `Intl.Collator` typeahead preserving mid-`Space`, portal/editable keyboard guards, and `{ close: closeOnSelect }`.
- **Item limits on `Slots` and `List`**: Avoid built-in virtualization, default `content-visibility: auto`, and `contain-intrinsic-size`; emit `warnDevOnce` above `288` generated items; cap at `maxItems = 1440` with `warnDevOnce` and an explicit `maxItems?: number` opt-out.
- **Contextual Input Time View**: Adapts across `"external"`, `"overlay"`, and `"inline"` containers over unmodified host `InputGroup`/`InputGroupInput` (`any-pointer-coarse:text-base` `16px` font preventing iOS Safari auto-zoom, tolerant 24h/12h/compact/Arabic-Indic/Persian parsing). External inputs include an `inline-end` clock trigger (auto-hidden when no `TimePickerContent` is mounted), step enabled times with `ArrowUp`/`ArrowDown`, flush before `Alt+ArrowDown`, keep invalid or required-empty text visible with `aria-invalid="true"` and `setCustomValidity(...)`, and run `flushSync` + synchronous hidden proxy sync on valid `Enter` before native `<form>` submission.
- **Selection Commit defaults**: Defaults to `"immediate"` (`IMMEDIATE_COMMIT_DEFAULTS`), `dismissPolicy="discard"`, and `closeOnSelect={true}`. Opt into `commitMode="staged"` with `TimePickerFooter` (`Apply`, `Clear`, `Reset`, `Cancel`) to buffer edits in a **Staged Draft**.
- **Presets & Now**: `TimePickerPreset` supports pure static `value` (auto-disabling invalid or out-of-window times) and click-only `resolveOnSelect` (never called during SSR/render). `TimePickerNow` reads `getNow` on click, truncates to **Time Granularity**, snaps via `nearestEnabledTime`, and keeps overlays open (`{ close: false }`).
- **Inline Panel & `readOnly`**: `TimePickerPanel` renders `<div role="group">`, hides `TimePickerClose`, wires `TimePickerTitle`/`TimePickerDescription` IDs, centers active column options on mount, and guards edits with `aria-readonly="true"` when `readOnly` is set.

## Composable Parts & Hook

Exports 23 composable parts plus `useTimePicker()`:

- `TimePicker`, `TimePickerTrigger`, `TimePickerValue`, `TimePickerInput`, `TimePickerContent`, `TimePickerPanel`, `TimePickerHeader`, `TimePickerTitle`, `TimePickerDescription`, `TimePickerClose`
- `TimePickerColumns`, `TimePickerColumn`, `TimePickerSlots`, `TimePickerSlot`, `TimePickerList`, `TimePickerPresets`, `TimePickerPreset`, `TimePickerFooter`, `TimePickerNow`, `TimePickerApply`, `TimePickerClear`, `TimePickerReset`, `TimePickerCancel`
- `useTimePicker()` returning `{ state, actions, meta }`
