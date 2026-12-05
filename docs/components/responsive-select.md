# ResponsiveSelect

Dual-engine single-root responsive select (**ADR-0008**) adapting across **Select** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint** — built for long lists (`>= 6` options) or rich rows (icon, avatar, subtitle, badge) without search, with stateless `ResponsiveSelectValue` resolution and full HTML `<form>` parity.

## When to Use & Usage Guardrails

- **Use `ResponsiveSelect`** for long option lists (`>= 6` options) or rich multi-line option rows (icon/avatar + title + subtitle/badge) where search is not required.
- **Do NOT use `ResponsiveSelect` for short 2–4 plain-text selects**: adapting 2–4 plain-text options into a **Drawer** or **Sheet** adds unnecessary friction. Use `NativeSelect`, `ToggleGroup`, or stock `Select` instead.
- **Route searchable lists or `> 30–50`-item lists to `ResponsiveCombobox`**: once users need filtering or scan more than `30–50` items, switch to [ResponsiveCombobox](./responsive-combobox.md).

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`select`, `drawer`, `sheet`, `button`, `separator`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-select
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-select-demo
```

## Usage

```tsx
import { GlobeIcon, ShieldCheckIcon } from "lucide-react"

import {
  ResponsiveSelect,
  ResponsiveSelectContent,
  ResponsiveSelectDescription,
  ResponsiveSelectGroup,
  ResponsiveSelectHeader,
  ResponsiveSelectItem,
  ResponsiveSelectItemContent,
  ResponsiveSelectItemDescription,
  ResponsiveSelectItemMedia,
  ResponsiveSelectItemTitle,
  ResponsiveSelectLabel,
  ResponsiveSelectTitle,
  ResponsiveSelectTrigger,
  ResponsiveSelectValue,
} from "@/components/ui/responsive-select"

const REGIONS = [
  {
    value: "us-east-1",
    label: "US East (N. Virginia)",
    subtitle: "East Coast cluster",
  },
  {
    value: "us-west-2",
    label: "US West (Oregon)",
    subtitle: "Pacific Northwest cluster",
  },
  {
    value: "ca-central-1",
    label: "Canada (Montreal)",
    subtitle: "Canadian residency",
  },
  {
    value: "eu-west-1",
    label: "EU West (Dublin)",
    subtitle: "GDPR multi-AZ region",
  },
  {
    value: "eu-central-1",
    label: "EU Central (Frankfurt)",
    subtitle: "Central Europe hub",
  },
  {
    value: "ap-northeast-1",
    label: "Asia Pacific (Tokyo)",
    subtitle: "East Asia edge",
  },
] as const

