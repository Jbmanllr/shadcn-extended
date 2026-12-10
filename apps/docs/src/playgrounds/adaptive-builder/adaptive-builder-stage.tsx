"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import {
  CheckCircle2Icon,
  ShieldAlertIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Adaptive } from "@/components/ui/adaptive"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerContent,
  AlertDrawerDescription,
  AlertDrawerFooter,
  AlertDrawerHeader,
  AlertDrawerTitle,
  AlertDrawerTrigger,
} from "@/components/ui/alert-drawer"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  CommandPanel,
  CommandPanelCollection,
  CommandPanelEmpty,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/command-panel"
import {
  Dialog,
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
  Drilldown,
  DrilldownTrigger,
  DrilldownView,
} from "@/components/ui/drilldown"
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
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
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"
import { useDrilldown } from "@/hooks/use-drilldown"
import type { Breakpoint } from "@/lib/responsive-config"

import {
  BUILDER_BREAKPOINTS,
  buildSimulatedBreakpoints,
  configSupportsDrilldown,
  configUsesOverlay,
  configUsesSelection,
  edgeToSwipeDirection,
  getRealBreakpoints,
  INITIAL_ADAPTIVE_BUILDER_CONFIG,
  type AdaptiveBuilderConfig,
  type BuilderSlotAssignment,
} from "./adaptive-builder-model"

interface SampleProject {
  readonly id: string
  readonly name: string
  readonly owner: string
  readonly status: "Active" | "Review" | "Queued"
  readonly updated: string
}

const SAMPLE_PROJECTS: readonly SampleProject[] = [
  {
    id: "systheme-core",
    name: "Systheme Core",
    owner: "Clara Moreau",
    status: "Active",
    updated: "2m ago",
  },
  {
    id: "docs-studio",
    name: "Docs Studio",
    owner: "Nadia Benali",
    status: "Review",
    updated: "18m ago",
  },
  {
    id: "picker-engine",
    name: "Temporal Pickers",
    owner: "Liam Chen",
    status: "Queued",
    updated: "1h ago",
  },
] as const

interface CommandActionItem {
  readonly value: string
  readonly label: string
  readonly hint: string
}

const COMMAND_ITEMS: readonly CommandActionItem[] = [
  { value: "edit-profile", label: "Edit workspace profile", hint: "Overlay" },
  { value: "invite-member", label: "Invite team member", hint: "Team" },
  { value: "switch-theme", label: "Toggle color theme", hint: "UI" },
  { value: "export-tokens", label: "Export design tokens", hint: "Build" },
] as const

interface OverlayFormBodyProps {
  readonly projectName: string
  readonly onProjectNameChange: (value: string) => void
  readonly savedCount: number
  readonly onSave: () => void
  readonly syncOverlay: boolean
  readonly activeBreakpoint: Breakpoint
  readonly explicitOverlayBreakpoints: readonly Breakpoint[]
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
}

