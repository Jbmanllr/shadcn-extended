# ResponsiveTimePicker

3-**Surface** responsive **Wall Time** picker (`"HH:mm" | "HH:mm:ss" | null`) adapting across **Popover** (**Native Surface**), **Drawer**, and **Sheet** via **Resolution Cascade**, composing `TimePickerBase`, `ResponsivePickerShell`, and `ResponsivePickerScrollBody` over unmodified host `shadcn/ui` `Popover`, `Drawer`, `Sheet`, `Button`, and `InputGroup` primitives with zero boolean layout or surface props.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Zero dependency on `Tabs`, `PickerTabs`, `Calendar`, `date-picker-base`, `date-fns`, or `react-day-picker`.
- Official host primitives (`popover`, `drawer`, `sheet`, `button`, `input-group`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-time-picker
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-time-picker-demo
```

## Usage

### 3-Surface Staged Columns (Mobile Staged Recipe)

```tsx
import { useState } from "react"
import { ClockIcon } from "lucide-react"

import {
  ResponsiveTimePicker,
  ResponsiveTimePickerApply,
  ResponsiveTimePickerCancel,
  ResponsiveTimePickerClear,
  ResponsiveTimePickerColumns,
  ResponsiveTimePickerContent,
  ResponsiveTimePickerDescription,
  ResponsiveTimePickerFooter,
  ResponsiveTimePickerHeader,
  ResponsiveTimePickerNow,
  ResponsiveTimePickerPreset,
  ResponsiveTimePickerPresets,
  ResponsiveTimePickerTitle,
  ResponsiveTimePickerTrigger,
  ResponsiveTimePickerValue,
} from "@/components/ui/responsive-time-picker"
import type { TimeValue } from "@shadcn-extended/time/format"

export function StagedColumnsExample() {
  const [time, setTime] = useState<TimeValue>("09:30")

  return (
    <ResponsiveTimePicker
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
      commitMode={{ drawer: "staged", sheet: "staged" }}
      value={time}
      onValueChange={setTime}
      locale="en-US"
      hourCycle={12}
      minuteStep={5}
      drawerProps={{ showSwipeHandle: true }}
    >
      <ResponsiveTimePickerTrigger className="w-48">
        <ClockIcon data-icon="inline-start" aria-hidden="true" />
        <ResponsiveTimePickerValue placeholder="Pick a time" />
      </ResponsiveTimePickerTrigger>
      <ResponsiveTimePickerContent align="start">
        <ResponsiveTimePickerHeader>
          <ResponsiveTimePickerTitle>Check-in time</ResponsiveTimePickerTitle>
          <ResponsiveTimePickerDescription>
            Confirm staged edits on Drawer and Sheet, or edit live in Popover.
          </ResponsiveTimePickerDescription>
        </ResponsiveTimePickerHeader>
        <ResponsiveTimePickerPresets aria-label="Quick times">
          <ResponsiveTimePickerPreset value="09:00">
            9:00 AM
          </ResponsiveTimePickerPreset>
          <ResponsiveTimePickerPreset value="12:30">
            12:30 PM
          </ResponsiveTimePickerPreset>
          <ResponsiveTimePickerPreset value="16:00">
            4:00 PM
          </ResponsiveTimePickerPreset>
        </ResponsiveTimePickerPresets>
        <ResponsiveTimePickerColumns />
        <ResponsiveTimePickerFooter visibility="always">
          <ResponsiveTimePickerNow className="mr-auto" />
          <ResponsiveTimePickerClear />
          <ResponsiveTimePickerCancel />
          <ResponsiveTimePickerApply />
        </ResponsiveTimePickerFooter>
      </ResponsiveTimePickerContent>
    </ResponsiveTimePicker>
  )
}
```

### Footerless Immediate List (`minuteStep={15}`)

```tsx
import { useState } from "react"
import { ClockIcon } from "lucide-react"

import {
  ResponsiveTimePicker,
  ResponsiveTimePickerContent,
  ResponsiveTimePickerHeader,
  ResponsiveTimePickerList,
  ResponsiveTimePickerTitle,
  ResponsiveTimePickerTrigger,
  ResponsiveTimePickerValue,
} from "@/components/ui/responsive-time-picker"
import type { TimeValue } from "@shadcn-extended/time/format"

export function ImmediateListExample() {
  const [time, setTime] = useState<TimeValue>("14:00")

  return (
    <ResponsiveTimePicker
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
      value={time}
      onValueChange={setTime}
      locale="en-US"
      hourCycle={12}
      minuteStep={15}
    >
      <ResponsiveTimePickerTrigger className="w-48">
        <ClockIcon data-icon="inline-start" aria-hidden="true" />
        <ResponsiveTimePickerValue placeholder="Select slot" />
      </ResponsiveTimePickerTrigger>
      <ResponsiveTimePickerContent align="start" className="lg:w-56">
        <ResponsiveTimePickerHeader>
          <ResponsiveTimePickerTitle>
            Appointment slot
          </ResponsiveTimePickerTitle>
        </ResponsiveTimePickerHeader>
        <ResponsiveTimePickerList />
      </ResponsiveTimePickerContent>
    </ResponsiveTimePicker>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"popover" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"popover"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).
- Configure overlay behavior declaratively via `modal`, `drawerProps`, and `sheetProps` (zero boolean layout or surface props; detached `handle` is intentionally omitted in v1 — lift `open` and `value` instead).

## Touch Ergonomics, Selection Commit & Mobile Drawer Hygiene

- **Immediate defaults (`IMMEDIATE_COMMIT_DEFAULTS`)**: defaults to `"immediate"` across all three **Surfaces** so footerless `List` and `Slots` pickers never trap users. Opt into staged mobile `Columns` via `commitMode={{ drawer: "staged", sheet: "staged" }}` paired with `ResponsiveTimePickerFooter` (`Apply`, `Clear`, `Reset`, `Cancel`) and `dismissPolicy` (`"discard" | "commit" | "prevent"`).
- **Swipe-protected `Columns` vs delegated scroll body**: `ResponsiveTimePicker` injects `ResponsivePickerScrollBody` into `TimePickerBase` for `Slots` and `List` on adapted **Surfaces** (zero `swipe-ignore` so natural pull-to-dismiss works at scroll top) while preserving `Columns`'s own scrollers under `data-base-ui-swipe-ignore="y"` so dragging `Hour` at `scrollTop === 0` or a 2-item `AM/PM` column never dismisses a bottom **Drawer**, while dragging the header/swipe handle or swiping horizontally on a right **Drawer** still dismisses cleanly.
- **Touch-safe initial focus (`useTouchSafeInitialFocus`)**: opening by touch focuses the overlay popup instead of auto-focusing an embedded `ResponsiveTimePickerInput`, preventing unwanted mobile keyboard pop-up; keyboard and pointer opens focus the input or first active option directly.
- **Coarse target sizes & 16 px anti-zoom**: on adapted **Surfaces** and coarse **Input Capability**, `Columns` options, `Slots`, `Presets`, `Now`, `Footer` actions, and external `Input` triggers size to `>= 44 px`; adapted `List` rows size to `48 px` (`--_tp-row-h: 3rem`, overridable via `--time-picker-list-row-height`); `ResponsiveTimePickerInput` applies `any-pointer-coarse:text-base` (`16 px`) directly on `<InputGroupInput>` whether mounted externally, in a **Drawer** header, or inside a scroll body.
- **Single bottom inset owner & virtual keyboard clearance**: inherits Tier 1 `ResponsivePopover`'s `<Drawer.VirtualKeyboardProvider>` shell and `ResponsivePickerFrame`'s CSS custom-property bottom inset (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on bottom **Drawers**, `env(safe-area-inset-bottom, 0px)` on lateral **Drawers** and non-top **Sheets**) while shrinking `Columns` cleanly inside the flex frame so `Columns` and `Footer` remain visible above the keyboard.
- **No inline `Panel`**: for inline embedded pickers or zero-responsive bundles, use standalone [`TimePicker`](./time-picker.md) (`TimePickerPanel`).

## Composable Parts & Hook

Exports 22 composable parts (mirroring `TimePicker` omitting `Panel`) plus `useTimePicker()`:

- `ResponsiveTimePicker`, `ResponsiveTimePickerTrigger`, `ResponsiveTimePickerValue`, `ResponsiveTimePickerInput`, `ResponsiveTimePickerContent`, `ResponsiveTimePickerHeader`, `ResponsiveTimePickerTitle`, `ResponsiveTimePickerDescription`, `ResponsiveTimePickerClose`
- `ResponsiveTimePickerColumns`, `ResponsiveTimePickerColumn`, `ResponsiveTimePickerSlots`, `ResponsiveTimePickerSlot`, `ResponsiveTimePickerList`, `ResponsiveTimePickerPresets`, `ResponsiveTimePickerPreset`, `ResponsiveTimePickerFooter`, `ResponsiveTimePickerNow`, `ResponsiveTimePickerApply`, `ResponsiveTimePickerClear`, `ResponsiveTimePickerReset`, `ResponsiveTimePickerCancel`
- `useTimePicker()` returning `{ state, actions, meta }`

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
