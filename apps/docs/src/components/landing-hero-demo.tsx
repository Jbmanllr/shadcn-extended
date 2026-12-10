import { cn } from "cn"
import {
  InfoIcon,
  LayersIcon,
  MonitorIcon,
  MousePointerIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react"
import { useId, useState, useSyncExternalStore } from "react"

import {
  AdaptiveDialog,
  AdaptiveDialogBody,
  AdaptiveDialogClose,
  AdaptiveDialogContent,
  AdaptiveDialogDescription,
  AdaptiveDialogFooter,
  AdaptiveDialogHeader,
  AdaptiveDialogTitle,
  AdaptiveDialogTrigger,
} from "@/components/ui/adaptive-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  HybridTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"
import { Input } from "@/components/ui/input"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { sheetSurface } from "@/components/ui/sheet-surface"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  useCompiledBreakpointValue,
  useResponsiveSurface,
} from "@/hooks/use-responsive-surface"
import {
  type Breakpoint,
  compileBreakpointCascade,
} from "@/lib/responsive-engine"

import { formatPreviewTelemetry } from "../lib/preview-protocol"
import {
  getActiveStyleSnapshot,
  getServerStyleSnapshot,
  handleRovingRadioKeyDown,
  normalizeStyleName,
  prefetchStyle,
  setStylePreference,
  STYLE_NAMES,
  STYLE_PRESETS,
  type StyleName,
  subscribeStylePreference,
} from "../lib/style-preference"
import { LAZY_STYLE_STYLESHEET_URLS } from "../lib/style-stylesheets"

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "dialog",
} as const

const HERO_DRAWER_PROPS = {
  showSwipeHandle: true,
} as const

const BREAKPOINT_TIERS: readonly Breakpoint[] = [
  "base",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
]

const BREAKPOINT_TABLE = compileBreakpointCascade<Breakpoint>({
  allTiers: BREAKPOINT_TIERS,
  fallbackValue: "base",
  getExplicitValue: (tier) => tier as Breakpoint,
  getValueKey: (value) => value,
})

type HeroInputOverride = "auto" | "fine" | "coarse"

function subscribeDocumentStyle(listener: () => void): () => void {
  const unsubStore = subscribeStylePreference(listener)
  if (
    typeof document === "undefined" ||
    typeof MutationObserver === "undefined"
  ) {
    return unsubStore
  }
  const observer = new MutationObserver(() => {
    listener()
  })
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-style"],
  })
  return () => {
    unsubStore()
    observer.disconnect()
  }
}

function getDocumentStyleSnapshot(): StyleName {
  if (typeof document !== "undefined") {
    const attrStyle = normalizeStyleName(
      document.documentElement.getAttribute("data-style"),
    )
    if (attrStyle) {
      return attrStyle
    }
  }
  return getActiveStyleSnapshot()
}

function BreakpointIcon({ breakpoint }: { readonly breakpoint: string }) {
  if (breakpoint === "base") {
    return <SmartphoneIcon aria-hidden="true" className="size-3.5" />
  }
  if (breakpoint === "sm" || breakpoint === "md") {
    return <TabletIcon aria-hidden="true" className="size-3.5" />
  }
  return <MonitorIcon aria-hidden="true" className="size-3.5" />
}

function HeroHybridTooltipCard({
  inputOverride,
  onInputOverrideChange,
}: {
  readonly inputOverride: HeroInputOverride
  readonly onInputOverrideChange: (next: HeroInputOverride) => void
}) {
  const capability = useInputCapability()
  const isCoarse = capability === "coarse"

  return (
    <HybridTooltipProvider delay={150} closeDelay={0}>
      <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3.5 text-card-foreground shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <MousePointerIcon
              aria-hidden="true"
              className="size-3.5 text-muted-foreground"
            />
            <span className="text-xs font-semibold text-foreground">
              HybridTooltip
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
          <HybridTooltip>
            <HybridTooltipTrigger
              render={
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`${isCoarse ? "Tap info" : "Hover info"}: Resolution Cascade details`}
                  className={cn(isCoarse && "min-h-11 min-w-11")}
                />
              }
            >
              <InfoIcon aria-hidden="true" data-icon="inline-start" />
              <span>{isCoarse ? "Tap info" : "Hover info"}</span>
            </HybridTooltipTrigger>
            <HybridTooltipContent>
              {isCoarse
                ? "Coarse Touch promoted HybridTooltip to a tap-to-toggle Popover."
                : "Fine Pointer keeps HybridTooltip on a lightweight Tooltip."}
            </HybridTooltipContent>
          </HybridTooltip>
        </div>
      </div>
    </HybridTooltipProvider>
  )
}

