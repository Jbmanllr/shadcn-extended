"use client"

import { useMemo, useState } from "react"
import { cn } from "cn"
import {
  ArrowLeftIcon,
  InfoIcon,
  LayersIcon,
  MonitorIcon,
  MousePointerIcon,
  RotateCcwIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useInputCapability } from "@/hooks/use-input-capability"
import {
  useCompiledBreakpointValue,
  useResponsiveSurface,
} from "@/hooks/use-responsive-surface"
import {
  responsiveBreakpoints,
  type Breakpoint,
  type DefaultResponsiveInput,
  type DefaultResponsiveSurfaceSpec,
  type InputCapability,
} from "@/lib/responsive-config"
import {
  compileBreakpointCascade,
  compileResponsiveTable,
  type CompiledResponsiveTable,
  type EdgeDirection,
} from "@/lib/responsive-engine"

import { OptionGroup, type OptionGroupItem } from "./option-group"

export type CascadeSurfaceChoice = "inherit" | "drawer" | "sheet" | "native"
export type CascadeEdgeChoice = "default" | EdgeDirection
export type CascadeInputOverride = "auto" | InputCapability
export type CascadeNativeTarget = "dialog" | "popover" | "alert-dialog"

export interface CascadeTierRule {
  readonly surface: CascadeSurfaceChoice
  readonly edge: CascadeEdgeChoice
}

export interface CascadeWorkbenchConfig {
  readonly tiers: Readonly<Record<Breakpoint, CascadeTierRule>>
  readonly defaultDrawerEdge: EdgeDirection
  readonly defaultSheetEdge: EdgeDirection
  readonly inputCapability: CascadeInputOverride
  readonly nativeTarget: CascadeNativeTarget
}

export interface CascadePresetSpec {
  readonly id: string
  readonly label: string
  readonly description: string
  readonly config: CascadeWorkbenchConfig
}

const BREAKPOINT_TIERS: readonly Breakpoint[] = [
  "base",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
]

const BREAKPOINT_WIDTH_LABELS: Readonly<Record<Breakpoint, string>> = {
  base: "0px+",
  sm: "640px (40rem)",
  md: "768px (48rem)",
  lg: "1024px (64rem)",
  xl: "1280px (80rem)",
  "2xl": "1536px (96rem)",
}

const BREAKPOINT_IDENTITY_TABLE = compileBreakpointCascade<Breakpoint>({
  allTiers: BREAKPOINT_TIERS,
  fallbackValue: "base",
  getExplicitValue: (tier) => tier as Breakpoint,
  getValueKey: (value) => value,
})

const INHERIT_TIER: CascadeTierRule = { surface: "inherit", edge: "default" }

function createTierMap(
  overrides: Partial<Record<Breakpoint, Partial<CascadeTierRule>>>,
): Readonly<Record<Breakpoint, CascadeTierRule>> {
  return {
    base: { ...INHERIT_TIER, ...overrides.base },
    sm: { ...INHERIT_TIER, ...overrides.sm },
    md: { ...INHERIT_TIER, ...overrides.md },
    lg: { ...INHERIT_TIER, ...overrides.lg },
    xl: { ...INHERIT_TIER, ...overrides.xl },
    "2xl": { ...INHERIT_TIER, ...overrides["2xl"] },
  }
}

export const INITIAL_CASCADE_CONFIG: CascadeWorkbenchConfig = {
  tiers: createTierMap({
    md: { surface: "native" },
  }),
  defaultDrawerEdge: "bottom",
  defaultSheetEdge: "right",
  inputCapability: "auto",
  nativeTarget: "dialog",
}

