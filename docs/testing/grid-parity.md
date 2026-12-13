# Grid parity and performance

For each [Grid design decision](../adr/0032-grid-guides.md), check the affected [Geist Grid](https://vercel.com/geist/grid) examples, the added capabilities and their cost. Refresh this list when the reference changes. Record the test or observation for each case before claiming parity. Component checks are pending implementation. The CSS experiment below covers one specific layout.

## Reference cases

| Geist example                                                                                             | What to verify locally                                                                                 |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| [Empty grid](https://vercel.com/geist/grid#grid)                                                          | Show five columns and two rows without children. Keep tracks square as the grid resizes.               |
| [Auto-placement](https://vercel.com/geist/grid#basic-grid)                                                | Flow six cells into three columns and two rows in source order.                                        |
| [Solid cells](https://vercel.com/geist/grid#solid-cells)                                                  | Offset two spans on adjacent rows. Hide only their interior guide segments.                            |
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
- Exercise implicit rows with uneven content and explicit rows before content arrives. Test spans and coordinates, default container sizing and viewport sizing. Resize a sidebar without resizing the window.
- Toggle guides, crosses, patterns and clipping with CSS while editing a field. Check its selection, focus and identity. Compare cell bounds before and after changing guide width.
- Run two grids together. Enable detection in one, then disable it. Manual marks and the other grid must remain intact.

## Page composition

Check each planned item on its own. Inspect the installation dependencies and render a `Section` with a heading, a `Container` with an article, and a responsive `Grid` in an ordinary sidebar. None should require another layout item. Then add a section with a narrow article between two grids. The article should need no grid or placeholder cells.

Use the Cove homepage as an additional design case. A full-width section owns its background and horizontal rule. A centered frame supplies two [Frame Rails](../../GLOSSARY.md#language). The project grid splits 7/5, the summary 4/4/4 and the form 2/8/2 with patterned sides. Only the internal divisions move. At the join, marks can belong to either grid or the frame. Check for duplicate strokes and marks.

Compare continuous rails across a patterned spacer, interrupted rails that skip the spacer and hidden rails. A full-width feature without a frame interrupts both visible modes. At narrow widths, remove the form's side tracks and keep the rails aligned. Check a narrower frame separately from a narrower child. The rail API is open.

## Transparent clipping

On 2026-12-13, a standalone CSS probe used a single pseudo-element with repeated gradients and two rectangular [mask cutouts](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/mask-composite). Four cells occupied equal tracks. Two opposite corner cells each spanned two tracks. The same CSS variables set placement and mask dimensions.

With page scripts disabled in Chromium 159.0.8154.6 and WebKit 27.2, resize from 600 to 400, 200, 545 and back to 600 CSS pixels. The grid changed between 3 × 2, 2 × 3 and 1 × 6 and kept its square track ratio. Sampled pixels inside the cutouts matched the underlying gradient. Neighboring guide samples and cell bounds matched the unclipped control.

This establishes feasibility with known coordinates. Still verify implicit rows, uneven tracks, arbitrary automatic placement, overlaps, image backgrounds and painting cost at scale.

## Performance

On 2026-12-13, Chromium 159.0.8154.6 loaded the public examples with page JavaScript disabled. After styles loaded, the responsive example reflowed at viewport widths of 390, 840 and 1350 CSS pixels. Counts below exclude the grid root. A guide element counts as displayed when it generates a layout box.

| Geist example       | Content cells | Guide elements in DOM | Displayed guide elements | All descendant elements |
| ------------------- | ------------: | --------------------: | -----------------------: | ----------------------: |
| Auto-placement      |             6 |                     6 |                        6 |                      13 |
| Responsive tracks   |             6 |                    30 |                        6 |                      41 |
| Responsive clipping |             4 |                    30 |                        6 |                      39 |

Use the same content and geometry for each comparison. These counts describe the examples on that date. They say nothing about frame time on their own.

1. Compare production builds of an empty host, a grid with manual marks and the same grid with detection. Report incremental compressed HTML, CSS and client JavaScript separately. Verify that a base installation and its bundle contain no detector code.
2. Count all descendants, decorative elements and mounted content at each width. Adding responsive values for the same layouts must add zero guide sets or copies of content. Check the initial render with scripts disabled, hydration and resizing independently.
3. Check the [detector limits](../testing.md#planned-grid-intersection-limits) per grid and update in Chromium and WebKit. Include first mount, multiple changes in one frame, three consecutive resizes, a single cell changing size, a color-only change, unchanged results, disable with pending work and teardown. Prove each counter catches one extra operation.
4. Profile repeated resizes with detection off and on. Report layout, paint and frame times with browser version, hardware, grid dimensions and sample size. Compare timings only on the same setup. Keep them separate from deterministic operation limits.
5. Repeat on small and large grids, varying cell and mark counts independently. Set byte and element budgets after benchmarking the prototype.
