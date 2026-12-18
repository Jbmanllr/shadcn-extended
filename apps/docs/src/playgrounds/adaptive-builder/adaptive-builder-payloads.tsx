"use client"

import { useRef, type ReactNode } from "react"
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { cn } from "cn"
import {
  ArchiveIcon,
  CheckIcon,
  DownloadIcon,
  MousePointerIcon,
  ShieldAlertIcon,
  SmartphoneIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react"

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
import {
  CommandPanel,
  CommandPanelCollection,
  CommandPanelEmpty,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/shadcn-extended/command-panel"
import { DateField } from "@/components/ui/shadcn-extended/date-field"
import {
  DatePicker,
  DatePickerCalendar,
  DatePickerField,
  DatePickerPanel,
} from "@/components/ui/shadcn-extended/date-picker"
import {
  DateRangePicker,
  DateRangePickerCalendar,
  DateRangePickerField,
  DateRangePickerPanel,
} from "@/components/ui/shadcn-extended/date-range-picker"
import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerOccurrence,
  DateTimePickerPanel,
  DateTimePickerTimeField,
  DateTimePickerTimeSlots,
} from "@/components/ui/shadcn-extended/date-time-picker"
import {
  Drilldown,
  DrilldownTrigger,
  DrilldownView,
} from "@/components/ui/shadcn-extended/drilldown"
import {
  FacetedFilterClear,
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterSelectAll,
} from "@/components/ui/shadcn-extended/faceted-filter"
import { MenuList } from "@/components/ui/shadcn-extended/menu-list"
import { NavList } from "@/components/ui/shadcn-extended/nav-list"
import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
} from "@/components/ui/shadcn-extended/scroll-progress"
import { TimeField } from "@/components/ui/shadcn-extended/time-field"
import {
  TimePicker,
  TimePickerField,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/shadcn-extended/time-picker"
import { TimeRangePicker } from "@/components/ui/shadcn-extended/time-range-picker"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { EdgeDirection } from "@/lib/responsive-engine"

import { calendarProps } from "../../recipes/examples/choose-date"
import {
  COMMAND_ITEMS,
  type CommandActionItem,
} from "./adaptive-builder-catalog"
import {
  FRAMEWORK_OPTIONS,
  INITIAL_PROJECT,
  isPanel,
  SAMPLE_PROJECTS,
  WORKSPACE_SECTIONS,
  type StudioPairPlan,
} from "./adaptive-builder-model"
import {
  formatDateRangeShort,
  formatDateShort,
  formatDateTimeShort,
  formatPickerDates,
  formatTimeRangeShort,
  formatTimeShort,
  menuStatusLabel,
  STUDIO_BREADCRUMB_ITEMS,
  type StudioPayloadSession,
} from "./adaptive-builder-session"
import {
  FACET_ITEMS,
  SharedMenuItems,
  SharedNavItems,
  StagedDraftBanner,
  StudioBreadcrumbTrailHost,
  StudioCollapsedBreadcrumbMenuList,
  StudioReadoutFrame,
  StudioReadoutText,
  StudioSelectableRows,
  StudioTimeRangePanel,
} from "./adaptive-builder-session-ui"
import { STUDIO_TIMES } from "./adaptive-builder-temporal"
import {
  BULK_ACTIONS_SPEC,
  BY_INPUT_SPEC,
  COMMAND_PANEL_SPEC,
  DRILLDOWN_SPEC,
  FACETED_FILTER_SPEC,
  FRAMEWORK_PICKER_SPEC,
  PROJECT_FORM_SPEC,
  PROJECT_VIEWS_SPEC,
  SCROLL_PROGRESS_SPEC,
  SECTION_VIEWS_SPEC,
  TEMPORAL_FIELD_SPECS,
} from "./definitions/payload-specs"
import {
  PREVIEW_CHAPTERS,
  PreviewChapterCards,
} from "./menus-nav/reading-chapters"
import { NavbarMiniPreview } from "./menus-nav/reading-navbar"

function StudioFormBody({
  session,
}: {
  readonly session: StudioPayloadSession
}) {
  return (
    <form
      data-adaptive-scroll={PROJECT_FORM_SPEC.scrollAttr}
      className={PROJECT_FORM_SPEC.className}
      id={session.projectFormId}
      onSubmit={(event) => {
        event.preventDefault()
        session.patch((prev) => ({ savedCount: prev.savedCount + 1 }))
      }}
    >
      <FieldGroup>
        {PROJECT_FORM_SPEC.fields.map(({ suffix, label, name }) => {
          const id = session.projectFormId + suffix
          return (
            <Field key={id}>
              <FieldLabel htmlFor={id}>{label}</FieldLabel>
              <Input
                id={id}
                name={name}
                value={session.state[name]}
                onChange={(event) =>
                  session.patch({ [name]: event.target.value })
                }
              />
            </Field>
          )
        })}
        <FieldDescription role="status">
          {session.state.savedCount > 0
            ? `Saved (${session.state.savedCount})`
            : PROJECT_FORM_SPEC.idleHint}
        </FieldDescription>
      </FieldGroup>
    </form>
  )
}

function ScrollProgressMiniPreview({ edge }: { readonly edge: EdgeDirection }) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const isVertical = edge === "left" || edge === "right"
  return (
    <ScrollProgress container={scrollRef}>
      <div className="flex w-full max-w-xl flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Scroll container ({edge} edge)
          </span>
          <ScrollProgressRing size="sm" aria-label="Studio scroll ring">
            <ScrollProgressValue />
          </ScrollProgressRing>
        </div>
        <ScrollProgressSegments
          segments={PREVIEW_CHAPTERS.length}
          position="static"
          size="sm"
          aria-label="Studio chapter progress"
        />
        <div className="relative overflow-hidden rounded-xl border border-border bg-card">
          {isVertical ? (
            <ScrollProgressBar
              edge={edge}
              position="static"
              size="sm"
              aria-label="Studio vertical scroll progress"
              className={cn(
                "absolute inset-y-0 z-10",
                edge === "left" ? "start-0" : "end-0",
              )}
            />
          ) : null}
          <div
            ref={scrollRef}
            role="region"
            tabIndex={0}
            aria-label={SCROLL_PROGRESS_SPEC.regionAriaLabel}
            className={SCROLL_PROGRESS_SPEC.regionClassName}
          >
            {edge === "top" ? (
              <ScrollProgressBar
                edge="top"
                position="sticky"
                size="sm"
                aria-label="Studio top scroll progress"
              />
            ) : null}
            <PreviewChapterCards muted />
            {edge === "bottom" ? (
              <ScrollProgressBar
                edge="bottom"
                position="sticky"
                size="sm"
                aria-label="Studio bottom scroll progress"
              />
            ) : null}
          </div>
        </div>
      </div>
    </ScrollProgress>
  )
}