function OverlayFormBody({
  projectName,
  onProjectNameChange,
  savedCount,
  onSave,
  syncOverlay,
  activeBreakpoint,
  explicitOverlayBreakpoints,
  onSwitchBreakpoint,
}: OverlayFormBodyProps) {
  return (
    <div className="flex flex-col gap-3 py-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="adaptive-builder-project-name">Project name</Label>
        <Input
          id="adaptive-builder-project-name"
          value={projectName}
          onChange={(event) => {
            onProjectNameChange(event.target.value)
          }}
        />
      </div>

      {onSwitchBreakpoint !== undefined &&
      explicitOverlayBreakpoints.length > 1 ? (
        <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/40 p-2.5">
          <span className="text-xs font-medium text-foreground">
            {syncOverlay
              ? "Swap breakpoint while open (stays open):"
              : "Swap breakpoint while open (closes without hook):"}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {explicitOverlayBreakpoints.map((bp) => (
              <Button
                key={bp}
                size="xs"
                variant={bp === activeBreakpoint ? "default" : "outline"}
                onClick={() => {
                  onSwitchBreakpoint(bp)
                }}
              >
                {bp}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
        <span>
          {syncOverlay
            ? "Synced with useAdaptiveOverlay()"
            : "Stateless (no overlay hook)"}
        </span>
        {savedCount > 0 ? (
          <span className="inline-flex items-center gap-1 font-medium text-foreground">
            <CheckCircle2Icon aria-hidden="true" className="size-3.5" />
            Saved ({savedCount})
          </span>
        ) : (
          <Button size="xs" variant="secondary" onClick={onSave}>
            Save draft
          </Button>
        )}
      </div>
    </div>
  )
}

type BuilderDrilldownView = "root" | "notifications" | "quiet-hours"

interface OverlayDrilldownBodyProps {
  readonly drilldown: ReturnType<typeof useDrilldown<BuilderDrilldownView>>
  readonly formBody: ReactNode
  readonly pushEnabled: boolean
  readonly onPushEnabledChange: (checked: boolean) => void
  readonly quietEnabled: boolean
  readonly onQuietEnabledChange: (checked: boolean) => void
  readonly syncOverlay: boolean
  readonly activeBreakpoint: Breakpoint
  readonly explicitOverlayBreakpoints: readonly Breakpoint[]
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
}

function OverlayDrilldownBody({
  drilldown,
  formBody,
  pushEnabled,
  onPushEnabledChange,
  quietEnabled,
  onQuietEnabledChange,
  syncOverlay,
  activeBreakpoint,
  explicitOverlayBreakpoints,
  onSwitchBreakpoint,
}: OverlayDrilldownBodyProps) {
  const breakpointSwapper =
    onSwitchBreakpoint !== undefined &&
    explicitOverlayBreakpoints.length > 1 ? (
      <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-muted/40 p-2.5">
        <span className="text-xs font-medium text-foreground">
          {syncOverlay
            ? "Swap breakpoint (preserves drilldown depth):"
            : "Swap breakpoint while open:"}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {explicitOverlayBreakpoints.map((bp) => (
            <Button
              key={bp}
              size="xs"
              variant={bp === activeBreakpoint ? "default" : "outline"}
              onClick={() => {
                onSwitchBreakpoint(bp)
              }}
            >
              {bp}
            </Button>
          ))}
        </div>
      </div>
    ) : null

  return (
    <Drilldown controller={drilldown}>
      <DrilldownView id="root">
        {formBody}
        <div className="border-t border-border pt-2">
          <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>
        </div>
      </DrilldownView>

      <DrilldownView
        id="notifications"
        title="Notifications"
        description="Configure alert channels for this project."
        backLabel="Edit project"
      >
        <div className="flex flex-col gap-2 py-1">
          <div className="flex min-h-11 items-center justify-between gap-3 px-2">
            <Label htmlFor="adaptive-builder-push-alerts">Push alerts</Label>
            <Switch
              id="adaptive-builder-push-alerts"
              checked={pushEnabled}
              onCheckedChange={onPushEnabledChange}
            />
          </div>
          <DrilldownTrigger to="quiet-hours">Quiet hours</DrilldownTrigger>
          {breakpointSwapper}
        </div>
      </DrilldownView>

      <DrilldownView
        id="quiet-hours"
        title="Quiet hours"
        description="Silence non-urgent alerts overnight."
        backLabel="Notifications"
      >
        <div className="flex flex-col gap-2 py-1">
          <div className="flex min-h-11 items-center justify-between gap-3 px-2">
            <Label htmlFor="adaptive-builder-quiet-hours">
              Mute after 22:00
            </Label>
            <Switch
              id="adaptive-builder-quiet-hours"
              checked={quietEnabled}
              onCheckedChange={onQuietEnabledChange}
            />
          </div>
          {breakpointSwapper}
        </div>
      </DrilldownView>
    </Drilldown>
  )
}

function renderStageBranch(
  assignment: BuilderSlotAssignment,
  ctx: {
    readonly overlay: ReturnType<typeof useAdaptiveOverlay>
    readonly syncOverlay: boolean
    readonly drilldown: ReturnType<typeof useDrilldown<BuilderDrilldownView>>
    readonly useDrilldownFlow: boolean
    readonly pushEnabled: boolean
    readonly onPushEnabledChange: (checked: boolean) => void
    readonly quietEnabled: boolean
    readonly onQuietEnabledChange: (checked: boolean) => void
    readonly section: ReturnType<typeof useAdaptiveSelection<string>>
    readonly projectName: string
    readonly onProjectNameChange: (value: string) => void
    readonly savedCount: number
    readonly onSave: () => void
    readonly selectedProject: string
    readonly onSelectProject: (id: string) => void
    readonly lastCommand: string | null
    readonly onSelectCommand: (label: string) => void
    readonly activeBreakpoint: Breakpoint
    readonly explicitOverlayBreakpoints: readonly Breakpoint[]
    readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
  },
): ReactNode {
  const { overlay, syncOverlay, drilldown, useDrilldownFlow, section } = ctx
  const rootProps = syncOverlay ? overlay.root : {}
  const drilldownRootProps = useDrilldownFlow
    ? drilldown.bindOverlay(rootProps)
    : rootProps
  const triggerProps = syncOverlay ? overlay.trigger : {}
  const contentProps = syncOverlay ? overlay.content : {}
  const hoverCardContentProps = syncOverlay ? overlay.hoverCardContent : {}
  const formBody = (
    <OverlayFormBody
      projectName={ctx.projectName}
      onProjectNameChange={ctx.onProjectNameChange}
      savedCount={ctx.savedCount}
      onSave={ctx.onSave}
      syncOverlay={syncOverlay}
      activeBreakpoint={ctx.activeBreakpoint}
      explicitOverlayBreakpoints={ctx.explicitOverlayBreakpoints}
      onSwitchBreakpoint={ctx.onSwitchBreakpoint}
    />
  )
  const overlayBody = useDrilldownFlow ? (
    <OverlayDrilldownBody
      drilldown={drilldown}
      formBody={formBody}
      pushEnabled={ctx.pushEnabled}
      onPushEnabledChange={ctx.onPushEnabledChange}
      quietEnabled={ctx.quietEnabled}
      onQuietEnabledChange={ctx.onQuietEnabledChange}
      syncOverlay={syncOverlay}
      activeBreakpoint={ctx.activeBreakpoint}
      explicitOverlayBreakpoints={ctx.explicitOverlayBreakpoints}
      onSwitchBreakpoint={ctx.onSwitchBreakpoint}
    />
  ) : (
    formBody
  )

  switch (assignment.component) {
    case "drawer": {
      const edge = assignment.edge ?? "bottom"
      const swipeDirection = edgeToSwipeDirection(edge)
      return (
        <Drawer
          {...drilldownRootProps}
          swipeDirection={swipeDirection}
          showSwipeHandle={assignment.showSwipeHandle ?? true}
        >
          <DrawerTrigger
            {...triggerProps}
            render={<Button variant="outline" />}
          >
            Edit project ({edge} Drawer)
          </DrawerTrigger>
          <DrawerContent {...contentProps}>
            {assignment.showCloseButton === true ? (
              <DrawerClose
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="absolute top-3 right-3"
                  />
                }
              >
                <XIcon aria-hidden="true" />
                <span className="sr-only">Close</span>
              </DrawerClose>
            ) : null}
            <DrawerHeader>
              <DrawerTitle>Edit project</DrawerTitle>
              <DrawerDescription>
                Stock Drawer anchored to the {edge} edge.
              </DrawerDescription>
            </DrawerHeader>
            <div className="px-4">{overlayBody}</div>
            <DrawerFooter>
              {(assignment.showFooterClose ?? true) ? (
                <DrawerClose render={<Button variant="outline" />}>
                  Close
                </DrawerClose>
              ) : null}
              <Button onClick={ctx.onSave}>Save changes</Button>
            </DrawerFooter>
          </DrawerContent>
        </Drawer>
      )
    }

    case "sheet": {
      const side = assignment.edge ?? "right"
      return (
        <Sheet {...drilldownRootProps}>
          <SheetTrigger {...triggerProps} render={<Button variant="outline" />}>
            Edit project ({side} Sheet)
          </SheetTrigger>
          <SheetContent
            {...contentProps}
            side={side}
            showCloseButton={assignment.showCloseButton ?? true}
          >
            <SheetHeader>
              <SheetTitle>Edit project</SheetTitle>
              <SheetDescription>
                Stock Sheet sliding from the {side} edge.
              </SheetDescription>
            </SheetHeader>
            <div className="px-4">{overlayBody}</div>
            <SheetFooter>
              {(assignment.showFooterClose ?? true) ? (
                <SheetClose render={<Button variant="outline" />}>
                  Close
                </SheetClose>
              ) : null}
              <Button onClick={ctx.onSave}>Save changes</Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      )
    }

    case "dialog":
      return (
        <Dialog {...drilldownRootProps}>
          <DialogTrigger
            {...triggerProps}
            render={<Button variant="outline" />}
          >
            Edit project (Dialog)
          </DialogTrigger>
          <DialogContent
            {...contentProps}
            showCloseButton={assignment.showCloseButton ?? true}
          >
            <DialogHeader>
              <DialogTitle>Edit project</DialogTitle>
              <DialogDescription>Centered stock Dialog.</DialogDescription>
            </DialogHeader>
            {overlayBody}
            <DialogFooter showCloseButton={assignment.showFooterClose ?? true}>
              <Button onClick={ctx.onSave}>Save changes</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )

    case "popover": {
      const side = assignment.edge ?? "bottom"
      const align = assignment.align ?? "start"
      return (
        <Popover {...rootProps}>
          <PopoverTrigger
            {...triggerProps}
            render={<Button variant="outline" />}
          >
            Quick settings ({side}/{align})
          </PopoverTrigger>
          <PopoverContent
            {...contentProps}
            side={side}
            align={align}
            className="w-80"
          >
            <PopoverHeader>
              <PopoverTitle>Quick settings</PopoverTitle>
              <PopoverDescription>
                Stock Popover positioned at side=&quot;{side}&quot;,
                align=&quot;{align}&quot;.
              </PopoverDescription>
            </PopoverHeader>
            {formBody}
            <div className="mt-2 flex items-center justify-end gap-2 border-t border-border pt-3">
              {syncOverlay && (assignment.showFooterClose ?? true) ? (
                <Button variant="outline" size="sm" onClick={overlay.close}>
                  Close
                </Button>
              ) : null}
              <Button size="sm" onClick={ctx.onSave}>
                Save changes
              </Button>
            </div>
          </PopoverContent>
        </Popover>
      )
    }

    case "hover-card": {
      const side = assignment.edge ?? "bottom"
      const align = assignment.align ?? "start"
      return (
        <HoverCard {...rootProps}>
          <HoverCardTrigger
            {...triggerProps}
            render={<Button variant="outline" />}
          >
            Preview project ({side}/{align})
          </HoverCardTrigger>
          <HoverCardContent
            {...hoverCardContentProps}
            side={side}
            align={align}
            className="w-80"
          >
            <div className="flex flex-col gap-1">
              <p className="text-sm font-medium text-foreground">
                {ctx.projectName}
              </p>
              <p className="text-xs text-muted-foreground">
                Stock HoverCard positioned at side=&quot;{side}&quot;,
                align=&quot;{align}&quot;.
              </p>
            </div>
            {formBody}
            <div className="mt-2 flex items-center justify-end gap-2 border-t border-border pt-3">
              {syncOverlay && (assignment.showFooterClose ?? true) ? (
                <Button variant="outline" size="sm" onClick={overlay.close}>
                  Close
                </Button>
              ) : null}
              <Button size="sm" onClick={ctx.onSave}>
                Save changes
              </Button>
            </div>
          </HoverCardContent>
        </HoverCard>
      )
    }

    case "alert-dialog":
      return (
        <AlertDialog {...rootProps}>
          <AlertDialogTrigger
            {...triggerProps}
            render={<Button variant="destructive" />}
          >
            <ShieldAlertIcon aria-hidden="true" data-icon="inline-start" />
            Delete project (AlertDialog)
          </AlertDialogTrigger>
          <AlertDialogContent {...contentProps}>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Delete &ldquo;{ctx.projectName}&rdquo;?
              </AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes the project and its deployments.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={ctx.onSave}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )

    case "alert-drawer": {
      const edge = assignment.edge ?? "bottom"
      return (
        <AlertDrawer {...rootProps} edge={edge}>
          <AlertDrawerTrigger
            {...triggerProps}
            render={<Button variant="destructive" />}
          >
            <ShieldAlertIcon aria-hidden="true" data-icon="inline-start" />
            Delete project ({edge} AlertDrawer)
          </AlertDrawerTrigger>
          <AlertDrawerContent {...contentProps} edge={edge}>
            <AlertDrawerHeader>
              <AlertDrawerTitle>
                Delete &ldquo;{ctx.projectName}&rdquo;?
              </AlertDrawerTitle>
              <AlertDrawerDescription>
                Non-dismissible AlertDrawer ({edge} edge) with Cancel-first
                focus.
              </AlertDrawerDescription>
            </AlertDrawerHeader>
            <AlertDrawerFooter>
              <AlertDrawerCancel>Cancel</AlertDrawerCancel>
              <AlertDrawerAction onClick={ctx.onSave}>Delete</AlertDrawerAction>
            </AlertDrawerFooter>
          </AlertDrawerContent>
        </AlertDrawer>
      )
    }

    case "accordion":
      return (
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-3">
          <Accordion {...section.accordion}>
            <AccordionItem value="overview">
              <AccordionTrigger>Overview</AccordionTrigger>
              <AccordionContent>
                Workspace <strong>{ctx.projectName}</strong> ships 15 adaptive
                components with 0 B unused overlay defaults.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="members">
              <AccordionTrigger>Members (3)</AccordionTrigger>
              <AccordionContent>
                Clara Moreau, Nadia Benali, and Liam Chen have maintain access.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="billing">
              <AccordionTrigger>Billing</AccordionTrigger>
              <AccordionContent>
                Open-source workspace — active selection syncs seamlessly when
                switching to Tabs.
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <div className="mt-2 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
            <span>
              Active:{" "}
              <strong className="text-foreground">
                {String(section.value)}
              </strong>
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                section.setValue(
                  section.value === "overview"
                    ? "members"
                    : section.value === "members"
                      ? "billing"
                      : "overview",
                )
              }}
            >
              Next section
            </Button>
          </div>
        </div>
      )

    case "tabs": {
      const orientation = assignment.orientation ?? "horizontal"
      return (
        <div className="w-full max-w-lg rounded-xl border border-border bg-card p-4">
          <Tabs {...section.tabs} orientation={orientation}>
            <TabsList>
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="members">Members</TabsTrigger>
              <TabsTrigger value="billing">Billing</TabsTrigger>
            </TabsList>
            <TabsContent value="overview">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                Workspace{" "}
                <span className="font-medium text-foreground">
                  {ctx.projectName}
                </span>{" "}
                ships 15 adaptive components with 0 B unused overlay defaults.
              </div>
            </TabsContent>
            <TabsContent value="members">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                Clara Moreau, Nadia Benali, and Liam Chen have maintain access.
              </div>
            </TabsContent>
            <TabsContent value="billing">
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                Open-source workspace — switch back to Accordion to verify the
                active tab stays preserved.
              </div>
            </TabsContent>
          </Tabs>
          <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
            <span>
              Active:{" "}
              <strong className="text-foreground">
                {String(section.value)}
              </strong>
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                section.setValue(
                  section.value === "overview"
                    ? "members"
                    : section.value === "members"
                      ? "billing"
                      : "overview",
                )
              }}
            >
              Next tab
            </Button>
          </div>
        </div>
      )
    }

    case "card-list":
      return (
        <div className="grid w-full max-w-md gap-2.5">
          {SAMPLE_PROJECTS.map((project) => (
            <Card key={project.id} size="sm">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{project.name}</CardTitle>
                  <Badge variant="secondary">{project.status}</Badge>
                </div>
                <CardDescription>{project.owner}</CardDescription>
              </CardHeader>
              <CardFooter>
                <div className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>Updated {project.updated}</span>
                  <Button size="xs" variant="ghost" onClick={ctx.onSave}>
                    Open
                  </Button>
                </div>
              </CardFooter>
            </Card>
          ))}
        </div>
      )

    case "data-table":
      return (
        <div className="w-full overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Project</th>
                <th className="px-3 py-2 font-medium">Owner</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {SAMPLE_PROJECTS.map((project) => (
                <tr key={project.id} className="hover:bg-muted/20">
                  <td className="px-3 py-2 font-medium text-foreground">
                    {project.name}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {project.owner}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant="secondary">{project.status}</Badge>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {project.updated}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-muted/30 text-xs text-muted-foreground">
                <td colSpan={4} className="px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span>Showing {SAMPLE_PROJECTS.length} projects</span>
                    <span>Synced live</span>
                  </div>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )

    case "split-workbench": {
      const active =
        SAMPLE_PROJECTS.find((item) => item.id === ctx.selectedProject) ??
        SAMPLE_PROJECTS[0]!
      return (
        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="flex flex-col gap-1 rounded-xl border border-border bg-card p-2 sm:col-span-5">
            {SAMPLE_PROJECTS.map((project) => {
              const isSelected = project.id === active.id
              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    ctx.onSelectProject(project.id)
                  }}
                  className={`flex flex-col items-start rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                    isSelected
                      ? "bg-accent font-medium text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  }`}
                >
                  <span>{project.name}</span>
                  <span className="text-xs opacity-75">{project.status}</span>
                </button>
              )
            })}
          </div>
          <div className="sm:col-span-7">
            <Card size="sm">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{active.name}</CardTitle>
                  <Badge variant="outline">{active.status}</Badge>
                </div>
                <CardDescription>
                  Owned by {active.owner} · Updated {active.updated}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">
                  Two-pane desktop workbench rendered only on wide breakpoints.
                </p>
              </CardContent>
              <CardFooter>
                <div className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>Updated {active.updated}</span>
                  <Button size="xs" variant="outline" onClick={ctx.onSave}>
                    Save changes
                  </Button>
                </div>
              </CardFooter>
            </Card>
          </div>
        </div>
      )
    }

    case "inline-panel":
      return (
        <Card size="sm" className="w-full max-w-md">
          <CardHeader>
            <CardTitle>
              <span className="inline-flex items-center gap-1.5">
                <SparklesIcon aria-hidden="true" className="size-4" />
                Inline workspace settings
              </span>
            </CardTitle>
            <CardDescription>
              Embedded directly in layout with 0 B overlay overhead.
            </CardDescription>
          </CardHeader>
          <CardContent>{formBody}</CardContent>
          <CardFooter>
            <div className="flex w-full items-center justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  ctx.onProjectNameChange("Systheme Studio")
                }}
              >
                Reset
              </Button>
              <Button size="sm" onClick={ctx.onSave}>
                Save changes
              </Button>
            </div>
          </CardFooter>
        </Card>
      )

    case "command-panel":
      return (
        <div className="flex w-full max-w-md flex-col gap-2">
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs">
            <CommandPanel
              items={COMMAND_ITEMS}
              itemToStringValue={(item) => item.label}
            >
              <CommandPanelInput placeholder="Search workspace actions..." />
              <CommandPanelList className="max-h-44">
                <CommandPanelEmpty>No matching action.</CommandPanelEmpty>
                <CommandPanelCollection>
                  {(item: CommandActionItem) => (
                    <CommandPanelItem
                      key={item.value}
                      value={item}
                      onClick={() => {
                        ctx.onSelectCommand(item.label)
                      }}
                    >
                      <span>{item.label}</span>
                      <span className="ml-auto text-xs text-muted-foreground">
                        {item.hint}
                      </span>
                    </CommandPanelItem>
                  )}
                </CommandPanelCollection>
              </CommandPanelList>
            </CommandPanel>
            <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
              <span>{COMMAND_ITEMS.length} commands</span>
              <span className="font-mono">↑↓ · ↵</span>
            </div>
          </div>
          {ctx.lastCommand !== null ? (
            <p className="text-xs text-muted-foreground">
              Last action:{" "}
              <span className="font-medium text-foreground">
                {ctx.lastCommand}
              </span>
            </p>
          ) : null}
        </div>
      )

    case "none":
      return null
  }
}

