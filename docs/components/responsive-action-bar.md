# ResponsiveActionBar

Bulk-selection floating or sticky action bar encapsulating `@base-ui/react/toolbar` across a **`"bar"` Native Surface** (hoisted zero-listener default), non-modal **Drawer**, and zero-backdrop non-modal **Sheet**, paired with a responsive `Overflow` menu (**DropdownMenu** | **Action Sheet** **Drawer** | **Action Sheet** **Sheet**) and standalone zero-dependency `use-virtual-keyboard` tracking. Installs zero standalone `toolbar`, zero `responsive-dropdown-menu`, zero `use-input-capability`, zero `navbar`, zero `use-scroll-state`, zero `bar-retraction-lock-context`, and zero `use-nav-indicator`.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`button`, `badge`, `input`, `dropdown-menu`, `drawer`, `sheet`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-action-bar
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-action-bar-demo
```

## Usage

```tsx
import { ArchiveIcon, Trash2Icon } from "lucide-react"

import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarClear,
  ResponsiveActionBarContent,
  ResponsiveActionBarCount,
  ResponsiveActionBarGroup,
  ResponsiveActionBarOverflow,
  ResponsiveActionBarOverflowContent,
  ResponsiveActionBarOverflowItem,
  ResponsiveActionBarOverflowTitle,
  ResponsiveActionBarOverflowTrigger,
  ResponsiveActionBarSelection,
  ResponsiveActionBarSeparator,
  ResponsiveActionBarTitle,
} from "@/components/ui/responsive-action-bar"

export function Example({
  selectedCount,
  onClear,
}: {
  readonly selectedCount: number
  readonly onClear: () => void
}) {
  return (
    <ResponsiveActionBar
      open={selectedCount > 0}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClear()
      }}
    >
      <ResponsiveActionBarContent position="sticky" anchor="bottom">
        <ResponsiveActionBarTitle>Bulk Actions</ResponsiveActionBarTitle>
        <ResponsiveActionBarSelection>
          <ResponsiveActionBarCount>
            {selectedCount} selected
          </ResponsiveActionBarCount>
          <ResponsiveActionBarClear />
        </ResponsiveActionBarSelection>
        <ResponsiveActionBarSeparator />
        <ResponsiveActionBarGroup>
          <ResponsiveActionBarAction>
            <ArchiveIcon data-icon="inline-start" />
            Archive
          </ResponsiveActionBarAction>
          <ResponsiveActionBarAction variant="destructive">
            <Trash2Icon data-icon="inline-start" />
            Delete
          </ResponsiveActionBarAction>
          <ResponsiveActionBarOverflow>
            <ResponsiveActionBarOverflowTrigger />
            <ResponsiveActionBarOverflowContent>
              <ResponsiveActionBarOverflowTitle>
                More Actions
              </ResponsiveActionBarOverflowTitle>
              <ResponsiveActionBarOverflowItem>
                Export CSV
              </ResponsiveActionBarOverflowItem>
            </ResponsiveActionBarOverflowContent>
          </ResponsiveActionBarOverflow>
        </ResponsiveActionBarGroup>
      </ResponsiveActionBarContent>
    </ResponsiveActionBar>
  )
}
```

## The `responsive` Prop, Resolution Cascade & Overflow Adaptation

- **Root `responsive` default (hoisted zero-listener `{ base: "bar" }`)**: omitting `responsive` locks the root bar to its `"bar"` **Native Surface** across all **Breakpoints** with zero root `MediaQueryStore` listeners. Opt into non-modal **Drawer** or **Sheet** adaptation explicitly (for example `responsive="md"` or `responsive={{ base: { surface: "sheet", edge: "bottom" }, lg: "bar" }}`).
- **Non-modal canvas-safe defaults**: defaults to `modal={false}` across `"bar"`, **Drawer**, and **Sheet** so users can keep selecting table rows or canvas items while the bar is open. On **Sheet**, non-modal mode renders 100% unmodified host `SheetContent` with `data-non-modal=""` hiding stock `SheetOverlay` via CSS `:has(~)` (ADR-0015), and `showCloseButton` reserves logical inline-end clearance (`pe-12`) on `SheetHeader` when titled or on the inner toolbar when title-less so controls never overlap the corner close button in LTR or RTL layouts. On **Drawer**, `initialFocus={false}` prevents focus theft when selection appears, and `ResponsiveDrawerContentShell` owns bottom safe-area inset clearance across all four **Edge Directions** (`top`, `bottom`, `left`, `right`).
- **Responsive `Overflow` menu**: `ResponsiveActionBarOverflow` adapts independently across `"dropdown" | "drawer" | "sheet"` using Tier 1 `responsive-action-sheet` (zero `responsive-dropdown-menu` dependency) while strictly isolating portaled menu items from `@base-ui/react/toolbar`'s `CompositeList` so toolbar roving focus is never corrupted.
- **Conditional Breakpoint mounting (never CSS-hide `Toolbar.Button`s)**: Base UI's `Toolbar` roving tabindex (`ArrowLeft` / `ArrowRight`) walks mounted `Toolbar.Button` items inside its `CompositeList`. To move secondary actions into `ResponsiveActionBarOverflow` at narrow **Breakpoints**, conditionally mount or unmount `<ResponsiveActionBarAction>` by **Breakpoint** rather than hiding buttons with CSS (`hidden sm:inline-flex`), which leaves invisible focusable stops in the roving arrow sequence.
- **Cross-family composition**:
  - **Disabled action tooltips**: wrap a disabled `<ResponsiveActionBarAction disabled>` inside `<HybridTooltipTrigger>` (inverted composition) to preserve `focusableWhenDisabled`, hover/coarse tooltips, and uninterrupted toolbar arrow roving focus.
  - **Confirmation triggers**: pass `<ResponsiveActionBarAction render={<ResponsiveAlertDialogTrigger />} />` to open a locked `ResponsiveAlertDialog` directly from a toolbar slot with intact roving focus and focus restoration.

## Composable Parts

- **Bar parts**: `ResponsiveActionBar` (with localizable `announcements?: false | { opened?: string; closed?: string }`), `ResponsiveActionBarContent` (`position?: "fixed" | "sticky"`, `anchor?: "bottom" | "top"`, `render`), `ResponsiveActionBarTitle` (`render`), `ResponsiveActionBarDescription` (`render`), `ResponsiveActionBarSelection`, `ResponsiveActionBarCount`, `ResponsiveActionBarClear`, `ResponsiveActionBarGroup`, `ResponsiveActionBarAction` (`focusableWhenDisabled` enabled by default), `ResponsiveActionBarLink`, `ResponsiveActionBarInput`, `ResponsiveActionBarSeparator`.
- **Overflow parts**: `ResponsiveActionBarOverflow` (`actionsRef`, `highlightItemOnHover`, `orientation`, `closeParentOnEsc`, `onItemHighlighted`, `loopFocus`, `disabled`), `ResponsiveActionBarOverflowTrigger`, `ResponsiveActionBarOverflowContent` (`render`, `style`), `ResponsiveActionBarOverflowHeader`, `ResponsiveActionBarOverflowTitle`, `ResponsiveActionBarOverflowDescription`, `ResponsiveActionBarOverflowFooter`, `ResponsiveActionBarOverflowClose`, `ResponsiveActionBarOverflowGroup`, `ResponsiveActionBarOverflowLabel`, `ResponsiveActionBarOverflowItem`, `ResponsiveActionBarOverflowCheckboxItem`, `ResponsiveActionBarOverflowRadioGroup`, `ResponsiveActionBarOverflowRadioItem`, `ResponsiveActionBarOverflowSeparator`, `ResponsiveActionBarOverflowShortcut`, `ResponsiveActionBarOverflowSub`, `ResponsiveActionBarOverflowSubTrigger`, `ResponsiveActionBarOverflowSubContent`.

## Base UI Quick Start Peer CSS, Viewport Safe Area & Platform Notes

Include `viewport-fit=cover` in your HTML viewport meta tag so fixed bottom bars and bottom **Drawers** apply `env(safe-area-inset-bottom)` clearance on notched devices:

```html
<meta
  name="viewport"
  content="width=device-width, initial-scale=1, viewport-fit=cover"
