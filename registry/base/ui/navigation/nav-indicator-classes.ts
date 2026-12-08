/**
 * Shared Tailwind v4 `::before` pseudo-element classes for native CSS/DOM
 * Nav Indicator rendering on `NavbarList` and `ResponsiveNavigationMenuList`.
 *
 * Uses physical `left-0 top-0`, `translate3d`, and explicit `width`/`height`
 * (never `scaleX`/`scaleY`) for uniform LTR/RTL geometry and crisp border radius.
 */
export const NAV_INDICATOR_PSEUDO_CLASS =
  "relative isolate before:pointer-events-none before:absolute before:top-0 before:left-0 before:-z-1 before:h-(--nav-indicator-h,0px) before:w-(--nav-indicator-w,0px) before:rounded-lg before:bg-muted before:opacity-0 before:content-[''] before:[transform:translate3d(var(--nav-indicator-x,0px),var(--nav-indicator-y,0px),0)] motion-safe:before:transition-[transform,width,height,opacity] motion-safe:before:duration-200 motion-safe:before:ease-out data-[indicator-visible]:before:opacity-100 motion-safe:data-[indicator-instant]:before:transition-opacity motion-reduce:before:transition-none forced-colors:before:border forced-colors:before:border-[Highlight]"

/**
 * Shared Tailwind v4 element classes for custom Nav Indicator elements
 * (such as `<NavbarIndicator>`), mirroring `NAV_INDICATOR_PSEUDO_CLASS`
 * geometry, transform, and scoped transitions.
 */
export const NAV_INDICATOR_ELEMENT_CLASS =
  "pointer-events-none absolute top-0 left-0 -z-1 h-(--nav-indicator-h,0px) w-(--nav-indicator-w,0px) rounded-lg bg-muted opacity-0 [transform:translate3d(var(--nav-indicator-x,0px),var(--nav-indicator-y,0px),0)] motion-safe:transition-[transform,width,height,opacity] motion-safe:duration-200 motion-safe:ease-out data-[visible]:opacity-100 motion-safe:data-[instant]:transition-opacity motion-reduce:transition-none forced-colors:border forced-colors:border-[Highlight]"

/**
 * Scoped hover/focus/popup-open background reset for top-level navigation
 * triggers and links when a Nav Indicator is active on the list container.
 * Portaled `NavigationMenuContent` links sit outside the `<ul>` and remain
 * unaffected.
 */
export const NAV_INDICATOR_TRIGGER_RESET_CLASS =
  "**:data-[slot=navigation-menu-trigger]:hover:bg-transparent **:data-[slot=navigation-menu-trigger]:focus:bg-transparent **:data-[slot=navigation-menu-trigger]:data-popup-open:bg-transparent **:data-[slot=navigation-menu-trigger]:data-popup-open:hover:bg-transparent **:data-[slot=navigation-menu-trigger]:data-open:bg-transparent **:data-[slot=navigation-menu-trigger]:data-open:hover:bg-transparent **:data-[slot=navigation-menu-trigger]:data-open:focus:bg-transparent **:data-[slot=navigation-menu-link]:hover:bg-transparent **:data-[slot=navigation-menu-link]:focus:bg-transparent **:data-[slot=navigation-menu-link]:data-active:hover:bg-transparent **:data-[slot=navigation-menu-link]:data-active:focus:bg-transparent **:data-[slot=navbar-link]:hover:bg-transparent **:data-[slot=navbar-link]:focus:bg-transparent **:data-[slot=navbar-link]:data-active:hover:bg-transparent **:data-[slot=navbar-link]:data-active:focus:bg-transparent"

/**
 * Scoped resting active-link background reset applied when `activePolicy="rest"`
 * so the sliding Nav Indicator provides the sole active highlight without
 * stacking a second translucent background fill on top-level links.
 */
export const NAV_INDICATOR_REST_ACTIVE_RESET_CLASS =
  "**:data-[slot=navbar-link]:data-active:bg-transparent **:data-[slot=navbar-link]:aria-[current]:bg-transparent **:data-[slot=navigation-menu-link]:data-active:bg-transparent **:data-[slot=navigation-menu-link]:aria-[current]:bg-transparent"
