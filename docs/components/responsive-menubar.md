# ResponsiveMenubar

3-way responsive application menubar adapting across **Menubar** (`"menubar"` **Native Surface**), **Action Sheet** **Drawer**, and **Action Sheet** **Sheet** by **Breakpoint**, with full 16-export `Menubar` host prop parity, composable `ResponsiveMenubarMobileTrigger`, 5 opt-in **Action Sheet** helpers, arbitrary-depth drill-down via `responsive-action-sheet`, pure-CSS **Input Capability** ergonomics, and zero `use-input-capability` dependency.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`menubar`, `drawer`, `sheet`, `button`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-menubar
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-menubar-demo
```

## Usage

```tsx
import { Button } from "@/components/ui/button"
import {
  ResponsiveMenubar,
  ResponsiveMenubarCheckboxItem,
  ResponsiveMenubarClose,
  ResponsiveMenubarContent,
  ResponsiveMenubarFooter,
  ResponsiveMenubarHeader,
  ResponsiveMenubarItem,
  ResponsiveMenubarMenu,
  ResponsiveMenubarSeparator,
  ResponsiveMenubarShortcut,
  ResponsiveMenubarSub,
  ResponsiveMenubarSubContent,
  ResponsiveMenubarSubTrigger,
  ResponsiveMenubarTitle,
  ResponsiveMenubarTrigger,
} from "@/components/ui/responsive-menubar"

