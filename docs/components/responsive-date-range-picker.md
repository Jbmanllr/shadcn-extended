# ResponsiveDateRangePicker

State-agnostic date-range picker (`DateRange | undefined`) adapting across **Popover** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint** with adaptive `2 ↔ 1` month rendering, transient half-range protection, SaaS range presets, and mobile **Staged Draft** commits.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Requires `react-day-picker@^10.0.0` and `date-fns` (consumed strictly via subpath `date-fns/*` imports).
- Official host primitives (`calendar`, `popover`, `drawer`, `sheet`, `button`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-date-range-picker
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-date-range-picker-demo
```

## Usage

```tsx
import { useState } from "react"
import { startOfMonth } from "date-fns/startOfMonth"
import { subDays } from "date-fns/subDays"
import { CalendarIcon } from "lucide-react"
import type { DateRange } from "react-day-picker"

import { Button } from "@/components/ui/button"
import {
  ResponsiveDateRangePicker,
  ResponsiveDateRangePickerCalendar,
  ResponsiveDateRangePickerContent,
  ResponsiveDateRangePickerDescription,
  ResponsiveDateRangePickerFooter,
  ResponsiveDateRangePickerHeader,
  ResponsiveDateRangePickerPreset,
  ResponsiveDateRangePickerPresets,
  ResponsiveDateRangePickerTitle,
  ResponsiveDateRangePickerTrigger,
  ResponsiveDateRangePickerValue,
} from "@/components/ui/responsive-date-range-picker"

export function Example() {
  const [range, setRange] = useState<DateRange | undefined>(undefined)

  return (
    <ResponsiveDateRangePicker
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
      value={range}
      onValueChange={setRange}
    >
      <ResponsiveDateRangePickerTrigger render={<Button variant="outline" />}>
        <CalendarIcon data-icon="inline-start" />
        <ResponsiveDateRangePickerValue placeholder="Select date range" />
      </ResponsiveDateRangePickerTrigger>
      <ResponsiveDateRangePickerContent align="start">
        <ResponsiveDateRangePickerHeader>
          <ResponsiveDateRangePickerTitle>
            Reporting period
          </ResponsiveDateRangePickerTitle>
          <ResponsiveDateRangePickerDescription>
            Choose a start and end date or apply a quick range preset.
          </ResponsiveDateRangePickerDescription>
        </ResponsiveDateRangePickerHeader>
        <ResponsiveDateRangePickerPresets aria-label="Date range presets">
          <ResponsiveDateRangePickerPreset
            value={(today) => ({ from: subDays(today, 6), to: today })}
          >
            Last 7 days
          </ResponsiveDateRangePickerPreset>
          <ResponsiveDateRangePickerPreset
            value={(today) => ({ from: subDays(today, 29), to: today })}
          >
            Last 30 days
          </ResponsiveDateRangePickerPreset>
          <ResponsiveDateRangePickerPreset
            value={(today) => ({ from: startOfMonth(today), to: today })}
          >
            This month
          </ResponsiveDateRangePickerPreset>
        </ResponsiveDateRangePickerPresets>
        <ResponsiveDateRangePickerCalendar />
        <ResponsiveDateRangePickerFooter />
      </ResponsiveDateRangePickerContent>
    </ResponsiveDateRangePicker>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"popover" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"popover"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Surface, Edge Direction, Half-Range Guard & Selection Commit

- **Adaptive `numberOfMonths` (`2 ↔ 1`)**: defaults to `{ popover: 2, drawer: 1, sheet: 1 }` via `resolveNumberOfMonths`. On **Drawer** and **Sheet**, cells expand to `>= 44px` (`[--cell-size:--spacing(11)]`, clamping safely when `showWeekNumber` adds an 8th column at `360px`), `fixedWeeks` enables automatically, and `bg-transparent` inherits the surface background.
- **Selection Commit defaults & Clear/Reset/Cancel (ADR-0005)**: defaults to `{ native: "immediate", drawer: "staged", sheet: "staged" }`. **Clear** disables when `required` or empty (`canClear`); **Reset** restores `resetValue ?? defaultValue ?? undefined` in both `"immediate"` and `"staged"` modes without closing (announcing the restored `resetValue` once via `getSelectionAnnouncement`); **Cancel** discards the **Staged Draft** back to `committedValue` and closes (and `actions.discard()` discards without closing).
- **Transient half-range protection**:
  - Defaults `resetOnSelect={true}` and validates drafts (`canCommit`) to complete `{ from, to }` ranges (`undefined` is valid when not `required`).
  - On `"popover"` in `"immediate"` mode, clicking the first date buffers a transient half-range (`staged: false`) so the calendar previews the start date without firing `onValueChange`, closing the popover, or flashing `ResponsiveDateRangePickerFooter`. Clicking the second date commits once and closes; pressing `Escape` discards the half-range cleanly.
  - On `"drawer"` / `"sheet"` in `"staged"` mode, `ResponsiveDateRangePickerApply` disables while a half-range is incomplete (`canCommit === false`), `Clear` remains available when not `required`, and `dismissPolicy="commit"` safely falls back to discarding an incomplete half-range.
  - Resizing from a dirty staged **Drawer**/**Sheet** to `"popover"` latches `mode` to `"staged"` until applied or dismissed.
- **Adaptive presets & month alignment**: `ResponsiveDateRangePickerPresets` adapts from a `"popover"` sidebar (or bottom bar) to a horizontal `data-base-ui-swipe-ignore="x"` rail on vertical **Drawers** and `flex-wrap` chips on lateral **Drawers**/**Sheets**. `month` and `defaultMonth` are owned solely by `ResponsiveDateRangePicker` (omitted from `ResponsiveDateRangePickerCalendar`), survive **Surface** swaps, and align retroactive same-month presets on 2-month `"popover"` to `[M - 1, M]` via `subMonths(startOfMonth(to), 1)`. Calling `details.cancel()` inside consumer `onOpenChange` vetoes both uncontrolled `open` updates and **Staged Draft** discard/commit.
- **Zero-bundle `Intl.DateTimeFormat.formatRange`**: `ResponsiveDateRangePickerValue` formats ranges with cached `Intl.DateTimeFormat` keyed by `locale` and `timeZone`, supporting `format` and `children` overrides and optional `getSelectionAnnouncement`.

## Composable Parts

Exports 16 symmetric parts: `ResponsiveDateRangePicker`, `ResponsiveDateRangePickerTrigger`, `ResponsiveDateRangePickerValue`, `ResponsiveDateRangePickerContent`, `ResponsiveDateRangePickerHeader`, `ResponsiveDateRangePickerTitle`, `ResponsiveDateRangePickerDescription`, `ResponsiveDateRangePickerClose`, `ResponsiveDateRangePickerPresets`, `ResponsiveDateRangePickerPreset`, `ResponsiveDateRangePickerCalendar`, `ResponsiveDateRangePickerFooter`, `ResponsiveDateRangePickerApply`, `ResponsiveDateRangePickerClear`, `ResponsiveDateRangePickerReset`, `ResponsiveDateRangePickerCancel`.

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

When resolved to `"drawer"`, `ResponsiveDateRangePicker` inherits Tier 1 `ResponsivePopover`'s unconditional 4-edge `<Drawer.VirtualKeyboardProvider>` shell while the outer overlay shell automatically neutralizes its bottom inset via CSS `:has([data-responsive-picker-frame])` so `ResponsivePickerFrame` is the sole owner of CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`). On **Sheet**, it enforces `max-h-dvh overflow-hidden` and single `env(safe-area-inset-bottom, 0px)` clearance via `ResponsivePickerFrame`.

## Inherited Host Primitive Boundaries

- **Zero-fork stock `Calendar` workarounds**: wraps unmodified host primitive `@/components/ui/calendar` via `date-picker-base` hoisted overrides (forwarding `ref`, eliminating inline `components` remounts, and preserving `captionLayout="dropdown"` clickability under `navLayout="after"`), preserving `react-day-picker` v10 `"Today"`/`"selected"` day-button announcements, locale translations, and explicit consumer `labels` unmodified while formatting `"PPPP"` with cardinal `Intl.DateTimeFormat` for WCAG 2.5.3 Label in Name compliance.
- **Unmodified host primitives**: wraps host `@/components/ui/calendar`, `@/components/ui/popover`, `@/components/ui/drawer`, `@/components/ui/sheet`, and `@/components/ui/button` untouched.
