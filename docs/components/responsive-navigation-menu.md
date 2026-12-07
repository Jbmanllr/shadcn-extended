# ResponsiveNavigationMenu & ResponsiveNavigationMenuDrilldown

3-way responsive navigation menu adapting across **NavigationMenu** (`"navigation-menu"` **Native Surface**), **Drawer**, and **Sheet** by **Breakpoint**, with decoupled Accordion (`ResponsiveNavigationMenu`) and tree-shakable Drilldown (`ResponsiveNavigationMenuDrilldown`) roots sharing 100% of child parts, zero `NavigationMenu.Viewport` mounts on adapted **Surfaces**, zero `use-input-capability`, and zero `motion/react`.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`navigation-menu`, `accordion`, `drawer`, `sheet`) are resolved from your project's configured `base-*` style and never overwritten.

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
      aria-label="Primary"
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
  - **`ResponsiveNavigationMenuDrilldown` (Drilldown presentation)**: on **Drawer**, opens React-tree-nested host **Drawers** inheriting the parent's **Edge Direction** with native Base UI stacking (supporting arbitrary user wrapper components around `ResponsiveNavigationMenuTrigger` and `ResponsiveNavigationMenuContent` for both click and controlled `value` open); on **Sheet**, drills down inside a single `SheetContent` portal via `DrilldownProvider` (`responsive-drilldown`) with CSS `@starting-style` transitions (zero `motion/react`) and `Escape` / `close-watcher` single-level back navigation.
- **Strict nested presentation inheritance**: nested `<ResponsiveNavigationMenu>` and `<ResponsiveNavigationMenuDrilldown>` roots always inherit their parent's **Surface** and presentation (`accordion` or `drilldown`) while stripping root-only overlay props (`responsive`, `open`, `defaultOpen`, `onOpenChange`, `modal`, `align`, `drawerProps`, `sheetProps`). Nesting `<ResponsiveNavigationMenuDrilldown>` inside an Accordion `<ResponsiveNavigationMenu>` inherits Accordion presentation so **Drawer** and **Sheet** triggers remain interactive and emits a one-time development `console.warn`.
- **Scalar `value` sync**: `value` / `defaultValue` / `onValueChange` synchronize smoothly across **NavigationMenu** and adapted Accordion/Drilldown panels.
- **Android `CloseWatcher` behavior**: on Android Chrome hardware Back inside single-portal **Sheet** drill-down, `details.cancel()` pops one drill-down level per Back gesture (`reason: "close-watcher"`).

## Composable Parts & Key Exports

- **Roots**: `ResponsiveNavigationMenu` (Accordion on adapted **Surfaces**), `ResponsiveNavigationMenuDrilldown` (nested **Drawer** / single-portal **Sheet** drill-down). Both accept `render` (`ReactElement` or `(props, state) => ReactElement` with `{ open, nested }`) across **Native Surface** and adapted **Surfaces**.
- **Mobile trigger & panel shell**: `ResponsiveNavigationMenuMobileTrigger` (renders `null` on `"navigation-menu"`), `ResponsiveNavigationMenuPanel`, `ResponsiveNavigationMenuHeader`, `ResponsiveNavigationMenuTitle`, `ResponsiveNavigationMenuDescription`, `ResponsiveNavigationMenuFooter`.
- **Navigation parts & style helper**: `ResponsiveNavigationMenuList` (preserves `ref` and HTML/ARIA attributes with custom `render` on adapted Accordion **Surfaces**, switches to vertical column stretch layout when `orientation` resolves to `"vertical"`, and accepts opt-in `indicator`, `indicatorActivePolicy`, and `onIndicatorChange` restricted to top-level `"navigation-menu"`), `ResponsiveNavigationMenuItem` (preserves `ref` and HTML/ARIA attributes with custom `render`), `ResponsiveNavigationMenuTrigger` (supports `render`, `nativeButton`, and `<NavbarLabel>` **Bar Item Display** across all **Surfaces**), `ResponsiveNavigationMenuContent` (supports `keepMounted` on the `"navigation-menu"` **Native Surface** for SSR/SEO), `ResponsiveNavigationMenuLink` (preserves `active`, `render`, `<NavbarLabel>`, and auto-closes adapted overlays on click), `ResponsiveNavigationMenuIndicator`, `ResponsiveNavigationMenuPositioner` (inherits `positionMethod` and `side` from `BarRetractionLockContext` when omitted), and `navigationMenuTriggerStyle` (re-exported directly from `@/components/ui/navigation-menu`).

