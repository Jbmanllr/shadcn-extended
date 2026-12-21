# shadcn-extended

An open-source adaptive component ecosystem that adapts overlay, navigation, menu, and interactive components across **Breakpoints** and **Input Capabilities**.

## Language

**Surface**:
The presentation of an overlay, menu, picker, or panel at a given **Breakpoint**, whether its **Native Surface**, a **Drawer**, or a **Sheet**. For example, a navigation menu can switch from its native popup to a **Drawer** while keeping the same sections and links.
_Avoid_: Mode, variant, target, surface module, surface adapter, branch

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
A named viewport-width tier used as an input to resolve an adaptive component's active presentation—its **Surface** and **Edge Direction**, layout branch, **Breadcrumb Collapse** threshold, or bar configuration.
_Avoid_: Screen size, viewport tier

**Edge Direction**:
The viewport edge (top, bottom, left, or right) to which a **Drawer**, **Sheet**, **Action Bar**, or navigation bar is anchored and the axis along which it opens, retracts, or dismisses.
_Avoid_: Side (when used interchangeably with direction), placement

**Resolution Cascade**:
The mobile-first ascending rule that derives an unspecified **Breakpoint**'s active value from the nearest lower configured **Breakpoint**. Declarative **Breakpoint** branches render empty below their lowest configured **Breakpoint**, whereas **Surface** resolution helpers fall back to the **Default Fallback Surface** and adopt a newly resolved **Surface**'s own default **Edge Direction** rather than inheriting across surfaces.
_Avoid_: Fallback (when referring to breakpoint inheritance)

**Surface Assignment**:
The choice of a **Surface** and its optional settings, or a choice to hide the content, at a specific **Breakpoint** in Adaptive Composer Studio. An explicit assignment stays independent of earlier choices even when it looks the same.
_Avoid_: Surface change, per-setting override

**Effective Surface Settings**:
The presentation settings that apply at a **Breakpoint** after the **Resolution Cascade** selects a **Surface Assignment** and Studio fills in its missing settings. For example, a new **Drawer** assignment that omits the corner close setting hides the button even if the previous **Drawer** showed it.
_Avoid_: Explicit settings, inherited defaults

**Default Fallback Surface**:
The **Drawer** (using the configured default **Edge Direction** for **Drawers**, initially bottom) selected by **Surface** resolution helpers below the first configured **Breakpoint**. Declarative **Breakpoint** branches have no fallback and render nothing below their first configured tier.
_Avoid_: Mobile mode, default surface, unqualified fallback

**Overlay Session**:
One interaction with an overlay, from an accepted opening until it actually closes. The session retains its **Selection Commit** policy even when the **Surface** changes.
_Avoid_: Popup lifetime, mount cycle

**Surface Swap**:
A live transition from one **Surface** to another during the same **Overlay Session**, triggered by a **Breakpoint** or **Input Capability** change. Changing only the **Edge Direction** of the same **Surface** is an in-place adjustment.
_Avoid_: Host swap, root swap, S1 swap, remount

**Input Capability**:
The primary pointer classification, independent of **Breakpoint**—fine for a hover-capable fine pointer, and coarse for all other primary inputs. A hybrid device can also report both coarse touch input and hover capability through separate queries.
_Avoid_: Mobile detection, touch breakpoint, screen size

**Hybrid Component**:
A component or branch that switches its interaction model strictly by **Input Capability** rather than **Breakpoint**, without adapting to a **Drawer** or **Sheet**.
_Avoid_: Touch fallback, pointer-only wrapper

**Section**:
A region of a page that groups related content. A full-width section can contain a single heading, a narrow article or a **Grid**.
_Avoid_: Navigation section, grid row

**Container**:
A layout region that controls the width and alignment of its content. A centered article can occupy a narrower container than the **Section** around it.
_Avoid_: Section, query container

**Grid**:
A layout that arranges content in rows and columns. A **Grid** can sit inside a **Container**, fill a **Section** or occupy the space its host provides directly.
_Avoid_: Data grid, table, time slot picker

