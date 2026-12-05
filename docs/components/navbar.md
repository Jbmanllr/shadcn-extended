# Navbar

Unified 4-edge responsive navigation bar (`top`, `bottom`, `left`, `right`) built on `@base-ui/react/use-render` with 6 opinionated presets, effective-edge TypeScript narrowing, **Breakpoint × Scroll × Threshold × Direction × Scroll Landmark** axis resolution, a zero-CLS double-layer opacity-only backdrop, **Bar Item Display**, static landmark deduplication, 2D **Nav Indicator**, Safari 26 post-transition hiding, and **Retraction Lock** coordination.

## Prerequisites

- Requires a `shadcn/ui` **Base UI** project (`base-*` style in `components.json`, such as `base-nova` or `base-vega`) targeting `@base-ui/react`.
- `Navbar` does not overwrite any stock host primitive ([ADR-0012](../adr/0012-unified-4-edge-navbar-and-shared-bar-primitives.md)) and installs zero `drawer`, `sheet`, `sidebar`, `navigation-menu`, `accordion`, `responsive-navigation-menu`, `use-input-capability`, `motion/react`, or icon-library dependencies.

## Installation

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/navbar
```

Runnable 5-view demo:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/navbar-demo
```

Standalone zero-dependency shared hooks and leaves:

```bash
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/use-scroll-state
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/use-nav-indicator
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/bar-retraction-lock-context
pnpm dlx shadcn@latest add Jbmanllr/shadcn-extended/use-virtual-keyboard
```

## Usage

`<Navbar>` works standalone (auto-wrapping its internal split contexts) or inside `<NavbarProvider>` + `<NavbarLayout>` + `<NavbarInset>` for 4-edge 0-CLS grids, custom scroll containers, and zero scroll re-renders on page content:

```tsx
import { Button } from "@/components/ui/button"
import {
  Navbar,
  NavbarActions,
  NavbarBrand,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
} from "@/components/ui/navbar"

export function Example() {
  return (
    <NavbarProvider
      edge={{ base: "bottom", md: "left" }}
      preset={{ base: "floating-pill", md: "rail" }}
      landmark="navigation"
    >
      <NavbarLayout>
        <Navbar aria-label="Primary">
          <NavbarContent>
            <NavbarBrand>Acme</NavbarBrand>
            <NavbarNav>
              <NavbarList>
                <NavbarItem>
                  <NavbarLink href="/home" active>
                    <NavbarLabel>Home</NavbarLabel>
                  </NavbarLink>
                </NavbarItem>
                <NavbarItem>
                  <NavbarLink href="/projects">
                    <NavbarLabel>Projects</NavbarLabel>
                  </NavbarLink>
                </NavbarItem>
              </NavbarList>
            </NavbarNav>
            <NavbarActions>
              <Button size="sm">New</Button>
            </NavbarActions>
          </NavbarContent>
        </Navbar>
        <NavbarInset>
          <main>Page content</main>
        </NavbarInset>
      </NavbarLayout>
    </NavbarProvider>
  )
}
```

## 4-Edge × 6-Preset Matrix & Effective-Edge Narrowing

| Preset                | Default Edge | **Bar Behavior** | **Bar Flow** | **Bar Chrome** (`atTop` → `scrolled`) | **Bar Fill** (`atTop` → `scrolled`) | `border` (`atTop` → `scrolled`) | `shadow` (`atTop` → `scrolled`) |
| --------------------- | ------------ | ---------------- | ------------ | ------------------------------------- | ----------------------------------- | ------------------------------- | ------------------------------- |
| `"solid"` _(default)_ | `"top"`      | `"pinned"`       | `"inline"`   | `"full"` → `"full"`                   | `"solid"` → `"solid"`               | `"hairline"` → `"hairline"`     | `"none"` → `"sm"`               |
| `"glass"`             | `"top"`      | `"pinned"`       | `"inline"`   | `"full"` → `"full"`                   | `"glass"` → `"glass"`               | `"hairline"` → `"hairline"`     | `"none"` → `"sm"`               |
| `"morph-pill"`        | `"top"`      | `"pinned"`       | `"overlay"`  | `"full"` → `"pill"`                   | `"transparent"` → `"glass"`         | `"none"` → `"hairline"`         | `"none"` → `"md"`               |
| `"floating-pill"`     | `"top"`      | `"pinned"`       | `"overlay"`  | `"pill"` → `"pill"`                   | `"glass"` → `"glass"`               | `"hairline"` → `"hairline"`     | `"sm"` → `"md"`                 |
| `"minimal"`           | `"top"`      | `"retractable"`  | `"inline"`   | `"full"` → `"full"`                   | `"transparent"` → `"solid"`         | `"none"` → `"hairline"`         | `"none"` → `"none"`             |
| `"rail"`              | `"left"`     | `"pinned"`       | `"inline"`   | `"full"` → `"full"`                   | `"solid"` → `"solid"`               | `"hairline"` → `"hairline"`     | `"none"` → `"none"`             |

