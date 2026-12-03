# ResponsiveHeader, useScrollState & useNavIndicator

Zero-CLS morphing responsive header system with 5 opinionated presets, orthogonal visual axes across a **Breakpoint × Scroll × Landmarks** matrix built on the canonical **Resolution Cascade**, `"inline"` and `"overlay"` **Header Flow**, strictly opt-in **Header Density**, accessible retraction with **Retraction Lock**, native + extensible **Nav Indicator**, and standalone zero-dependency `useScrollState` and `useNavIndicator` hooks. Installs zero `motion/react`, zero icon libraries, and zero overlay or menu dependencies.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- `ResponsiveHeader` does not require or overwrite any stock host primitive (stock `shadcn/ui` ships no `header` host primitive; see [ADR-0010](../adr/0010-responsive-header-morphing-and-leaf-boundaries.md)). When composing adaptive navigation with `ResponsiveNavigationMenu` or stock `NavigationMenu`, those host primitives (`navigation-menu`, `accordion`, `drawer`, `sheet`) are resolved from your project's configured `base-*` style and never overwritten.

## Installation

Install `ResponsiveHeader` (automatically includes `use-scroll-state`, `use-nav-indicator`, and `header-retraction-lock-context`):

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-header
```

Runnable demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/responsive-header-demo
```

Standalone zero-dependency hooks (install without pulling `responsive-header`, `@base-ui/react`, `cn`, or any UI component):

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/use-scroll-state
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/use-nav-indicator
```

## Usage

`<ResponsiveHeader>` works standalone with zero wrapper boilerplate (auto-wrapping its internal contexts when `<ResponsiveHeaderProvider>` is omitted). Wrap `<ResponsiveHeader>` and `<ResponsiveHeaderInset>` inside `<ResponsiveHeaderProvider>` when page content or siblings need shared layout metadata (`--header-scroll-padding-top`, `useResponsiveHeaderLayout`) with zero scroll re-renders on `<ResponsiveHeaderInset>`:

```tsx
import { Button } from "@/components/ui/button"
import {
  ResponsiveHeader,
  ResponsiveHeaderActions,
  ResponsiveHeaderBar,
  ResponsiveHeaderBrand,
  ResponsiveHeaderInset,
  ResponsiveHeaderNav,
  ResponsiveHeaderNavItem,
  ResponsiveHeaderNavLink,
  ResponsiveHeaderNavList,
  ResponsiveHeaderProvider,
} from "@/components/ui/responsive-header"