export const CASCADE_PRESETS: readonly CascadePresetSpec[] = [
  {
    id: "default",
    label: "Default (md, bottom / right)",
    description:
      "Default Breakpoint md with bottom Drawer and right Sheet Edge Directions.",
    config: INITIAL_CASCADE_CONFIG,
  },
  {
    id: "top-left",
    label: "Top Drawer / Left Sheet",
    description:
      "Overrides default Edge Directions to top for Drawer and left for Sheet.",
    config: {
      tiers: createTierMap({
        md: { surface: "native" },
      }),
      defaultDrawerEdge: "top",
      defaultSheetEdge: "left",
      inputCapability: "auto",
      nativeTarget: "dialog",
    },
  },
  {
    id: "drawer-only",
    label: "Always Drawer",
    description:
      "Forces the Default Fallback Surface (Drawer) across all Breakpoints for inherited defaults.",
    config: {
      tiers: createTierMap({
        base: { surface: "drawer" },
      }),
      defaultDrawerEdge: "bottom",
      defaultSheetEdge: "right",
      inputCapability: "auto",
      nativeTarget: "dialog",
    },
  },
  {
    id: "three-way",
    label: "3-Way Cascade",
    description:
      "Adapts from base Drawer to sm Sheet (using Sheet defaultEdge) and lg Native Surface.",
    config: {
      tiers: createTierMap({
        base: { surface: "drawer" },
        sm: { surface: "sheet" },
        lg: { surface: "native" },
      }),
      defaultDrawerEdge: "bottom",
      defaultSheetEdge: "right",
      inputCapability: "auto",
      nativeTarget: "dialog",
    },
  },
  {
    id: "coarse",
    label: "Coarse Pointer",
    description:
      "Overrides Input Capability to coarse touch pointer via ResponsiveProvider.",
    config: {
      tiers: createTierMap({
        md: { surface: "native" },
      }),
      defaultDrawerEdge: "bottom",
      defaultSheetEdge: "right",
      inputCapability: "coarse",
      nativeTarget: "dialog",
    },
  },
]

const SURFACE_OPTIONS: readonly OptionGroupItem<CascadeSurfaceChoice>[] = [
  { value: "inherit", label: "Inherit" },
  { value: "drawer", label: "Drawer" },
  { value: "sheet", label: "Sheet" },
  { value: "native", label: "Native" },
]

const SURFACE_ITEMS: Readonly<Record<CascadeSurfaceChoice, string>> = {
  inherit: "Inherit",
  drawer: "Drawer",
  sheet: "Sheet",
  native: "Native Surface",
}

const EDGE_OPTIONS: readonly OptionGroupItem<EdgeDirection>[] = [
  { value: "bottom", label: "bottom" },
  { value: "top", label: "top" },
  { value: "left", label: "left" },
  { value: "right", label: "right" },
]

const TIER_EDGE_ITEMS: Readonly<Record<CascadeEdgeChoice, string>> = {
  default: "Surface default",
  bottom: "bottom",
  top: "top",
  left: "left",
  right: "right",
}

const TIER_EDGE_KEYS: readonly CascadeEdgeChoice[] = [
  "default",
  "bottom",
  "top",
  "left",
  "right",
]

const INPUT_OPTIONS: readonly OptionGroupItem<CascadeInputOverride>[] = [
  { value: "auto", label: "Auto" },
  { value: "fine", label: "Fine Pointer" },
  { value: "coarse", label: "Coarse Touch" },
]

const NATIVE_TARGET_OPTIONS: readonly OptionGroupItem<CascadeNativeTarget>[] = [
  { value: "dialog", label: "Dialog" },
  { value: "popover", label: "Popover" },
  { value: "alert-dialog", label: "AlertDialog" },
]

function isCascadeSurfaceChoice(value: string): value is CascadeSurfaceChoice {
  return (
    value === "inherit" ||
    value === "drawer" ||
    value === "sheet" ||
    value === "native"
  )
}

function isCascadeEdgeChoice(value: string): value is CascadeEdgeChoice {
  return (
    value === "default" ||
    value === "bottom" ||
    value === "top" ||
    value === "left" ||
    value === "right"
  )
}