## Composing Inside Navbar

`ResponsiveNavigationMenu` integrates directly with `<Navbar>` across all four **Edge Directions** (`top`, `bottom`, `left`, `right`) through two zero-dependency leaf modules (`bar-retraction-lock-context` and `use-nav-indicator`; see [ADR-0012](../adr/0012-unified-4-edge-navbar-and-shared-bar-primitives.md)) with zero dependency on `navbar`, `use-scroll-state`, `use-virtual-keyboard`, or `use-input-capability`:

- **Automatic 4-Edge Retraction Lock (`BarRetractionLockContext`)**: `TopLevelNavigationMenuRoot` calls `useBarRetractionLock(surface === "navigation-menu" ? effectiveValue !== null : effectiveOpen)`. Opening any hover or click popup, moving focus into a portaled menu panel, or opening an adapted **Drawer** or **Sheet** (Accordion or Drilldown) automatically holds a **Retraction Lock** on an enclosing `retractable`, `minimizable`, or landmark-hidden `<Navbar>`—including across live **Surface** swaps. Outside `<Navbar>` (including menus rendered inside `<main>`), `BarRetractionLockContext` is `null` and the hook is a strict no-op.
- **Automatic `positionMethod`, inward `popupSide`, & vertical `orientation` propagation**:
  - `BarRetractionLockContext` propagates `positionMethod` (`"fixed"` for non-static bars, `"absolute"` for static top bars), inward physical `popupSide` (`"bottom"` on `top`, `"top"` on `bottom`, `"right"` on `left`, `"left"` on `right`), `orientation` (`"horizontal"` on `top`/`bottom`, `"vertical"` on `left`/`right`), and `insideNavigationLandmark` (`true` when `<Navbar>` renders `landmark="navigation"`).
  - Both the default positioner inside `TopLevelNavigationMenuRoot` and custom `<ResponsiveNavigationMenuPositioner />` instances inherit `side` (`barLock?.popupSide`) and `positionMethod` (`barLock?.positionMethod`) whenever omitted—preserving explicit consumer overrides, eliminating `0.35s` scroll lag in pinned/retractable bars, and keeping consistent `NavigationMenuPrimitive.Root` DOM identity across **Breakpoint** transitions without subtree remounts.
  - `ResponsiveNavigationMenuStaticContext` resolves `orientation ?? barLock?.orientation ?? "horizontal"`, automatically switching `<ResponsiveNavigationMenuList>` to a vertical column stretch layout (`flex-col items-stretch`) inside `left` and `right` **Navigation Rails** (overridable via explicit `orientation="horizontal"`).