export function Example() {
  return (
    <ResponsiveSelect
      name="primary_region"
      required
      items={REGIONS}
      defaultValue="eu-west-1"
      responsive={{ base: "drawer", sm: "sheet", lg: "select" }}
    >
      <ResponsiveSelectTrigger className="w-full">
        <ResponsiveSelectValue placeholder="Choose a region" />
      </ResponsiveSelectTrigger>
      <ResponsiveSelectContent>
        <ResponsiveSelectHeader>
          <ResponsiveSelectTitle>Primary region</ResponsiveSelectTitle>
          <ResponsiveSelectDescription>
            Select the primary cluster for write workloads.
          </ResponsiveSelectDescription>
        </ResponsiveSelectHeader>
        <ResponsiveSelectGroup>
          <ResponsiveSelectLabel>Regions</ResponsiveSelectLabel>
          {REGIONS.map((region) => (
            <ResponsiveSelectItem
              key={region.value}
              value={region.value}
              label={region.label}
            >
              <ResponsiveSelectItemMedia>
                {region.value.startsWith("eu-") ? (
                  <ShieldCheckIcon />
                ) : (
                  <GlobeIcon />
                )}
              </ResponsiveSelectItemMedia>
              <ResponsiveSelectItemContent>
                <ResponsiveSelectItemTitle>
                  {region.label}
                </ResponsiveSelectItemTitle>
                <ResponsiveSelectItemDescription>
                  {region.subtitle}
                </ResponsiveSelectItemDescription>
              </ResponsiveSelectItemContent>
            </ResponsiveSelectItem>
          ))}
        </ResponsiveSelectGroup>
      </ResponsiveSelectContent>
    </ResponsiveSelect>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"select" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"select"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Dual-Engine Architecture, Stateless Value & Form Parity (ADR-0008)

- **Never mounts `@base-ui/react/select` inside Drawer/Sheet**: `@base-ui/react/select` has no `inline` mode and requires `<Select.Positioner>`. On `"select"`, `ResponsiveSelect` delegates to unmodified host `Select` (scoping `align`, `side`, and `alignItemWithTrigger` to `"select"`). On `"drawer"` and `"sheet"`, it renders a dedicated WAI-ARIA listbox (`role="listbox"` / `role="option"`) inside `ResponsivePickerFrame` with roving `tabIndex` (allowing `Tab` to reach `ResponsiveSelectFooter`), `Arrow` / `Home` / `End` / `PageUp` / `PageDown` skipping disabled options, `Enter` / `Space`, 500 ms typeahead on option `label`, `createTouchSafeInitialFocus`, and `finalFocus` restoration to `ResponsiveSelectTrigger`.
- **Stateless `ResponsiveSelectValue` (`O(1)` / `O(N)` / `O(K)` complexity)**: resolves closed and SSR labels deterministically via `resolveSelectValueLabel` with zero DOM registration and zero `keepMounted`, mirroring Base UI's 7-tier precedence (`children` render function → static `children` → `placeholder` unless `{ value: null }` exists in `items` → `itemToStringLabel` → `value.label` → `Map`-indexed `items` / `Record` lookup → serialized value) and always reading `committedValue` so uncommitted **Staged Draft** changes never flicker in the trigger. Lookup is `O(1)` per single value with a `Record` or memoized `itemsIndex` (`O(N)` once when `items` is an `N`-item array), `O(K)` for `K` selected values in `multiple` mode, and `O(N)` linear scan per unmatched value when a custom `isItemEqualToValue` predicate is supplied.
- **Committed-value HTML `<form>` & `<Field>` parity**: across adapted **Drawer**/**Sheet** **Surfaces** and whenever `commitMode` resolves to `"staged"` on `"select"`, `ResponsiveSelect` serializes strictly from `committedValue` (never leaking an uncommitted **Staged Draft** before Apply and silencing host `<Select>` with `form=""` so `<Field.Root name>` never produces duplicate inputs), enforces strict HTML `form` attribute precedence (`form=""` or a missing ID dissociates cleanly rather than falling back to an enclosing `<form>`), forwards `aria-required`/`data-required` onto `ResponsiveSelectTrigger`, redirects `required` `onInvalid`/`onFocus` to `ResponsiveSelectTrigger`, and respects React-delegated `<form onReset={(e) => e.preventDefault()}>` before restoring `defaultValue`.
- **Selection Commit defaults, `resetValue`, & `onValueChange(value)` trade-off (ADR-0005 / ADR-0008)**: single-select defaults to `"immediate"` across all 3 **Surfaces** (1-tap commit and close); `multiple` defaults to `{ native: "immediate", drawer: "staged", sheet: "staged" }`. Opting into `commitMode="staged"` on `"select"` cancels `item-press` closure until `Apply`. `ResponsiveSelectClear` empties selection when `canClear` is true; `ResponsiveSelectReset` restores `resetValue ?? defaultValue ?? emptyValue` in both `"immediate"` and `"staged"` modes without closing whenever `canReset` is true; `ResponsiveSelectCancel` discards the **Staged Draft** and closes (while `actions.discard()` discards without closing). `onValueChange(value)` intentionally passes only the committed `value` (without Base UI's `Select.Root.ChangeEventDetails` second argument) because staged commits occur via `ResponsiveSelectApply` and adapted selections run on the dedicated WAI-ARIA listbox rather than `Select.Root`.
- **Cross-Surface `render` contracts**: `ResponsiveSelectTrigger` narrows its `render` callback state to `{ open, disabled }` across `"select"`, **Drawer**, and **Sheet**, and `ResponsiveSelectContent` forwards `render` (typed with `{ open, transitionStatus }`) across all three **Surfaces**.
- **Rich rows & performance**: `ResponsiveSelectItemMedia`, `ResponsiveSelectItemContent`, `ResponsiveSelectItemTitle`, and `ResponsiveSelectItemDescription` wrap multi-line text cleanly on `"select"` and enforce `min-h-12` (`48px`) targets on **Drawer**/**Sheet**. `[content-visibility:auto]` applies only on adapted **Surfaces** so stock `"select"` `alignItemWithTrigger` stays intact.

## Composable Parts

Exports all 10 stock `Select` parts (`ResponsiveSelect`, `ResponsiveSelectTrigger`, `ResponsiveSelectValue`, `ResponsiveSelectContent`, `ResponsiveSelectGroup`, `ResponsiveSelectLabel`, `ResponsiveSelectItem`, `ResponsiveSelectSeparator`, `ResponsiveSelectScrollUpButton`, `ResponsiveSelectScrollDownButton`), adapted header parts (`ResponsiveSelectHeader`, `ResponsiveSelectTitle`, `ResponsiveSelectDescription`), rich-row slots (`ResponsiveSelectItemMedia`, `ResponsiveSelectItemContent`, `ResponsiveSelectItemTitle`, `ResponsiveSelectItemDescription`), **Selection Commit** footer parts (`ResponsiveSelectFooter`, `ResponsiveSelectApply`, `ResponsiveSelectClear`, `ResponsiveSelectReset`, `ResponsiveSelectCancel`), and public context/value helpers (`useResponsiveSelect`, `resolveSelectValueLabel`, `buildSelectItemsIndex`).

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

When resolved to `"drawer"`, `ResponsiveSelect` unconditionally wraps host `<DrawerContent>` in `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** with `ResponsivePickerFrame` scrolling and CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`). On **Sheet**, it enforces `max-h-dvh overflow-hidden` and `env(safe-area-inset-bottom, 0px)`.

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host primitive files (`@/components/ui/select`, `@/components/ui/drawer`, `@/components/ui/sheet`, `@/components/ui/button`, `@/components/ui/separator`) untouched.
- **Scroll buttons on adapted Surfaces**: `ResponsiveSelectScrollUpButton` and `ResponsiveSelectScrollDownButton` delegate to host `Select` on `"select"` and return `null` on **Drawer** and **Sheet**.
- **Accessible naming**: adapted **Drawer** and **Sheet** surfaces default to `aria-label="Select an option"`, automatically superseded when `ResponsiveSelectTitle` mounts.