function areCascadeConfigsEqual(
  a: CascadeWorkbenchConfig,
  b: CascadeWorkbenchConfig,
): boolean {
  if (
    a.defaultDrawerEdge !== b.defaultDrawerEdge ||
    a.defaultSheetEdge !== b.defaultSheetEdge ||
    a.inputCapability !== b.inputCapability ||
    a.nativeTarget !== b.nativeTarget
  ) {
    return false
  }
  return BREAKPOINT_TIERS.every(
    (tier) =>
      a.tiers[tier].surface === b.tiers[tier].surface &&
      a.tiers[tier].edge === b.tiers[tier].edge,
  )
}

export function buildDefaultResponsiveInput(
  config: CascadeWorkbenchConfig,
): DefaultResponsiveInput<Breakpoint> {
  const map: Partial<Record<Breakpoint, DefaultResponsiveSurfaceSpec>> = {}

  for (const tier of BREAKPOINT_TIERS) {
    const rule = config.tiers[tier]
    if (rule.surface === "inherit") {
      continue
    }
    if (rule.surface === "native") {
      map[tier] = "native"
      continue
    }
    map[tier] =
      rule.edge !== "default" ? `${rule.surface}-${rule.edge}` : rule.surface
  }

  return map
}

const JS_IDENTIFIER_KEY_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/

function formatJsxObjectLiteral(
  record: Readonly<Record<string, string | undefined>>,
): string {
  const pairs: string[] = []
  for (const [key, value] of Object.entries(record)) {
    if (value === undefined) {
      continue
    }
    const formattedKey = JS_IDENTIFIER_KEY_PATTERN.test(key)
      ? key
      : JSON.stringify(key)
    pairs.push(`${formattedKey}: ${JSON.stringify(value)}`)
  }
  if (pairs.length === 0) {
    return "{}"
  }
  return `{ ${pairs.join(", ")} }`
}

export interface FormatResponsiveProviderSnippetOptions {
  readonly defaultResponsive: DefaultResponsiveInput<Breakpoint>
  readonly defaultEdge: {
    readonly drawer: EdgeDirection
    readonly sheet: EdgeDirection
  }
  readonly inputCapability: CascadeInputOverride
}

export function formatResponsiveProviderSnippet({
  defaultResponsive,
  defaultEdge,
  inputCapability,
}: FormatResponsiveProviderSnippetOptions): string {
  const defaultResponsiveProp =
    typeof defaultResponsive === "string"
      ? `defaultResponsive=${JSON.stringify(defaultResponsive)}`
      : `defaultResponsive={${formatJsxObjectLiteral(defaultResponsive)}}`
  const propsLines: string[] = [
    defaultResponsiveProp,
    `defaultEdge={${formatJsxObjectLiteral(defaultEdge)}}`,
  ]
  if (inputCapability !== "auto") {
    propsLines.push(`inputCapability="${inputCapability}"`)
  }
  return `<ResponsiveProvider\n  ${propsLines.join("\n  ")}\n/>`
}

export interface CascadeCompiledInspection {
  readonly defaultResponsive: DefaultResponsiveInput<Breakpoint>
  readonly defaultEdge: {
    readonly drawer: EdgeDirection
    readonly sheet: EdgeDirection
  }
  readonly compiled: CompiledResponsiveTable<
    CascadeNativeTarget | "drawer" | "sheet",
    typeof responsiveBreakpoints
  >
  readonly origins: Readonly<
    Record<Breakpoint, "explicit" | "cascade" | "fallback">
  >
}

