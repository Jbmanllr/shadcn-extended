# ResponsiveCommand

Standalone embedded command list built directly on `@base-ui/react/autocomplete` per **ADR-0007** — with zero `cmdk`, zero `@radix-ui/*`, zero overlay/dialog/responsive-engine dependencies, zero `selection-commit` dependency, lossless `virtualized` `items` support, and zero host `command.tsx` collision.

For a 3-way `⌘K` modal command palette (`"dialog" | "drawer" | "sheet"`) with deduplicated global keyboard shortcuts and in-place nested sub-pages, see [`ResponsiveCommandDialog`](./responsive-command-dialog.md).

## Prerequisites & ADR-0007 Exception

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- **Explicit ADR-0007 exception to host primitive wrapping**: stock `shadcn/ui` `command.tsx` wraps `cmdk` (which pulls four non-tree-shakable `@radix-ui/*` packages, mutates DOM order via `appendChild()`, breaks virtualization, and triggers `axe` `aria-required-children` errors). `ResponsiveCommand` keeps the `responsive-command` filename (`@ui/responsive-command.tsx` and `@ui/responsive-command-core.tsx`) so it never overwrites a pre-existing host `@/components/ui/command.tsx` file, building directly on `@base-ui/react/autocomplete` (`<Autocomplete.Root inline open autoHighlight>`) and unmodified host `input-group`, `kbd`, and `separator`.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-command
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-command-demo
```

## Usage

Mount `<ResponsiveCommand>` directly inside sidebars, cards, or `<ResponsiveFilters>` panels without nested focus traps or overlay bundle overhead:

```tsx
import { useState } from "react"
import { CalendarIcon, SettingsIcon } from "lucide-react"

import {
  ResponsiveCommand,
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
} from "@/components/ui/responsive-command"

export function Example() {
  const [lastCommand, setLastCommand] = useState("None")

  return (
    <ResponsiveCommand>
      <ResponsiveCommandInput placeholder="Filter inline commands..." />
      <ResponsiveCommandList>
        <ResponsiveCommandGroup heading="Quick Actions">
          <ResponsiveCommandItem
            value="calendar"
            keywords={["schedule", "date"]}
            onSelect={() => setLastCommand("Calendar")}
          >
            <CalendarIcon />
            <span>Calendar</span>
            <ResponsiveCommandShortcut>⌘C</ResponsiveCommandShortcut>
          </ResponsiveCommandItem>
          <ResponsiveCommandSeparator />
          <ResponsiveCommandItem
            value="settings"
            keywords={["preferences", "account"]}
            onSelect={() => setLastCommand("Settings")}
          >
            <SettingsIcon />
            <span>Settings</span>
            <ResponsiveCommandShortcut>⌘,</ResponsiveCommandShortcut>
          </ResponsiveCommandItem>
        </ResponsiveCommandGroup>
      </ResponsiveCommandList>
      <ResponsiveCommandEmpty>No results found.</ResponsiveCommandEmpty>
      <ResponsiveCommandFooter>
        <span>↑↓ Navigate</span>
        <span>↵ Select</span>
      </ResponsiveCommandFooter>
    </ResponsiveCommand>
  )
}
```

### Virtualized & Generic `items` Mode

Pass `items` (and optionally `filteredItems` and `itemToStringValue`) when setting `virtualized={true}` so Base UI registers indices for full keyboard navigation without triggering a `ResizeObserver` `0px` empty-list deadlock:

```tsx
<ResponsiveCommand<ActionItem>
  virtualized
  items={actions}
  itemToStringValue={(item) => item.label}
>
  <ResponsiveCommandInput placeholder="Filter actions..." />
  <ResponsiveCommandList>
    <ResponsiveCommandCollection>
      {(item, index) => (
        <ResponsiveCommandItem key={item.id} value={item} index={index}>
          {item.label}
        </ResponsiveCommandItem>
      )}
    </ResponsiveCommandCollection>
  </ResponsiveCommandList>
  <ResponsiveCommandEmpty>No actions found.</ResponsiveCommandEmpty>
</ResponsiveCommand>
```

## Filtering, Accessibility & Keyboard Behavior

- **Zero-DOM-mutation declarative filtering**: an internal `useSyncExternalStore` visibility registry registers items and groups in the commit phase and hides empty groups via `hidden` (zero DOM mutation, zero `useEffect`). Default filtering uses accent- and punctuation-insensitive `Intl.Collator` (`Autocomplete.useFilter`) across `value` and `keywords`, with custom `filter`, `shouldFilter={false}`, and `virtualized` escape hatches.
- **Cancelable `onValueChange` & `item-press` guard**: `onValueChange` ignores `eventDetails.reason === "item-press"` so activating a command never overwrites the search query, and runs before mutating uncontrolled search so `eventDetails.cancel()` vetoes cleanly.
- **Base UI & `axe-core` hygiene**: `ResponsiveCommandEmpty` and indeterminate `ResponsiveCommandLoading` render Base UI `<Autocomplete.Status>` outside `ResponsiveCommandList` (`role="listbox"`), and `ResponsiveCommandSeparator` composes stock `<Separator role="presentation" aria-hidden="true" />` so `role="listbox"` stays free of `aria-required-children` violations.
- **Touch & hover ergonomics**: `ResponsiveCommandInput` marks `data-base-ui-swipe-ignore` and enforces `16px` (`text-base`) on coarse pointers to prevent iOS Safari focus auto-zoom. `ResponsiveCommandShortcut` and `ResponsiveCommandFooter` hide via `[@media(any-hover:none)]:hidden`. Standalone `ResponsiveCommand` defaults `highlightItemOnHover` to `true` (pass `highlightItemOnHover={false}` to disable explicitly; `ResponsiveCommandDialog` derives `!isCoarse` automatically from `useInputCapability`).

## Composable Parts & Hooks

- **Embedded core**: `ResponsiveCommand`, `ResponsiveCommandInput`, `ResponsiveCommandList`, `ResponsiveCommandCollection`, `ResponsiveCommandEmpty`, `ResponsiveCommandLoading`, `ResponsiveCommandGroup`, `ResponsiveCommandItem` (`closeOnSelect`, defaults to `true` inside `ResponsiveCommandDialog` and `false` standalone), `ResponsiveCommandSeparator`, `ResponsiveCommandShortcut`, `ResponsiveCommandFooter`.
- **Hooks**: `useResponsiveCommand`, `useCommandFilteredItems`, `useCommandSearch`.
- **Overlay composition bridge**: `ResponsiveCommandBody` (consumed by `responsive-command-dialog`).

## Capability Isolation & Host Boundaries

- **Zero overlay or responsive-engine overhead**: `responsive-command` depends only on host `input-group`, `kbd`, `separator` and pure/tiny runtime leaves (`picker-value-utils`, `react-utils`, `runtime-primitives`). It never pulls `responsive-dialog`, `responsive-overlay`, `responsive-picker-frame`, `responsive-engine`, `use-input-capability`, `keyboard-shortcut-store`, `selection-commit`, `breadcrumb`, `button`, `dialog`, `drawer`, `sheet`, `cmdk`, `@radix-ui/*`, or host `command`.
- **Coexists with pre-existing host `command.tsx`**: consumers with an existing `@/components/ui/command.tsx` file experience zero overwrites and zero filename collisions.
- **Fixed `"immediate"` Selection Commit**: zero `selection-commit` bundle overhead.
