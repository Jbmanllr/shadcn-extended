import type { ReactNode } from "react"

export const STOCK_MENUS_VIGNETTE_SLUGS = [
  "context-menu",
  "dropdown-menu",
  "menubar",
] as const

export type StockMenusVignetteSlug = (typeof STOCK_MENUS_VIGNETTE_SLUGS)[number]

const STOCK_MENUS_VIGNETTES: Readonly<
  Record<StockMenusVignetteSlug, () => ReactNode>
> = {
  "context-menu": () => (
    <div className="relative flex h-[88%] w-[90%] items-center justify-center rounded-lg border border-dashed border-border bg-background/50">
      <span className="text-[9px] text-muted-foreground">Right click here</span>
      <div className="cn-popover-content absolute right-2.5 bottom-2 flex w-30 flex-col gap-0.5 p-1 shadow-md">
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
          <span>Back</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘[</span>
        </div>
        <div className="flex items-center justify-between rounded-sm px-2 py-0.5 text-[9px] text-foreground">
          <span>Reload</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘R</span>
        </div>
        <div className="my-0.5 h-px bg-border" />
        <div className="flex items-center justify-between rounded-sm px-2 py-0.5 text-[9px] text-muted-foreground">
          <span>Inspect</span>
          <span className="font-mono text-[8px]">⌥⌘I</span>
        </div>
      </div>
    </div>
  ),

  "dropdown-menu": () => (
    <div className="flex w-[76%] flex-col items-start gap-1.5">
      <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center gap-1 px-2 text-[9px]">
        Account <span className="text-[8px] opacity-60">▾</span>
      </span>
      <div className="cn-popover-content flex w-full flex-col gap-0.5 p-1 shadow-sm">
        <div className="px-2 py-0.5 text-[8px] font-semibold text-muted-foreground">
          My Account
        </div>
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
          <span>Billing</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘B</span>
        </div>
        <div className="flex items-center justify-between rounded-sm px-2 py-0.5 text-[9px] text-foreground">
          <span>Keyboard</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘K</span>
        </div>
      </div>
    </div>
  ),

  menubar: () => (
    <div className="flex w-[88%] flex-col items-start gap-1">
      <div className="inline-flex items-center gap-0.5 rounded-md border border-border bg-background p-0.5 shadow-2xs">
        <span className="px-2 py-0.5 text-[9px] text-muted-foreground">
          File
        </span>
        <span className="rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
          Edit
        </span>
        <span className="px-2 py-0.5 text-[9px] text-muted-foreground">
          View
        </span>
      </div>
      <div className="cn-popover-content ml-7 flex w-34 flex-col gap-0.5 p-1 shadow-sm">
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
          <span>Undo</span>
          <span className="font-mono text-[8px] text-muted-foreground">⌘Z</span>
        </div>
        <div className="flex items-center justify-between rounded-sm px-2 py-0.5 text-[9px] text-foreground">
          <span>Redo</span>
          <span className="font-mono text-[8px] text-muted-foreground">
            ⇧⌘Z
          </span>
        </div>
        <div className="my-0.5 h-px bg-border" />
        <div className="px-2 py-0.5 text-[9px] text-muted-foreground">
          Find…
        </div>
      </div>
    </div>
  ),
}

export function StockMenusVignette({
  name,
}: {
  readonly name: StockMenusVignetteSlug
}) {
  const renderVignette = STOCK_MENUS_VIGNETTES[name]
  return <>{renderVignette()}</>
}
