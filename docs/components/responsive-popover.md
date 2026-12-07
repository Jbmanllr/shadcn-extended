# ResponsivePopover

3-way responsive popover adapting across **Popover** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint**, wrapping unmodified host `shadcn/ui` Base UI primitives with per-**Surface** `modal` defaults and zero icon-library dependency.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`popover`, `drawer`, `sheet`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-popover
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-popover-demo
```

## Usage

```tsx
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  ResponsivePopover,
  ResponsivePopoverBody,
  ResponsivePopoverClose,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverFooter,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
} from "@/components/ui/responsive-popover"

export function Example() {
  return (
    <ResponsivePopover
      responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
    >
      <ResponsivePopoverTrigger render={<Button variant="outline" />}>
        Dimensions
      </ResponsivePopoverTrigger>
      <ResponsivePopoverContent align="start" sideOffset={6}>
        <ResponsivePopoverHeader>
          <ResponsivePopoverTitle>Dimensions</ResponsivePopoverTitle>
          <ResponsivePopoverDescription>
            Set the dimensions for the layer.
          </ResponsivePopoverDescription>
        </ResponsivePopoverHeader>
        <ResponsivePopoverBody>
          <Input defaultValue="100%" aria-label="Width" />
        </ResponsivePopoverBody>
        <ResponsivePopoverFooter>
          <ResponsivePopoverClose render={<Button variant="outline" />}>
            Done
          </ResponsivePopoverClose>
        </ResponsivePopoverFooter>
      </ResponsivePopoverContent>
    </ResponsivePopover>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"popover" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"popover"` **Native Surface** at `md` and above.
- **Locked Native Surface (`responsive="base"`)**: renders `"popover"` at every **Breakpoint** with zero `matchMedia` listeners.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Tiers below the lowest configured **Breakpoint** fall back to the **Default Fallback Surface** (**Drawer** with `defaultEdge.drawer`).
- **No cross-Surface Edge Direction bleed**: switching from `"drawer"` to `"sheet"` without an explicit `edge` resets to **Sheet**'s configured default **Edge Direction** (`"right"`).

## Surface & Edge Direction Behavior

Allowed **Edge Direction** tokens (`"bottom" | "top" | "left" | "right"`) attach strictly to `"drawer"` and `"sheet"` entries (TypeScript rejects attaching `edge` to `"popover"`):

- **Positioning & hover prop isolation**: `Popover` positioning props (`align`, `alignOffset`, `side`, `sideOffset`) on `ResponsivePopoverContent` and hover props (`openOnHover`, `delay`, `closeDelay`) on `ResponsivePopoverTrigger` apply strictly on `"popover"` and are stripped on **Drawer** and **Sheet** so they never collide with **Sheet**'s viewport **Edge Direction**.
- **Per-Surface `modal` defaults**: defaults to `{ popover: false, drawer: true, sheet: true }`, overridable with a scalar (`boolean | "trap-focus"`) or partial per-**Surface** map.
- **Modal `"popover"` close control**: `ResponsivePopoverClose` renders Base UI's `Popover.Close` on `"popover"` (and `DrawerClose` / `SheetClose` on adapted **Surfaces**). When `modal !== false` on `"popover"`, mount `ResponsivePopoverClose` inside `ResponsivePopoverContent` (a dev-only warning fires if omitted).
- **3-tier i18n-safe accessible naming**: provide `ResponsivePopoverTitle` (visible or `className="sr-only"`), or `aria-label` / `aria-labelledby` on `ResponsivePopoverContent`. A dev-only warning fires when an open **Drawer** or **Sheet** lacks an accessible name, without injecting hardcoded English text.
- **Detached handle anchor safety**: `createResponsiveOverlayHandle<Payload>()` supports anchored `handle.open(triggerId)` across all 3 **Surfaces**. On the anchored `"popover"` **Native Surface**, unanchored calls (`open(null)` / `openWithPayload(payload)`) fall back to a lone mounted trigger or close gracefully with a dev warning rather than throwing.
- **DOM attributes**: preserves host `data-slot` attributes while stamping `data-surface` and `data-edge` (on **Drawer** and **Sheet**).

## Composable Parts & Key Props

Exports 9 composable parts:

- `ResponsivePopover` — accepts `responsive`, `open`, `defaultOpen`, `onOpenChange`, `onOpenChangeComplete`, `actionsRef`, `modal`, `handle`, `triggerId`, `defaultTriggerId`, `drawerProps`, and `sheetProps`.
- `ResponsivePopoverTrigger` — preserves Base UI `render` and `nativeButton`; accepts `openOnHover`, `delay`, `closeDelay` (applied strictly on `"popover"`), plus detached `handle` / `id` / `payload`.
- `ResponsivePopoverContent` — accepts `align`, `alignOffset`, `side`, `sideOffset` (applied strictly on `"popover"`), `showCloseButton?: ResponsiveShowCloseButton<"drawer" | "sheet">` (defaults to `true` on `"sheet"` and `false` on `"drawer"`, with opt-in `true` or `{ drawer: true }` mounting a `>= 44×44px` hit-area **Drawer** close button and logical inline-end RTL alignment across adapted **Surfaces**), `closeIcon`, and `innerClassName` (merged onto the inner scrollable shell strictly on **Drawer** and **Sheet**, never leaked onto host `PopoverContent`).
- `ResponsivePopoverHeader`, `ResponsivePopoverTitle`, `ResponsivePopoverDescription` — header and accessible naming slots.
- `ResponsivePopoverBody`, `ResponsivePopoverFooter` — normalized scrolling and footer slots across all 3 **Surfaces** (matching `ResponsiveDialogBody` and `ResponsiveSheetBody` geometry on adapted **Sheet** while keeping `px-4 py-4` on **Drawer** and zero double-padding on host `PopoverContent`), paired with CSS `:has()` fallback for unstructured drop-in content.
- `ResponsivePopoverClose` — delegates to `Popover.Close` (`@base-ui/react/popover`), `DrawerClose`, or `SheetClose`.

## Base UI Quick Start Peer CSS & Mobile Drawer Hygiene

Base UI recommends adding the following peer CSS rules to your application's global stylesheet for reliable iOS Safari stacking and backdrop isolation:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

When resolved to `"drawer"`, `ResponsivePopover` unconditionally wraps host `<DrawerContent>` in `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** with a scrollable inner container (`min-h-0 flex-1`) and CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`).

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/popover`, `@/components/ui/drawer`, and `@/components/ui/sheet` untouched.
- **Missing stock sub-part fill (ADR-0002)**: imports `Popover.Close` directly from `@base-ui/react/popover` because stock `shadcn/ui` `Popover` does not export a close wrapper.
- **Omitted low-level parts**: `Portal`, `Overlay`, and `Arrow` are intentionally omitted to keep host `*Content` wrappers unmodified; stock `*Content` does not forward `Portal` `container` or `keepMounted`.
- **Non-modal & `trap-focus` Sheet CSS `:has(~)` (ADR-0015)**: **Sheet** always renders 100% unmodified host `<SheetContent>`, stamping `data-non-modal=""` whenever `modal !== true` so `responsive-overlay`'s manifest `"css"` `:has(~)` rule hides stock `SheetOverlay` cleanly across all presets.
- **Drawer `snapPoints`**: guarded strictly to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on `"left"` | `"right"`.