export function Example() {
  return (
    <ResponsiveHeaderProvider preset="morph-pill" flow="overlay">
      <ResponsiveHeader>
        <ResponsiveHeaderBar>
          <ResponsiveHeaderBrand render={<a href="/" />}>
            Acme
          </ResponsiveHeaderBrand>
          <ResponsiveHeaderNav aria-label="Primary navigation">
            <ResponsiveHeaderNavList>
              <ResponsiveHeaderNavItem>
                <ResponsiveHeaderNavLink href="/features" active>
                  Features
                </ResponsiveHeaderNavLink>
              </ResponsiveHeaderNavItem>
              <ResponsiveHeaderNavItem>
                <ResponsiveHeaderNavLink href="/pricing">
                  Pricing
                </ResponsiveHeaderNavLink>
              </ResponsiveHeaderNavItem>
              <ResponsiveHeaderNavItem>
                <ResponsiveHeaderNavLink href="/docs">
                  Docs
                </ResponsiveHeaderNavLink>
              </ResponsiveHeaderNavItem>
            </ResponsiveHeaderNavList>
          </ResponsiveHeaderNav>
          <ResponsiveHeaderActions>
            <Button size="sm">Get started</Button>
          </ResponsiveHeaderActions>
        </ResponsiveHeaderBar>
      </ResponsiveHeader>

      <ResponsiveHeaderInset>
        <section id="hero" className="pt-24">
          Hero content
        </section>
        <section
          id="pricing"
          className="scroll-mt-(--header-scroll-padding-top)"
        >
          Pricing content
        </section>
      </ResponsiveHeaderInset>
    </ResponsiveHeaderProvider>
  )
}
```

## Presets, Orthogonal Axes & Breakpoint × Scroll × Landmarks Matrix

### 5 Opinionated Presets

Pick a preset and override any individual orthogonal axis cleanly:

| Preset            | **Header Behavior** | **Header Flow** | **Header Chrome** (`atTop` → `scrolled`) | **Header Fill** (`atTop` → `scrolled`) | `border` (`atTop` → `scrolled`) | `shadow` (`atTop` → `scrolled`) |
| ----------------- | ------------------- | --------------- | ---------------------------------------- | -------------------------------------- | ------------------------------- | ------------------------------- |
| `"solid"` _(def)_ | `"sticky"`          | `"inline"`      | `"full"` → `"full"`                      | `"solid"` → `"solid"`                  | `"hairline"` → `"hairline"`     | `"none"` → `"sm"`               |
| `"glass"`         | `"sticky"`          | `"inline"`      | `"full"` → `"full"`                      | `"glass"` → `"glass"`                  | `"hairline"` → `"hairline"`     | `"none"` → `"sm"`               |
| `"morph-pill"`    | `"sticky"`          | `"overlay"`     | `"full"` → `"pill"`                      | `"transparent"` → `"glass"`            | `"none"` → `"hairline"`         | `"none"` → `"md"`               |
| `"floating-pill"` | `"sticky"`          | `"overlay"`     | `"pill"` → `"pill"`                      | `"glass"` → `"glass"`                  | `"hairline"` → `"hairline"`     | `"sm"` → `"md"`                 |
| `"minimal"`       | `"retractable"`     | `"inline"`      | `"full"` → `"full"`                      | `"transparent"` → `"solid"`            | `"none"` → `"hairline"`         | `"none"` → `"none"`             |

### Orthogonal Axes & Type-Level Scroll Invariance

- **Breakpoint-only axes** (accept a flat value or a mobile-first **Breakpoint** map; invariant across scroll states at the type level so layout-shifting `position` toggles cannot be expressed):
  - `preset`: `"solid" | "glass" | "morph-pill" | "floating-pill" | "minimal"`
  - `behavior` (**Header Behavior**): `"static" | "sticky" | "retractable"`
  - `flow` (**Header Flow**): `"inline" | "overlay"`
- **Breakpoint × Scroll × Landmarks axes** (accept a flat value, a scroll map `{ atTop?, scrolled?, landmarks? }`, or a **Breakpoint** map of either):
  - `chrome` (**Header Chrome**): `"full" | "contained" | "pill"`
  - `fill` (**Header Fill**): `"transparent" | "solid" | "glass"`
  - `border`: `"none" | "hairline"`
  - `shadow`: `"none" | "sm" | "md"`
  - `topOffset`: `"none" | "sm" | "md"`
  - `density` (**Header Density**, opt-in): `"xs" | "sm" | "md" | "lg"`

### Resolution Cascade & Anti-Impossible-State Guards

- **Single compiled Breakpoint table**: all **Breakpoint** inputs compile through the repository's canonical `compileBreakpointCascade` + `createBreakpointConfigCache` engine and are read via a single `useCompiledBreakpointValue` call. Passing flat or scroll-only values registers **zero** `matchMedia` listeners; SSR resolves deterministically via `ssrBreakpoint`.
- **Scroll & Scroll Landmark precedence**: at runtime, `passedLandmarks` is scanned in reverse declaration order (the lowest passed **Scroll Landmark** in the page wins) before falling back to `scrolled ? axis.scrolled : axis.atTop`.
- **Anti-impossible-state normalization**:
  - When `topOffset` is omitted, it derives automatically from **Header Chrome** (`"pill"` → `"md"`, otherwise `"none"`).
  - Explicit non-`"none"` `topOffset` combined with `chrome="full"` clamps to `"none"` with a deduplicated development warning.
  - Overriding `fill="transparent"` cancels any preset-inherited `shadow` unless `shadow` is explicitly provided.

## Header Flow (`"inline"` vs `"overlay"`), Zero-CLS Morphing & Anchor Clearance

- **Double-layer morphing shell (0 CLS)**:
  - Outer `<header>` (`ResponsiveHeader`) stays at `z-40` (strictly under stock Base UI portals at `z-50`), sets `pointer-events-none` (so floating pill gutters and retracted tracks never intercept page clicks), and remains strictly free of `transform`, `backdrop-filter`, `will-change`, and `contain`.
  - Inner `ResponsiveHeaderBar` restores `pointer-events-auto` (disabled when retracted), creates a local stacking context via `isolation: isolate`, and transitions bounded `max-width` (`100%` ↔ bounded pill length), bounded `border-radius` (`1.5rem`, never `9999px`), `--header-bar-height`, and compositor-only `translate3d`.
  - Background fill, constant-radius `backdrop-filter`, hairline border, and shadow live on an internal `aria-hidden="true"` sibling layer (`data-slot="responsive-header-backdrop"`) animated strictly via `opacity`—eliminating per-frame blur convolutions and shadow repaints.
- **`"inline"` Header Flow**: `<header>` reserves vertical space in normal document flow and locks its outer track height to the `atTop` track height (`--header-track-height`), guaranteeing 0 CLS on `<main>` even if opt-in **Header Density** changes on scroll.
- **`"overlay"` Header Flow**: `<header>` renders as `sticky top-0 h-0 overflow-visible` (`relative` when `behavior="static"`), letting hero sections start at `y = 0` without negative margins and working uniformly across `window`, custom `overflow-y: auto` scroll containers, and Lenis v1.x. Avoid `overflow-x-hidden` on sticky ancestors; use `overflow-x-clip`.
- **Local `--header-scroll-padding-top` anchor clearance**: `<ResponsiveHeader>` and `<ResponsiveHeaderInset>` expose a local `--header-scroll-padding-top` CSS custom property derived from scroll-invariant layout state (zero `<html>` mutation, zero scroll re-renders). Apply `scroll-mt-(--header-scroll-padding-top)` to `#section` anchor elements so in-page anchor navigation clears sticky and floating-pill headers cleanly.
- **Single-owner `safeAreaTop`**: defaults to `true` when observing `window` and `false` inside custom scroll containers, bleeding full-width fills beneath notched status bars and offsetting floating pills cleanly.

