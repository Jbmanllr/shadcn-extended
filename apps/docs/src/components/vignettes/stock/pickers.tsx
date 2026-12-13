import type { ReactNode } from "react"

export const STOCK_PICKERS_VIGNETTE_SLUGS = [
  "calendar",
  "combobox",
  "native-select",
  "select",
] as const

export type StockPickersVignetteSlug =
  (typeof STOCK_PICKERS_VIGNETTE_SLUGS)[number]

const MINI_WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] as const
const MINI_DATES = Array.from({ length: 14 }, (_, idx) => idx + 9)

const STOCK_PICKERS_VIGNETTES: Readonly<
  Record<StockPickersVignetteSlug, () => ReactNode>
> = {
  calendar: () => (
    <div className="vignette-card flex w-[84%] flex-col gap-1 p-2 shadow-sm">
      <div className="flex items-center justify-between text-[9px] font-semibold text-foreground">
        <span>‹</span>
        <span>December 2026</span>
        <span>›</span>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[7px] text-muted-foreground">
        {MINI_WEEKDAYS.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {MINI_DATES.map((day) => (
          <span
            key={day}
            className={
              day === 16
                ? "flex h-3.5 items-center justify-center rounded-xs bg-primary text-[8px] font-semibold text-primary-foreground"
                : "flex h-3.5 items-center justify-center rounded-xs text-[8px] text-foreground"
            }
          >
            {day}
          </span>
        ))}
      </div>
    </div>
  ),

  combobox: () => (
    <div className="flex w-[84%] flex-col gap-1">
      <div className="flex h-6 items-center justify-between rounded-md border border-input bg-background px-2 text-[9px] text-foreground shadow-2xs">
        <div className="flex items-center gap-1">
          <span className="vignette-badge bg-secondary text-secondary-foreground text-[7.5px]">
            React ×
          </span>
          <span className="text-muted-foreground">Search…</span>
        </div>
        <span className="text-[8px] text-muted-foreground">⌄</span>
      </div>
      <div className="vignette-popup flex flex-col gap-0.5 p-1 shadow-sm">
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
          <span>React 19</span>
          <span>✓</span>
        </div>
        <div className="px-2 py-0.5 text-[9px] text-muted-foreground">
          Base UI
        </div>
      </div>
    </div>
  ),

  "native-select": () => (
    <div className="flex w-[80%] flex-col gap-1.5">
      <span className="text-[8.5px] font-medium text-muted-foreground">
        Timezone
      </span>
      <div className="flex h-7 items-center justify-between rounded-md border border-input bg-background px-2.5 text-[9.5px] font-medium text-foreground shadow-2xs">
        <span>Europe / Paris (CET)</span>
        <span className="text-[9px] text-muted-foreground">⌄</span>
      </div>
      <span className="font-mono text-[8px] text-muted-foreground">
        native &lt;select&gt;
      </span>
    </div>
  ),

  select: () => (
    <div className="flex w-[80%] flex-col gap-1">
      <div className="flex h-5.5 items-center justify-between rounded-md border border-input bg-background px-2 text-[9px] text-foreground shadow-2xs">
        <span>Apple</span>
        <span className="text-[8px] text-muted-foreground">⌄</span>
      </div>
      <div className="vignette-popup flex flex-col gap-0.5 p-1 shadow-sm">
        <div className="px-2 text-[7.5px] font-semibold text-muted-foreground">
          Fruits
        </div>
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
          <span>Apple</span>
          <span>✓</span>
        </div>
        <div className="px-2 py-0.5 text-[9px] text-muted-foreground">
          Banana
        </div>
      </div>
    </div>
  ),
}

export function StockPickersVignette({
  name,
}: {
  readonly name: StockPickersVignetteSlug
}) {
  const renderVignette = STOCK_PICKERS_VIGNETTES[name]
  return <>{renderVignette()}</>
}
