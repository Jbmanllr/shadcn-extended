import { responsiveBreakpoints, type Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"

export const BUILDER_BREAKPOINTS = [
  "base",
  "sm",
  "md",
  "lg",
  "xl",
  "2xl",
] as const satisfies readonly Breakpoint[]

export const BREAKPOINT_MIN_WIDTH_PX: Readonly<Record<Breakpoint, number>> =
  Object.freeze({
    base: 0,
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1280,
    "2xl": 1536,
  })

export const BREAKPOINT_PREVIEW_WIDTH_PX: Readonly<Record<Breakpoint, number>> =
  Object.freeze({
    base: 390,
    sm: 660,
    md: 820,
    lg: 1060,
    xl: 1320,
    "2xl": 1560,
  })

export type BuilderComponentCategory =
  "overlay" | "selection" | "layout" | "special"

export type BuilderComponentId =
  | "drawer"
  | "sheet"
  | "dialog"
  | "popover"
  | "hover-card"
  | "alert-dialog"
  | "alert-drawer"
  | "accordion"
  | "tabs"
  | "card-list"
  | "data-table"
  | "split-workbench"
  | "inline-panel"
  | "command-panel"
  | "none"

export type BuilderPopoverAlign = "start" | "center" | "end"
export type BuilderTabsOrientation = "horizontal" | "vertical"

export interface BuilderSlotAssignment {
  readonly component: BuilderComponentId
  readonly edge?: EdgeDirection | undefined
  readonly align?: BuilderPopoverAlign | undefined
  readonly showSwipeHandle?: boolean | undefined
  readonly showCloseButton?: boolean | undefined
  readonly showFooterClose?: boolean | undefined
  readonly orientation?: BuilderTabsOrientation | undefined
}

export type BuilderTierEntry = BuilderSlotAssignment | null

export interface AdaptiveBuilderConfig {
  readonly tiers: Readonly<Record<Breakpoint, BuilderTierEntry>>
  readonly includeOverlaySync: boolean
  readonly includeDrilldown?: boolean | undefined
}

export interface BuilderComponentMeta {
  readonly id: BuilderComponentId
  readonly label: string
  readonly shortLabel: string
  readonly category: BuilderComponentCategory
  readonly description: string
  readonly supportsEdge: boolean
  readonly defaultEdge?: EdgeDirection | undefined
  readonly supportsAlign?: boolean | undefined
  readonly supportsSwipeHandle?: boolean | undefined
  readonly supportsCloseButton?: boolean | undefined
  readonly defaultShowCloseButton?: boolean | undefined
  readonly supportsFooterClose?: boolean | undefined
  readonly supportsOrientation?: boolean | undefined
  readonly installPackages: readonly string[]
}

export const BUILDER_COMPONENT_CATALOG: readonly BuilderComponentMeta[] = [
  {
    id: "drawer",
    label: "Drawer",
    shortLabel: "Drawer",
    category: "overlay",
    description: "Swipeable stock shadcn Drawer anchored to any viewport edge.",
    supportsEdge: true,
    defaultEdge: "bottom",
    supportsSwipeHandle: true,
    supportsCloseButton: true,
    defaultShowCloseButton: false,
    supportsFooterClose: true,
    installPackages: ["drawer", "button"],
  },
  {
    id: "sheet",
    label: "Sheet",
    shortLabel: "Sheet",
    category: "overlay",
    description: "Side or edge panel using stock shadcn Sheet.",
    supportsEdge: true,
    defaultEdge: "right",
    supportsCloseButton: true,
    supportsFooterClose: true,
    installPackages: ["sheet", "button"],
  },
  {
    id: "dialog",
    label: "Dialog",
    shortLabel: "Dialog",
    category: "overlay",
    description: "Centered stock shadcn modal Dialog.",
    supportsEdge: false,
    supportsCloseButton: true,
    supportsFooterClose: true,
    installPackages: ["dialog", "button"],
  },
  {
    id: "popover",
    label: "Popover",
    shortLabel: "Popover",
    category: "overlay",
    description: "Trigger-anchored stock shadcn Popover with side & align.",
    supportsEdge: true,
    defaultEdge: "bottom",
    supportsAlign: true,
    supportsFooterClose: true,
    installPackages: ["popover", "button"],
  },
  {
    id: "hover-card",
    label: "HoverCard",
    shortLabel: "HoverCard",
    category: "overlay",
    description: "Pointer-hover preview card using stock shadcn HoverCard.",
    supportsEdge: true,
    defaultEdge: "bottom",
    supportsAlign: true,
    installPackages: ["hover-card", "button"],
  },
  {
    id: "alert-dialog",
    label: "AlertDialog",
    shortLabel: "AlertDialog",
    category: "overlay",
    description: "Non-dismissible stock shadcn confirmation modal.",
    supportsEdge: false,
    installPackages: ["alert-dialog", "button"],
  },
  {
    id: "alert-drawer",
    label: "AlertDrawer",
    shortLabel: "AlertDrawer",
    category: "overlay",
    description: "Non-dismissible alert Drawer with Cancel-first focus.",
    supportsEdge: true,
    defaultEdge: "bottom",
    installPackages: ["@systheme/alert-drawer", "button"],
  },
  {
    id: "accordion",
    label: "Accordion",
    shortLabel: "Accordion",
    category: "selection",
    description:
      "Collapsible stock shadcn Accordion synced via selection hook.",
    supportsEdge: false,
    installPackages: ["accordion"],
  },
  {
    id: "tabs",
    label: "Tabs",
    shortLabel: "Tabs",
    category: "selection",
    description: "Stock shadcn Tabs with horizontal or vertical orientation.",
    supportsEdge: false,
    supportsOrientation: true,
    installPackages: ["tabs"],
  },
  {
    id: "card-list",
    label: "Card List",
    shortLabel: "Cards",
    category: "layout",
    description: "Stacked mobile-friendly summary cards (0 B overlay).",
    supportsEdge: false,
    installPackages: ["card", "badge"],
  },
  {
    id: "data-table",
    label: "Data Table",
    shortLabel: "Table",
    category: "layout",
    description: "Dense tabular grid for medium and wide viewports.",
    supportsEdge: false,
    installPackages: ["badge"],
  },
  {
    id: "split-workbench",
    label: "Split Workbench",
    shortLabel: "Split View",
    category: "layout",
    description: "Two-pane master/detail layout for desktop screens.",
    supportsEdge: false,
    installPackages: ["card", "badge"],
  },
  {
    id: "inline-panel",
    label: "Inline Panel",
    shortLabel: "Inline Panel",
    category: "layout",
    description: "Embedded inline settings card with zero overlay chrome.",
    supportsEdge: false,
    installPackages: ["card", "button"],
  },
  {
    id: "command-panel",
    label: "CommandPanel",
    shortLabel: "CommandPanel",
    category: "layout",
    description: "Standalone searchable command list (0 B overlay).",
    supportsEdge: false,
    installPackages: ["@systheme/command-panel"],
  },
  {
    id: "none",
    label: "Hidden (null)",
    shortLabel: "Hidden",
    category: "special",
    description: "Explicitly renders null from this breakpoint upward.",
    supportsEdge: false,
    installPackages: [],
  },
] as const

export const BUILDER_COMPONENT_BY_ID: Readonly<
  Record<BuilderComponentId, BuilderComponentMeta>
> = Object.fromEntries(
  BUILDER_COMPONENT_CATALOG.map((meta) => [meta.id, meta]),
) as Record<BuilderComponentId, BuilderComponentMeta>

export interface AdaptiveBuilderPreset {
  readonly id: string
  readonly label: string
  readonly summary: string
  readonly config: AdaptiveBuilderConfig
}

const EMPTY_TIERS: Readonly<Record<Breakpoint, BuilderTierEntry>> = {
  base: null,
  sm: null,
  md: null,
  lg: null,
  xl: null,
  "2xl": null,
}

export function createDefaultAssignment(
  component: BuilderComponentId,
): BuilderSlotAssignment {
  const meta = BUILDER_COMPONENT_BY_ID[component]
  return {
    component,
    ...(meta.defaultEdge !== undefined ? { edge: meta.defaultEdge } : {}),
    ...(meta.supportsAlign ? { align: "start" as const } : {}),
    ...(meta.supportsSwipeHandle ? { showSwipeHandle: true } : {}),
    ...(meta.supportsCloseButton
      ? { showCloseButton: meta.defaultShowCloseButton ?? true }
      : {}),
    ...(meta.supportsFooterClose ? { showFooterClose: true } : {}),
    ...(meta.supportsOrientation ? { orientation: "horizontal" as const } : {}),
  }
}

export const ADAPTIVE_BUILDER_PRESETS: readonly AdaptiveBuilderPreset[] = [
  {
    id: "drawer-dialog",
    label: "Drawer → Dialog",
    summary: "Bottom Drawer on phones, centered Dialog from md.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "dialog" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "drawer-sheet-dialog",
    label: "Drawer → Sheet → Dialog",
    summary: "3-way progressive overlay: bottom Drawer, right Sheet, Dialog.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        sm: { component: "sheet", edge: "right" },
        lg: { component: "dialog" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "drilldown-drawer-sheet-dialog",
    label: "Drilldown (Drawer → Sheet → Dialog)",
    summary:
      "Multi-view useDrilldown() stack preserved across bottom Drawer, right Sheet, and Dialog.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        sm: { component: "sheet", edge: "right" },
        lg: { component: "dialog" },
      },
      includeOverlaySync: true,
      includeDrilldown: true,
    },
  },
  {
    id: "drawer-popover",
    label: "Drawer → Popover",
    summary: "Bottom Drawer on phones, trigger-anchored Popover from md.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "drawer", edge: "bottom", showSwipeHandle: true },
        md: { component: "popover", edge: "bottom", align: "start" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "accordion-tabs",
    label: "Accordion → Tabs",
    summary: "Synced stock Accordion on mobile, stock Tabs from md.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "accordion" },
        md: { component: "tabs", orientation: "horizontal" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "cards-table-split",
    label: "Cards → Table → Split",
    summary: "Pure stateless layout switching (0 B overlay).",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "card-list" },
        md: { component: "data-table" },
        xl: { component: "split-workbench" },
      },
      includeOverlaySync: true,
    },
  },
  {
    id: "alert-drawer-dialog",
    label: "AlertDrawer → AlertDialog",
    summary: "Non-dismissible mobile AlertDrawer to desktop AlertDialog.",
    config: {
      tiers: {
        ...EMPTY_TIERS,
        base: { component: "alert-drawer", edge: "bottom" },
        md: { component: "alert-dialog" },
      },
      includeOverlaySync: true,
    },
  },
] as const