## Container Sizing vs Opt-In Header Density

Container geometry and internal **Header Density** are strictly decoupled:

- **Default (when `density` is omitted)**: `data-density` is absent on `<header>`. Resizing the header width or height with standard Tailwind classes (for example `className="max-w-7xl h-16"`) never resizes internal typography, icons, brand marks, or action buttons.
- **Opt-in Header Density (`"xs" | "sm" | "md" | "lg"`)**: configurable globally, per scroll state (`{ atTop: "lg", scrolled: "sm" }`), per **Scroll Landmark**, or per **Breakpoint**. Applies local Tailwind v4 CSS tokens (`--header-bar-height`, `--header-px`, `--header-gap`, `--header-text` consumed via `text-(length:--header-text)`, `--header-control-h`, `--header-control-px`, `--header-icon-size`, `--header-brand-height`) scoped under `group-data-[density]/header:*` with:
  - Zero `transform: scale()` (preserving crisp text antialiasing and exact hit boxes).
  - Zero `:root`/`.dark` `cssVars` injected into global CSS.
  - Per-slot class overrides that win cleanly over density defaults.
  - Coarse-pointer hit-area expansion (`>= 44px`) on `ResponsiveHeaderNavLink` in `"xs"` and `"sm"` **Header Density** so dense links stay comfortable to tap.

## Composable Parts, Context Hooks & Base UI `useRender` Parity

### 11 Public Sub-Components

