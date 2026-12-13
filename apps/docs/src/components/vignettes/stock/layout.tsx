import type { ReactNode } from "react"

export const STOCK_LAYOUT_VIGNETTE_SLUGS = [
  "accordion",
  "aspect-ratio",
  "card",
  "collapsible",
  "direction",
  "resizable",
  "scroll-area",
  "separator",
] as const

export type StockLayoutVignetteSlug =
  (typeof STOCK_LAYOUT_VIGNETTE_SLUGS)[number]

const STOCK_LAYOUT_VIGNETTES: Readonly<
  Record<StockLayoutVignetteSlug, () => ReactNode>
> = {
  accordion: () => (
    <div className="vignette-card flex w-[86%] flex-col p-2.5 shadow-sm">
      <div className="border-b border-border pb-1.5">
        <div className="flex items-center justify-between text-[9.5px] font-medium text-foreground">
          <span>Is it accessible?</span>
          <span className="text-muted-foreground">▴</span>
        </div>
        <div className="mt-1 text-[8.5px] leading-snug text-muted-foreground">
          Yes. Built on WAI-ARIA Base UI primitives.
        </div>
      </div>
      <div className="flex items-center justify-between border-b border-border py-1.5 text-[9.5px] text-foreground">
        <span>Is it styled?</span>
        <span className="text-muted-foreground">▾</span>
      </div>
      <div className="flex items-center justify-between pt-1.5 text-[9.5px] text-muted-foreground">
        <span>Is it animated?</span>
        <span>▾</span>
      </div>
    </div>
  ),

  "aspect-ratio": () => (
    <div className="relative flex aspect-video w-[86%] items-center justify-center overflow-hidden rounded-lg border border-border bg-gradient-to-br from-primary/15 via-muted to-accent shadow-xs">
      <div className="flex flex-col items-center gap-1">
        <span className="vignette-badge bg-secondary text-secondary-foreground font-mono text-[9px]">
          16 : 9
        </span>
        <span className="text-[8px] text-muted-foreground">
          AspectRatio frame
        </span>
      </div>
    </div>
  ),

  card: () => (
    <div className="vignette-card flex w-[84%] flex-col gap-2 p-2.5 shadow-sm">
      <div className="flex flex-col gap-0.5">
        <div className="text-[10.5px] font-semibold text-foreground">
          Deploy project
        </div>
        <div className="text-[8.5px] text-muted-foreground">
          Configure region and runtime.
        </div>
      </div>
      <div className="h-5 rounded-sm border border-input bg-background px-2 text-[8.5px] leading-5 text-muted-foreground">
        systheme
      </div>
      <div className="flex justify-between pt-0.5">
        <span className="vignette-button border border-border bg-background h-5 px-2 text-[8.5px]">
          Cancel
        </span>
        <span className="vignette-button bg-primary text-primary-foreground h-5 px-2 text-[8.5px]">
          Deploy
        </span>
      </div>
    </div>
  ),

  collapsible: () => (
    <div className="flex w-[84%] flex-col gap-1.5">
      <div className="flex items-center justify-between px-0.5">
        <span className="text-[9px] font-semibold text-foreground">
          3 starred repos
        </span>
        <span className="vignette-button border border-border bg-background size-5 justify-center text-[8.5px]">
          ⇅
        </span>
      </div>
      <div className="rounded-md border border-border bg-background px-2 py-1 font-mono text-[8.5px] text-foreground shadow-2xs">
        @base-ui/react
      </div>
      <div className="rounded-md border border-border bg-background/85 px-2 py-1 font-mono text-[8.5px] text-muted-foreground">
        systheme
      </div>
    </div>
  ),

  direction: () => (
    <div className="grid w-[88%] grid-cols-2 gap-2">
      <div className="vignette-card flex flex-col gap-1.5 p-2 shadow-xs">
        <span className="vignette-badge bg-primary text-primary-foreground font-mono text-[8px]">
          LTR
        </span>
        <div className="h-1.5 w-full rounded-full bg-foreground/25" />
        <div className="h-1.5 w-2/3 rounded-full bg-muted-foreground/30" />
      </div>
      <div className="vignette-card flex flex-col items-end gap-1.5 p-2 shadow-xs">
        <span className="vignette-badge bg-secondary text-secondary-foreground font-mono text-[8px]">
          RTL
        </span>
        <div className="h-1.5 w-full rounded-full bg-foreground/25" />
        <div className="h-1.5 w-2/3 rounded-full bg-muted-foreground/30" />
      </div>
    </div>
  ),

  resizable: () => (
    <div className="flex h-[84%] w-[90%] overflow-hidden rounded-lg border border-border bg-background shadow-sm">
      <div className="flex w-[42%] items-center justify-center bg-muted/30 text-[9px] font-medium text-muted-foreground">
        One
      </div>
      <div className="relative flex w-1.5 items-center justify-center bg-border">
        <span className="flex h-5 w-2.5 items-center justify-center rounded-xs border border-border bg-background text-[7px] text-muted-foreground shadow-2xs">
          ⋮
        </span>
      </div>
      <div className="flex flex-1 flex-col">
        <div className="flex flex-1 items-center justify-center border-b border-border text-[9px] font-medium text-foreground">
          Two
        </div>
        <div className="flex flex-1 items-center justify-center bg-muted/20 text-[9px] font-medium text-muted-foreground">
          Three
        </div>
      </div>
    </div>
  ),

  "scroll-area": () => (
    <div className="relative flex h-[84%] w-[82%] overflow-hidden rounded-lg border border-border bg-background p-2.5 pr-4 shadow-xs">
      <div className="flex w-full flex-col gap-1.5">
        <div className="text-[8.5px] font-semibold text-foreground">
          Release tags
        </div>
        <div className="border-b border-border/70 pb-1 font-mono text-[8.5px] text-foreground">
          v1.9.0
        </div>
        <div className="border-b border-border/70 pb-1 font-mono text-[8.5px] text-muted-foreground">
          v1.8.4
        </div>
        <div className="font-mono text-[8.5px] text-muted-foreground/65">
          v1.8.3
        </div>
      </div>
      <div className="absolute top-1.5 right-1 bottom-1.5 w-1.5 rounded-full bg-muted">
        <div className="mt-2 h-8 w-full rounded-full bg-muted-foreground/45" />
      </div>
    </div>
  ),

  separator: () => (
    <div className="vignette-card flex w-[84%] flex-col gap-2 p-2.5 shadow-xs">
      <div className="flex flex-col gap-0.5">
        <span className="text-[10px] font-semibold text-foreground">
          Base UI
        </span>
        <span className="text-[8.5px] text-muted-foreground">
          Hairline horizontal &amp; vertical dividers.
        </span>
      </div>
      <div className="h-px w-full bg-border" />
      <div className="flex items-center gap-2 text-[9px] text-foreground">
        <span>Docs</span>
        <span className="h-3 w-px bg-border" />
        <span>Source</span>
        <span className="h-3 w-px bg-border" />
        <span>Styles</span>
      </div>
    </div>
  ),
}

export function StockLayoutVignette({
  name,
}: {
  readonly name: StockLayoutVignetteSlug
}) {
  const renderVignette = STOCK_LAYOUT_VIGNETTES[name]
  return <>{renderVignette()}</>
}
