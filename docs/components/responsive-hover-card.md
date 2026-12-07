# ResponsiveHoverCard & ResponsiveLinkHoverCard

2-axis **Breakpoint** × **Input Capability** overlay adapting across **HoverCard** (`"hover-card"` **Native Surface**), **Popover**, **Drawer**, and **Sheet**. Separates non-link entity cards (`ResponsiveHoverCard`) from `<a href>` link previews (`ResponsiveLinkHoverCard`), coordinating all four **Surfaces** through a single overlay controller directly over unmodified host primitives with zero double-tap traps.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- Official host primitives (`hover-card`, `popover`, `drawer`, `sheet`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-hover-card
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-hover-card-demo
```

## Usage

```tsx
import { Button } from "@/components/ui/button"
import {
  ResponsiveHoverCard,
  ResponsiveHoverCardBody,
  ResponsiveHoverCardClose,
  ResponsiveHoverCardContent,
  ResponsiveHoverCardDescription,
  ResponsiveHoverCardFooter,
  ResponsiveHoverCardHeader,
  ResponsiveHoverCardTitle,
  ResponsiveHoverCardTrigger,
  ResponsiveLinkHoverCard,
} from "@/components/ui/responsive-hover-card"

export function Example() {
  return (
    <>
      {/* Non-link entity card: HoverCard on fine md+, Popover on coarse md+, Drawer < md */}
      <ResponsiveHoverCard>
        <ResponsiveHoverCardTrigger render={<Button variant="outline" />}>
          @ada_lovelace
        </ResponsiveHoverCardTrigger>
        <ResponsiveHoverCardContent>
          <ResponsiveHoverCardHeader>
            <ResponsiveHoverCardTitle>Ada Lovelace</ResponsiveHoverCardTitle>
            <ResponsiveHoverCardDescription>
              Analytical Engine researcher
            </ResponsiveHoverCardDescription>
          </ResponsiveHoverCardHeader>
          <ResponsiveHoverCardBody>
            Maintains core mathematical algorithms.
          </ResponsiveHoverCardBody>
          <ResponsiveHoverCardFooter>
            <ResponsiveHoverCardClose render={<Button variant="outline" />}>
              Close
            </ResponsiveHoverCardClose>
          </ResponsiveHoverCardFooter>
        </ResponsiveHoverCardContent>
      </ResponsiveHoverCard>

      {/* Link preview: HoverCard on fine pointers, direct native link navigation on coarse touch */}
      <ResponsiveLinkHoverCard>
        <ResponsiveHoverCardTrigger href="https://base-ui.com">
          Base UI Docs
        </ResponsiveHoverCardTrigger>
        <ResponsiveHoverCardContent>
          <ResponsiveHoverCardTitle>Base UI</ResponsiveHoverCardTitle>
          <ResponsiveHoverCardBody>
            Unstyled accessible React primitives.
          </ResponsiveHoverCardBody>
        </ResponsiveHoverCardContent>
      </ResponsiveLinkHoverCard>
    </>
  )
}
```

## 2-Axis Resolution: Breakpoint × Input Capability

`ResponsiveHoverCard` and `ResponsiveLinkHoverCard` resolve their active **Surface** in two stages (ADR-0003):

1. **Stage 1 (**Breakpoint** **Resolution Cascade**)**: resolves `responsive` over `"hover-card" | "drawer" | "sheet"`. If Stage 1 resolves to **Drawer** or **Sheet**, that viewport **Surface** wins regardless of **Input Capability**.
2. **Stage 2 (**Input Capability** refinement when Stage 1 is `"hover-card"`)**:
   - On fine pointers (`inputCapability === "fine"`): renders host **HoverCard** (`PreviewCard`) **Native Surface** preserving stock `delay` and `w-64` styling.
   - On coarse pointers (`inputCapability === "coarse"`): resolves `coarseSurface` (`"hover-card" | "popover" | "drawer" | "sheet"`).

Defaults by explicit root:

- **`ResponsiveHoverCard`** (non-link entity cards): defaults `responsive="md"` and `coarseSurface="popover"`, rendering a `<button type="button">` trigger when no custom `render` is provided.
- **`ResponsiveLinkHoverCard`** (`<a href>` link previews): defaults `responsive="base"` and `coarseSurface="hover-card"` (zero `MediaQueryStore` listeners by default) so coarse touch taps follow `<a href>` directly with zero double-tap trap. When opted into an adapted **Surface** (e.g. `responsive="md" coarseSurface="popover"`), plain taps open the preview while modifier clicks (`Cmd`/`Ctrl`/middle-click) still open the link natively; always include a reachable `<a href>` inside `ResponsiveHoverCardContent`.

## Surface & Edge Direction Behavior

- **Single 4-Surface controller**: `ResponsiveHoverCard` and `ResponsiveLinkHoverCard` own a single `useResponsiveOverlayController` directly over host `HoverCard`, `Popover` (with `Popover.Close` modal trap support and `w-64` width), `Drawer` (`ResponsiveDrawerContentShell` + `VirtualKeyboardProvider`), and `Sheet` (`ResponsiveSheetContentShell` wrapping unmodified host `SheetContent` + CSS `:has(~)` non-modal backdrop hiding per ADR-0015), with per-**Surface** `modal` defaults (`{ "hover-card": false, popover: false, drawer: true, sheet: true }`) and zero controller contention across live **Surface** swaps.
- **No cross-Surface Edge Direction bleed**: **Edge Direction** tokens (`"bottom" | "top" | "left" | "right"`) attach strictly to `"drawer"` and `"sheet"` entries.
- **DOM attributes**: stamps `data-surface` (`"hover-card" | "popover" | "drawer" | "sheet"`) and `data-edge` (on **Drawer** and **Sheet**) while preserving host `data-slot` attributes.
- **Detached handles**: supports `createResponsiveOverlayHandle<Payload>()` with anchored anchor-id resolution across all four **Surfaces**.

## Composable Parts & Key Props

Exports 10 composable parts (2 roots + 8 shared children):

- `ResponsiveHoverCard` — non-link entity card root accepting `responsive`, `coarseSurface`, `open`, `defaultOpen`, `onOpenChange`, `onOpenChangeComplete`, `actionsRef`, `modal`, `handle`, `triggerId`, `defaultTriggerId`, `drawerProps`, and `sheetProps`.
- `ResponsiveLinkHoverCard` — `<a href>` link preview root with the same prop contract and link-safe defaults (`responsive="base"`, `coarseSurface="hover-card"`).
- `ResponsiveHoverCardTrigger` — accepts anchor attributes (`href`, `target`, `rel`, `download`, `hrefLang`, `ping`, `referrerPolicy`) on `ResponsiveLinkHoverCard` (merged for both element and function `render` props across `"popover"`, **Drawer**, and **Sheet**), `delay`, `closeDelay`, `render`, `nativeButton`, and detached `handle` / `id` / `payload`.
- `ResponsiveHoverCardContent` — accepts `align`, `alignOffset`, `side`, `sideOffset` (applied on floating **Surfaces** `"hover-card"` and `"popover"`), `showCloseButton?: ResponsiveShowCloseButton<"drawer" | "sheet">` (defaults to `true` on `"sheet"` and `false` on `"drawer"`, with opt-in **Drawer** `>= 44×44px` close hit area and logical inline-end RTL alignment), `closeIcon`, and `innerClassName`.
- `ResponsiveHoverCardHeader`, `ResponsiveHoverCardTitle`, `ResponsiveHoverCardDescription`, `ResponsiveHoverCardBody`, `ResponsiveHoverCardFooter`, `ResponsiveHoverCardClose` — normalized header, accessible naming, scroll body, footer, and close slots across all 4 **Surfaces**.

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

## Inherited Host Primitive Boundaries

- **Unmodified host wrapping**: wraps your project's host `@/components/ui/hover-card`, `@/components/ui/popover`, `@/components/ui/drawer`, and `@/components/ui/sheet` untouched.
- **Omitted low-level parts**: `Portal`, `Overlay`, and `Arrow` are intentionally omitted because stock host `*Content` wrappers own their internal portal and backdrop.
- **Drawer `snapPoints`**: guarded strictly to vertical **Edge Directions** (`"bottom"` | `"top"`) and stripped on horizontal edges (`"left"` | `"right"`).
