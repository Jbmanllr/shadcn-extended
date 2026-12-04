# TimePicker

Standalone non-responsive **Wall Time** picker (`"HH:mm" | "HH:mm:ss" | null`) built over unmodified host `shadcn/ui` `Popover`, `Button`, and `InputGroup` primitives with inline `TimePickerPanel`, `Columns` and contextual `Input` **Time Views**, `Presets`, `Now`, **Selection Commit**, native HTML `<form>` submission and reset, and `useTimePicker()`.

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
import type { TimeValue } from "@/lib/time-grid"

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
- **Contextual Input Time View**: Adapts across `"external"`, `"overlay"`, and `"inline"` containers over unmodified host `InputGroup`/`InputGroupInput` (`any-pointer-coarse:text-base` `16px` font preventing iOS Safari auto-zoom, tolerant 24h/12h/compact/Arabic-Indic/Persian parsing). External inputs include an `inline-end` clock trigger (auto-hidden when no `TimePickerContent` is mounted), step enabled times with `ArrowUp`/`ArrowDown`, flush before `Alt+ArrowDown`, keep invalid or required-empty text visible with `aria-invalid="true"` and `setCustomValidity(...)`, and run `flushSync` + synchronous hidden proxy sync on valid `Enter` before native `<form>` submission.
- **Selection Commit defaults**: Defaults to `"immediate"` (`IMMEDIATE_COMMIT_DEFAULTS`), `dismissPolicy="discard"`, and `closeOnSelect={true}`. Opt into `commitMode="staged"` with `TimePickerFooter` (`Apply`, `Clear`, `Reset`, `Cancel`) to buffer edits in a **Staged Draft**.
- **Presets & Now**: `TimePickerPreset` supports pure static `value` (auto-disabling invalid or out-of-window times) and click-only `resolveOnSelect` (never called during SSR/render). `TimePickerNow` reads `getNow` on click, truncates to **Time Granularity**, snaps via `nearestEnabledTime`, and keeps overlays open (`{ close: false }`).
- **Inline Panel & `readOnly`**: `TimePickerPanel` renders `<div role="group">`, hides `TimePickerClose`, wires `TimePickerTitle`/`TimePickerDescription` IDs, centers active column options on mount, and guards edits with `aria-readonly="true"` when `readOnly` is set.

## Composable Parts & Hook

Exports 20 composable parts plus `useTimePicker()`:

- `TimePicker`, `TimePickerTrigger`, `TimePickerValue`, `TimePickerInput`, `TimePickerContent`, `TimePickerPanel`, `TimePickerHeader`, `TimePickerTitle`, `TimePickerDescription`, `TimePickerClose`
- `TimePickerColumns`, `TimePickerColumn`, `TimePickerPresets`, `TimePickerPreset`, `TimePickerFooter`, `TimePickerNow`, `TimePickerApply`, `TimePickerClear`, `TimePickerReset`, `TimePickerCancel`
- `useTimePicker()` returning `{ state, actions, meta }`
