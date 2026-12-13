import { cn } from "cn"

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

export function PreviewChapterCards({
  muted = false,
}: {
  readonly muted?: boolean
}) {
  return (
    <div className={cn("flex flex-col gap-3 p-4", muted ? "pb-28" : "pb-40")}>
      {PREVIEW_CHAPTERS.map((ch) => (
        <div
          key={ch.id}
          className={cn(
            "rounded-lg border p-3",
            muted
              ? "border-border/70 bg-muted/30"
              : "border-border bg-background",
          )}
        >
          <p className="text-xs font-semibold text-foreground">{ch.title}</p>
          <p className="mt-1 text-xs text-muted-foreground">{ch.body}</p>
        </div>
      ))}
    </div>
  )
}