**Container Breakpoint**:
A width threshold for the space available to a layout inside its container. Two **Grids** on the same page can cross different thresholds at the same viewport **Breakpoint**.
_Avoid_: Screen size, viewport breakpoint

**Frame Rail**:
A decorative line along a side of a **Container**. It can continue across adjacent **Sections** whose outer edges align, even when their content widths and columns differ.
_Avoid_: Navigation rail, column divider

**Grid Frame**:
The outline of a single **Grid**. Its edges can coincide with **Frame Rails** or **Section** rules, or sit inside them when the **Grid** is inset.
_Avoid_: Frame rail, cell border

**Grid Guide**:
A decorative line between rows or columns of a **Grid**. It can extend through an empty area or across a **Grid Cell** that spans several columns or rows.
_Avoid_: Cell border, navigation rail

**Guide Inset**:
The distance left clear at each end of an interior **Grid Guide** or each of its segments. At a crossing, this distance starts at the center of the gutter between tracks.
_Avoid_: Cell padding, grid gap, guide clipping

**Grid Cell**:
A region of a **Grid** that holds content and can cover one or more rows and columns. A single cell can span a visible **Grid Guide**.
_Avoid_: Time slot, table cell

**Guide Clipping**:
The selective hiding of a **Grid Guide** where it crosses a **Grid Cell**. The hidden portion extends to the centers of the gutters that bound the cell.
_Avoid_: Merging cells, hiding a whole guide

**Grid Mark**:
A decorative symbol at a pair of **Grid** line coordinates. Its shape can change while its position stays fixed.
_Avoid_: Grid cross, intersection

**Grid Declaration Order**:
The order in which an author places children directly inside a **Grid**, including those grouped in arrays or fragments. A custom component occupies one place in that order, even when it renders several **Grid Cells**.
_Avoid_: Visual order, row order

**Automatic Intersection Detection**:
The optional identification of crossings, T-junctions and corners formed by a **Grid**'s **Grid Guides** and the visible edges of its **Grid Frame**. A **Grid Mark** placed by the author takes precedence over an automatic mark at the same point.
_Avoid_: Automatic cell placement, guide clipping

**Selection Commit**:
The policy governing when edits inside an overlay or picker take effect on the committed value—either immediately on each interaction or buffered in a **Staged Draft** until explicitly confirmed.
_Avoid_: Save mode, confirmation mode, pending mode

**Selection Reconciliation**:
The policy governing how single-value, empty, and multi-item selection states map across mismatched control presentations when switching **Breakpoints** (such as tabs and an accordion), distinct from **Selection Commit**.
_Avoid_: Selection channel, selection sync, selection commit (for non-overlay cardinality mapping)

**Staged Draft**:
A transient working copy of a value or selection buffered while an overlay is open, committed atomically on explicit confirmation or discarded on dismissal.
_Avoid_: Pending value, local buffer, temp selection

**Clear**:
The action that empties a picker's or filter's current selection or **Partial Selection** without closing its overlay, available whenever an empty selection is permitted and the current value is non-empty or incomplete.
_Avoid_: Reset (when emptying rather than restoring a default baseline), discard

**Reset**:
The action that restores a picker's or filter's current selection to its configured default baseline—falling back to empty when no default is configured—without closing its overlay, available in both immediate and staged **Selection Commit** modes whenever the baseline is valid and differs from the current selection or an incomplete **Partial Selection** is present.
_Avoid_: Clear (when a default baseline is configured), cancel, revert draft

**Drilldown**:
An overlay-agnostic multi-level view stack that pushes and pops nested screens forward and backward inside any overlay or inline container while preserving navigation history and return focus.
_Avoid_: Submenu stack, nested pages, mobile drill-down

**Menu List**:
A polymorphic menu presentation of items, toggles, groups, and nested submenus that renders natively inside desktop menus or as touch-friendly full-width rows with **Drilldown** or nested **Drawer** submenus inside adapted overlays.
_Avoid_: Action sheet, mobile menu, drawer menu

