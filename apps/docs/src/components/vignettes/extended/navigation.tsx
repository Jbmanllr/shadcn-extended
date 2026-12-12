import type { ReactNode } from "react"

export const NAVIGATION_VIGNETTE_SLUGS = [
  "navbar",
  "action-bar",
  "breadcrumb-overflow-list",
  "nav-entries",
  "navigation-menu-overflow-list",
  "nav-list",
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

  "action-bar": () => (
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

  "breadcrumb-overflow-list": () => (
    <div className="flex flex-col items-start gap-1 text-[9px] text-muted-foreground">
      <div className="flex items-center gap-1.5">
        <span>Home</span> /
        <span className="rounded-sm bg-accent px-1.5 py-0.5 text-accent-foreground">
          •••
        </span>{" "}
        /<span>API</span> /
        <span className="font-medium text-foreground">Settings</span>
      </div>
      <div className="cn-popover-content ms-8 flex flex-col gap-1 px-2 py-1.5 text-foreground shadow-sm">
        <span>Projects</span>
        <span>Atlas</span>
      </div>
    </div>
  ),

  "nav-entries": () => (
    <div className="flex flex-col items-center gap-1 text-[9px] text-foreground">
      <div className="flex items-center gap-2 rounded-md border border-border bg-background px-2 py-1 shadow-2xs">
        <span>Overview</span>
        <span className="rounded-sm bg-accent px-1.5 py-0.5 font-medium text-accent-foreground">
          Products ▾
        </span>
        <span>Pricing</span>
      </div>
      <div className="cn-popover-content flex w-3/4 flex-col gap-1 px-2 py-1.5 shadow-sm">
        <span>Analytics</span>
        <span className="border-t border-border pt-1 font-medium text-muted-foreground">
          Developer tools
        </span>
        <span>SDK</span>
        <span>Command line</span>
      </div>
    </div>
  ),

  "navigation-menu-overflow-list": () => (
    <div className="flex flex-col items-end gap-1 text-[9px] text-foreground">
      <div className="flex items-center gap-2 rounded-md border border-border bg-background px-2 py-1 shadow-2xs">
        <span>Home</span>
        <span>Products</span>
        <span className="rounded-sm bg-accent px-1.5 font-medium text-accent-foreground">
          •••
        </span>
      </div>
      <div className="cn-popover-content flex w-1/2 flex-col gap-1 px-2 py-1.5 shadow-sm">
        <span>Docs</span>
        <span>Pricing</span>
        <span className="font-medium">Support</span>
      </div>
    </div>
  ),

  "nav-list": () => (
    <div className="flex w-[90%] flex-col items-start gap-1.5">
      <div className="flex w-full items-center justify-between gap-1">
        <div className="inline-flex items-center gap-1 rounded-md border border-border bg-background p-0.5 shadow-2xs">
          <span className="rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
            Products ▾
          </span>
          <span className="px-1.5 py-0.5 text-[9px] text-muted-foreground">
            Pricing
          </span>
        </div>
        <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[8px] text-muted-foreground">
          3 modes
        </span>
      </div>
      <div className="cn-popover-content flex w-full flex-col gap-1 p-1.5 shadow-sm">
        <div className="flex items-center justify-between rounded-sm bg-muted/60 px-2 py-1 text-[9px] font-medium text-foreground">
          <span>Analytics</span>
          <span className="size-1.5 rounded-full bg-primary" />
        </div>
        <div className="flex items-center justify-between rounded-sm px-2 py-1 text-[9px] text-foreground">
          <span>Developer SDKs</span>
          <span className="text-muted-foreground">›</span>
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
