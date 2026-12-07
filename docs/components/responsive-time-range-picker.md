# ResponsiveTimeRangePicker

3-**Surface** responsive **Wall Time** **Time Range** picker (`{ from: string; to: string } | null`) adapting across **Popover** (**Native Surface**), **Drawer**, and **Sheet** via **Resolution Cascade**, composing `TimeRangePickerBase`, `ResponsivePickerShell`, `PickerTabs`, and `ResponsivePickerScrollBody` over unmodified host `shadcn/ui` `Popover`, `Drawer`, `Sheet`, `Tabs`, `Button`, and `InputGroup` primitives with `STAGED_ADAPTED_COMMIT_DEFAULTS` and zero boolean layout or surface props.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Includes `PickerTabs` and host `Tabs` while maintaining zero dependency on `Calendar`, `date-picker-base`, `date-fns`, or `react-day-picker`.
- Official host primitives (`popover`, `drawer`, `sheet`, `tabs`, `button`, `input-group`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-time-range-picker
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-time-range-picker-demo
```

## Usage

### 3-Surface Tabbed List with Duration Hints & Staged Mobile Commits

```tsx
import { useState } from "react"
import { ClockIcon } from "lucide-react"

import {
  ResponsiveTimeRangePicker,
  ResponsiveTimeRangePickerApply,
  ResponsiveTimeRangePickerCancel,
  ResponsiveTimeRangePickerClear,
  ResponsiveTimeRangePickerContent,
  ResponsiveTimeRangePickerDescription,
  ResponsiveTimeRangePickerDurationPreset,
  ResponsiveTimeRangePickerFooter,
  ResponsiveTimeRangePickerHeader,
  ResponsiveTimeRangePickerList,
  ResponsiveTimeRangePickerNow,
  ResponsiveTimeRangePickerPresets,
  ResponsiveTimeRangePickerTab,
  ResponsiveTimeRangePickerTabPanel,
  ResponsiveTimeRangePickerTabs,
  ResponsiveTimeRangePickerTabsList,
  ResponsiveTimeRangePickerTitle,
  ResponsiveTimeRangePickerTrigger,
  ResponsiveTimeRangePickerValue,
} from "@/components/ui/responsive-time-range-picker"
import type { CompleteTimeRange } from "@shadcn-extended/time/range"

export function TabbedRangeExample() {
  const [range, setRange] = useState<CompleteTimeRange | null>({
    from: "09:00",
    to: "10:30",
  })

  return (
    <ResponsiveTimeRangePicker
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
      value={range}
      onValueChange={setRange}
      min="08:00"
      max="18:00"
      minuteStep={30}
      drawerProps={{ showSwipeHandle: true }}
    >
      <ResponsiveTimeRangePickerTrigger className="w-56">
        <ClockIcon data-icon="inline-start" aria-hidden="true" />
        <ResponsiveTimeRangePickerValue placeholder="Pick meeting window" />
      </ResponsiveTimeRangePickerTrigger>
      <ResponsiveTimeRangePickerContent align="start" className="lg:w-72">
        <ResponsiveTimeRangePickerHeader>
          <ResponsiveTimeRangePickerTitle>
            Meeting window
          </ResponsiveTimeRangePickerTitle>
          <ResponsiveTimeRangePickerDescription>
            Immediate commit in Popover; confirm staged edits on Drawer and
            Sheet.
          </ResponsiveTimeRangePickerDescription>
        </ResponsiveTimeRangePickerHeader>
        <ResponsiveTimeRangePickerPresets
          layout="rail"
          aria-label="Quick durations"
        >
          <ResponsiveTimeRangePickerDurationPreset durationSeconds={1800}>
            30 min
          </ResponsiveTimeRangePickerDurationPreset>
          <ResponsiveTimeRangePickerDurationPreset durationSeconds={3600}>
            1 h
          </ResponsiveTimeRangePickerDurationPreset>
        </ResponsiveTimeRangePickerPresets>
        <ResponsiveTimeRangePickerTabs>
          <ResponsiveTimeRangePickerTabsList>
            <ResponsiveTimeRangePickerTab bound="from" />
            <ResponsiveTimeRangePickerTab bound="to" />
          </ResponsiveTimeRangePickerTabsList>
          <ResponsiveTimeRangePickerTabPanel bound="from">
            <ResponsiveTimeRangePickerList />
          </ResponsiveTimeRangePickerTabPanel>
          <ResponsiveTimeRangePickerTabPanel bound="to">
            <ResponsiveTimeRangePickerList />
          </ResponsiveTimeRangePickerTabPanel>
        </ResponsiveTimeRangePickerTabs>
        <ResponsiveTimeRangePickerFooter>
          <ResponsiveTimeRangePickerNow className="mr-auto" />
          <ResponsiveTimeRangePickerClear />
          <ResponsiveTimeRangePickerCancel />
          <ResponsiveTimeRangePickerApply />
        </ResponsiveTimeRangePickerFooter>
      </ResponsiveTimeRangePickerContent>
    </ResponsiveTimeRangePicker>
  )
}
```

### Multi-Trigger Coordination & Overnight Ranges (`+1d`)

```tsx
import { useState } from "react"
import { ClockIcon } from "lucide-react"

import {
  ResponsiveTimeRangePicker,
  ResponsiveTimeRangePickerApply,
  ResponsiveTimeRangePickerCancel,
  ResponsiveTimeRangePickerClear,
  ResponsiveTimeRangePickerContent,
  ResponsiveTimeRangePickerDuration,
  ResponsiveTimeRangePickerFooter,
  ResponsiveTimeRangePickerHeader,
  ResponsiveTimeRangePickerList,
  ResponsiveTimeRangePickerTab,
  ResponsiveTimeRangePickerTabPanel,
  ResponsiveTimeRangePickerTabs,
  ResponsiveTimeRangePickerTabsList,
  ResponsiveTimeRangePickerTitle,
  ResponsiveTimeRangePickerTrigger,
  ResponsiveTimeRangePickerValue,
} from "@/components/ui/responsive-time-range-picker"
import type { CompleteTimeRange } from "@shadcn-extended/time/range"

export function OvernightMultiTriggerExample() {
  const [shift, setShift] = useState<CompleteTimeRange | null>({
    from: "22:00",
    to: "02:00",
  })

  return (
    <ResponsiveTimeRangePicker
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
      value={shift}
      onValueChange={setShift}
      minuteStep={30}
      allowOvernight
      maxDurationSeconds={43200}
    >
      <ResponsiveTimeRangePickerTrigger id="shift-start-trigger" bound="from">
        <ClockIcon data-icon="inline-start" aria-hidden="true" />
        <ResponsiveTimeRangePickerValue bound="from" placeholder="Start" />
      </ResponsiveTimeRangePickerTrigger>
      <ResponsiveTimeRangePickerTrigger id="shift-end-trigger" bound="to">
        <ClockIcon data-icon="inline-start" aria-hidden="true" />
        <ResponsiveTimeRangePickerValue bound="to" placeholder="End" />
      </ResponsiveTimeRangePickerTrigger>
      <ResponsiveTimeRangePickerDuration />
      <ResponsiveTimeRangePickerContent align="start" className="lg:w-72">
        <ResponsiveTimeRangePickerHeader>
          <ResponsiveTimeRangePickerTitle>
            Overnight shift
          </ResponsiveTimeRangePickerTitle>
        </ResponsiveTimeRangePickerHeader>
        <ResponsiveTimeRangePickerTabs>
          <ResponsiveTimeRangePickerTabsList>
            <ResponsiveTimeRangePickerTab bound="from" />
            <ResponsiveTimeRangePickerTab bound="to" />
          </ResponsiveTimeRangePickerTabsList>
          <ResponsiveTimeRangePickerTabPanel bound="from">
            <ResponsiveTimeRangePickerList />
          </ResponsiveTimeRangePickerTabPanel>
          <ResponsiveTimeRangePickerTabPanel bound="to">
            <ResponsiveTimeRangePickerList />
          </ResponsiveTimeRangePickerTabPanel>
        </ResponsiveTimeRangePickerTabs>
        <ResponsiveTimeRangePickerFooter>
          <ResponsiveTimeRangePickerClear className="mr-auto" />
          <ResponsiveTimeRangePickerCancel />
          <ResponsiveTimeRangePickerApply />
        </ResponsiveTimeRangePickerFooter>
      </ResponsiveTimeRangePickerContent>
    </ResponsiveTimeRangePicker>
  )
}
```

## Multi-Trigger Coordination & Popover Re-Anchoring

`ResponsiveTimeRangePicker` supports multiple `<ResponsiveTimeRangePickerTrigger bound="from" | "to">` controls without detached `handle` props in v1 and without modifying `ResponsiveOverlayController`:

- **Stable per-bound trigger IDs**: Each trigger receives a stable per-bound `id` (or preserves your explicit `id` prop) and registers its bound and element with the picker root.
- **Controlled `triggerId` & `Popover` re-anchoring**: Because `ResponsivePopover` drives Base UI's `Popover` in controlled `open` mode, `ResponsiveTimeRangePicker` tracks the active `triggerId` from `details.trigger?.id` (strictly post-`!details.isCanceled`) and forwards it as a controlled `triggerId` to `ResponsivePickerShell` / `ResponsivePopover` (while honoring any consumer-supplied `triggerId` prop). On **Popover**, clicking the other trigger switches `activeBound` and re-anchors the popup to that trigger; resizing from **Drawer** or **Sheet** to **Popover** while open preserves the active anchor trigger.
- **Explicit `finalFocus` restoration**: `ResponsiveTimeRangePickerContent` wires an explicit `finalFocus` resolver that returns the last opening trigger (or honors your controlled `triggerId` / custom `finalFocus` prop), restoring focus to the exact trigger that opened the overlay across **Popover**, **Drawer**, and **Sheet**.

## Selection Commit, Touch Ergonomics & Responsive Rules

- **`STAGED_ADAPTED_COMMIT_DEFAULTS`**: Defaults to `"immediate"` on **Popover** (**Native Surface**) and `"staged"` on **Drawer** and **Sheet**, with `dismissPolicy="discard"` and `closeOnSelect={true}`. Mount `ResponsiveTimeRangePickerFooter` with `ResponsiveTimeRangePickerApply` whenever staged commits are active (a development-only `warnDevOnce` alerts if a staged picker opens without `*Apply` outside `dismissPolicy="commit"`).
- **Adapted `PickerTabs` & focus-before-hidden auto-advance**: `ResponsiveTimeRangePickerTabsList` and `ResponsiveTimeRangePickerTab` scale to `>= 44 px` (`min-h-11`) on **Drawer**, **Sheet**, and coarse pointers. Picking `"from"` when `"to"` is empty moves focus into the `"to"` tab panel strictly before the `"from"` panel becomes `hidden` and `inert`, and `initialFocus` is bounded to `[role="tabpanel"]:not([hidden])`.
- **Adapted `List` duration hints & `ResponsivePickerScrollBody`**: Injects `ResponsivePickerScrollBody` for adapted `Slots` and `List` (no `swipe-ignore` so natural pull-to-dismiss works at scroll top), renders `48 px` adapted `List` rows (`--_tp-row-h: 3rem`, overridable via `--time-picker-list-row-height`) with `"to"` duration hints (`09:30 (30 min)` and `+1d` overnight badges), and preserves `Columns`'s own vertical scrollers under `data-base-ui-swipe-ignore="y"`.
- **`Presets` rail & `useTouchSafeInitialFocus`**: `ResponsiveTimeRangePickerPresets layout="rail"` applies `data-base-ui-swipe-ignore="x"` so horizontal preset scrolling never triggers lateral **Drawer** swipe dismissal. Opening via touch focuses the overlay popup instead of auto-focusing an embedded `ResponsiveTimeRangePickerInput`, preventing unwanted mobile keyboard pop-up.
- **No inline `Panel`**: For inline embedded range pickers or zero-responsive bundles, use standalone [`TimeRangePicker`](./time-range-picker.md) (`TimeRangePickerPanel`).

## Composable Parts & Hook

Exports 28 composable parts (mirroring `TimeRangePicker` omitting `Panel`) plus `useTimeRangePicker()`:

- `ResponsiveTimeRangePicker`, `ResponsiveTimeRangePickerTrigger`, `ResponsiveTimeRangePickerValue`, `ResponsiveTimeRangePickerDuration`, `ResponsiveTimeRangePickerInput`, `ResponsiveTimeRangePickerContent`, `ResponsiveTimeRangePickerHeader`, `ResponsiveTimeRangePickerTitle`, `ResponsiveTimeRangePickerDescription`, `ResponsiveTimeRangePickerClose`
- `ResponsiveTimeRangePickerTabs`, `ResponsiveTimeRangePickerTabsList`, `ResponsiveTimeRangePickerTab`, `ResponsiveTimeRangePickerTabPanel`
- `ResponsiveTimeRangePickerColumns`, `ResponsiveTimeRangePickerColumn`, `ResponsiveTimeRangePickerSlots`, `ResponsiveTimeRangePickerSlot`, `ResponsiveTimeRangePickerList`
- `ResponsiveTimeRangePickerPresets`, `ResponsiveTimeRangePickerPreset`, `ResponsiveTimeRangePickerDurationPreset`, `ResponsiveTimeRangePickerFooter`, `ResponsiveTimeRangePickerNow`, `ResponsiveTimeRangePickerApply`, `ResponsiveTimeRangePickerClear`, `ResponsiveTimeRangePickerReset`, `ResponsiveTimeRangePickerCancel`
- `useTimeRangePicker()` returning `{ state, actions, meta }`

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
