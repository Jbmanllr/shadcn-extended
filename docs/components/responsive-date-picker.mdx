# ResponsiveDatePicker

State-agnostic single-date picker (`Date | undefined`) adapting across **Popover** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint**, composing Tier 1 `ResponsivePopover`, `date-picker-base`, and props-driven `CalendarAdapter` over unmodified host `shadcn/ui` `Calendar` (`react-day-picker` v10).

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Requires `react-day-picker@^10.0.0` and `@shadcn-extended/time@^0.1.0` (consumed strictly via subpath `@shadcn-extended/time/*` imports; `date-fns/*` is demo-only).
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

- **Selection Commit defaults & Clear/Reset/Cancel (ADR-0005)**: single-date selection defaults to `"immediate"` across all three **Surfaces** (1-tap commit and close). Opt into `"staged"` (scalar or per-**Surface** map) to hold edits in a **Staged Draft** with `ResponsiveDatePickerFooter` (`Apply`, `Clear`, `Reset`, `Cancel`) and `dismissPolicy` (`"discard" | "commit" | "prevent"`). **Clear** disables when `required` or empty (`canClear`); **Reset** restores `resetValue ?? defaultValue ?? undefined` in both `"immediate"` and `"staged"` modes without closing (announcing the restored `resetValue` once via `getSelectionAnnouncement`); **Cancel** discards the **Staged Draft** back to `committedValue` and closes (and `actions.discard()` discards without closing). Calling `details.cancel()` inside consumer `onOpenChange` vetoes both uncontrolled `open` updates and **Staged Draft** discard/commit.
- **Adaptive calendar geometry**: `numberOfMonths` defaults to `1` across all **Surfaces** (configurable as a number or per-**Surface** map). On **Drawer** and **Sheet**, `CalendarAdapter` standardizes uniform `44 px` mobile calendar cells (`aspect-auto h-(--cell-size) min-h-11`, keeping `>= 44 px` height even when `showWeekNumber` clamps `--cell-size` to `40 px` across 8 columns at `360 px` and branching left selection border-radius on `showWeekNumber ? :nth-child(2) : :first-child`) while preserving `aspect-square` cells on **Native Surface** `Popover`. `fixedWeeks` enables automatically on adapted surfaces, `bg-transparent` inherits the surface background, and `captionLayout="dropdown"` keeps native `<select>` controls at `16 px` (`any-pointer-coarse:text-base`) with `data-base-ui-swipe-ignore`.
- **Composable adaptive presets**: `ResponsiveDatePickerPresets` (`layout="auto"`, `popoverPlacement="side" | "bottom"`) adapts from a sidebar or bottom bar on `"popover"` to a horizontal `data-base-ui-swipe-ignore="x"` rail on vertical **Drawers** and `flex-wrap` chips on lateral **Drawers** and **Sheets**. `ResponsiveDatePickerPreset` evaluates `value: Date | ((today: Date) => Date)` lazily in the active `timeZone` with pure `aria-current` / `data-active` state.
- **Lifted `month`, root `defaultMonth`, & touch-safe focus**: `month` and `defaultMonth` are owned solely by `ResponsiveDatePicker` (omitted from `ResponsiveDatePickerCalendar`) so month navigation survives live **Surface** swaps and jumps automatically when selecting a preset. `createTouchSafeInitialFocus` focuses the popup on `touch` and focuses `[data-slot="calendar"] button[tabindex="0"]` on keyboard/mouse open.
- **Zero-bundle `Intl` formatting & BCP 47 `locale`**: `ResponsiveDatePickerValue` formats dates with cached `Intl.DateTimeFormat` keyed by `locale` and IANA `timeZone`, with full `format` and `children` render overrides and optional `getSelectionAnnouncement` for `aria-live="polite"` announcements. `locale` accepts either a BCP 47 language tag string (forwarded to `Intl` formatters with safe malformed-locale fallback) or a `react-day-picker` `Partial<Locale>` translation object (forwarded to both `CalendarAdapter` and `Intl` formatters).
- **Native `<form>` integration & root control props**: supports opt-in `name`, `form` (strict HTML D1 semantics: omitted associates with ancestor `<form>`, `""` dissociates DOM controls and reset listeners, `"id"` targets that form), `formValueFormat` (`"iso-date"` in the active `timeZone` by default, `"iso-utc"`, or `(value, { timeZone }) => string`), and `inputRef`, alongside symmetric `<form>` reset, HTML5 `required` focus delegation to the trigger, and root `id` (`<label htmlFor>`), `triggerId`, `defaultTriggerId`, `disabled`, `readOnly`, `aria-invalid`, and `closeOnCommit`.
- **Public hook (`useDatePicker`)**: exports `useDatePicker()` returning `{ state, actions, meta }` for inspecting state (`value`, `committedValue`, `open`, `month`, `surface`, `edge`, `mode`, `isDirty`, `isEmpty`, `canCommit`, `canClear`, `canReset`, `disabled`, `readOnly`, `required`, `invalid`) and driving selection, month, commit, clear, reset, discard, cancel, and overlay open actions.

