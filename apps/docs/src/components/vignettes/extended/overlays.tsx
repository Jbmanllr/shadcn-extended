import type { ReactNode } from "react"

export const OVERLAY_VIGNETTE_SLUGS = [
  "alert-drawer",
  "drawer-keyboard-shell",
  "hybrid-tooltip",
  "adaptive-alert-dialog",
  "adaptive-dialog",
  "adaptive-hover-card",
  "adaptive-popover",
  "adaptive-sheet",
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

  "hybrid-tooltip": () => (
    <div className="flex w-full flex-col items-center gap-2">
      <div className="rounded-md bg-primary px-2.5 py-1 text-[10px] font-medium text-primary-foreground shadow-sm">
        Hover fine · Tap coarse
      </div>
      <div className="flex items-center gap-1.5">
        <span className="inline-flex size-5 items-center justify-center rounded-full border border-border bg-background text-[10px] font-semibold text-foreground shadow-2xs">
          i
        </span>
        <span className="cn-badge cn-badge-variant-secondary text-[9px]">
          Hybrid Component
        </span>
      </div>
    </div>
  ),

  "adaptive-alert-dialog": () => (
    <div className="cn-card w-[84%] p-0 shadow-sm">
      <div className="p-2.5">
        <div className="cn-font-heading text-[11px] font-semibold text-foreground">
          Revoke API token?
        </div>
        <div className="mt-1 text-[9.5px] leading-snug text-muted-foreground">
          Strict lock blocks accidental swipe or outside dismissal.
        </div>
      </div>
      <div className="flex justify-end gap-1.5 border-t border-border bg-muted/50 px-2.5 py-1.5">
        <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center px-2 text-[9.5px] ring-2 ring-ring/50">
          Cancel
        </span>
        <span className="inline-flex h-5 items-center rounded-md bg-destructive px-2 text-[9.5px] font-medium text-white">
          Revoke
        </span>
      </div>
    </div>
  ),

  "adaptive-dialog": () => (
    <div className="cn-card w-[84%] p-0 shadow-sm">
      <div className="p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="cn-font-heading text-[11px] font-semibold text-foreground">
            Edit profile
          </span>
          <span className="text-[10px] text-muted-foreground">×</span>
        </div>
        <div className="mt-1.5 h-1.5 w-3/4 rounded-full bg-muted" />
        <div className="mt-2 flex h-6 items-center rounded-md border border-input bg-background px-2 text-[9.5px] text-foreground">
          Jean-Baptiste
        </div>
      </div>
      <div className="flex justify-end gap-1.5 border-t border-border bg-muted/50 px-2.5 py-1.5">
        <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center px-2 text-[9.5px]">
          Cancel
        </span>
        <span className="cn-button cn-button-variant-default inline-flex h-5 items-center px-2 text-[9.5px]">
          Save
        </span>
      </div>
    </div>
  ),

  "adaptive-hover-card": () => (
    <div className="flex w-[84%] flex-col items-start gap-1.5">
      <span className="text-[10.5px] font-semibold text-foreground underline underline-offset-3">
        @base-ui/react
      </span>
      <div className="cn-popover-content flex w-full flex-row items-center gap-2.5 p-2.5 shadow-sm">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-[9.5px] font-bold text-primary-foreground">
          BU
        </span>
        <div className="min-w-0">
          <div className="cn-font-heading text-[10.5px] font-semibold text-foreground">
            Base UI
          </div>
          <div className="truncate text-[9px] text-muted-foreground">
            Unstyled accessible primitives
          </div>
        </div>
      </div>
    </div>
  ),

  "adaptive-popover": () => (
    <div className="flex w-[82%] flex-col items-center gap-1.5">
      <span className="cn-button cn-button-variant-outline inline-flex h-5 items-center gap-1 px-2 text-[9.5px]">
        Dimensions <span className="text-[8px] opacity-60">▾</span>
      </span>
      <div className="cn-popover-content w-full gap-1.5 p-2.5 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9.5px] font-medium text-foreground">
            Width
          </span>
          <span className="inline-flex h-4.5 w-14 items-center rounded-sm border border-input bg-background px-1.5 font-mono text-[8.5px] text-foreground">
            320px
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[9.5px] font-medium text-foreground">Max</span>
          <span className="inline-flex h-4.5 w-14 items-center rounded-sm border border-input bg-background px-1.5 font-mono text-[8.5px] text-foreground">
            640px
          </span>
        </div>
      </div>
    </div>
  ),

  "adaptive-sheet": () => (
    <div className="relative flex h-[88%] w-[92%] justify-end overflow-hidden rounded-lg border border-dashed border-border bg-foreground/5">
      <div className="flex w-[58%] flex-col justify-between border-l border-border bg-popover p-2.5 shadow-sm">
        <div>
          <div className="cn-font-heading text-[10.5px] font-semibold text-foreground">
            Workspace
          </div>
          <div className="mt-1 h-1.5 w-5/6 rounded-full bg-muted" />
          <div className="mt-2 h-4.5 rounded-sm border border-input bg-background" />
          <div className="mt-1.5 h-4.5 rounded-sm border border-input bg-background" />
        </div>
        <div className="flex justify-end gap-1">
          <span className="cn-button cn-button-variant-default inline-flex h-4.5 items-center px-2 text-[9px]">
            Apply
          </span>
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
