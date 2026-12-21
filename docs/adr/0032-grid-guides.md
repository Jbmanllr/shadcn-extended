# ADR-0032: Keep Grid guides independent of cells

Accepted on 2026-12-13 for the planned layout Grid.

> Delivery status (2026-12-21): All six layout items (`patterns`, `corner-marks`, `section`, `container`, `grid`, `grid-intersections`) are shipped in `registry.json`, and `PE1`–`PE4`, `CM1`–`CM10`, `GR1`–`GR18`, and `GI1`–`GI19` are enforced in [the quality register](../testing.md#enforced).

A grid with three columns can show the same guides before and after content arrives. When a cell spans the first two columns, the author can let the guide between them run through the cell or clip just that segment. Drawing borders on cells would lose both the empty grid and the choice to show that segment.

Use the [Geist Grid comparison](../testing/grid-parity.md) in each design round. Cover all documented examples and quality guidance, identify the additional capabilities and count the work each adds. Keep the grid usable independently of any consuming site's page structure or theme.

## Independent layout primitives

Plan three separately installable layout primitives. `Section` groups a region of the page, `Container` controls content width and alignment, and `Grid` arranges cells in rows and columns. Installing any one must leave the other two optional, including through [transitive dependencies](0024-workspace-dependencies.md). Each works with ordinary host markup.

An article can use a section and a container without creating a grid. A grid in an existing sidebar can use the space its host provides. Its container queries must work without the `Container` component. The [page composition cases](../testing/grid-parity.md#page-composition) exercise these boundaries.

On 2026-12-14 we chose to publish [composition recipes](#composition-recipes) in the documentation. V1 has no `GridSystem` component or required group wrapper. Ordinary ancestors can share visual tokens, while each responsive grid can use its own available width. A narrower grid inside a cell may need fewer columns than the page around it.

## Registry installation

The six planned registry items have the following direct dependencies within this family.

| Item                 | Depends on                 | Provides                              |
| -------------------- | -------------------------- | ------------------------------------- |
| `patterns`           | None                       | Standalone CSS for hatching and dots  |
| `corner-marks`       | None                       | Standalone `CornerMarks`              |
| `section`            | None                       | `Section`                             |
| `container`          | `corner-marks`             | `Container`                           |
| `grid`               | `patterns`, `corner-marks` | `Grid`, `GridCell` and `GridMark`     |
| `grid-intersections` | `grid`                     | Optional `GridIntersections` detector |

Use one CSS-only `registry:style` item for [background patterns](#background-patterns). Its `css` object owns both utilities and their matching cell rules. It adds no files, packages or theme definitions. A host using only `section`, `container` or plain markup can request `patterns` separately.

Installing `grid` includes both patterns. Installing `container` or `grid` includes the shared corner renderer. Keep one copy of each file and rule regardless of installation order. Only `grid-intersections` pulls in the detector. Verify the [installation cases](../testing/grid-parity.md#registry-installation) independently of the source import graph.

## Section and container sizing

`Section` fills the available width of its parent. Its height follows its content. It starts transparent with visible overflow and no margin, padding or rules.

`Container` centers itself and fills the available width up to the host's [`max-w-7xl`](https://tailwindcss.com/docs/max-width) value (`--container-7xl`, 80rem in the default Tailwind theme). It adds no padding or minimum side gutter. Set `--layout-max-width` on an ancestor to change the cap for several containers together. A local `className` or `style` can override the width or alignment, for example `max-w-none` for an uncapped band or `ms-0 me-auto` to align to the inline start. Keep sizing and spacing in CSS. Omit dedicated `size`, `align` and `padding` props.

Horizontal padding on `Section` leaves space outside the container's rails. Padding on `Container` moves the content inward while the rails stay in place. To narrow an article without moving the page rails, limit the width of the article inside the container.

## Page edges

`Section` owns its background and optional horizontal rules across the available width. `Container` draws optional [Frame Rails](../../GLOSSARY.md#language) on its own edges. This keeps the rails aligned when the frame changes width or moves off center. For continuous rails, put vertical padding inside that container. An inner article can be narrower without moving the rails.

`Grid` draws a complete [Grid Frame](../../GLOSSARY.md#language) by default. Omitting `frame` is equivalent to `frame={true}`. This gives a standalone grid a visible perimeter even before its cells arrive. Use `frame={false}` to remove all four edges while keeping the interior guides. Changing a parent's rails, rules or padding leaves this choice intact.

| Component   | Prop    | Omitted  | `true`         | `false` | Partial selection                                                 |
| ----------- | ------- | -------- | -------------- | ------- | ----------------------------------------------------------------- |
| `Section`   | `rules` | None     | Top and bottom | None    | `"top"` or `"bottom"`                                             |
| `Container` | `rails` | None     | Both sides     | None    | `"start"` or `"end"`                                              |
| `Grid`      | `frame` | All four | All four       | None    | `"horizontal"` for top and bottom, `"vertical"` for the two sides |

Use the boolean shorthand for a complete set, as in `<Section rules>` and `<Container rails>`. A start rail sits on the left in LTR and on the right in RTL. The orientations of `frame` follow the same stroke convention as [`guides`](#interior-guide-axes). Each prop controls only its own edges.

Assign each shared edge to one element. A repeated translucent line can darken even when the two strokes coincide exactly. Components do not inspect neighboring items or coordinate through a client provider to decide which edges to draw.

Keep `Section` and `Container` thin. Each adds one box around ordinary content. A frame can display its own decorative marks without installing `grid`. A section with a centered heading needs neither a grid nor placeholder cells.

At a join between grids, each grid places its own marks. If two marks coincide, the author chooses which side draws that point. The container owns marks on its rails. Keep this choice local to the page composition so no detector has to measure adjacent grids or scan the page.

### Edge tokens

Each owner reads its inherited visual tokens on the element that paints the edge.

| Default         | Section                     | Container           | Grid                 |
| --------------- | --------------------------- | ------------------- | -------------------- |
| `var(--border)` | `--section-rule-color`      | `--rail-color`      | `--frame-color`      |
| `1px`           | `--section-rule-width`      | `--rail-width`      | `--frame-width`      |
| `solid`         | `--section-rule-style`      | `--rail-style`      | `--frame-style`      |
| `1`             | `--section-rule-opacity`    | `--rail-opacity`    | `--frame-opacity`    |
| `visible`       | `--section-rule-visibility` | `--rail-visibility` | `--frame-visibility` |

CSS can hide or restore a side selected by its prop, including at a responsive threshold. A side excluded by the prop stays absent even if a token requests `visible`. For an eligible side, resolve the logical side's visibility first, then the owner's shared visibility, then `visible`. Insert `block-start` or `block-end` before `-visibility` for horizontal strokes and `inline-start` or `inline-end` for vertical strokes. For example, use `--section-rule-block-end-visibility` for the bottom rule and `--rail-inline-start-visibility` for the start rail.

```tsx
<Grid columns={3} className="[--frame-block-start-visibility:hidden]" />
```

This leaves three sides visible. A hidden frame edge no longer contributes to [automatic intersections](#optional-intersection-detection). Opacity affects only paint. Neither setting changes the visibility of the content, the interior guides or explicit marks.

### Edge rendering

Draw edges with CSS without consuming layout space. Toggling a stroke or changing its thickness must preserve the host dimensions, available query width and cell positions. Keep rails and marks visible over opaque backgrounds, including a mark extending across a join. Preserve focus indicators and pointer access to the content.

Each primitive owns its edge rendering. Add no wrapper for edges and no decorative elements for edges excluded by props. A side hidden only by CSS can still reappear. Drawing the edges requires no client JavaScript, geometry reads or observers. Count the optional detector separately. The [planned edge limits](../testing.md#planned-page-edge-limits) apply per host.

### Composition recipes

When a section supplies both horizontal rules and its container supplies both rails, turn off the frame on the flush grid. With padding between the grid and those edges, omit `frame` to keep a separate inner outline.

```tsx
<Section as="div" rules>
  <Container rails>
    <Grid columns={3} frame={false}>
      <GridCell>Projects</GridCell>
      <GridCell>Tasks</GridCell>
      <GridCell>Leads</GridCell>
    </Grid>
  </Container>
</Section>
```

When the container supplies just the two rails, let the grid close the top and bottom.

```tsx
<Container rails>
  <Grid columns={3} frame="horizontal">
    <GridCell>Projects</GridCell>
    <GridCell>Tasks</GridCell>
    <GridCell>Leads</GridCell>
  </Grid>
</Container>
```

For two, three and one cell on successive rows, use a single six-column grid when the rows share a layout. Give the first row two spans of three, the second three spans of two and the last one span of six. Set both starts and use [`solid`](#guide-clipping-in-v1) on each cell to hide the guides inside its span. The grid supplies the perimeter once.

For bands with independent layouts, show how an ordinary parent can draw the sides and bottom. Give each band one top rule and use `frame={false}` on the grids. The first band closes the top and each subsequent band supplies one separator. Include a text band without a grid. Keep the example's CSS alongside its markup in the documentation.

## HTML and styling

Use native elements for layout. Preserve reading order and the host's keyboard behavior. Leave interactive [ARIA grid](https://www.w3.org/WAI/ARIA/apg/patterns/grid/) roles and focus management to widgets that implement them.

| Part             | Default element   | Public `data-slot` |
| ---------------- | ----------------- | ------------------ |
| `Section`        | `section`         | `section`          |
| `Container`      | `div`             | `container`        |
| Grid query scope | `div` when needed | `grid-scope`       |
| `Grid`           | `div`             | `grid`             |
| `GridCell`       | `div`             | `grid-cell`        |
| `GridMark`       | `span`            | `grid-mark`        |
| Interior guide   | Decorative        | `grid-guide`       |

The typed `as` prop on `Section`, `Container`, `Grid` and `GridCell` accepts `div`, `section`, `article`, `aside`, `header`, `footer`, `main`, `nav` and `form`. Infer native attributes, event targets and refs from the selected HTML element, or from the default when `as` is omitted. The author chooses a valid nesting context for each element and its children, including decorations. Keep `GridMark` decorative with `aria-hidden="true"`. Omit `render`, `asChild` and custom component substitution in V1. Keep internal measurement and clipping helpers private.

Only `GridCell` also accepts `as="a"` and `as="button"`. The cell itself is the native link or button. Preserve its keyboard behavior, visible focus indicator and position in the reading order. Keep other controls outside the interactive cell. When a card needs several actions, put those controls inside a non-interactive cell.

For `as="button"`, default `type` to `"button"` so a cell inside a form only submits or resets it when the author explicitly requests `type="submit"` or `type="reset"`. For `as="a"`, require `href` in TypeScript. If untyped input omits it, keep the anchor and leave the destination unset.

```tsx
<Grid columns={2}>
  <GridCell as="a" href="/projects">
    Explore projects
  </GridCell>
  <GridCell as="button" onClick={openProjectDialog}>
    Create project
  </GridCell>
</Grid>
```

Each layout primitive renders its own host directly. V1 introduces no public or internal `Box` component. Selecting a native tag needs no shared runtime, and each primitive already determines which children it renders. Existing components that compose custom elements through Base UI retain their own `render` contracts.

Use the default [`section`](https://html.spec.whatwg.org/multipage/sections.html#the-section-element) for a thematic part of a page, usually with a heading. Use `<Section as="div">` for a purely visual band or a more specific element such as `nav` for navigation. The chosen element replaces the default host and keeps its public slot.

A heading helps readers navigate by heading level. To also expose an important section as a [named region](https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/), reference its visible heading with `aria-labelledby`. A heading inside the section does not name the region by itself.

```tsx
<Section aria-labelledby="projects-heading">
  <Container rails className="px-6 py-12">
    <h2 id="projects-heading">Projects</h2>
    <p>Four projects are active.</p>
  </Container>
</Section>
```

Pass native props, including `id`, `dir`, ARIA attributes, `style`, `className` and `ref`, to the selected element. On `Grid` that element owns the CSS tracks. When a query scope surrounds it, use `scopeClassName` to style the outer box in its parent layout.

Reserve `data-slot` and the attributes that control layout or decoration. Reject caller overrides in the public types and give the component's values precedence at render time, including when a caller spreads untyped props. Keep an absent internal state absent. Forward unrelated attributes such as `data-testid` and `data-category` unchanged.

```tsx
<Grid
  columns={{ base: 1, md: 3 }}
  scopeClassName="min-w-0 flex-1"
  className="gap-4"
>
  <GridCell as="article">Overview</GridCell>
</Grid>
```

Target zero scope wrappers for a simple static grid or a viewport grid and at most one for container queries. Marks and `solid` require no additional scope. Preserve the same content nodes and focus as the available width changes. [Verify the wrapper counts and behavior](../testing/grid-parity.md#html-and-styling) before promising these optimizations.

### List recipes

V1 excludes `ul`, `ol` and `li` from the layout primitives' `as` options. Guides and marks share the grid with its cells. A [native list](https://html.spec.whatwg.org/multipage/grouping-content.html#the-ul-element) cannot contain those decorative elements directly, even with `aria-hidden`. The [list experiments](../testing/grid-parity.md#list-recipes) found problems with automatic rows, numbering and selectors when relocating those elements. Keep a single rendering path for decorated grids.

For a simple list, use native HTML with CSS Grid. Choose `ol` when order matters. A native list can also sit inside a layout primitive.

```tsx
<ul className="grid gap-4 md:grid-cols-3">
  <li>Project A</li>
  <li>Project B</li>
  <li>Project C</li>
</ul>
```

For a decorated collection that needs list semantics without numbering, opt in to [list and listitem roles](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/list_role). Put the roles on the existing hosts. Both remain optional and the author supplies them together.

```tsx
<Grid columns={3} role="list" cornerMarks="crosshair">
  <GridCell role="listitem">Project A</GridCell>
  <GridCell role="listitem">Project B</GridCell>
  <GridCell role="listitem">Project C</GridCell>
</Grid>
```

Keep decorations out of the accessibility tree. They still count as DOM siblings. To style the last cell in this recipe, use `:nth-last-child(1 of [role="listitem"])` or assign the style to that cell directly.

## Grid layout

The `grid` registry item exports `Grid`, `GridCell` and `GridMark`. Keep track counts, placement and manual coordinates typed. Share visual settings through inherited CSS properties on any ancestor. Each grid initializes its own tracks and coordinates so a nested grid can use a different geometry.

The base components support React Server Components. Server-rendered layout, responsive placement, guides, clipping and manual marks work before hydration and with page scripts disabled. Keep a single set of decorations across responsive sizes. Adding a breakpoint must never duplicate the content or guides.

- `<Grid columns={3}>` lets content create rows. Explicit `rows` reserves tracks even in an empty grid. Authors set height, aspect ratio and track sizes with CSS or utilities such as `auto-rows-fr`, `auto-rows-[200px]` and [`grid-square`](#square-tracks).
- Responsive values such as `columns={{ base: 1, md: 2, lg: 3 }}` inherit the last defined value as width increases. Use [Container Breakpoints](../../GLOSSARY.md#language) by default (`responsive="container"`). With `responsive="viewport"`, use viewport Breakpoints.
- `GridCell` uses auto-placement by default. Each of `colStart`, `rowStart`, `colSpan` and `rowSpan` is optional and responsive. Limit the column span to the active column count, or to the columns remaining from an explicit start. For example, a span of three starting at column two in a three-column grid occupies two columns. Recompute the limit at each breakpoint so the requested span can return without creating implicit columns.
- Coordinates can overlap intentionally. Authors control stacking with CSS and keep content in reading order in the DOM.
- Cells start transparent with no padding. A span alone leaves the guides visible.

Follow the grid's writing direction for placement, guides and marks. In a right-to-left layout, column line 1 and `x="start"` are on the right, and `x="end"` is on the left. Keep row order and DOM reading order intact.

Use native `gap`, `row-gap` and `column-gap` with zero spacing by default. A gap separates tracks, cell padding spaces the content inside a cell, and a guide inset shortens the stroke. When a gutter opens, center the guide and its marks between the facing track edges. Authors specify each gap once in CSS. The [gutter experiment](../testing/grid-parity.md#direction-and-gutters) checks this without page scripts.

### Square tracks

Rows follow content by default. Opt into `grid-square` for equal columns and square tracks. A cell spanning several tracks also covers the intervening gaps. Its outer shape can be rectangular even with equal spans if horizontal and vertical gaps differ.

- Use `className="grid-square gap-5"` for a gallery. A visible, in-flow cell spanning one column and one row supplies a square reference through `aspect-ratio: 1`. Equal flexible rows share its height. Keep at least one such cell at each layout and let its content fit. A span that happens to shrink to one column at a narrow width is unreliable as a reference. Larger content can increase the row height. For an empty grid with explicit `rows`, supply the reference with a pseudo-element. Leave the first slot free for auto-placement when cells are present.
- Use `className="grid-square [--grid-gap:20px]"` when every cell can span multiple tracks or the track size must stay fixed as content grows. The length sets the column gap and determines the size of explicit and implicit rows. The row gap defaults to the same length and can be overridden with `gap-y-*`. Avoid a competing `gap` or `column-gap` declaration. Use `[--grid-gap:0px]` for fixed square tracks with no gutter.

The second form uses the nearest inline-size query container as its width reference. An existing ancestor works if its content width matches the grid's usable width, including in viewport mode. At width `W` with `C` active columns and horizontal gap `g`, each side measures `(W - (C - 1) × g) / C`. Allow enough space for the gaps. Use lengths such as `rem`, `px` or `cqi` and avoid percentage row gaps on an auto-height grid. Keep content within fixed tracks or provide accessible overflow.

Reset `--grid-gap` and the private row calculation on each grid so nested grids can size independently. Only `grid-square` activates square sizing. The author selects the strategy in CSS. Omit automatic detection, blanket `contain: size`, extra DOM nodes and client measurements. [Verify both forms](../testing/grid-parity.md#square-tracks).

### Invalid numeric values

Numeric counts, starts, spans and mark coordinates must be finite positive integers. Apply the following fallbacks before generating tracks or decorations, including for responsive entries. Warn in development. Keep rendering the content in production.

| Invalid input            | Fallback                                       |
| ------------------------ | ---------------------------------------------- |
| `columns`                | One column                                     |
| `rows`                   | Let content create rows                        |
| `guideRows`              | Use automatic guide placement                  |
| `colSpan` or `rowSpan`   | One track on that axis                         |
| `colStart` or `rowStart` | `"auto"` on that axis, suspending `solid`      |
| `x` or `y`               | Hide the mark until both coordinates are valid |

An integer beyond the current grid can be valid. Preserve the [responsive placement rules](#responsive-placement) and [missing line behavior](#intersection-marks) for those values.

## Responsive placement

When `colStart` exceeds the active column count, release **both** starts to `"auto"` and suspend `solid`. Keep the spans subject to the usual column limit. Restore the requested placement and eligible cuts when the starting column exists again. Moving the cell to the last available column could cover another cell.

For example, a cell with `colStart={3} rowStart={1} colSpan={2} solid` occupies columns 3 and 4 on the first row of a four-column grid. At two columns it flows into the next available pair and leaves the guide between them visible. At one column it occupies one track.

When cells specify only `rowStart`, CSS places them on that row even if it needs an extra column. To stack two cells on narrow layouts, release the row explicitly.

```tsx
<Grid columns={{ base: 1, md: 2 }}>
  <GridCell rowStart={{ base: "auto", md: 1 }}>A</GridCell>
  <GridCell rowStart={{ base: "auto", md: 1 }}>B</GridCell>
</Grid>
```

`rows` sets a minimum. Content, `rowStart` and `rowSpan` can extend the grid. Enabled horizontal guides follow the additional rows. Vertical guides cover only the boundaries between declared columns, even when CSS creates implicit columns. Leave [placement conflicts](../testing/grid-parity.md#responsive-placement) to CSS without client measurements, collision handling or extra decoration.

### Guides for grouped cells

When a child component returns several cells, the server cannot inspect their heights, spans or visibility. On 2026-12-15 we added an optional `guideRows` count for those groups. Pass a single maximum across all widths. Use it to prepare horizontal boundaries and segmented vertical guides. Preserve the minimum required by explicit rows and direct cells. When omitted, retain automatic guide placement. Ignore the hint if all cells are known directly.

Keep the guide count separate from `rows`. It must not size tracks, influence placement, make a mark coordinate valid or require a client measurement. Check the actual lines in CSS so extra capacity leaves no visible stroke. A maximum below the number of rows hidden by a component can omit guides. See the [rendered cases](../testing/grid-parity.md#grid-follow-up-checks-2026-12-15).

## Responsive thresholds

Follow the host's [Tailwind v4 breakpoints](https://tailwindcss.com/docs/responsive-design). In both modes, every responsive object requires a `base` value for widths below the first threshold. This applies to `columns`, `rows`, cell starts and spans, and both `GridMark` coordinates. A scalar such as `columns={3}` still applies at every width. Optional props can still be omitted.

Check `Grid` props against the declared mode, defaulting to container keys. TypeScript does not infer a child's generic mode from its JSX parent. By default, `GridCell` and `GridMark` accept the union of registered keys. Unknown names remain invalid. Authors can narrow the type explicitly with `<GridCell<"viewport"> colSpan={{ base: 1, md: 2 }} />` or `<GridMark<"viewport"> x={{ base: 1, md: 2 }} y={1} />`. This affects type checking only. The enclosing grid selects the active queries in CSS. A child key absent from that mode has no effect. This requires no React context or subscriptions.

The default theme provides 13 container names and five viewport names.

| Name  | Container (`--container-*`) | Viewport (`--breakpoint-*`) |
| ----- | --------------------------- | --------------------------- |
| `3xs` | `16rem`                     | —                           |
| `2xs` | `18rem`                     | —                           |
| `xs`  | `20rem`                     | —                           |
| `sm`  | `24rem`                     | `40rem`                     |
| `md`  | `28rem`                     | `48rem`                     |
| `lg`  | `32rem`                     | `64rem`                     |
| `xl`  | `36rem`                     | `80rem`                     |
| `2xl` | `42rem`                     | `96rem`                     |
| `3xl` | `48rem`                     | —                           |
| `4xl` | `56rem`                     | —                           |
| `5xl` | `64rem`                     | —                           |
| `6xl` | `72rem`                     | —                           |
| `7xl` | `80rem`                     | —                           |

Tailwind compiles the thresholds from the host theme. Native CSS queries respond immediately when the nearest grid scope or viewport resizes. Apply the same active tier to tracks, cells, clipping and marks. A removed variant must neither break the host build nor silently restore the stock width. Keep a single set of children and guides, with no runtime width table or client subscription.

For example, the following belongs in the **host stylesheet**. Rebuilding the host moves `md` to 29rem in a container and 51rem in the viewport. The [static theme option](https://tailwindcss.com/docs/theme#generating-all-css-variables) also publishes those tokens for consumers that read CSS variables at runtime.

```css
@theme static {
  --container-md: 29rem;
  --breakpoint-md: 51rem;
}
```

Changing an existing width takes only an ordinary `@theme` override and a rebuild. Use `@theme static` when zero-provider [responsive hooks](../guides/resolution-cascade.mdx#global-config--responsiveprovider) (and un-overridden tiers inside a `ResponsiveProvider`) also need to see those values. Explicit `ResponsiveProvider` breakpoint overrides take precedence over published `:root` viewport tokens for hooks in their subtree while leaving `Grid`'s compiled queries untouched. [Verify both paths](../testing/grid-parity.md#host-breakpoint-overrides).

For new names, keep one editable, typed table in the installed source. Group entries by mode and map each name to complete utility classes that Tailwind can discover statically. Derive the accepted keys from that table. For example, declare `--container-card: 22rem` and `--container-wide: 40rem` in the host theme and register `card` and `wide` in the container group. The grid can then use `columns={{ base: 1, card: 2, wide: 4 }}`. V1 requires explicit registration and excludes inline widths such as `"420px"` as prop keys.

Runtime threshold overrides via JavaScript or a local `ResponsiveProvider` were explored in [#450](https://github.com/Jbmanllr/shadcn-extended/issues/450) (closed `2026-12-20` without adding a public `Grid` API): a provider change alone cannot rewrite compiled queries or shift arbitrary consumer Tailwind classes inside cells, so standard apps use `@theme` / `@theme static` while the verified `@scope` + `adoptedStyleSheets` spike remains a blueprint if an in-document layout editor is needed later.

## Guide clipping in V1

On 2026-12-14 we limited [Guide Clipping](../../GLOSSARY.md#language) to cells with explicit starts on both axes. At each width where a cell clips a guide, `colStart` and `rowStart` must both resolve to line numbers after [responsive placement](#responsive-placement). Values inherited from a smaller breakpoint count. Other cells keep native CSS placement, including spans.

```tsx
<Grid columns={3}>
  <GridCell>A</GridCell>
  <GridCell colStart={2} rowStart={1} colSpan={2} solid>
    B
  </GridCell>
  <GridCell colSpan={2}>C</GridCell>
</Grid>
```

Only B interrupts the guide between columns 2 and 3 in the first row. The guide between columns 1 and 2 continues through C in the second row. Toggling `solid` leaves every cell in place and preserves its perimeter. Omit `solid` or set it to `false` to keep both orientations visible. Use `true` for both cuts, `"horizontal"` for horizontal guides only or `"vertical"` for vertical guides only.

Either start can return to `"auto"` at a breakpoint. This releases that axis to CSS and suspends clipping on both axes until both starts are numeric again. For example, a card flows with its siblings on narrow screens and interrupts a vertical guide from `md` upwards.

```tsx
<Grid columns={{ base: 1, md: 3 }}>
  <GridCell>A</GridCell>
  <GridCell
    colStart={{ base: "auto", md: 2 }}
    rowStart={{ base: "auto", md: 1 }}
    colSpan={{ base: 1, md: 2 }}
    solid
  >
    B
  </GridCell>
</Grid>
```

When `solid` can request a cut, require both start props in TypeScript. If untyped input omits either one, warn in development and render the content without clipping. An explicit responsive `"auto"` is valid and needs no warning.

Declare a clipping `GridCell` directly inside `Grid`. Arrays, `.map()` and fragments may group these cells. Place custom components and asynchronous content inside the cell. The grid cannot see the clipping request when a custom child returns the cell itself. Ordinary content remains free of this restriction.

CSS can suspend and restore the cuts declared in JSX across a grid or on an individual cell. A theme can only restore declared orientations. Where cuts overlap, a segment stays hidden until every cut covering it is inactive.

Clipping follows the cell's layout box. Removing a cell from JSX or applying `display: none` releases its space and its cuts. With `visibility: hidden`, `opacity: 0` or only the contents hidden, the cell retains both its space and its eligible cuts. Keep the neighboring guides visible in all cases. These changes work with page scripts disabled.

The declared rectangle lets the grid clip guides before hydration without measuring cells or enabling `GridIntersections`. [Predicting automatic placement](../testing/grid-parity.md#shared-placement-experiment) disagreed with a browser on a mixed layout. Assigning computed positions to every cell also changed how the grid flowed after a CSS change. Keep that server placement engine experimental and outside V1.

## Interior guide axes

`guides` selects which interior guides the grid prepares. Omitting it enables both axes. The orientation names describe the strokes, so `guides="vertical"` separates columns.

| `guides`          | In a 12-column, 3-row grid                 |
| ----------------- | ------------------------------------------ |
| omitted or `true` | 11 vertical guides and 2 horizontal guides |
| `"vertical"`      | 11 vertical guides                         |
| `"horizontal"`    | 2 horizontal guides                        |
| `false`           | No interior guides                         |

Skip guide elements, guide geometry and clipping work for each excluded axis. With both axes excluded, a cell can still span tracks. The frame, manual marks, corner marks, patterns and page edges remain independent. An enabled detector can still mark the four corners of a complete frame.

CSS may hide and reveal an enabled axis at any width. It cannot reveal an axis omitted by `guides`. Keep both axes enabled when a theme or responsive rule needs to alternate between them.

`segmentedGuides` selects which enabled axes can open at each crossing. Omit it or use `false` for whole guides. Use `true` for both axes, or `"horizontal"` or `"vertical"` for one. It never enables an axis excluded by `guides`. CSS controls the [inset distances](#guide-tokens), including zero. Setting the inset to zero closes the openings and keeps the declared segments available to the theme.

```tsx
<Grid
  columns={3}
  rows={2}
  segmentedGuides="vertical"
  className="[--guide-vertical-inset:12px] [--guide-horizontal-style:dashed]"
/>
```

Here each vertical guide stops 12 px before the horizontal guide and resumes 12 px after it. The horizontal guide runs across all three columns.

## Work per grid render

Prepare only decorations that can appear in at least one declared layout. Resolve fixed geometry once. Reuse unchanged geometry across breakpoints and keep a single set of content and decorations. For ordinary rows, size the guide set by the track boundaries. Pinning one cell in its existing slot must not reserve a row per sibling. Allow for implicit rows when the declared layout can actually create them.

Keep the decorative DOM for a regular grid with continuous guides proportional to rows plus columns. A 100 × 100 grid has 198 interior boundaries whether empty or filled with 10,000 single cells. Content rendering still scales with the number of cells. Count any added work for cuts, per-segment insets and marks separately.

Check a cut against the enabled axes, active starts, effective spans after clamping and the requested orientation. Skip cut geometry, markup and inline styles for an axis that can never be clipped. Skip mark placement when no marks are requested. Omit gutter references when no guide or mark can use them. A theme hiding an eligible decoration may need to keep its geometry so CSS can restore it.

Keep the shared CSS for guides, clipping and marks in the base installation. Include the two [pattern utilities](#registry-installation) once. This keeps styling available to themes without additional installation steps. Avoid generating rules per cell or repeating identical declarations per breakpoint. Measure installed source, transferred CSS and JavaScript, rendered HTML and live elements separately. The [planned limits](../testing.md#planned-grid-rendering-limits) and [comparison cases](../testing/grid-parity.md#work-per-grid-render) apply before registry delivery.

## Decoration

By default, draw the complete [outer frame](#page-edges) and continuous interior guides with solid 1 px strokes. The frame, rails and section rules use `var(--border)`. Only interior guides use the [foreground mix](#guide-tokens). Leave marks and automatic detection off. Keep the grid transparent, with zero padding, gap and guide inset.

Give horizontal guides, vertical guides and the outer frame independent controls for visibility, color, opacity, thickness and stroke style. Each supports solid, dotted and dashed strokes. Interior guides also support dash-dot. Changing an interior stroke leaves the frame, rails and section rules untouched.

Use three levels of CSS custom properties across the layout primitives. The host supplies [semantic tokens](https://ui.shadcn.com/docs/theming) such as `--border` and `--primary`. Public visual tokens such as `--guide-color`, `--mark-size` and `--rail-width` inherit through the page. Private calculations use component-local names such as `--_grid-columns`. Initialize private geometry for each grid, including nested grids.

Prefer native CSS, logical properties, container queries and low-specificity selectors. Leave host theme definitions untouched. Use progressive enhancement for newer CSS where the [rendered result](../testing/grid-parity.md#guide-tokens-and-css-support) demonstrates a benefit. Use `@supports` where needed. Keep a common script-free rendering path across engines without a JavaScript polyfill or a second full renderer.

### Guide tokens

On 2026-12-14 we chose 45% of the host foreground over transparency. Of the [four mixtures tested](../testing/grid-parity.md#guide-tokens-and-css-support), this was the lowest percentage that reached the 3:1 design target on both project backgrounds. Resolve the fallback at the stroke so a local theme can change `--foreground`. Leave `--guide-opacity` at `1` to avoid applying the alpha twice. Check custom backgrounds separately and override `--guide-color` when needed. This is a CSS default with no extra elements, subscriptions or layout reads.

| Shared token         | Default                                                  | Per-axis example                |
| -------------------- | -------------------------------------------------------- | ------------------------------- |
| `--guide-color`      | `color-mix(in srgb, var(--foreground) 45%, transparent)` | `--guide-vertical-color`        |
| `--guide-width`      | `1px`                                                    | `--guide-horizontal-width`      |
| `--guide-style`      | `solid`                                                  | `--guide-horizontal-style`      |
| `--guide-opacity`    | `1`                                                      | `--guide-vertical-opacity`      |
| `--guide-visibility` | `visible`                                                | `--guide-horizontal-visibility` |
| `--guide-inset`      | `0px`                                                    | `--guide-vertical-inset`        |

Each token accepts both orientation prefixes. Resolve the axis override, then the shared value, then the default where the guide is painted. A nested grid inherits the visual tokens and owns its geometry. A local override stays within its subtree.

For either end, resolve `--guide-horizontal-inset-start`, `--guide-horizontal-inset-end`, `--guide-vertical-inset-start` or `--guide-vertical-inset-end` before the corresponding axis inset. Horizontal start follows the inline direction, including RTL. Vertical start follows the block direction. Asymmetric insets use the same elements and require no extra JavaScript.

Thickness is independent of [Guide Inset](../../GLOSSARY.md#language). Center each stroke on its grid line. Neither setting changes cell size or position or requires client-side measurement.

Apply the inset at the two ends of the whole guide by default. On a segmented axis, apply it at both ends of each track segment. A horizontal segment spans one column and a vertical segment spans one row, even in an empty grid. Accept a CSS length or a percentage. Resolve percentages against the full guide or the individual segment before clipping. For example, a 10% inset trims 30 px at each end of a 300 px guide even when `solid` hides the middle 100 px. The same inset trims 10 px per end on three equal 100 px segments. If both insets together consume the available length, draw nothing.

Use gutter centers as the boundaries between segments for both insets and clipping. An 8 px inset on each side of a crossing leaves a 16 px opening at any gap where the segments fit. When a `solid` cell spans two columns, clip the vertical guide through the cell up to the centers of the surrounding row gutters. At zero inset the remaining stroke meets the horizontal guide in a T. Apply the same rule across columns for a row span.

A theme can use CSS to show or hide [enabled guides](#interior-guide-axes), marks and patterns and to change clipping on [explicitly positioned cells](#guide-clipping-in-v1). Switching these treatments keeps the same JSX and mounted content. For example, a focused field spanning two columns keeps its selection when a theme reveals the guide behind it.

Support clipping over a transparent cell so the underlying image or gradient remains visible. Verify the [scope of transparent clipping](../testing/grid-parity.md#transparent-clipping) before choosing the rendering technique.

## Background patterns

`GridCell` accepts `pattern="hatched"` or `pattern="dotted"`. Omit the prop for a plain cell. Paint the pattern on the cell's own background in CSS. The background color remains visible between the strokes or dots. Changing the pattern leaves placement, padding, `solid`, guide clipping and marks unchanged.

Expose the same CSS as `pattern-hatched` and `pattern-dotted` utilities for any element. A `Section`, `Container` or plain `div` can display a patterned band without installing `grid`. Share the CSS rules between the utilities and the cell's pattern attribute. Neither treatment adds a DOM node, a client script or a measurement.

Inherit `--pattern-color` (defaults to `var(--border)`), `--pattern-size` (`10px`), `--pattern-stroke` (`1px`) and `--hatch-angle` (`315deg`). A local override affects only that element and its descendants. Use a repeating linear gradient for hatching and a centered radial gradient for dots.

## Standalone corner marks

Use `CornerMarks` as a decorative child of an ordinary positioned host, such as a link, a button or a panel. The host owns its semantics, dimensions, background, border and interactions. The marks leave its focus indicator and pointer target intact.

```tsx
<Button variant="ghost" className="relative rounded-none border border-dashed">
  Plus
  <CornerMarks finish="crosshair" className="text-sky-400" />
</Button>
```

Mounting `<CornerMarks />` draws four crosshairs. The `finish` prop accepts all [five finishes](#intersection-marks) and uses the same `--mark-*` tokens. Keep the decoration out of the accessibility tree and tab order.

Use one finish per box. Allow CSS to hide individual corners by logical position so adjacent boxes can share a boundary in either writing direction. A hidden corner stays unavailable to automatic detection on that box. An explicit `GridMark` still takes precedence.

The host controls overflow and spacing. Reserve room for outward strokes when they must remain visible. Clip an inner content box when its decoration should extend outside. The primitive adds no padding and leaves the host's overflow untouched. For a uniform border, use `--corner-border-width` (default `1px`, `0px` on a borderless host) as the shared source for border width and alignment. `Grid` and `Container` provide their own edge widths through CSS. Avoid reading computed styles to discover them.

`Grid` and `Container` keep their existing `cornerMarks` prop. Authors use the prop alone. The `corner-marks` module owns the drawing rules for all three entry points. Each host supplies the box and its finish. The grid still decides which points belong to explicit marks and which belong to the detector. [Check each host](../testing/grid-parity.md#standalone-corner-marks) with scripts disabled.

Share the CSS once per installation. Draw the four corners in at most one empty, pointer-transparent `span`. Omit that element and its placement work when the decoration is absent. Leave the host's pseudo-elements available. Apply [CSS containment](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/contain) to the decoration alone. The [performance comparison](../testing/grid-parity.md#corner-mark-performance) supports `contain: content` on the empty span. Applying it to the host would also affect its content.

New consumers reuse the drawing rules without inspecting sibling boxes or installing the detector. Keep the server path free of client references. Account separately for the [client bundle](https://react.dev/reference/rsc/use-client) when an application imports the component from a client module. [ADR-0035](0035-corner-mark-cost-contract.md) records the approved shared path and the conditions for enforcing its [planned limits](../testing.md#planned-corner-mark-limits).

## Intersection marks

Keep the original five finishes for [Grid Marks](../../GLOSSARY.md#language). Marks start off (`none`). When enabled without a specified finish, use `crosshair`. The placement determines which points are candidates. The finish determines what to draw there.

- `crosshair` centers a plus on the point, including at a corner. `dots` centers a filled circle.
- `brackets` follows the visible arms of a junction. Draw an inward L at a corner, three arms at a T and four at a crossing.
- `extend` continues a line out of the frame. `crop` leaves a configurable gap before that same stroke. Draw two outward arms at each exposed corner and one at each exposed perimeter T. Skip interior crossings and never extend into a spanning cell.

Use `cornerMarks` on either `Grid` or `Container` to decorate the four corners in CSS. The default is `none`. Each accepts all five finishes. The corners follow the box even when its border or rails are hidden. A standalone `<Container cornerMarks="brackets">` needs no grid, detector or page script.

Use `finish` on `GridMark` for an explicit coordinate and on the optional `GridIntersections` for automatic marks. An explicit mark supports `crosshair`, `dots` or a custom decorative element without inspecting surrounding guides. Automatic marks support all five finishes.

Declare `GridMark` directly inside `Grid` so the grid can resolve priority before hydration. Arrays, `.map()` and fragments may group marks. Put a custom symbol inside `GridMark`. A custom component that returns the mark itself hides the declaration from its grid.

On a complete 3 × 2 frame this combination produces four sets of crop marks, one dot and seven crosses.

```tsx
<Grid columns={3} rows={2} cornerMarks="crop">
  <GridMark
    x={2}
    y={2}
    finish="dots"
    className="[--mark-color:var(--primary)]"
  />
  <GridIntersections finish="crosshair" />
</Grid>
```

`CornerMarks`, `GridMark` and `GridIntersections` share these defaults, including corners drawn through `cornerMarks` on `Grid` or `Container`.

| Token             | Default        | Controls                 |
| ----------------- | -------------- | ------------------------ |
| `--mark-size`     | `12px`         | Mark size                |
| `--mark-stroke`   | `1px`          | Stroke thickness         |
| `--mark-color`    | `currentColor` | Stroke or fill color     |
| `--mark-opacity`  | `1`            | Mark opacity             |
| `--mark-dot-size` | `6px`          | Dot diameter             |
| `--mark-offset`   | `4px`          | Gap before a crop stroke |

Inherit these tokens from the host or any ancestor. A local override on `GridMark` affects just that mark. The dot diameter and crop offset are independent of stroke thickness. Keep marks out of the tab order and accessibility tree and let pointer events reach the content underneath.

`GridMark` uses one-based grid line coordinates. A grid with three columns has four possible `x` positions. Both `x` and `y` accept line numbers, `start` or `end`, with the same responsive rules as the grid. For example, `<GridMark x={{ base: 2, md: 4 }} y={2} />` moves when the grid crosses its medium breakpoint. Use `<GridMark x="end" y="start" />` to follow the last column line and first row line as track counts change.

Resolve both axes against the tracks CSS actually creates, including implicit columns and rows. `start` and `end` follow the outer lines in the grid's writing direction. Numeric coordinates follow the corresponding lines, even where no [interior guide](#responsive-placement) is drawn. When either line is absent, hide the mark until both lines exist again. A mark must never create a track, move to a substitute line or displace content.

For example, two cells pinned to the same row of a one-column grid can create a second column. A dot at `(2, 1)` then sits between the columns and leaves the outer corner visible. A dot at `(3, 1)` or `(end, 1)` replaces the corner. When the second column disappears, line 2 becomes the outer edge, line 3 is absent and `end` follows line 2. Resolve [corner priority](../testing/grid-parity.md#manual-placement-experiment) in CSS without activating the detector.

At any one position within a grid, draw a single mark. Resolve line numbers, `start` and `end` against the active tracks, then use the first applicable source in this order.

1. The first applicable explicit `GridMark` in JSX order, including custom content.
2. The grid's `cornerMarks` at a corner.
3. A mark from `GridIntersections` where two visible lines meet.

A manual mark reserves its resolved point even when CSS hides it. For example, a dot with `className="hidden md:block"` keeps that point blank below `md`. Removing the dot from JSX releases the point to the next eligible source. A missing line or an invalid coordinate reserves no point.

Resolve ties at each active layout. For example, place a dot at `x={4}` followed by a cross at `x="end"`, both at `y={1}`. With three columns the dot wins at line 4. With four columns both appear, on lines 4 and 5. With two columns only the cross remains, on line 3. Returning to three columns restores the dot. This works with page scripts disabled.

Moving a dot to (1, 1) replaces the crop mark at that corner. Moving it back restores the crop mark. Turning off `cornerMarks` then reveals the automatic cross if the frame still meets there. The first two sources work with page scripts disabled. The [page edge rules](#page-edges) apply between separate boxes.

## Optional intersection detection

CSS positions the guides and any marks the author places explicitly. Installing or importing `grid` alone must never pull in `grid-intersections`, even indirectly. The separate experimental item exports `GridIntersections`. Mount it inside a grid to enable [Automatic Intersection Detection](../../GLOSSARY.md#language) for that grid alone.

Only the first `GridIntersections` in a grid's JSX order is active. Ignore duplicates and warn in development. Each nested grid selects its own detector independently.

Mark each point where a horizontal and a vertical line meet, including crossings, T-junctions and corners. Count only the grid's own guides and visible frame edges. A `Container` rail or a `Section` rule at the same position does not participate in detection.

Determine where guides meet after applying visibility, insets and clipping. A guide with `--guide-visibility: hidden` or a frame edge hidden through [edge tokens](#edge-tokens) no longer contributes to automatic marks. Opacity changes, including `--guide-opacity: 0` and `--frame-opacity: 0`, affect only paint. The author can leave the automatic marks visible while fading the lines completely. Changes to opacity alone require no new geometry reads, calculations or observers. Manual marks and corner marks remain independent.

For whole and segmented guides, keep an automatic intersection wherever at least one horizontal arm and one vertical arm still meet. Trimming just the right arm of a crossing leaves a T. The point remains eligible and `brackets` draws the three remaining arms. Trimming both horizontal arms leaves only a vertical stroke and removes the automatic mark. Apply the same rule with the axes reversed. Ignore the spaces between dashes or dots so resizing a patterned guide cannot make a mark flicker.

A manual `GridMark` stays at its assigned coordinates even when the guides no longer meet there. Retain the detected intersections underneath higher-priority marks. With unchanged grid geometry, adding, moving or removing a mark resolves [mark priority](#intersection-marks) without any geometry reads, intersection recalculations or new observers.

`GridIntersections` owns measurement for all automatic marks in one grid. Share at most one live `ResizeObserver` across that grid. Coalesce invalidations into at most one calculation per animation frame. Perform zero per-cell geometry reads per update (GI6/GI7 = 0), deriving track geometry from the grid host without measuring individual cells. Keep the coordinates, visible arms and exposed directions together for each intersection, including points the current finish leaves blank. Skip React updates when that result is unchanged.

Changing only a mark's finish, color, size, thickness, opacity, dot diameter or crop offset reuses that result. These changes trigger zero geometry reads, intersection calculations or new observers. For example, switching from `crop` to `dots` reveals the interior crossings immediately. A change to guide color alone also leaves detection idle.

When geometry changes, refresh the shared result before drawing the next set of marks. Unmounting the detector releases observers, cancels pending work and stops measurements. The grid keeps its layout, guides and manual marks.

[ADR-0036](0036-grid-intersection-cost-contract.md) records the approved detector owner and its [planned limits](../testing.md#planned-grid-intersection-limits). Verify the counters on the installed detector before enforcing them.