| **Edge Direction** | `orientation`  | Inward `popupSide` | Permitted **Bar Flow**                                                   | Permitted **Bar Behavior**                                   | Edge-Specific Capabilities & Exclusions                                                                                                                                                                                                   |
| ------------------ | -------------- | ------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"top"`            | `"horizontal"` | `"bottom"`         | `"inline" \| "overlay"` (`"overlay"` when `toggleable`)                  | `"static" \| "pinned" \| "retractable" \| "toggleable"`      | Supports `chrome="contained"`; excludes `railMode`, `minimizable`, `visibility="minimized"`, and `keyboardBehavior`.                                                                                                                      |
| `"bottom"`         | `"horizontal"` | `"top"`            | `"overlay"` (mandatory)                                                  | `"pinned" \| "retractable" \| "minimizable" \| "toggleable"` | Supports `minimizable` (`minimize`), `visibility="minimized"`, and `keyboardBehavior`; excludes `flow="inline"`, `behavior="static"`, `chrome="contained"`, and `railMode`.                                                               |
| `"left"`           | `"vertical"`   | `"right"`          | `"inline" \| "overlay"` (`"overlay"` when `retractable` or `toggleable`) | `"static" \| "pinned" \| "retractable" \| "toggleable"`      | Supports **Navigation Rail** (`railMode`: `"icon" \| "collapsed" \| "expanded"`, default `"icon"` on `chrome="pill"` else `"collapsed"`); excludes `chrome="contained"`, `minimizable`, `visibility="minimized"`, and `keyboardBehavior`. |
| `"right"`          | `"vertical"`   | `"left"`           | `"inline" \| "overlay"` (`"overlay"` when `retractable` or `toggleable`) | `"static" \| "pinned" \| "retractable" \| "toggleable"`      | Identical vertical rail capabilities to `"left"`, placed visually in column 2 via CSS Grid when `flow="inline"` while keeping constant DOM order (`Navbar` before `NavbarInset`).                                                         |

- **Effective-edge narrowing (`edge ?? preset.defaultEdge ?? "top"`):** Static effective edges reject impossible combinations at compile time (for example, `preset="rail"` with `railMode="expanded"` compiles cleanly when `edge` is omitted, while `railMode` on `"top"`/`"bottom"`, `flow="inline"` / `behavior="static"` / `chrome="contained"` on `"bottom"`, `behavior="minimizable"` / `visibility="minimized"` / `scrollBehavior="minimizable"` off `"bottom"`, `behavior="retractable"` on inline `"left"`/`"right"`, and `flow="inline"` with `behavior="toggleable"` fail typechecking).
- **Responsive Breakpoint maps:** Both `edge` and `preset` accept **Breakpoint** maps on the canonical **Resolution Cascade**. Preset-originated edge coercions apply silently; explicit contradictory consumer props emit a deduplicated development warning before normalizing.

## Scroll Visibility Precedence, Landmarks & Safari 26 Hiding

- **Deterministic axis precedence:** `landmarks` (last passed **Scroll Landmark**) → `thresholds` (last passed named threshold in declared order) → `scrollingDown` / `scrollingUp` (auto-enabling direction tracking) → `scrolled` → `atTop`.
- **`BarVisibility` (`"visible" | "retracted" | "minimized" | "auto"`):** `"auto"` defers to automatic **Bar Behavior**; explicit values supersede directional retraction while still respecting **Retraction Lock** (`retractionLocked || BarRetractionLockContext || hasFocusWithin`).
- **Static `landmark` (`"navigation" | "banner" | "none"`):** Emits zero hardcoded `aria-label="Navigation"` defaults, warns once in development if a navigation landmark lacks an accessible name or includes `"navigation"`, and automatically deduplicates nested `<nav>` in `NavbarNav` (adding `role="group"` on the deduplicated `<div>` strictly when an explicit label is supplied without an explicit `role`).
- **Safari 26 Liquid Glass hiding lifecycle:** Retracted and hidden bars apply `inert` on the outer `Navbar` track immediately and post-transition HTML `hidden` (`display: none`) strictly on `NavbarContent` (and sibling accessories) after filtered `transform` `transitionend` or a computed-style-bounded fallback timeout—starting directly with `inert` + `hidden` on initial hidden mounts and clearing `data-starting-style` on the next animation frame on re-entry (`prefers-reduced-motion: reduce` completes immediately).

## Split Contexts, Bar Item Display & 2D Nav Indicator

- **Four public contexts:** `useNavbarLayout()`, `useNavbarDisclosure()`, `useNavbarActions()`, and `useNavbarScroll()` isolate scroll updates so `NavbarLayout` and `NavbarInset` incur zero re-renders on scroll.
- **Navigation Rail (`railMode`):** `"icon"`, `"collapsed"`, and `"expanded"` across **Breakpoints** on `left` and `right` edges use locally overridable Tailwind v4 width tokens (`--navbar-rail-icon-width` `64px`, `--navbar-rail-collapsed-width` `80px`, `--navbar-rail-expanded-width` `240px`, zero `:root` globals), derive default **Bar Item Display** (`"icon"` → `"icon"`, `"collapsed"` → `"stacked"`, `"expanded"` → `"icon-label"`), hide `<NavbarLabel>` inside `<NavbarBrand>`, `<NavbarAccessory>`, and `<NavbarActions>` via `sr-only` in `railMode="collapsed"` while preserving visible stacked `<NavbarLink>` destination labels, place `edge="right"` `flow="inline"` visually in column 2 via CSS Grid while keeping constant DOM order (`Navbar` before `NavbarInset`), and keep `NavbarList` (`<ul>`) as the single scrollable vertical rail container with focus-ring clearance.
- **Bar Item Display (`itemDisplay`), Narrow Viewports, `NavbarLabel`, `NavbarBadge`, & `NavbarSeparator`:** `"icon-label"`, `"stacked"`, `"icon"` (`sr-only` label), and `"label"` (hiding only the leading icon directly preceding `NavbarLabel`, preserving trailing chevrons) work uniformly across `NavbarLink`, stock `Button`, stock `NavigationMenu`, and `ResponsiveNavigationMenu`. For narrow viewports, configure responsive `itemDisplay` (for example `itemDisplay={{ base: "icon", sm: "icon-label" }}` on top bars or `itemDisplay={{ base: "icon", sm: "stacked" }}` on bottom bars with accessories) as the primary adaptation; `edge="top"` `<NavbarList>` also provides a defensive horizontal scroll safety net (`overflow-x-auto` with focus-ring clearance, never applied to `edge="bottom"`). When centering a custom horizontal `<NavbarList>`, use `justify-center-safe` instead of plain `justify-center` so overflowing leading items stay reachable in Chromium and WebKit (whereas `edge="bottom"`'s `justify-around` stays safe at `0`). Zero-dependency `NavbarBadge` (`dot`, `count`, `max` default `99` → `"99+"`, `children`, `srLabel`) switches via group CSS between corner-anchored dots/counters (`icon`/`stacked` and `data-minimized`) and inline `ms-auto` pills (`icon-label`/`label` and `railMode="expanded"`). Zero-dependency `NavbarSeparator` (`@base-ui/react/separator`) auto-inverts its orientation from `useNavbarLayout().orientation` (`data-vertical:self-center` in horizontal bars), accepts explicit `orientation` overrides, and hides when minimized.
- **Dual-`Navbar` Offset Merging & WCAG 2.2 SC 2.4.11 Focus Clearance:** Nested `NavbarProvider` instances inherit sibling edges' offsets and additively accumulate stacked same-edge offsets (offsetting the inner stacked bar along that edge), emitting all non-zero merged `--navbar-offset-{top,bottom,left,right}` tokens on the innermost `NavbarLayout` and `NavbarInset` even without an outer `NavbarLayout`. `NavbarInset` reserves bottom clearance (`--navbar-offset-bottom`) without adding top/left/right padding in `flow="overlay"` and applies local `scroll-padding-*` when scrolling inside a custom container; `syncDocumentScrollPadding` defaults to `true` on `window` (opt-out via `false`), synchronizing active-edge `scrollPadding*` on `document.documentElement` with per-edge reference counting and clean restoration.
- **2D Nav Indicator:** Defaults `indicatorActivePolicy` to `"separate"` on `top` and `"rest"` on `bottom`/`left`/`right` (resetting active `NavbarLink` background under `"rest"`), snaps instantaneously (`sync({ instant: true })`) on structural transitions (`edge`, `orientation`, `railMode`, `itemDisplay`, `minimized`), and supports custom `<NavbarIndicator>` renderers including scrollable vertical rails.

## Minimizable Bottom Bars (iOS 26), `NavbarAccessory` & Virtual Keyboard

- **`behavior="minimizable"` (`edge="bottom"` only):** Reuses the scroll-state retraction state machine with iOS 26 defaults (`threshold: 64`, `revealAtTop: 32`, `hideDelta: 16`, `showDelta: 10`, `minVelocity: 0`, `showOnScrollUp: true`, configurable via `minimize`), never applies `inert` or `hidden` while minimized, selects visible items strictly via CSS `:has()` (active `data-active` or `aria-current="page"` item with automatic `:first-child` fallback so the pill is never empty), honors per-slot `minimizeBehavior` (`"auto" | "keep" | "hide"`) on `NavbarItem`, `NavbarBrand`, `NavbarActions`, and `NavbarAccessory`, compacts `icon-label` and `stacked` **Bar Item Display** to `icon` while preserving `label`, intercepts taps on the minimized pill via capture-phase `pointerdown` → `click` to expand without route reloads or stale pointer-focus locks, and re-expands immediately on keyboard `Tab` focus entry.
- **4-edge dual-scope `NavbarAccessory`:** Automatically distinguishes sibling-of-`<NavbarContent>` (`inContent === false`, supporting `placement`: `"trailing" | "leading" | "above" | "below"` with its own double-layer backdrop, safe-area/retraction/`inert`/post-transition `hidden`/virtual-keyboard handling, `>= 16px` input text sizing, bottom `above -> inline` CSS Grid collapse beside a minimized pill without unmounting, and `order-first` repositioning on single-tree `bottom <-> left` transitions) from inside-`<NavbarContent>` **Navigation Rail** placement (`inContent === true`, rendering between `NavbarBrand` and `NavbarNav` without a double backdrop while exposing `data-rail-mode` and `state.railMode` in `render` to morph between circular FAB and Extended FAB).
- **Virtual Keyboard (`keyboardBehavior` on `edge="bottom"` & standalone `use-virtual-keyboard`):**
  - `Navbar` defaults `keyboardBehavior` to `"hide"` (applying `inert` + post-transition `hidden` only when an external editable control outside `Navbar` and sibling `NavbarAccessory` is focused while an on-screen keyboard is open: `inset >= 120px`, `navigator.virtualKeyboard.boundingRect.height > 0`, or `window.innerHeight` reduction `>= 150px` at constant `innerWidth`; focusing an internal input inside `Navbar` or `NavbarAccessory` keeps the bar visible and temporarily tracks passively in `"lift"` mode). `"lift"` applies passive zero-re-render DOM writes (`--navbar-keyboard-inset` + `data-keyboard-open`), disables transform transition lag while open, and zeroes `--navbar-safe-area-bottom` to eliminate 34px iOS double safe-area padding across both `full` and `pill` chromes; `"none"` attaches zero `visualViewport` listeners.
  - Standalone `use-virtual-keyboard` (`useVirtualKeyboard`, `computeKeyboardInset`, `isVirtualKeyboardEditableTarget`, `VisualViewportLike`) installs with zero non-React npm or registry dependencies, guards against pinch-zoom (`scale > 1.01`) and orientation/viewport-width shifts, writes a configurable `cssVarName` with zero React re-renders by default (`subscribeKeyboardOpen: false`), and is shared DRY with `ResponsiveActionBar`.

## Toggleable Lifecycle, `createNavbarHandle()` & Focus Management

- **Controlled / uncontrolled `behavior="toggleable"`:** Supports `open`, `defaultOpen` (default `false`), cancelable `onOpenChange(open, details)` invoked before uncontrolled state mutation (`reason`: `"trigger-press" | "close-press" | "escape-key" | "shortcut" | "imperative-action" | "none"`, `cancel()`), `onOpenChangeComplete(open)`, and `scrollBehavior` (`"pinned" | "retractable" | "minimizable"`, calling `reveal()` automatically on `open: false -> true`).
- **Global LIFO `Escape` & opt-in `shortcut`:** `closeOnEscape` defaults to `true` via `keyboard-shortcut-store` (`preventDefault: false`), yielding to editable targets and child overlays holding a **Retraction Lock** while unwinding in LIFO order alongside `ResponsiveActionBar`. `shortcut` is strictly opt-in (`undefined` by default) so it never collides with stock `Sidebar` (`Cmd/Ctrl+B`) or `ResponsiveCommand` (`Cmd/Ctrl+K`).
- **Ambient vs handle-wired triggers (`createNavbarHandle()`):** `createNavbarHandle()` returns a `NavbarHandle` exposing strictly its public imperative and external-store surface (`open`, `close`, `toggle`, `reveal`, `expand`, `minimize`, `isOpen`, `subscribe`, `getSnapshot`, `getServerSnapshot`). Ambient context-wired `NavbarTrigger` and `NavbarClose` return `null` on non-`toggleable` **Breakpoints** (resolved via `ssrBreakpoint`). Detached `createNavbarHandle()` triggers stay mounted across SSR and hydration with `data-toggleable`, execute safe no-op clicks when non-`toggleable`, override any ambient `NavbarProvider` for cross-bar triggers, and pair cleanly with responsive visibility utilities such as `md:hidden`. Default `NavbarTrigger` and icon-only `NavbarClose` buttons expand to `>= 44×44px` hit areas on coarse pointers while keeping a compact `32px` visual height.
- **Keyboard-safe focus (`focusOnOpen="auto"`):** Moves focus into the bar strictly on keyboard open (`Enter`/`Space` or `shortcut`), never stealing focus on touch tap or mouse click, and restores focus to `triggerRef` on voluntary dismissal (`"close-press"`, `"escape-key"`, `"shortcut"`) only when focus was inside the bar.

## Zero-Coupling Compositions: Menus, Tooltips & Stock `Sidebar`

- **`ResponsiveNavigationMenu` & stock `NavigationMenu`:** Compose `ResponsiveNavigationMenu` directly inside `NavbarContent` for automatic 4-edge **Retraction Lock**, `positionMethod="fixed"`, inward `popupSide`, vertical `ResponsiveNavigationMenuList` layout on `left`/`right`, and nested `<nav>` deduplication (`role="group"` on labelled deduplicated `<div>` roots). When composing stock `NavigationMenu` directly inside `Navbar`, pair `<Navbar landmark="banner">` with `<NavigationMenu aria-label="Primary">` (or pass `render={<div />}` to `NavigationMenu` inside `landmark="navigation"`) to avoid nested `<nav>` landmarks.
- **Icon-only tooltips (`HybridActionTooltip`, never `HybridTooltip` on links):** Wrap icon-only `NavbarLink` items in `HybridActionTooltip` + `HybridActionTooltipTrigger` (`render={<NavbarLink href="..." />}`) with `HybridTooltipContent side={useNavbarLayout().popupSide}` so desktop hover shows inward tooltips while coarse touch taps navigate immediately without hijacking navigation into a popover or pulling `tooltip` / `use-input-capability` into `navbar`:

```tsx
import { Compass } from "lucide-react"
import {
  HybridActionTooltip,
  HybridActionTooltipTrigger,
  HybridTooltipContent,
} from "@/components/ui/hybrid-tooltip"
import {
  NavbarItem,
  NavbarLabel,
  NavbarLink,
  useNavbarLayout,
} from "@/components/ui/navbar"