export function compileCascadeInspection(
  config: CascadeWorkbenchConfig,
): CascadeCompiledInspection {
  const defaultResponsive = buildDefaultResponsiveInput(config)
  const defaultEdge = {
    drawer: config.defaultDrawerEdge,
    sheet: config.defaultSheetEdge,
  }
  const compiled = compileResponsiveTable<
    CascadeNativeTarget,
    typeof responsiveBreakpoints
  >(undefined, config.nativeTarget, {
    breakpoints: responsiveBreakpoints,
    defaultEdge,
    defaultResponsive,
  })

  const origins = {} as Record<Breakpoint, "explicit" | "cascade" | "fallback">
  let hasConfiguredLowerTier = false
  for (const tier of BREAKPOINT_TIERS) {
    if (config.tiers[tier].surface !== "inherit") {
      origins[tier] = "explicit"
      hasConfiguredLowerTier = true
    } else if (hasConfiguredLowerTier) {
      origins[tier] = "cascade"
    } else {
      origins[tier] = "fallback"
    }
  }

  return {
    defaultResponsive,
    defaultEdge,
    compiled,
    origins,
  }
}

function formatSurfaceLabel(surface: string): string {
  if (surface === "drawer") {
    return "Drawer"
  }
  if (surface === "sheet") {
    return "Sheet"
  }
  return `Native Surface (${surface})`
}

function BreakpointIcon({ breakpoint }: { readonly breakpoint: Breakpoint }) {
  if (breakpoint === "base") {
    return <SmartphoneIcon aria-hidden="true" className="size-3.5" />
  }
  if (breakpoint === "sm" || breakpoint === "md") {
    return <TabletIcon aria-hidden="true" className="size-3.5" />
  }
  return <MonitorIcon aria-hidden="true" className="size-3.5" />
}

