# ResponsiveDatePicker

State-agnostic single-date picker (`Date | undefined`) adapting across **Popover** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint**, composing Tier 1 `ResponsivePopover` and shared `date-picker-base` over unmodified host `shadcn/ui` `Calendar` (`react-day-picker` v10).

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Requires `react-day-picker@^10.0.0` and `date-fns` (consumed strictly via subpath `date-fns/*` imports).
- Official host primitives (`calendar`, `popover`, `drawer`, `sheet`, `button`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-date-picker
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-date-picker-demo
```

## Usage

```tsx
import { useState } from "react"
import { addDays } from "date-fns/addDays"
import { CalendarIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDatePicker,
  ResponsiveDatePickerCalendar,
  ResponsiveDatePickerContent,
  ResponsiveDatePickerDescription,
  ResponsiveDatePickerFooter,
  ResponsiveDatePickerHeader,
  ResponsiveDatePickerPreset,
  ResponsiveDatePickerPresets,
  ResponsiveDatePickerTitle,
  ResponsiveDatePickerTrigger,
  ResponsiveDatePickerValue,
} from "@/components/ui/responsive-date-picker"

export function Example() {
  const [date, setDate] = useState<Date | undefined>(undefined)

  return (
    <ResponsiveDatePicker
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
      value={date}
      onValueChange={setDate}
    >
      <ResponsiveDatePickerTrigger render={<Button variant="outline" />}>
        <CalendarIcon data-icon="inline-start" />
        <ResponsiveDatePickerValue placeholder="Pick a date" />
      </ResponsiveDatePickerTrigger>
      <ResponsiveDatePickerContent align="start">
        <ResponsiveDatePickerHeader>
          <ResponsiveDatePickerTitle>Schedule date</ResponsiveDatePickerTitle>
          <ResponsiveDatePickerDescription>
            Choose a target date or pick a quick preset.
          </ResponsiveDatePickerDescription>
        </ResponsiveDatePickerHeader>
        <ResponsiveDatePickerPresets aria-label="Quick presets">
          <ResponsiveDatePickerPreset value={(today) => today}>
            Today
          </ResponsiveDatePickerPreset>
          <ResponsiveDatePickerPreset value={(today) => addDays(today, 1)}>
            Tomorrow
          </ResponsiveDatePickerPreset>
          <ResponsiveDatePickerPreset value={(today) => addDays(today, 7)}>
            In 7 days
          </ResponsiveDatePickerPreset>
        </ResponsiveDatePickerPresets>
        <ResponsiveDatePickerCalendar
          captionLayout="dropdown"
          navLayout="after"
        />
        <ResponsiveDatePickerFooter />
      </ResponsiveDatePickerContent>
    </ResponsiveDatePicker>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"popover" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"popover"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Surface, Edge Direction, Calendar & Presets Behavior

- **Selection Commit defaults (ADR-0005)**: single-date selection defaults to `"immediate"` across all three **Surfaces** (1-tap commit and close). Opt into `"staged"` (scalar or per-**Surface** map) to hold edits in a **Staged Draft** with `ResponsiveDatePickerFooter` (`Apply`, `Clear`, `Reset`, `Cancel`) and `dismissPolicy` (`"discard" | "commit" | "prevent"`).
- **Adaptive calendar geometry**: `numberOfMonths` defaults to `1` across all **Surfaces** (configurable as a number or per-**Surface** map). On **Drawer** and **Sheet**, cells expand to `>= 44px` (`[--cell-size:--spacing(11)]`, clamping safely when `showWeekNumber` adds an 8th column at `360px`), `fixedWeeks` enables automatically, `bg-transparent` inherits the surface background, and `captionLayout="dropdown"` keeps native `<select>` controls at `16px` (`any-pointer-coarse:text-base`) with `data-base-ui-swipe-ignore`.
- **Composable adaptive presets**: `ResponsiveDatePickerPresets` (`layout="auto"`, `popoverPlacement="side" | "bottom"`) adapts from a sidebar or bottom bar on `"popover"` to a horizontal `data-base-ui-swipe-ignore="x"` rail on vertical **Drawers** and `flex-wrap` chips on lateral **Drawers** and **Sheets**. `ResponsiveDatePickerPreset` evaluates `value: Date | ((today: Date) => Date)` lazily in the active `timeZone` with pure `aria-pressed` / `data-active` state.
- **Lifted `month` & touch-safe focus**: controlled `month` is lifted in `ResponsiveDatePicker` so month navigation survives live **Surface** swaps and jumps automatically when selecting a preset. `createTouchSafeInitialFocus` focuses the popup on `touch` and focuses `[data-slot="calendar"] button[tabindex="0"]` on keyboard/mouse open.
- **Zero-bundle `Intl` formatting**: `ResponsiveDatePickerValue` formats dates with cached `Intl.DateTimeFormat` keyed by `locale` and IANA `timeZone`, with full `format` and `children` render overrides and optional `getSelectionAnnouncement` for `aria-live="polite"` announcements.

## Composable Parts

Exports 16 composable parts: `ResponsiveDatePicker`, `ResponsiveDatePickerTrigger`, `ResponsiveDatePickerValue`, `ResponsiveDatePickerContent`, `ResponsiveDatePickerHeader`, `ResponsiveDatePickerTitle`, `ResponsiveDatePickerDescription`, `ResponsiveDatePickerClose`, `ResponsiveDatePickerPresets`, `ResponsiveDatePickerPreset`, `ResponsiveDatePickerCalendar`, `ResponsiveDatePickerFooter`, `ResponsiveDatePickerApply`, `ResponsiveDatePickerClear`, `ResponsiveDatePickerReset`, `ResponsiveDatePickerCancel`.

## Base UI Quick Start Peer CSS & Mobile Drawer Hygiene

Base UI recommends adding the following peer CSS rules in your application's global stylesheet for reliable iOS Safari stacking and Drawer transitions:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

When resolved to `"drawer"`, `ResponsiveDatePicker` inherits Tier 1 `ResponsivePopover`'s unconditional 4-edge `<Drawer.VirtualKeyboardProvider>` shell and `ResponsivePickerFrame`'s 3-zone layout (pinned header, scrollable calendar/preset body, and sticky footer clearing `max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`). On **Sheet**, it enforces `max-h-dvh overflow-hidden` and `env(safe-area-inset-bottom, 0px)`.

## Inherited Host Primitive Boundaries

- **Zero-fork stock `Calendar` workarounds**: wraps unmodified host primitive `@/components/ui/calendar` while neutralizing three upstream `react-day-picker` v10 stock `Calendar` defects via module-level hoisted `components` overrides (`STABLE_CALENDAR_COMPONENTS` forwarding `ref` in its internal day button, eliminating inline `components` DOM remounts, and composing `nav: "pointer-events-none"` + `button_previous`/`button_next: "pointer-events-auto"` so `captionLayout="dropdown"` stays clickable under `navLayout="after"`).
- **Strict `react-day-picker` v10 types**: supports v10 props (`startMonth`, `endMonth`, `hidden`, `autoFocus`, `formatCaption`, `formatYearDropdown`, `labelDayButton`, `labelGrid`, v10 `classNames`); removed v8/v9 props are excluded.
- **Unmodified host primitives**: wraps host `@/components/ui/calendar`, `@/components/ui/popover`, `@/components/ui/drawer`, `@/components/ui/sheet`, and `@/components/ui/button` untouched.
