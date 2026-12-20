# Grid parity and performance

For each [Grid design decision](../adr/0032-grid-guides.md), check the affected [Geist Grid](https://vercel.com/geist/grid) examples, the added capabilities and their cost. Refresh this list when the reference changes. Record the test or observation for each case before claiming parity. The CSS experiments and the React prototype below cover a subset of cases. Repeat the checks against the installed components when available.

## Reference cases

| Geist example                                                                                             | What to verify locally                                                                                 |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [Empty grid](https://vercel.com/geist/grid#grid)                                                          | Show five columns and two rows without children. Keep tracks square as the grid resizes.               |
| [Auto-placement](https://vercel.com/geist/grid#basic-grid)                                                | Flow six cells into three columns and two rows in source order.                                        |
| [Solid cells](https://vercel.com/geist/grid#solid-cells)                                                  | Set both starts for each offset span. Hide only the interior segments on its own row.                  |
| [Responsive tracks](https://vercel.com/geist/grid#responsive-grid)                                        | Reflow the same six cells through 1 × 6, 2 × 3 and 3 × 2 in both directions.                           |
| [Responsive clipping](https://vercel.com/geist/grid#responsive-grid-with-responsive-guide-clipping-cells) | Change a vertical span to a horizontal one. Restore old segments when the cell moves.                  |
| [Hidden row guides](https://vercel.com/geist/grid#grid-with-hidden-row-guides)                            | Keep vertical guides in a 12 × 3 grid.                                                                 |
| [Hidden column guides](https://vercel.com/geist/grid#grid-with-hidden-column-guides)                      | Keep horizontal guides in that same layout.                                                            |
| [Overlaps](https://vercel.com/geist/grid#grid-with-overlaying-cells)                                      | Layer positioned cells, including a span to the last grid line. Check stacking and access to controls. |
| [Selective clipping](https://vercel.com/geist/grid#specific-grid-with-guide-clipping)                     | Mix solid and transparent cells. Keep guides visible through gaps and transparent spans.               |
| [Crosses](https://vercel.com/geist/grid#grid-with-cross)                                                  | Place manual marks on grid lines, including the far corner at column 4, row 3 of a 3 × 2 grid.         |
| [Dashed guides](https://vercel.com/geist/grid#dashed-grid-with-cross)                                     | Change stroke width and line style. Keep corner marks centered.                                        |
| [Page composition](https://vercel.com/geist/grid#dashed-grid-with-grid-page)                              | Share guide settings across a page and align marks with its frame. Check standalone use too.           |

## Quality and extensions

Apply the [Geist guidance](https://vercel.com/geist/grid#best-practices) in examples. Use ordinary CSS Grid for plain card lists. Show explicit responsive tracks where placement matters and limit examples to one level of nesting.

- Keep decorative nodes out of the accessibility tree and tab order. Preserve content semantics, visible focus and a logical reading order. Check guide contrast against both themes using Geist's 3:1 design target.
- Render a bare three-column grid in a narrow parent. Expect transparent, unpadded cells, a complete frame and continuous interior guides. Both use solid 1 px strokes. Check the frame against the host border color and interior guides against the [45% foreground mix](../adr/0032-grid-guides.md#guide-tokens). Check for zero gap and inset, no marks and no detector activity. Verify the same frame on an empty grid with explicit dimensions.
- Compare omitted `frame` with `frame={true}` and `frame={false}` before hydration. The first two must match. The third removes only the perimeter. Toggle `guides` separately and check that `guides={false}` alone leaves all four sides visible.
- Exercise implicit rows with uneven content and explicit rows before content arrives. Test spans and coordinates, default container sizing and viewport sizing. Resize a sidebar without resizing the window.
- Vary `colStart`, `rowStart`, `colSpan` and `rowSpan` independently. Resize a grid from four columns to two and back. A three-column span starting on column two must cover three, one and three columns respectively. With no explicit start expect three, two and three. Check for unwanted implicit columns.
- With page scripts disabled, render the [V1 clipping example](../adr/0032-grid-guides.md#guide-clipping-in-v1). Check that B interrupts its interior guide and C keeps its own. Compare all three cell bounds with an undecorated CSS grid. Repeat with one start inherited and the other changing at a breakpoint, then resize back. Restore the previous segments at each move.
- On the same explicitly positioned 2 × 2 span, toggle `solid` through false, horizontal, vertical and true. Check both interior axes separately. The perimeter, adjacent segments and cell bounds must stay fixed. Clipping alone must add no client geometry reads or observers.
- Toggle guides, marks, patterns and clipping with CSS while editing a field. Check its selection, focus and identity. Compare cell bounds before and after changing guide width.
- Vary interior stroke thickness at zero and positive inset. Mix solid, dashed, dotted and dash-dot guides across axes. Check that the stroke centers, outer frame, rails and section rules stay fixed.
- On a 3 × 2 grid, trim each segment and then only the ends of each whole guide. A 120 px segment with 16 px removed per end leaves 88 px. Check percentages after resizing, including 50% where nothing remains. Repeat without content or page scripts.
- Nest a two-column grid inside a four-column grid. Share the guide color through an ordinary ancestor. Check that each grid keeps its own tracks and mark coordinates without a provider.

## HTML and styling

- Check [the default elements and public slots](../adr/0032-grid-guides.md#html-and-styling) before hydration. Change a section to a header and a cell to an article. Verify that native props, event `currentTarget` and refs follow the default or selected tag. Reject incompatible host tags and custom components. Validate the rendered HTML with all decorations enabled.
- Exercise all nine shared tags on each primitive in valid HTML contexts. Verify that form attributes reach a form host. Accept anchors and buttons only on cells. Check link navigation, button activation with Enter and Space, disabled buttons, tab order and visible focus across guides and marks. Include a plain cell with two independent controls.
- In a form with an edited field, activate a button cell with omitted `type`. Expect `type="button"`, no submission and no reset. Repeat with explicit `submit` and `reset` and verify their respective native actions. Reject an anchor cell without `href` in TypeScript. With the same untyped input, verify an anchor with no invented destination.
- Reject explicit overrides of `data-slot` and each reserved state attribute in the types. Spread conflicting props from JavaScript and from an object with a narrower TypeScript type. Verify that slots stay stable, callers cannot forge an inactive state and unrelated `data-testid` and `data-category` attributes survive.
- Compare a section containing a heading with another that references its heading through `aria-labelledby`. Both headings must be discoverable. Only the named section should expose a region landmark. Use `<Section as="div">` for a decorative band and `<Container as="nav">` for navigation. Check the actual elements, accessible names, unchanged slots and absence of an extra host around the selected tag.
- Style cells from an ancestor via `[data-slot=grid-cell]`. In a flex parent, give the query scope `flex-1` and the grid `gap-4`. Verify that the scope takes the remaining width, that the gap separates tracks, and that the ref, ID, ARIA attributes, direction and inline styles reach the track element.
- Count scope wrappers for a simple static layout, viewport queries and container queries. Include a responsive cell in a grid with fixed track counts. Toggle marks and `solid`, resize both ways and check that focus, selection and element identity survive. Keep marks and guides out of the accessibility tree. Expect no added tab stops, arrow key handling or automatic ARIA grid roles.

### List recipes

Check the [two list recipes](../adr/0032-grid-guides.md#list-recipes) before hydration and after resizing. Type-check that the four layout primitives reject `as="ul"`, `as="ol"` and `as="li"`. A native list inside a cell remains valid. Check native numbering with `start` and `reversed`. Validate the rendered HTML separately from the accessibility audit.

For the decorated recipe, compare with the same grid without roles. Expect the same elements, positions, guides and marks. With roles present, expect one accessible list with one item per cell. Without roles, expect no automatic list semantics. Check the last-cell selector with marks enabled, then add a link and an input. Verify the link receives clicks and the input keeps its focus and selection through reflow.

On 2026-12-14 an isolated React prototype compared 32 layouts per variant in Chromium 159, WebKit 27.2 and Firefox 159 with page scripts disabled. The role-based recipe matched the reference geometry and decoration in all 96 cases. Direct tag substitution also matched visually, but Nu Html Checker rejected decorative children of both list types. The targeted axe checks missed those errors.

Moving a list into a [subgrid](https://www.w3.org/TR/css-grid-2/#subgrids) matched 30 of 96 cases. In a three-column layout without explicit rows, six cells shared one row and a later cell blocked the first link in all three engines. Reserving an upper bound on the rows matched 81 cases but left extra gutters. A list with `display: contents` matched all 96 visually, yet lost its own box and started at 1 instead of 7 in the container query fixture. A hidden decorative `li` preserved numbering but gave six items seven `li` siblings. Repeat the recipe checks on the installed components before delivery.

## Responsive placement

- Check [invalid numbers](../adr/0032-grid-guides.md#invalid-numeric-values) with zero, a negative, a fraction, `NaN` and both infinities. Verify each fallback in a scalar and a responsive entry. Keep the content and restore valid values at the next threshold. Expect development warnings only. Use positive integers beyond the active tracks as controls for ordinary placement and absent marks.

Exercise the [placement rules](../adr/0032-grid-guides.md#responsive-placement) with scripts disabled, then repeat after hydration. Compare the cell bounds with plain CSS Grid and inspect the track counts even when nothing overflows.

- Place A at (1, 1) and B at (3, 1) with `colSpan={2} solid`. Resize from four columns to two, one and back to four. At two columns B must fill the second row, with the center guide visible through B. At one column B follows A. On return B must clip only the guide between columns 3 and 4 in row 1. Check both writing directions.
- Pin two cells to row 1 without column starts. Narrow from two columns to one. Expect a second, implicit column and zero interior vertical guides. Repeat with the responsive `rowStart` example. Expect one column, two rows and one horizontal guide. Widen again and check that both cells share row 1.
- With `rows={2}`, place a cell on row 3 spanning two rows. Expect four rows and three horizontal guides. Remove the cell and check that two reserved rows and one horizontal guide remain. Repeat with automatic content that fills four rows.
- Count zero client calculations, geometry reads, observers and extra elements for resolving placement conflicts. Check the [rendering limits](../testing.md#planned-grid-rendering-limits) separately from the work of drawing guides for additional rows.

## Square tracks

- Compare content-sized rows with both [`grid-square` forms](../adr/0032-grid-guides.md#square-tracks). Check equal columns, implicit and explicit rows, a visible in-flow 1 × 1 cell, an empty grid with declared rows, and the first auto-placed cell. Removing, hiding or spanning the last reference cell releases the native square guarantee. Check that long content can grow native rows.
- For fixed square tracks, match the query container's content width to the grid's usable width. Check zero, fractional, responsive and unequal gaps, explicit and implicit rows, nested grids, RTL and a fully spanned layout. Verify the track dimensions separately from the outer bounds of merged cells. Check guide and mark alignment, centered content with cell padding, overflow and keyboard focus.
- Resize across breakpoints with page scripts disabled. Verify that neither form adds DOM nodes, layout reads or subscriptions and that ordinary grids avoid square sizing. Keep the existing decoration and performance limits.

In the prototype, Chromium, WebKit and Firefox covered 120 cases. At 500 px with five columns, a 20 px gap and three cells spanning two, three and five columns, short text produced 84 × 24 px tracks with `gap-5`. Using `[--grid-gap:20px]` produced 84 × 84 px tracks and a total height of 188 px. Splitting the last cell into spans of four and one restored 84 × 84 px tracks in both forms. Repeat these checks on the installed component.

## Host breakpoint overrides

- In both modes, accept scalars and objects with `base` for `columns`, `rows`, `colStart`, `rowStart`, `colSpan`, `rowSpan`, `x` and `y`. Type-check that an empty object or a breakpoint-only object fails on each prop. Check that omitting optional props remains valid. Resize below the first threshold and verify that each object restores its base value.
- Type-check `base` and all [default names by mode](../adr/0032-grid-guides.md#responsive-thresholds). Reject unknown names and inline widths such as `"420px"` everywhere. Reject `3xs` on a viewport `Grid` and on `GridCell<"viewport">` and `GridMark<"viewport">`. Accept it on both children without a type argument. Verify that it only takes effect under a container grid.
- Install the grid in a Tailwind v4 project with existing container and viewport overrides. Preserve host values through installation. Change them independently, rebuild and verify the new widths without editing the component. Remove a default and verify that the previous value holds until the next defined tier.
- Add `--container-card: 22rem` and `--container-wide: 40rem` to the theme. Check that the keys require registration in the installed table. Register them for containers only and verify that `columns={{ base: 1, card: 2, wide: 4 }}` yields one, two and four columns in turn. Reject both keys on a viewport grid and on children explicitly typed for viewport mode.
- Test one pixel below, at and above each threshold, then resize back. Hold the viewport fixed while resizing two containers independently and repeat in reverse. Include nested grids, RTL, focus, selection, track changes, spans, guide cuts and manual marks. Check the same layout with scripts disabled and after hydration, with one set of children and guides.
- At a fixed viewport width between the compiled and provider thresholds, change the local `ResponsiveProvider` value. Verify that Grid continues to follow the compiled query. Check the hook separately with and without a published root token, verifying that zero-provider hooks follow `:root` while explicit `ResponsiveProvider` overrides win over `:root` for their subtree.

On 2026-12-14, shadcn 4.24.1 installed an isolated fixture containing CSS and typed variant names. It retained the host's two custom thresholds and added no packages. Vite compiled ten Tailwind 4.3.5 configurations. With scripts disabled, Chromium 159, WebKit 27.2 and Firefox 159 made 2,544 grid observations and 54 nested observations. Track counts, spans, marker positions and a control segment followed the selected names. Each page retained the focused field, selection and element count. A removed `md` skipped that utility. An unconditional CSS `@variant md` failed to compile in a separate control where the host had removed that variant. New names were explicitly included in the fixture's typed class map.

In 108 additional comparisons, the existing `useBreakpointValue` hook ran alongside the CSS fixture with and without a provider. At 815 px, an ordinary `@theme` declaration of `--breakpoint-md: 51rem` moved the compiled threshold to 816 px. Tailwind omitted the unused root variable, so the default hook still switched at 768 px. With `@theme static`, the zero-provider hook switched at 816 px alongside Grid (the initial 2026-12-14 run observed `:root` overriding a provider configured for 880 px; `#483` corrected hook provenance so explicit `ResponsiveProvider` overrides win at 880 px over `:root` while zero-provider hooks and un-overridden tiers follow `@theme static` at 816 px). Setting only the root variable moves zero-provider hooks without altering Grid. Keep these controls separate from the script-free cases.

An alternative using registered properties, `sign()` and style queries followed live token changes in a small test. Chromium and WebKit disagreed with the expected container transition at exactly 464 px. Rounding the length resolved that sample. A 20 px root font size still made the calculated viewport threshold differ from the native media query. Keep this experiment outside the default layout. Repeat the fixture checks with the installed Grid before release.

## Interior guide axes

- Check [all four guide choices](../adr/0032-grid-guides.md#interior-guide-axes) on a 12 × 3 grid. With page scripts disabled, expect 13, 11, 2 and 0 boundaries respectively. Inspect the HTML and count guide calculations for each excluded axis. Repeat with a positioned 2 × 2 `solid` cell. Only enabled guides can incur clipping work.
- Hide and restore an enabled axis in CSS. Verify that CSS cannot restore a structurally excluded axis. Keep the same cell positions, frame, manual marks, rails and section rules. With automatic detection and a complete 3 × 2 frame, expect 12, 8, 6 and 4 intersections for both, vertical, horizontal and neither. Without that frame expect 2, 0, 0 and 0.
- Compare empty, full and first-cell-pinned regular grids at 10 × 10, 30 × 30 and 100 × 100. Verify 18, 58 and 198 interior boundaries. Count all decorative descendants including hidden elements and fixed helpers. Check that their number grows with the sum of the track counts and stays independent of cell count for the same tracks. Measure the installed stylesheet once and verify that adding grids, cells and breakpoint values adds no copies of the shared rules.

On 2026-12-14 the isolated React prototype with the revised row estimate emitted 198 guide elements for a 100 × 100 grid when empty, with 10,000 automatic cells and with the first cell pinned. A separate gallery model produced 198 continuous strokes or 19,800 segments when trimming each segment on both axes. These are counts of drawing instructions in the gallery. The public `guides` prop and the installed CSS remain to be verified.

## Guide tokens and CSS support

- Sample both guide orientations away from intersections on opaque light and dark backgrounds. Check that the default reaches 3:1 on the project theme at 1× and 2× pixel density. Change only `--foreground` in a nested theme and verify that the default follows it. A `--guide-color` override must leave the frame, rails, section rules and patterns unchanged. Check tinted and patterned backgrounds separately.
- Exercise the [guide tokens](../adr/0032-grid-guides.md#guide-tokens) on an ancestor, a grid and a nested grid. Verify that local axis and end overrides win, siblings keep their inherited values and switching the host theme updates the default color. Check all four strokes on both axes at zero and positive inset. Compare CSS and Tailwind utility overrides.
- Override the section rule, rails and frame with different colors, widths and styles, then remove the overrides. Check that the host's border color returns, that hidden edges stay off and that private grid geometry never leaks into a nested grid.
- With both axes enabled on three columns and two rows, compare omitted `segmentedGuides`, `false`, `"vertical"`, `"horizontal"` and `true`. With a short positive inset expect 3, 3, 5, 5 and 7 stroke runs. Check which crossings open on each axis. Restrict `guides` to vertical and request horizontal segmentation. Only the two continuous vertical guides remain. Set the inset to zero and back in CSS without remounting content. Changing just the end values must add no elements, layout reads or scripts.
- Trim a 300 px guide by 10% and clip its middle 100 px. The visible intervals must be 30–100 and 200–270 px. Repeat with three 100 px segments and the middle one hidden. Expect 10–90 and 210–290 px. Include unequal tracks, responsive gaps and asymmetric ends whose sum reaches or exceeds 100%.

On 2026-12-14 the contrast prototype compared `--border` with 30%, 40%, 45% and 50% foreground over transparency. The border measured 1.24–1.26:1. Even 40% reached only 2.71:1 on white. At 45%, 1 px guides measured 3.15:1 in light mode and 4.30–4.36:1 in dark mode. Chromium, WebKit and Firefox confirmed these values on both axes at 1× and 2×. These measurements cover the project's two opaque backgrounds.

On 2026-12-14 isolated CSS probes ran with page scripts disabled in Chromium 159, WebKit 27.2 and Firefox 159. Each engine resolved the inherited tokens, mirrored the horizontal start in RTL and applied a [style query](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment/Container_size_and_style_queries) for a dash-dot gradient. All 6,300 centerline pixel samples matched across seven 300 px cases per engine, including a fixed mask over the middle third, three segments, asymmetric ends and exhausted insets. This probe used a fixed mask and a simplified stroke. It did not test arbitrary grid spans or installation.

On a 2 × 2 grid with 0 and 16 px gaps, only Chromium in this set painted the two axes and the requested 8 px openings using `row-rule`, `column-rule`, `rule-break` and `rule-inset` from the [CSS Gaps draft](https://drafts.csswg.org/css-gaps-1/). All three engines painted the CSS control. Recheck actual pixels before relying on native gap decorations.

## Clipping contract

- Remove a spanning cell from JSX, then hide it with `display: none`. Verify that the space and cuts are released in both cases. With `visibility: hidden`, `opacity: 0` or only the contents hidden, verify that both the box and its cuts remain. Toggle each case back with scripts disabled, checking neighboring guides and overlapping cuts at zero and positive gaps.

- Type-check callers with either start missing for `solid`, `solid="horizontal"` and `solid="vertical"`. Expect an error for each. Omitted or false `solid` leaves both starts optional. Repeat the invalid inputs in JavaScript. Keep the content and its CSS placement, leave the guides intact and warn only in development.
- Resize the [responsive example](../adr/0032-grid-guides.md#guide-clipping-in-v1) from narrow to wide and back with scripts disabled. Expect A then B in one column, then A and B on one row with B clipping only its interior guide. Restore the original order and guides. Repeat with just one start set to `"auto"` and the other inherited. Suspend both cuts for that width without a warning.
- Render the same declared cell directly, in an array, through `.map()` and in nested fragments. Check identical clipping with asynchronous content inside it. Document the unsupported case where a child component returns the clipping cell. Verify ordinary children still render.
- Disable and restore declared cuts through a theme on the whole grid and on one cell. Verify that CSS cannot introduce an undeclared axis. With two overlapping cuts, turn off each in turn and check the shared segment returns only when both are off. Keep focus and selection intact.

On 2026-12-14 a script-free probe placed a `solid` cell across the first two of three columns. In Chromium 159, WebKit 27.2 and Firefox 159, removing the cell or using `display: none` restored both guides. Hiding only the content or setting cell opacity to zero preserved the cut and the neighboring guide. With `visibility: hidden` on the cell, the prototype lost the neighboring guide too. Applying [`position-visibility: always`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/position-visibility) to the cut layer alone kept the neighboring guide visible and the intended cut in place. The same correction worked with a 24 px column gap. This probe covers a single cut.

## Background patterns

- With scripts disabled, render plain, hatched and dotted cells. On a standalone page load only the pattern CSS. Apply the utilities to a section, a width-limited container and a plain element. Check that the same gradients render with no extra nodes, scripts or grid dependency.
- Compare the [default values](../adr/0032-grid-guides.md#background-patterns) in light and dark themes. Change color, size, thickness and angle on a shared ancestor and override one element. Verify that a non-default angle has continuous strokes and affects only hatching. Keep the underlying background color visible between repeats.
- Switch a spanning cell between the two patterns and no pattern with detection enabled. Keep its content mounted and preserve focus, cell bounds, clipped segments and mark positions. Expect zero additional geometry reads, intersection calculations and observers. Toggle `solid` separately and check the pattern stays in place.

## Direction and gutters

Switch the same grid between left-to-right and right-to-left text. Verify that column coordinates and marks mirror together, row positions stay fixed and focus follows DOM order. Change the two gaps independently. Compare cell bounds with an undecorated grid. Check the center of each guide and mark against the midpoint of the facing track edges, including when a breakpoint changes the gaps.

On 2026-12-13, a CSS probe used three unequal columns, two implicit rows, padding and six auto-placed cells. With a 24 px column gap and a 12 px row gap, positioning directly on the next track put the marks 12 px and 6 px off center. Two shared CSS anchors, one on each side of the first gutters, supplied the half-gap offsets for all guides and marks. The probe added one element and one pseudo-element per grid for these references.

With page scripts disabled, all 126 layouts passed in Chromium, WebKit and Firefox across two text directions, three widths and seven gap settings including fractional, percentage and responsive spacing. Cell bounds matched the undecorated control within 0.02 CSS px. The largest measured center offset was below 0.01 CSS px.

A second probe used a 3 × 3 grid with one column span and one row span. With a 24 px gap, trimming 8 px from the cell edges left a 40 px opening. Measuring from the gutter centers gave the intended 16 px opening. At zero inset the remaining strokes met the perpendicular guides in T-junctions. All 216 layouts passed with scripts disabled across the same three engines, both directions, three widths, six gap settings and two inset values. The probe specified which segments to hide. Still verify arbitrary spans, square tracks, nested grids and painting cost with gaps.

## Intersection marks

- Check the [six mark defaults](../adr/0032-grid-guides.md#intersection-marks) across `CornerMarks`, `GridMark`, `GridIntersections` and the `cornerMarks` prop on both hosts. Expect 12 px marks, 1 px strokes, the local text color at full opacity, 6 px dots and a 4 px crop offset. Change the text color and then override the mark color. Check that the guide and frame colors stay unchanged.
- Pin two cells to row 1 in a one-column grid, then release the second cell and pin it again. With a mark at `(2, 1)`, the outer corner should be visible, replaced and visible again. Repeat at `(3, 1)` and expect the reverse, with the absent mark reserving nothing. At `(end, 1)` expect the mark to replace the corner throughout. Test the equivalent case with an implicit row, both directions, a fractional gap, manual ties in both orders and page scripts disabled. Compare layout and overflow with the unmarked grid.
- Compare direct marks, arrays, `.map()` and nested fragments with a custom symbol inside a mark. At a shared point, hide the winning mark using CSS. Verify a blank point even with a second explicit mark, corner decoration and detection available. Remove the winner from JSX and check the next source appears. A mark with no valid point must leave all other marks alone.
- Mount two detectors with different finishes in one grid and a third in a nested grid. Expect the first finish in the outer grid and the nested finish inside. Verify a development warning for the duplicate and zero additional observers, reads, calculations or marks. Remove the first detector and check the remaining finish takes over without concurrent observers. Remove all detectors and check teardown.
- With scripts disabled, put a dot at (4, 1) before a cross at (`end`, 1). Resize through 3, 4, 2 and 3 columns. Expect the dot, both marks, the cross and the dot respectively. Reverse the JSX order and check that only the tie changes. Repeat with RTL, custom mark content, an implicit final row and a competing corner mark. With detection enabled, reordering marks alone must add no geometry reads, intersection calculations or observers.
- With page scripts disabled, resize a grid from three columns to one and back. A manual `GridMark` at `x={4}` disappears and returns. A mark at `x="end"` follows lines 4, 2 and 4. Check `y="end"` with explicit and content-created rows. Compare track counts, overflow and cell bounds against an unmarked grid.
- Switch from one to three columns at the medium breakpoint. Verify `x={{ base: 2, md: 4 }}` and a responsive `y` in both container and viewport modes. Enable detection and verify that only the active manual coordinates suppress automatic marks.
- Enable detection on a 3 × 2 grid with both guide axes and no clipping or inset. Expect 12 marks with the default frame, six with `frame="horizontal"`, four with `frame="vertical"` and two with `frame={false}`, even with aligned container rails and section rules. On the full frame, hide the top edge through CSS to leave eight. Restore it and set `--frame-opacity: 0` to keep all 12 without remeasuring.
- On the same complete frame, fade the guides to zero opacity and back. Keep all 12 automatic marks and count zero reads, intersection calculations and new observers. Hide the vertical guides through visibility and expect six marks. Hide both axes and expect the four frame corners. Preserve any manual marks. Test CSS-only changes while cell sizes remain fixed.
- On that complete frame, expect zero marks with `none` and 12 with each of `crosshair`, `dots` and `brackets`. Check the inward L, T and four arms for `brackets`. With `extend` and `crop`, expect 14 outward strokes at ten points. Adjust the crop offset and compare against the touching strokes of `extend`. Check both reading directions and verify that an interior T created by clipping never gains an outward stroke.
- With detection off and page scripts disabled, render each finish on the four corners. Place an explicit cross and dot away from the corners. Change dot diameter and stroke thickness independently. Verify that none of the marks moves the content.
- Exercise `cornerMarks` on a standalone `Container` and a bare `Grid` without page scripts. Toggle rails or frame edges and confirm the same four positions in each direction. Omit the prop and expect none.
- Combine `cornerMarks="crop"`, a `GridMark` with `finish="dots"` at (2, 2) and `GridIntersections` with `finish="crosshair"` on the complete 3 × 2 frame. Expect four crop marks, one dot and seven crosses at 12 distinct positions. Override `--mark-color` on the dot and change the inherited color. Only the other marks should follow. Disable detection and expect five marks.
- On the same grid, move the dot to (1, 1). Expect exactly one dot there, three remaining crop marks and eight crosses. Move the dot away, disable the corner finish, then restore it. At (1, 1) expect the crop mark, cross and crop mark in turn. Keep 12 distinct positions throughout. Count zero geometry reads, intersection recalculations or new observers while switching priority. Repeat at the far corner with numeric and logical coordinates, across responsive sizes and in both directions. With scripts disabled, check the dot takes precedence over the corner even without detection.
- Use 120 px tracks. Expect two interior marks at zero inset, none at 16 px per segment and both at 16 px per whole guide. Repeat with only the horizontal guides inset. Resize so a gap in a dashed stroke passes through a crossing. The mark must follow the crossing without disappearing. Place a manual cross in an opening and verify it remains centered with detection on and off.
- On a frameless 2 × 2 grid with segmented horizontal guides, change just `--guide-horizontal-inset-start` from 0 to 16 px. Expect one T with three arms in `brackets`. Set the end inset to 16 px as well and expect no automatic mark. Remove both insets and expect one four-arm crossing. Repeat on the vertical axis and in RTL. Keep explicit marks independent and reuse the detector's [existing geometry budget](../testing.md#planned-grid-intersection-limits).
- Put a custom manual mark on one of the 12 points. Expect one manual mark and 11 automatic marks. Move it to another point and verify that the previous point regains its cross. Remove it and expect 12 automatic marks again.
- Adjust mark size, thickness, color and opacity without changing the guide strokes or cell bounds. Check that a link under a custom mark remains clickable and keyboard accessible.
- With detection enabled, switch from `crop` to `dots` to `brackets` and back on an unchanged 3 × 2 grid. Expect 10, 12, 12 and 10 positions. Change each appearance setting independently. Count zero geometry reads, intersection calculations and new observers for each change. Repeat with whole-guide insets and an interior T. Resize while showing `crop` and confirm that `dots` uses the new intersections without another measurement.
- Run two grids together. Enable detection in one, then disable it. Manual marks and the other grid must remain intact.
- Move a cell at constant size by crossing a container breakpoint. Then resize a preceding cell so that auto-placement moves its neighbor. Check the marks in both cases against the rendered grid and enforce the existing measurement limits.

### Manual placement experiment

On 2026-12-14 the React prototype resolved corner priority from the declared track count. In a 300 px grid with one declared column and an 80 px implicit column, a dot at 220 px incorrectly suppressed the corner at 300 px. A dot on the third line left the competing corner visible. The same issue affected implicit rows.

A separate CSS probe checked a numeric dot against one corner as the track count changed from two to one and back. All 216 checks passed with page scripts disabled in Chromium, WebKit and Firefox across both axes, LTR and RTL, and gaps of 0 and 14.5 px. The probe checked the dot's position and size and whether the corner remained visible. Verify multiple competing marks, custom content, collapsed tracks and the shared corner budget in the installed implementation.

On 2026-12-14 the React prototype painted both a dot on column line 4 and a cross on the final line when the grid had three columns. A CSS rule specific to this fixture suppressed the second mark at the one width tier where the two coincide. With scripts disabled, 48 pixel checks passed across three engines, both directions, both JSX orders and the 3 → 4 → 2 → 3 column sequence. This tests a known collision. The installed grid still needs to resolve arbitrary coordinates, including content-created rows.

On 2026-12-13, an absolutely positioned mark on column line 4 moved to the first edge when three columns became two in Chromium and WebKit. CSS Grid [treats a missing line as auto](https://www.w3.org/TR/css-grid-1/#abspos). The mark stayed visible.

With scripts disabled, a CSS guard comparing the requested line with the active column count hid the mark and restored it on the return to three columns. A separate corner mark used logical insets to follow the last row, including rows created by content. Chromium, WebKit and Firefox passed the sequence 3 → 2 → 1 → 2 → 3 in both text directions.

A second probe used six cells, equal columns and implicit 40 px rows. A single CSS anchor covered the grid. For each axis after line 1, the mark compared the anchor size with the space from the requested line to the far edge. A missing line left the full size available, so the mark collapsed to zero on that axis. Line 1 used the full mark size directly. All 1,200 position and visibility checks passed across the same engines, text directions and widths (five column coordinates × eight row coordinates per layout). This is a feasibility result. Check fractional and collapsed tracks, gaps, padding, overflow and cost before selecting a rendering technique.

## Standalone corner marks

- Render [`CornerMarks`](../adr/0032-grid-guides.md#standalone-corner-marks) in a positioned link, the stock shadcn button and an ordinary block. Compare all five finishes with `Grid` and `Container` using only their `cornerMarks` prop. Check the [shared limits](../testing.md#planned-corner-mark-limits) and the grid's [mark priority](#intersection-marks).
- Check accessible names, tab order, focus indicators, pointer and keyboard activation, and box dimensions with and without the decoration. Exercise inherited and local tokens, visible and hidden borders, fractional positions, both directions, clipping and placement at the viewport edge. Check the actual painted edges at 1× and 2×.

On 2026-12-14 the first standalone prototype aligned 72 crosses on links, buttons and blocks with uniform 1 px dashed borders. A second prototype drew all five finishes with one decorative span per box. With scripts disabled, Chromium, WebKit and Firefox at 1× and 2× passed 360 corner checks. These covered 30 stock buttons and 60 blocks, including one suppressed corner on each block in both text directions. All 30 buttons opened a native popover via Enter and pointer input. The experiment used a physical corner for suppression. Logical corner selection and the integrated grid priority rules still need verification.

At a 320 px viewport, a full-width box with 9 px crop strokes and a 3 px offset expanded the scrollable width to 332 px in all six configurations. Clipping horizontal overflow on the outer row restored 320 px and kept four of eight arms. Reserving 12 px on each side kept all eight arms at 320 px. Clipping the decorated box itself hid all eight.

### Corner mark performance

On 2026-12-14 the prototype used the repository's shadcn button, five alternating finishes, and the same markup and geometry for each undecorated control. Compare a single span, four corner spans and a host pseudo-element. Check the visible output before timing. In Chromium 159, WebKit 27.2 and Firefox 159, all three drawings matched at 25 buttons. Four spans added 400 elements at 100 buttons. One span added 100 and left the host's pseudo-elements free. Using `::after` saved those elements but occupied a host styling hook.

The empty span with `contain: content` retained all pixels in 30 before-and-after screenshots at 1× and 2×. The [standalone checks](#standalone-corner-marks) passed again. A separate React fixture shared this span between Grid and Container. Its 480 corner checks covered both directions, one moving manual mark and all four corners claimed, at 390, 560, 780 and again 390 px with page scripts disabled. The fixture omitted the span when every corner belonged to a manual mark. Check the optional detector and the final installation separately.

| Resource                                         | Prototype measurement                                                                               |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Minified CSS at gzip level 9                     | 534 bytes standalone, 679 bytes including the rules for precedence and direction                    |
| Extra HTML per box without overrides             | 76–81 raw bytes across the five finishes                                                            |
| Additional compressed HTML for 100 stock buttons | 213 bytes with one span, 400 with four spans                                                        |
| React Flight 19.3.1                              | Zero client references with or without marks across 15 hosts. A client-marked control produced one. |
| Direct client import                             | 103 additional gzip bytes for a minified button fixture with the React JSX runtime external         |

Resize the parent once per frame on an Apple M3 Max, at device pixel ratio 1. Arrange the visible buttons in a square with 28 px gaps and a 26 px button height. Cycle the width per column including its gutter from 94 to 82 px and back in 2 px steps. In Chromium, trace six runs of 36 resizes per case after 12 warm-up frames. For each run, total the main renderer thread's style, layout, prepaint and paint intervals without double counting overlaps. Divide by 36 and report the median across runs. These figures exclude GPU execution and other threads.

| Visible buttons | No marks | One contained span per button | Added work per resize |
| --------------: | -------: | ----------------------------: | --------------------: |
|               1 |  0.26 ms |                       0.36 ms |               0.11 ms |
|              25 |  0.45 ms |                       0.68 ms |               0.23 ms |
|             100 |  0.86 ms |                       1.36 ms |               0.50 ms |
|             400 |  1.96 ms |                       3.59 ms |               1.64 ms |

Differences use unrounded medians. Separately, record 108 animation frame intervals per size and engine after warm-up with the selected CSS. At 100 buttons the 95th percentiles were 17.5 ms in Chromium, 18 ms in WebKit and 9 ms in Firefox. No interval exceeded 25 ms at any of the four sizes. Compare each engine with its own control because their frame cadences differ.

In a separate Chromium run with 4× CPU slowdown, alternate five containment settings on the same 400-button page. Over five rounds of 36 intervals per setting, 28 intervals exceeded 25 ms without containment, 26 with `layout`, nine with `paint`, eight with `strict` and five with `content`. This is a desktop simulation. Repeat on actual mobile hardware before claiming a device baseline.

With the selected CSS at the same slowdown, 25 and 100 buttons each had zero intervals above 25 ms in 108 resizes. At 400 buttons four intervals exceeded 25 ms. A separate control on 100 buttons recorded zero layouts for 36 color changes and zero layouts or style recalculations across 36 idle frames. Use the [planned limits](../testing.md#planned-corner-mark-limits) to investigate regressions. When only a group needs four corners, apply the decoration once on its frame.

## Registry installation

Exercise the [six items](../adr/0032-grid-guides.md#registry-installation) separately in clean Base UI hosts. Use the pinned CLI and the local registry. A combined installation of every item could hide a missing dependency.

- Install `patterns` alone. Check both utilities and the cell rules in the host stylesheet, unchanged package dependencies and no new source files. Render the patterns with page scripts disabled.
- Install `corner-marks` alone. Verify all five finishes on a plain host without the other items or their CSS.
- Install `section` alone and expect no other family items. Install `container` in a fresh host and expect only `corner-marks` alongside it. Add `patterns` explicitly when testing a textured section or container.
- Install `grid` alone. Verify both patterns and corner marks work without another installation. Exclude the detector, section and container from the installed files and dependency closure.
- Install `grid-intersections` alone. Expect the detector, grid, patterns and corner marks. Mount the detector in just one of two grids.
- Install `patterns` then `grid`, repeat in reverse order, and install `grid` then `grid-intersections`. Install `corner-marks`, `container` and `grid` in forward and reverse order. Preserve existing host CSS and check for one copy of each shared file and rule. Compare the manual installation instructions with the CLI output.

On 2026-12-13 a loopback probe used the prototype CSS and inert TypeScript files to identify which items shadcn 4.24.1 installed. All five isolated installations and three ordered pairs in the original plan produced the expected files and CSS without adding packages. Chromium rendered the installed CSS with scripts disabled. This predates the extraction of `corner-marks`. Repeat with all six built manifests and React components before release.

## Page edges

- Check [each edge selection](../adr/0032-grid-guides.md#page-edges) before hydration. Expect no rules or rails when omitted, both with the shorthand and neither with `false`. Check each single side. Reverse the writing direction and verify that `rails="start"` and `rails="end"` exchange sides. Check the two frame orientations independently of `guides`.
- Apply [edge tokens](../adr/0032-grid-guides.md#edge-tokens) on an ancestor and override one logical side at a breakpoint. Hide and restore each eligible side. A visible side token must never restore a side excluded by the prop. Confirm that fading a stroke leaves content, explicit marks and corner marks unchanged.
- Vary edge widths between 0, 1 and 4 px immediately below, at and above a container threshold. Compare host and cell rectangles, query width and track counts with edges disabled. At a 448 px threshold a 448 px host with two 1 px rails must still offer 448 px to a flush grid.
- Verify the [planned limits](../testing.md#planned-page-edge-limits) for each host alone and in a composition of three hosts. Inspect the server markup, production client bundle and runtime counters with detection absent. Separate any query scope and any independently enabled marks from edge work. Retain the same focus target while toggling edges.

## Page composition

Check each planned item on its own. Inspect the installation dependencies and render a `Section` with a heading, a `Container` with an article, and a responsive `Grid` in an ordinary sidebar. None should require another layout item. Then add a section with a narrow article between two grids. The article should need no grid or placeholder cells.

Check [section and container sizing](../adr/0032-grid-guides.md#section-and-container-sizing) in narrow and wide parents. Verify the section follows its parent and content, adds no spacing and leaves overflow visible. Check the centered container at the default 80rem cap and after a host override of `--container-7xl`. Change `--layout-max-width` on a shared ancestor and override one sibling with `max-w-none`. Check start alignment in both reading directions.

In a narrow host, move horizontal padding from the section to the container. Check that the rails move out to the host edges while the content keeps the same width. For a 40 px block with 12 px above and below, expect 40 px of rail when the section owns the padding and 64 px when the container owns it.

Run the [composition recipes](../adr/0032-grid-guides.md#composition-recipes) with page scripts disabled and only the documented primitives installed. Toggle the rails and section rules around a flush grid with `frame={false}`. Its frame must stay off. Add padding around a grid with the default frame and verify that its own perimeter remains visible. Repeat with opaque cell backgrounds.

Combine `<Container rails>` with `frame="horizontal"` and `<Section rules>` with `frame="vertical"`. In each case verify one stroke per edge. Check that opaque content cannot cover a rail and that lines never block a link or hide a focus indicator.

Compare the six-column layout with three independent grids in a common parent. Expect one outline and one separator per join. In the independent grids, insert a paragraph, remove the middle grid and hide just its content while its query scope has zero height. Check for a doubled stroke and verify that marks extending across a join remain visible over an opaque neighboring grid.

Use the Cove homepage as an additional design case. A full-width section owns its background and horizontal rule. A centered frame supplies two [Frame Rails](../../GLOSSARY.md#language). The project grid splits 7/5, the summary 4/4/4 and the form 2/8/2 with patterned sides. Only the internal divisions move. At the first join, expect three distinct interior marks and two rail marks. Align one division in both grids, assign that mark to just one grid and verify it appears once. In this recipe, explicitly toggle the two rail marks with the rails. Toggling rails alone must leave independently requested corner marks in place.

Compare continuous rails across a patterned spacer, interrupted rails that skip the spacer and hidden rails. A full-width feature without a frame interrupts both visible modes. Follow it with centered text inside a section and container with no grid. At narrow widths, remove the form's side tracks and keep the rails aligned. Check a narrower frame separately from a narrower child.

Exercise [shared edges](../adr/0032-grid-guides.md#page-edges) with the grid flush, inset on one axis and inset on both. Include a section that supplies only the top rule. Sample both sides of each join with translucent strokes to catch a missing line, two adjacent lines or a darker overlap. Compare fractional widths and pixel densities. Check that corner marks at the viewport edge do not cause horizontal scrolling.

## Transparent clipping

On 2026-12-13, a standalone CSS probe used a single pseudo-element with repeated gradients and two rectangular [mask cutouts](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/mask-composite). Four cells occupied equal tracks. Two opposite corner cells each spanned two tracks. The same CSS variables set placement and mask dimensions.

With page scripts disabled in Chromium 159.0.8154.6 and WebKit 27.2, resize from 600 to 400, 200, 545 and back to 600 CSS pixels. The grid changed between 3 × 2, 2 × 3 and 1 × 6 and kept its square track ratio. Sampled pixels inside the cutouts matched the underlying gradient. Neighboring guide samples and cell bounds matched the unclipped control.

This establishes feasibility with known coordinates.

### React prototype

The automatic clipping cases below describe experiments beyond [the V1 contract](../adr/0032-grid-guides.md#guide-clipping-in-v1). Keep them separate from verification of the installed component.

On 2026-12-13, an isolated prototype used CSS Grid to place cells and CSS anchors to position cutouts over the guides. Clipping only the guide layers kept a fixed button inside a cell at its viewport coordinates during scrolling. Logical anchor sides followed the direction of the grid even when the viewport used the opposite direction.

With scripts disabled, Chromium 159.0.8154.6, WebKit 27.2 and Firefox 159.0 passed 102 visual checks. Eight layouts at 330, 540, 780 and again 330 CSS pixels covered automatic placement, implicit rows, unequal tracks, overlaps and per-axis clipping over a gradient. A photo behind overlapping spans was checked before scrolling and 100 ms after scrolling a nested container. Across all engines, samples on 852 visible segments and 396 clipped segments matched the expected stroke or background exactly. The comparison excluded antialiased edges and the 4 px around interior crossings. It does not establish correctness during motion. Separate checks with 24 px column gaps and 18 px row gaps verified guide and mark centers in both writing directions.

React Flight 19.3.1 produced no client references for the base grid, cells and manual marks. A client-marked control produced three. Hydrating three server-rendered examples in a separate test retained all 16 cells through resizing in all three engines. The prototype inspects direct children to prepare the clipping layers. An asynchronous child inside a spanning `GridCell` preserved both cutouts. A component that returned the same cell hid its placement from the parent and lost both cutouts. This informed the [direct child requirement](../adr/0032-grid-guides.md#guide-clipping-in-v1).

## Performance

On 2026-12-13, Chromium 159.0.8154.6 loaded the public examples with page JavaScript disabled. After styles loaded, the responsive example reflowed at viewport widths of 390, 840 and 1350 CSS pixels. Counts below exclude the grid root. A guide element counts as displayed when it generates a layout box.

| Geist example       | Content cells | Guide elements in DOM | Displayed guide elements | All descendant elements |
| ------------------- | ------------: | --------------------: | -----------------------: | ----------------------: |
| Auto-placement      |             6 |                     6 |                        6 |                      13 |
| Responsive tracks   |             6 |                    30 |                        6 |                      41 |
| Responsive clipping |             4 |                    30 |                        6 |                      39 |

Use the same content and geometry for each comparison. These counts describe the examples on that date. They say nothing about frame time on their own.

On the same date the React prototype had 10, 14 and 25 descendants in those three examples. Gzipped HTML for each root and its descendants was 201, 248 and 434 bytes respectively, compared with 276, 391 and 473 bytes for Geist. These sizes exclude surrounding wrappers, CSS and scripts.

With detection and page scripts disabled, headless Chromium 159.0.8154.6 on an Apple M3 Max resized each 540 px tall example through widths of 390, 618 and 1,020 CSS pixels. Each condition used three alternating trials of 36 measured changes after eight warmups. For responsive clipping, the median trial mean per change was 0.471 ms for style updates, 0.543 ms for layout and 0.074 ms for paint in the prototype. Geist measured 0.210, 0.607 and 0.095 ms respectively. The 95th percentile frame interval was 16.7–16.8 ms across the three examples in both variants. These results establish no frame rate advantage.

A separate 30 × 30 case with 900 cells and no clipping alternated between 780 and 840 px. Layout took 2.775 ms with prototype guides and 1.479 ms in a plain CSS grid without guides.

### Many simultaneous cutouts

At those same widths a 20 × 10 grid contained 100 auto-placed cells, each spanning two columns. The first 0, 2, 10, 50 or 100 cells clipped the vertical guide through their center. The prototype nested one clipping layer per solid cell. With 10, 50 and 100 cutouts, the median trial p95 frame interval was 16.7, 66.7 and 166.6 ms respectively. One immediate capture at 780 px with 100 cutouts missed 90 of 370 guide samples. A follow-up check at capture time and after 500 ms did not reproduce the discrepancy.

A separate experiment drew only contiguous visible guide segments, using the known two-column span and row order. Its p95 stayed between 16.7 and 16.8 ms, including 50 cutouts in a checkerboard. These measurements cover a fixed track count with zero gap.

### Isolating the clipping cost

On 2026-12-13 a second run kept the same 339 descendants, including 100 nested cutout elements, in the 20 × 10 case. The controls hid alternating strokes with transparent paint to preserve the same final image. In Chromium 159 the median trial p95 was 116.7 ms with nested polygons, 116.7 ms with smaller polygons, 16.7 ms with rectangular clips and 16.7 ms with clipping disabled. All ten settled captures matched the expected pixels. One immediate capture with smaller polygons missed the nine visible vertical strokes. Hiding the 90 unused horizontal guides in the unclipped control reduced layout time from 4.67 to 3.69 ms per change. The polygon stack was the main source of frame delays in this test. The results do not identify a particular graphics subsystem or a universal maximum number of cutouts.

### Shared placement experiment

A server prototype followed the [CSS Grid row placement algorithm](https://www.w3.org/TR/css-grid-1/#auto-placement-algo) for positive indices and the default sparse flow. It combined overlapping cutouts and emitted the remaining contiguous segments. The browser sized the tracks and the gaps. Two variants tested whether only the guides or both guides and cells should use the computed positions.

The smallest observed discrepancy needs five columns and four cells in source order. A spans three rows, B spans two columns, C spans three columns and D starts at column 4, row 2 and spans two columns. Without decorations, Chromium 159 placed C at column 1, row 4. Firefox 159 and WebKit 27.2 placed it at column 2, row 3. Predicting guide positions alone let guides cross C in Chromium.

Seven hand-written cases and 120 seeded cases ran at 330, 540, 780 and again 330 CSS pixels in those three engines, with page scripts disabled. The guide-only prediction disagreed with native placement on three visits to one case. Assigning the same positions to cells and guides kept all 1,524 layouts aligned, including mixed spans, overlaps, implicit tracks, unequal tracks, gaps and RTL. The checks compared 13,392 cell rectangles and 244,791 guide samples. Four CSS overrides were separate counterexamples. Fixed placement prevented reflow with `order` or `dense`, left a vacancy after `display: none` and could disagree with an overriding `grid-column`. The placement comparison required nonzero track sizes. Coincident lines on collapsed tracks remain unverified.

The shared plan emitted 18 guides and 119 descendants with 100 cutouts. Its median trial p95 was 16.8 ms on the same resize cycle. Assigning positions to 900 ordinary empty cells increased gzipped server markup from 481 to 2,981 bytes. This server placement experiment stays outside V1.

### Work per grid render

On 2026-12-14 a local experiment compared the original React prototype with a tighter estimate of the number of row guides. It counted occupied slots for fully positioned rectangles among automatic single cells and used the number of equal spans that fit per row in uniform lists. CSS still placed every cell. Static inputs required one row estimate instead of three.

| Layout with no clipping                                     | Original guide elements | Revised guide elements | Interior boundaries |
| ----------------------------------------------------------- | ----------------------: | ---------------------: | ------------------: |
| 3 × 2, six automatic cells                                  |                       3 |                      3 |                   3 |
| 3 × 2, first cell pinned to its original position           |                       7 |                      3 |                   3 |
| 20 × 10, 100 automatic two-column spans                     |                     118 |                     28 |                  28 |
| 30 × 30, first of 900 cells pinned to its original position |                     928 |                     58 |                  58 |

For the last case, HTML including the scope wrapper fell from 2,932 to 493 bytes gzipped. The minified server module with React external grew from 1,979 to 2,118 bytes gzipped. These byte counts cover different artifacts. Hiding guides with CSS alone retained all guide elements. A 1 × 1 grid without marks also dropped its unused gutter reference in the revised prototype.

With page scripts disabled, Chromium 159, WebKit 27.2 and Firefox 159 compared 121 layouts at 330, 540, 780 and again 330 CSS px. All 1,452 paired observations preserved cell and positive-area guide rectangles to 1/64 CSS px. This compares geometry only. Mixed spans can still reserve extra guides. Both variants produced occasional 1/64 px guide boxes with fractional gutters. Check edge pixels separately.

In both versions, 24 distinct layouts created implicit columns at some width. In a separate two-cell case, forcing both cells onto row 1 without column starts created a second column when the grid narrowed to one column. Releasing both row starts with CSS restored the single column in all three engines. Neither layout produced horizontal overflow. The [responsive JSX and out-of-range start cases](#responsive-placement) still need verification on the installed Grid.

### V1 verification

Repeat the 100-cutout comparison with explicitly positioned spans and native placement for ordinary cells. Check that removing a positioned cell restores its guide segments. Verify the [clipping contract](#clipping-contract) and the optional detector separately before choosing a rendering strategy.

Check the [rendering limits](../testing.md#planned-grid-rendering-limits) with a 1 × 1 grid, the four cases above and their responsive counterparts. Count row estimates, mark placements, cut calculations and generated elements separately. Include omitted `solid`, a span clamped to one track at every width, an axis that never cuts, and a cut eligible only at the widest breakpoint. Compare static CSS once and per-cell inline declarations separately. Adding unused breakpoints or an unrelated feature must leave the fixed layout unchanged.

1. Compare production builds of an empty host, a grid with manual marks and the same grid with detection. Report incremental compressed HTML, CSS and client JavaScript separately. Verify that a base installation and its bundle contain no detector code.
2. Count all descendants, decorative elements and mounted content at each width. Adding responsive values for the same layouts must add zero guide sets or copies of content. Check the initial render with scripts disabled, hydration and resizing independently.
3. Check the [detector limits](../testing.md#planned-grid-intersection-limits) per grid and update in Chromium and WebKit. Include first mount, multiple changes in one frame, three consecutive resizes, a single cell changing size, a color-only change, unchanged results, disable with pending work and teardown. Prove each counter catches one extra operation.
4. Profile repeated resizes with detection off and on. Report layout, paint and frame times with browser version, hardware, grid dimensions and sample size. Compare timings only on the same setup. Keep them separate from deterministic operation limits.
5. Repeat on small and large grids, varying cell and mark counts independently. Set byte and element budgets after benchmarking the prototype.

Installed responsive and square-track coverage (`#462`): `tests/unit/layout/grid-responsive.test.tsx` (T1: 13 container + 5 viewport Tailwind v4 compilation, `29rem`/`51rem` overrides, removed-variant safety, custom `card`/`wide` container keys + TS viewport rejection, `@theme static` vs `useBreakpointValue` / `ResponsiveProvider`, scope/guide/square/Flight/Rolldown budgets with +1 controls) and `tests/components/layout/grid-responsive.test.tsx` (T2 symmetric Chromium & WebKit: exact `1×6`/`2×3`/`3×2` reflow at 1 px below/at/above thresholds, independent hosts, nested grids, RTL, `scopeClassName` in flex, `4→2→4` span clamping, out-of-range `colStart` release, implicit column vs responsive `rowStart` stacking, both `grid-square` forms including empty `5×2` `::after` and `500px`/5-col/`20px` `84px` fixed tracks, centered content padding vs gap comparison, scripts-disabled first paint, edited input/selection/focus preservation, `0`/`1`/`4px` frame width invariance near `448px`, and 0 runtime reads/observers/subscriptions).

Installed clipping, insets, and segmented-guides coverage (`#463`): `tests/unit/layout/grid-clipping.test.tsx` and `tests/components/layout/grid-clipping.test.tsx` verify `GR9`/`GR14`/`GR15` (`0` ineligible cut geometry/elements/inline styles, `0` asymmetric-inset extra elements, `0` client reads/observers/subscriptions), `3`/`3`/`5`/`5`/`7` segment runs on `3 × 2`, `10%` whole (`30–100`/`200–270 px`) and segmented (`10–90`/`210–290 px`) trim intervals, LTR/RTL gutter-centered `16 px` openings, transparent clipping over gradients, `display: none` vs `visibility: hidden`/`opacity: 0`/hidden-content preservation, `--grid-cut* : none` grid/cell/overlapping cut suspension, responsive `solid` deferral/tall-to-wide flips/anchor relocation across container breakpoints, and `0`/`2`/`10`/`50`/`100` positioned cutouts on `20 × 10` (`0` and `100` clipped windows respectively).

Installed explicit `GridMark`, CSS mark priority, and page/Cove composition coverage (`#464`): `tests/unit/layout/grid-marks.test.tsx`, `tests/components/layout/grid-marks.test.tsx`, and `tests/components/layout/page-composition.test.tsx` verify implicit-track corner priority in LTR and RTL, arbitrary JSX-order ties (`x={4}` vs `x="end"` through `3 → 4 → 2 → 3`), CSS-hidden reservation and JSX removal release, suppressed corners, missing/invalid line hiding without creating tracks, scripts-disabled first paint, standalone `CornerMarks` border-width isolation inside `GridCell`, and shared-edge/six-column/independent-band/Cove (`7/5`, `4/4/4`, `2/8/2`) page compositions with `0` client reads/observers/subscriptions.

Installed optional `GridIntersections` detector coverage (`#465`): `tests/unit/layout/grid-intersections.test.tsx` and `tests/components/layout/grid-intersections.test.tsx` verify `GI1`–`GI19` ceilings (`1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0` with +1 negative controls), `12`/`6`/`4`/`2` frame and `12`/`8`/`6`/`4` guide counts, `10` outward perimeter points (`14` strokes) for `extend`/`crop`, grid-level and per-cell `--grid-cut*: none` suspension, live CSS responsive `GridMark` reservation without hardcoded breakpoint tables, asymmetric LTR/RTL segmented insets, `28` guides on `20 × 10` with `0`/`1`/`2` detectors, duplicate warning + ownership takeover + teardown, scripts-disabled `0` automatic marks, and `0` React Flight client references / `0 B` detector code in base `Grid`.

### Installed asset sizes and diagnostic timings (`#463`–`#465`)

Historical V1 installed asset sizes measured separately on the repository's production Rolldown builds (React and `cn` external) and serialized manifest `@layer components` CSS at gzip level 9:

| Installed artifact                                                   | Raw bytes | Gzip-9 bytes |
| -------------------------------------------------------------------- | --------: | -----------: |
| `patterns` shared CSS (`patterns.manifest.json`)                     |       738 |          277 |
| `corner-marks` shared CSS (`corner-marks.manifest.json`)             |     2,742 |          660 |
| `grid` shared CSS (`grid.manifest.json`)                             |    21,110 |        3,112 |
| `grid-intersections` shared CSS (`grid-intersections.manifest.json`) |     8,832 |        1,196 |
| Base `grid` module bundle (`Grid`, `GridCell`, `GridMark`)           |    42,856 |       11,550 |
| `grid` + `grid-intersections` combined bundle                        |    69,466 |       18,959 |
| Standalone `grid-intersections` module bundle                        |    43,468 |       11,007 |

Diagnostic resize frame intervals (kept separate from deterministic operation limits above) measured on an Apple M3 Max in Playwright 1.65.1 headless Chromium `159.0.8154.6` at `1280 × 800` viewport across `36` alternating resizes per case after `8` warm-up frames:

| Installed workload (36 alternating resizes, 8 warmups)                 | Grid dimensions & cycle   | Median frame interval | p95 frame interval |
| ---------------------------------------------------------------------- | ------------------------- | --------------------: | -----------------: |
| `20 × 10` unclipped (`0` cuts, detection off)                          | `20 × 10`, `480 ↔ 600 px` |              16.70 ms |           16.70 ms |
| `20 × 10` clipped (`100` positioned cuts, detection off)               | `20 × 10`, `480 ↔ 600 px` |              16.70 ms |           16.80 ms |
| `3 × 2` mixed marks (`cornerMarks="crop"` + `GridMark`), detection off | `3 × 2`, `300 ↔ 360 px`   |              16.70 ms |           16.80 ms |
| `3 × 2` mixed marks + `GridIntersections` active                       | `3 × 2`, `300 ↔ 360 px`   |              16.70 ms |           16.80 ms |
| `10 × 6` plain grid, detection off                                     | `10 × 6`, `480 ↔ 600 px`  |              16.70 ms |           16.80 ms |
| `10 × 6` grid + `GridIntersections` active                             | `10 × 6`, `480 ↔ 600 px`  |              16.70 ms |           16.70 ms |

### Grid stabilization checks (2026-12-14)

The comparison used the same local CLI installation, Vite production build and workloads on both sides of `7ede471e`. React and `cn` were external for the JavaScript measurement. Each shared CSS item was serialized separately before gzip level 9. These figures use a different harness from the historical V1 table.

| Artifact                                          | V1 raw / gzip-9 bytes | Revised raw / gzip-9 bytes |
| ------------------------------------------------- | --------------------: | -------------------------: |
| Shared `corner-marks` CSS                         |           2,742 / 660 |                2,778 / 683 |
| Shared `grid` CSS                                 |        21,110 / 3,112 |             24,834 / 3,708 |
| Shared `grid-intersections` CSS                   |         8,832 / 1,196 |              8,627 / 1,196 |
| Base client bundle, detector absent               |       43,050 / 11,644 |            43,029 / 12,167 |
| Combined client bundle                            |       69,701 / 19,072 |            66,324 / 19,020 |
| 100 fixed manual marks, 10 × 10, installed HTML   |    1,468,882 / 39,524 |             31,499 / 1,086 |
| 99 fixed marks and one responsive, installed HTML |    1,470,608 / 39,941 |             35,137 / 1,491 |
| 100 two-column cells, 20 × 10, no cuts            |           9,891 / 410 |                9,891 / 410 |
| Same cells, 100 cuts                              |        53,539 / 2,314 |             51,399 / 2,283 |

The CM8 counter uses compiled, minified CSS. That measurement fell from 708 to 656 gzip bytes. Check logical suppression in a minified consumer with `lang="en" dir="rtl"` and an inner `lang="ar" dir="ltr"`. A production transform previously replaced the direction selector with a language test. Keep the direction test inside the CSS scope for the corner renderer and the detector probe.

On the same Apple M3 Max, Chromium 159.0.8154.6 at 1280 × 800, the mean time in Layout events for 36 alternating 480/600 px resizes after eight warmups changed from 163.67 to 12.76 ms with 100 fixed marks, from 164.14 to 12.64 ms with 99 fixed and one responsive, and from 4.78 to 8.39 ms with 100 cuts and no detector. The p95 frame interval for 100 fixed marks changed from 183.3 to 16.7 ms. The cut-heavy case needs more layout work even though its markup shrank. Timings are diagnostic.

Regression cases in `tests/components/layout/` and `tests/unit/layout/`:

- `grid.test.tsx` checks the painted horizontal guides for an opaque group and the native placement of mixed spans. For five columns with a three-row span, two- and three-column auto spans and a two-column cell pinned at (4, 2), Chromium used four rows and WebKit and Firefox used three. Expect three or two visible horizontal guides respectively. Check the last boundary with padding. A filled 10 × 10 layout keeps 18 guides even with explicit column starts in flow order.
- `grid-clipping.test.tsx` checks vertical-only percentage trim, unequal tracks, fractional gaps and the painted regions outside a cut. With 20 and 180 px rows, a 20% inset exposes 40–160 px of the remaining vertical stroke.
- `grid-marks.test.tsx` checks both declaration orders, implicit and collapsed tracks, trailing padding, tab order and mixed responsive priority. With scripts disabled, 100 fixed points at gaps of 0 and 14.5 px in both directions gave 1,200 correct centers across Chromium, WebKit and Firefox. This counts positions across 12 layouts. The fixed grid shares 11 tagged probes and one inner span, down from 299 probes. Fully dynamic pairs can still require quadratic output.
- `grid-intersections.test.tsx` checks direct geometry changes at fixed host size, ownership after reordering, CSS suspension and restoration, an empty frame, both responsive mark axes, custom cell attributes and the complete 121 points during alternating resizes. GI6 rejects one synchronous cell read. GI15 still counts every priority style read.

## Grid follow-up checks (2026-12-15)

The following measurements compare the preceding stabilization pass at `7deadd8c` with an isolated Nova installation. Both use a production React build, Tailwind and the same markup inputs. To repeat the measurements, hydrate each grid, warm up for eight frames and alternate the host width for 36 frames. In Chromium 159 on an Apple M3 Max, record Layout time on the main thread and compress the server HTML at gzip level 9. Times are diagnostic.

| Workload                     | Widths       | HTML bytes before → after | Gzip bytes before → after | Mean Layout before → after |
| ---------------------------- | ------------ | ------------------------: | ------------------------: | -------------------------: |
| 100 fixed marks              | 480 / 600 px |           31,499 → 31,499 |             1,086 → 1,317 |            13.43 → 4.90 ms |
| Reverse both axes at md      | 350 / 600 px |        1,200,477 → 78,191 |            37,829 → 1,983 |           217.96 → 9.22 ms |
| Permute both axes at md      | 350 / 600 px |       1,200,049 → 145,557 |            38,824 → 5,405 |          216.62 → 12.25 ms |
| Permute across sm, md and lg | 350 / 600 px |       1,200,049 → 252,084 |           43,423 → 11,917 |          217.96 → 17.11 ms |
| 100 positioned cuts          | 480 / 600 px |           51,399 → 45,454 |             2,283 → 2,249 |             8.54 → 4.98 ms |

- Place 100 marks in row order on lines 1 through 10 of a 10 × 10 grid. Reverse each coordinate by subtracting it from 11. For the permutation, move zero-based index `i` to `(37 * i + 9) % 100`. Cycle the thresholds by index for x and by groups of three for y. At 350, 384, 447, 448, 512, 600 and 350 px, compare the visible winners with the first declaration at each physical point. The two-axis reversal used 21 probes instead of 301. Check that a mark with an authored width retains its independent height, that a custom symbol keeps its intrinsic size and that losing marks collapse on both axes. Independent breakpoint sets can still require pairwise comparisons.
- Span two columns per cell on a 20 × 10 grid. Count the host and all descendants. The 100-cut case fell from 320 to 221 elements. Check that clipping preserves dash phase across the hidden interval and that disabling the cuts restores the full guide.
- Disable page scripts. Return eleven cards from one component in a two-column grid with 25 px rows, 10 px row gaps and 12 px column gaps. Verify segmented openings in RTL with a 5 px vertical inset and a 10% horizontal start inset. Repeat with a full-width solid banner and three ordinary cards. On six irregular rows, check continuous boundaries against the actual first-column cells. Compare the same rows with segmented guides and `guideRows={6}`. The [Grid guide](../components/grid.mdx) explains when to supply a maximum.
- With page scripts disabled, render two full-width cells from a single child on two columns. Set `guideRows={6}`, heights of 30 and 40 px, a 10 px gap and 10% bottom padding. Expect one horizontal stroke at 35 px. Check the bottom end of the second vertical segment against the frame and confirm that the four unused candidates add no height or strokes. The six-row maximum requires five hidden references inside the existing gutter element. In the twelve-card case with two columns, the server rendered 557 gzip bytes with the hint and 389 with direct declarations.
- Render six direct, auto-placed cells with segmented guides, 40 px rows, 12 px row gaps and 10% bottom padding. With scripts disabled, change the container width from 448 to 360 to 400 px. At three, one and two columns, expect three, five and four horizontal segments respectively. Vertical segments must reach the bottom edge. Remove the padding and hide the last four cells with `display: none`. Only one vertical segment should remain. In the original run, the grid reused its guides without adding row references. Grid adds row references for implicit rows only when a cell declares `hidden`, a Tailwind flow-removal utility (`hidden`, `contents`, `sr-only`, `absolute`, `fixed`, or arbitrary `[display:...]`/`[position:...]` with optional variant or `!` modifiers), or inline `style.display` (`none`, `contents`, or `var(...)`) / `style.position` (`absolute`, `fixed`, or `var(...)`), and skips them when explicit `rows` covers every tier. Custom external CSS classes setting `display: none` outside Tailwind utilities are not statically detected; use `hidden`, Tailwind utilities, inline styles, or explicit `rows`.
- In Safari on an iPhone simulator, use three 62 px rows with a solid middle span and a 10% vertical inset. Focus an input above the grid, type, rotate to landscape and back, submit and dismiss the keyboard. Check both ends of the guide on the screenshot. In Safari 27.2 on an iPhone 17 Pro simulator the lower stroke reached the frame when its two ends were anchored separately. Anchoring the start and taking the size of the inset box restored the two 43.4 px strokes. The field retained its value, focus and selection through rotation.

### Architecture deepening checks (2026-12-16)

Measured on the same machine comparing pre-refactor `58aa32e4` with post-PR #482 `70304607` ([ADR-0040](../adr/0040-grid-internal-seams.md)) in Playwright 1.65.1 Chromium 159 (`1280 × 800`, 8 warmups + 36 alternating resizes; 3 + 10 for `100 × 100`) and WebKit 27.2, with server HTML compressed at gzip level 9. Times are diagnostic.

| Workload (`58aa32e4 → 70304607`)         | Widths       | DOM nodes before → after | Gzip HTML before → after | Mean Layout before → after |
| ---------------------------------------- | ------------ | -----------------------: | -----------------------: | -------------------------: |
| `30 × 30` styled (`p-4`, 900 cells)      | 600 / 720 px |                989 → 960 |            1,188 → 672 B |             2.05 → 1.90 ms |
| `30 × 30` styled (`p-4`) + `y="end"`     | 600 / 720 px |                995 → 968 |                        — |             2.18 → 1.92 ms |
| 5-tier cascade (100 cells, 40 `solid`)   | 350 / 680 px |                510 → 411 |          7,258 → 5,636 B |           25.46 → 24.58 ms |
| `100 × 100` styled (`p-4`, 10,000 cells) | 800 / 900 px |          10,299 → 10,200 |          4,287 → 2,649 B |           16.79 → 13.51 ms |

_`100 × 100` styled (`p-4`) + `y="end"` dropped from `10,305 → 10,208` elements (`99 → 0` row probes, `4 → 6` mark probes) and `5,137 → 2,904 B` gzip; `10 × 10` styled (`p-4`) + `y="end"` dropped from `135 → 128` elements (`9 → 0` row probes) and `706 → 496 B` gzip; explicit responsive `rows={{ base: 3, md: 2 }}` with a `hidden` cell dropped from `15 → 13` elements (`2 → 0` row probes) and `362 → 292 B` gzip. Historical workloads (`100` fixed/reversed/permuted marks, `20 × 10` `100` cuts) kept identical element and byte counts. Live React `<Profiler>` stress (50 rapid parent renders, competing mark toggle, and `4 → 3 → 2 → 4` resize sweep) preserved focused `<input>` node identity, value, and selection with `1` memoized child render, `0` runtime geometry reads, observers, or `matchMedia` subscriptions, and `0 px` scripts-disabled SSR parity across Chromium and WebKit._

## Grid line and mark priority regressions

- With scripts disabled, render a two-column grid 200 px tall with 40 px implicit rows. Give the first cell a two-row span and add two ordinary cells. Expect one horizontal guide at 40 px and `y="end"` at 80 px. Adding a mark at (2, 3) or hiding the guides must leave the end mark at 80 px.
- Repeat with scripts, guides and `GridIntersections` enabled. Place a single manual mark at `x={2} y="end"`. The automatic mark on the bottom frame stays visible below it. Shrink the grid to 80 px and restore it to 200 px. The manual mark takes priority only while the tracks reach the frame.
- In one column with 10 px rows, stack two cells spanning three rows each. Hide a third cell at row 10 with `display: none`. Expect `y="end"` at 60 px with guides on or off, even as a second mark enters and leaves line 7.
- With scripts disabled, fill two columns and two 20 px rows in a 100 px tall grid. Append an empty group or a hidden cell. The only horizontal guide stays at 20 px.
- With guides off, increase two equal row spans in one column from 10 to 1,000. The number of probes for `y="end"` stays constant. For two grouped cards, setting `guideRows={1000}` must leave the HTML length unchanged.
- Change a child component from zero to four cards and back. A directly declared button cell keeps focus and its visible `::after` badge, with or without `guideRows`.
- In a 300 × 200 px grid with two equal tracks per axis, set a 10% column gap and a 20% row gap. Expect the automatic mark at (150, 100) px. Change padding, track widths or alignment without resizing the grid. Marks must follow the guides. Color and opacity changes alone require no geometry reads or recalculations.
- In a 3 × 3 grid with no gaps, collapse the middle row and column to zero. Expect nine distinct intersections. A manual mark at either (2, 2) or (3, 3) reserves the same crossing, leaving eight automatic marks.
- Use two equal rows, 299 px and 1 px columns and a 2 px frame. The vertical guide meets the center of the right frame edge. Expect one mark at each right corner and at the middle horizontal guide. Both `crop` and `extend` retain the outward strokes. In a separate grid with three equal columns and `80px 80px 0px` rows, expect four distinct points on the bottom edge.
- On a 3 × 3 `grid-square`, move a `solid` cell from (1, 1) to (2, 2) at `md` and double both spans. Check the server HTML in each responsive mode. The clipped cell emits placement, square sizing and clipping classes only for the selected mode.
- Add and remove a manual mark in a flat keyed list with zero or three cells. With unchanged tracks, expect zero geometry reads, recalculations and new observers ([GI15–GI17](../testing.md#enforced)). With three cells, the focused input keeps its selection.
