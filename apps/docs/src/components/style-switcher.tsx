import { Select } from "@base-ui/react/select"
import { cn } from "cn"
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react"
import { useSyncExternalStore } from "react"

import {
  getActiveStyleSnapshot,
  getServerStyleSnapshot,
  handleRovingRadioKeyDown,
  normalizeStyleName,
  prefetchStylePreference,
  setStylePreference,
  STYLE_NAMES,
  STYLE_PRESETS,
  type StyleName,
  type StylePresetMeta,
  subscribeStylePreference,
} from "../lib/style-preference"

function StyleCornerSwatch({
  preset,
  active,
}: {
  readonly preset: StylePresetMeta
  readonly active?: boolean | undefined
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex size-3.5 shrink-0 items-center justify-center overflow-hidden border transition-transform duration-150 motion-reduce:transition-none",
        preset.swatchBg,
        preset.swatchBorder,
        preset.swatchRadius,
        active ? "ring-1 ring-ring/50" : undefined,
      )}
    >
      <span
        className={cn(
          "absolute right-0.5 bottom-0.5 size-1.5 rounded-[1px]",
          preset.swatchAccent,
        )}
      />
    </span>
  )
}

export interface StyleSwitcherProps {
  readonly className?: string | undefined
}

export function StyleSwitcher({ className }: StyleSwitcherProps) {
  const activeStyle = useSyncExternalStore(
    subscribeStylePreference,
    getActiveStyleSnapshot,
    getServerStyleSnapshot,
  )
  const activePreset = STYLE_PRESETS[activeStyle]

  const handleSelect = (next: StyleName) => {
    void setStylePreference(next)
  }

  return (
    <div className={cn("inline-flex items-center", className)}>
      {/* Desktop (>= xl): 5-pill segmented control with corner swatches */}
      <div
        role="radiogroup"
        aria-label="Design style"
        className="hidden xl:inline-flex items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5"
      >
        {STYLE_NAMES.map((name, index) => {
          const preset = STYLE_PRESETS[name]
          const isActive = activeStyle === name
          return (
            <button
              key={name}
              type="button"
              role="radio"
              tabIndex={isActive ? 0 : -1}
              aria-checked={isActive}
              aria-label={`${preset.label} style (${preset.fontLabel})`}
              data-style-option={name}
              onClick={() => handleSelect(name)}
              onKeyDown={(event) =>
                handleRovingRadioKeyDown(
                  event,
                  STYLE_NAMES,
                  index,
                  handleSelect,
                )
              }
              onPointerEnter={() => prefetchStylePreference(name)}
              onFocus={() => prefetchStylePreference(name)}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium whitespace-nowrap transition-[transform,background-color,color,box-shadow] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none",
                isActive
                  ? "bg-background text-foreground shadow-xs"
                  : "text-foreground/75 hover:text-foreground",
              )}
            >
              <StyleCornerSwatch preset={preset} active={isActive} />
              <span>{preset.label}</span>
            </button>
          )
        })}
      </div>

      {/* Narrower viewports (< xl) and 375px mobile: compact select */}
      <div className="xl:hidden">
        <Select.Root
          value={activeStyle}
          onValueChange={(value) => {
            const normalized = normalizeStyleName(value)
            if (normalized) {
              handleSelect(normalized)
            }
          }}
        >
          <Select.Trigger
            aria-label="Design style"
            onPointerEnter={() => {
              for (const name of STYLE_NAMES) {
                prefetchStylePreference(name)
              }
            }}
            onFocus={() => {
              for (const name of STYLE_NAMES) {
                prefetchStylePreference(name)
              }
            }}
            className="inline-flex h-8 min-w-0 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground shadow-xs transition-[transform,background-color,border-color] duration-150 outline-none select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none"
          >
            <StyleCornerSwatch preset={activePreset} active />
            <span className="truncate">{activePreset.label}</span>
            <ChevronsUpDownIcon
              aria-hidden="true"
              className="size-3.5 shrink-0 text-muted-foreground"
            />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner sideOffset={6} align="end" className="z-50">
              <Select.Popup className="min-w-44 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none">
                <Select.List className="flex flex-col gap-0.5">
                  {STYLE_NAMES.map((name) => {
                    const preset = STYLE_PRESETS[name]
                    return (
                      <Select.Item
                        key={name}
                        value={name}
                        onPointerEnter={() => prefetchStylePreference(name)}
                        onFocus={() => prefetchStylePreference(name)}
                        className="flex cursor-default items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                      >
                        <span className="flex items-center gap-2">
                          <StyleCornerSwatch
                            preset={preset}
                            active={activeStyle === name}
                          />
                          <span className="font-medium">{preset.label}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {preset.fontLabel}
                          </span>
                        </span>
                        <Select.ItemIndicator>
                          <CheckIcon
                            aria-hidden="true"
                            className="size-3.5 text-foreground"
                          />
                        </Select.ItemIndicator>
                      </Select.Item>
                    )
                  })}
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </div>
    </div>
  )
}
