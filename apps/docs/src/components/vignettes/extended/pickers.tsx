import type { ReactNode } from "react"

export const PICKER_VIGNETTE_SLUGS = [
  "date-time-picker",
  "faceted-filter",
  "responsive-combobox",
  "responsive-command",
  "responsive-command-dialog",
  "responsive-date-picker",
  "responsive-date-range-picker",
  "responsive-date-time-picker",
  "responsive-faceted-filter",
  "responsive-filters",
  "responsive-select",
  "responsive-time-picker",
  "responsive-time-range-picker",
  "time-picker",
  "time-range-picker",
] as const

export type PickerVignetteSlug = (typeof PICKER_VIGNETTE_SLUGS)[number]

const SAMPLE_DAYS = Array.from({ length: 14 }, (_, idx) => idx + 8)

function MiniCalendarGrid({
  selectedDay,
  rangeEnd,
}: {
  readonly selectedDay: number
  readonly rangeEnd?: number | undefined
}) {
  return (
    <div className="mt-1 grid grid-cols-7 gap-0.5">
      {SAMPLE_DAYS.map((day) => {
        const isEdge =
          rangeEnd !== undefined
            ? day === selectedDay || day === rangeEnd
            : day === selectedDay
        const isMid =
          rangeEnd !== undefined && day > selectedDay && day < rangeEnd
        return (
          <span
            key={day}
            className={
              isEdge
                ? "flex h-3.5 items-center justify-center rounded-xs bg-primary text-[8px] font-semibold text-primary-foreground"
                : isMid
                  ? "flex h-3.5 items-center justify-center rounded-xs bg-accent text-[8px] text-accent-foreground"
                  : "flex h-3.5 items-center justify-center rounded-xs text-[8px] text-muted-foreground"
            }
          >
            {day}
          </span>
        )
      })}
    </div>
  )
}

function MiniTimeColumns() {
  return (
    <div className="grid grid-cols-3 gap-1 font-mono text-[8.5px]">
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-muted-foreground">08</span>
        <span className="w-full rounded-xs bg-primary px-1 text-center font-semibold text-primary-foreground">
          09
        </span>
        <span className="text-muted-foreground">10</span>
      </div>
      <div className="flex flex-col items-center gap-0.5">
        <span className="text-muted-foreground">15</span>
        <span className="w-full rounded-xs bg-primary px-1 text-center font-semibold text-primary-foreground">
          30
        </span>
        <span className="text-muted-foreground">45</span>
      </div>
      <div className="flex flex-col items-center gap-0.5">
        <span className="w-full rounded-xs bg-primary px-1 text-center font-semibold text-primary-foreground">
          AM
        </span>
        <span className="text-muted-foreground">PM</span>
      </div>
    </div>
  )
}

