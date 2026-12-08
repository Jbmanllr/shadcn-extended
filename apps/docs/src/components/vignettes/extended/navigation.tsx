import type { ReactNode } from "react"

export const NAVIGATION_VIGNETTE_SLUGS = [
  "navbar",
  "responsive-action-bar",
  "responsive-breadcrumb",
  "responsive-inspector",
  "responsive-navigation-menu",
  "scroll-progress",
] as const

export type NavigationVignetteSlug = (typeof NAVIGATION_VIGNETTE_SLUGS)[number]

const NAVIGATION_VIGNETTES: Readonly<
  Record<NavigationVignetteSlug, () => ReactNode>
> = {
  navbar: () => (
    <div className="flex w-[94%] flex-col items-center gap-2.5">
      <div className="flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-background/95 px-2.5 py-1.5 shadow-sm">
        <div className="flex items-center gap-1.5">
          <span className="size-3.5 rounded-sm bg-primary" />
          <span className="text-[9.5px] font-semibold text-foreground">ui</span>
        </div>
        <div className="flex items-center gap-1">
          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[8.5px] font-semibold text-foreground">
            Docs
          </span>
          <span className="px-1.5 py-0.5 text-[8.5px] text-muted-foreground">
            Catalog
          </span>
          <span className="px-1.5 py-0.5 text-[8.5px] text-muted-foreground">
            Labs
          </span>
        </div>
        <span className="size-4 rounded-full border border-border bg-muted/60" />
      </div>
      <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-popover px-2.5 py-1 text-[8.5px] text-muted-foreground shadow-xs">
        <span className="size-1.5 rounded-full bg-emerald-500" />
        <span>Minimized pill · 2D Nav Indicator</span>
      </div>
    </div>
  ),

  "responsive-action-bar": () => (
    <div className="flex w-[92%] items-center justify-between gap-2 rounded-lg border border-border bg-popover px-2.5 py-1.5 shadow-sm">
      <div className="flex items-center gap-1.5">
        <span className="cn-badge cn-badge-variant-default text-[8.5px]">
          3 selected
        </span>
        <span className="h-3.5 w-px bg-border" />
        <span className="cn-button cn-button-variant-ghost inline-flex h-5 items-center px-1.5 text-[9px]">
          Archive
        </span>
        <span className="cn-button cn-button-variant-ghost inline-flex h-5 items-center px-1.5 text-[9px]">
          •••
        </span>
      </div>
      <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center px-2 text-[9px]">
        Clear
      </span>
    </div>
  ),

  "responsive-breadcrumb": () => (
    <div className="flex w-[92%] flex-col items-start gap-1.5">
      <div className="flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-[9.5px] shadow-2xs">
        <span className="text-muted-foreground">Home</span>
        <span className="text-muted-foreground/60">›</span>
        <span className="rounded-sm bg-accent px-1.5 py-0.5 font-mono text-[8.5px] font-medium text-accent-foreground">
          •••
        </span>
        <span className="text-muted-foreground/60">›</span>
        <span className="text-muted-foreground">Pickers</span>
        <span className="text-muted-foreground/60">›</span>
        <span className="font-semibold text-foreground">Date</span>
      </div>
      <div className="cn-popover-content ml-9 w-28 gap-0.5 p-1 shadow-sm">
        <div className="rounded-sm bg-accent px-2 py-0.5 text-[8.5px] font-medium text-accent-foreground">
          Overlays
        </div>
        <div className="rounded-sm px-2 py-0.5 text-[8.5px] text-muted-foreground">
          Navigation
        </div>
      </div>
    </div>
  ),

  "responsive-inspector": () => (
    <div className="flex h-[88%] w-[92%] overflow-hidden rounded-lg border border-border bg-background shadow-sm">
      <div className="flex flex-1 flex-col justify-between bg-muted/35 p-2.5">
        <div className="h-2 w-14 rounded-full bg-muted-foreground/30" />
        <div className="h-9 rounded-md border border-dashed border-border bg-background/70" />
        <div className="h-1.5 w-16 rounded-full bg-muted" />
      </div>
      <div className="flex w-[48%] flex-col justify-between border-l border-border bg-popover p-2.5">
        <div>
          <div className="cn-font-heading text-[9.5px] font-semibold text-foreground">
            Inspector
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[8.5px]">
            <span className="text-muted-foreground">Surface</span>
            <span className="font-mono text-foreground">Sheet</span>
          </div>
          <div className="mt-1 flex items-center justify-between text-[8.5px]">
            <span className="text-muted-foreground">Width</span>
            <span className="font-mono text-foreground">320px</span>
          </div>
        </div>
        <div className="h-1.5 w-full rounded-full bg-muted" />
      </div>
    </div>
  ),

  "responsive-navigation-menu": () => (
    <div className="flex w-[90%] flex-col items-start gap-1.5">
      <div className="inline-flex items-center gap-1 rounded-md border border-border bg-background p-0.5 shadow-2xs">
        <span className="rounded-sm bg-accent px-2 py-0.5 text-[9.5px] font-medium text-accent-foreground">
          Components ▾
        </span>
        <span className="px-2 py-0.5 text-[9.5px] text-muted-foreground">
          Guides
        </span>
        <span className="px-2 py-0.5 text-[9.5px] text-muted-foreground">
          API
        </span>
      </div>
      <div className="cn-popover-content grid w-full grid-cols-2 gap-1.5 p-2 shadow-sm">
        <div className="rounded-sm bg-muted/60 p-1.5">
          <div className="text-[9px] font-semibold text-foreground">
            Overlays
          </div>
          <div className="mt-0.5 text-[8px] text-muted-foreground">
            Dialog, Sheet, Drawer
          </div>
        </div>
        <div className="rounded-sm p-1.5">
          <div className="text-[9px] font-semibold text-foreground">
            Pickers
          </div>
          <div className="mt-0.5 text-[8px] text-muted-foreground">
            Date, Time, Facets
          </div>
        </div>
      </div>
    </div>
  ),

  "scroll-progress": () => (
    <div className="cn-card flex w-[86%] flex-col gap-2.5 p-2.5 shadow-sm">
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[8.5px]">
          <span className="font-medium text-foreground">Reading progress</span>
          <span className="font-mono text-muted-foreground">68%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full w-[68%] rounded-full bg-primary" />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 items-center gap-1">
          <span className="h-1.5 flex-1 rounded-full bg-primary" />
          <span className="h-1.5 flex-1 rounded-full bg-primary" />
          <span className="h-1.5 flex-1 rounded-full bg-primary" />
          <span className="h-1.5 flex-1 rounded-full bg-muted" />
        </div>
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          aria-hidden="true"
          className="shrink-0 text-primary"
        >
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.2"
            strokeWidth="2.5"
          />
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeDasharray="38 56.5"
            strokeLinecap="round"
            transform="rotate(-90 12 12)"
          />
        </svg>
      </div>
    </div>
  ),
}

export function NavigationVignette({
  name,
}: {
  readonly name: NavigationVignetteSlug
}) {
  const renderVignette = NAVIGATION_VIGNETTES[name]
  return <>{renderVignette()}</>
}