- `ResponsiveHeaderProvider` — optional shared provider separating scroll-invariant layout context from discrete scroll context.
- `ResponsiveHeader` — outer `<header>` landmark (`z-40`, `group/header`, `aria-label` omitted by default for implicit `banner` role, `inert` without `aria-hidden` when retracted, provides `HeaderRetractionLockContext` exclusively to its own subtree).
- `ResponsiveHeaderBar` — inner morphing shell (`isolation: isolate`) owning the internal `aria-hidden` `data-slot="responsive-header-backdrop"` layer.
- `ResponsiveHeaderBrand` — brand slot (`<div>` by default, composable via `render`, e.g. `render={<a href="/" />}`).
- `ResponsiveHeaderNav` — `<nav>` wrapper coordinating the native **Nav Indicator** (and optional `<ResponsiveHeaderNavIndicator>` registration).
- `ResponsiveHeaderNavList` — `<ul>` hosting top-level items and default `::before` **Nav Indicator** rendering.
- `ResponsiveHeaderNavItem` — `<li>` wrapper inside `ResponsiveHeaderNavList`.
- `ResponsiveHeaderNavLink` — interactive `<a>` link with `active` (`data-active`, `aria-current="page"`) and coarse-pointer `>= 44px` hit-area expansion under `"xs"`/`"sm"` **Header Density**.
- `ResponsiveHeaderNavIndicator` — optional custom renderer escape hatch mounted inside `<ResponsiveHeaderNav>` (outside `<ul>`).
- `ResponsiveHeaderActions` — right-aligned action group slot.
- `ResponsiveHeaderInset` — `<main>` companion reading only `useResponsiveHeaderLayout()` (zero re-renders during scroll) and exposing `--header-scroll-padding-top`, `data-header-behavior`, and `data-header-flow`.

### 2 Context Hooks (Anti-Re-Render Split)

- `useResponsiveHeaderLayout()` — returns scroll-invariant layout state (`behavior`, `flow`, `container`, `trackHeightDensity`, `maxScrollTopOffset`, `safeAreaTop`). Consumers such as `<ResponsiveHeaderInset>` incur **zero** re-renders during scroll.
- `useResponsiveHeaderScroll()` — returns discrete scroll state, lock state, and resolved visual axes (`scrolled`, `retracted`, `locked`, `direction`, `thresholds`, `landmarks`, `passedLandmarks`, `activeLandmark`, `chrome`, `fill`, `border`, `shadow`, `topOffset`, `density`).

### Base UI `useRender`, `data-*` Attributes & Accessible Retraction

- Every DOM-rendering sub-component (all 10 except `ResponsiveHeaderProvider`) supports Base UI's `render` prop in both element form (`render={<NextLink href="/docs" />}`) and function form (`render={(props, state) => ...}`), stamps `data-slot="responsive-header*"`, and uses presence-based Base UI `data-*` booleans (`data-scrolled`, `data-retracted`, `data-locked`, `data-active`, `data-visible`, `data-instant`) alongside short axis attributes on `<header>` (`data-preset`, `data-behavior`, `data-flow`, `data-chrome`, `data-fill`, `data-border`, `data-shadow`, `data-top-offset`, optional `data-density`, optional `data-landmark`).
- When `behavior="retractable"`, retraction is suppressed whenever explicit `retractionLocked` is `true`, any descendant holds a **Retraction Lock** via `HeaderRetractionLockContext`, or keyboard focus resides inside `<header>` (`hasFocusWithin`). While retracted, `<header>` sets `inert` (never `aria-hidden`) so focus cannot enter hidden controls. Under `prefers-reduced-motion: reduce`, `motion-reduce:transition-none` disables spatial morphing, retraction, and indicator transitions.

## Nav Indicator (Native & Extensible)

`ResponsiveHeaderNav` enables a 100% native CSS/DOM **Nav Indicator** by default:

