# ResponsiveSheet

2-way responsive side panel adapting between **Sheet** (**Native Surface**) and **Drawer** by **Breakpoint**, with zero-unmount same-**Surface** **Edge Direction** morphing and automatic vertical-only `snapPoints` suspension.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`sheet`, `drawer`, `button`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-sheet
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-sheet-demo
```

## Usage

```tsx
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  ResponsiveSheet,
  ResponsiveSheetBody,
  ResponsiveSheetClose,
  ResponsiveSheetContent,
  ResponsiveSheetDescription,
  ResponsiveSheetFooter,
  ResponsiveSheetHeader,
  ResponsiveSheetTitle,
  ResponsiveSheetTrigger,
} from "@/components/ui/responsive-sheet"

export function Example() {
  return (
    <ResponsiveSheet>
      <ResponsiveSheetTrigger render={<Button variant="outline" />}>
        Edit profile
      </ResponsiveSheetTrigger>
      <ResponsiveSheetContent>
        <ResponsiveSheetHeader>
          <ResponsiveSheetTitle>Edit profile</ResponsiveSheetTitle>
          <ResponsiveSheetDescription>
            Renders as a bottom Drawer below md and a right Sheet at md and
            above.
          </ResponsiveSheetDescription>
        </ResponsiveSheetHeader>
        <ResponsiveSheetBody>
          <Input defaultValue="Alex Morgan" aria-label="Name" />
        </ResponsiveSheetBody>
        <ResponsiveSheetFooter>
          <ResponsiveSheetClose render={<Button />}>Save</ResponsiveSheetClose>
          <ResponsiveSheetClose render={<Button variant="outline" />}>
            Cancel
          </ResponsiveSheetClose>
        </ResponsiveSheetFooter>
      </ResponsiveSheetContent>
    </ResponsiveSheet>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`ResponsiveSheet` uses the 2-way **Surface** union `"sheet" | "drawer"`:

- **Omitted (`undefined`)**: defaults to `responsive="md"` via `responsiveConfig.defaultResponsive` — bottom **Drawer** below `md` (`base` / `sm`), right **Sheet** at `md` and above (SSR resolves to right **Sheet**).
- **Edge Direction lives solely in `responsive`**: `ResponsiveSheetContent` intentionally omits any competing `side` prop. Replace `<SheetContent side="left">` with:
  ```tsx
  <ResponsiveSheet responsive={{ md: { surface: "sheet", edge: "left" } }}>
  ```
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Tiers below the lowest configured **Breakpoint** fall back to the **Default Fallback Surface** (**Drawer** with `defaultEdge.drawer`).
- **No cross-Surface Edge Direction bleed**: switching from `"drawer"` to `"sheet"` without an explicit `edge` uses **Sheet**'s configured default **Edge Direction** (`"right"`), and switching to `"drawer"` without `edge` uses **Drawer**'s configured default (`"bottom"`).

## Surface & Edge Direction Behavior

Allowed **Edge Direction** tokens (`"bottom" | "top" | "left" | "right"`) map losslessly to Base UI **Drawer** `swipeDirection` (`bottom → down`, `top → up`, `left → left`, `right → right`) and **Sheet** `side` (identity):

- **Zero-unmount same-Surface Edge Direction morphing**: `ResponsiveSheet` dispatches strictly on `resolved.surface` (never keyed by `resolved.edge`). Resizing across a **Breakpoint** where both tiers resolve to `"drawer"` with different **Edge Directions** (e.g. `{ base: { surface: "drawer", edge: "bottom" }, md: { surface: "drawer", edge: "right" } }`) or both resolve to `"sheet"` with different **Edge Directions** morphs in place on the single mounted primitive with zero DOM unmount, preserving uncontrolled `<input>` values and scroll position.
- **Live `snapPoints` suspension**: when `drawerProps.snapPoints` is configured on a `ResponsiveSheet` that morphs between a vertical **Drawer** (`"bottom"` | `"top"`) and a horizontal **Drawer** (`"left"` | `"right"`), `snapPoints` apply on vertical edges, suspend cleanly on horizontal edges (clearing snap attributes and overlay minimum opacity), and re-engage when returning to vertical. A dev-only warning fires only if no configured **Breakpoint** resolves to a vertical **Drawer** edge.
- **Cross-Surface swap (`Drawer ↔ Sheet`)**: renders host `Sheet` on `"sheet"` (zero unwanted desktop swipe gestures) and host `Drawer` on `"drawer"` (authentic drag physics). Uncontrolled `open` state persists and `triggerRef` supplies `finalFocus` recovery.
- **Harmonized `showCloseButton`, `closeIcon`, and `innerClassName` on `ResponsiveSheetContent`**:
  - `showCloseButton?: ResponsiveShowCloseButton<"sheet" | "drawer">` (`boolean | Partial<Record<"sheet" | "drawer", boolean>>`): `undefined` defaults to `true` on **Sheet** and `false` on **Drawer**; scalar `boolean` applies to both **Surfaces**; a per-**Surface** map overrides named keys while falling back to each **Surface**'s default.
  - Opt-in **Drawer** close buttons mount as siblings of the inner shell with a `>= 44×44px` `::after` hit area, logical `end-3` (`end-5` on left-swipe **Drawer**s) RTL alignment, and optional `closeIcon`. Modal **Sheet** applies a preset-aware RTL flip to stock `<SheetContent>` close controls with zero stock edits.
  - `innerClassName` merges onto the inner scrollable shell on both **Surfaces** (with a zero-specificity `:where(...)` `gap-4` fallback for unstructured **Drawer** content that consumer `innerClassName` overrides cleanly, while structured `ResponsiveSheetBody` spacing remains unchanged).
- **DOM attributes**: preserves host `data-slot` attributes untouched while stamping `data-surface` (`"sheet" | "drawer"`) and `data-edge`.

## Composable Parts & Key Props

Exports 9 composable parts:

- `ResponsiveSheet` — accepts `responsive`, `open`, `defaultOpen`, `onOpenChange`, `onOpenChangeComplete`, `modal` (defaults to `true` on both **Surfaces**), `disablePointerDismissal`, `actionsRef`, `handle` (`createResponsiveOverlayHandle<Payload>()`), `triggerId`, `defaultTriggerId`, `drawerProps`, and `sheetProps`.
- `ResponsiveSheetTrigger` — preserves Base UI `render` and `nativeButton`; supports detached `handle` + `id` + `payload`.
- `ResponsiveSheetContent` — accepts `showCloseButton?: ResponsiveShowCloseButton<"sheet" | "drawer">`, optional `closeIcon`, and `innerClassName` (no competing `side` prop).
- `ResponsiveSheetHeader`, `ResponsiveSheetTitle`, `ResponsiveSheetDescription` — semantic header and accessible naming slots.
- `ResponsiveSheetBody`, `ResponsiveSheetFooter`, `ResponsiveSheetClose` — normalized scrolling, footer layout, and close control across both **Surfaces**.

## Base UI Quick Start Peer CSS & Mobile Drawer Hygiene

Base UI recommends adding the following peer CSS rules to your application's global stylesheet for reliable iOS Safari stacking and backdrop behavior:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

Whenever `ResponsiveSheet` resolves to `"drawer"`, `<Drawer.VirtualKeyboardProvider>` wraps host `<DrawerContent>` unconditionally across all four **Edge Directions** — guaranteeing identical React element tree depth so `Drawer ↔ Drawer` edge morphs never unmount — while gating bottom safe-area and `--drawer-keyboard-inset` clearance purely via CSS to `edge === "bottom"`.

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/sheet`, `@/components/ui/drawer`, and `@/components/ui/button` files untouched.
- **Omitted low-level parts**: `Portal`, `Overlay`, and `SwipeHandle` are intentionally omitted to keep host wrappers unmodified; stock `*Content` does not forward `Portal` `container` or `keepMounted`.
- **Non-modal & `trap-focus` Sheet CSS `:has(~)` (ADR-0015)**: **Sheet** always renders 100% unmodified host `<SheetContent>`, stamping `data-non-modal=""` whenever `modal !== true` so `responsive-overlay`'s manifest `"css"` `:has(~)` rule hides stock `SheetOverlay` cleanly across all presets.
- **Stock Drawer defaults**: `showSwipeHandle` preserves stock `Drawer`'s default (`false`) unless passed via `drawerProps`, and stock `DrawerContent` omits `DrawerOverlay` under `modal="trap-focus"`.