/>
```

Base UI recommends the following peer CSS rules in your application's global stylesheet for reliable iOS 26+ Safari modal **Drawer** backdrops and portal stacking:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

- **Fixed bottom `visualViewport` tracking (`use-virtual-keyboard`)**: when `position="fixed"` and `anchor="bottom"` are active on `"bar"`, `ResponsiveActionBarContent` delegates virtual-keyboard tracking to the standalone zero-dependency `use-virtual-keyboard` hook configured with `--action-bar-keyboard-inset` (`subscribeKeyboardOpen` disabled), applying passive DOM-ref writes (`--action-bar-keyboard-inset` and `data-keyboard-open`) with pinch-zoom and orientation-change guards and zero React re-renders.
- **Shared LIFO `Escape` dismissal (`keyboard-shortcut-store`)**: on the `"bar"` **Native Surface**, `Escape` dismissal registers on the shared `keyboard-shortcut-store` queue alongside `Navbar`, unwinding open surfaces in LIFO order while yielding to editable targets and already-handled (`defaultPrevented`) overlay keydowns.
- **Base UI non-passive `touchmove` on persistent non-modal Drawers**: when opting `ResponsiveActionBar` into a persistent non-modal **Drawer**, Base UI attaches a non-passive `touchmove` listener to coordinate drag gestures against underlying scroll containers; keep touch-heavy drag regions outside the drawer popup or opt specific child drag controls out with `data-base-ui-swipe-ignore=""`.
- **Android `CloseWatcher` behavior**: on Android Chrome hardware Back while open on **Drawer** or **Sheet**, `onOpenChange` receives `reason: "close-watcher"`; `details.cancel()` cancels a single Back gesture per Chromium's `CloseWatcher` activation rules.

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/button`, `@/components/ui/badge`, `@/components/ui/input`, `@/components/ui/dropdown-menu`, `@/components/ui/drawer`, and `@/components/ui/sheet` untouched while encapsulating `@base-ui/react/toolbar` directly.
- **Capability isolation**: consumes only standalone zero-dependency `use-virtual-keyboard` for keyboard inset tracking; installs zero standalone `toolbar`, zero `responsive-dropdown-menu`, zero `use-input-capability`, zero `navbar`, zero `use-scroll-state`, zero `bar-retraction-lock-context`, and zero `use-nav-indicator`.
- **Drawer `snapPoints`**: guarded strictly to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on horizontal edges (`"left"` | `"right"`).
