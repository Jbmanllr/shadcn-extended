import type { ReactNode } from "react"

export const OVERLAY_VIGNETTE_SLUGS = [
  "alert-drawer",
  "drawer-keyboard-shell",
  "drilldown",
] as const

export type OverlayVignetteSlug = (typeof OVERLAY_VIGNETTE_SLUGS)[number]

const OVERLAY_VIGNETTES: Readonly<
  Record<OverlayVignetteSlug, () => ReactNode>
> = {
  "alert-drawer": () => (
    <div className="flex h-[88%] w-[88%] flex-col justify-end overflow-hidden rounded-lg border border-dashed border-border bg-foreground/5 p-1.5">
      <div className="rounded-t-lg border border-border bg-popover p-2.5 shadow-sm">
        <div className="cn-font-heading text-[10.5px] font-semibold text-foreground">
          Revoke signing key?
        </div>
        <div className="mt-0.5 text-[9px] leading-snug text-muted-foreground">
          4-edge swipe &amp; backdrop lock · role=alertdialog
        </div>
        <div className="mt-2 flex justify-end gap-1.5">
          <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center px-2 text-[9px] ring-2 ring-ring/50">
            Cancel
          </span>
          <span className="inline-flex h-5 items-center rounded-md bg-destructive px-2 text-[9px] font-medium text-white">
            Revoke
          </span>
        </div>
      </div>
    </div>
  ),

  "drawer-keyboard-shell": () => (
    <div className="flex h-[88%] w-[88%] flex-col justify-end overflow-hidden rounded-lg border border-dashed border-border bg-foreground/5 p-1.5">
      <div className="rounded-t-lg border border-border bg-popover p-2 shadow-sm">
        <div className="mx-auto mb-1.5 h-1 w-8 rounded-full bg-muted" />
        <div className="cn-font-heading text-[10px] font-semibold text-foreground">
          Quick note
        </div>
        <div className="mt-1.5 flex h-5 items-center rounded-sm border border-input bg-background px-1.5 text-[9px] text-foreground">
          On-call release notes
        </div>
        <div className="mt-1.5 flex items-center justify-between rounded-sm bg-muted/60 px-1.5 py-0.5 font-mono text-[8px] text-muted-foreground">
          <span>--drawer-keyboard-inset</span>
          <span>safe-area</span>
        </div>
      </div>
    </div>
  ),

  drilldown: () => (
    <div className="flex h-[88%] w-[88%] flex-col justify-center overflow-hidden rounded-lg border border-dashed border-border bg-foreground/5 p-1.5">
      <div className="rounded-lg border border-border bg-popover p-2 shadow-sm">
        <div className="flex items-center gap-1 border-b border-border pb-1">
          <span className="inline-flex h-4 items-center rounded-sm bg-muted/70 px-1.5 text-[8.5px] font-medium text-foreground">
            ‹ Settings
          </span>
          <span className="cn-font-heading truncate text-[9.5px] font-semibold text-foreground">
            Notifications
          </span>
        </div>
        <div className="mt-1.5 flex flex-col gap-1">
          <div className="flex h-4.5 items-center justify-between rounded-sm bg-muted/40 px-1.5 text-[8.5px] text-foreground">
            <span>Push alerts</span>
            <span className="inline-flex h-2.5 w-4 items-center justify-end rounded-full bg-primary p-0.5">
              <span className="size-1.5 rounded-full bg-primary-foreground" />
            </span>
          </div>
          <div className="flex h-4.5 items-center justify-between rounded-sm border border-border/70 px-1.5 text-[8.5px] text-foreground">
            <span>Quiet hours</span>
            <span className="text-muted-foreground">›</span>
          </div>
        </div>
      </div>
    </div>
  ),
}

export function OverlayVignette({
  name,
}: {
  readonly name: OverlayVignetteSlug
}) {
  const renderVignette = OVERLAY_VIGNETTES[name]
  return <>{renderVignette()}</>
}
