# shadcn-extended

An open-source responsive component registry for shadcn/ui that adapts overlay and interactive components across screen sizes and input capabilities.

## Language

**Surface**:
The presentation form rendered for a responsive component at a given **Breakpoint**: its **Native Surface**, a **Drawer**, or a **Sheet**.
_Avoid_: Mode, variant, target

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
The viewport edge to which a **Drawer** or **Sheet** is anchored and the axis along which it opens and dismisses.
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

**Header Behavior**:
The scroll-tracking policy of a responsive header—whether it stays stationary in document flow, pins to the viewport top, or retracts off-screen on downward scroll and reveals on upward scroll.
_Avoid_: Scroll mode, header mode, auto-hide mode

**Header Flow**:
The layout relationship between a responsive header and the document content beneath it—either occupying vertical space in normal flow or overlaying the top of a hero section without reserving space.
_Avoid_: Placement, position mode, hero mode

**Header Chrome**:
The outer-to-inner shell geometry of a responsive header—edge-to-edge full width, max-width contained, or inset floating pill.
_Avoid_: Variant, shape, container mode, style

**Header Fill**:
The backdrop fill treatment rendered on a responsive header's background layer—transparent, solid opaque, or translucent glass.
_Avoid_: Background variant, surface, theme, blur mode

**Header Density**:
An opt-in proportional internal sizing scale governing a responsive header's height, spacing, typography, and controls, independent of explicit container dimensions.
_Avoid_: Scale, zoom, compact mode

**Scroll Landmark**:
A tracked page element or viewport threshold observed to trigger discrete scroll state transitions, such as scrolling past a hero section.
_Avoid_: Scroll target, waypoint, trigger element, sentinel

**Nav Indicator**:
A sliding visual highlight that tracks pointer hover, keyboard focus, or active state across top-level navigation items.
_Avoid_: Hover pill, magic line, sliding tab

**Retraction Lock**:
A re-entrant hold acquired by an open overlay, menu, or focused descendant to prevent a header with retractable **Header Behavior** from hiding while an interaction is active.
_Avoid_: Focus lock, pin lock, hide block
