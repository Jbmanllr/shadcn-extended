import type { ReactNode } from "react"

export const LAYOUT_VIGNETTE_SLUGS = [
  "adaptive",
  "by-input",
  "container",
  "corner-marks",
  "grid",
  "grid-intersections",
  "section",
] as const

export type LayoutVignetteSlug = (typeof LAYOUT_VIGNETTE_SLUGS)[number]

const LAYOUT_VIGNETTES: Readonly<Record<LayoutVignetteSlug, () => ReactNode>> =
  {
    adaptive: () => (
      <div className="flex w-[88%] items-stretch gap-2">
        <div className="vignette-card flex w-[38%] flex-col gap-1.5 p-2 shadow-xs">
          <span className="vignette-badge border border-border text-foreground w-fit text-[8px]">
            base
          </span>
          <div className="h-2.5 rounded-xs bg-muted" />
          <div className="h-2.5 rounded-xs bg-muted" />
        </div>
        <div className="vignette-card flex flex-1 flex-col gap-1.5 p-2 shadow-xs">
          <div className="flex items-center justify-between gap-1">
            <span className="vignette-badge bg-secondary text-secondary-foreground text-[8px]">
              md+
            </span>
            <span className="font-mono text-[8px] text-muted-foreground">
              0 B UI
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            <div className="h-2 rounded-xs bg-primary/20" />
            <div className="h-2 rounded-xs bg-muted" />
            <div className="h-2 rounded-xs bg-muted" />
          </div>
          <div className="grid grid-cols-3 gap-1">
            <div className="h-2 rounded-xs bg-muted" />
            <div className="h-2 rounded-xs bg-muted" />
            <div className="h-2 rounded-xs bg-muted" />
          </div>
        </div>
      </div>
    ),

    "by-input": () => (
      <div className="flex w-[88%] flex-col gap-2">
        <div className="vignette-card flex items-center justify-between gap-2 px-2.5 py-1.5 shadow-xs">
          <span className="text-[9.5px] font-medium text-foreground">Fine</span>
          <span className="rounded-xs border border-border bg-muted px-1.5 py-0.5 font-mono text-[8px] text-foreground">
            ⌘S
          </span>
        </div>
        <div className="vignette-card flex items-center justify-between gap-2 px-2.5 py-2 shadow-xs">
          <span className="text-[9.5px] font-medium text-foreground">
            Coarse
          </span>
          <span className="vignette-button bg-primary text-primary-foreground h-5 px-2 text-[8.5px]">
            Tap 44px
          </span>
        </div>
      </div>
    ),

    container: () => (
      <div className="flex w-[88%] flex-col items-center rounded-md border border-border bg-muted/40 px-3">
        <div className="relative flex w-full flex-col items-center gap-1.5 border-x border-border bg-card px-3 py-2.5 shadow-xs">
          <span
            aria-hidden="true"
            data-slot="corner-marks"
            data-finish="crosshair"
            className="text-primary [--mark-size:7px]"
          />
          <div className="flex w-full items-center justify-between gap-1">
            <span className="text-[9px] font-medium text-foreground">
              Container
            </span>
            <span className="font-mono text-[7.5px] text-foreground/75">
              rails
            </span>
          </div>
          <div className="h-1.5 w-3/4 rounded-full bg-foreground/65" />
          <div className="h-1.5 w-1/2 rounded-full bg-muted-foreground/45" />
        </div>
      </div>
    ),

    "corner-marks": () => (
      <div className="flex w-[80%] items-center justify-center p-2">
        <div className="relative flex w-full flex-col gap-1.5 border border-dashed border-border bg-card px-3 py-2.5 shadow-xs">
          <span
            aria-hidden="true"
            data-slot="corner-marks"
            data-finish="crosshair"
            className="text-primary [--mark-size:8px]"
          />
          <div className="flex items-center justify-between gap-1">
            <span className="text-[9px] font-medium text-foreground">
              CornerMarks
            </span>
            <span className="font-mono text-[7.5px] text-muted-foreground">
              5 finishes
            </span>
          </div>
          <div className="h-2 w-2/3 rounded-xs bg-muted" />
        </div>
      </div>
    ),

    grid: () => (
      <div className="flex w-[84%] items-center justify-center p-2">
        <div className="relative grid w-full grid-cols-3 border border-border bg-card shadow-xs">
          <span
            aria-hidden="true"
            data-slot="corner-marks"
            data-finish="crosshair"
            className="text-primary [--mark-size:7px]"
          />
          <div className="col-span-2 border-r border-b border-foreground/45 p-2">
            <div className="h-1.5 w-10 rounded-full bg-foreground/75" />
            <div className="mt-1 h-1.5 w-14 rounded-full bg-muted-foreground/35" />
          </div>
          <div className="pattern-hatched border-b border-foreground/45 p-2" />
          <div className="border-r border-foreground/45 p-2">
            <div className="h-1.5 w-6 rounded-full bg-muted-foreground/45" />
          </div>
          <div className="border-r border-foreground/45 p-2">
            <div className="h-1.5 w-6 rounded-full bg-muted-foreground/45" />
          </div>
          <div className="pattern-dotted p-2" />
        </div>
      </div>
    ),

    "grid-intersections": () => (
      <div className="flex w-[84%] items-center justify-center p-2">
        <div className="relative grid w-full grid-cols-3 border border-border bg-card shadow-xs">
          <span
            aria-hidden="true"
            data-slot="corner-marks"
            data-finish="crop"
            className="text-muted-foreground [--mark-offset:2px] [--mark-size:5px]"
          />
          <div className="relative border-r border-b border-foreground/45 p-2">
            <div className="h-1.5 w-6 rounded-full bg-muted-foreground/45" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-1 -bottom-1 size-2 rounded-full bg-primary"
            />
          </div>
          <div className="relative border-r border-b border-foreground/45 p-2">
            <div className="h-1.5 w-6 rounded-full bg-muted-foreground/45" />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -right-1 -bottom-1 size-2 text-primary before:absolute before:inset-x-0 before:top-1/2 before:h-px before:-translate-y-1/2 before:bg-current after:absolute after:inset-y-0 after:left-1/2 after:w-px after:-translate-x-1/2 after:bg-current"
            />
          </div>
          <div className="pattern-hatched border-b border-foreground/45 p-2" />
          <div className="border-r border-foreground/45 p-2">
            <div className="h-1.5 w-6 rounded-full bg-muted-foreground/35" />
          </div>
          <div className="col-span-2 p-2">
            <div className="h-1.5 w-10 rounded-full bg-foreground/75" />
          </div>
        </div>
      </div>
    ),

    section: () => (
      <div className="flex w-[88%] flex-col overflow-hidden rounded-md border border-border bg-card shadow-xs">
        <div className="flex flex-col items-center gap-1 px-3 py-2">
          <div className="h-1.5 w-14 rounded-full bg-foreground/75" />
          <div className="h-1.5 w-20 rounded-full bg-muted-foreground/35" />
        </div>
        <div className="border-y border-border bg-muted/60 px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="h-1.5 w-12 rounded-full bg-foreground/65" />
            <span className="font-mono text-[7.5px] text-foreground/75">
              rules
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-1 px-3 py-2">
          <div className="h-1.5 w-16 rounded-full bg-muted-foreground/45" />
        </div>
      </div>
    ),
  }

export function LayoutVignette({
  name,
}: {
  readonly name: LayoutVignetteSlug
}) {
  const renderVignette = LAYOUT_VIGNETTES[name]
  return <>{renderVignette()}</>
}