**Nav List**:
A polymorphic navigation structure of sections and links that renders natively inside desktop navigation menus or as stacked accordion, **Drilldown**, or nested **Drawer** layouts inside overlays and sidebars.
_Avoid_: Mobile nav, drawer navigation, sidebar list

**Navigation Overflow**:
The trailing links and sections that no longer fit in a navigation bar and remain accessible in their original order through a single trigger. The available width determines which entries move, while the **Breakpoint** can determine which **Surface** opens.
_Avoid_: Mobile menu, **Breadcrumb Collapse** (for site navigation)

**Action Bar**:
A floating contextual toolbar anchored to a viewport **Edge Direction** that surfaces bulk actions for an active selection without owning an overlay or menu runtime.
_Avoid_: Selection bar, bulk toolbar, floating footer

**Breadcrumb Collapse**:
The count-based rule that folds intermediate items in a breadcrumb trail, using either a fixed rule or one rule per **Breakpoint**, distinct from width-measured **Breadcrumb Overflow**.
_Avoid_: **Breadcrumb Overflow** (for count-based collapse), responsive ellipsis, trail truncation

**Breadcrumb Overflow**:
The intermediate ancestors that no longer fit in a breadcrumb trail and remain accessible in path order through a single trigger while the current page stays visible. The available width determines which ancestors move, while the **Breakpoint** can determine which **Surface** opens.
_Avoid_: **Breadcrumb Collapse** (for width-measured folding), responsive ellipsis, trail truncation

**Bar Behavior**:
The lifecycle and scroll-tracking policy of a navigation bar along its **Edge Direction**—whether it stays stationary in document flow, pins to a viewport edge, retracts outward off-screen on scroll, minimizes into a compact pill on scroll, or toggles visibility on demand.
_Avoid_: Scroll mode, header mode, bar mode, auto-hide mode

**Bar Flow**:
The layout relationship between a navigation bar and the document content beside or beneath it—either occupying layout space in normal flow on top, left, or right edges, or overlaying content without reserving space (mandatory on the bottom edge and for toggleable **Bar Behavior**).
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
A compact vertical navigation bar anchored to the left or right **Edge Direction**, presenting top-level destinations across icon, collapsed, or expanded width states without expanding into a full sidebar.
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
A 24-hour clock time (or empty value) independent of calendar date, timezone, or daylight-saving offset, regardless of the displayed **Hour Cycle**.
_Avoid_: Local time, timestamp, Date object (for pure clock time)

**Time View**:
A segmented field, scroll wheel, grid of slots or scrollable list inside a time picker.
_Avoid_: Time mode, picker variant, time layout

**Time Granularity**:
The finest time unit exposed for editing, such as hour, minute or second.
_Avoid_: Precision, resolution, unit mode

**Hour Cycle**:
The 12-hour or 24-hour display clock convention together with locale-determined meridiem positioning, independent of canonical 24-hour **Wall Time** values.
_Avoid_: Clock format, 12h mode, AM/PM mode

**Time Slot**:
An individual pickable **Wall Time** option rendered inside a slots grid or scrollable list **Time View**.
_Avoid_: Time chip, time option button, time cell

**Time Range**:
An ordered start-to-end **Wall Time** pair, emitted only when complete or empty when cleared.
_Avoid_: Time span, time interval, duration range

**Overnight Window**:
A permitted selection window whose start bound **Wall Time** is later than its end bound **Wall Time**, spanning across midnight (distinct from a selected **Time Range** whose start is later than its end).
_Avoid_: Midnight wrap, cross-day range (when referring to overnight bounds), night mode

**Partial Selection**:
An incomplete selection state (such as a **Time Range** with only one bound entered) held outside committed state, distinct from a **Staged Draft**, and never emitted or submitted until completed, cleared, or reset.
_Avoid_: Half-committed value, pending range, staged draft (for incomplete non-committable input)

**DST Disambiguation**:
The choice of an instant when a **Wall Time** occurs twice on a given date in a named time zone. The combined picker rejects skipped times and asks for an occurrence when both instants are available.
_Avoid_: DST fallback, timezone coercion, host-TZ resolution
