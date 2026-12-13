import type { EdgeDirection } from "@/lib/responsive-engine"
import type { ImportCollector } from "../adaptive-builder-imports"

export function readingLines(
  imports: ImportCollector,
  id: "navbar" | "scroll-progress",
  edge: EdgeDirection = "top",
) {
  imports.add("react", "useRef")
  imports.add("cn", "cn")
  if (id === "navbar") {
    imports.add("react", "useState")
    imports.add("lucide-react", "LayersIcon")
    imports.add("@/components/ui/button", "Button")
    imports.add(
      "@/components/ui/shadcn-extended/navbar",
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
    return ["<NavbarMiniPreview />"]
  }

  imports.add(
    "@/components/ui/shadcn-extended/scroll-progress",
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
    '    <ScrollProgressSegments segments={PREVIEW_CHAPTERS.length} position="static" size="sm" aria-label="Chapter progress" />',
    '    <div className="relative overflow-hidden rounded-xl border">',
    ...(vertical ? ["      " + bar] : []),
    '      <div ref={scrollContainerRef} role="region" tabIndex={0} aria-label="Scrollable studio reading preview" className="relative h-48 overflow-y-auto">',
    ...(edge === "top" ? ["        " + bar] : []),
    "        <PreviewChapterCards muted />",
    ...(edge === "bottom" ? ["        " + bar] : []),
    "      </div>",
    "    </div>",
    "  </div>",
    "</ScrollProgress>",
  ]
}