export function LandingHeroDemo() {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [committedName, setCommittedName] = useState("Jean-Baptiste")
  const [draftName, setDraftName] = useState("Jean-Baptiste")
  const [inputOverride, setInputOverride] = useState<HeroInputOverride>("auto")
  const formId = useId()

  const handleDialogOpenChange = (nextOpen: boolean) => {
    setDraftName(committedName)
    setDialogOpen(nextOpen)
  }

  const breakpoint = useCompiledBreakpointValue(BREAKPOINT_TABLE)
  const resolvedDialog = useResponsiveSurface(THREE_WAY_RESPONSIVE, "dialog")
  const inheritedInputCapability = useInputCapability()

  const effectiveInputCapability =
    inputOverride === "auto" ? inheritedInputCapability : inputOverride

  const activeStyle = useSyncExternalStore(
    subscribeDocumentStyle,
    getDocumentStyleSnapshot,
    getServerStyleSnapshot,
  )

  const dialogEdge = "edge" in resolvedDialog ? resolvedDialog.edge : undefined
  const cascadeBadge = formatPreviewTelemetry({
    breakpoint,
    surface: resolvedDialog.surface,
    edge: dialogEdge,
  })

  const handleSelectStyle = (styleName: StyleName) => {
    void setStylePreference(styleName, {
      persist: false,
      stylesheetUrls: LAZY_STYLE_STYLESHEET_URLS,
    })
  }

  return (
    <div
      data-slot="landing-hero-demo"
      data-surface={resolvedDialog.surface}
      data-edge={dialogEdge}
      className="flex w-full max-w-4xl flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 text-card-foreground shadow-sm sm:p-4"
    >
      {/* Top status bar: Breakpoint cascade + live telemetry badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <BreakpointIcon breakpoint={breakpoint} />
          <span>
            Breakpoint:{" "}
            <strong className="font-mono text-foreground">{breakpoint}</strong>
          </span>
          <span aria-hidden="true" className="hidden text-border sm:inline">
            ·
          </span>
          <div className="hidden flex-wrap items-center gap-1 font-mono text-[10px] sm:flex">
            <span
              className={cn(
                "rounded px-1.5 py-0.5",
                breakpoint === "base"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-foreground/80",
              )}
            >
              base → Drawer
            </span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5",
                breakpoint === "sm" || breakpoint === "md"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-foreground/80",
              )}
            >
              sm → Sheet
            </span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5",
                breakpoint !== "base" &&
                  breakpoint !== "sm" &&
                  breakpoint !== "md"
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-foreground/80",
              )}
            >
              lg → Native Surface
            </span>
          </div>
        </div>

        <span
          aria-live="polite"
          className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
        >
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-emerald-500"
          />
          <span>{cascadeBadge}</span>
        </span>
      </div>

      {/* Main split stage: AdaptiveDialog + HybridTooltip on left, live telemetry + 5-style switcher on right */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.9fr)]">
        <div className="flex flex-col gap-3">
          {/* 3-way AdaptiveDialog card */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-dashed border-border bg-muted/25 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <LayersIcon
                  aria-hidden="true"
                  className="size-3.5 text-muted-foreground"
                />
                <span className="text-xs font-semibold text-foreground">
                  AdaptiveDialog
                </span>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground">
                {resolvedDialog.surface === "dialog"
                  ? "Native Surface"
                  : `${resolvedDialog.surface} (${dialogEdge})`}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-xs text-xs text-muted-foreground">
                Adapts from <strong>Drawer</strong> at <code>base</code> to{" "}
                <strong>Sheet</strong> at <code>sm</code> and{" "}
                <strong>Native Surface</strong> at <code>lg</code>.
              </p>

              <AdaptiveDialog
                open={dialogOpen}
                onOpenChange={handleDialogOpenChange}
                responsive={THREE_WAY_RESPONSIVE}
                sheetSurface={sheetSurface}
                drawerProps={HERO_DRAWER_PROPS}
              >
                <AdaptiveDialogTrigger
                  render={
                    <Button
                      variant="default"
                      size="sm"
                      className="active:scale-[0.97] motion-reduce:active:transform-none"
                    />
                  }
                >
                  Open {resolvedDialog.surface}
                </AdaptiveDialogTrigger>
                <AdaptiveDialogContent>
                  <AdaptiveDialogHeader>
                    <AdaptiveDialogTitle>Edit Profile</AdaptiveDialogTitle>
                    <AdaptiveDialogDescription>
                      Single component tree adapting across base Drawer, sm
                      Sheet, and lg Native Surface dialog.
                    </AdaptiveDialogDescription>
                  </AdaptiveDialogHeader>
                  <AdaptiveDialogBody>
                    <form
                      id={formId}
                      onSubmit={(event) => {
                        event.preventDefault()
                        setCommittedName(draftName)
                        setDialogOpen(false)
                      }}
                    >
                      <FieldGroup>
                        <Field>
                          <FieldLabel htmlFor={`${formId}-name`}>
                            Display name
                          </FieldLabel>
                          <Input
                            id={`${formId}-name`}
                            value={draftName}
                            onChange={(event) =>
                              setDraftName(event.target.value)
                            }
                          />
                        </Field>
                      </FieldGroup>
                    </form>
                  </AdaptiveDialogBody>
                  <AdaptiveDialogFooter>
                    <AdaptiveDialogClose
                      render={<Button variant="outline" />}
                      onClick={() => setDraftName(committedName)}
                    >
                      Cancel
                    </AdaptiveDialogClose>
                    <Button type="submit" form={formId}>
                      Save Changes
                    </Button>
                  </AdaptiveDialogFooter>
                </AdaptiveDialogContent>
              </AdaptiveDialog>
            </div>
          </div>

          {/* HybridTooltip Input Capability card */}
          <ResponsiveProvider
            inputCapability={
              inputOverride === "auto" ? undefined : inputOverride
            }
          >
            <HeroHybridTooltipCard
              inputOverride={inputOverride}
              onInputOverrideChange={setInputOverride}
            />
          </ResponsiveProvider>
        </div>

        {/* Live Resolution Cascade telemetry + inline 5-style switcher */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-background p-3.5">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                Resolution Cascade
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                base-{activeStyle}
              </span>
            </div>
            <div className="grid gap-1.5 font-mono text-[11px]">
              <div className="flex items-center justify-between rounded-md bg-muted/60 px-2.5 py-1.5">
                <span className="text-foreground/75">Dialog Surface</span>
                <strong className="text-foreground">
                  {resolvedDialog.surface === "dialog"
                    ? "Native Surface"
                    : resolvedDialog.surface === "drawer"
                      ? "Drawer"
                      : "Sheet"}
                </strong>
              </div>
              <div className="flex items-center justify-between rounded-md bg-muted/60 px-2.5 py-1.5">
                <span className="text-foreground/75">Edge Direction</span>
                <strong className="text-foreground">
                  {dialogEdge ?? "center"}
                </strong>
              </div>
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

          <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Live Base UI Style</span>
              <span>{STYLE_PRESETS[activeStyle].fontLabel}</span>
            </div>
            <div
              role="radiogroup"
              aria-label="Simulator Base UI style"
              className="grid grid-cols-5 gap-1"
            >
              {STYLE_NAMES.map((styleName, index) => {
                const preset = STYLE_PRESETS[styleName]
                const selected = activeStyle === styleName
                return (
                  <button
                    key={styleName}
                    type="button"
                    role="radio"
                    tabIndex={selected ? 0 : -1}
                    aria-checked={selected}
                    onPointerEnter={() =>
                      prefetchStyle(styleName, LAZY_STYLE_STYLESHEET_URLS)
                    }
                    onFocus={() =>
                      prefetchStyle(styleName, LAZY_STYLE_STYLESHEET_URLS)
                    }
                    onClick={() => handleSelectStyle(styleName)}
                    onKeyDown={(event) =>
                      handleRovingRadioKeyDown(
                        event,
                        STYLE_NAMES,
                        index,
                        handleSelectStyle,
                      )
                    }
                    className={cn(
                      "inline-flex h-7 items-center justify-center rounded-md border px-1.5 text-[11px] font-medium transition-[transform,background-color,color,border-color] duration-150 outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:transform-none",
                      selected
                        ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                        : "border-border bg-muted/40 text-foreground/75 hover:bg-accent hover:text-foreground",
                    )}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
