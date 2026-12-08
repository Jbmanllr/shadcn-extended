# ResponsiveInspector & useResponsiveInspector

9-part persistent companion workspace and `useResponsiveInspector()` hook adapting across an inline docked **`<aside>` `"panel"` Native Surface**, a non-modal snap-point **Drawer**, and a zero-backdrop non-modal (or modal) **Sheet** by **Breakpoint**—with zero extra root wrapper DOM, lifted snap-point persistence, direct `Drawer.Popup` dynamic snap-point padding, detached handle support, zero `use-input-capability`, and zero `responsive-action-sheet`.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`drawer`, `sheet`, `button`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-inspector
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-inspector-demo
```

## Usage

```tsx
import { Button } from "@/components/ui/button"
import {
  ResponsiveInspector,
  ResponsiveInspectorBody,
  ResponsiveInspectorClose,
  ResponsiveInspectorContent,
  ResponsiveInspectorDescription,
  ResponsiveInspectorFooter,
  ResponsiveInspectorHeader,
  ResponsiveInspectorTitle,
  ResponsiveInspectorTrigger,
  useResponsiveInspector,
} from "@/components/ui/responsive-inspector"
import { Slider } from "@/components/ui/slider"

function SnapToggle() {
  const { state, actions } = useResponsiveInspector()
  if (!state.isVerticalSnapActive) return null
  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => actions.cycleSnapPoint()}
    >
      {state.isExpanded ? "Collapse" : "Expand"}
    </Button>
  )
}

export function Example() {
  return (
    <div className="flex min-h-96">
      <ResponsiveInspector>
        <div className="min-w-0 flex-1 p-4">
          <ResponsiveInspectorTrigger render={<Button variant="outline" />}>
            Inspect layer
          </ResponsiveInspectorTrigger>
        </div>
        <ResponsiveInspectorContent>
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>
              Layer Properties
            </ResponsiveInspectorTitle>
            <ResponsiveInspectorDescription>
              Edit properties without blocking canvas interaction.
            </ResponsiveInspectorDescription>
          </ResponsiveInspectorHeader>
          <ResponsiveInspectorBody>
            <SnapToggle />
            {/* Mark inner drag controls selectively so Drawer swipe does not hijack them */}
            <Slider data-base-ui-swipe-ignore="" defaultValue={[75]} />
          </ResponsiveInspectorBody>
          <ResponsiveInspectorFooter>
            <ResponsiveInspectorClose render={<Button variant="outline" />}>
              Close
            </ResponsiveInspectorClose>
          </ResponsiveInspectorFooter>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>
    </div>
  )
}
```

## The `responsive` Prop & Resolution Cascade

`responsive` accepts a **Breakpoint** shorthand or a per-**Breakpoint** discriminated map over `"panel" | "drawer" | "sheet"`:

- **Omitted (`undefined`)**: defaults to `responsive="md"` — non-modal bottom **Drawer** with `snapPoints={[0.3, 0.6, 1]}` below `md`, and inline docked `<aside>` `"panel"` **Native Surface** at `md` and above (and on SSR).
- **Zero extra root wrapper DOM**: `ResponsiveInspector` renders a React fragment so your flex/grid workspace container owns both the canvas sibling and the inline `<aside>` panel directly; when the inspector adapts to a portaled **Drawer** or **Sheet**, the canvas automatically expands to 100% width.
- **Mobile-first ascending Resolution Cascade**: each configured **Breakpoint** applies at `>= breakpoint` and cascades upward; switching **Surface** without an explicit `edge` resets to that **Surface**'s configured default **Edge Direction** (`"bottom"` for **Drawer**, `"right"` for **Sheet**).

## Surface, Snap Points & Companion Ergonomics

- **Non-modal companion defaults & pointer dismissal**: defaults to `modal={false}` across `"panel"`, **Drawer**, and **Sheet** (with `initialFocus={false}` on non-modal **Drawer**/**Sheet** and unmodified stock `SheetContent` hiding `SheetOverlay` via Option 2 CSS `:has(~)` per ADR-0015) so the underlying canvas or map remains clickable and scrollable. Default `disablePointerDismissal` tracks `modal === false`: non-modal companion **Surfaces** ignore outside canvas clicks, while modal **Sheet**/**Drawer** backdrops dismiss on click by default; explicit `disablePointerDismissal`, `drawerProps.disablePointerDismissal`, or `sheetProps.disablePointerDismissal` overrides always win.
- **`dismissBehavior="dismissible" | "peek-locked"`**:
  - `"dismissible"` (default): swiping past the lowest snap point, pressing `Escape`, or clicking Close dismisses the inspector and restores focus to the trigger.
  - `"peek-locked"`: scoped strictly to vertical snap-point **Drawer**s (`isVerticalSnapActive`)—prevents full swipe-to-dismiss (returning to the peek snap point without exit-style flicker) and steps down to peek on `Escape` / `CloseWatcher` while still allowing explicit close via `actions.setOpen(false)` / `actionsRef.current?.close()` / `ResponsiveInspectorClose`. On **Sheet** and horizontal **Drawer**s, `Escape` dismisses normally.
- **Selective `data-base-ui-swipe-ignore=""` on inner drag controls**: never place `data-base-ui-swipe-ignore=""` on the entire `ResponsiveInspectorBody` (which would disable Drawer dragging). Instead, apply `data-base-ui-swipe-ignore=""` selectively on horizontal or continuous drag controls such as `<Slider data-base-ui-swipe-ignore="" />`, scrubbers, or color pickers so they track pointer drags cleanly without triggering **Drawer** snap gestures.
- **Lifted snap-point persistence & keyboard accessibility**: `activeSnapPoint` persists across live resizes and can be cycled via keyboard using `useResponsiveInspector().actions.cycleSnapPoint()`.
- **Direct `Drawer.Popup` dynamic snap-point padding**: on vertical **Drawer**s, applies dynamic bottom padding (`env(safe-area-inset-bottom)` + active snap clearance) so scrollable content near the bottom of partial snap points stays reachable.
- **Detached handles**: supports `createResponsiveOverlayHandle<Payload>()` so clicking different canvas nodes updates the inspector payload in place without closing or re-animating the panel.

## Composable Parts & Hook

Exports 9 composable parts and 1 context hook:

- `ResponsiveInspector` — accepts `responsive`, `open`, `defaultOpen`, `onOpenChange`, `onOpenChangeComplete`, `modal`, `disablePointerDismissal`, `snapPoints`, `snapPoint`, `defaultSnapPoint`, `onSnapPointChange`, `snapToSequentialPoints`, `dismissBehavior`, `actionsRef`, `handle`, `triggerId`, `defaultTriggerId`, `panelProps`, `drawerProps` (`showSwipeHandle`, `disablePointerDismissal`), and `sheetProps` (`disablePointerDismissal`).
- `ResponsiveInspectorTrigger` — supports inline and detached `handle` / `id` / `payload`, delegating `"panel"` rendering to `@base-ui/react/button` with `nativeButton={false}`, `disabled`, keyboard Enter/Space, and `data-popup-open` parity with `DrawerTrigger` / `SheetTrigger`.
- `ResponsiveInspectorContent` — renders `<aside data-slot="responsive-inspector-panel">` on `"panel"`, host `DrawerContent` on `"drawer"`, and unmodified host `SheetContent` (with `data-non-modal=""` CSS `:has(~)` backdrop hiding when `modal !== true`) on `"sheet"`, stamping `data-surface` and `data-edge`. Accepts `showCloseButton?: ResponsiveShowCloseButton<"panel" | "drawer" | "sheet">` (defaults to `true` on `"panel"` and `"sheet"`, `false` on `"drawer"`) and `closeIcon`, using logical inline-end (`end-3` / RTL) close positioning and `>= 44×44px` close hit areas on **Drawer** and coarse-pointer `"panel"` / **Sheet**.
- `ResponsiveInspectorHeader`, `ResponsiveInspectorTitle`, `ResponsiveInspectorDescription`, `ResponsiveInspectorBody`, `ResponsiveInspectorFooter`, `ResponsiveInspectorClose` — `"panel"` Header and Footer delegate to unmodified host `SheetHeader` and `SheetFooter` (preserving `shrink-0` and close-button `pe-12` clearance), and `"panel"` Close delegates to `@base-ui/react/button`.
- `useResponsiveInspector()` — returns `{ state, actions }` where `state` exposes `open`, `surface`, `edge`, `resolvedModal`, `dismissBehavior`, `snapPoints`, `activeSnapPoint`, `isVerticalSnapActive`, `isExpanded`, and `isAtMinSnapPoint`, and `actions` exposes `setOpen`, `setSnapPoint`, and `cycleSnapPoint`.

## Base UI Quick Start Peer CSS, Viewport Safe Area & Platform Notes

Include `viewport-fit=cover` in your HTML viewport meta tag so bottom **Drawer** safe-area clearance (`env(safe-area-inset-bottom)`) activates on notched devices:

```html
<meta
  name="viewport"
  content="width=device-width, initial-scale=1, viewport-fit=cover"
