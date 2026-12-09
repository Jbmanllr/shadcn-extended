import { cn } from "cn"
import type { ReactNode } from "react"

export interface VignetteFrameProps {
  readonly children?: ReactNode | undefined
  readonly className?: string | undefined
  readonly stageClassName?: string | undefined
  readonly frameRef?: ((node: HTMLDivElement | null) => void) | undefined
}

export function VignetteSkeleton() {
  return (
    <div
      data-slot="vignette-skeleton"
      className="flex h-full w-4/5 flex-col justify-center gap-2 rounded-lg border border-border/70 bg-background/70 p-3"
    >
      <div className="h-2.5 w-1/2 rounded-sm bg-muted" />
      <div className="h-2 w-4/5 rounded-sm bg-muted/80" />
      <div className="mt-1 flex gap-1.5">
        <div className="h-4 w-12 rounded-sm bg-muted" />
        <div className="h-4 w-14 rounded-sm bg-muted/80" />
      </div>
    </div>
  )
}

export function VignetteFrame({
  children,
  className,
  stageClassName,
  frameRef,
}: VignetteFrameProps) {
  return (
    <div
      ref={frameRef}
      data-slot="vignette-frame"
      style={{
        contentVisibility: "auto",
        containIntrinsicSize: "auto 200px",
      }}
      className={cn(
        "relative aspect-[16/10] w-full overflow-hidden border-b border-border bg-muted/50",
        className,
      )}
    >
      <div
        aria-hidden="true"
        inert={true}
        className={cn(
          "docs-preview-surface pointer-events-none flex h-full w-full items-center justify-center overflow-hidden p-3.5 select-none [contain:layout_style_paint]",
          stageClassName,
        )}
      >
        {children}
      </div>
    </div>
  )
}