- **Automatic nested `<nav>` landmark deduplication**: Standalone `<ResponsiveNavigationMenu>` omits any hardcoded `aria-label="Navigation"` default on `<nav>` (emitting a one-time dev warning only if an explicit `<nav>` `aria-label` contains `"navigation"`, while retaining `"Navigation"` solely as the adapted **Drawer**/**Sheet** `role="dialog"` fallback when both `aria-label`/`aria-labelledby` and `<ResponsiveNavigationMenuTitle>` are omitted). When `<Navbar>` uses `landmark="navigation"` (`barLock.insideNavigationLandmark === true`) and `render` is omitted on `<ResponsiveNavigationMenu>`, `NavigationMenuPrimitive.Root` renders a deduplicated `<div>`; strictly on that deduplicated `<div>` branch (never demoting standalone `<nav>` roots), supplying an explicit `aria-label` or `aria-labelledby` without an explicit `role` automatically applies `role="group"` so assistive technologies announce the group with zero `axe-core` `aria-prohibited-attr` violations.
- **Bar Item Display (`NavbarLabel`) & Opt-in 2D Nav Indicator on `ResponsiveNavigationMenuList`**:
  - Compose `<NavbarLabel>` inside `ResponsiveNavigationMenuTrigger` and `ResponsiveNavigationMenuLink` to adapt labels across **Bar Item Display** (`"icon-label"`, `"stacked"`, `"icon"`, and `"label"`—where `"label"` hides only a leading icon directly preceding `NavbarLabel`, preserving trailing `NavigationMenuTrigger` chevrons).
  - Pass `indicator` (`boolean`, default `false`), optional `indicatorActivePolicy` (`"separate" | "rest" | "none"`, default `"separate"`), and optional `onIndicatorChange` (`(state: NavIndicatorState) => void`) to `<ResponsiveNavigationMenuList>`.
  - Strictly gated to `indicator && surface === "navigation-menu" && !isNested`: zero listeners, observers, or CSS variables are attached on **Drawer**, **Sheet**, or nested submenus.
  - Renders via a CSS `::before` pseudo-element on `<ul>` (zero extra DOM nodes inside `<ul>`, preserving HTML5/`axe-core` `list` semantics), stays anchored to `[data-popup-open]` while traversing Base UI's `safePolygon` toward a portaled popup, and applies a scoped top-level trigger/link hover-background reset without affecting portaled `NavigationMenuContent` items.

```tsx
<Navbar
  edge={{ base: "bottom", md: "left" }}
  preset={{ base: "floating-pill", md: "rail" }}
  aria-label="Workspace"
>
  <NavbarContent>
    <ResponsiveNavigationMenu
      aria-label="Product sections"
      responsive={{ base: "drawer", sm: "sheet", md: "navigation-menu" }}
    >
      <ResponsiveNavigationMenuMobileTrigger
        render={<Button variant="outline" size="sm" />}
      >
        Menu
      </ResponsiveNavigationMenuMobileTrigger>
      <ResponsiveNavigationMenuPanel>
        <ResponsiveNavigationMenuList indicator>
          <ResponsiveNavigationMenuItem value="products">
            <ResponsiveNavigationMenuTrigger>
              <NavbarLabel>Products</NavbarLabel>
            </ResponsiveNavigationMenuTrigger>
            <ResponsiveNavigationMenuContent>
              ...
            </ResponsiveNavigationMenuContent>
          </ResponsiveNavigationMenuItem>
        </ResponsiveNavigationMenuList>
      </ResponsiveNavigationMenuPanel>
    </ResponsiveNavigationMenu>
  </NavbarContent>
</Navbar>
```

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

- **Unmodified host wrapping (with narrow ADR-0002 / ADR-0012 exception)**: default top-level `"navigation-menu"` usage outside navigation bars and all adapted **Drawer**/**Sheet** surfaces wrap your project's host `@/components/ui/navigation-menu`, `@/components/ui/accordion`, `@/components/ui/drawer`, and `@/components/ui/sheet` files untouched. Per [ADR-0002](../adr/0002-shared-overlay-runtime-and-host-primitive-wrapping.md) and [ADR-0012](../adr/0012-unified-4-edge-navbar-and-shared-bar-primitives.md), custom-positioner (`<ResponsiveNavigationMenuPositioner />`), bar-hosted (`BarRetractionLockContext !== null`), and nested `<ResponsiveNavigationMenu>` subtrees render `NavigationMenuPrimitive.Root` (and `NavigationMenuPrimitive.Viewport` for nested menus) directly because read-only stock `@/components/ui/navigation-menu` unconditionally renders its own `<NavigationMenuPositioner />`.
- **Capability isolation**: Stage 1 **Breakpoint**-only component installing zero `use-input-capability`, zero `navbar`, zero `use-scroll-state`, and zero `use-virtual-keyboard` dependencies (depends only on the zero-dependency `bar-retraction-lock-context` and `use-nav-indicator` leaves).
- **Drawer `snapPoints`**: guarded strictly to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on horizontal edges (`"left"` | `"right"`).