## Composable Parts

Exports 16 composable parts plus `useDatePicker`: `ResponsiveDatePicker`, `ResponsiveDatePickerTrigger`, `ResponsiveDatePickerValue`, `ResponsiveDatePickerContent`, `ResponsiveDatePickerHeader`, `ResponsiveDatePickerTitle`, `ResponsiveDatePickerDescription`, `ResponsiveDatePickerClose`, `ResponsiveDatePickerPresets`, `ResponsiveDatePickerPreset`, `ResponsiveDatePickerCalendar`, `ResponsiveDatePickerFooter`, `ResponsiveDatePickerApply`, `ResponsiveDatePickerClear`, `ResponsiveDatePickerReset`, `ResponsiveDatePickerCancel`, `useDatePicker`.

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

When resolved to `"drawer"`, `ResponsiveDatePicker` inherits Tier 1 `ResponsivePopover`'s unconditional 4-edge `<Drawer.VirtualKeyboardProvider>` shell while the outer overlay shell automatically neutralizes its bottom inset via CSS `:has([data-responsive-picker-frame])` so `ResponsivePickerFrame`'s 3-zone layout (pinned header, scrollable calendar/preset body, and sticky footer) is the sole owner of `max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` clearance on `edge === "bottom"`. On **Sheet**, it enforces `max-h-dvh overflow-hidden` and single `env(safe-area-inset-bottom, 0px)` clearance via `ResponsivePickerFrame`.

## Inherited Host Primitive Boundaries

- **Zero-fork stock `Calendar` workarounds (`CalendarAdapter`)**: wraps unmodified host primitive `@/components/ui/calendar` through the shared props-driven `CalendarAdapter` (`calendar-adapter`) and acyclic `calendar-date-helpers`, neutralizing upstream `react-day-picker` v10 stock `Calendar` defects via module-level hoisted `components` overrides (`STABLE_CALENDAR_COMPONENTS` forwarding `ref` via `useMergedRefs`, eliminating inline `components` DOM remounts, and composing `nav: "pointer-events-none"` + `button_previous`/`button_next: "pointer-events-auto"` so `captionLayout="dropdown"` stays clickable under `navLayout="after"`). Preserves `react-day-picker` v10's built-in `"Today"`/`"selected"` day-button announcements, locale translations, and explicit consumer `labels` unmodified while formatting `"PPPP"` with cardinal `Intl.DateTimeFormat` so day buttons satisfy WCAG 2.5.3 Label in Name, and re-zones uncontrolled/preset months and dropdown `defaultEndMonth` bounds safely via `normalizeTimeZone` and `isValidDate`.
- **Strict `react-day-picker` v10 types**: supports v10 props (`startMonth`, `endMonth`, `hidden`, `autoFocus`, `formatters`, `labels`, v10 `classNames`); omits `defaultMonth` from `ResponsiveDatePickerCalendar` (owned solely by `ResponsiveDatePicker`); removed v8/v9 props are excluded.
- **Unmodified host primitives**: wraps host `@/components/ui/calendar`, `@/components/ui/popover`, `@/components/ui/drawer`, `@/components/ui/sheet`, and `@/components/ui/button` untouched.