function ProjectSummaryCard({
  project,
  badgeVariant,
  description,
  body,
  action,
}: {
  readonly project: (typeof SAMPLE_PROJECTS)[number]
  readonly badgeVariant: "default" | "secondary" | "outline"
  readonly description: string
  readonly body?: string | undefined
  readonly action: ReactNode
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{project.name}</CardTitle>
          <Badge variant={badgeVariant}>{project.status}</Badge>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      {body !== undefined ? (
        <CardContent>
          <p className="text-xs text-muted-foreground">{body}</p>
        </CardContent>
      ) : null}
      <CardFooter>
        <div className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>Updated {project.updated}</span>
          {action}
        </div>
      </CardFooter>
    </Card>
  )
}

function StudioProjectView({
  kind,
  session,
  isInline,
}: {
  readonly kind: "card-list" | "data-table" | "split-workbench"
  readonly session: StudioPayloadSession
  readonly isInline: boolean
}) {
  const selectProject = (id: string) => session.patch({ selectedProject: id })
  const save = () => session.patch((p) => ({ savedCount: p.savedCount + 1 }))

  if (kind === "card-list") {
    return (
      <div
        className={cn("grid w-full gap-2.5", isInline ? "max-w-md" : "py-1")}
      >
        {SAMPLE_PROJECTS.map((project) => {
          const selected = project.id === session.state.selectedProject
          return (
            <ProjectSummaryCard
              key={project.id}
              project={project}
              badgeVariant={selected ? "default" : "secondary"}
              description={project.owner}
              action={
                <Button
                  size="xs"
                  className={isInline ? undefined : "min-h-11"}
                  variant={selected ? "secondary" : "ghost"}
                  aria-label={
                    (selected ? "Selected " : "Select ") + project.name
                  }
                  aria-pressed={selected}
                  onClick={() => selectProject(project.id)}
                >
                  {selected ? "Selected" : "Select"}
                </Button>
              }
            />
          )
        })}
      </div>
    )
  }

  if (kind === "data-table") {
    const cellClassName = isInline
      ? undefined
      : "@max-[26rem]:whitespace-normal"
    return (
      <div className="flex w-full flex-col gap-2.5">
        <div
          className={
            isInline
              ? "w-full rounded-xl border border-border bg-card"
              : "@container w-full"
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                {PROJECT_VIEWS_SPEC.tableHeaders.map((heading) => (
                  <TableHead className={cellClassName} key={heading}>
                    {heading}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {SAMPLE_PROJECTS.map((project) => {
                const selected = project.id === session.state.selectedProject
                return (
                  <TableRow
                    key={project.id}
                    data-state={selected ? "selected" : undefined}
                  >
                    <TableCell className={cellClassName}>
                      <Button
                        type="button"
                        size="xs"
                        className={
                          isInline
                            ? undefined
                            : "min-h-11 @max-[26rem]:h-auto @max-[26rem]:whitespace-normal"
                        }
                        variant={selected ? "secondary" : "ghost"}
                        aria-pressed={selected}
                        onClick={() => selectProject(project.id)}
                      >
                        {selected ? (
                          <CheckIcon
                            aria-hidden="true"
                            data-icon="inline-start"
                          />
                        ) : null}
                        {project.name}
                      </Button>
                    </TableCell>
                    <TableCell className={cellClassName}>
                      {project.owner}
                    </TableCell>
                    <TableCell className={cellClassName}>
                      <Badge variant="secondary">{project.status}</Badge>
                    </TableCell>
                    <TableCell className={cellClassName}>
                      {project.updated}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    )
  }

  const active =
    SAMPLE_PROJECTS.find((item) => item.id === session.state.selectedProject) ??
    SAMPLE_PROJECTS[0]!
  return (
    <div className="@container flex w-full flex-col gap-2.5">
      <div className={PROJECT_VIEWS_SPEC.splitGridClassName}>
        <div
          className={cn(
            "flex min-w-0 flex-col gap-1 @min-[32rem]:col-span-5",
            isInline
              ? "rounded-xl border border-border bg-card p-2"
              : "@min-[32rem]:rounded-xl @min-[32rem]:border @min-[32rem]:border-border @min-[32rem]:bg-card @min-[32rem]:p-2",
          )}
        >
          {SAMPLE_PROJECTS.map((project) => {
            const selected = project.id === active.id
            return (
              <Button
                key={project.id}
                type="button"
                size="sm"
                variant={selected ? "secondary" : "ghost"}
                aria-pressed={selected}
                onClick={() => selectProject(project.id)}
                className={cn(
                  "w-full justify-between",
                  !isInline && "min-h-11",
                )}
              >
                <span className="truncate">{project.name}</span>
                <Badge variant={selected ? "default" : "outline"}>
                  {project.status}
                </Badge>
              </Button>
            )
          })}
        </div>
        <div className="@min-[32rem]:col-span-7">
          <ProjectSummaryCard
            project={active}
            badgeVariant="outline"
            description={`Owned by ${active.owner} · Updated ${active.updated}`}
            body="Two-pane workbench sharing selected project across Card List and Data Table."
            action={
              <Button
                size="xs"
                variant="outline"
                className={isInline ? undefined : "min-h-11"}
                onClick={save}
              >
                {session.state.savedCount
                  ? `Saved (${session.state.savedCount})`
                  : "Save changes"}
              </Button>
            }
          />
        </div>
      </div>
    </div>
  )
}

function StudioSectionsView({
  mode,
  orientation,
  session,
  isInline,
  inPanel,
}: {
  readonly mode: "accordion" | "tabs"
  readonly orientation: "horizontal" | "vertical"
  readonly session: StudioPayloadSession
  readonly isInline: boolean
  readonly inPanel: boolean
}) {
  const { section } = session
  const items = WORKSPACE_SECTIONS
  const advance = () =>
    section.setValue(
      section.value === "overview"
        ? "members"
        : section.value === "members"
          ? "billing"
          : "overview",
    )
  const inner = (
    <>
      {mode === "accordion" ? (
        <Accordion {...section.accordion}>
          {items.map(([value, label, body]) => (
            <AccordionItem key={value} value={value}>
              <AccordionTrigger className={inPanel ? "min-h-11" : undefined}>
                {label}
              </AccordionTrigger>
              <AccordionContent>{body}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      ) : (
        <TabsPrimitive.Root
          {...section.tabs}
          data-slot="tabs"
          orientation={orientation}
          className={SECTION_VIEWS_SPEC.tabsRootClassName}
        >
          <TabsList
            className={
              inPanel
                ? orientation === "vertical"
                  ? "min-w-24"
                  : "w-full group-data-horizontal/tabs:h-auto"
                : undefined
            }
          >
            {items.map(([value, label]) => (
              <TabsTrigger
                key={value}
                value={value}
                className={
                  inPanel
                    ? "min-h-11 min-w-0 wrap-anywhere whitespace-normal"
                    : undefined
                }
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {items.map(([value, , body]) => (
            <TabsContent key={value} value={value}>
              <div
                className={cn(
                  "text-sm text-muted-foreground",
                  isInline &&
                    "rounded-lg border border-border/60 bg-muted/30 p-3",
                )}
              >
                {body}
              </div>
            </TabsContent>
          ))}
        </TabsPrimitive.Root>
      )}
      <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
        <span>
          Active:{" "}
          <strong className="text-foreground">{String(section.value)}</strong>
        </span>
        <Button
          size="xs"
          variant="outline"
          className={inPanel ? "min-h-11" : undefined}
          onClick={advance}
        >
          {SECTION_VIEWS_SPEC.advanceLabel[mode]}
        </Button>
      </div>
    </>
  )
  return isInline ? (
    <div
      className={cn(
        "w-full rounded-xl border border-border bg-card",
        mode === "accordion" ? "max-w-md p-3" : "max-w-lg p-4",
      )}
    >
      {inner}
    </div>
  ) : (
    <div className="flex flex-col gap-2.5 py-1">{inner}</div>
  )
}

function StudioDrilldownStack({
  session,
}: {
  readonly session: StudioPayloadSession
}) {
  const toggleRow = (
    id: string,
    label: string,
    key: "pushEnabled" | "quietEnabled" | "twoFactorEnabled",
  ) => (
    <Field orientation="horizontal" className="min-h-11">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Switch
        id={id}
        checked={session.state[key]}
        onCheckedChange={(checked) => session.patch({ [key]: checked })}
      />
    </Field>
  )
  return (
    <Drilldown controller={session.drilldown}>
      <DrilldownView id="root">
        <StudioFormBody session={session} />
        <div className="flex flex-col gap-1 border-t border-border pt-2">
          {DRILLDOWN_SPEC.rootTriggers.map(({ to, label }) => (
            <DrilldownTrigger key={to} to={to}>
              {label}
            </DrilldownTrigger>
          ))}
        </div>
      </DrilldownView>
      {DRILLDOWN_SPEC.views.map((view) => (
        <DrilldownView
          key={view.id}
          id={view.id}
          title={view.title}
          description={view.description}
          backLabel={view.backLabel}
        >
          <div className="flex flex-col gap-2 py-1">
            {view.toggle
              ? toggleRow(
                  view.toggle.liveInputId,
                  view.toggle.label,
                  view.toggle.liveKey,
                )
              : null}
            {view.trigger ? (
              <DrilldownTrigger to={view.trigger.to}>
                {view.trigger.label}
              </DrilldownTrigger>
            ) : null}
          </div>
        </DrilldownView>
      ))}
    </Drilldown>
  )
}

function StudioBulkActionButtons({
  session,
  closeAfterAction,
}: {
  readonly session: StudioPayloadSession
  readonly closeAfterAction: boolean
}) {
  const disabled = session.state.selectedDocIds.length === 0
  const run = (label?: string) => {
    session.patch((prev) => ({
      lastBulkAction: label
        ? `${label} (${prev.selectedDocIds.length})`
        : prev.lastBulkAction,
      selectedDocIds: [],
    }))
    if (closeAfterAction) session.closeOverlay()
  }
  const icons = {
    Archive: ArchiveIcon,
    Export: DownloadIcon,
    Delete: Trash2Icon,
  } as const
  return (
    <div
      className={
        closeAfterAction
          ? BULK_ACTIONS_SPEC.overlayGridClassName
          : "flex flex-wrap items-center gap-2"
      }
    >
      {BULK_ACTIONS_SPEC.actions.map(({ label, result, variant }) => {
        const Icon = icons[label]
        return (
          <Button
            key={label}
            type="button"
            size="sm"
            variant={variant}
            disabled={disabled}
            onClick={() => run(result)}
          >
            <Icon aria-hidden="true" data-icon="inline-start" />
            {label}
          </Button>
        )
      })}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => run()}
      >
        {BULK_ACTIONS_SPEC.clearLabel}
      </Button>
    </div>
  )
}

export function renderContentBody(
  plan: StudioPairPlan,
  stagedActive: boolean,
  session: StudioPayloadSession,
  presentation: "overlay" | "inline",
): ReactNode {
  const { pair } = plan
  const contentId = pair.content.id
  const isInline = presentation === "inline"
  const inPanel = isPanel(pair.container)
  const hookStaged = plan.stagedBinding === "hook" && stagedActive
  const stagedSummary = hookStaged ? session.getStagedSummary(contentId) : null
  const stagedBanner =
    stagedSummary !== null ? (
      <StagedDraftBanner summary={stagedSummary} />
    ) : null

  const frame = (
    inlineClassName: string,
    label: string,
    metaValue: string,
    node: ReactNode,
    mono = false,
  ) => (
    <StudioReadoutFrame
      label={label}
      value={metaValue}
      mono={mono}
      showReadout={isInline}
      banner={stagedBanner}
      className={cn(
        "gap-2.5",
        contentId === "faceted-filter" && "min-h-0",
        isInline ? inlineClassName : "py-1",
      )}
    >
      {node}
    </StudioReadoutFrame>
  )

  switch (contentId) {
    case "form":
      return isInline ? (
        <Card size="sm" className="w-full max-w-md">
          <CardHeader>
            <CardTitle>
              <span className="inline-flex items-center gap-1.5">
                <SparklesIcon aria-hidden="true" className="size-4" />
                {PROJECT_FORM_SPEC.inlineTitle}
              </span>
            </CardTitle>
            <CardDescription>
              Embedded directly in layout with 0 B overlay overhead.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StudioFormBody session={session} />
          </CardContent>
          <CardFooter>
            <div className="flex w-full items-center justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  session.patch({ projectName: INITIAL_PROJECT.projectName })
                }
              >
                {PROJECT_FORM_SPEC.resetLabel}
              </Button>
              <Button size="sm" type="submit" form={session.projectFormId}>
                {PROJECT_FORM_SPEC.saveLabel}
              </Button>
            </div>
          </CardFooter>
        </Card>
      ) : (
        <StudioFormBody session={session} />
      )

    case "drilldown":
      return isInline ? (
        <Card size="sm" className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Workspace settings</CardTitle>
            <CardDescription>
              Multi-view useDrilldown() stack in inline flow.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StudioDrilldownStack session={session} />
          </CardContent>
        </Card>
      ) : (
        <StudioDrilldownStack session={session} />
      )

    case "command-panel":
      return (
        <div
          className={cn(
            "flex flex-col gap-2.5",
            isInline ? "w-full max-w-md" : "py-1",
          )}
        >
          <div
            className={
              isInline
                ? "overflow-hidden rounded-xl border border-border bg-card shadow-2xs"
                : undefined
            }
          >
            <CommandPanel
              {...session.queries.commandProps}
              items={COMMAND_ITEMS}
              itemToStringValue={(i) => i.label}
            >
              <CommandPanelInput
                data-adaptive-focus={COMMAND_PANEL_SPEC.inputFocusKey}
                aria-label={COMMAND_PANEL_SPEC.inputAriaLabel}
                placeholder={COMMAND_PANEL_SPEC.inputPlaceholder}
              />
              <CommandPanelList className="max-h-44">
                <CommandPanelCollection>
                  {(item: CommandActionItem) => (
                    <CommandPanelItem
                      key={item.value}
                      className="[content-visibility:visible]"
                      value={item}
                      onClick={() => session.patch({ lastCommand: item.label })}
                    >
                      <span>{item.label}</span>
                      <span className="ms-auto text-xs text-muted-foreground">
                        {item.hint}
                      </span>
                    </CommandPanelItem>
                  )}
                </CommandPanelCollection>
              </CommandPanelList>
              <CommandPanelEmpty>
                {COMMAND_PANEL_SPEC.emptyText}
              </CommandPanelEmpty>
            </CommandPanel>
            {isInline ? (
              <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
                <span>{COMMAND_ITEMS.length} commands</span>
                <span className="font-mono">↑↓ · ↵</span>
              </div>
            ) : null}
          </div>
          {session.state.lastCommand !== null ? (
            <StudioReadoutText
              label="Last command"
              value={session.state.lastCommand}
            />
          ) : null}
        </div>
      )

    case "alert-confirm":
      return isInline ? (
        <Card size="sm" className="w-full max-w-md">
          <CardHeader>
            <CardTitle>
              <span className="inline-flex items-center gap-1.5">
                <ShieldAlertIcon
                  aria-hidden="true"
                  className="size-4 text-destructive"
                />
                Delete &ldquo;{session.state.projectName}&rdquo;?
              </span>
            </CardTitle>
            <CardDescription>
              This permanently removes the project and its deployments.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {session.state.confirmedCount > 0
                  ? `Confirmed (${session.state.confirmedCount})`
                  : "Inline destructive confirmation"}
              </span>
              <Button
                size="sm"
                variant="destructive"
                onClick={() =>
                  session.patch((p) => ({
                    confirmedCount: p.confirmedCount + 1,
                  }))
                }
              >
                Delete
              </Button>
            </div>
          </CardFooter>
        </Card>
      ) : (
        <div className="flex flex-col gap-3 py-1">
          <p className="text-sm text-muted-foreground">
            This permanently removes{" "}
            <strong className="font-medium text-foreground">
              {session.state.projectName}
            </strong>{" "}
            and all associated deployments.
          </p>
          {session.state.confirmedCount > 0 ? (
            <Badge variant="outline">
              Confirmed {session.state.confirmedCount} time
              {session.state.confirmedCount === 1 ? "" : "s"}
            </Badge>
          ) : null}
        </div>
      )

    case "faceted-filter": {
      const binding = session.bindStaged("faceted-filter", hookStaged)
      return frame(
        "w-full max-w-sm",
        "Active",
        binding.committed.join(", ") || "None",
        <FacetedFilterInline
          {...session.queries.facetProps}
          title={FACETED_FILTER_SPEC.title}
          className={inPanel ? "min-h-60" : undefined}
          items={FACET_ITEMS}
          value={binding.value}
          onValueChange={binding.onChange}
        >
          <FacetedFilterInput
            data-adaptive-focus={FACETED_FILTER_SPEC.searchFocusKey}
            placeholder={FACETED_FILTER_SPEC.searchPlaceholder}
          />
          <FacetedFilterSelectAll />
          <FacetedFilterList>
            {(item) => (
              <FacetedFilterItem
                key={item.value}
                value={item.value}
                count={item.count}
              >
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
          <FacetedFilterEmpty>
            {FACETED_FILTER_SPEC.emptyText}
          </FacetedFilterEmpty>
          <FacetedFilterFooter>
            <FacetedFilterClear />
          </FacetedFilterFooter>
        </FacetedFilterInline>,
      )
    }

    case "combobox": {
      const binding = session.bindStaged("framework", hookStaged)
      return frame(
        "w-full max-w-xs",
        "Selected",
        binding.committed ?? "None",
        <div
          className={cn(
            "flex min-h-0 flex-col gap-2",
            isInline && "rounded-lg border border-border bg-card p-2",
          )}
        >
          <Combobox
            {...session.queries.inlineFrameworkProps}
            inline
            open
            items={FRAMEWORK_OPTIONS}
            value={binding.value}
            onValueChange={(next) => {
              binding.onChange(typeof next === "string" ? next : null)
              if (!hookStaged && !isInline) session.closeOverlay()
            }}
          >
            <ComboboxInput
              aria-label={FRAMEWORK_PICKER_SPEC.ariaLabel}
              data-adaptive-focus={FRAMEWORK_PICKER_SPEC.focusKey}
              data-adaptive-inline=""
              placeholder={FRAMEWORK_PICKER_SPEC.searchPlaceholder}
              showTrigger={false}
              className={
                inPanel ? "min-h-11 w-full [&_input]:min-h-11" : "w-full"
              }
            />
            <ComboboxEmpty className="flex empty:hidden">
              {FRAMEWORK_PICKER_SPEC.emptyText}
            </ComboboxEmpty>
            <ComboboxList
              className={
                inPanel ? "min-h-0 max-h-[min(14.25rem,45dvh)]" : "max-h-40"
              }
            >
              {(item: string) => (
                <ComboboxItem
                  key={item}
                  value={item}
                  className={inPanel ? "min-h-11" : undefined}
                >
                  {item}
                </ComboboxItem>
              )}
            </ComboboxList>
          </Combobox>
        </div>,
      )
    }

    case "select": {
      const binding = session.bindStaged("framework", hookStaged)
      return frame(
        "w-full max-w-xs",
        "Selected",
        binding.committed ?? "None",
        <div
          className={
            isInline
              ? "rounded-lg border border-border bg-card p-2.5"
              : undefined
          }
        >
          <RadioGroup
            aria-label={FRAMEWORK_PICKER_SPEC.ariaLabel}
            value={binding.value ?? FRAMEWORK_OPTIONS[0]!}
            onValueChange={(next) => {
              if (typeof next !== "string") return
              binding.onChange(next)
              if (!hookStaged && !isInline) session.closeOverlay()
            }}
          >
            {FRAMEWORK_OPTIONS.map((option) => (
              <FieldLabel
                key={option}
                className={
                  inPanel ? "min-h-11 w-full cursor-pointer" : "cursor-pointer"
                }
              >
                <RadioGroupItem aria-label={option} value={option} />
                {option}
              </FieldLabel>
            ))}
          </RadioGroup>
        </div>,
      )
    }

    case "calendar":
    case "calendar-range": {
      const isRange = contentId === "calendar-range"
      const single = session.bindStaged("calendar", hookStaged)
      const range = session.bindStaged("calendar-range", hookStaged)
      return frame(
        "items-center",
        "Selected",
        isRange
          ? formatDateRangeShort(range.committed)
          : formatDateShort(single.committed),
        <div
          data-slot="card-content"
          className={cn(
            "flex flex-col items-center",
            isInline ? "rounded-xl border border-border bg-card p-1" : "",
          )}
        >
          {isRange ? (
            <Calendar
              {...calendarProps(inPanel)}
              month={session.state.calendarMonth}
              onMonthChange={(calendarMonth) =>
                session.patch({ calendarMonth })
              }
              mode="range"
              selected={range.value}
              onSelect={range.onChange}
            />
          ) : (
            <Calendar
              {...calendarProps(inPanel)}
              month={session.state.calendarMonth}
              onMonthChange={(calendarMonth) =>
                session.patch({ calendarMonth })
              }
              mode="single"
              selected={single.value}
              onSelect={(next) => {
                single.onChange(next)
                if (!hookStaged && !isInline) session.closeOverlay()
              }}
            />
          )}
        </div>,
      )
    }

    case "date-field":
    case "date-picker": {
      const binding = session.bindStaged("date-picker", hookStaged)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        binding.committed?.toString() ?? "None",
        contentId === "date-field" ? (
          <DateField
            aria-label={TEMPORAL_FIELD_SPECS.dateFieldAriaLabel}
            value={binding.value}
            onChange={binding.onChange}
          />
        ) : (
          <DatePicker value={binding.value} onValueChange={binding.onChange}>
            <DatePickerPanel>
              <DatePickerField
                aria-label={TEMPORAL_FIELD_SPECS.dateFieldAriaLabel}
              />
              <DatePickerCalendar />
            </DatePickerPanel>
          </DatePicker>
        ),
        true,
      )
    }

    case "date-range-picker": {
      const binding = session.bindStaged("date-range-picker", hookStaged)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        formatPickerDates(binding.committed),
        <DateRangePicker value={binding.value} onValueChange={binding.onChange}>
          <DateRangePickerPanel>
            <DateRangePickerField
              bound="start"
              aria-label={TEMPORAL_FIELD_SPECS.dateRangeStartAriaLabel}
            />
            <DateRangePickerField
              bound="end"
              aria-label={TEMPORAL_FIELD_SPECS.dateRangeEndAriaLabel}
            />
            <DateRangePickerCalendar />
          </DateRangePickerPanel>
        </DateRangePicker>,
        true,
      )
    }

    case "time-field":
    case "time-picker": {
      const binding = session.bindStaged("time-picker", hookStaged)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        formatTimeShort(binding.committed),
        contentId === "time-field" ? (
          <TimeField
            aria-label={TEMPORAL_FIELD_SPECS.timeFieldAriaLabel}
            value={binding.value}
            onChange={binding.onChange}
          />
        ) : (
          <TimePicker
            value={binding.value}
            onValueChange={binding.onChange}
            {...STUDIO_TIMES["time-picker"]}
          >
            <TimePickerPanel className={isInline ? "w-full" : undefined}>
              <TimePickerField
                aria-label={TEMPORAL_FIELD_SPECS.timePickerFieldAriaLabel}
              />
              <TimePickerSlots
                aria-label={TEMPORAL_FIELD_SPECS.timePickerSlotsAriaLabel}
                className="grid-cols-3"
              />
            </TimePickerPanel>
          </TimePicker>
        ),
        true,
      )
    }

    case "time-range-picker": {
      const range = session.bindStaged("time-range-picker", false)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        formatTimeRangeShort(range.committed),
        <TimeRangePicker
          value={range.committed}
          onValueChange={range.onChange}
          {...STUDIO_TIMES["time-range-picker"]}
        >
          <StudioTimeRangePanel className={isInline ? "w-full" : undefined} />
        </TimeRangePicker>,
        true,
      )
    }

    case "date-time-picker": {
      const binding = session.bindStaged("date-time-picker", hookStaged)
      return frame(
        "w-full max-w-lg items-center",
        "Committed",
        formatDateTimeShort(binding.committed),
        <DateTimePicker
          value={binding.value}
          onValueChange={binding.onChange}
          {...STUDIO_TIMES["date-time-picker"]}
        >
          <DateTimePickerPanel className={isInline ? "w-full" : undefined}>
            <DateTimePickerCalendar />
            <DateTimePickerTimeField
              aria-label={TEMPORAL_FIELD_SPECS.dateTimeFieldAriaLabel}
            />
            <DateTimePickerOccurrence />
            <DateTimePickerTimeSlots
              aria-label={TEMPORAL_FIELD_SPECS.dateTimeSlotsAriaLabel}
            />
          </DateTimePickerPanel>
        </DateTimePicker>,
        true,
      )
    }

    case "menu-list":
    case "nav-list": {
      const isMenu = contentId === "menu-list"
      const list = isMenu ? (
        <MenuList
          subMode={pair.content.menuSubMode ?? "drilldown"}
          onClose={isInline ? undefined : session.closeOverlay}
        >
          <SharedMenuItems state={session.state} patch={session.patch} />
        </MenuList>
      ) : (
        <NavList
          mode={pair.content.navMode ?? "drilldown"}
          onNavigate={isInline ? undefined : session.closeOverlay}
        >
          <SharedNavItems state={session.state} patch={session.patch} />
        </NavList>
      )
      return isInline ? (
        <div className="flex w-full max-w-xs flex-col items-center gap-2.5">
          <div className="w-full rounded-xl border border-border bg-card p-2">
            {list}
          </div>
          <Badge variant="outline">
            {isMenu
              ? menuStatusLabel(session.state)
              : `Active route: ${session.state.activeRoute}`}
          </Badge>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 py-1">{list}</div>
      )
    }

    case "breadcrumb":
      return isInline ? (
        <StudioBreadcrumbTrailHost session={session} />
      ) : (
        <StudioCollapsedBreadcrumbMenuList
          collapsed={STUDIO_BREADCRUMB_ITEMS}
          session={session}
        />
      )

    case "bulk-actions":
      return isInline ? (
        <div className="flex w-full flex-col items-center gap-3">
          <StudioSelectableRows state={session.state} patch={session.patch} />
          <div className="flex w-full max-w-md flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <span className="text-xs font-medium text-muted-foreground">
              {session.state.selectedDocIds.length} selected
            </span>
            <StudioBulkActionButtons
              session={session}
              closeAfterAction={false}
            />
          </div>
        </div>
      ) : (
        <div className="@container flex flex-col gap-3 py-1">
          <p className="text-xs text-muted-foreground">
            {session.state.selectedDocIds.length} document
            {session.state.selectedDocIds.length === 1 ? "" : "s"} selected.
            Actions sync with desktop ActionBar.
          </p>
          <StudioBulkActionButtons session={session} closeAfterAction />
        </div>
      )

    case "accordion":
    case "tabs":
      return (
        <StudioSectionsView
          mode={contentId}
          orientation={
            contentId === "tabs"
              ? (pair.content.orientation ?? "horizontal")
              : "horizontal"
          }
          session={session}
          isInline={isInline}
          inPanel={inPanel}
        />
      )

    case "card-list":
    case "data-table":
    case "split-workbench":
      return (
        <StudioProjectView
          kind={contentId}
          session={session}
          isInline={isInline}
        />
      )

    case "navbar":
      return <NavbarMiniPreview />

    case "scroll-progress":
      return (
        <ScrollProgressMiniPreview
          edge={pair.content.scrollProgressEdge ?? "top"}
        />
      )

    case "by-input":
      return (
        <div
          className={cn(
            "flex w-full flex-col gap-3",
            isInline
              ? "max-w-md rounded-xl border border-border bg-card p-4"
              : "py-1",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">
              Input Capability Branch
            </span>
            <ByInput
              fine={
                <Badge variant="outline">
                  <MousePointerIcon
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  Fine pointer
                </Badge>
              }
              coarse={
                <Badge variant="secondary">
                  <SmartphoneIcon data-icon="inline-start" aria-hidden="true" />
                  Coarse pointer
                </Badge>
              }
            />
          </div>
          <ByInput
            fine={
              <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                <span>Press Enter or Space to save.</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    session.patch((p) => ({
                      byInputCount: p.byInputCount + 1,
                    }))
                  }
                >
                  {BY_INPUT_SPEC.fineActionLabel}
                </Button>
              </div>
            }
            coarse={
              <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
                <span>Tap the button to save.</span>
                <Button
                  type="button"
                  className="min-h-11 w-full"
                  onClick={() =>
                    session.patch((p) => ({
                      byInputCount: p.byInputCount + 1,
                    }))
                  }
                >
                  {BY_INPUT_SPEC.coarseActionLabel}
                </Button>
              </div>
            }
          />
          <p role="status" className="text-xs text-muted-foreground">
            {session.state.byInputCount > 0
              ? `Saved ${session.state.byInputCount} time${session.state.byInputCount === 1 ? "" : "s"}.`
              : "Toggle Input Capability in the preview toolbar to switch live."}
          </p>
        </div>
      )

    default: {
      const _exhaustive: never = contentId
      return _exhaustive
    }
  }
}
