import { Select } from "@base-ui/react/select"
import { cn } from "cn"
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react"
import { useSyncExternalStore } from "react"

import {
  getActiveSidebarVariantSnapshot,
  getServerSidebarVariantSnapshot,
  handleRovingRadioKeyDown,
  normalizeSidebarVariant,
  setSidebarVariantPreference,
  SIDEBAR_VARIANT_META,
  SIDEBAR_VARIANTS,
  type SidebarVariant,
  subscribeSidebarVariant,
} from "../lib/style-preference"

function SidebarVariantGlyph({
  variant,
  className,
}: {
  readonly variant: SidebarVariant
  readonly className?: string | undefined
}) {
  if (variant === "floating") {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className={cn("size-3.5 shrink-0", className)}
      >
        <rect
          x="1.5"
          y="2"
          width="13"
          height="12"
          rx="2"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeOpacity="0.45"
        />
        <rect x="3" y="3.5" width="3.5" height="9" rx="1" fill="currentColor" />
      </svg>
    )
  }

  if (variant === "inset") {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className={cn("size-3.5 shrink-0", className)}
      >
        <rect
          x="1.5"
          y="2"
          width="13"
          height="12"
          rx="2"
          fill="currentColor"
          fillOpacity="0.18"
          stroke="currentColor"
          strokeWidth="1.25"
        />
        <rect
          x="6.25"
          y="3.5"
          width="6.75"
          height="9"
          rx="1.25"
          fill="currentColor"
        />
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className={cn("size-3.5 shrink-0", className)}
    >
      <rect
        x="1.5"
        y="2"
        width="13"
        height="12"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.25"
      />
      <path d="M5.75 2.5v11" stroke="currentColor" strokeWidth="1.25" />
      <rect
        x="2"
        y="2.5"
        width="3.25"
        height="11"
        rx="1"
        fill="currentColor"
        fillOpacity="0.22"
      />
    </svg>
  )
}

export interface SidebarVariantSwitcherProps {
  readonly mode?: "segmented" | "select" | undefined
  readonly className?: string | undefined
}

export function SidebarVariantSwitcher({
  mode = "segmented",
  className,
}: SidebarVariantSwitcherProps) {
  const activeVariant = useSyncExternalStore(
    subscribeSidebarVariant,
    getActiveSidebarVariantSnapshot,
    getServerSidebarVariantSnapshot,
  )
  const activeMeta = SIDEBAR_VARIANT_META[activeVariant]

  const handleSelect = (next: SidebarVariant) => {
    setSidebarVariantPreference(next)
  }

  if (mode === "select") {
    return (
      <div className={cn("inline-flex items-center", className)}>
        <Select.Root
          value={activeVariant}
          onValueChange={(value) => {
            const normalized = normalizeSidebarVariant(value)
            if (normalized) {
              handleSelect(normalized)
            }
          }}
        >
          <Select.Trigger
            aria-label={`Sidebar layout: ${activeMeta.label}`}
            title={`Sidebar layout: ${activeMeta.label}`}
            data-slot="sidebar-variant-select-trigger"
            className="inline-flex h-8 min-w-0 items-center gap-1.5 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground shadow-xs transition-[transform,background-color,border-color] duration-150 outline-none select-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none"
          >
            <SidebarVariantGlyph variant={activeVariant} />
            <span className="hidden truncate 2xl:inline">
              {activeMeta.label}
            </span>
            <ChevronsUpDownIcon
              aria-hidden="true"
              className="size-3 shrink-0 text-muted-foreground"
            />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner sideOffset={6} align="end" className="z-50">
              <Select.Popup className="min-w-48 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none">
                <Select.List className="flex flex-col gap-0.5">
                  {SIDEBAR_VARIANTS.map((variant) => {
                    const meta = SIDEBAR_VARIANT_META[variant]
                    return (
                      <Select.Item
                        key={variant}
                        value={variant}
                        data-sidebar-variant-select-item={variant}
                        className="flex cursor-default items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                      >
                        <span className="flex items-center gap-2">
                          <SidebarVariantGlyph variant={variant} />
                          <span className="font-medium">{meta.label}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {meta.shortSummary}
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
    )
  }

  return (
    <div
      role="radiogroup"
      aria-label="Sidebar layout"
      data-slot="sidebar-variant-segmented"
      className={cn(
        "grid w-full grid-cols-3 gap-0.5 rounded-lg border border-sidebar-border bg-muted/60 p-0.5",
        className,
      )}
    >
      {SIDEBAR_VARIANTS.map((variant, index) => {
        const meta = SIDEBAR_VARIANT_META[variant]
        const isActive = activeVariant === variant
        return (
          <button
            key={variant}
            type="button"
            role="radio"
            tabIndex={isActive ? 0 : -1}
            aria-checked={isActive}
            aria-label={`${meta.label} sidebar layout (${meta.shortSummary})`}
            title={`${meta.label} — ${meta.shortSummary}`}
            data-sidebar-variant-option={variant}
            onClick={() => handleSelect(variant)}
            onKeyDown={(event) =>
              handleRovingRadioKeyDown(
                event,
                SIDEBAR_VARIANTS,
                index,
                handleSelect,
              )
            }
            className={cn(
              "inline-flex h-7 items-center justify-center gap-1 rounded-md px-1.5 text-[11px] font-medium whitespace-nowrap transition-[transform,background-color,color,box-shadow] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none",
              isActive
                ? "bg-background text-foreground shadow-xs"
                : "text-sidebar-foreground/80 hover:text-sidebar-foreground",
            )}
          >
            <SidebarVariantGlyph variant={variant} className="size-3" />
            <span>{meta.label}</span>
          </button>
        )
      })}
    </div>
  )
}