export function RailDestination() {
  const { popupSide } = useNavbarLayout()
  return (
    <NavbarItem>
      <HybridActionTooltip>
        <HybridActionTooltipTrigger render={<NavbarLink href="/explore" />}>
          <Compass aria-hidden="true" />
          <NavbarLabel>Explore</NavbarLabel>
        </HybridActionTooltipTrigger>
        <HybridTooltipContent side={popupSide}>Explore</HybridTooltipContent>
      </HybridActionTooltip>
    </NavbarItem>
  )
}
```

- **Three read-only stock `Sidebar` patterns (zero coupling, aligned on `768px` `md`):**
  1. **Desktop `Sidebar` (`md+`) + mobile bottom `Navbar` (`md:hidden`):** Render stock `Sidebar` (`z-10`) alongside `<Navbar edge="bottom" className="md:hidden" aria-label="Primary">` (`z-40`) and place `<NavbarInset>` (`<div>`) inside `<SidebarInset>` (`<main>`) so the page keeps a single `<main>` landmark with zero hamburger button on mobile.
  2. **Mobile bottom `Navbar` + 5th "More" item opening stock `Sidebar` `Sheet`:** Invoke `const { openMobile, setOpenMobile } = useSidebar()` from a 5th item in the mobile bottom `Navbar` (`setOpenMobile(true)`) to open stock `Sidebar`'s mobile `Sheet` (`z-50 > z-40`), passing `retractionLocked={openMobile}` to `<Navbar>` so the bottom bar holds a **Retraction Lock** while the drawer sheet is open.
  3. **Desktop `SidebarTrigger` + mobile `NavbarTrigger` (`Cmd/Ctrl+B` shortcut coexistence):** Pair `<SidebarTrigger className="hidden md:inline-flex" />` with a handle-wired `<NavbarTrigger handle={mobileNavHandle} className="md:hidden" />` controlling `<Navbar handle={mobileNavHandle} edge="bottom" behavior="toggleable" className="md:hidden">`. Stock `SidebarProvider` binds `Cmd/Ctrl+B` globally (`useSidebar().toggleSidebar`), so leave `Navbar`'s `shortcut` omitted (`undefined`, the default) or bind a distinct shortcut (such as `"mod+shift+m"`) so desktop `Cmd/Ctrl+B` and mobile `Navbar` disclosure never collide.

## Canonical 14 Real-World Scenarios

All 14 configurations are verified in browser tests and interactively inspectable in the local `#playground/navbar` showcase (`pnpm dev`):

