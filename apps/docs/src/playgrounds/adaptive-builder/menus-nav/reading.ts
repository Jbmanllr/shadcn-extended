import type { EdgeDirection } from "@/lib/responsive-engine"
import type { ImportCollector } from "../adaptive-builder-imports"

export const PREVIEW_CHAPTERS = [
  {
    id: "overview",
    title: "1. Responsive Adaptation",
    body: "Scroll this preview container to test sticky, floating pill, or hide-on-scroll Navbar and ScrollProgress tracking.",
  },
  {
    id: "overlays",
    title: "2. Unified Overlay Runtime",
    body: "Drawer, Sheet, Dialog, Popover, and HoverCard share open state and focus restoration via useAdaptiveOverlay().",
  },
  {
    id: "pickers",
    title: "3. Staged Draft Commits",
    body: "Use useStagedValue() to buffer mobile edits with Apply/Cancel and discard drafts on dismiss.",
  },
  {
    id: "menus",
    title: "4. Polymorphic Menus & Nav",
    body: "One MenuItem or NavSection subtree renders inside Drawer lists on phones and native menus on desktop.",
  },
] as const

export function readingDeclarations() {
  return `  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const chapters = ${JSON.stringify(PREVIEW_CHAPTERS, null, 2).replaceAll("\n", "\n  ")}.map(chapter => (
    <div key={chapter.id} id={chapter.id} className="rounded-lg border p-3">
      <p className="text-xs font-semibold">{chapter.title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{chapter.body}</p>
    </div>
  ))`
}

export function readingLines(
  imports: ImportCollector,
  id: "navbar" | "scroll-progress",
  edge: EdgeDirection = "top",
) {
  if (id === "navbar") {
    imports.add(
      "@/components/ui/navbar",
      "Navbar",
      "NavbarBrand",
      "NavbarContent",
      "NavbarInset",
      "NavbarItem",
      "NavbarLabel",
      "NavbarLayout",
      "NavbarLink",
      "NavbarList",
      "NavbarNav",
      "NavbarProvider",
    )
    return `<div ref={scrollContainerRef} role="region" tabIndex={0} aria-label="Scrollable studio navigation preview" className="relative h-56 overflow-y-auto">
  <NavbarProvider container={scrollContainerRef} edge="top" behavior="retractable">
    <NavbarLayout>
      <Navbar aria-label="Studio preview navbar">
        <NavbarContent>
          <NavbarBrand>Systheme</NavbarBrand>
          <NavbarNav><NavbarList><NavbarItem><NavbarLink active href="#overview"><NavbarLabel>Overview</NavbarLabel></NavbarLink></NavbarItem></NavbarList></NavbarNav>
        </NavbarContent>
      </Navbar>
      <NavbarInset><div className="flex flex-col gap-3 p-4 pb-40">{chapters}</div></NavbarInset>
    </NavbarLayout>
  </NavbarProvider>
</div>`.split("\n")
  }

  imports.add(
    "@/components/ui/scroll-progress",
    "ScrollProgress",
    "ScrollProgressBar",
    "ScrollProgressRing",
    "ScrollProgressValue",
    "ScrollProgressSegments",
  )
  const vertical = edge === "left" || edge === "right"
  const position = vertical
    ? `position="static" className="absolute inset-y-0 z-10 ${edge === "left" ? "start-0" : "end-0"}"`
    : 'position="sticky"'
  const bar = `<ScrollProgressBar edge="${edge}" ${position} size="sm" aria-label="Reading progress" />`
  return [
    "<ScrollProgress container={scrollContainerRef}>",
    '  <div className="flex w-full max-w-xl flex-col gap-2.5">',
    '    <ScrollProgressRing size="sm" aria-label="Reading ring"><ScrollProgressValue /></ScrollProgressRing>',
    '    <ScrollProgressSegments segments={chapters.length} position="static" size="sm" aria-label="Chapter progress" />',
    '    <div className="relative overflow-hidden rounded-xl border">',
    ...(vertical ? ["      " + bar] : []),
    '      <div ref={scrollContainerRef} role="region" tabIndex={0} aria-label="Scrollable studio reading preview" className="relative h-48 overflow-y-auto">',
    ...(edge === "top" ? ["        " + bar] : []),
    '        <div className="flex flex-col gap-3 p-4 pb-28">{chapters}</div>',
    ...(edge === "bottom" ? ["        " + bar] : []),
    "      </div>",
    "    </div>",
    "  </div>",
    "</ScrollProgress>",
  ]
}