export const INITIAL_ADAPTIVE_BUILDER_CONFIG: AdaptiveBuilderConfig =
  ADAPTIVE_BUILDER_PRESETS[1]!.config

export interface ResolvedBuilderTier {
  readonly breakpoint: Breakpoint
  readonly assignment: BuilderSlotAssignment | null
  readonly sourceBreakpoint: Breakpoint | null
  readonly isExplicit: boolean
}

export function resolveBuilderCascade(
  config: AdaptiveBuilderConfig,
): Readonly<Record<Breakpoint, ResolvedBuilderTier>> {
  let active: BuilderSlotAssignment | null = null
  let activeSource: Breakpoint | null = null
  const result = {} as Record<Breakpoint, ResolvedBuilderTier>

  for (const bp of BUILDER_BREAKPOINTS) {
    const explicit = config.tiers[bp]
    if (explicit !== null) {
      active = explicit
      activeSource = bp
    }
    result[bp] = {
      breakpoint: bp,
      assignment: active,
      sourceBreakpoint: activeSource,
      isExplicit: explicit !== null,
    }
  }

  return result
}

export function widthPxToBreakpoint(widthPx: number): Breakpoint {
  let matched: Breakpoint = "base"
  for (const bp of BUILDER_BREAKPOINTS) {
    if (widthPx >= BREAKPOINT_MIN_WIDTH_PX[bp]) {
      matched = bp
    }
  }
  return matched
}

