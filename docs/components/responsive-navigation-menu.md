# ResponsiveNavigationMenu & ResponsiveNavigationMenuDrilldown

3-way responsive navigation menu adapting across **NavigationMenu** (`"navigation-menu"` **Native Surface**), **Drawer**, and **Sheet** by **Breakpoint**, with decoupled Accordion (`ResponsiveNavigationMenu`) and tree-shakable Drilldown (`ResponsiveNavigationMenuDrilldown`) roots sharing 100% of child parts, zero `NavigationMenu.Viewport` mounts on adapted **Surfaces**, zero `use-input-capability`, and zero `motion/react`.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`navigation-menu`, `accordion`, `drawer`, `sheet`, `button`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-navigation-menu
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-navigation-menu-demo
```

## Usage

```tsx
import { MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuHeader,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuPanel,
  ResponsiveNavigationMenuTitle,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"

export function Example() {
  return (
    <ResponsiveNavigationMenu
      aria-label="Primary navigation"
      responsive={{ base: "drawer", sm: "sheet", md: "navigation-menu" }}
    >
      <ResponsiveNavigationMenuMobileTrigger
        render={<Button variant="outline" size="sm" />}
      >
        <MenuIcon data-icon="inline-start" aria-hidden="true" />
        Menu
      </ResponsiveNavigationMenuMobileTrigger>
      <ResponsiveNavigationMenuPanel>
        <ResponsiveNavigationMenuHeader>
          <ResponsiveNavigationMenuTitle>
            Navigation
          </ResponsiveNavigationMenuTitle>
        </ResponsiveNavigationMenuHeader>
        <ResponsiveNavigationMenuList>
          <ResponsiveNavigationMenuItem value="products">
            <ResponsiveNavigationMenuTrigger>
              Products
            </ResponsiveNavigationMenuTrigger>
            <ResponsiveNavigationMenuContent>
              <ResponsiveNavigationMenuLink href="/products/analytics">
                Analytics
              </ResponsiveNavigationMenuLink>
            </ResponsiveNavigationMenuContent>
          </ResponsiveNavigationMenuItem>
          <ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuLink href="/pricing">
              Pricing
            </ResponsiveNavigationMenuLink>
          </ResponsiveNavigationMenuItem>
        </ResponsiveNavigationMenuList>
      </ResponsiveNavigationMenuPanel>
    </ResponsiveNavigationMenu>
  )
}
```

## The `responsive` Prop, Resolution Cascade & Two Roots

`responsive` accepts a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"navigation-menu" | "drawer" | "sheet"`:

- **Default (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable via `<ResponsiveProvider>`).
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward. Switching **Surface** without an explicit `edge` resets to that **Surface**'s configured default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).
- **Decoupled roots sharing 100% of child parts**:
  - **`ResponsiveNavigationMenu` (Accordion presentation)**: on **Drawer** and **Sheet**, renders unmodified host `Accordion` (`multiple={false}`) inside semantic `<nav> > <ul> > <li>` landmarks with zero `NavigationMenu.Viewport` mounts. Supports nested `<ResponsiveNavigationMenu>` mega-menus cleanly.
  - **`ResponsiveNavigationMenuDrilldown` (Drilldown presentation)**: on **Drawer**, opens React-tree-nested host **Drawers** inheriting the parent's **Edge Direction** with native Base UI stacking (supporting arbitrary user wrapper components around `ResponsiveNavigationMenuTrigger` and `ResponsiveNavigationMenuContent` for both click and controlled `value` open); on **Sheet**, drills down inside a single `SheetContent` portal via `ActionSheetDrilldownProvider` with CSS `@starting-style` transitions (zero `motion/react`) and `Escape` / `close-watcher` single-level back navigation.
- **Strict nested presentation inheritance**: nested `<ResponsiveNavigationMenu>` and `<ResponsiveNavigationMenuDrilldown>` roots always inherit their parent's **Surface** and presentation (`accordion` or `drilldown`) while stripping root-only overlay props (`responsive`, `open`, `defaultOpen`, `onOpenChange`, `modal`, `align`, `drawerProps`, `sheetProps`). Nesting `<ResponsiveNavigationMenuDrilldown>` inside an Accordion `<ResponsiveNavigationMenu>` inherits Accordion presentation so **Drawer** and **Sheet** triggers remain interactive and emits a one-time development `console.warn`.
- **Scalar `value` sync**: `value` / `defaultValue` / `onValueChange` synchronize smoothly across **NavigationMenu** and adapted Accordion/Drilldown panels.
- **Android `CloseWatcher` behavior**: on Android Chrome hardware Back inside single-portal **Sheet** drill-down, `details.cancel()` pops one drill-down level per Back gesture (`reason: "close-watcher"`).

## Composable Parts & Key Exports

- **Roots**: `ResponsiveNavigationMenu` (Accordion on adapted **Surfaces**), `ResponsiveNavigationMenuDrilldown` (nested **Drawer** / single-portal **Sheet** drill-down). Both accept `render` (`ReactElement` or `(props, state) => ReactElement` with `{ open, nested }`) across **Native Surface** and adapted **Surfaces**.
- **Mobile trigger & panel shell**: `ResponsiveNavigationMenuMobileTrigger` (renders `null` on `"navigation-menu"`), `ResponsiveNavigationMenuPanel`, `ResponsiveNavigationMenuHeader`, `ResponsiveNavigationMenuTitle`, `ResponsiveNavigationMenuDescription`, `ResponsiveNavigationMenuFooter`.
- **Navigation parts & style helper**: `ResponsiveNavigationMenuList` (preserves `ref` and HTML/ARIA attributes with custom `render` on adapted Accordion **Surfaces**), `ResponsiveNavigationMenuItem` (preserves `ref` and HTML/ARIA attributes with custom `render`), `ResponsiveNavigationMenuTrigger` (supports `render` and `nativeButton` across all **Surfaces**), `ResponsiveNavigationMenuContent` (supports `keepMounted` on the `"navigation-menu"` **Native Surface** for SSR/SEO), `ResponsiveNavigationMenuLink` (preserves `active`, `render`, and auto-closes adapted overlays on click), `ResponsiveNavigationMenuIndicator`, `ResponsiveNavigationMenuPositioner`, and `navigationMenuTriggerStyle` (re-exported directly from `@/components/ui/navigation-menu`).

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

When resolved to **Drawer**, `ResponsiveNavigationMenu` unconditionally wraps host `<DrawerContent>` in `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** with a scrollable inner flex shell (`min-h-0 flex-1`) and CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))`).

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping (with narrow ADR-0002 exception)**: default top-level `"navigation-menu"` usage and all adapted **Drawer**/**Sheet** surfaces wrap your project's host `@/components/ui/navigation-menu`, `@/components/ui/accordion`, `@/components/ui/drawer`, `@/components/ui/sheet`, and `@/components/ui/button` files untouched. Per [ADR-0002](../adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md), custom-positioner (`<ResponsiveNavigationMenuPositioner />`) and nested `<ResponsiveNavigationMenu>` subtrees render `NavigationMenuPrimitive.Root` (and `NavigationMenuPrimitive.Viewport` for nested menus) directly because read-only stock `@/components/ui/navigation-menu` unconditionally renders its own `<NavigationMenuPositioner />`.
- **Capability isolation**: Stage 1 **Breakpoint**-only component installing zero `use-input-capability` dependencies.
- **Drawer `snapPoints`**: guarded strictly to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on horizontal edges (`"left"` | `"right"`).
