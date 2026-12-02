# ResponsiveContextMenu

2-stage **Breakpoint** × **Input Capability** responsive context menu adapting across **ContextMenu** (**Native Surface**), **Action Sheet** **Drawer**, and **Action Sheet** **Sheet** (**ADR-0003** & **ADR-0006**), with zero long-press by default, universal right-click across all three **Surfaces**, an explicit CSS-first `MobileTrigger` (`⋮`), and 100% DRY reuse of Tier 1 `responsive-action-sheet`.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`context-menu`, `drawer`, `sheet`, `button`) are resolved from your project's configured `base-*` style and never overwritten. Never depends on `dropdown-menu` or `motion/react`.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-context-menu
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-context-menu-demo
```

## Usage

```tsx
import { useState } from "react"
import { CopyIcon, PencilIcon, ShareIcon, Trash2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveContextMenu,
  ResponsiveContextMenuCheckboxItem,
  ResponsiveContextMenuClose,
  ResponsiveContextMenuContent,
  ResponsiveContextMenuFooter,
  ResponsiveContextMenuGroup,
  ResponsiveContextMenuHeader,
  ResponsiveContextMenuItem,
  ResponsiveContextMenuLabel,
  ResponsiveContextMenuMobileTrigger,
  ResponsiveContextMenuSeparator,
  ResponsiveContextMenuShortcut,
  ResponsiveContextMenuSub,
  ResponsiveContextMenuSubContent,
  ResponsiveContextMenuSubTrigger,
  ResponsiveContextMenuTitle,
  ResponsiveContextMenuTrigger,
} from "@/components/ui/responsive-context-menu"