| #      | Scenario                                                                   | Canonical `Navbar` Configuration & Composition                                                                                                                                                                                                                                                                          |
| ------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1**  | **Hero marketing `morph-pill`**                                            | `preset="morph-pill"`, `flow="overlay"`, `landmark="banner"`, `landmarks` map, optional `density`, composed with `NavbarBrand`, `NavbarNav` / `NavbarLink`, `NavbarLabel`, and `NavbarActions`.                                                                                                                         |
| **2**  | **SaaS / Docs top bar with `ResponsiveNavigationMenu`**                    | `edge="top"`, `behavior="retractable"`, `landmark="banner"`, composing `ResponsiveNavigationMenu` directly inside `NavbarContent` (`positionMethod="fixed"`, `popupSide="bottom"`, 2D **Nav Indicator**, automatic **Retraction Lock**).                                                                                |
| **3**  | **iOS 26 Liquid Glass mobile floating pill**                               | `edge="bottom"`, `preset="floating-pill"`, `itemDisplay="icon"`, `NavbarLink` + `NavbarLabel` + `NavbarBadge` counters/dots, default `"rest"` **Nav Indicator** policy, `>= 44x44px` coarse-pointer targets.                                                                                                            |
| **4**  | **Retractable mobile reading bottom bar**                                  | `edge="bottom"`, `behavior="retractable"`, default `keyboardBehavior="hide"`, Safari 26 `inert` + post-transition `hidden`.                                                                                                                                                                                             |
| **5**  | **Minimizable iOS 26 bottom pill with `NavbarAccessory`**                  | `edge="bottom"`, `behavior="minimizable"`, paired with sibling `NavbarAccessory` (`placement="trailing"` search/FAB and/or `placement="above"` mini-player collapsing inline) and `NavbarSeparator`.                                                                                                                    |
| **6**  | **On-demand `toggleable` bar on any edge**                                 | `edge="bottom"` (or `top`/`left`/`right`), `behavior="toggleable"`, `defaultOpen={false}`, opt-in `shortcut`, global LIFO `closeOnEscape`, `focusOnOpen="auto"`, `NavbarTrigger`, and `NavbarClose`.                                                                                                                    |
| **7**  | **Floating lateral rail retracted by scroll or landmarks**                 | `edge="right"` (or `"left"`), `flow="overlay"`, `chrome="pill"`, using `behavior="retractable"` or declarative `visibility` (`atTop`, `scrolled`, named `thresholds`, `landmarks`, `scrollingDown`/`scrollingUp`).                                                                                                      |
| **8**  | **Anchored vertical Navigation Rail (`left` or `right`)**                  | `NavbarProvider` with `preset="rail"` (`defaultEdge: "left"`, or explicit `edge="right"`), `flow="inline"`, `railMode="collapsed"` (`"icon"` / `"expanded"`), inner FAB `NavbarAccessory` above scrollable `NavbarList`, `NavbarLayout` + `NavbarInset`, optional `HybridActionTooltip` and `ResponsiveNavigationMenu`. |
| **9**  | **Material 3 single-tree adaptive transition (`bottom` ↔ `left`)**         | `NavbarProvider` with `edge={{ base: "bottom", md: "left" }}`, `chrome={{ base: "pill", md: "full" }}`, `flow={{ base: "overlay", md: "inline" }}`, inside `NavbarLayout` + `NavbarInset` (zero unmount, instant 2D indicator snap, `order-first` `NavbarAccessory` reordering).                                        |
| **10** | **Single-tree adaptive transition (`bottom` ↔ `top`)**                     | `NavbarProvider` with `edge={{ base: "bottom", md: "top" }}`, `chrome={{ base: "pill", md: "full" }}`, static `landmark="navigation"`, inside `NavbarLayout` + `NavbarInset`.                                                                                                                                           |
| **11** | **Dual independent `Navbar` instances + cross-bar `createNavbarHandle()`** | Nested `NavbarProvider`s on distinct edges (or stacked same-edge) emitting merged `--navbar-offset-*` tokens on the innermost `NavbarLayout`/`NavbarInset`, with `createNavbarHandle()` wiring a `NavbarTrigger` inside the top bar to a `toggleable` bottom bar.                                                       |
| **12** | **Stock `Sidebar` desktop + mobile bottom `Navbar`**                       | Host stock `Sidebar` (`md+`, `z-10`) + `Navbar` on `edge="bottom"` (`className="md:hidden"`, `z-40`) + `NavbarInset` (`<div>`) inside `SidebarInset` (`<main>`).                                                                                                                                                        |
| **13** | **Stock `Sidebar` desktop + mobile bottom `Navbar` "More" sheet**          | 5th `NavbarItem` button invokes `useSidebar().setOpenMobile(true)` (`z-50 > z-40`) while passing `retractionLocked={openMobile}` to `Navbar`.                                                                                                                                                                           |
| **14** | **Stock `Sidebar` desktop + mobile `NavbarTrigger` (`toggleable`)**        | Desktop `SidebarTrigger` (`hidden md:inline-flex`, stock `Cmd/Ctrl+B` preserved) paired with handle-wired `NavbarTrigger` (`md:hidden`) opening a `bottom` `toggleable` `Navbar`.                                                                                                                                       |
