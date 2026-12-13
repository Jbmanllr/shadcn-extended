export const CONTROL_VIGNETTE_SLUGS = ["extended-checkbox"] as const

export type ControlVignetteSlug = (typeof CONTROL_VIGNETTE_SLUGS)[number]

export function ControlVignette({
  name,
}: {
  readonly name: ControlVignetteSlug
}) {
  switch (name) {
    case "extended-checkbox":
      return (
        <div className="vignette-card flex w-4/5 flex-col gap-2 p-2.5 text-[10px] text-foreground shadow-sm">
          <div className="flex items-center gap-2 border-b border-border pb-2 font-medium">
            <span className="grid size-3.5 place-content-center rounded-xs border border-input">
              −
            </span>
            Select all
          </div>
          <div className="flex items-center gap-2">
            <span className="grid size-3.5 place-content-center rounded-xs bg-primary text-primary-foreground">
              ✓
            </span>
            In progress
          </div>
          <div className="flex items-center gap-2">
            <span className="size-3.5 rounded-xs border border-input" />
            Completed
          </div>
        </div>
      )
  }
}
