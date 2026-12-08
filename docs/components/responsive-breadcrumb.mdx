# ResponsiveBreadcrumb

3-way responsive breadcrumb composing unmodified host `shadcn/ui` **Breadcrumb** primitives with Tier 1 `ResponsiveDropdownMenu` (**DropdownMenu** **Native Surface**, **Action Sheet** **Drawer**, and **Action Sheet** **Sheet**), co-packaging the opt-in tree-shakable `useResponsiveBreadcrumbCollapse` engine and `ResponsiveBreadcrumbItems` with zero direct icon-library dependency and zero `use-input-capability` dependency.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`breadcrumb`, `dropdown-menu`, `drawer`, `sheet`, `button`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-breadcrumb
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-breadcrumb-demo
```

## Usage

```tsx
import {
  ResponsiveBreadcrumb,
  ResponsiveBreadcrumbItems,
  ResponsiveBreadcrumbList,
  type ResponsiveBreadcrumbSegment,
} from "@/components/ui/responsive-breadcrumb"

const segments: readonly ResponsiveBreadcrumbSegment[] = [
  { key: "home", label: "Home", href: "/" },
  { key: "workspace", label: "Workspace", href: "/workspace" },
  { key: "engineering", label: "Engineering", href: "/workspace/engineering" },
  { key: "components", label: "Components" },
]

export function Example() {
  return (
    <ResponsiveBreadcrumb
      aria-label="Breadcrumb"
      responsive={{ base: "drawer", sm: "sheet", md: "dropdown" }}
    >
      <ResponsiveBreadcrumbList>
        <ResponsiveBreadcrumbItems items={segments} />
      </ResponsiveBreadcrumbList>
    </ResponsiveBreadcrumb>
  )
}
```

## The `responsive` Prop, Resolution Cascade & Collapsing Engine

- **Overlay `responsive` cascade**: set `responsive` once on `ResponsiveBreadcrumb` (or override per `ResponsiveBreadcrumbMenu`) over `"dropdown" | "drawer" | "sheet"`. Follows the mobile-first ascending **Resolution Cascade** with **Default Fallback Surface** (**Drawer** at `"bottom"`) below the lowest configured **Breakpoint** and zero cross-**Surface** **Edge Direction** bleed.
- **Declarative Breakpoint collapsing (`ResponsiveBreadcrumbItems` & `useResponsiveBreadcrumbCollapse`)**:
  - Defaults to `{ base: 2, sm: 3, lg: Infinity }` visible segments.
  - Middle segments collapse deterministically into a `ResponsiveBreadcrumbMenu` triggered by `ResponsiveBreadcrumbEllipsisTrigger`.
  - Short or static breadcrumbs (where `items.length` never exceeds the minimum threshold, or manual composition without `ResponsiveBreadcrumbItems`) register zero extra `MediaQueryStore` collapse listeners.
- **Strict `<nav> > <ol> > <li>` DOM validity**: `ResponsiveBreadcrumbMenu` lives inside `ResponsiveBreadcrumbItem` (`<li>`) and portals its **DropdownMenu** / **Drawer** / **Sheet** out of the list so landmarks and list semantics pass `axe-core` cleanly.
- **Pure-CSS coarse touch hit area**: `ResponsiveBreadcrumbEllipsisTrigger` expands its touch target to `44×44px` via pure CSS pointer media queries with zero `use-input-capability` JS hook dependency.
- **Router `<Link>` `render` parity & host `BreadcrumbLink` wrapping**: `ResponsiveBreadcrumbLink` and `ResponsiveBreadcrumbMenuItem` forward Base UI `render` across all three **Surfaces** (`"dropdown"`, **Drawer**, and **Sheet**) so framework router links (`next/link`, React Router, TanStack Router) preserve client-side navigation and close the overlay on click. Collapsed `ResponsiveBreadcrumbItems` merge `segment.href` with both element and function `segment.render` props via `@base-ui/react/merge-props`, and disabled visible segments delegate to unmodified host `BreadcrumbLink`.

## Composable Parts & Key Exports

- **Breadcrumb wrappers**: `ResponsiveBreadcrumb`, `ResponsiveBreadcrumbList`, `ResponsiveBreadcrumbItem`, `ResponsiveBreadcrumbLink`, `ResponsiveBreadcrumbPage`, `ResponsiveBreadcrumbSeparator`, `ResponsiveBreadcrumbEllipsis`.
- **Responsive menu parts**: `ResponsiveBreadcrumbMenu`, `ResponsiveBreadcrumbMenuTrigger`, `ResponsiveBreadcrumbEllipsisTrigger`, `ResponsiveBreadcrumbMenuContent`, `ResponsiveBreadcrumbMenuHeader`, `ResponsiveBreadcrumbMenuTitle`, `ResponsiveBreadcrumbMenuDescription`, `ResponsiveBreadcrumbMenuGroup`, `ResponsiveBreadcrumbMenuLabel`, `ResponsiveBreadcrumbMenuItem`, `ResponsiveBreadcrumbMenuSeparator`, `ResponsiveBreadcrumbMenuFooter`, `ResponsiveBreadcrumbMenuClose`.
- **Opt-in collapsing engine**: `ResponsiveBreadcrumbItems` (from `@/components/ui/responsive-breadcrumb`), plus `useResponsiveBreadcrumbCollapse`, `compileBreadcrumbCollapseTable`, and `sliceBreadcrumbItems` (from `@/hooks/use-responsive-breadcrumb-collapse`).

## Base UI Quick Start Peer CSS, Viewport Safe Area & Mobile Drawer Hygiene

Include `viewport-fit=cover` in your HTML viewport meta tag so bottom **Drawer** safe-area clearance (`env(safe-area-inset-bottom)`) activates on notched devices:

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

When the collapsed ellipsis or segment menu resolves to **Drawer**, Tier 1 `ResponsiveDropdownMenu` wraps host `<DrawerContent>` unconditionally in `<Drawer.VirtualKeyboardProvider>` with a scrollable **Action Sheet** body and CSS-gated bottom clearance.

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/breadcrumb` and delegates menus to `ResponsiveDropdownMenu` (which wraps unmodified `@/components/ui/dropdown-menu`, `@/components/ui/drawer`, and `@/components/ui/sheet`).
- **Capability isolation**: `responsive-breadcrumb` installs zero `use-input-capability` and declares zero direct icon-library dependencies (host `breadcrumb` and Tier 1 `responsive-dropdown-menu` supply their own icons).
- **Drawer `snapPoints`**: guarded strictly to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on horizontal edges (`"left"` | `"right"`).