function InheritedStockOverlayProbe({
  nativeSurface,
  buttonLabel,
  buttonVariant,
  title,
  description,
  body,
  closeLabel = "Close",
}: {
  readonly nativeSurface: "dialog" | "sheet" | "popover"
  readonly buttonLabel: string
  readonly buttonVariant: "default" | "outline" | "secondary"
  readonly title: string
  readonly description: string
  readonly body: string
  readonly closeLabel?: string
}) {
  const overlay = useAdaptiveOverlay({ nativeSurface })

  if (overlay.surface === "drawer") {
    return (
      <Drawer
        {...overlay.root}
        swipeDirection={overlay.drawerSwipeDirection}
        showSwipeHandle
      >
        <DrawerTrigger
          {...overlay.trigger}
          render={<Button type="button" size="sm" variant={buttonVariant} />}
        >
          {buttonLabel}
        </DrawerTrigger>
        <DrawerContent
          {...overlay.content}
          data-surface="drawer"
          data-edge={overlay.edge}
        >
          <DrawerHeader>
            <DrawerTitle>{title}</DrawerTitle>
            <DrawerDescription>{description}</DrawerDescription>
          </DrawerHeader>
          <p className="p-4 text-sm text-muted-foreground">{body}</p>
          <DrawerFooter>
            <DrawerClose render={<Button type="button" variant="outline" />}>
              {closeLabel}
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    )
  }

  if (overlay.surface === "sheet") {
    return (
      <Sheet {...overlay.root}>
        <SheetTrigger
          {...overlay.trigger}
          render={<Button type="button" size="sm" variant={buttonVariant} />}
        >
          {buttonLabel}
        </SheetTrigger>
        <SheetContent
          {...overlay.content}
          side={overlay.edge ?? "right"}
          data-surface="sheet"
          data-edge={overlay.edge ?? "right"}
        >
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <p className="px-4 text-sm text-muted-foreground">{body}</p>
          <SheetFooter>
            <SheetClose render={<Button type="button" variant="outline" />}>
              {closeLabel}
            </SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    )
  }

  if (overlay.surface === "popover") {
    return (
      <Popover {...overlay.root}>
        <PopoverTrigger
          {...overlay.trigger}
          render={<Button type="button" size="sm" variant={buttonVariant} />}
        >
          {buttonLabel}
        </PopoverTrigger>
        <PopoverContent {...overlay.content} data-surface="popover">
          <PopoverHeader>
            <PopoverTitle>{title}</PopoverTitle>
            <PopoverDescription>{description}</PopoverDescription>
          </PopoverHeader>
          <p className="text-xs text-muted-foreground">{body}</p>
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={overlay.close}
            >
              {closeLabel}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    )
  }

  return (
    <Dialog {...overlay.root}>
      <DialogTrigger
        {...overlay.trigger}
        render={<Button type="button" size="sm" variant={buttonVariant} />}
      >
        {buttonLabel}
      </DialogTrigger>
      <DialogContent {...overlay.content} data-surface="dialog">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{body}</p>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>
            {closeLabel}
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CascadeLiveProbes({
  activeBreakpoint,
  nativeTarget,
}: {
  readonly activeBreakpoint: Breakpoint
  readonly nativeTarget: CascadeNativeTarget
}) {
  const inheritedSurface = useResponsiveSurface(undefined, nativeTarget)
  const dialogSurface = useResponsiveSurface(undefined, "dialog")
  const inputCapability = useInputCapability()
  const isCoarse = inputCapability === "coarse"

  const resolvedEdge =
    "edge" in inheritedSurface ? inheritedSurface.edge : undefined
  const dialogEdge = "edge" in dialogSurface ? dialogSurface.edge : undefined

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
        <span className="text-muted-foreground">Live Hook Readout:</span>
        <Badge variant="outline" data-testid="cascade-live-breakpoint">
          Breakpoint: {activeBreakpoint}
        </Badge>
        <Badge variant="secondary" data-testid="cascade-live-surface">
          Surface: {formatSurfaceLabel(inheritedSurface.surface)}
          {resolvedEdge !== undefined ? ` (${resolvedEdge})` : ""}
        </Badge>
        <Badge variant="outline" data-testid="cascade-live-input">
          Input Capability: {inputCapability}
        </Badge>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <LayersIcon aria-hidden="true" className="size-4" />
                Inherited Overlay Probes
              </h3>
            </CardTitle>
            <CardDescription>
              Stock overlays wired with <code>useAdaptiveOverlay()</code>{" "}
              inherit the active Provider cascade directly.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-center gap-2">
              <InheritedStockOverlayProbe
                nativeSurface="dialog"
                buttonLabel="Open Dialog Probe"
                buttonVariant="default"
                title="Inherited Dialog Probe"
                description={`Resolved to ${formatSurfaceLabel(dialogSurface.surface)}${dialogEdge !== undefined ? ` along the ${dialogEdge} edge` : ""} at Breakpoint ${activeBreakpoint}.`}
                body="This stock overlay reads defaultResponsive and defaultEdge from the nearest ResponsiveProvider."
              />

              <InheritedStockOverlayProbe
                nativeSurface="sheet"
                buttonLabel="Open Sheet Probe"
                buttonVariant="outline"
                title="Inherited Sheet Probe"
                description="Adapts between Drawer and Sheet using the configured defaultEdge pair."
                body="Switching Surface resets to that Surface's own defaultEdge unless an explicit edge is set."
                closeLabel="Done"
              />

              <InheritedStockOverlayProbe
                nativeSurface="popover"
                buttonLabel="Open Popover Probe"
                buttonVariant="secondary"
                title="Inherited Popover Probe"
                description="Follows the same Breakpoint cascade table."
                body="Native Surface renders an anchored Popover; adapted tiers render Drawer or Sheet."
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <MousePointerIcon aria-hidden="true" className="size-4" />
                ByInput (Input Capability)
              </h3>
            </CardTitle>
            <CardDescription>
              Evaluates <strong>Input Capability</strong> independently of{" "}
              <strong>Breakpoint</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TooltipProvider delay={150} closeDelay={0}>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
                <div className="flex flex-col gap-1">
                  <div className="text-xs font-medium text-foreground">
                    Active mode:{" "}
                    {isCoarse
                      ? "Coarse Touch (Tap Popover)"
                      : "Fine Pointer (Hover Tooltip)"}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {isCoarse
                      ? "Tap the button to toggle a touch-safe Popover."
                      : "Hover or focus the button to show a Tooltip."}
                  </p>
                </div>
                <ByInput
                  fine={
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <Button type="button" size="sm" variant="outline" />
                        }
                      >
                        <InfoIcon aria-hidden="true" data-icon="inline-start" />
                        Hover infotip
                      </TooltipTrigger>
                      <TooltipContent>
                        Fine Input Capability keeps ByInput on a lightweight
                        Tooltip.
                      </TooltipContent>
                    </Tooltip>
                  }
                  coarse={
                    <Popover>
                      <PopoverTrigger
                        render={
                          <Button type="button" size="sm" variant="outline" />
                        }
                      >
                        <InfoIcon aria-hidden="true" data-icon="inline-start" />
                        Tap infotip
                      </PopoverTrigger>
                      <PopoverContent>
                        Coarse Input Capability switched ByInput to a Popover.
                      </PopoverContent>
                    </Popover>
                  }
                />
              </div>
            </TooltipProvider>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export interface ResolutionCascadePlaygroundProps {
  readonly onBackToShowcase?: () => void
  readonly backLabel?: string
  readonly asMain?: boolean
}

export function ResolutionCascadePlayground({
  onBackToShowcase,
  backLabel = "Back to Showcase",
  asMain = true,
}: ResolutionCascadePlaygroundProps) {
  const [config, setConfig] = useState<CascadeWorkbenchConfig>(
    INITIAL_CASCADE_CONFIG,
  )
  const activeBreakpoint = useCompiledBreakpointValue(BREAKPOINT_IDENTITY_TABLE)
  const liveInputCapability = useInputCapability()

  const activePreset = useMemo(
    () =>
      CASCADE_PRESETS.find((preset) =>
        areCascadeConfigsEqual(preset.config, config),
      ) ?? null,
    [config],
  )

  const inspection = useMemo(() => compileCascadeInspection(config), [config])

  const effectiveInputCapability: InputCapability =
    config.inputCapability === "auto"
      ? liveInputCapability
      : config.inputCapability

  const handleUpdateTier = (
    tier: Breakpoint,
    patch: Partial<CascadeTierRule>,
  ) => {
    setConfig((prev) => {
      const prevRule = prev.tiers[tier]
      const nextRule: CascadeTierRule = {
        ...prevRule,
        ...patch,
      }
      if (nextRule.surface === "inherit" || nextRule.surface === "native") {
        return {
          ...prev,
          tiers: {
            ...prev.tiers,
            [tier]: { surface: nextRule.surface, edge: "default" },
          },
        }
      }
      return {
        ...prev,
        tiers: {
          ...prev.tiers,
          [tier]: nextRule,
        },
      }
    })
  }

  const serializedProviderSnippet = useMemo(
    () =>
      formatResponsiveProviderSnippet({
        defaultResponsive: inspection.defaultResponsive,
        defaultEdge: inspection.defaultEdge,
        inputCapability: config.inputCapability,
      }),
    [
      config.inputCapability,
      inspection.defaultEdge,
      inspection.defaultResponsive,
    ],
  )

  const headerContent = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {onBackToShowcase ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onBackToShowcase}
          >
            <ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
            {backLabel}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" data-testid="cascade-viewport-breakpoint">
            <BreakpointIcon breakpoint={activeBreakpoint} />
            Breakpoint: {activeBreakpoint}
          </Badge>
          <Badge variant="outline" data-testid="cascade-effective-input">
            Input Capability: {effectiveInputCapability}
          </Badge>
          <Badge variant="secondary">Default Fallback Surface: Drawer</Badge>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Resolution Cascade Workbench
        </h1>
        <p className="text-sm text-muted-foreground">
          Configure per-<strong>Breakpoint</strong> maps,{" "}
          <strong>Edge Direction</strong> defaults, and{" "}
          <strong>Input Capability</strong> overrides to inspect the compiled
          mobile-first <strong>Resolution Cascade</strong> output and test live{" "}
          <strong>Native Surface</strong>, <strong>Drawer</strong>, and{" "}
          <strong>Sheet</strong> probes.
        </p>
      </div>
    </>
  )

  const bodyContent = (
    <>
      <section
        aria-label="Resolution Cascade Workbench — Configuration"
        className="flex flex-col gap-4"
      >
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>
                  <h2>ResponsiveProvider Presets &amp; Defaults</h2>
                </CardTitle>
                <CardDescription>
                  {activePreset
                    ? activePreset.description
                    : "Custom Resolution Cascade configuration."}
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setConfig(INITIAL_CASCADE_CONFIG)}
              >
                <RotateCcwIcon aria-hidden="true" data-icon="inline-start" />
                Reset
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4">
              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Cascade presets"
              >
                {CASCADE_PRESETS.map((preset) => {
                  const isActive = activePreset?.id === preset.id
                  return (
                    <Button
                      key={preset.id}
                      type="button"
                      size="sm"
                      variant={isActive ? "default" : "outline"}
                      aria-pressed={isActive}
                      onClick={() => setConfig(preset.config)}
                    >
                      {preset.label}
                    </Button>
                  )
                })}
              </div>

              <Separator />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Default Drawer Edge
                  </span>
                  <OptionGroup
                    ariaLabel="Default Drawer Edge Direction"
                    value={config.defaultDrawerEdge}
                    options={EDGE_OPTIONS}
                    wrap
                    onValueChange={(defaultDrawerEdge) =>
                      setConfig((prev) => ({ ...prev, defaultDrawerEdge }))
                    }
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Default Sheet Edge
                  </span>
                  <OptionGroup
                    ariaLabel="Default Sheet Edge Direction"
                    value={config.defaultSheetEdge}
                    options={EDGE_OPTIONS}
                    wrap
                    onValueChange={(defaultSheetEdge) =>
                      setConfig((prev) => ({ ...prev, defaultSheetEdge }))
                    }
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Input Capability
                  </span>
                  <OptionGroup
                    ariaLabel="Input Capability override"
                    value={config.inputCapability}
                    options={INPUT_OPTIONS}
                    wrap
                    onValueChange={(inputCapability) =>
                      setConfig((prev) => ({ ...prev, inputCapability }))
                    }
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Native Surface Target
                  </span>
                  <OptionGroup
                    ariaLabel="Native Surface target"
                    value={config.nativeTarget}
                    options={NATIVE_TARGET_OPTIONS}
                    wrap
                    onValueChange={(nativeTarget) =>
                      setConfig((prev) => ({ ...prev, nativeTarget }))
                    }
                  />
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Per-Breakpoint Cascade Matrix</h2>
            </CardTitle>
            <CardDescription>
              Unspecified tiers inherit from the nearest lower configured tier,
              falling back to the <strong>Default Fallback Surface</strong> (
              <strong>Drawer</strong>) below the lowest configured tier.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-2">
              {BREAKPOINT_TIERS.map((tier) => {
                const rule = config.tiers[tier]
                const isCurrent = activeBreakpoint === tier
                const resolved = inspection.compiled.table[tier]
                const origin = inspection.origins[tier]
                const isTransition =
                  tier !== "base" &&
                  inspection.compiled.transitions.includes(tier)
                const resolvedEdge =
                  "edge" in resolved ? resolved.edge : undefined
                const canCustomizeEdge =
                  rule.surface === "drawer" || rule.surface === "sheet"

                return (
                  <div
                    key={tier}
                    data-breakpoint-row={tier}
                    className={cn(
                      "grid grid-cols-1 items-center gap-3 rounded-lg border p-3 md:grid-cols-[9rem_1fr_9rem_1fr]",
                      isCurrent
                        ? "border-primary bg-muted/60"
                        : "border-border bg-card",
                    )}
                  >
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-sm font-semibold text-foreground">
                          {tier}
                        </span>
                        {isCurrent ? (
                          <Badge variant="default">Active</Badge>
                        ) : null}
                      </div>
                      <span className="font-mono text-xs text-muted-foreground">
                        {BREAKPOINT_WIDTH_LABELS[tier]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        value={rule.surface}
                        items={SURFACE_ITEMS}
                        onValueChange={(next) => {
                          if (next && isCascadeSurfaceChoice(next)) {
                            handleUpdateTier(tier, { surface: next })
                          }
                        }}
                      >
                        <SelectTrigger
                          size="sm"
                          aria-label={`${tier} Surface`}
                          className="w-40"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {SURFACE_OPTIONS.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>

                    <div>
                      <Select
                        value={rule.edge}
                        items={TIER_EDGE_ITEMS}
                        disabled={!canCustomizeEdge}
                        onValueChange={(next) => {
                          if (next && isCascadeEdgeChoice(next)) {
                            handleUpdateTier(tier, { edge: next })
                          }
                        }}
                      >
                        <SelectTrigger
                          size="sm"
                          aria-label={`${tier} Edge Direction`}
                          className="w-full"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            {TIER_EDGE_KEYS.map((edgeKey) => (
                              <SelectItem key={edgeKey} value={edgeKey}>
                                {TIER_EDGE_ITEMS[edgeKey]}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <Badge
                        variant={
                          origin === "explicit" ? "secondary" : "outline"
                        }
                      >
                        {origin === "explicit"
                          ? "Explicit"
                          : origin === "cascade"
                            ? "Cascaded"
                            : "Fallback"}
                      </Badge>
                      {isTransition ? (
                        <Badge variant="outline">Transition</Badge>
                      ) : null}
                      <Badge
                        variant="outline"
                        data-testid={`cascade-resolved-${tier}`}
                      >
                        {formatSurfaceLabel(resolved.surface)}
                        {resolvedEdge !== undefined ? ` (${resolvedEdge})` : ""}
                      </Badge>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </section>

      <Separator />

      <section
        aria-label="Resolution Cascade Workbench — Compiled Output & Probes"
        className="flex flex-col gap-4"
      >
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Compiled Resolution Output</h2>
            </CardTitle>
            <CardDescription>
              Direct output of <code>compileResponsiveTable()</code> alongside
              the serialized <code>ResponsiveProvider</code> configuration.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>ResponsiveProvider Props</span>
                  <span className="font-mono">
                    transitions:{" "}
                    {inspection.compiled.transitions.length > 0
                      ? inspection.compiled.transitions.join(", ")
                      : "none"}
                  </span>
                </div>
                <pre className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs text-foreground">
                  <code>{serializedProviderSnippet}</code>
                </pre>
              </div>

              <div className="flex flex-col gap-2">
                <div className="text-xs text-muted-foreground">
                  Compiled Breakpoint Table
                </div>
                <pre
                  data-testid="cascade-compiled-table-json"
                  className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-xs text-foreground"
                >
                  <code>{JSON.stringify(inspection.compiled, null, 2)}</code>
                </pre>
              </div>
            </div>
          </CardContent>
        </Card>

        <ResponsiveProvider
          defaultResponsive={inspection.defaultResponsive}
          defaultEdge={inspection.defaultEdge}
          inputCapability={
            config.inputCapability === "auto"
              ? undefined
              : config.inputCapability
          }
        >
          <CascadeLiveProbes
            activeBreakpoint={activeBreakpoint}
            nativeTarget={config.nativeTarget}
          />
        </ResponsiveProvider>
      </section>
    </>
  )

  return (
    <div
      data-testid="resolution-cascade-playground-root"
      className="min-h-dvh bg-background text-foreground"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 sm:p-6">
        {asMain ? (
          <header className="flex flex-col gap-3">{headerContent}</header>
        ) : (
          <div className="flex flex-col gap-3">{headerContent}</div>
        )}

        {asMain ? (
          <main
            aria-label="Resolution Cascade Workbench"
            className="flex flex-col gap-6"
          >
            {bodyContent}
          </main>
        ) : (
          <div className="flex flex-col gap-6">{bodyContent}</div>
        )}
      </div>
    </div>
  )
}