export function buildSimulatedBreakpoints(
  activeBreakpoint: Breakpoint,
): Readonly<Record<Exclude<Breakpoint, "base">, string>> {
  const activeIdx = BUILDER_BREAKPOINTS.indexOf(activeBreakpoint)
  return Object.freeze({
    sm: activeIdx >= 1 ? "1px" : "99991px",
    md: activeIdx >= 2 ? "2px" : "99992px",
    lg: activeIdx >= 3 ? "3px" : "99993px",
    xl: activeIdx >= 4 ? "4px" : "99994px",
    "2xl": activeIdx >= 5 ? "5px" : "99995px",
  })
}

export function getRealBreakpoints(): typeof responsiveBreakpoints {
  return responsiveBreakpoints
}

export function edgeToSwipeDirection(
  edge: EdgeDirection = "bottom",
): "down" | "up" | "left" | "right" {
  switch (edge) {
    case "bottom":
      return "down"
    case "top":
      return "up"
    case "left":
      return "left"
    case "right":
      return "right"
  }
}

export function componentSupportsDrilldown(
  component: BuilderComponentId,
): boolean {
  return (
    component === "drawer" || component === "sheet" || component === "dialog"
  )
}

export function configSupportsDrilldown(
  config: AdaptiveBuilderConfig,
): boolean {
  return BUILDER_BREAKPOINTS.some((bp) => {
    const entry = config.tiers[bp]
    return entry !== null && componentSupportsDrilldown(entry.component)
  })
}

export function configUsesOverlay(config: AdaptiveBuilderConfig): boolean {
  return BUILDER_BREAKPOINTS.some((bp) => {
    const entry = config.tiers[bp]
    return (
      entry !== null &&
      BUILDER_COMPONENT_BY_ID[entry.component].category === "overlay"
    )
  })
}

export function configUsesSelection(config: AdaptiveBuilderConfig): boolean {
  return BUILDER_BREAKPOINTS.some((bp) => {
    const entry = config.tiers[bp]
    return (
      entry !== null &&
      BUILDER_COMPONENT_BY_ID[entry.component].category === "selection"
    )
  })
}