- **Default `::before` rendering (zero React re-renders, zero extra DOM nodes)**: `ResponsiveHeaderNavList` renders the highlight as a `::before` pseudo-element on `<ul>` driven by `--nav-indicator-x`, `--nav-indicator-y`, `--nav-indicator-w`, and `--nav-indicator-h` (`left-0 top-0` + `translate3d` + explicit `width`/`height`, never `scaleX`/`scaleY`), preserving HTML5/`axe-core` `list` semantics, crisp `border-radius`, and identical LTR/RTL geometry.
- **Interaction priority & stability**: tracks `"pointer"` (ignoring `pointerType === "touch"`) → `"focus"` (`:focus-visible`) → `"popup"` (`[data-popup-open]` for Base UI `safePolygon`) → `"active"` → `"idle"`. First appearance and resize re-measurements apply `data-indicator-instant` (opacity-only transition cleared after double `rAF`) so the highlight fades in place instead of sliding from `(0, 0)`. Stays aligned across `ResizeObserver`, `document.fonts?.ready`, and targeted `MutationObserver` updates (`data-popup-open`, `data-active`, `aria-current`).
- **`activePolicy`**:
  - `"separate"` _(default)_: transient hover/focus/popup indicator while active links keep independent persistent styling.
  - `"rest"`: indicator rests on the active link on mount and returns to it on leave.
  - `"none"`: ignores active links.
- **Custom renderer escape hatch (`<ResponsiveHeaderNavIndicator>`)**: mount `<ResponsiveHeaderNavIndicator>` inside `<ResponsiveHeaderNav>` as a sibling of `<ResponsiveHeaderNavList>` (outside `<ul>` to keep `<ul>` valid). It automatically disables `::before` on the list via layout-effect context registration, switches the measurement frame to `<nav>`, subscribes via `useSyncExternalStore` (isolating re-renders to that single leaf), and passes `{ visible, instant, rect, reason }` to `render`.
- **Imperative escape hatch (`onIndicatorChange`)**: pass `onIndicatorChange` to `<ResponsiveHeaderNav>`, `<ResponsiveNavigationMenuList>`, or `useNavIndicator` to drive external imperative animation engines with zero React re-renders.

```tsx
<ResponsiveHeaderNav
  indicatorActivePolicy="rest"
  onIndicatorChange={(state) => {
    // Optional imperative animation bridge (zero React re-renders)
  }}
>
  <ResponsiveHeaderNavIndicator
    render={(props, state) => (
      <span
        {...props}
        style={{
          ...props.style,
          transform: state.rect
            ? `translate3d(${state.rect.x}px, ${state.rect.y}px, 0)`
            : undefined,
        }}
      />
    )}
  />
  <ResponsiveHeaderNavList>...</ResponsiveHeaderNavList>
</ResponsiveHeaderNav>
```

## Composing with ResponsiveNavigationMenu & Stock NavigationMenu

### DRY Composition with `ResponsiveNavigationMenu`

`ResponsiveHeader` never re-invents adaptive mobile navigation; compose `<ResponsiveNavigationMenu>` directly inside `<ResponsiveHeaderBar>`:

```tsx
import { MenuIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  ResponsiveHeader,
  ResponsiveHeaderActions,
  ResponsiveHeaderBar,
  ResponsiveHeaderBrand,
} from "@/components/ui/responsive-header"
import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuPanel,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"

export function HeaderWithResponsiveMenu() {
  return (
    <ResponsiveHeader preset="morph-pill" behavior="retractable">
      <ResponsiveHeaderBar>
        <ResponsiveHeaderBrand render={<a href="/" />}>
          Acme
        </ResponsiveHeaderBrand>
        <ResponsiveNavigationMenu
          aria-label="Primary navigation"
          responsive={{ base: "drawer", md: "navigation-menu" }}
        >
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" size="sm" />}
          >
            <MenuIcon data-icon="inline-start" aria-hidden="true" />
            Menu
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuPanel>
            <ResponsiveNavigationMenuList indicator>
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
        <ResponsiveHeaderActions>
          <Button size="sm">Sign in</Button>
        </ResponsiveHeaderActions>
      </ResponsiveHeaderBar>
    </ResponsiveHeader>
  )
}
```

