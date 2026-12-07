# ResponsiveDropdownMenu

3-way responsive dropdown menu adapting across **DropdownMenu** (**Native Surface**), **Action Sheet** **Drawer**, and **Action Sheet** **Sheet** by **Breakpoint**, with full 15-part drop-in parity, opt-in Action Sheet helpers, and zero-`motion/react` nested submenu navigation.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`dropdown-menu`, `drawer`, `sheet`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-dropdown-menu
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-dropdown-menu-demo
```

## Usage

```tsx
import { Button } from "@/components/ui/button"
import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuCheckboxItem,
  ResponsiveDropdownMenuClose,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuFooter,
  ResponsiveDropdownMenuGroup,
  ResponsiveDropdownMenuHeader,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuLabel,
  ResponsiveDropdownMenuSeparator,
  ResponsiveDropdownMenuShortcut,
  ResponsiveDropdownMenuSub,
  ResponsiveDropdownMenuSubContent,
  ResponsiveDropdownMenuSubTrigger,
  ResponsiveDropdownMenuTitle,
  ResponsiveDropdownMenuTrigger,
} from "@/components/ui/responsive-dropdown-menu"

export function Example() {
  return (
    <ResponsiveDropdownMenu
      responsive={{ base: "drawer", sm: "sheet", lg: "dropdown" }}
    >
      <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
        Actions
      </ResponsiveDropdownMenuTrigger>
      <ResponsiveDropdownMenuContent align="start" sideOffset={6}>
        <ResponsiveDropdownMenuHeader>
          <ResponsiveDropdownMenuTitle>
            Document Actions
          </ResponsiveDropdownMenuTitle>
        </ResponsiveDropdownMenuHeader>
        <ResponsiveDropdownMenuGroup>
          <ResponsiveDropdownMenuLabel>Document</ResponsiveDropdownMenuLabel>
          <ResponsiveDropdownMenuItem>
            Rename
            <ResponsiveDropdownMenuShortcut>⌘R</ResponsiveDropdownMenuShortcut>
          </ResponsiveDropdownMenuItem>
          <ResponsiveDropdownMenuSub>
            <ResponsiveDropdownMenuSubTrigger>
              Share
            </ResponsiveDropdownMenuSubTrigger>
            <ResponsiveDropdownMenuSubContent>
              <ResponsiveDropdownMenuItem>Copy link</ResponsiveDropdownMenuItem>
            </ResponsiveDropdownMenuSubContent>
          </ResponsiveDropdownMenuSub>
        </ResponsiveDropdownMenuGroup>
        <ResponsiveDropdownMenuSeparator />
        <ResponsiveDropdownMenuCheckboxItem defaultChecked>
          Status bar
        </ResponsiveDropdownMenuCheckboxItem>
        <ResponsiveDropdownMenuSeparator />
        <ResponsiveDropdownMenuItem variant="destructive">
          Delete
        </ResponsiveDropdownMenuItem>
        <ResponsiveDropdownMenuFooter>
          <ResponsiveDropdownMenuClose render={<Button variant="outline" />}>
            Cancel
          </ResponsiveDropdownMenuClose>
        </ResponsiveDropdownMenuFooter>
      </ResponsiveDropdownMenuContent>
    </ResponsiveDropdownMenu>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"dropdown" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders an **Action Sheet** inside the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"dropdown"` **Native Surface** at `md` and above.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Switching **Surface** without an explicit `edge` resets to that **Surface**'s configured default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Surface, Edge Direction & Action Sheet Behavior

- **Decoupled Action Sheet layer**: adapted **Drawer** and **Sheet** **Surfaces** never mount `@base-ui/react/menu` parts (which throw outside `<Menu.Root>`). Instead, they render touch-friendly **Action Sheet** rows (`min-h-11` / `44px` hit areas), semantic hover/destructive styling, `role="menu"` / `"menuitem"` / `"menuitemcheckbox"` / `"menuitemradio"`, and `ArrowUp` / `ArrowDown` / `Home` / `End` keyboard movement alongside `Tab`.
- **`closeOnClick` parity**: matches Base UI `Menu` across all 3 **Surfaces** — `Item` defaults to `true` (dismissing the full overlay stack and returning focus to the root trigger), while `CheckboxItem` and `RadioItem` default to `false` (honoring explicit overrides).
- **Surface-native nested `Sub` navigation (zero `motion/react`)**:
  - **Drawer**: opens a React-tree-nested host `Drawer` inheriting the parent's **Edge Direction** with native Base UI stacking (`--nested-drawers`, `--stack-scale`) and a `44px` Back header.
  - **Sheet**: drills down inside the single `SheetContent` portal via `DrilldownProvider` (`responsive-drilldown`) (zero stacked backdrops), keeping inactive parent panels `hidden` so checkbox/radio state persists, intercepting `Escape` / `close-watcher` via `details.cancel()` to pop one level at a time, animating subtly via CSS `@starting-style` (`motion-reduce:transition-none`), and returning focus to the originating `SubTrigger` on Back.
  - **Live Breakpoint resize**: resets open `Sub` levels cleanly while keeping the root overlay open.
- **Shortcuts, Touch Sizing & Input Capability**: `ResponsiveDropdownMenuShortcut` hides via pure CSS `@media (any-hover: none)` (`[@media(any-hover:none)]:hidden`) on `"dropdown"` and **Sheet** (preserving shortcuts on hybrid devices like iPad + Magic Keyboard per ADR-0003) and renders `null` on **Drawer**. On `"dropdown"` **Native Surface**, interactive items (`Item`, `CheckboxItem`, `RadioItem`, `SubTrigger`) apply pure-CSS `pointer-coarse:min-h-11` (`44px`) touch targets with zero `use-input-capability` runtime dependency, and `DropdownMenuContent` / `DropdownMenuSubContent` honor `prefers-reduced-motion` via `motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none`.
- **Accessible naming**: sets default `aria-label="Menu"` on adapted **Drawer**/**Sheet** content when neither `aria-label` nor `aria-labelledby` is provided, automatically superseded whenever `ResponsiveDropdownMenuTitle` mounts.
- **Positioning, modal & detached handle**: positioning props (`align`, `alignOffset`, `side`, `sideOffset`) apply strictly on `"dropdown"`; `modal` defaults to `true` (narrowing `"trap-focus"` to `true` on `"dropdown"`); detached `createResponsiveOverlayHandle<Payload>()` guards anchored `"dropdown"` calls identically to `ResponsivePopover`.

## Composable Parts

Exports all 15 drop-in `DropdownMenu` parts plus 5 opt-in **Action Sheet** helpers:

- **Drop-in parts**: `ResponsiveDropdownMenu`, `ResponsiveDropdownMenuPortal`, `ResponsiveDropdownMenuTrigger`, `ResponsiveDropdownMenuContent`, `ResponsiveDropdownMenuGroup`, `ResponsiveDropdownMenuLabel`, `ResponsiveDropdownMenuItem` (preserves host Base UI `render`, `variant="default" | "destructive"`, `inset`, `disabled`, `closeOnClick`), `ResponsiveDropdownMenuCheckboxItem` (cancelable `onCheckedChange` `ChangeEventDetails` across all Surfaces), `ResponsiveDropdownMenuRadioGroup` (widened `Object.is` values, `render`, and cancelable `onValueChange` `ChangeEventDetails`), `ResponsiveDropdownMenuRadioItem`, `ResponsiveDropdownMenuSeparator` (`orientation` and `render`), `ResponsiveDropdownMenuShortcut`, `ResponsiveDropdownMenuSub` (cancelable `onOpenChange` `ChangeEventDetails`), `ResponsiveDropdownMenuSubTrigger`, `ResponsiveDropdownMenuSubContent` (`OffsetFunction` offsets and `render`).
- **Opt-in Action Sheet helpers**: `ResponsiveDropdownMenuHeader`, `ResponsiveDropdownMenuTitle`, `ResponsiveDropdownMenuDescription`, `ResponsiveDropdownMenuFooter`, and `ResponsiveDropdownMenuClose` all render `null` on `"dropdown"` (keeping native `role="menu"` ARIA-valid); on **Drawer** and **Sheet**, `ResponsiveDropdownMenuClose` delegates to unmodified host `DrawerClose` / `SheetClose`.

## Base UI Quick Start Peer CSS & Mobile Drawer Hygiene

Base UI recommends adding the following peer CSS rules to your application's global stylesheet for reliable iOS Safari stacking and nested Drawer transitions:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

When resolved to `"drawer"`, `ResponsiveDropdownMenu` unconditionally wraps host `<DrawerContent>` in `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** with a scrollable inner flex shell (`min-h-0 flex-1`) and CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`).

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/dropdown-menu`, `@/components/ui/drawer`, and `@/components/ui/sheet` untouched.
- **Portal behavior**: `ResponsiveDropdownMenuPortal` delegates to host `DropdownMenuPortal` on `"dropdown"` and renders children in a fragment on **Drawer** and **Sheet** because stock `DrawerContent` and `SheetContent` own their own portals and do not forward `container` or `keepMounted`.
- **Non-modal & `trap-focus` Sheet CSS `:has(~)` (ADR-0015)**: **Sheet** always renders 100% unmodified host `<SheetContent>`, stamping `data-non-modal=""` whenever `modal !== true` so `responsive-overlay`'s manifest `"css"` `:has(~)` rule hides stock `SheetOverlay` cleanly across all presets.
- **Drawer `snapPoints`**: guarded strictly to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on `"left"` | `"right"`.
