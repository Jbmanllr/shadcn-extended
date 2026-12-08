import type { ReactNode } from "react"

export const STOCK_OVERLAYS_VIGNETTE_SLUGS = [
  "alert-dialog",
  "dialog",
  "drawer",
  "hover-card",
  "popover",
  "sheet",
  "tooltip",
] as const

export type StockOverlaysVignetteSlug =
  (typeof STOCK_OVERLAYS_VIGNETTE_SLUGS)[number]

const STOCK_OVERLAYS_VIGNETTES: Readonly<
  Record<StockOverlaysVignetteSlug, () => ReactNode>
> = {
  "alert-dialog": () => (
    <div className="relative flex h-[88%] w-[90%] items-center justify-center rounded-lg bg-foreground/8 p-2">
      <div className="cn-card w-full p-0 shadow-md">
        <div className="p-2.5">
          <div className="cn-font-heading text-[10.5px] font-semibold text-foreground">
            Delete workspace?
          </div>
          <div className="mt-1 text-[9px] leading-snug text-muted-foreground">
            This action cannot be undone and removes saved keys.
          </div>
        </div>
        <div className="flex justify-end gap-1.5 border-t border-border bg-muted/40 px-2.5 py-1.5">
          <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center px-2 text-[9px]">
            Cancel
          </span>
          <span className="cn-button cn-button-variant-destructive inline-flex h-5 items-center px-2 text-[9px]">
            Continue
          </span>
        </div>
      </div>
    </div>
  ),

  dialog: () => (
    <div className="relative flex h-[88%] w-[90%] items-center justify-center rounded-lg bg-foreground/8 p-2">
      <div className="cn-card w-full p-0 shadow-md">
        <div className="p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="cn-font-heading text-[10.5px] font-semibold text-foreground">
              Share link
            </span>
            <span className="text-[10px] text-muted-foreground">×</span>
          </div>
          <div className="mt-2 flex items-center gap-1.5">
            <div className="flex h-5 flex-1 items-center truncate rounded-md border border-input bg-background px-2 font-mono text-[8.5px] text-muted-foreground">
              ui.shadcn.com/r/…
            </div>
            <span className="cn-button cn-button-variant-default inline-flex h-5 items-center px-2 text-[9px]">
              Copy
            </span>
          </div>
        </div>
      </div>
    </div>
  ),

  drawer: () => (
    <div className="relative flex h-[88%] w-[90%] flex-col justify-end overflow-hidden rounded-lg border border-dashed border-border bg-foreground/6">
      <div className="flex flex-col gap-2 rounded-t-xl border-t border-border bg-popover px-3 pt-1.5 pb-2.5 shadow-md">
        <div className="mx-auto h-1 w-9 rounded-full bg-muted-foreground/35" />
        <div className="flex items-baseline justify-between gap-2">
          <span className="cn-font-heading text-[10.5px] font-semibold text-foreground">
            Daily goal
          </span>
          <span className="font-mono text-[11px] font-bold text-foreground">
            350 cal
          </span>
        </div>
        <div className="flex items-end gap-1">
          <span className="h-3 flex-1 rounded-xs bg-primary/30" />
          <span className="h-5 flex-1 rounded-xs bg-primary/50" />
          <span className="h-4 flex-1 rounded-xs bg-primary/40" />
          <span className="h-6 flex-1 rounded-xs bg-primary" />
          <span className="h-3.5 flex-1 rounded-xs bg-primary/35" />
        </div>
      </div>
    </div>
  ),

  "hover-card": () => (
    <div className="flex w-[86%] flex-col items-start gap-1.5">
      <span className="text-[10px] font-medium text-foreground underline underline-offset-3">
        @shadcn
      </span>
      <div className="cn-popover-content flex w-full items-start gap-2 p-2.5 shadow-sm">
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[9px] font-bold text-background">
          ui
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="cn-font-heading text-[10px] font-semibold text-foreground">
            shadcn/ui
          </span>
          <span className="text-[8.5px] leading-snug text-muted-foreground">
            Accessible components on Base UI.
          </span>
        </div>
      </div>
    </div>
  ),

  popover: () => (
    <div className="flex w-[84%] flex-col items-center gap-1.5">
      <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center px-2 text-[9px]">
        Open popover
      </span>
      <div className="cn-popover-content flex w-full flex-col gap-1.5 p-2 shadow-sm">
        <div className="cn-font-heading text-[9.5px] font-semibold text-foreground">
          Layer settings
        </div>
        <div className="grid grid-cols-[1fr_auto] items-center gap-1.5 text-[8.5px]">
          <span className="text-muted-foreground">Opacity</span>
          <span className="rounded-sm border border-input bg-background px-1.5 py-0.5 font-mono text-foreground">
            100%
          </span>
          <span className="text-muted-foreground">Radius</span>
          <span className="rounded-sm border border-input bg-background px-1.5 py-0.5 font-mono text-foreground">
            10px
          </span>
        </div>
      </div>
    </div>
  ),

  sheet: () => (
    <div className="relative flex h-[88%] w-[90%] justify-end overflow-hidden rounded-lg border border-dashed border-border bg-foreground/6">
      <div className="flex w-[56%] flex-col justify-between border-l border-border bg-popover p-2.5 shadow-md">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="cn-font-heading text-[10px] font-semibold text-foreground">
              Edit settings
            </span>
            <span className="text-[9px] text-muted-foreground">×</span>
          </div>
          <div className="h-4.5 rounded-sm border border-input bg-background px-1.5 text-[8px] leading-4.5 text-muted-foreground">
            Name
          </div>
          <div className="h-4.5 rounded-sm border border-input bg-background px-1.5 text-[8px] leading-4.5 text-muted-foreground">
            Handle
          </div>
        </div>
        <div className="flex justify-end">
          <span className="cn-button cn-button-variant-default inline-flex h-4.5 items-center px-2 text-[8.5px]">
            Save
          </span>
        </div>
      </div>
    </div>
  ),

  tooltip: () => (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative rounded-md bg-foreground px-2.5 py-1 text-[9.5px] font-medium text-background shadow-sm">
        Add to library
        <span className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rotate-45 bg-foreground" />
      </div>
      <span className="cn-button cn-button-variant-outline inline-flex h-6 items-center px-2.5 text-[9.5px]">
        Hover
      </span>
    </div>
  ),
}

export function StockOverlaysVignette({
  name,
}: {
  readonly name: StockOverlaysVignetteSlug
}) {
  const renderVignette = STOCK_OVERLAYS_VIGNETTES[name]
  return <>{renderVignette()}</>
}