interface AdaptiveBuilderInnerStageProps {
  readonly config: AdaptiveBuilderConfig
  readonly activeBreakpoint: Breakpoint
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
}

function AdaptiveBuilderInnerStage({
  config,
  activeBreakpoint,
  onSwitchBreakpoint,
}: AdaptiveBuilderInnerStageProps) {
  const overlay = useAdaptiveOverlay()
  const drilldown = useDrilldown<BuilderDrilldownView>({ defaultView: "root" })
  const section = useAdaptiveSelection<string>("overview")
  const [projectName, setProjectName] = useState("Systheme Studio")
  const [savedCount, setSavedCount] = useState(0)
  const [pushEnabled, setPushEnabled] = useState(true)
  const [quietEnabled, setQuietEnabled] = useState(true)
  const [selectedProject, setSelectedProject] = useState("systheme-core")
  const [lastCommand, setLastCommand] = useState<string | null>(null)

  const hasOverlay = configUsesOverlay(config)
  const syncOverlay = hasOverlay && config.includeOverlaySync
  const useDrilldownFlow =
    configSupportsDrilldown(config) && Boolean(config.includeDrilldown)
  const hasSelection = configUsesSelection(config)

  const explicitOverlayBreakpoints = useMemo(
    () =>
      BUILDER_BREAKPOINTS.filter((bp) => {
        const entry = config.tiers[bp]
        return entry !== null
      }),
    [config.tiers],
  )

  const ctx = {
    overlay,
    syncOverlay,
    drilldown,
    useDrilldownFlow,
    pushEnabled,
    onPushEnabledChange: setPushEnabled,
    quietEnabled,
    onQuietEnabledChange: setQuietEnabled,
    section,
    projectName,
    onProjectNameChange: setProjectName,
    savedCount,
    onSave: () => {
      setSavedCount((prev) => prev + 1)
    },
    selectedProject,
    onSelectProject: setSelectedProject,
    lastCommand,
    onSelectCommand: setLastCommand,
    activeBreakpoint,
    explicitOverlayBreakpoints,
    onSwitchBreakpoint,
  }

  const branchProps: Partial<Record<Breakpoint, ReactNode>> = {}
  for (const bp of BUILDER_BREAKPOINTS) {
    const entry = config.tiers[bp]
    if (entry !== null) {
      branchProps[bp] = renderStageBranch(entry, ctx)
    }
  }

  const rendered = (
    <Adaptive
      key={syncOverlay ? "synced" : "stateless"}
      overlay={syncOverlay ? overlay : undefined}
      base={branchProps.base}
      sm={branchProps.sm}
      md={branchProps.md}
      lg={branchProps.lg}
      xl={branchProps.xl}
      {...(branchProps["2xl"] !== undefined
        ? { "2xl": branchProps["2xl"] }
        : {})}
    />
  )

  return (
    <div
      data-testid="adaptive-builder-live-output"
      className="flex min-h-56 w-full flex-col items-center justify-center gap-4 p-5"
    >
      <div className="flex w-full items-center justify-center">
        {rendered === null ? (
          <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
            Renders <code className="font-mono text-foreground">null</code> at
            this breakpoint
          </div>
        ) : (
          rendered
        )}
      </div>

      {syncOverlay || useDrilldownFlow || hasSelection ? (
        <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
          {syncOverlay ? (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono">
              overlay.open: {String(overlay.open)}
            </span>
          ) : null}
          {useDrilldownFlow ? (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono">
              drilldown: {drilldown.currentView} (depth {drilldown.depth})
            </span>
          ) : null}
          {hasSelection ? (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono">
              section.value: &quot;{String(section.value)}&quot;
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export interface AdaptiveBuilderStageProps {
  readonly config: AdaptiveBuilderConfig
  readonly simulationMode: "simulated" | "window"
  readonly simulatedBreakpoint: Breakpoint
  readonly onSwitchBreakpoint?: ((bp: Breakpoint) => void) | undefined
}

function isAdaptiveBuilderConfig(
  value: unknown,
): value is AdaptiveBuilderConfig {
  if (typeof value !== "object" || value === null) {
    return false
  }
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.includeOverlaySync === "boolean" &&
    (candidate.includeDrilldown === undefined ||
      typeof candidate.includeDrilldown === "boolean") &&
    typeof candidate.tiers === "object" &&
    candidate.tiers !== null
  )
}

/**
 * Live iframe stage rendered at `/preview/adaptive-builder`.
 * Uses the real iframe viewport (`window.matchMedia` via parent `ResponsiveProvider`)
 * and syncs `AdaptiveBuilderConfig` live over same-origin `postMessage`.
 */
export function AdaptiveBuilderPreviewFrame() {
  const [config, setConfig] = useState<AdaptiveBuilderConfig>(
    INITIAL_ADAPTIVE_BUILDER_CONFIG,
  )

  useEffect(() => {
    if (typeof window === "undefined") {
      return
    }
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) {
        return
      }
      if (window.parent !== window && event.source !== window.parent) {
        return
      }
      const data = event.data as
        | { readonly type?: unknown; readonly payload?: unknown }
        | null
        | undefined
      if (
        data?.type === "systheme:preview-custom-payload" &&
        isAdaptiveBuilderConfig(data.payload)
      ) {
        setConfig(data.payload)
      }
    }

    window.addEventListener("message", handleMessage)
    return () => {
      window.removeEventListener("message", handleMessage)
    }
  }, [])

  return (
    <AdaptiveBuilderInnerStage
      config={config}
      activeBreakpoint="base"
      onSwitchBreakpoint={undefined}
    />
  )
}

export function AdaptiveBuilderStage({
  config,
  simulationMode,
  simulatedBreakpoint,
  onSwitchBreakpoint,
}: AdaptiveBuilderStageProps) {
  const providerBreakpoints = useMemo(
    () =>
      simulationMode === "simulated"
        ? buildSimulatedBreakpoints(simulatedBreakpoint)
        : getRealBreakpoints(),
    [simulatedBreakpoint, simulationMode],
  )

  return (
    <ResponsiveProvider
      breakpoints={providerBreakpoints}
      ssrBreakpoint={simulatedBreakpoint}
    >
      <AdaptiveBuilderInnerStage
        config={config}
        activeBreakpoint={simulatedBreakpoint}
        onSwitchBreakpoint={
          simulationMode === "simulated" ? onSwitchBreakpoint : undefined
        }
      />
    </ResponsiveProvider>
  )
}
