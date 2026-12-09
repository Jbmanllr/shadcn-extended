# Systheme

An open-source adaptive component ecosystem (starting with the `shadcn-systheme` registry for shadcn/ui) that adapts overlay, navigation, menu, and interactive components across **Breakpoints** and **Input Capabilities**.

## Language

**Surface**:
The presentation form rendered for an adaptive overlay, menu, picker, or panel component at a given **Breakpoint**: its **Native Surface**, a **Drawer**, or a **Sheet**.
_Avoid_: Mode (for **Surface** and **Bar Behavior**; see **Navigation Rail** for `railMode`), variant, target, surface module, surface adapter, branch

**Native Surface**:
A component's original, unadapted presentation—such as a dialog, popover, menu, or docked panel—independent of screen size.
_Avoid_: Desktop surface, default mode, base surface, stock primitive, stock surface

**Drawer**:
An edge-anchored overlay **Surface** with gesture-driven dismissal and drag physics along its **Edge Direction**.
_Avoid_: Bottom sheet, modal drawer

**Sheet**:
An edge-anchored dialog **Surface** anchored to a viewport edge along its **Edge Direction**, without swipe-to-dismiss gestures.
_Avoid_: Side drawer, slide-over

**Breakpoint**:
A named viewport-width tier used as an input to resolve an adaptive component's active presentation—its **Surface** and **Edge Direction**, layout branch, or bar configuration.
_Avoid_: Screen size, viewport tier

**Edge Direction**:
The viewport edge (`top`, `bottom`, `left`, or `right`) to which a **Drawer**, **Sheet**, or navigation bar is anchored and the axis along which it opens, retracts, or dismisses.
_Avoid_: Side (when used interchangeably with direction), placement

**Resolution Cascade**:
The mobile-first ascending rule that derives an unspecified **Breakpoint**'s active value from the nearest lower configured **Breakpoint**. When resolving a **Surface**, tiers below the lowest configured **Breakpoint** fall back to the **Default Fallback Surface**, and switching **Surface** without an explicit **Edge Direction** uses that **Surface**'s own default edge rather than inheriting across surfaces.
_Avoid_: Fallback (when referring to breakpoint inheritance)

**Default Fallback Surface**:
The **Surface** an adaptive component renders by default when leaving its **Native Surface** without an explicit choice—a **Drawer**.
_Avoid_: Mobile mode, default surface, unqualified fallback

**Surface Swap**:
A live transition in which a mounted adaptive component replaces one **Surface** with another across a **Breakpoint** or **Input Capability** change while preserving its open session and focus restoration, distinct from an in-place **Edge Direction** change on the same **Surface**.
_Avoid_: Host swap, root swap, S1 swap, remount

**Input Capability**:
The interaction modality of the user's primary pointing device—hover-capable fine pointer versus coarse touch pointer—evaluated independently of **Breakpoint**.
_Avoid_: Mobile detection, touch breakpoint, screen size

**Hybrid Component**:
A component that switches its interaction model strictly by **Input Capability** rather than **Breakpoint**, without adapting to a **Drawer** or **Sheet** (such as `HybridTooltip`).
_Avoid_: Responsive tooltip, touch fallback

**Selection Commit**:
The policy governing when selection edits inside an overlay picker take effect on the committed value—either immediately on each interaction or buffered in a **Staged Draft** until explicitly applied.
_Avoid_: Save mode, confirmation mode, pending mode

**Selection Reconciliation**:
The policy governing how single-value, empty, and multi-item selection states map across mismatched control presentations when switching **Breakpoints** (such as tabs and an accordion), distinct from picker **Selection Commit**.
_Avoid_: Selection channel, selection sync, selection commit (for non-overlay cardinality mapping)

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
The touch-friendly vertical list presentation that menu components render inside a **Drawer** or **Sheet** when leaving their **Native Surface**, replacing floating menu items with full-width rows and surface-native nested submenu navigation.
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

**Wall Time**:
A 24-hour clock time (`"HH:mm"` or `"HH:mm:ss"`, or `null` when empty) independent of calendar date, timezone, or daylight-saving offset, regardless of the displayed **Hour Cycle**.
_Avoid_: Local time, timestamp, Date object (for pure clock time)

**Time View**:
The composable presentation and interaction layout rendered inside a time picker or inline panel—`Columns`, `Slots`, `List`, or `Input`.
_Avoid_: Time mode, picker variant, time layout

**Time Granularity**:
The finest time unit exposed for selection and canonical formatting (`"hour"`, `"minute"`, or `"second"`).
_Avoid_: Precision, resolution, unit mode

**Hour Cycle**:
The 12-hour or 24-hour display clock convention together with locale-determined period (`AM`/`PM`) positioning, independent of canonical 24-hour **Wall Time** values.
_Avoid_: Clock format, 12h mode, AM/PM mode

**Time Slot**:
An individual pickable **Wall Time** button rendered inside a `Slots` grid or `List` view.
_Avoid_: Time chip, time option button, time cell

**Time Range**:
An ordered start-to-end **Wall Time** pair (`from` and `to`), emitted only when complete or `null` when empty.
_Avoid_: Time span, time interval, duration range

**Sticky Duration**:
An opt-in **Time Range** editing policy (`durationPolicy="preserve"`) that shifts `to` alongside `from` to preserve the active duration—rolling `to` across midnight (`+1d`) when overnight ranges are enabled (`allowOvernight`) outside a bounded **Overnight Window**, and clamping within the permitted window without silently crossing midnight when overnight ranges are disallowed (or at the `max` ceiling of an explicit **Overnight Window**).
_Avoid_: Locked duration, auto-shift, linked end time

**Overnight Window**:
A permitted selection window whose `min` **Wall Time** is later than its `max` **Wall Time** (`min > max`), spanning across midnight (distinct from a selected **Time Range** where `from > to`).
_Avoid_: Midnight wrap, cross-day range (when referring to `min > max` bounds), night mode

**Partial Selection**:
An incomplete selection state (such as a **Time Range** with only one bound entered) held outside committed state, distinct from a **Staged Draft**, and never emitted or submitted until completed, cleared, or reset.
_Avoid_: Half-committed value, pending range, staged draft (for incomplete non-committable input)

**DST Disambiguation**:
Deterministic policy (`"compatible"`, `"earlier"`, `"later"`, or `"reject"`) governing how an ambiguous (fall-back) or nonexistent (spring-forward or skipped dateline day) **Wall Time** resolves or is rejected during a DST transition, independent of host TZ.
_Avoid_: DST fallback, timezone coercion, host-TZ resolution