export function Example() {
  const [pinned, setPinned] = useState(true)

  return (
    <ResponsiveContextMenu
      responsive={{ base: "drawer", sm: "sheet", lg: "context-menu" }}
    >
      <ResponsiveContextMenuTrigger>
        <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
          <p className="text-sm font-medium">Invoice #2048 — Acme Corp</p>
          <ResponsiveContextMenuMobileTrigger />
        </div>
      </ResponsiveContextMenuTrigger>
      <ResponsiveContextMenuContent>
        <ResponsiveContextMenuHeader>
          <ResponsiveContextMenuTitle>
            Invoice Actions
          </ResponsiveContextMenuTitle>
        </ResponsiveContextMenuHeader>
        <ResponsiveContextMenuGroup>
          <ResponsiveContextMenuLabel>Invoice</ResponsiveContextMenuLabel>
          <ResponsiveContextMenuItem>
            <PencilIcon />
            Rename
            <ResponsiveContextMenuShortcut>⌘R</ResponsiveContextMenuShortcut>
          </ResponsiveContextMenuItem>
          <ResponsiveContextMenuSub>
            <ResponsiveContextMenuSubTrigger>
              <ShareIcon />
              Export
            </ResponsiveContextMenuSubTrigger>
            <ResponsiveContextMenuSubContent>
              <ResponsiveContextMenuItem>
                <CopyIcon />
                Copy link
              </ResponsiveContextMenuItem>
            </ResponsiveContextMenuSubContent>
          </ResponsiveContextMenuSub>
        </ResponsiveContextMenuGroup>
        <ResponsiveContextMenuSeparator />
        <ResponsiveContextMenuCheckboxItem
          checked={pinned}
          onCheckedChange={setPinned}
        >
          Pin to top
        </ResponsiveContextMenuCheckboxItem>
        <ResponsiveContextMenuSeparator />
        <ResponsiveContextMenuItem variant="destructive">
          <Trash2Icon />
          Delete
        </ResponsiveContextMenuItem>
        <ResponsiveContextMenuFooter>
          <ResponsiveContextMenuClose render={<Button variant="outline" />}>
            Cancel
          </ResponsiveContextMenuClose>
        </ResponsiveContextMenuFooter>
      </ResponsiveContextMenuContent>
    </ResponsiveContextMenu>
  )
}
```

## The `responsive` Prop, `coarseSurface` & Resolution Cascade

`ResponsiveContextMenu` resolves its active **Surface** via a two-stage pipeline (**ADR-0003**):

1. **Stage 1 (`responsive`)**: accepts a **Breakpoint** shorthand or per-**Breakpoint** discriminated map over `"context-menu" | "drawer" | "sheet"`. Omitting `responsive` inherits `responsiveConfig.defaultResponsive` (`"md"`). Mobile-first ascending **Resolution Cascade** applies at `>= breakpoint`, falling back to the **Default Fallback Surface** (**Drawer** at `"bottom"`) below the lowest configured tier, without bleeding **Edge Direction** across **Surfaces**.
2. **Stage 2 (`coarseSurface`)**: defaults to `"drawer"` (`SurfaceEntry<"context-menu" | "drawer" | "sheet">`). When Stage 1 resolves to `"context-menu"` and `useInputCapability() === "coarse"` (for example, a wide coarse-touch tablet), Stage 2 escalates to `coarseSurface`. Stage 2 never downgrades a Stage 1 **Drawer** or **Sheet**.

## Zero Long-Press, Universal Right-Click & `MobileTrigger`

- **Zero long-press by default**: `@base-ui/react/context-menu` attaches a `500ms` touch long-press timer and `select-none` by default, which conflicts with native mobile text selection. On `"context-menu"`, `ResponsiveContextMenuTrigger` calls `e.preventBaseUIHandler()` on `onTouchStart` and restores `select-auto` so users can select text and scroll freely (zero `enableLongPress` boolean prop).
- **Universal right-click**: right-clicking `ResponsiveContextMenuTrigger` opens the cursor-anchored popup on `"context-menu"` and opens the **Action Sheet** on **Drawer** and **Sheet**.
- **CSS-first `ResponsiveContextMenuMobileTrigger` (`⋮`)**: renders a `>= 44×44px` (`size-11`) discoverable trigger (`aria-label="Open menu"`, customizable via `render` / `children`) with `visibility?: "auto" | "always" | "coarse"` (default `"auto"`, using CSS-first `hidden any-pointer-coarse:inline-flex` alongside adapted-**Surface** visibility for zero SSR hydration flash).
- **Non-remounting fallback Action Sheet portal**: clicking `MobileTrigger` on a hybrid touch laptop while on `"context-menu"` (or opening programmatically without pointer coordinates) keeps `<ContextMenu>` mounted (zero remounting of `Trigger` children), opens the fallback **Action Sheet** portal instead of anchoring at `(0, 0)`, and restores `finalFocus` to `MobileTrigger`.
- **100% DRY `responsive-action-sheet` reuse (ADR-0006)**: adapted items, checkboxes, radio groups, `closeOnClick` parity, nested Base UI **Drawer** stacking, and single-portal **Sheet** drill-down delegate directly to Tier 1 `responsive-action-sheet`. `ResponsiveContextMenuShortcut` hides via `[@media(any-hover:none)]:hidden` on `"context-menu"` and **Sheet** and renders `null` on **Drawer**.

## Composable Parts

Exports all 15 official `ContextMenu` parts (`ResponsiveContextMenu` including `closeParentOnEsc` forwarding on `"context-menu"`, `ResponsiveContextMenuPortal`, `ResponsiveContextMenuTrigger`, `ResponsiveContextMenuContent`, `ResponsiveContextMenuGroup`, `ResponsiveContextMenuLabel`, `ResponsiveContextMenuItem`, `ResponsiveContextMenuCheckboxItem`, `ResponsiveContextMenuRadioGroup`, `ResponsiveContextMenuRadioItem`, `ResponsiveContextMenuSeparator`, `ResponsiveContextMenuShortcut`, `ResponsiveContextMenuSub`, `ResponsiveContextMenuSubTrigger`, `ResponsiveContextMenuSubContent` — deriving host prop contracts including `render`, `orientation`, `OffsetFunction`, widened `Object.is` radio values, and homogeneous cancelable `ChangeEventDetails`), plus `ResponsiveContextMenuMobileTrigger` and 5 opt-in **Action Sheet** helpers (`ResponsiveContextMenuHeader`, `ResponsiveContextMenuTitle`, `ResponsiveContextMenuDescription`, `ResponsiveContextMenuFooter`, `ResponsiveContextMenuClose` — all rendering `null` inside native `"context-menu"` and delegating `Close` to host `DrawerClose` / `SheetClose` on adapted **Drawer**/**Sheet** and the `MobileTrigger` fallback portal).

## Base UI Quick Start Peer CSS & Mobile Drawer Hygiene

Base UI recommends adding the following peer CSS rules in your application's global stylesheet for reliable iOS Safari stacking and nested Drawer transitions:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

When resolved to `"drawer"`, `ResponsiveContextMenu` unconditionally wraps host `<DrawerContent>` in `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** with CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`).

## Capability Isolation & Inherited Host Primitive Boundaries

- **Strict capability isolation**: `responsive-context-menu` depends on host primitive `context-menu`, `drawer`, `sheet`, and `button` plus Tier 1 `responsive-overlay`, `use-input-capability`, and `responsive-action-sheet` — it never pulls `dropdown-menu`, `selection-commit`, or `motion/react`.
- **Unmodified host wrapping**: wraps your project's host `@/components/ui/context-menu`, `@/components/ui/drawer`, `@/components/ui/sheet`, and `@/components/ui/button` untouched.
- **Detached handles omitted**: context menus anchor to pointer coordinates or `MobileTrigger` rather than detached handles; `modal` defaults to `true` (narrowing `"trap-focus"` to `true` on `"context-menu"`).