/>
```

Base UI recommends the following peer CSS rules in your application's global stylesheet for reliable iOS 26+ Safari modal **Drawer** backdrops and stacking isolation:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

- **Base UI non-passive `touchmove` on persistent non-modal Drawers**: Base UI registers a non-passive `touchmove` listener on open **Drawers** (including persistent non-modal snap-point **Drawers**) to arbitrate vertical drag gestures against inner scrollable containers. Keep canvas pan/zoom handlers scoped to the canvas element outside the **Drawer** popup, and mark interactive inner drag controls selectively with `data-base-ui-swipe-ignore=""`.
- **Android `CloseWatcher` single-cancel behavior**: when `dismissBehavior="peek-locked"` or custom `onOpenChange` calls `details.cancel()` on `reason: "close-watcher"`, Chromium's `CloseWatcher` API honors canceling a single hardware Back gesture, while a second consecutive Back press without an intervening user activation inside the document may bypass cancellation natively.

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/drawer`, `@/components/ui/sheet`, and `@/components/ui/button` files untouched.
- **Capability isolation**: installs zero `use-input-capability` and zero `responsive-action-sheet`.
- **Non-modal Sheet CSS `:has(~)` & `"panel"` button exceptions (ADR-0002 / ADR-0015)**: **Sheet** always renders 100% unmodified host `SheetContent` (hiding `SheetOverlay` via `data-non-modal=""` CSS `:has(~)` when `modal !== true`). `"panel"` Trigger and Close delegate to `@base-ui/react/button` (ADR-0002 Exception #5) for `nativeButton={false}`, `disabled`, keyboard Enter/Space, and `data-popup-open` parity outside Dialog/Sheet root contexts.
- **Drawer `snapPoints`**: guarded strictly to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on horizontal edges (`"left"` | `"right"`).