export function formatAssignmentSummary(
  assignment: BuilderSlotAssignment | null,
): string {
  if (assignment === null) {
    return "Empty"
  }
  const meta = BUILDER_COMPONENT_BY_ID[assignment.component]
  if (
    assignment.component === "popover" ||
    assignment.component === "hover-card"
  ) {
    const side = assignment.edge ?? "bottom"
    const align = assignment.align ?? "start"
    return `${meta.shortLabel} (${side}/${align})`
  }
  if (meta.supportsEdge && assignment.edge !== undefined) {
    return `${meta.shortLabel} (${assignment.edge})`
  }
  if (meta.supportsOrientation && assignment.orientation !== undefined) {
    return `${meta.shortLabel} (${assignment.orientation})`
  }
  return meta.shortLabel
}

export function generateInstallCommand(config: AdaptiveBuilderConfig): string {
  const pkgs = new Set<string>(["@systheme/adaptive"])
  if (configUsesOverlay(config) && config.includeOverlaySync) {
    pkgs.add("@systheme/use-adaptive-overlay")
  }
  if (configSupportsDrilldown(config) && config.includeDrilldown) {
    pkgs.add("@systheme/drilldown")
  }
  if (configUsesSelection(config)) {
    pkgs.add("@systheme/use-adaptive-selection")
  }
  for (const bp of BUILDER_BREAKPOINTS) {
    const entry = config.tiers[bp]
    if (entry === null) {
      continue
    }
    for (const pkg of BUILDER_COMPONENT_BY_ID[entry.component]
      .installPackages) {
      pkgs.add(pkg)
    }
  }
  return `pnpm dlx shadcn@latest add ${[...pkgs].join(" ")}`
}

