export type PlaygroundSlug = (typeof entries)[number]["slug"]

export interface PlaygroundCatalogEntry {
  readonly slug: PlaygroundSlug
  readonly name: string
  readonly cardTitle: string
  readonly pageTitle: string
  readonly eyebrow: string
  readonly cardDescription: string
  readonly metaDescription: string
  readonly highlights: readonly string[]
  readonly ctaLabel: string
  readonly sourcePaths: readonly string[]
}

const breakpointSource = "apps/docs/src/shared/breakpoints.ts"
const propertyKeySource = "apps/docs/src/playgrounds/format-property-key.ts"
const optionGroupSource = "apps/docs/src/playgrounds/option-group.tsx"

const entries = [
  {
    slug: "adaptive",
    name: "Adaptive Composer Studio",
    cardTitle: "Adaptive Composer Studio",
    pageTitle: "Adaptive Composer Studio — shadcn-extended",
    eyebrow: "Interactive Builder",
    cardDescription:
      "Choose a form, picker, menu or layout. Set a surface for each breakpoint and copy the recipe.",
    metaDescription:
      "Choose content once in Adaptive Composer Studio, set a surface for each breakpoint and copy the TSX and installation command.",
    highlights: [
      "6 Breakpoints",
      "Edge & Position",
      "Live Viewport Scrubber",
      "Runtime TSX Codegen",
    ],
    ctaLabel: "Open Adaptive Composer",
    sourcePaths: [
      breakpointSource,
      propertyKeySource,
      "apps/docs/src/lib/studio-presets.ts",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/reading.ts",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/reading-chapters.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/reading-navbar.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/overflow/codegen.ts",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/overflow/stage.tsx",
      "apps/docs/src/recipes/navigation/browse-ancestors.tsx",
      "apps/docs/src/recipes/navigation/browse-overflow.tsx",
      "apps/docs/src/playgrounds/adaptive-builder-playground.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-catalog.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/content.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/declarations.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/recipe.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/state.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/format.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/persistent.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/surface-props.ts",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-imports.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/layouts.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/examples.ts",
      "apps/docs/src/recipes/surface-classes.ts",
      "apps/docs/src/recipes/examples/choose-date.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-temporal.ts",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/adaptive-builder-nav-items.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/adaptive-builder-menu-items.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-model.ts",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-search.ts",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-payload-shared.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-payloads.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-settings-popover.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-stage-surfaces.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-stage.tsx",
    ],
  },
  {
    slug: "navbar",
    name: "Navbar Playground",
    cardTitle: "Navbar Playground",
    pageTitle: "Navbar Playground — shadcn-extended",
    eyebrow: "Chromeless Fullscreen",
    cardDescription:
      "Exercise all four Edge Directions, single-tree Breakpoint transitions, 6 presets, Navigation Rails, virtual-keyboard behavior, and 14 canonical scenarios.",
    metaDescription:
      "Fullscreen 4-edge Navbar workbench covering all 4 Edge Directions, 6 presets, Navigation Rails, virtual-keyboard behavior, and 14 canonical scenarios.",
    highlights: [
      "4 Edge Directions",
      "6 Presets",
      "14 Scenarios",
      "2D Nav Indicator",
    ],
    ctaLabel: "Open Fullscreen Playground",
    sourcePaths: [
      optionGroupSource,
      "apps/docs/src/playgrounds/navbar-playground.tsx",
      "apps/docs/src/playgrounds/navbar-playground-dock.tsx",
      "apps/docs/src/playgrounds/navbar-playground-nav.tsx",
      "apps/docs/src/playgrounds/navbar-playground-scenarios.tsx",
      "apps/docs/src/playgrounds/navbar-playground-sections.tsx",
    ],
  },
  {
    slug: "time-pickers",
    name: "Date & Time Playground",
    cardTitle: "Date & Time",
    pageTitle: "Date & Time Playground — shadcn-extended",
    eyebrow: "Date and time",
    cardDescription:
      "Edit dates and times by segment, select a range, and try a meeting during a daylight saving transition.",
    metaDescription:
      "Try segmented fields, calendars, time slots, ranges and daylight saving transitions with React Aria and shadcn-extended.",
    highlights: [
      "Segmented fields",
      "Calendars and ranges",
      "Daylight saving time",
      "Virtual keyboard",
    ],
    ctaLabel: "Open Date & Time Playground",
    sourcePaths: [
      optionGroupSource,
      breakpointSource,
      "apps/docs/src/playgrounds/time-pickers/time-pickers-playground.tsx",
      "apps/docs/src/playgrounds/time-pickers/time-pickers-playground-adaptive.tsx",
      "apps/docs/src/playgrounds/time-pickers/time-pickers-playground-time.tsx",
      "apps/docs/src/playgrounds/time-pickers/time-pickers-playground-datetime.tsx",
    ],
  },
  {
    slug: "faceted-filter",
    name: "Faceted Filter Workbench",
    cardTitle: "Faceted Filter Workbench",
    pageTitle: "Faceted Filter Workbench — shadcn-extended",
    eyebrow: "Pickers & Virtualization",
    cardDescription:
      "Inspect async remote search and pagination, 1,200-item flat and grouped virtualization, exact selection bounds, and immediate vs staged Selection Commit.",
    metaDescription:
      "Interactive workbench for async remote pagination, 1,200-item virtualization, exact selection bounds, and immediate vs staged Selection Commit.",
    highlights: [
      "Async Pagination",
      "1,200-Item Virtual",
      "Selection Commit",
      "Exact Bounds",
    ],
    ctaLabel: "Open Faceted Filter Workbench",
    sourcePaths: [
      optionGroupSource,
      "apps/docs/src/playgrounds/faceted-filter-showcase.tsx",
    ],
  },
  {
    slug: "resolution-cascade",
    name: "Resolution Cascade Workbench",
    cardTitle: "Resolution Cascade Workbench",
    pageTitle: "Resolution Cascade Workbench — shadcn-extended",
    eyebrow: "Adaptive Engine",
    cardDescription:
      "Configure Breakpoint maps, default Edge Directions, and Input Capability overrides to inspect compiled mobile-first Resolution Cascade tables and live probes.",
    metaDescription:
      "Interactive Breakpoint, Surface, Edge Direction, and Input Capability cascade configurator with a live compiled resolution output inspector.",
    highlights: [
      "Breakpoint Cascade",
      "Edge Direction",
      "Input Capability",
      "Compiled Output",
    ],
    ctaLabel: "Open Resolution Cascade Workbench",
    sourcePaths: [
      optionGroupSource,
      breakpointSource,
      propertyKeySource,
      "apps/docs/src/playgrounds/resolution-cascade-playground.tsx",
    ],
  },
] as const

export const PLAYGROUND_CATALOG: readonly PlaygroundCatalogEntry[] = entries
export const PLAYGROUND_SLUGS: readonly PlaygroundSlug[] =
  PLAYGROUND_CATALOG.map((entry) => entry.slug)

export const PLAYGROUND_CATALOG_BY_SLUG: ReadonlyMap<
  string,
  PlaygroundCatalogEntry
> = new Map(PLAYGROUND_CATALOG.map((entry) => [entry.slug, entry]))
