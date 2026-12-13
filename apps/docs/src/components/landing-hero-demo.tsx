import { cn } from "cn"
import { InfoIcon, LayersIcon, MousePointerIcon } from "lucide-react"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useInputCapability } from "@/hooks/use-input-capability"

import { EditProfile } from "../recipes/examples/edit-profile"

type HeroInputOverride = "auto" | "fine" | "coarse"

function HeroByInputCard({
  inputOverride,
  onInputOverrideChange,
}: {
  readonly inputOverride: HeroInputOverride
  readonly onInputOverrideChange: (next: HeroInputOverride) => void
}) {
  const capability = useInputCapability()
  const isCoarse = capability === "coarse"

  return (
    <TooltipProvider delay={150} closeDelay={0}>
      <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3.5 text-card-foreground shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <MousePointerIcon
              aria-hidden="true"
              className="size-3.5 text-muted-foreground"
            />
            <span className="text-xs font-semibold text-foreground">
              ByInput
            </span>
            <Badge variant={isCoarse ? "default" : "secondary"}>
              {isCoarse ? "Popover" : "Tooltip"}
            </Badge>
          </div>

          <div
            role="group"
            aria-label="Input Capability"
            className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5"
          >
            {(
              [
                { id: "auto", label: "Auto" },
                { id: "fine", label: "Fine Pointer" },
                { id: "coarse", label: "Coarse Touch" },
              ] as const
            ).map((option) => {
              const active = inputOverride === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onInputOverrideChange(option.id)}
                  className={cn(
                    "inline-flex h-6 items-center rounded-md px-2 text-[11px] font-medium transition-[transform,background-color,color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none",
                    active
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-foreground/75 hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">
            {isCoarse
              ? "Coarse Touch active — tap opens a Popover."
              : "Fine Pointer active — hover/focus opens a Tooltip."}
          </p>
          <ByInput
            fine={
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label="Hover info: Resolution Cascade details"
                    />
                  }
                >
                  <InfoIcon aria-hidden="true" data-icon="inline-start" />
                  <span>Hover info</span>
                </TooltipTrigger>
                <TooltipContent>
                  Fine Pointer keeps ByInput on a lightweight stock Tooltip.
                </TooltipContent>
              </Tooltip>
            }
            coarse={
              <Popover>
                <PopoverTrigger
                  render={
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label="Tap info: Resolution Cascade details"
                      className="min-h-11 min-w-11"
                    />
                  }
                >
                  <InfoIcon aria-hidden="true" data-icon="inline-start" />
                  <span>Tap info</span>
                </PopoverTrigger>
                <PopoverContent>
                  Coarse Touch switched ByInput to a tap-to-toggle stock
                  Popover.
                </PopoverContent>
              </Popover>
            }
          />
        </div>
      </div>
    </TooltipProvider>
  )
}

export function LandingHeroDemo() {
  const [inputOverride, setInputOverride] = useState<HeroInputOverride>("auto")
  const inheritedInputCapability = useInputCapability()

  const effectiveInputCapability =
    inputOverride === "auto" ? inheritedInputCapability : inputOverride

  return (
    <div
      data-slot="landing-hero-demo"
      className="flex w-full max-w-4xl flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 text-card-foreground shadow-sm sm:p-4"
    >
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)]">
        <div className="flex flex-col gap-3">
          {/* 3-way Adaptive overlay card */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-dashed border-border bg-muted/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <LayersIcon
                  aria-hidden="true"
                  className="size-3.5 text-muted-foreground"
                />
                <span className="text-xs font-semibold text-foreground">
                  Adaptive Overlay
                </span>
              </div>
            </div>

            <EditProfile />
          </div>

          {/* ByInput Input Capability card */}
          <ResponsiveProvider
            inputCapability={
              inputOverride === "auto" ? undefined : inputOverride
            }
          >
            <HeroByInputCard
              inputOverride={inputOverride}
              onInputOverrideChange={setInputOverride}
            />
          </ResponsiveProvider>
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-border bg-background p-3.5">
          <span className="text-xs font-semibold text-foreground">
            Resolution Cascade
          </span>
          <div className="grid gap-1.5 font-mono text-[11px]">
            <p className="font-sans text-sm leading-relaxed">
              Use the width controls above to try a Drawer, Sheet or Dialog.
              Change the pointer separately to try a Popover or Tooltip.
            </p>
            <div className="flex items-center justify-between rounded-md bg-muted/60 px-2.5 py-1.5">
              <span className="text-foreground/75">Input Capability</span>
              <strong className="text-foreground">
                {effectiveInputCapability === "coarse"
                  ? "Coarse Touch · Popover"
                  : "Fine Pointer · Tooltip"}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