function renderComponentBranchJsx(
  assignment: BuilderSlotAssignment,
  indent: string,
  syncOverlay: boolean,
  useDrilldownFlow: boolean,
): string {
  const i1 = `${indent}  `
  const i2 = `${indent}    `
  const bindDrilldown =
    useDrilldownFlow && componentSupportsDrilldown(assignment.component)
  const rootSpread = bindDrilldown
    ? syncOverlay
      ? " {...drilldown.bindOverlay(overlay.root)}"
      : " {...drilldown.bindOverlay({})}"
    : syncOverlay
      ? " {...overlay.root}"
      : ""
  const triggerSpread = syncOverlay ? " {...overlay.trigger}" : ""
  const contentSpread = syncOverlay ? " {...overlay.content}" : ""
  const hoverCardContentSpread = syncOverlay
    ? " {...overlay.hoverCardContent}"
    : ""
  switch (assignment.component) {
    case "drawer": {
      const dir = edgeToSwipeDirection(assignment.edge ?? "bottom")
      const handleProp = assignment.showSwipeHandle ? " showSwipeHandle" : ""
      const showCloseButton = assignment.showCloseButton === true
      const showFooterClose = assignment.showFooterClose ?? true
      return [
        `<Drawer${rootSpread} swipeDirection="${dir}"${handleProp}>`,
        `${i1}<DrawerTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Edit profile`,
        `${i1}</DrawerTrigger>`,
        `${i1}<DrawerContent${contentSpread}>`,
        ...(showCloseButton
          ? [
              `${i2}<DrawerClose render={<Button variant="ghost" size="icon-sm" className="absolute top-3 right-3" />}><XIcon /><span className="sr-only">Close</span></DrawerClose>`,
            ]
          : []),
        `${i2}<DrawerHeader>`,
        `${i2}  <DrawerTitle>Edit profile</DrawerTitle>`,
        `${i2}  <DrawerDescription>Changes sync across breakpoints.</DrawerDescription>`,
        `${i2}</DrawerHeader>`,
        ...(bindDrilldown
          ? [`${i2}<div className="px-4">{drilldownContent}</div>`]
          : []),
        `${i2}<DrawerFooter>`,
        ...(showFooterClose
          ? [
              `${i2}  <DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>`,
            ]
          : []),
        `${i2}  <Button>Save</Button>`,
        `${i2}</DrawerFooter>`,
        `${i1}</DrawerContent>`,
        `${indent}</Drawer>`,
      ].join("\n")
    }
    case "sheet": {
      const side = assignment.edge ?? "right"
      const closeProp =
        assignment.showCloseButton === false ? " showCloseButton={false}" : ""
      const showFooterClose = assignment.showFooterClose ?? true
      return [
        `<Sheet${rootSpread}>`,
        `${i1}<SheetTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Edit profile`,
        `${i1}</SheetTrigger>`,
        `${i1}<SheetContent${contentSpread} side="${side}"${closeProp}>`,
        `${i2}<SheetHeader>`,
        `${i2}  <SheetTitle>Edit profile</SheetTitle>`,
        `${i2}  <SheetDescription>Changes sync across breakpoints.</SheetDescription>`,
        `${i2}</SheetHeader>`,
        ...(bindDrilldown
          ? [`${i2}<div className="px-4">{drilldownContent}</div>`]
          : []),
        `${i2}<SheetFooter>`,
        ...(showFooterClose
          ? [
              `${i2}  <SheetClose render={<Button variant="outline" />}>Close</SheetClose>`,
            ]
          : []),
        `${i2}  <Button>Save</Button>`,
        `${i2}</SheetFooter>`,
        `${i1}</SheetContent>`,
        `${indent}</Sheet>`,
      ].join("\n")
    }
    case "dialog": {
      const closeProp =
        assignment.showCloseButton === false ? " showCloseButton={false}" : ""
      const footerCloseProp =
        (assignment.showFooterClose ?? true) ? " showCloseButton" : ""
      return [
        `<Dialog${rootSpread}>`,
        `${i1}<DialogTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Edit profile`,
        `${i1}</DialogTrigger>`,
        `${i1}<DialogContent${contentSpread}${closeProp}>`,
        `${i2}<DialogHeader>`,
        `${i2}  <DialogTitle>Edit profile</DialogTitle>`,
        `${i2}  <DialogDescription>Changes sync across breakpoints.</DialogDescription>`,
        `${i2}</DialogHeader>`,
        ...(bindDrilldown ? [`${i2}{drilldownContent}`] : []),
        `${i2}<DialogFooter${footerCloseProp}>`,
        `${i2}  <Button>Save</Button>`,
        `${i2}</DialogFooter>`,
        `${i1}</DialogContent>`,
        `${indent}</Dialog>`,
      ].join("\n")
    }
    case "popover": {
      const side = assignment.edge ?? "bottom"
      const align = assignment.align ?? "start"
      const showFooterClose =
        syncOverlay && (assignment.showFooterClose ?? true)
      return [
        `<Popover${rootSpread}>`,
        `${i1}<PopoverTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Quick settings`,
        `${i1}</PopoverTrigger>`,
        `${i1}<PopoverContent${contentSpread} side="${side}" align="${align}">`,
        `${i2}<PopoverHeader>`,
        `${i2}  <PopoverTitle>Quick settings</PopoverTitle>`,
        `${i2}  <PopoverDescription>Anchored to the trigger.</PopoverDescription>`,
        `${i2}</PopoverHeader>`,
        `${i2}<div className="mt-3 flex justify-end gap-2 border-t pt-3">`,
        ...(showFooterClose
          ? [
              `${i2}  <Button variant="outline" size="sm" onClick={overlay.close}>Close</Button>`,
            ]
          : []),
        `${i2}  <Button size="sm">Save</Button>`,
        `${i2}</div>`,
        `${i1}</PopoverContent>`,
        `${indent}</Popover>`,
      ].join("\n")
    }
    case "hover-card": {
      const side = assignment.edge ?? "bottom"
      const align = assignment.align ?? "start"
      return [
        `<HoverCard${rootSpread}>`,
        `${i1}<HoverCardTrigger${triggerSpread} render={<Button variant="outline" />}>`,
        `${i2}Preview project`,
        `${i1}</HoverCardTrigger>`,
        `${i1}<HoverCardContent${hoverCardContentSpread} side="${side}" align="${align}">`,
        `${i2}<p className="text-sm font-medium">Systheme Studio</p>`,
        `${i2}<p className="text-xs text-muted-foreground">Hover preview synced across breakpoints.</p>`,
        `${i1}</HoverCardContent>`,
        `${indent}</HoverCard>`,
      ].join("\n")
    }
    case "alert-dialog":
      return [
        `<AlertDialog${rootSpread}>`,
        `${i1}<AlertDialogTrigger${triggerSpread} render={<Button variant="destructive" />}>`,
        `${i2}Delete project`,
        `${i1}</AlertDialogTrigger>`,
        `${i1}<AlertDialogContent${contentSpread}>`,
        `${i2}<AlertDialogHeader>`,
        `${i2}  <AlertDialogTitle>Delete project?</AlertDialogTitle>`,
        `${i2}  <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>`,
        `${i2}</AlertDialogHeader>`,
        `${i2}<AlertDialogFooter>`,
        `${i2}  <AlertDialogCancel>Cancel</AlertDialogCancel>`,
        `${i2}  <AlertDialogAction>Delete</AlertDialogAction>`,
        `${i2}</AlertDialogFooter>`,
        `${i1}</AlertDialogContent>`,
        `${indent}</AlertDialog>`,
      ].join("\n")
    case "alert-drawer": {
      const edge = assignment.edge ?? "bottom"
      return [
        `<AlertDrawer${rootSpread} edge="${edge}">`,
        `${i1}<AlertDrawerTrigger${triggerSpread} render={<Button variant="destructive" />}>`,
        `${i2}Delete project`,
        `${i1}</AlertDrawerTrigger>`,
        `${i1}<AlertDrawerContent${contentSpread} edge="${edge}">`,
        `${i2}<AlertDrawerHeader>`,
        `${i2}  <AlertDrawerTitle>Delete project?</AlertDrawerTitle>`,
        `${i2}  <AlertDrawerDescription>This action cannot be undone.</AlertDrawerDescription>`,
        `${i2}</AlertDrawerHeader>`,
        `${i2}<AlertDrawerFooter>`,
        `${i2}  <AlertDrawerCancel>Cancel</AlertDrawerCancel>`,
        `${i2}  <AlertDrawerAction>Delete</AlertDrawerAction>`,
        `${i2}</AlertDrawerFooter>`,
        `${i1}</AlertDrawerContent>`,
        `${indent}</AlertDrawer>`,
      ].join("\n")
    }
    case "accordion":
      return [
        `<Accordion {...section.accordion}>`,
        `${i1}<AccordionItem value="overview">`,
        `${i2}<AccordionTrigger>Overview</AccordionTrigger>`,
        `${i2}<AccordionContent>Project summary and status.</AccordionContent>`,
        `${i1}</AccordionItem>`,
        `${i1}<AccordionItem value="members">`,
        `${i2}<AccordionTrigger>Members</AccordionTrigger>`,
        `${i2}<AccordionContent>Active collaborators and roles.</AccordionContent>`,
        `${i1}</AccordionItem>`,
        `${indent}</Accordion>`,
      ].join("\n")
    case "tabs": {
      const orientationProp =
        assignment.orientation === "vertical" ? ' orientation="vertical"' : ""
      return [
        `<Tabs {...section.tabs}${orientationProp}>`,
        `${i1}<TabsList>`,
        `${i2}<TabsTrigger value="overview">Overview</TabsTrigger>`,
        `${i2}<TabsTrigger value="members">Members</TabsTrigger>`,
        `${i1}</TabsList>`,
        `${i1}<TabsContent value="overview">Project summary and status.</TabsContent>`,
        `${i1}<TabsContent value="members">Active collaborators and roles.</TabsContent>`,
        `${indent}</Tabs>`,
      ].join("\n")
    }
    case "card-list":
      return [
        `<div className="grid gap-3">`,
        `${i1}<Card size="sm">`,
        `${i2}<CardHeader>`,
        `${i2}  <CardTitle>Design System</CardTitle>`,
        `${i2}  <CardDescription>3 active milestones</CardDescription>`,
        `${i2}</CardHeader>`,
        `${i2}<CardFooter>Updated 2m ago</CardFooter>`,
        `${i1}</Card>`,
        `${indent}</div>`,
      ].join("\n")
    case "data-table":
      return [
        `<div className="overflow-x-auto rounded-lg border">`,
        `${i1}<table className="w-full text-left text-sm">`,
        `${i2}<thead>`,
        `${i2}  <tr className="border-b bg-muted/40">`,
        `${i2}    <th className="px-3 py-2 font-medium">Project</th>`,
        `${i2}    <th className="px-3 py-2 font-medium">Status</th>`,
        `${i2}  </tr>`,
        `${i2}</thead>`,
        `${i2}<tbody>`,
        `${i2}  <tr>`,
        `${i2}    <td className="px-3 py-2">Design System</td>`,
        `${i2}    <td className="px-3 py-2"><Badge variant="secondary">Active</Badge></td>`,
        `${i2}  </tr>`,
        `${i2}</tbody>`,
        `${i2}<tfoot>`,
        `${i2}  <tr className="border-t bg-muted/30 text-xs text-muted-foreground">`,
        `${i2}    <td colSpan={2} className="px-3 py-2">Showing 1 project</td>`,
        `${i2}  </tr>`,
        `${i2}</tfoot>`,
        `${i1}</table>`,
        `${indent}</div>`,
      ].join("\n")
    case "split-workbench":
      return [
        `<div className="grid grid-cols-[220px_1fr] gap-4">`,
        `${i1}<Card size="sm"><CardContent className="p-3 text-sm">Sidebar list</CardContent></Card>`,
        `${i1}<Card size="sm"><CardContent className="p-3 text-sm">Detail workbench</CardContent><CardFooter>Updated 2m ago</CardFooter></Card>`,
        `${indent}</div>`,
      ].join("\n")
    case "inline-panel":
      return [
        `<Card size="sm">`,
        `${i1}<CardHeader>`,
        `${i2}<CardTitle>Project settings</CardTitle>`,
        `${i2}<CardDescription>Rendered inline with 0 B overlay.</CardDescription>`,
        `${i1}</CardHeader>`,
        `${i1}<CardContent>Workspace configuration fields</CardContent>`,
        `${i1}<CardFooter>`,
        `${i2}<Button size="sm">Save changes</Button>`,
        `${i1}</CardFooter>`,
        `${indent}</Card>`,
      ].join("\n")
    case "command-panel":
      return [
        `<CommandPanel items={[{ value: "profile", label: "Edit profile" }, { value: "billing", label: "Billing" }]}>`,
        `${i1}<CommandPanelInput placeholder="Jump to..." />`,
        `${i1}<CommandPanelList>`,
        `${i2}<CommandPanelEmpty>No matches.</CommandPanelEmpty>`,
        `${i2}<CommandPanelCollection>`,
        `${i2}  {(item) => <CommandPanelItem key={item.value} value={item}>{item.label}</CommandPanelItem>}`,
        `${i2}</CommandPanelCollection>`,
        `${i1}</CommandPanelList>`,
        `${indent}</CommandPanel>`,
      ].join("\n")
    case "none":
      return "null"
  }
}

