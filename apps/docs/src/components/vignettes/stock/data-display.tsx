import type { ReactNode } from "react"

export const STOCK_DATA_DISPLAY_VIGNETTE_SLUGS = [
  "avatar",
  "badge",
  "carousel",
  "chart",
  "item",
  "kbd",
  "table",
] as const

export type StockDataDisplayVignetteSlug =
  (typeof STOCK_DATA_DISPLAY_VIGNETTE_SLUGS)[number]

const STOCK_DATA_DISPLAY_VIGNETTES: Readonly<
  Record<StockDataDisplayVignetteSlug, () => ReactNode>
> = {
  avatar: () => (
    <div className="flex flex-col items-center gap-2.5">
      <div className="flex items-center">
        <span className="relative inline-flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-[10px] font-semibold text-primary-foreground">
          JB
          <span className="absolute right-0 bottom-0 size-2 rounded-full bg-emerald-500 ring-1 ring-background" />
        </span>
        <span className="-ml-2 inline-flex size-8 items-center justify-center rounded-full border-2 border-background bg-secondary text-[10px] font-semibold text-secondary-foreground">
          AL
        </span>
        <span className="-ml-2 inline-flex size-8 items-center justify-center rounded-full border-2 border-background bg-muted text-[10px] font-semibold text-foreground">
          MK
        </span>
        <span className="-ml-2 inline-flex size-8 items-center justify-center rounded-full border-2 border-background bg-accent font-mono text-[9px] font-medium text-accent-foreground">
          +4
        </span>
      </div>
      <span className="text-[8.5px] text-muted-foreground">
        Avatar · Fallback · Group
      </span>
    </div>
  ),

  badge: () => (
    <div className="flex flex-wrap items-center justify-center gap-1.5 px-3">
      <span className="vignette-badge bg-primary text-primary-foreground text-[9px]">
        New
      </span>
      <span className="vignette-badge bg-secondary text-secondary-foreground text-[9px]">
        Beta
      </span>
      <span className="vignette-badge border border-border text-foreground text-[9px]">
        v1.9.0
      </span>
      <span className="vignette-badge bg-destructive/10 text-destructive text-[9px]">
        Deprecated
      </span>
    </div>
  ),

  carousel: () => (
    <div className="flex w-[90%] items-center gap-1.5">
      <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-border bg-background text-[9px] text-muted-foreground shadow-2xs">
        ‹
      </span>
      <div className="grid flex-1 grid-cols-3 gap-1.5">
        <div className="vignette-card flex h-16 items-center justify-center p-1 text-[10px] text-muted-foreground">
          1
        </div>
        <div className="vignette-card flex h-16 items-center justify-center border-primary/50 bg-accent/40 p-1 text-[11px] font-semibold text-foreground shadow-xs">
          2
        </div>
        <div className="vignette-card flex h-16 items-center justify-center p-1 text-[10px] text-muted-foreground">
          3
        </div>
      </div>
      <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-border bg-background text-[9px] text-foreground shadow-2xs">
        ›
      </span>
    </div>
  ),

  chart: () => (
    <div className="vignette-card flex w-[88%] flex-col gap-1.5 p-2.5 shadow-sm">
      <div className="flex items-center justify-between text-[8.5px]">
        <span className="font-semibold text-foreground">Weekly requests</span>
        <span className="font-mono text-muted-foreground">+18.4%</span>
      </div>
      <svg
        viewBox="0 0 160 54"
        aria-hidden="true"
        className="h-13 w-full overflow-visible"
      >
        <line
          x1="0"
          y1="50"
          x2="160"
          y2="50"
          className="stroke-border"
          strokeWidth="1"
        />
        <rect
          x="6"
          y="28"
          width="14"
          height="22"
          rx="2"
          className="fill-primary/35"
        />
        <rect
          x="28"
          y="18"
          width="14"
          height="32"
          rx="2"
          className="fill-primary/55"
        />
        <rect
          x="50"
          y="24"
          width="14"
          height="26"
          rx="2"
          className="fill-primary/45"
        />
        <rect
          x="72"
          y="10"
          width="14"
          height="40"
          rx="2"
          className="fill-primary"
        />
        <rect
          x="94"
          y="16"
          width="14"
          height="34"
          rx="2"
          className="fill-primary/70"
        />
        <rect
          x="116"
          y="6"
          width="14"
          height="44"
          rx="2"
          className="fill-primary"
        />
        <rect
          x="138"
          y="20"
          width="14"
          height="30"
          rx="2"
          className="fill-primary/60"
        />
      </svg>
    </div>
  ),

  item: () => (
    <div className="vignette-card flex w-[88%] flex-col divide-y divide-border p-0 shadow-xs">
      <div className="flex items-center justify-between gap-2 p-2">
        <div className="flex items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-[9px] font-semibold text-foreground">
            ★
          </span>
          <div className="flex flex-col">
            <span className="text-[9.5px] font-semibold text-foreground">
              Design tokens
            </span>
            <span className="text-[8px] text-muted-foreground">
              Light and dark modes
            </span>
          </div>
        </div>
        <span className="vignette-button border border-border bg-background h-5 px-1.5 text-[8px]">
          Open
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 p-2">
        <div className="flex items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-[9px] text-muted-foreground">
            ◈
          </span>
          <span className="text-[9px] text-muted-foreground">
            Registry manifest
          </span>
        </div>
        <span className="text-[8px] text-muted-foreground">›</span>
      </div>
    </div>
  ),

  kbd: () => (
    <div className="flex flex-col items-center gap-2">
      <div className="flex items-center gap-1 font-mono text-[10px] font-medium">
        <span className="font-sans font-medium inline-flex h-6 min-w-6 items-center justify-center rounded-sm border border-border bg-background px-1.5 text-foreground shadow-2xs">
          ⌘
        </span>
        <span className="text-[9px] text-muted-foreground">+</span>
        <span className="font-sans font-medium inline-flex h-6 min-w-6 items-center justify-center rounded-sm border border-border bg-background px-1.5 text-foreground shadow-2xs">
          K
        </span>
      </div>
      <div className="flex items-center gap-1 font-mono text-[8.5px] text-muted-foreground">
        <span className="rounded-xs border border-border bg-background px-1.5 py-0.5 text-foreground">
          ⇧
        </span>
        <span className="rounded-xs border border-border bg-background px-1.5 py-0.5 text-foreground">
          ⌘
        </span>
        <span className="rounded-xs border border-border bg-background px-1.5 py-0.5 text-foreground">
          P
        </span>
      </div>
    </div>
  ),

  table: () => (
    <div className="vignette-card w-[90%] p-0 shadow-xs">
      <div className="grid grid-cols-[1.2fr_1fr_auto] border-b border-border bg-muted/50 px-2.5 py-1 text-[8px] font-semibold text-muted-foreground">
        <span>Invoice</span>
        <span>Status</span>
        <span>Amount</span>
      </div>
      <div className="grid grid-cols-[1.2fr_1fr_auto] border-b border-border/70 px-2.5 py-1 text-[8.5px] text-foreground">
        <span className="font-mono">INV-001</span>
        <span>Paid</span>
        <span className="font-mono">$250</span>
      </div>
      <div className="grid grid-cols-[1.2fr_1fr_auto] border-b border-border/70 bg-accent/35 px-2.5 py-1 text-[8.5px] text-foreground">
        <span className="font-mono">INV-002</span>
        <span>Pending</span>
        <span className="font-mono">$150</span>
      </div>
      <div className="grid grid-cols-[1.2fr_1fr_auto] px-2.5 py-1 text-[8.5px] text-muted-foreground">
        <span className="font-mono">INV-003</span>
        <span>Paid</span>
        <span className="font-mono">$350</span>
      </div>
    </div>
  ),
}

export function StockDataDisplayVignette({
  name,
}: {
  readonly name: StockDataDisplayVignetteSlug
}) {
  const renderVignette = STOCK_DATA_DISPLAY_VIGNETTES[name]
  return <>{renderVignette()}</>
}
