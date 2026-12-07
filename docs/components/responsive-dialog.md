# ResponsiveDialog

3-way responsive dialog adapting across **Dialog** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint**, wrapping unmodified host `shadcn/ui` Base UI primitives with zero icon-library dependency.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`dialog`, `drawer`, `sheet`, `button`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-dialog
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-dialog-demo
```

## Usage

```tsx
import { Button } from "@/components/ui/button"
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/ui/responsive-dialog"

export function Example() {
  return (
    <ResponsiveDialog
      responsive={{
        base: { surface: "drawer", edge: "bottom" },
        sm: { surface: "sheet", edge: "right" },
        lg: "dialog",
      }}
      drawerProps={{ showSwipeHandle: true }}
    >
      <ResponsiveDialogTrigger render={<Button variant="outline" />}>
        Edit Profile
      </ResponsiveDialogTrigger>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>Edit profile</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            Update your account details.
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <ResponsiveDialogBody>
          {/* Scrollable body normalized across Dialog, Drawer, and Sheet */}
        </ResponsiveDialogBody>
        <ResponsiveDialogFooter>
          <ResponsiveDialogClose render={<Button variant="outline" />}>
            Cancel
          </ResponsiveDialogClose>
          <Button type="submit">Save</Button>
        </ResponsiveDialogFooter>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"dialog" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"dialog"` **Native Surface** at `md` and above.
- **Locked Native Surface (`responsive="base"`)**: renders `"dialog"` at every **Breakpoint** with zero `matchMedia` listeners.
- **Explicit empty map (`responsive={{}}`)**: resolves every **Breakpoint** to the **Default Fallback Surface** (**Drawer** at `"bottom"`).
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Tiers below the lowest configured **Breakpoint** fall back to the **Default Fallback Surface** (**Drawer** with `defaultEdge.drawer`).
- **No cross-Surface Edge Direction bleed**: switching **Surface** at a higher **Breakpoint** without specifying an explicit `edge` (for example `{ base: "drawer", sm: "sheet" }`) uses the new **Surface**'s own default **Edge Direction** (`"right"` for **Sheet**, `"bottom"` for **Drawer**) rather than inheriting across **Surfaces**.

## Surface & Edge Direction Behavior

Allowed **Edge Direction** tokens (`"bottom" | "top" | "left" | "right"`) attach strictly to `"drawer"` and `"sheet"` entries (TypeScript rejects attaching `edge` to `"dialog"`):

| Edge Direction | Drawer `swipeDirection` | Sheet `side` |
| -------------- | ----------------------- | ------------ |
| `"bottom"`     | `"down"`                | `"bottom"`   |
| `"top"`        | `"up"`                  | `"top"`      |
| `"left"`       | `"left"`                | `"left"`     |
| `"right"`      | `"right"`               | `"right"`    |

- **DOM attributes**: `ResponsiveDialogContent` preserves host `data-slot` attributes untouched while stamping `data-surface` (`"dialog" | "drawer" | "sheet"`) and `data-edge` (on **Drawer** and **Sheet**).
- **Zero-wrapper Native Surface**: on `"dialog"`, children render directly inside host `DialogContent` with zero extra wrapper elements so preset negative-margin footers and spacing remain identical to stock `Dialog`.
- **Single active Surface**: only the resolved **Surface** mounts in the DOM. Lifted uncontrolled `open` state survives live **Breakpoint** swaps, and `triggerRef` supplies a `finalFocus` fallback so closing after a **Surface** swap returns focus to the originating trigger. Lift uncontrolled child form state above `ResponsiveDialogContent` if it must survive cross-**Surface** swaps.

## Composable Parts & Key Props

Exports 9 composable parts:

- `ResponsiveDialog` — root controller accepting `responsive`, `open`, `defaultOpen`, `onOpenChange` (typed with the active `Dialog` | `Drawer` `ChangeEventDetails` union, honoring `eventDetails.cancel()`), `onOpenChangeComplete`, `actionsRef`, `modal` (scalar `boolean | "trap-focus"` or per-**Surface** map, defaulting to `true` on all 3 **Surfaces**), `disablePointerDismissal`, `handle` (`createResponsiveOverlayHandle<Payload>()`), `triggerId`, `defaultTriggerId`, `drawerProps` (`showSwipeHandle`, `disablePointerDismissal`, vertical-only guarded `snapPoints*`), and `sheetProps` (`disablePointerDismissal`).
- `ResponsiveDialogTrigger` — preserves Base UI `render` and `nativeButton`; supports detached `handle` + `id` + `payload`.
- `ResponsiveDialogContent` — accepts `showCloseButton?: ResponsiveShowCloseButton<"dialog" | "drawer" | "sheet">` (`boolean | Partial<Record<"dialog" | "drawer" | "sheet", boolean>>`, defaulting to `true` on `"dialog"` and `"sheet"` and `false` on **Drawer**, with explicit `true` or `{ drawer: true }` opting **Drawer** into a `>= 44×44px` hit-area close control), `closeIcon?: ReactNode`, and `innerClassName`. Close controls use logical inline-end positioning under `dir="rtl"` across all 3 **Surfaces** (preset-aware RTL flip on unmodified stock `<DialogContent>` and `<SheetContent>`, logical `end-2`/`end-3` on custom `closeIcon` and opt-in **Drawer**).
- `ResponsiveDialogHeader`, `ResponsiveDialogTitle`, `ResponsiveDialogDescription` — semantic header slots. Always mount `ResponsiveDialogTitle` (visible or `sr-only`) or pass `aria-label` / `aria-labelledby` (dev warning emitted if unnamed when open).
- `ResponsiveDialogBody` — optional scrollable body slot (`overflow-y-auto overscroll-contain`) normalizing padding and scroll across all 3 **Surfaces**; unstructured drop-in content without `ResponsiveDialogBody` still scrolls cleanly via CSS `:has()`.
- `ResponsiveDialogFooter` — accepts `showCloseButton?: boolean` (default `false`) rendering a host `Button` close control across all 3 **Surfaces**.
- `ResponsiveDialogClose` — delegates to `DialogClose` / `DrawerClose` / `SheetClose`.

## Base UI Quick Start Peer CSS & Mobile Drawer Hygiene

Base UI recommends the following peer CSS rules in your application's global stylesheet for reliable iOS Safari stacking and backdrop behavior (documented rather than injected globally by the registry):

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

Whenever `ResponsiveDialog` resolves to a **Drawer**, it unconditionally wraps host `<DrawerContent>` in Base UI's `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** with an inner flex scroll shell (`min-h-0 flex-1`) and CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))` on `edge === "bottom"`).

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: `ResponsiveDialog` wraps your project's host `@/components/ui/dialog`, `@/components/ui/drawer`, `@/components/ui/sheet`, and `@/components/ui/button` files untouched, inheriting every `shadcn/create` `base-*` visual preset automatically.
- **Omitted low-level parts**: `Portal` and `Overlay` are intentionally omitted because stock host `*Content` wrappers own their internal portal and backdrop and do not forward `Portal` `container` or `keepMounted` props.
- **Non-modal & `trap-focus` Dialog/Sheet CSS `:has(~)` (ADR-0015)**: both **Dialog** and **Sheet** render 100% unmodified stock `<DialogContent>` and `<SheetContent>` across all `modal` modes (`true`, `false`, `"trap-focus"`), stamping `data-non-modal=""` whenever `modal !== true` and hiding the sibling stock backdrop via `responsive-overlay`'s manifest `"css"` rule paired with `useTrapFocusOutsideDismiss` for `modal="trap-focus"`.
- **Stock Drawer defaults**: `showSwipeHandle` preserves stock `Drawer`'s default (`false`) unless enabled via `drawerProps={{ showSwipeHandle: true }}`, and stock `DrawerContent` omits `DrawerOverlay` under `modal="trap-focus"`.
- **Drawer `snapPoints`**: automatically guarded to vertical edges (`"bottom"` | `"top"`) and stripped on horizontal edges (`"left"` | `"right"`).