export function generateAdaptiveRuntimeCode(
  config: AdaptiveBuilderConfig,
): string {
  const usedComponents = new Set<BuilderComponentId>()
  const explicitTiers: Array<{
    readonly bp: Breakpoint
    readonly assignment: BuilderSlotAssignment
  }> = []

  for (const bp of BUILDER_BREAKPOINTS) {
    const entry = config.tiers[bp]
    if (entry !== null) {
      usedComponents.add(entry.component)
      explicitTiers.push({ bp, assignment: entry })
    }
  }

  const hasOverlay = configUsesOverlay(config)
  const syncOverlay = hasOverlay && config.includeOverlaySync
  const useDrilldownFlow =
    configSupportsDrilldown(config) && Boolean(config.includeDrilldown)
  const hasSelection = configUsesSelection(config)
  const usesDrawerCornerClose = explicitTiers.some(
    ({ assignment }) =>
      assignment.component === "drawer" && assignment.showCloseButton === true,
  )
  const needsButton =
    usedComponents.has("drawer") ||
    usedComponents.has("sheet") ||
    usedComponents.has("dialog") ||
    usedComponents.has("popover") ||
    usedComponents.has("hover-card") ||
    usedComponents.has("alert-dialog") ||
    usedComponents.has("alert-drawer") ||
    usedComponents.has("inline-panel")
  const needsCard =
    usedComponents.has("card-list") ||
    usedComponents.has("split-workbench") ||
    usedComponents.has("inline-panel")

  const imports: string[] = [
    ...(usesDrawerCornerClose
      ? ['import { XIcon } from "lucide-react"', ""]
      : []),
    'import { Adaptive } from "@/components/ui/adaptive"',
  ]

  if (usedComponents.has("accordion")) {
    imports.push(
      'import {\n  Accordion,\n  AccordionContent,\n  AccordionItem,\n  AccordionTrigger,\n} from "@/components/ui/accordion"',
    )
  }
  if (usedComponents.has("alert-dialog")) {
    imports.push(
      'import {\n  AlertDialog,\n  AlertDialogAction,\n  AlertDialogCancel,\n  AlertDialogContent,\n  AlertDialogDescription,\n  AlertDialogFooter,\n  AlertDialogHeader,\n  AlertDialogTitle,\n  AlertDialogTrigger,\n} from "@/components/ui/alert-dialog"',
    )
  }
  if (usedComponents.has("alert-drawer")) {
    imports.push(
      'import {\n  AlertDrawer,\n  AlertDrawerAction,\n  AlertDrawerCancel,\n  AlertDrawerContent,\n  AlertDrawerDescription,\n  AlertDrawerFooter,\n  AlertDrawerHeader,\n  AlertDrawerTitle,\n  AlertDrawerTrigger,\n} from "@/components/ui/alert-drawer"',
    )
  }
  if (usedComponents.has("data-table")) {
    imports.push('import { Badge } from "@/components/ui/badge"')
  }
  if (needsButton) {
    imports.push('import { Button } from "@/components/ui/button"')
  }
  if (needsCard) {
    const cardParts = new Set<string>(["Card"])
    if (usedComponents.has("card-list") || usedComponents.has("inline-panel")) {
      cardParts.add("CardDescription")
      cardParts.add("CardHeader")
      cardParts.add("CardTitle")
    }
    if (
      usedComponents.has("split-workbench") ||
      usedComponents.has("inline-panel")
    ) {
      cardParts.add("CardContent")
    }
    cardParts.add("CardFooter")
    imports.push(
      `import {\n  ${[...cardParts].sort().join(",\n  ")},\n} from "@/components/ui/card"`,
    )
  }
  if (usedComponents.has("command-panel")) {
    imports.push(
      'import {\n  CommandPanel,\n  CommandPanelCollection,\n  CommandPanelEmpty,\n  CommandPanelInput,\n  CommandPanelItem,\n  CommandPanelList,\n} from "@/components/ui/command-panel"',
    )
  }
  if (usedComponents.has("dialog")) {
    imports.push(
      'import {\n  Dialog,\n  DialogContent,\n  DialogDescription,\n  DialogFooter,\n  DialogHeader,\n  DialogTitle,\n  DialogTrigger,\n} from "@/components/ui/dialog"',
    )
  }
  if (usedComponents.has("drawer")) {
    const usesDrawerClose = explicitTiers.some(
      ({ assignment }) =>
        assignment.component === "drawer" &&
        ((assignment.showFooterClose ?? true) ||
          assignment.showCloseButton === true),
    )
    const drawerParts = [
      "Drawer",
      ...(usesDrawerClose ? ["DrawerClose"] : []),
      "DrawerContent",
      "DrawerDescription",
      "DrawerFooter",
      "DrawerHeader",
      "DrawerTitle",
      "DrawerTrigger",
    ]
    imports.push(
      `import {\n  ${drawerParts.join(",\n  ")},\n} from "@/components/ui/drawer"`,
    )
  }
  if (useDrilldownFlow) {
    imports.push(
      'import {\n  Drilldown,\n  DrilldownTrigger,\n  DrilldownView,\n} from "@/components/ui/drilldown"',
    )
  }
  if (usedComponents.has("hover-card")) {
    imports.push(
      'import {\n  HoverCard,\n  HoverCardContent,\n  HoverCardTrigger,\n} from "@/components/ui/hover-card"',
    )
  }
  if (usedComponents.has("popover")) {
    imports.push(
      'import {\n  Popover,\n  PopoverContent,\n  PopoverDescription,\n  PopoverHeader,\n  PopoverTitle,\n  PopoverTrigger,\n} from "@/components/ui/popover"',
    )
  }
  if (usedComponents.has("sheet")) {
    const usesSheetClose = explicitTiers.some(
      ({ assignment }) =>
        assignment.component === "sheet" &&
        (assignment.showFooterClose ?? true),
    )
    const sheetParts = [
      "Sheet",
      ...(usesSheetClose ? ["SheetClose"] : []),
      "SheetContent",
      "SheetDescription",
      "SheetFooter",
      "SheetHeader",
      "SheetTitle",
      "SheetTrigger",
    ]
    imports.push(
      `import {\n  ${sheetParts.join(",\n  ")},\n} from "@/components/ui/sheet"`,
    )
  }
  if (usedComponents.has("tabs")) {
    imports.push(
      'import {\n  Tabs,\n  TabsContent,\n  TabsList,\n  TabsTrigger,\n} from "@/components/ui/tabs"',
    )
  }
  if (syncOverlay) {
    imports.push(
      'import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"',
    )
  }
  if (hasSelection) {
    imports.push(
      'import { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"',
    )
  }
  if (useDrilldownFlow) {
    imports.push('import { useDrilldown } from "@/hooks/use-drilldown"')
  }

  const hooks: string[] = []
  if (syncOverlay) {
    hooks.push("  const overlay = useAdaptiveOverlay()")
  }
  if (hasSelection) {
    hooks.push('  const section = useAdaptiveSelection("overview")')
  }
  if (useDrilldownFlow) {
    hooks.push('  const drilldown = useDrilldown({ defaultView: "root" })')
    hooks.push(
      [
        "  const drilldownContent = (",
        "    <Drilldown controller={drilldown}>",
        '      <DrilldownView id="root">',
        '        <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>',
        "      </DrilldownView>",
        '      <DrilldownView id="notifications" title="Notifications" backLabel="Edit project">',
        '        <DrilldownTrigger to="quiet-hours">Quiet hours</DrilldownTrigger>',
        "      </DrilldownView>",
        '      <DrilldownView id="quiet-hours" title="Quiet hours" backLabel="Notifications">',
        '        <p className="px-3 text-sm text-muted-foreground">Silence non-urgent alerts overnight.</p>',
        "      </DrilldownView>",
        "    </Drilldown>",
        "  )",
      ].join("\n"),
    )
  }

  const propLines: string[] = []
  if (syncOverlay) {
    propLines.push("      overlay={overlay}")
  }
  for (const { bp, assignment } of explicitTiers) {
    const propName = bp === "2xl" ? '"2xl"' : bp
    if (assignment.component === "none") {
      if (bp === "2xl") {
        propLines.push('      {...{ "2xl": null }}')
      } else {
        propLines.push(`      ${propName}={null}`)
      }
      continue
    }
    const jsx = renderComponentBranchJsx(
      assignment,
      "        ",
      syncOverlay,
      useDrilldownFlow,
    )
    if (bp === "2xl") {
      propLines.push(
        `      {...{\n        "2xl": (\n          ${jsx.replace(/\n/g, "\n  ")}\n        ),\n      }}`,
      )
    } else {
      propLines.push(`      ${propName}={\n        ${jsx}\n      }`)
    }
  }

  const adaptiveElement =
    propLines.length === 0
      ? "    <Adaptive />"
      : `    <Adaptive\n${propLines.join("\n")}\n    />`

  return [
    '"use client"',
    "",
    ...imports,
    "",
    "export function AdaptiveExample() {",
    ...(hooks.length > 0 ? [...hooks, ""] : []),
    "  return (",
    adaptiveElement,
    "  )",
    "}",
  ].join("\n")
}
