# TimeRangePicker

Standalone non-responsive **Wall Time** **Time Range** picker (`{ from: string; to: string } | null`) built over unmodified host `shadcn/ui` `Popover`, `Tabs`, `Button`, and `InputGroup` primitives with inline `TimeRangePickerPanel`, all four **Time Views** (`Columns`, `Slots`, `List`, and contextual `Input`), **Sticky Duration**, **Overnight Window** support (`+1d`), **Partial Selection** protection, dual native HTML `<form>` submission (`startName`/`endName`), and `useTimeRangePicker()`.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Zero dependency on responsive overlays (`Drawer`, `Sheet`, `ResponsivePopover`), `Calendar`, `date-fns`, or `react-day-picker`.
- Official host primitives (`popover`, `tabs`, `button`, `input-group`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/time-range-picker
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/time-range-picker-demo
```

## Usage

### Dual Inputs, Sticky Duration & Tabbed Popover

```tsx
import { Button } from "@/components/ui/button"
import {
  TimeRangePicker,
  TimeRangePickerContent,
  TimeRangePickerDuration,
  TimeRangePickerDurationPreset,
  TimeRangePickerFooter,
  TimeRangePickerHeader,
  TimeRangePickerInput,
  TimeRangePickerList,
  TimeRangePickerNow,
  TimeRangePickerPresets,
  TimeRangePickerTab,
  TimeRangePickerTabPanel,
  TimeRangePickerTabs,
  TimeRangePickerTabsList,
  TimeRangePickerTitle,
} from "@/components/ui/time-range-picker"

export function ShiftFormExample() {
  return (
    <form>
      <TimeRangePicker
        id="shift-start"
        startName="shiftStart"
        endName="shiftEnd"
        defaultValue={{ from: "09:00", to: "10:00" }}
        min="08:00"
        max="18:00"
        minuteStep={15}
        durationPolicy="preserve"
        required
      >
        <div className="flex items-center gap-2">
          <TimeRangePickerInput bound="from" />
          <TimeRangePickerInput bound="to" />
          <TimeRangePickerDuration />
        </div>
        <TimeRangePickerPresets aria-label="Quick durations">
          <TimeRangePickerDurationPreset durationSeconds={1800}>
            30m
          </TimeRangePickerDurationPreset>
          <TimeRangePickerDurationPreset durationSeconds={3600}>
            1h
          </TimeRangePickerDurationPreset>
        </TimeRangePickerPresets>
        <TimeRangePickerContent align="start" className="w-72">
          <TimeRangePickerHeader>
            <TimeRangePickerTitle>Shift window</TimeRangePickerTitle>
          </TimeRangePickerHeader>
          <TimeRangePickerTabs>
            <TimeRangePickerTabsList>
              <TimeRangePickerTab bound="from" />
              <TimeRangePickerTab bound="to" />
            </TimeRangePickerTabsList>
            <TimeRangePickerTabPanel bound="from">
              <TimeRangePickerList />
            </TimeRangePickerTabPanel>
            <TimeRangePickerTabPanel bound="to">
              <TimeRangePickerList />
            </TimeRangePickerTabPanel>
          </TimeRangePickerTabs>
          <TimeRangePickerFooter visibility="always">
            <TimeRangePickerNow className="mr-auto" />
          </TimeRangePickerFooter>
        </TimeRangePickerContent>
      </TimeRangePicker>
      <Button type="submit">Save</Button>
      <Button type="reset" variant="outline">
        Reset
      </Button>
    </form>
  )
}
```

### Inline Panel with 2-Click Slots

```tsx
import { useState } from "react"

import {
  TimeRangePicker,
  TimeRangePickerDescription,
  TimeRangePickerDuration,
  TimeRangePickerFooter,
  TimeRangePickerHeader,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
  TimeRangePickerTitle,
} from "@/components/ui/time-range-picker"
import type { CompleteTimeRange } from "@shadcn-extended/time/range"

export function InlineTwoClickSlotsExample() {
  const [range, setRange] = useState<CompleteTimeRange | null>({
    from: "09:30",
    to: "11:00",
  })

  return (
    <TimeRangePicker
      value={range}
      onValueChange={setRange}
      min="09:00"
      max="14:30"
      minuteStep={30}
      minDurationSeconds={1800}
    >
      <TimeRangePickerPanel className="w-full max-w-md">
        <TimeRangePickerHeader>
          <TimeRangePickerTitle>Book a focus block</TimeRangePickerTitle>
          <TimeRangePickerDescription>
            First click sets Start; second click sets End.
          </TimeRangePickerDescription>
        </TimeRangePickerHeader>
        <TimeRangePickerSlots className="grid-cols-4" />
        <TimeRangePickerFooter visibility="always">
          <TimeRangePickerDuration className="ml-auto" />
        </TimeRangePickerFooter>
      </TimeRangePickerPanel>
    </TimeRangePicker>
  )
}
```

## Time Range Rules, Sticky Duration, Tabs & Form Behavior

- **Strict `CompleteTimeRange | null` commits & Partial Selection**: `emptyValue` is `null` (`{ from: null, to: null }` normalizes to `null`). `onValueChange` emits strictly `CompleteTimeRange | null`. Controlled partial values render bound + separator + placeholder in `TimeRangePickerValue`, submit `""`, and derive `canReset` via `isDraftValid(resolvedResetValue)`. Closed external half-ranges live in external **Partial Selection** state (outside **Staged Draft**), survive open/close without completion, seed the draft on open, clear on completion/**Clear**/**Reset**/form `reset`, and expose `state.isPartial`, `data-incomplete=""`, and `aria-invalid` on unresolved blur.
- **Duration, Overnight Window & reachability**: `minDurationSeconds` defaults to `1` (`from === to` forbidden unless `0`, 24h unrepresentable) and `maxDurationSeconds` caps upper length. `effectiveAllowOvernight = allowOvernight || isOvernightWindow(min, max)` enforces chronological order inside an **Overnight Window** (`22:00 -> 02:00` valid, `02:00 -> 22:00` invalid) and renders `+1d` (`data-next-day=""`) with `labels.nextDay` / `labels.nextDayAnnouncement`. Memoized `O(1)` `isRangeDisabled` disables unreachable `from` slots, while committed out-of-grid values never block `Apply`.
- **Sticky Duration (`durationPolicy?: "free" | "preserve"`)**: Defaults to `"free"` (preserving external `<TimeRangePickerInput bound="to" />` while typing `from`, clearing `to` on overlay invalidation). In `"preserve"`, editing `from` shifts `to` to preserve the active target duration (and restores a retained target duration when `to` is empty): when `allowOvernight` is enabled outside a bounded **Overnight Window**, shifting `from` near midnight rolls `to` across midnight into `+1d` (clamping to `maxDurationSeconds` / the 24-hour ceiling without wrapping backward); when overnight ranges are disallowed (`allowOvernight={false}` on a non-overnight window), `to` clamps to the last valid same-day time if `>= minDurationSeconds` (or clears `to`) without silently crossing midnight, and inside an explicit **Overnight Window** (`min > max`), `to` crosses midnight inside the window and clamps at `max`. The target duration stays preserved across clamps until manual `to` edit or **Clear**/**Reset**/close, and emits a single `aria-live` announcement (including `labels.nextDayAnnouncement` on `+1d` rollover) per **Sticky Duration** shift.
- **Unified `bound`, multi-trigger & `TimeRangePickerTabs`**: `bound?: "from" | "to"` works across `Trigger`, `Value`, `Input` (external requires `bound`), `Columns`, `Slots`, `List`, and `Now`. Multi-trigger setups honor `triggerId`, read `details.trigger?.id` post-`!isCanceled`, and restore `finalFocus` to the opening trigger. `TimeRangePickerTabs` supports both two `keepMounted` `<TimeRangePickerTabPanel bound="from" | "to">` panels and one dynamic `<TimeRangePickerTabPanel>` wrapping `<Fragment key={activeBound}>` after `flushPendingInputs()`, auto-advancing from `"from"` to `"to"` by moving focus strictly before the departing panel becomes `hidden` and `inert`.
- **Standalone 2-click `Slots` & `List` duration hints**: Standalone `TimeRangePickerSlots` (outside `Tabs`, no `bound`) implements 2-click range selection (`aria-pressed="true"` plus `sr-only` `rangeStart`/`rangeEnd`/`inRange` labels; derived disabling never hides), while `TimeRangePickerList` follows `activeBound` and appends duration hints (`09:30 (30 min)` + `+1d`) via `formatDuration`.
- **Presets, DurationPreset, Now & Selection Commit**: `TimeRangePickerPreset` splits pure `value` (`aria-current="true"`) from click-only `resolveOnSelect({ now, from, to, grid })` (no `aria-current`, validated on click). `TimeRangePickerDurationPreset` computes from the derived grid with `aria-current="true"`, auto-disables when `from === null` or invalid, and passes `{ close: closeOnSelect }`. `TimeRangePickerNow` targets `bound ?? activeBound` with `{ close: false }`. Defaults to `"immediate"` (`IMMEDIATE_COMMIT_DEFAULTS`) with opt-in `commitMode="staged"`.
- **Dual `<form>` integration**: Requires explicit `startName`/`endName` (warns in development if only one is supplied; no `name` prop), exposes `startInputRef`/`endInputRef`, renders two 24-hour hidden proxies (`data-slot="time-range-picker-field-from"` / `-to`), sets `setCustomValidity(labels.incompleteRangeError)` on the missing visible `<input>` (with proxy fallback), jumps focus from valid external `from` `Enter` to empty `to` (or runs `flushSync` + synchronous DOM sync of both proxies when complete), and resets inputs, **Staged Draft**, **Partial Selection**, `stickyDurationSeconds`, and `ColumnGoal` atomically on `<form>` `reset`.

## Composable Parts & Hook

Exports 29 composable parts plus `useTimeRangePicker()`:

- `TimeRangePicker`, `TimeRangePickerTrigger`, `TimeRangePickerValue`, `TimeRangePickerDuration`, `TimeRangePickerInput`, `TimeRangePickerContent`, `TimeRangePickerPanel`, `TimeRangePickerHeader`, `TimeRangePickerTitle`, `TimeRangePickerDescription`, `TimeRangePickerClose`
- `TimeRangePickerTabs`, `TimeRangePickerTabsList`, `TimeRangePickerTab`, `TimeRangePickerTabPanel`
- `TimeRangePickerColumns`, `TimeRangePickerColumn`, `TimeRangePickerSlots`, `TimeRangePickerSlot`, `TimeRangePickerList`
- `TimeRangePickerPresets`, `TimeRangePickerPreset`, `TimeRangePickerDurationPreset`, `TimeRangePickerFooter`, `TimeRangePickerNow`, `TimeRangePickerApply`, `TimeRangePickerClear`, `TimeRangePickerReset`, `TimeRangePickerCancel`
- `useTimeRangePicker()` returning `{ state, actions, meta }`
