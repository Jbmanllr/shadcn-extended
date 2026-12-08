import type { ReactNode } from "react"

export const STOCK_FEEDBACK_VIGNETTE_SLUGS = [
  "alert",
  "empty",
  "progress",
  "skeleton",
  "sonner",
  "spinner",
  "toast",
] as const

export type StockFeedbackVignetteSlug =
  (typeof STOCK_FEEDBACK_VIGNETTE_SLUGS)[number]

const STOCK_FEEDBACK_VIGNETTES: Readonly<
  Record<StockFeedbackVignetteSlug, () => ReactNode>
> = {
  alert: () => (
    <div className="cn-card flex w-[88%] items-start gap-2 p-2.5 shadow-xs">
      <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-[9px] font-bold text-foreground">
        !
      </span>
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="cn-font-heading text-[10px] font-semibold text-foreground">
          Heads up!
        </span>
        <span className="text-[8.5px] leading-snug text-muted-foreground">
          You can add primitives via the pinned shadcn CLI.
        </span>
      </div>
    </div>
  ),

  empty: () => (
    <div className="flex w-[86%] flex-col items-center gap-1.5 rounded-lg border border-dashed border-border bg-background/70 px-3 py-2.5 text-center">
      <span className="flex size-6 items-center justify-center rounded-md border border-border bg-muted text-[10px] text-muted-foreground">
        ∅
      </span>
      <span className="cn-font-heading text-[9.5px] font-semibold text-foreground">
        No results found
      </span>
      <span className="cn-button cn-button-variant-outline inline-flex h-4.5 items-center px-2 text-[8px]">
        Reset filters
      </span>
    </div>
  ),

  progress: () => (
    <div className="cn-card flex w-[86%] flex-col gap-2 p-3 shadow-xs">
      <div className="flex items-center justify-between text-[9px]">
        <span className="font-medium text-foreground">Uploading bundle</span>
        <span className="font-mono text-muted-foreground">72%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full w-[72%] rounded-full bg-primary" />
      </div>
    </div>
  ),

  skeleton: () => (
    <div className="cn-card flex w-[86%] items-center gap-2.5 p-2.5 shadow-xs">
      <div className="size-8 shrink-0 rounded-full bg-muted" />
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="h-2.5 w-3/4 rounded-sm bg-muted" />
        <div className="h-2 w-1/2 rounded-sm bg-muted/75" />
      </div>
    </div>
  ),

  sonner: () => (
    <div className="relative flex w-[86%] flex-col items-center pt-3">
      <div className="h-4 w-[86%] rounded-t-lg border border-b-0 border-border bg-card/60" />
      <div className="cn-card -mt-1.5 flex w-full items-center justify-between gap-2 p-2.5 shadow-md">
        <div className="flex min-w-0 flex-col">
          <span className="text-[9.5px] font-semibold text-foreground">
            Event created
          </span>
          <span className="truncate text-[8px] text-muted-foreground">
            Monday, Dec 14 at 09:30
          </span>
        </div>
        <span className="cn-button cn-button-variant-default inline-flex h-5 shrink-0 items-center px-2 text-[8.5px]">
          Undo
        </span>
      </div>
    </div>
  ),

  spinner: () => (
    <div className="flex items-center gap-2.5 rounded-lg border border-border bg-background px-3 py-2 shadow-2xs">
      <svg
        width="16"
        height="16"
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
          strokeWidth="3"
        />
        <path
          d="M12 3a9 9 0 0 1 9 9"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <span className="text-[9.5px] font-medium text-foreground">
        Syncing styles…
      </span>
    </div>
  ),

  toast: () => (
    <div className="cn-card flex w-[88%] items-center justify-between gap-2 p-2.5 shadow-sm">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="cn-font-heading text-[9.5px] font-semibold text-foreground">
          Changes saved
        </span>
        <span className="truncate text-[8px] text-muted-foreground">
          Synced to Base UI workspace.
        </span>
      </div>
      <span className="cn-button cn-button-variant-outline inline-flex h-5 shrink-0 items-center px-2 text-[8.5px]">
        Dismiss
      </span>
    </div>
  ),
}

export function StockFeedbackVignette({
  name,
}: {
  readonly name: StockFeedbackVignetteSlug
}) {
  const renderVignette = STOCK_FEEDBACK_VIGNETTES[name]
  return <>{renderVignette()}</>
}
