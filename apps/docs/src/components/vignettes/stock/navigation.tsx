import type { ReactNode } from "react"

export const STOCK_NAVIGATION_VIGNETTE_SLUGS = [
  "breadcrumb",
  "navigation-menu",
  "pagination",
  "sidebar",
  "tabs",
] as const

export type StockNavigationVignetteSlug =
  (typeof STOCK_NAVIGATION_VIGNETTE_SLUGS)[number]

const STOCK_NAVIGATION_VIGNETTES: Readonly<
  Record<StockNavigationVignetteSlug, () => ReactNode>
> = {
  breadcrumb: () => (
    <div className="flex w-[92%] items-center justify-center">
      <div className="flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-2 text-[9.5px] shadow-2xs">
        <span className="text-muted-foreground">Home</span>
        <span className="text-muted-foreground/60">/</span>
        <span className="text-muted-foreground">Components</span>
        <span className="text-muted-foreground/60">/</span>
        <span className="font-semibold text-foreground">Breadcrumb</span>
      </div>
    </div>
  ),

  "navigation-menu": () => (
    <div className="flex w-[90%] flex-col items-start gap-1.5">
      <div className="inline-flex items-center gap-1 rounded-md border border-border bg-background p-0.5 shadow-2xs">
        <span className="rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
          Getting started ▾
        </span>
        <span className="px-2 py-0.5 text-[9px] text-muted-foreground">
          Components
        </span>
        <span className="px-2 py-0.5 text-[9px] text-muted-foreground">
          Docs
        </span>
      </div>
      <div className="cn-popover-content grid w-full grid-cols-[1fr_1.3fr] gap-1.5 p-2 shadow-sm">
        <div className="flex flex-col justify-end rounded-md bg-muted/70 p-2">
          <div className="text-[9px] font-semibold text-foreground">
            shadcn/ui
          </div>
          <div className="text-[7.5px] text-muted-foreground">
            Base UI primitives
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <div className="rounded-sm bg-accent/60 px-1.5 py-1">
            <div className="text-[8.5px] font-medium text-foreground">
              Introduction
            </div>
          </div>
          <div className="rounded-sm px-1.5 py-1">
            <div className="text-[8.5px] text-muted-foreground">
              Installation
            </div>
          </div>
        </div>
      </div>
    </div>
  ),

  pagination: () => (
    <div className="flex items-center gap-1 rounded-lg border border-border bg-background p-1.5 text-[9px] shadow-2xs">
      <span className="px-1.5 py-0.5 text-muted-foreground">‹ Prev</span>
      <span className="inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground">
        1
      </span>
      <span className="inline-flex size-5 items-center justify-center rounded-sm border border-border bg-accent font-semibold text-accent-foreground">
        2
      </span>
      <span className="inline-flex size-5 items-center justify-center rounded-sm text-muted-foreground">
        3
      </span>
      <span className="px-1 text-muted-foreground">…</span>
      <span className="px-1.5 py-0.5 font-medium text-foreground">Next ›</span>
    </div>
  ),

  sidebar: () => (
    <div className="flex h-[88%] w-[92%] overflow-hidden rounded-lg border border-border bg-background shadow-sm">
      <div className="flex w-[38%] flex-col justify-between border-r border-border bg-sidebar p-2 text-sidebar-foreground">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5 pb-1">
            <span className="size-3 rounded-xs bg-primary" />
            <span className="text-[8.5px] font-semibold">Acme</span>
          </div>
          <div className="rounded-sm bg-sidebar-accent px-1.5 py-0.5 text-[8px] font-medium text-sidebar-accent-foreground">
            Inbox
          </div>
          <div className="px-1.5 py-0.5 text-[8px] text-muted-foreground">
            Projects
          </div>
          <div className="px-1.5 py-0.5 text-[8px] text-muted-foreground">
            Team
          </div>
        </div>
        <div className="h-1.5 w-10 rounded-full bg-muted" />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-2.5">
        <div className="flex items-center justify-between">
          <div className="h-2 w-16 rounded-full bg-foreground/20" />
          <div className="h-3.5 w-9 rounded-sm bg-muted" />
        </div>
        <div className="grid flex-1 grid-cols-2 gap-1.5">
          <div className="rounded-md border border-border bg-muted/35" />
          <div className="rounded-md border border-border bg-muted/35" />
        </div>
      </div>
    </div>
  ),

  tabs: () => (
    <div className="flex w-[86%] flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-0.5 rounded-lg bg-muted p-0.5 text-center text-[9px]">
        <span className="rounded-md bg-background py-1 font-medium text-foreground shadow-2xs">
          Account
        </span>
        <span className="py-1 text-muted-foreground">Password</span>
      </div>
      <div className="cn-card flex flex-col gap-1.5 p-2.5 shadow-xs">
        <div className="h-2 w-1/2 rounded-full bg-foreground/20" />
        <div className="h-4.5 rounded-sm border border-input bg-background" />
        <div className="flex justify-end">
          <span className="cn-button cn-button-variant-default inline-flex h-4.5 items-center px-2 text-[8.5px]">
            Save
          </span>
        </div>
      </div>
    </div>
  ),
}

export function StockNavigationVignette({
  name,
}: {
  readonly name: StockNavigationVignetteSlug
}) {
  const renderVignette = STOCK_NAVIGATION_VIGNETTES[name]
  return <>{renderVignette()}</>
}
