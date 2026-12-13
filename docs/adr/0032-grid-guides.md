# ADR-0032: Keep Grid guides independent of cells

Accepted on 2026-12-13 for the planned layout Grid.

A grid with three columns can show the same guides before and after content arrives. When a cell spans the first two columns, the author can let the guide between them run through the cell or clip just that segment. Drawing borders on cells would lose both the empty grid and the choice to show that segment.

Use the [Geist Grid comparison](../testing/grid-parity.md) in each design round. Cover all documented examples and quality guidance, identify the additional capabilities and count the work each adds. Keep the grid usable independently of any consuming site's page structure or theme.

## Independent layout primitives

Plan three separately installable registry items. `Section` groups a region of the page, `Container` controls content width and alignment, and `Grid` arranges cells in rows and columns. Installing any one must leave the other two optional, including through [transitive dependencies](0024-workspace-dependencies.md). Each works with ordinary host markup.

An article can use a section and a container without creating a grid. A grid in an existing sidebar can use the space its host provides. Its container queries must work without the `Container` component. The [page composition cases](../testing/grid-parity.md#page-composition) exercise these boundaries. Ownership of frame rails remains open.

## Grid layout

The `grid` registry item exports `Grid`, `GridCell` and `GridCross`. `Grid` owns the guides and works on its own. A shared `GridSystem` is optional.

The base components support React Server Components. Server-rendered layout, responsive placement, guides, clipping and manual marks work before hydration and with page scripts disabled. Keep a single set of decorations across responsive sizes. Adding a breakpoint must never duplicate the content or guides.

- `<Grid columns={3}>` lets content create rows. Explicit `rows` reserves tracks even in an empty grid. Authors set height, aspect ratio and track sizes with CSS or utilities such as `auto-rows-fr` and `auto-rows-[200px]`. Provide a CSS utility that derives the aspect ratio from the active column and row counts for square tracks.
- Responsive values such as `columns={{ base: 1, md: 2, lg: 3 }}` inherit the last defined value as width increases. Use [Container Breakpoints](../../GLOSSARY.md#language) by default (`responsive="container"`). With `responsive="viewport"`, use viewport Breakpoints.
- A cell can specify a span or explicit row and column coordinates. Coordinates can overlap intentionally. Authors control stacking with CSS and keep content in reading order in the DOM.
- Cells start transparent with no padding. Both placement forms support [Guide Clipping](../../GLOSSARY.md#language). A `solid` cell hides the guide segments crossing its interior.

## Decoration

Hiding or thickening a guide leaves cell dimensions and positions unchanged. Give horizontal guides, vertical guides and the outer frame independent controls. Inheritable CSS properties control visibility, color, opacity, thickness and stroke style (solid, dotted or dashed).

A theme can use CSS to show or hide guides, crosses and patterns and to change clipping on individual cells. Switching these treatments keeps the same JSX and mounted content. For example, a focused field spanning two columns keeps its selection when a theme reveals the guide behind it.

Support clipping over a transparent cell so the underlying image or gradient remains visible. Verify the [scope of transparent clipping](../testing/grid-parity.md#transparent-clipping) before choosing the rendering technique.

## Optional intersection detection

CSS positions the guides and any marks the author places explicitly. Installing or importing `grid` alone must never pull in `grid-intersections`, even indirectly. The separate item exports `GridIntersections`. Mount it inside a grid to enable [Automatic Intersection Detection](../../GLOSSARY.md#language) for that grid alone.

`GridIntersections` owns measurement for all automatic marks in one grid. Share at most one live `ResizeObserver` across that grid. Coalesce invalidations into at most one calculation per animation frame. Read each affected cell at most once per update and reuse unchanged measurements. Marks consume the shared result. Skip React updates when that result is unchanged.

A color-only change triggers no intersection calculation. Unmounting releases observers, cancels pending work and stops measurements. The grid keeps its layout, guides and manual marks.

The [planned limits](../testing.md#planned-grid-intersection-limits) describe this cost per grid. Executable checks and incorporation into the [shared paths inventory](0022-shared-path-cost-contracts.md#shared-paths) remain open before the detector ships.
