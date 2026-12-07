# HybridTooltip & HybridActionTooltip

Strict **Input Capability** **Hybrid Component** separating dedicated infotips (`HybridTooltip`) from action buttons and `<a href>` links (`HybridActionTooltip`). Adapts strictly between **Tooltip** (**Native Surface**) on fine hover pointers and a compact stock dual-modality **Popover** (`openOnHover`, `<PopoverContent className={cn("w-fit max-w-xs", className)}>`, no forked arrow) on coarse pointers—with zero **Drawer**, **Sheet**, **Breakpoint** engine, or shared overlay runtime dependencies.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`tooltip`, `popover`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/hybrid-tooltip
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/hybrid-tooltip-demo
```

## Usage

```tsx
import { ArchiveIcon, InfoIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  HybridActionTooltip,
  HybridTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"

export function Example() {
  return (
    <HybridTooltipProvider delay={200} closeDelay={0}>
      {/* Dedicated infotip: adapts by Input Capability */}
      <HybridTooltip>
        <HybridTooltipTrigger
          render={
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Billing cycle details"
            />
          }
        >
          <InfoIcon />
        </HybridTooltipTrigger>
        <HybridTooltipContent>
          Invoices renew on the first day of each billing period.
        </HybridTooltipContent>
      </HybridTooltip>

      {/* Action button: stays on Tooltip so coarse taps invoke onClick directly */}
      <HybridActionTooltip>
        <HybridTooltipTrigger render={<Button variant="outline" size="sm" />}>
          <ArchiveIcon data-icon="inline-start" />
          Archive
        </HybridTooltipTrigger>
        <HybridTooltipContent>
          Move selected items to the archive
        </HybridTooltipContent>
      </HybridActionTooltip>
    </HybridTooltipProvider>
  )
}
```

## Explicit Root Separation (`HybridTooltip` vs `HybridActionTooltip`)

`HybridTooltip` and `HybridActionTooltip` are intentionally separate roots so tap behavior is explicit and safe on touch devices:

- **`HybridTooltip` (dedicated infotips, e.g. `ⓘ` buttons)**:
  - Calls `useInputCapability()` so `surface="auto"` (default) resolves dynamically (`fine` → `"tooltip"` **Native Surface**; `coarse` → compact stock `"popover"` with `openOnHover` so hybrid devices such as iPad + Magic Keyboard or touch laptops still hover cleanly while finger taps toggle the tooltip).
  - `surface="popover"`: forces the compact stock dual-modality `"popover"` **Surface** across all pointers.
  - `surface="tooltip"`: locks the infotip root to `"tooltip"` **Native Surface** across all pointers (use `HybridActionTooltip` when you want zero `MediaQueryStore` listeners).
- **`HybridActionTooltip` (action buttons and `<a href>` links)**:
  - Statically locked to `"tooltip"` **Native Surface** with zero `MediaQueryStore` listeners.
  - Coarse touch taps execute the button's `onClick` or follow `<a href>` immediately without double-tap traps, dual-fire mutations, or `aria-haspopup="dialog"` pollution.
  - For disabled toolbar actions (such as `<ResponsiveActionBarAction disabled>`), wrap the disabled button inside `<HybridTooltipTrigger>` using the inverted composition pattern so keyboard focus (`focusableWhenDisabled`), hover, and coarse touch semantics stay intact without corrupting toolbar roving focus.

## Surface & Accessibility Behavior

- **Strict Hybrid Component boundary**: `hybrid-tooltip` never escalates to a **Drawer** or **Sheet** and installs zero `drawer`, `sheet`, `responsive-engine`, `use-responsive-surface`, or `responsive-overlay` dependencies.
- **DOM attributes**: `HybridTooltipContent` preserves host `data-slot` attributes while stamping `data-surface="tooltip" | "popover"`.
- **Compact stock Popover styling**: on `"popover"`, `HybridTooltipContent` renders unmodified host `<PopoverContent className={cn("w-fit max-w-xs", className)}>` with no forked arrow or duplicated `TooltipContent` visual tokens, inheriting the host project's `base-*` preset cleanly.
- **Focus & modal defaults**: adapted `"popover"` renders non-modal (`modal={false}`) using unmodified host `PopoverContent` (inheriting Base UI's default non-modal popover focus behavior without forcing `initialFocus={false}`), so `openOnHover` previews without trapping the page and tapping/clicking toggles the non-modal popup cleanly.
- **SSR safety**: `useInputCapability()` defaults to `ssrInputCapability: "fine"` (overridable per subtree via `<ResponsiveProvider inputCapability="coarse" />`), hydrating cleanly with zero hydration mismatches.

## Composable Parts & Key Props

Exports 6 composable parts:

- `HybridTooltipProvider` — wraps Base UI `Tooltip.Provider` for shared warmup `delay`, `closeDelay`, and `timeout` across sibling `HybridTooltip` and `HybridActionTooltip` instances.
- `HybridTooltip` — infotip root accepting `surface?: "auto" | "tooltip" | "popover"` (default `"auto"`), `open`, `defaultOpen`, `onOpenChange`, `onOpenChangeComplete`, `actionsRef`, `disableHoverablePopup`, `trackCursorAxis`, and `disabled` (`delay` and `closeDelay` are configured on `HybridTooltipProvider` or `HybridTooltipTrigger`).
- `HybridActionTooltip` — statically locked `"tooltip"` root for action buttons and `<a href>` links; omits `surface` so it cannot accidentally hijack taps into a **Popover**, and supports typed detached `Tooltip.Handle<Payload>` handles.
- `HybridTooltipTrigger` — inline trigger for `HybridTooltip` and `HybridActionTooltip`; preserves Base UI `render` and `nativeButton` (`nativeButton={false}` when rendering an `<a href>` link) and accepts `delay` and `closeDelay` (rejects `handle` and `payload` at compile time so detached tooltip handles cannot silently drop on `"popover"`).
- `HybridActionTooltipTrigger` — tooltip-only trigger typed over `Tooltip.Trigger.Props<Payload>` strictly for `HybridActionTooltip` and detached `Tooltip.Handle<Payload>` usage; emits a dev warning if nested inside `HybridTooltip`.
- `HybridTooltipContent` — accepts `side`, `sideOffset`, `align`, `alignOffset`, and `className`.

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/tooltip` and `@/components/ui/popover` files untouched, inheriting every `shadcn/create` `base-*` visual preset automatically.
- **No forked arrow**: relies strictly on unmodified host `<PopoverContent className={cn("w-fit max-w-xs", className)}>` with zero runtime `@base-ui/react/popover` sub-part imports.
- **Base UI Quick Start peer CSS**: Base UI recommends `body { position: relative; }` and `.root { isolation: isolate; }` in your app's global CSS for reliable portal stacking across browsers.