const PICKER_VIGNETTES: Readonly<Record<PickerVignetteSlug, () => ReactNode>> =
  {
    "date-time-picker": () => (
      <div className="cn-popover-content w-[88%] gap-1.5 p-2 shadow-sm">
        <div className="flex items-center justify-between text-[8.5px]">
          <span className="font-semibold text-foreground">Dec 14, 2026</span>
          <span className="rounded-xs bg-muted px-1.5 py-0.5 font-mono text-[8px] text-foreground">
            09:30
          </span>
        </div>
        <div className="grid grid-cols-[1.35fr_1fr] items-center gap-2">
          <MiniCalendarGrid selectedDay={14} />
          <div className="border-l border-border pl-2">
            <MiniTimeColumns />
          </div>
        </div>
      </div>
    ),

    "faceted-filter": () => (
      <div className="flex w-[80%] flex-col items-start gap-1.5">
        <div className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-border bg-background px-2 py-0.5 text-[9px]">
          <span className="font-medium text-foreground">Status</span>
          <span className="h-3 w-px bg-border" />
          <span className="cn-badge cn-badge-variant-secondary text-[8px]">
            2
          </span>
        </div>
        <div className="cn-popover-content w-full gap-1 p-1.5 shadow-sm">
          <div className="flex items-center justify-between text-[9px]">
            <span className="flex items-center gap-1.5 text-foreground">
              <span className="inline-flex size-3 items-center justify-center rounded-xs bg-primary text-[7px] text-primary-foreground">
                ✓
              </span>
              Active
            </span>
            <span className="font-mono text-[8px] text-muted-foreground">
              12
            </span>
          </div>
          <div className="flex items-center justify-between text-[9px]">
            <span className="flex items-center gap-1.5 text-foreground">
              <span className="inline-flex size-3 items-center justify-center rounded-xs bg-primary text-[7px] text-primary-foreground">
                ✓
              </span>
              Beta
            </span>
            <span className="font-mono text-[8px] text-muted-foreground">
              4
            </span>
          </div>
          <div className="border-t border-border pt-1 text-center text-[8.5px] font-medium text-muted-foreground">
            Clear filters
          </div>
        </div>
      </div>
    ),

    "responsive-combobox": () => (
      <div className="cn-popover-content w-[82%] gap-1 p-1.5 shadow-sm">
        <div className="flex h-5 items-center justify-between rounded-sm border border-input bg-background px-2 text-[9px] text-muted-foreground">
          <span>Search framework…</span>
          <span>⌄</span>
        </div>
        <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
          <span>Base UI</span>
          <span>✓</span>
        </div>
        <div className="px-2 py-0.5 text-[9px] text-foreground">
          Tailwind CSS v4
        </div>
        <div className="flex justify-end border-t border-border pt-1">
          <span className="cn-button cn-button-variant-default inline-flex h-4.5 items-center px-2 text-[8.5px]">
            Apply
          </span>
        </div>
      </div>
    ),

    "responsive-command": () => (
      <div className="cn-card w-[86%] p-0 shadow-sm">
        <div className="flex items-center justify-between border-b border-border px-2.5 py-1.5 text-[9px] text-muted-foreground">
          <span>Type a command…</span>
          <span className="rounded-xs border border-border bg-muted px-1 font-mono text-[8px]">
            ⌘K
          </span>
        </div>
        <div className="p-1.5">
          <div className="px-1.5 pb-0.5 text-[8px] font-medium text-muted-foreground">
            Suggestions
          </div>
          <div className="flex items-center justify-between rounded-sm bg-accent px-1.5 py-0.5 text-[9px] font-medium text-accent-foreground">
            <span>Open Calendar</span>
            <span className="font-mono text-[8px] text-muted-foreground">
              ↵
            </span>
          </div>
          <div className="px-1.5 py-0.5 text-[9px] text-foreground">
            Toggle Theme
          </div>
        </div>
      </div>
    ),

    "responsive-command-dialog": () => (
      <div className="relative flex h-[88%] w-[92%] items-center justify-center rounded-lg bg-foreground/8 p-2">
        <div className="cn-card w-full p-0 shadow-md">
          <div className="flex items-center gap-1 border-b border-border px-2 py-1 text-[8px] text-muted-foreground">
            <span className="rounded-xs bg-muted px-1 font-medium text-foreground">
              Root
            </span>
            <span>›</span>
            <span>Style</span>
          </div>
          <div className="p-1.5">
            <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
              <span>Lyra · JetBrains Mono</span>
              <span className="font-mono text-[8px]">↵</span>
            </div>
            <div className="px-2 py-0.5 text-[9px] text-muted-foreground">
              Nova · Geist
            </div>
          </div>
        </div>
      </div>
    ),

    "responsive-date-picker": () => (
      <div className="cn-popover-content w-[82%] gap-1 p-2 shadow-sm">
        <div className="flex items-center justify-between text-[9px] font-semibold text-foreground">
          <span>Dec 2026</span>
          <span className="text-muted-foreground">‹ ›</span>
        </div>
        <MiniCalendarGrid selectedDay={14} />
      </div>
    ),

    "responsive-date-range-picker": () => (
      <div className="cn-popover-content w-[86%] gap-1 p-2 shadow-sm">
        <div className="flex items-center justify-between text-[8.5px]">
          <span className="font-semibold text-foreground">Dec 11 – Dec 16</span>
          <span className="cn-badge cn-badge-variant-secondary text-[7.5px]">
            6d
          </span>
        </div>
        <MiniCalendarGrid selectedDay={11} rangeEnd={16} />
      </div>
    ),

    "responsive-date-time-picker": () => (
      <div className="cn-popover-content w-[86%] gap-1.5 p-2 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-sm bg-muted p-0.5 text-[8px]">
            <span className="rounded-xs bg-background px-1.5 py-0.5 font-medium text-foreground shadow-2xs">
              Date
            </span>
            <span className="px-1.5 py-0.5 text-muted-foreground">Time</span>
          </div>
          <span className="font-mono text-[8px] text-muted-foreground">
            14:30 CET
          </span>
        </div>
        <MiniCalendarGrid selectedDay={14} />
      </div>
    ),

    "responsive-faceted-filter": () => (
      <div className="cn-popover-content w-[84%] gap-1 p-1.5 shadow-sm">
        <div className="flex h-5 items-center rounded-sm border border-input bg-background px-2 text-[8.5px] text-muted-foreground">
          Filter tags…
        </div>
        <div className="flex items-center justify-between rounded-sm bg-accent/60 px-1.5 py-0.5 text-[8.5px] font-medium text-foreground">
          <span>Select all</span>
          <span className="font-mono text-[8px]">2/4</span>
        </div>
        <div className="flex items-center justify-between border-t border-border pt-1">
          <span className="text-[8.5px] text-muted-foreground">Reset</span>
          <span className="cn-button cn-button-variant-default inline-flex h-4.5 items-center px-2 text-[8.5px]">
            Apply
          </span>
        </div>
      </div>
    ),

    "responsive-filters": () => (
      <div className="flex w-[92%] flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 text-[8.5px] font-medium text-foreground">
            Status{" "}
            <span className="rounded-xs bg-muted px-1 font-mono text-[8px]">
              2
            </span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 text-[8.5px] font-medium text-foreground">
            Tier{" "}
            <span className="rounded-xs bg-muted px-1 font-mono text-[8px]">
              1
            </span>
          </span>
          <span className="inline-flex items-center rounded-md border border-dashed border-border px-1.5 py-0.5 text-[8.5px] text-muted-foreground">
            + Filter
          </span>
        </div>
        <div className="flex items-center justify-between rounded-md border border-border bg-popover px-2 py-1 text-[8.5px]">
          <span className="text-muted-foreground">3 active facets</span>
          <span className="font-medium text-foreground">Clear all</span>
        </div>
      </div>
    ),

    "responsive-select": () => (
      <div className="flex w-[78%] flex-col gap-1">
        <div className="flex h-5 items-center justify-between rounded-md border border-input bg-background px-2 text-[9px] text-foreground">
          <span>Nova · Geist</span>
          <span className="text-[8px] text-muted-foreground">⌄</span>
        </div>
        <div className="cn-popover-content gap-0.5 p-1 shadow-sm">
          <div className="flex items-center justify-between rounded-sm bg-accent px-2 py-0.5 text-[9px] font-medium text-accent-foreground">
            <span>Nova</span>
            <span>✓</span>
          </div>
          <div className="px-2 py-0.5 text-[9px] text-foreground">Lyra</div>
          <div className="px-2 py-0.5 text-[9px] text-muted-foreground">
            Maia
          </div>
        </div>
      </div>
    ),

    "responsive-time-picker": () => (
      <div className="cn-popover-content w-40 gap-1.5 p-2 shadow-sm">
        <MiniTimeColumns />
        <div className="flex justify-end border-t border-border pt-1">
          <span className="cn-button cn-button-variant-default inline-flex h-4.5 items-center px-2 text-[8.5px]">
            Apply
          </span>
        </div>
      </div>
    ),

    "responsive-time-range-picker": () => (
      <div className="flex w-[84%] flex-col items-center gap-1.5">
        <div className="flex items-center gap-1 font-mono text-[9px]">
          <span className="rounded-sm bg-primary px-1.5 py-0.5 font-semibold text-primary-foreground">
            22:00
          </span>
          <span className="text-muted-foreground">–</span>
          <span className="rounded-sm border border-border bg-background px-1.5 py-0.5 text-foreground">
            06:00 +1d
          </span>
        </div>
        <div className="cn-popover-content w-36 p-1.5 shadow-sm">
          <MiniTimeColumns />
        </div>
      </div>
    ),

    "time-picker": () => (
      <div className="cn-card w-[82%] p-2 shadow-sm">
        <div className="mb-1.5 flex items-center justify-between text-[8.5px]">
          <span className="font-medium text-foreground">Time Slots</span>
          <span className="font-mono text-muted-foreground">09:30</span>
        </div>
        <div className="grid grid-cols-3 gap-1 font-mono text-[8.5px]">
          <span className="rounded-sm border border-border bg-background py-1 text-center text-muted-foreground">
            09:00
          </span>
          <span className="rounded-sm bg-primary py-1 text-center font-semibold text-primary-foreground">
            09:30
          </span>
          <span className="rounded-sm border border-border bg-background py-1 text-center text-muted-foreground">
            10:00
          </span>
          <span className="rounded-sm border border-border bg-background py-1 text-center text-muted-foreground">
            10:30
          </span>
          <span className="rounded-sm border border-border bg-background py-1 text-center text-muted-foreground">
            11:00
          </span>
          <span className="rounded-sm border border-border bg-background py-1 text-center text-muted-foreground">
            11:30
          </span>
        </div>
      </div>
    ),

    "time-range-picker": () => (
      <div className="cn-card flex w-[84%] flex-col gap-1.5 p-2 shadow-sm">
        <div className="grid grid-cols-2 gap-1.5 font-mono text-[8.5px]">
          <div className="rounded-sm border border-input bg-background px-1.5 py-1 text-foreground">
            <span className="text-muted-foreground">From </span>09:00
          </div>
          <div className="rounded-sm border border-input bg-background px-1.5 py-1 text-foreground">
            <span className="text-muted-foreground">To </span>17:30
          </div>
        </div>
        <div className="flex items-center justify-between rounded-sm bg-accent/70 px-2 py-1 font-mono text-[8.5px] text-accent-foreground">
          <span>Duration: 8h 30m</span>
          <span className="text-[8px] font-medium">Wall Time</span>
        </div>
      </div>
    ),
  }

export function PickerVignette({
  name,
}: {
  readonly name: PickerVignetteSlug
}) {
  const renderVignette = PICKER_VIGNETTES[name]
  return <>{renderVignette()}</>
}
