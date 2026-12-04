# shadcn-extended

An open-source responsive component registry for shadcn/ui that adapts overlay and interactive components across screen sizes and input capabilities.

## Language

**Surface**:
The presentation form rendered for a responsive component at a given **Breakpoint**: its **Native Surface**, a **Drawer**, or a **Sheet**.
_Avoid_: Mode (for **Surface** and **Bar Behavior**; see **Navigation Rail** for `railMode`), variant, target

**Native Surface**:
A component's original, unadapted presentation—such as a dialog, popover, menu, or docked panel—independent of screen size.
_Avoid_: Desktop surface, default mode, base surface

**Drawer**:
An edge-anchored overlay **Surface** with gesture-driven dismissal and drag physics along its **Edge Direction**.
_Avoid_: Bottom sheet, modal drawer

**Sheet**:
An edge-anchored dialog **Surface** anchored to a viewport edge along its **Edge Direction**, without swipe-to-dismiss gestures.
_Avoid_: Side drawer, slide-over

**Breakpoint**:
A named viewport-width tier used as an input to resolve a component's active **Surface** and **Edge Direction**.
_Avoid_: Screen size, viewport tier

**Edge Direction**:
The viewport edge (`top`, `bottom`, `left`, or `right`) to which a **Drawer**, **Sheet**, or navigation bar is anchored and the axis along which it opens, retracts, or dismisses.
_Avoid_: Side (when used interchangeably with direction), placement

**Resolution Cascade**:
The mobile-first ascending rule that derives an unspecified **Breakpoint**'s active **Surface** and **Edge Direction** from the nearest lower configured **Breakpoint**, falling back to the **Default Fallback Surface** below the lowest configured tier; switching **Surface** without an explicit **Edge Direction** uses that **Surface**'s own default edge rather than inheriting across surfaces.
_Avoid_: Fallback (when referring to breakpoint inheritance)

**Default Fallback Surface**:
The **Surface** a responsive component adapts to by default when leaving its **Native Surface** without an explicit choice—a **Drawer**.
_Avoid_: Mobile mode, unqualified fallback

**Input Capability**:
The interaction modality of the user's primary pointing device—hover-capable fine pointer versus coarse touch pointer—evaluated independently of **Breakpoint**.
_Avoid_: Mobile detection, touch breakpoint, screen size

**Hybrid Component**:
A registry component that switches its interaction model based on **Input Capability** rather than **Breakpoint**, without adapting to a **Drawer** or **Sheet** (such as `HybridTooltip`).
_Avoid_: Responsive tooltip, touch fallback

**Selection Commit**:
The policy governing when selection edits inside an overlay picker take effect on the committed value—either immediately on each interaction or buffered in a **Staged Draft** until explicitly applied.
_Avoid_: Save mode, confirmation mode, pending mode

**Staged Draft**:
A transient working copy of a picker's selection maintained while an overlay is open in staged **Selection Commit** mode, committed atomically on confirmation or discarded on dismissal.
_Avoid_: Pending value, local buffer, temp selection

**Clear**:
The action that empties a picker's or filter's current selection without closing its overlay, available only when an empty selection is permitted and differs from the current selection.
_Avoid_: Reset (when emptying rather than restoring a default baseline), discard

**Reset**:
The action that restores a picker's or filter's current selection to its configured default baseline—falling back to empty when no default is configured—without closing its overlay, available in both immediate and staged **Selection Commit** modes whenever the baseline is valid and differs from the current selection.
_Avoid_: Clear (when a default baseline is configured), cancel, revert draft

**Action Sheet**:
The touch-friendly vertical list presentation that menu components render inside a **Drawer** or **Sheet** when leaving their **Native Surface**, replacing floating menu items with full-width rows and nested drill-down navigation.
_Avoid_: Mobile menu, drawer menu, menu list

**Bar Behavior**:
The lifecycle and scroll-tracking policy of a navigation bar along its **Edge Direction**—whether it stays stationary in document flow, pins to a viewport edge, retracts outward off-screen on scroll, minimizes into a compact pill on scroll, or toggles visibility on demand.
_Avoid_: Scroll mode, header mode, bar mode, auto-hide mode

**Bar Flow**:
The layout relationship between a navigation bar and the document content beside or beneath it—either occupying layout space in normal flow (`top`, `left`, `right`) or overlaying content without reserving space (mandatory on `bottom`).
_Avoid_: Header flow, placement, position mode, hero mode

**Bar Chrome**:
The outer-to-inner shell geometry of a navigation bar—edge-to-edge full width or height, max-width contained, or inset floating pill.
_Avoid_: Variant, shape, container mode, style, chrome runtime

**Bar Fill**:
The backdrop fill treatment rendered on a navigation bar's background layer—transparent, solid opaque, or translucent glass.
_Avoid_: Background variant, surface, theme, blur mode

**Bar Density**:
An opt-in proportional internal sizing scale governing a navigation bar's track size, spacing, typography, and controls, independent of explicit container dimensions.
_Avoid_: Scale, zoom, compact mode

**Bar Item Display**:
The presentation policy governing how icons and text labels appear on controls inside a navigation bar—icon and label side by side, icon stacked above label, icon only with screen-reader-only label, or text label only—resolved across **Breakpoints**, scroll state, and minimized state.
_Avoid_: Label visibility, icon-only mode, collapsed label

**Navigation Rail**:
A compact vertical navigation bar anchored to the `left` or `right` **Edge Direction**, presenting top-level destinations across configurable width and layout states (`icon`, `collapsed`, or `expanded`) without expanding into a full sidebar. Unlike **Surface** and **Bar Behavior** (which avoid "mode"), **Navigation Rail** explicitly defines `railMode`, `defaultRailMode`, and `data-rail-mode` as its canonical layout density/width state prop and attribute family.
_Avoid_: Sidebar, side nav, rail variant, drawer rail

**Scroll Landmark**:
A tracked page element or viewport threshold observed to trigger discrete scroll state transitions, such as scrolling past a hero section or reaching a footer.
_Avoid_: Scroll target, waypoint, trigger element, sentinel

**Nav Indicator**:
A sliding 2D visual highlight that tracks pointer hover, keyboard focus, open popups, or active state across horizontal or vertical navigation items.
_Avoid_: Hover pill, magic line, sliding tab

**Retraction Lock**:
A re-entrant hold acquired by an open overlay, menu, or focused descendant to prevent a navigation bar with retractable, minimizable, or landmark-hidden state from hiding or collapsing while an interaction is active.
_Avoid_: Focus lock, pin lock, hide block

**DST Disambiguation**:
Deterministic policy (`"compatible"`, `"earlier"`, `"later"`, or `"reject"`) governing how an ambiguous (fall-back) or nonexistent (spring-forward or skipped dateline day) **Wall Time** resolves or is rejected during a DST transition, independent of host TZ.
_Avoid_: DST fallback, timezone coercion, host-TZ resolution
