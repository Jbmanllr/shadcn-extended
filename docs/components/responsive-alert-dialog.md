# ResponsiveAlertDialog

Strict-lock 3-way confirmation overlay adapting across **AlertDialog** (**Native Surface**), **Drawer**, and **Sheet** by **Breakpoint**, wrapping unmodified host `shadcn/ui` Base UI primitives with zero transitive icon-library dependency and zero `use-input-capability` dependency.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`alert-dialog`, `drawer`, `sheet`, `button`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-alert-dialog
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-alert-dialog-demo
```

## Usage

```tsx
import { Button } from "@/components/ui/button"
import {
  ResponsiveAlertDialog,
  ResponsiveAlertDialogAction,
  ResponsiveAlertDialogCancel,
  ResponsiveAlertDialogContent,
  ResponsiveAlertDialogDescription,
  ResponsiveAlertDialogFooter,
  ResponsiveAlertDialogHeader,
  ResponsiveAlertDialogTitle,
  ResponsiveAlertDialogTrigger,
} from "@/components/ui/responsive-alert-dialog"

export function Example() {
  return (
    <ResponsiveAlertDialog
      responsive={{
        base: { surface: "drawer", edge: "bottom" },
        sm: { surface: "sheet", edge: "right" },
        lg: "alert-dialog",
      }}
    >
      <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
        Delete project
      </ResponsiveAlertDialogTrigger>
      <ResponsiveAlertDialogContent>
        <ResponsiveAlertDialogHeader>
          <ResponsiveAlertDialogTitle>
            Delete project?
          </ResponsiveAlertDialogTitle>
          <ResponsiveAlertDialogDescription>
            This permanently removes the project and all deployments.
          </ResponsiveAlertDialogDescription>
        </ResponsiveAlertDialogHeader>
        <ResponsiveAlertDialogFooter>
          <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
          <ResponsiveAlertDialogAction>
            Confirm delete
          </ResponsiveAlertDialogAction>
        </ResponsiveAlertDialogFooter>
      </ResponsiveAlertDialogContent>
    </ResponsiveAlertDialog>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts either a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"alert-dialog" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: uses `responsiveConfig.defaultResponsive` (`"md"` by default, editable in `@/lib/responsive-config.ts` or overridable per subtree via `<ResponsiveProvider>`).
- **Shorthand (e.g. `responsive="md"`)**: renders the **Default Fallback Surface** (**Drawer** at `"bottom"`) below `md` and the `"alert-dialog"` **Native Surface** at `md` and above.
- **Locked Native Surface (`responsive="base"`)**: renders `"alert-dialog"` at every **Breakpoint** with zero `matchMedia` listeners.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward to larger unspecified tiers. Tiers below the lowest configured **Breakpoint** fall back to the **Default Fallback Surface** (**Drawer** with `defaultEdge.drawer`).
- **No cross-Surface Edge Direction bleed**: switching **Surface** at a higher **Breakpoint** without an explicit `edge` resets to the new **Surface**'s own default **Edge Direction** (`"right"` for **Sheet**, `"bottom"` for **Drawer**).

## Zero-Bypass Modal Lock & Accessibility Guarantees

`ResponsiveAlertDialog` enforces strict confirmation semantics across all three **Surfaces** so destructive prompts cannot be dismissed accidentally:

- **Zero-drag-flash Drawer lock**: on **Drawer**, `ResponsiveAlertDialogContent` stamps `data-base-ui-swipe-ignore=""` directly on the popup, sets `disablePointerDismissal={true}`, forces `showSwipeHandle={false}`, and strips `snapPoints` so touch drags never translate the popup or flash `[data-ending-style]`.
- **Locked Sheet & AlertDialog**: on **Sheet**, forces `disablePointerDismissal={true}`, `modal={true}`, and `showCloseButton={false}` (omitting the corner close `X`).
- **`role="alertdialog"` parity**: enforces `role="alertdialog"` across `"alert-dialog"`, **Drawer**, and **Sheet**.
- **WAI-ARIA `Cancel` `initialFocus`**: automatically focuses `ResponsiveAlertDialogCancel` on open across all three **Surfaces** (unless the consumer passes an explicit `initialFocus` override or an autofocused confirmation input).
- **Explicit Escape & async lock**: `Escape` dismissal can be blocked during in-flight async mutations via `onOpenChange={(nextOpen, details) => { if (!nextOpen && isPending) details.cancel() }}`.
- **Android `CloseWatcher` behavior**: on Android Chrome where hardware Back fires a `CloseWatcher` cancel event, Base UI emits `reason: "close-watcher"` (and `Escape` emits `reason: "escape-key"`). Calling `details.cancel()` inside `onOpenChange` cancels that single gesture; per Chromium's `CloseWatcher` anti-abuse model, a subsequent consecutive Back press without an intervening user activation inside the page may still close the watcher natively, so keep async confirmation mutations fast and visually clear while pending.
- **Detached multi-row handles**: supports `createResponsiveOverlayHandle<Payload>()` for table/list confirmation dialogs without mounting one dialog per row.

## Composable Parts & Key Props

Exports 10 composable parts:

- `ResponsiveAlertDialog` — accepts `responsive`, `open`, `defaultOpen`, `onOpenChange`, `onOpenChangeComplete`, `actionsRef`, `handle` (`createResponsiveOverlayHandle<Payload>()`), `triggerId`, and `defaultTriggerId` (intentionally omits `modal`, `disablePointerDismissal`, `drawerProps`, and `sheetProps` so modal lock cannot be weakened).
- `ResponsiveAlertDialogTrigger` — preserves Base UI `render` and `nativeButton`; supports detached `handle`, `id`, and `payload`, and composes cleanly inside `<ResponsiveActionBarAction render={<ResponsiveAlertDialogTrigger />} />`.
- `ResponsiveAlertDialogContent` — accepts `size?: "default" | "sm"` (on `"alert-dialog"`) and `innerClassName` (merged onto the inner scrollable shell on **Drawer** and **Sheet**, ignored on `"alert-dialog"`), stamps `data-surface` and `data-edge`, and intentionally omits `showCloseButton` and `closeIcon`.
- `ResponsiveAlertDialogHeader`, `ResponsiveAlertDialogMedia`, `ResponsiveAlertDialogTitle`, `ResponsiveAlertDialogDescription` — semantic confirmation header and media slots.
- `ResponsiveAlertDialogFooter` — normalized footer alignment across all 3 **Surfaces**.
- `ResponsiveAlertDialogAction` — wraps host `Button` (does not auto-close unless wired to state or `handle.close()` for async confirmation flows).
- `ResponsiveAlertDialogCancel` — delegates to host `AlertDialogCancel`, `DrawerClose`, or `SheetClose` rendered with host `Button`, receiving WAI-ARIA `initialFocus` automatically.

## Base UI Quick Start Peer CSS, Viewport Safe Area & Mobile Drawer Hygiene

Add `viewport-fit=cover` to your HTML viewport meta tag so bottom **Drawer** safe-area clearance (`env(safe-area-inset-bottom)`) activates on notched devices:

```html
<meta
  name="viewport"
  content="width=device-width, initial-scale=1, viewport-fit=cover"
/>
```

Base UI also recommends the following peer CSS rules in your application's global stylesheet for reliable iOS 26+ Safari modal **Drawer** backdrops and stacking isolation:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

Whenever `ResponsiveAlertDialog` resolves to a **Drawer**, it unconditionally wraps host `<DrawerContent>` in `<Drawer.VirtualKeyboardProvider>` across all four **Edge Directions** so typed-confirmation inputs remain visible above the mobile software keyboard with CSS-gated bottom clearance (`max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))`).

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/alert-dialog`, `@/components/ui/drawer`, `@/components/ui/sheet`, and `@/components/ui/button` files untouched.
- **Capability isolation**: installs zero `use-input-capability` and zero transitive icon-library packages from `shadcn-extended`.
- **Omitted low-level parts**: `Portal` and `Overlay` are intentionally omitted because stock host `*Content` wrappers own their internal portal and backdrop.