export function Example() {
  return (
    <ResponsiveMenubar
      responsive={{ base: "drawer", sm: "sheet", lg: "menubar" }}
    >
      <ResponsiveMenubarHeader>
        <ResponsiveMenubarTitle>Application Menu</ResponsiveMenubarTitle>
      </ResponsiveMenubarHeader>
      <ResponsiveMenubarMenu>
        <ResponsiveMenubarTrigger>File</ResponsiveMenubarTrigger>
        <ResponsiveMenubarContent>
          <ResponsiveMenubarItem>
            New Tab
            <ResponsiveMenubarShortcut>⌘T</ResponsiveMenubarShortcut>
          </ResponsiveMenubarItem>
          <ResponsiveMenubarSeparator />
          <ResponsiveMenubarSub>
            <ResponsiveMenubarSubTrigger>Share</ResponsiveMenubarSubTrigger>
            <ResponsiveMenubarSubContent>
              <ResponsiveMenubarItem>Email link</ResponsiveMenubarItem>
            </ResponsiveMenubarSubContent>
          </ResponsiveMenubarSub>
        </ResponsiveMenubarContent>
      </ResponsiveMenubarMenu>
      <ResponsiveMenubarMenu>
        <ResponsiveMenubarTrigger>View</ResponsiveMenubarTrigger>
        <ResponsiveMenubarContent>
          <ResponsiveMenubarCheckboxItem defaultChecked>
            Always Show Bookmarks Bar
          </ResponsiveMenubarCheckboxItem>
        </ResponsiveMenubarContent>
      </ResponsiveMenubarMenu>
      <ResponsiveMenubarFooter>
        <ResponsiveMenubarClose render={<Button variant="outline" />}>
          Close
        </ResponsiveMenubarClose>
      </ResponsiveMenubarFooter>
    </ResponsiveMenubar>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"menubar" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward; tiers below the lowest configured **Breakpoint** fall back to the **Default Fallback Surface** (**Drawer** at `"bottom"`). Switching **Surface** without an explicit `edge` resets to that **Surface**'s own default **Edge Direction**.

## Surface, Action Sheet & Pure-CSS Input Capability Behavior

- **Strict Menu primitive isolation**: adapted **Drawer** and **Sheet** **Surfaces** never mount `@base-ui/react/menu` or `@base-ui/react/menubar` parts (which throw outside `<Menu.Root>`). Instead, each top-level `ResponsiveMenubarMenu` becomes an **Action Sheet** entry opening a nested **Drawer** (on `"drawer"`) or single-portal `DrilldownProvider` (`responsive-drilldown`) view (on `"sheet"`), supporting arbitrary-depth nested `ResponsiveMenubarSub` menus with zero `motion/react`.
- **Single-level back & Android `CloseWatcher`**: inside single-portal **Sheet** drill-down, `Escape` (`reason: "escape-key"`) and Android Chrome Back (`reason: "close-watcher"`) cancel via `details.cancel()` to pop one submenu level at a time without dismissing the root **Sheet**.
- **Pure-CSS Input Capability ergonomics (zero `use-input-capability`)**:
  - `ResponsiveMenubarShortcut` hides via pure CSS `@media (any-hover: none)` on `"menubar"` and `"sheet"` (keeping shortcuts visible on hybrid devices like iPad + Magic Keyboard) and renders `null` on `"drawer"`.
  - Touch targets expand via `pointer-coarse:min-h-11` on `"menubar"` and default to `min-h-11` (`44px`) rows on **Drawer** and **Sheet**.
- **Cascading `disabled`, `showCloseButton` & modal hygiene**: setting `disabled` on `ResponsiveMenubar` or `ResponsiveMenubarMenu` cascades to `ResponsiveMenubarMobileTrigger` and child triggers/items; `showCloseButton` lives on the `ResponsiveMenubar` root (`sheetProps` narrows to `ResponsiveSheetOptions`); `ResponsiveMenubarMenu` intentionally omits `modal` to prevent Base UI nested-menu warnings when inside a `Menubar`.

## Composable Parts

Exports all 16 drop-in `Menubar` parts, composable `ResponsiveMenubarMobileTrigger`, and 5 opt-in **Action Sheet** helpers:

- **Drop-in parts**: `ResponsiveMenubar`, `ResponsiveMenubarMenu`, `ResponsiveMenubarPortal`, `ResponsiveMenubarTrigger`, `ResponsiveMenubarContent`, `ResponsiveMenubarGroup`, `ResponsiveMenubarLabel`, `ResponsiveMenubarItem` (preserves Base UI `render`, `variant="default" | "destructive"`, `inset`, `disabled`, `closeOnClick`), `ResponsiveMenubarCheckboxItem`, `ResponsiveMenubarRadioGroup`, `ResponsiveMenubarRadioItem`, `ResponsiveMenubarSeparator`, `ResponsiveMenubarShortcut`, `ResponsiveMenubarSub`, `ResponsiveMenubarSubTrigger`, `ResponsiveMenubarSubContent`. `ResponsiveMenubar`, `ResponsiveMenubarTrigger`, and `ResponsiveMenubarContent` derive directly from unmodified host `Menubar`, `MenubarTrigger`, and `MenubarContent` props—preserving `render`, `OffsetFunction`, and native `<button>` attributes (`type`, `name`, `value`, `form`) while keeping string `className` safety and preventing `render` leakage onto adapted wrapper elements.
- **Composable mobile launcher**: `ResponsiveMenubarMobileTrigger` returns `null` on `"menubar"` and renders host `DrawerTrigger` / `SheetTrigger` outside `ActionSheetSurfaceContent` on **Drawer** and **Sheet** with `render`, `nativeButton`, cascaded `disabled`, merged `setTriggerElement` ref for `finalFocus`, and a default host `Button` fallback. When omitted, `ResponsiveMenubar` automatically renders a default mobile trigger using `menuLabel`.
- **Opt-in Action Sheet helpers**: `ResponsiveMenubarHeader`, `ResponsiveMenubarTitle`, `ResponsiveMenubarDescription`, `ResponsiveMenubarFooter`, and `ResponsiveMenubarClose` (all render `null` on `"menubar"`, with `ResponsiveMenubarClose` delegating to host `DrawerClose` / `SheetClose` on **Drawer** and **Sheet**).

## Base UI Quick Start Peer CSS, Viewport Safe Area & Mobile Drawer Hygiene

Include `viewport-fit=cover` in your HTML viewport meta tag so bottom **Drawer** safe-area clearance (`env(safe-area-inset-bottom)`) activates on notched devices:

```html
<meta
  name="viewport"
  content="width=device-width, initial-scale=1, viewport-fit=cover"
/>
```

Base UI recommends the following peer CSS rules in your application's global stylesheet for reliable iOS 26+ Safari modal **Drawer** backdrops and nested **Drawer** transitions:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

When resolved to **Drawer**, `ResponsiveMenubar` unconditionally wraps host `<DrawerContent>` in `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** with a scrollable **Action Sheet** shell (`min-h-0 flex-1`) and CSS-gated bottom clearance.

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/menubar`, `@/components/ui/drawer`, `@/components/ui/sheet`, and `@/components/ui/button` files untouched.
- **Capability isolation**: installs zero `use-input-capability` dependencies.
- **Non-modal & `trap-focus` Sheet CSS `:has(~)` (ADR-0015)**: **Sheet** always renders 100% unmodified host `<SheetContent>`, stamping `data-non-modal=""` whenever `modal !== true` so `responsive-overlay`'s manifest `"css"` `:has(~)` rule hides stock `SheetOverlay` cleanly across all presets.
- **Drawer `snapPoints`**: guarded strictly to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on horizontal edges (`"left"` | `"right"`).
