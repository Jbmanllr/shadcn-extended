export const PLAYGROUND_SLUGS = [
  "adaptive",
  "navbar",
  "time-pickers",
  "faceted-filter",
  "resolution-cascade",
] as const

export type PlaygroundSlug = (typeof PLAYGROUND_SLUGS)[number]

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

export const PLAYGROUND_CATALOG: readonly PlaygroundCatalogEntry[] = [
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
      "apps/docs/src/lib/studio-presets.ts",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/overflow/codegen.ts",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/overflow/policy.ts",
      "apps/docs/src/playgrounds/adaptive-builder/menus-nav/overflow/stage.tsx",
      "apps/docs/src/recipes/navigation/browse-ancestors.tsx",
      "apps/docs/src/recipes/navigation/browse-overflow.tsx",
      "apps/docs/src/playgrounds/adaptive-builder-playground.tsx",
      "apps/docs/src/playgrounds/adaptive-builder/adaptive-builder-catalog.ts",
      "apps/docs/src/playgrounds/adaptive-builder/codegen/recipe.ts",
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
      "apps/docs/src/playgrounds/navbar-playground.tsx",
      "apps/docs/src/playgrounds/navbar-playground-dock.tsx",
      "apps/docs/src/playgrounds/navbar-playground-nav.tsx",
      "apps/docs/src/playgrounds/navbar-playground-scenarios.tsx",
      "apps/docs/src/playgrounds/navbar-playground-sections.tsx",
    ],
  },
  {
    slug: "time-pickers",
    name: "Time Pickers & DateTime/DST Playground",
    cardTitle: "Time Pickers & DateTime/DST",
    pageTitle: "Time Pickers & DateTime/DST Playground — shadcn-extended",
    eyebrow: "Temporal Workbench",
    cardDescription:
      "Test Wall Time, Time Views (Columns, Slots, List, Input), Time Range with Sticky Duration and Overnight Window, DateTime, DST Disambiguation, and OSK clearance.",
    metaDescription:
      "Interactive workbench for VirtualKeyboardProvider OSK simulation, Wall Time, Time Views, Time Range, Sticky Duration, Overnight Window, and DST Disambiguation.",
    highlights: [
      "OSK Simulator",
      "Wall Time & Range",
      "Sticky Duration",
      "DST Disambiguation",
    ],
    ctaLabel: "Open Time Pickers Workbench",
    sourcePaths: [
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
    sourcePaths: ["apps/docs/src/playgrounds/faceted-filter-showcase.tsx"],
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
      "apps/docs/src/playgrounds/resolution-cascade-playground.tsx",
    ],
  },
]

export const PLAYGROUND_CATALOG_BY_SLUG: Readonly<
  Record<PlaygroundSlug, PlaygroundCatalogEntry>
> = Object.fromEntries(
  PLAYGROUND_CATALOG.map((entry) => [entry.slug, entry]),
) as Record<PlaygroundSlug, PlaygroundCatalogEntry>

export function isPlaygroundSlug(
  value: string | undefined,
): value is PlaygroundSlug {
  return value !== undefined && Object.hasOwn(PLAYGROUND_CATALOG_BY_SLUG, value)
}