When mounted inside `<ResponsiveHeader>`, `ResponsiveNavigationMenu` automatically:

1. Acquires a **Retraction Lock** across hover-opened popups, portaled keyboard focus, **Drawer**, and **Sheet** **Surfaces**.
2. Switches desktop `NavigationMenuPositioner` to `positionMethod="fixed"` inside sticky and retractable headers, eliminating `0.35s` scroll lag.
3. Activates the shared **Nav Indicator** strictly on top-level `"navigation-menu"` lists when `indicator` is enabled on `ResponsiveNavigationMenuList` (zero runtime cost on **Drawer**, **Sheet**, and nested submenus).

### Composing with Stock `shadcn/ui` `NavigationMenu`

When using unmodified stock `@/components/ui/navigation-menu` directly without `ResponsiveNavigationMenu`, compose `NavigationMenuPrimitive.Root` with unmodified host `<NavigationMenuPositioner positionMethod="fixed" />` (matching [ADR-0010](../adr/0010-responsive-header-morphing-and-leaf-boundaries.md) to avoid stock `<NavigationMenu>`'s default `positionMethod="absolute"` scroll lag inside sticky and retractable headers) and attach `useHeaderRetractionLock` and `useNavIndicator` without editing read-only host primitives:

```tsx
import { useRef, useState } from "react"
import { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu"

import {
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuPositioner,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import {
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
  useNavIndicator,
} from "@/hooks/use-nav-indicator"
import { useHeaderRetractionLock } from "@/lib/header-retraction-lock-context"
import { cn } from "@/lib/utils"

export function StockHeaderMenu() {
  const [value, setValue] = useState<string | null>(null)
  const listRef = useRef<HTMLUListElement>(null)

  useHeaderRetractionLock(value !== null)
  useNavIndicator({ listRef, syncKey: value })

  return (
    <NavigationMenuPrimitive.Root
      data-slot="navigation-menu"
      className="group/navigation-menu relative flex max-w-max flex-1 items-center justify-center"
      value={value}
      onValueChange={setValue}
    >
      <NavigationMenuList
        ref={listRef}
        className={cn(
          NAV_INDICATOR_PSEUDO_CLASS,
          NAV_INDICATOR_TRIGGER_RESET_CLASS,
        )}
      >
        <NavigationMenuItem value="products">
          <NavigationMenuTrigger>Products</NavigationMenuTrigger>
          <NavigationMenuContent>
            <NavigationMenuLink href="/products/analytics">
              Analytics
            </NavigationMenuLink>
          </NavigationMenuContent>
        </NavigationMenuItem>
        <NavigationMenuItem>
          <NavigationMenuLink href="/docs">Docs</NavigationMenuLink>
        </NavigationMenuItem>
      </NavigationMenuList>
      <NavigationMenuPositioner positionMethod="fixed" />
    </NavigationMenuPrimitive.Root>
  )
}
```

## Standalone Hooks: `useScrollState` & `useNavIndicator`

### `useScrollState` (`@/hooks/use-scroll-state`)

Zero-dependency external scroll store and hook re-rendering React strictly on discrete state changes (zero per-pixel React re-renders):

```tsx
import { useRef } from "react"

import { useScrollState } from "@/hooks/use-scroll-state"

export function ScrollSpyBar() {
  const heroRef = useRef<HTMLElement>(null)
  const pricingRef = useRef<HTMLElement>(null)
  const barRef = useRef<HTMLDivElement>(null)

  const { scrolled, retracted, direction, landmarks, activeLandmark } =
    useScrollState({
      threshold: { enter: 16, exit: 4 },
      landmarks: {
        hero: { element: heroRef, offset: 64 },
        pricing: { element: pricingRef, offset: 64 },
      },
      retract: { threshold: 80, hideDelta: 12, showDelta: 8 },
      trackDirection: true,
      range: { start: 0, end: 320 },
      cssVars: { element: barRef, prefix: "scroll", writeY: false },
    })

  return (
    <div
      ref={barRef}
      data-scrolled={scrolled ? "" : undefined}
      data-retracted={retracted ? "" : undefined}
      data-direction={direction}
      data-landmark={activeLandmark ?? undefined}
      data-hero-phase={landmarks.hero}
    />
  )
}
```

Key guarantees of `useScrollState`:

- **Pure `IntersectionObserver` fast-path**: when `threshold: false` and only `landmarks` is active (no `thresholds`, `retract`, `trackDirection`, `cssVars`, or `onProgress`), zero `scroll` listeners and zero `requestAnimationFrame` loops are attached.
- **Ref-counted passive store & overscroll clamping**: shares one `{ passive: true }` scroll listener and at most one `rAF` per frame per container, clamps `0 <= y <= maxScroll` to neutralize iOS/macOS rubber-banding, and uses monotonic `DOMHighResTimeStamp` velocity calculations.
- **Custom containers & Lenis**: omit `container` for `window`; pass a scrollable element or ref for custom scroll containers (an explicit `null` or unmounted `.current === null` ref stays safely idle rather than falling back to `window`).
- **Deterministic SSR & imperative helpers**: returns a frozen top-of-page snapshot during SSR, syncs `scrolled` and `thresholds` on hydration for browser `scrollRestoration` while never starting retracted (`retracted: false`, `direction: "idle"`), and exports `readScrollMetrics` and `subscribeScrollProgress` for non-React consumers.

### `useNavIndicator` (`@/hooks/use-nav-indicator`)

Zero-dependency sliding highlight hook exporting `useNavIndicator`, `NAV_INDICATOR_PSEUDO_CLASS`, `NAV_INDICATOR_ELEMENT_CLASS`, `NAV_INDICATOR_TRIGGER_RESET_CLASS`, `DEFAULT_NAV_INDICATOR_ITEM_SELECTOR`, `DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR`, and `IDLE_NAV_INDICATOR_STATE`. Returns `{ sync, hide, store, subscribe, getSnapshot, getServerSnapshot }`, supporting custom `itemSelector`, `activeSelector`, `activePolicy` (`"separate" | "rest" | "none"`), `measureContainerRef`, `syncKey`, `writeCssVars`, and ref-stabilized `onIndicatorChange`.

## Base UI Quick Start Peer CSS, Viewport Safe Area & Platform Notes

Include `viewport-fit=cover` in your HTML viewport meta tag so `safeAreaTop` (`env(safe-area-inset-top)`) and composed bottom **Drawers** (`env(safe-area-inset-bottom)`) clear notches and status bars on mobile devices:

```html
<meta
  name="viewport"
  content="width=device-width, initial-scale=1, viewport-fit=cover"
/>
```

Base UI recommends the following peer CSS rules in your application's global stylesheet for reliable iOS 26+ Safari stacking isolation and portaled overlays:

```css
body {
  position: relative;
}

.root {
  isolation: isolate;
}
```

## Inherited Host Primitive Boundaries & Capability Isolation

- **ADR-0010 / ADR-0002 direct Base UI `useRender` exception**: stock `shadcn/ui` ships no `header` host primitive, so `ResponsiveHeader` builds directly on `@base-ui/react/use-render` and inherits your project's Tailwind v4 / `shadcn/create` tokens without touching `@/components/ui/*` (see [ADR-0010](../adr/0010-responsive-header-morphing-and-leaf-boundaries.md)).
- **Strict capability isolation**:
  - `responsive-header` installs zero `drawer`, `sheet`, `navigation-menu`, `responsive-overlay`, `responsive-action-sheet`, `responsive-navigation-menu`, `use-input-capability`, or icon-library dependencies.
  - `use-scroll-state`, `use-nav-indicator`, and `header-retraction-lock-context` install zero npm dependencies beyond React and zero registry dependencies.
