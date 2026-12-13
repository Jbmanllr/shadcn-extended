"use client"

import type { ReactNode } from "react"
import { NavbarMiniPreview } from "./menus-nav/reading-navbar"
import { STUDIO_TIME_ZONE } from "./adaptive-builder-temporal"
import { cn } from "cn"
import {
  ArchiveIcon,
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
import { ByInput } from "@/components/ui/by-input"
import { Root } from "react-day-picker"
import { FocusableDay } from "../../recipes/examples/choose-date"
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
  CommandPanel,
  CommandPanelCollection,
  CommandPanelEmpty,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/command-panel"
import {
  DateTimePicker,
  DateTimePickerCalendar,
  DateTimePickerFooter,
  DateTimePickerNow,
  DateTimePickerPanel,
  DateTimePickerTimeSlots,
} from "@/components/ui/date-time-picker"
import {
  Drilldown,
  DrilldownTrigger,
  DrilldownView,
} from "@/components/ui/drilldown"
import {
  FacetedFilterClear,
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterSelectAll,
} from "@/components/ui/faceted-filter"
import { Label } from "@/components/ui/label"
import { MenuList } from "@/components/ui/menu-list"
import { NavList } from "@/components/ui/nav-list"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  TimePicker,
  TimePickerFooter,
  TimePickerNow,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerDuration,
  TimeRangePickerFooter,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
} from "@/components/ui/time-range-picker"
import type { UseStagedValueResult } from "@/hooks/use-staged-value"
import {
  FRAMEWORK_OPTIONS,
  pairUsesStagedValueHook,
  WORKSPACE_SECTIONS,
  type EffectiveBuilderPair,
} from "./adaptive-builder-model"

import {
  COMMAND_ITEMS,
  FACET_ITEMS,
  STUDIO_BREADCRUMB_ITEMS,
  formatDateShort,
  formatDateRangeShort,
  formatTimeRangeShort,
  formatDateTimeShort,
  getStagedSummaryForContent,
  BreakpointSwapper,
  ScrollProgressMiniPreview,
  SharedMenuItems,
  SharedNavItems,
  StudioSelectableRows,
  StagedDraftBanner,
  StudioFormBody,
  StudioCollapsedBreadcrumbMenuList,
  StudioBreadcrumbTrailHost,
  type CommandActionItem,
  type PayloadContentId,
  type StudioContentContext,
} from "./adaptive-builder-payload-shared"

export * from "./adaptive-builder-payload-shared"

function StudioSectionsView({
  mode,
  orientation,
  ctx,
  isInline,
  swapper,
}: {
  readonly mode: "accordion" | "tabs"
  readonly orientation: "horizontal" | "vertical"
  readonly ctx: StudioContentContext
  readonly isInline: boolean
  readonly swapper: ReactNode
}) {
  const { section } = ctx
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
              <AccordionTrigger>{label}</AccordionTrigger>
              <AccordionContent>{body}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      ) : (
        <Tabs {...section.tabs} orientation={orientation}>
          <TabsList>
            {items.map(([value, label]) => (
              <TabsTrigger key={value} value={value}>
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {items.map(([value, , body]) => (
            <TabsContent key={value} value={value}>
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-muted-foreground">
                {body}
              </div>
            </TabsContent>
          ))}
        </Tabs>
      )}
      <div className="mt-2.5 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
        <span>
          Active:{" "}
          <strong className="text-foreground">{String(section.value)}</strong>
        </span>
        <Button size="xs" variant="outline" onClick={advance}>
          {mode === "accordion" ? "Next section" : "Next tab"}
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
    <div className="flex flex-col gap-2.5 py-1">
      {inner}
      {swapper}
    </div>
  )
}

function StudioDrilldownStack({ ctx }: { readonly ctx: StudioContentContext }) {
  const depthSwapper = (
    <BreakpointSwapper
      ctx={ctx}
      label={
        ctx.syncOverlay
          ? "Swap breakpoint (preserves drilldown depth):"
          : "Swap breakpoint while open:"
      }
    />
  )
  const toggleRow = (
    id: string,
    label: string,
    key: "pushEnabled" | "quietEnabled" | "twoFactorEnabled",
  ) => (
    <div className="flex min-h-11 items-center justify-between gap-3 px-2">
      <Label htmlFor={id}>{label}</Label>
      <Switch
        id={id}
        checked={ctx.state[key]}
        onCheckedChange={(checked) => ctx.patch({ [key]: checked })}
      />
    </div>
  )
  return (
    <Drilldown controller={ctx.drilldown}>
      <DrilldownView id="root">
        <StudioFormBody ctx={ctx} />
        <div className="flex flex-col gap-1 border-t border-border pt-2">
          <DrilldownTrigger to="notifications">Notifications</DrilldownTrigger>
          <DrilldownTrigger to="security">Security</DrilldownTrigger>
        </div>
      </DrilldownView>
      <DrilldownView
        id="notifications"
        title="Notifications"
        description="Configure alert channels."
        backLabel="Edit project"
      >
        <div className="flex flex-col gap-2 py-1">
          {toggleRow(
            "adaptive-builder-push-alerts",
            "Push alerts",
            "pushEnabled",
          )}
          <DrilldownTrigger to="quiet-hours">Quiet hours</DrilldownTrigger>
          {depthSwapper}
        </div>
      </DrilldownView>
      <DrilldownView
        id="security"
        title="Security"
        description="Workspace authentication policies."
        backLabel="Edit project"
      >
        <div className="flex flex-col gap-2 py-1">
          <DrilldownTrigger to="two-factor">
            Two-factor authentication
          </DrilldownTrigger>
          {depthSwapper}
        </div>
      </DrilldownView>
      {(
        [
          [
            "quiet-hours",
            "Quiet hours",
            "Silence non-urgent alerts overnight.",
            "Notifications",
            "adaptive-builder-quiet-hours",
            "Mute after 22:00",
            "quietEnabled",
          ],
          [
            "two-factor",
            "Two-factor auth",
            "Require TOTP codes for maintainers.",
            "Security",
            "adaptive-builder-2fa",
            "Enforce 2FA",
            "twoFactorEnabled",
          ],
        ] as const
      ).map(([id, title, description, backLabel, inputId, label, key]) => (
        <DrilldownView
          key={id}
          id={id}
          title={title}
          description={description}
          backLabel={backLabel}
        >
          <div className="flex flex-col gap-2 py-1">
            {toggleRow(inputId, label, key)}
            {depthSwapper}
          </div>
        </DrilldownView>
      ))}
    </Drilldown>
  )
}

function StudioBulkActionButtons({
  ctx,
  closeAfterAction,
}: {
  readonly ctx: StudioContentContext
  readonly closeAfterAction: boolean
}) {
  const disabled = ctx.state.selectedDocIds.length === 0
  const run = (label: string) => {
    ctx.patch((prev) => ({
      lastBulkAction: `${label} (${prev.selectedDocIds.length})`,
      selectedDocIds: [],
    }))
    if (closeAfterAction) ctx.onCloseOverlay()
  }
  const actions = [
    ["Archive", "Archived", "outline", ArchiveIcon],
    ["Export", "Exported", "outline", DownloadIcon],
    ["Delete", "Deleted", "destructive", Trash2Icon],
  ] as const
  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map(([label, result, variant, Icon]) => (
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
      ))}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        disabled={disabled}
        onClick={() => ctx.patch({ selectedDocIds: [] })}
      >
        Clear
      </Button>
    </div>
  )
}

function InlineMeta({
  label,
  value,
  mono = false,
}: {
  readonly label: string
  readonly value: string
  readonly mono?: boolean
}) {
  return (
    <p className={cn("text-xs text-muted-foreground", mono ? "font-mono" : "")}>
      {label}: <span className="font-medium text-foreground">{value}</span>
    </p>
  )
}

function bindStaged<T>(
  ctrl: UseStagedValueResult<T>,
  staged: boolean,
): readonly [T, (next: T) => void] {
  return staged
    ? [ctrl.draft, (next) => ctrl.setDraft(next)]
    : [ctrl.committed, (next) => ctrl.commit(next)]
}

export function renderPayloadContentBody({
  contentId,
  pair,
  ctx,
  presentation,
}: {
  readonly contentId: PayloadContentId
  readonly pair: EffectiveBuilderPair
  readonly ctx: StudioContentContext
  readonly presentation: "overlay" | "inline"
}): ReactNode {
  const isInline = presentation === "inline"
  const stagedSummary = pairUsesStagedValueHook(pair)
    ? getStagedSummaryForContent(contentId, ctx.staged)
    : null
  const stagedBanner =
    stagedSummary !== null ? (
      <StagedDraftBanner summary={stagedSummary} />
    ) : null
  const swapper = isInline ? null : <BreakpointSwapper ctx={ctx} />
  const frame = (
    inlineClassName: string,
    label: string,
    metaValue: string,
    node: ReactNode,
    mono = false,
  ) => (
    <div
      className={cn(
        "flex flex-col gap-2.5",
        isInline ? inlineClassName : "py-1",
      )}
    >
      {stagedBanner}
      {node}
      {isInline ? (
        <InlineMeta label={label} value={metaValue} mono={mono} />
      ) : (
        swapper
      )}
    </div>
  )

  switch (contentId) {
    case "form":
      return isInline ? (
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
          <CardContent>
            <StudioFormBody ctx={ctx} />
          </CardContent>
          <CardFooter>
            <div className="flex w-full items-center justify-end gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => ctx.patch({ projectName: "Systheme Studio" })}
              >
                Reset
              </Button>
              <Button size="sm" type="submit" form={ctx.projectFormId}>
                Save changes
              </Button>
            </div>
          </CardFooter>
        </Card>
      ) : (
        <StudioFormBody ctx={ctx} />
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
            <StudioDrilldownStack ctx={ctx} />
          </CardContent>
        </Card>
      ) : (
        <StudioDrilldownStack ctx={ctx} />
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
            className={cn(
              "overflow-hidden border border-border bg-card",
              isInline ? "rounded-xl shadow-2xs" : "rounded-lg",
            )}
          >
            <CommandPanel
              value={ctx.syncOverlay ? ctx.commandQuery : undefined}
              onValueChange={ctx.syncOverlay ? ctx.setCommandQuery : undefined}
              items={COMMAND_ITEMS}
              itemToStringValue={(i) => i.label}
            >
              <CommandPanelInput
                data-adaptive-focus="command-search"
                placeholder="Search workspace commands..."
              />
              <CommandPanelList className="max-h-44">
                <CommandPanelEmpty>No matching command.</CommandPanelEmpty>
                <CommandPanelCollection>
                  {(item: CommandActionItem) => (
                    <CommandPanelItem
                      key={item.value}
                      className="[content-visibility:visible]"
                      value={item}
                      onClick={() => ctx.patch({ lastCommand: item.label })}
                    >
                      <span>{item.label}</span>
                      <span className="ms-auto text-xs text-muted-foreground">
                        {item.hint}
                      </span>
                    </CommandPanelItem>
                  )}
                </CommandPanelCollection>
              </CommandPanelList>
            </CommandPanel>
            {isInline ? (
              <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
                <span>{COMMAND_ITEMS.length} commands</span>
                <span className="font-mono">↑↓ · ↵</span>
              </div>
            ) : null}
          </div>
          {ctx.state.lastCommand !== null ? (
            <InlineMeta label="Last command" value={ctx.state.lastCommand} />
          ) : null}
          {isInline ? null : swapper}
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
                Delete &ldquo;{ctx.state.projectName}&rdquo;?
              </span>
            </CardTitle>
            <CardDescription>
              This permanently removes the project and its deployments.
            </CardDescription>
          </CardHeader>
          <CardFooter>
            <div className="flex w-full items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {ctx.state.confirmedCount > 0
                  ? `Confirmed (${ctx.state.confirmedCount})`
                  : "Inline destructive confirmation"}
              </span>
              <Button
                size="sm"
                variant="destructive"
                onClick={() =>
                  ctx.patch((p) => ({ confirmedCount: p.confirmedCount + 1 }))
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
              {ctx.state.projectName}
            </strong>{" "}
            and all associated deployments.
          </p>
          {ctx.state.confirmedCount > 0 ? (
            <Badge variant="outline">
              Confirmed {ctx.state.confirmedCount} time
              {ctx.state.confirmedCount === 1 ? "" : "s"}
            </Badge>
          ) : null}
          {swapper}
        </div>
      )

    case "faceted-filter": {
      const [value, onChange] = bindStaged(ctx.staged.facets, pair.staged)
      return frame(
        "w-full max-w-sm",
        "Active",
        ctx.staged.facets.committed.join(", ") || "None",
        <FacetedFilterInline
          inputValue={ctx.syncOverlay ? ctx.facetQuery : undefined}
          onInputValueChange={ctx.syncOverlay ? ctx.setFacetQuery : undefined}
          title="Status"
          items={FACET_ITEMS}
          value={value}
          onValueChange={onChange}
        >
          <FacetedFilterInput
            data-adaptive-focus="status-search"
            placeholder="Filter status…"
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
          <FacetedFilterEmpty>No matching status.</FacetedFilterEmpty>
          <FacetedFilterFooter>
            <FacetedFilterClear />
          </FacetedFilterFooter>
        </FacetedFilterInline>,
      )
    }

    case "combobox": {
      const [value, onChange] = bindStaged(ctx.staged.framework, pair.staged)
      return frame(
        "w-full max-w-xs",
        "Selected",
        ctx.staged.framework.committed ?? "None",
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-2">
          <Combobox
            inputValue={
              ctx.syncOverlay ? (ctx.frameworkQuery ?? "") : undefined
            }
            onInputValueChange={
              ctx.syncOverlay ? ctx.setFrameworkQuery : undefined
            }
            inline
            open
            items={FRAMEWORK_OPTIONS}
            value={value}
            onValueChange={(next) => {
              onChange(typeof next === "string" ? next : null)
              if (!pair.staged && !isInline) ctx.onCloseOverlay()
            }}
          >
            <ComboboxInput
              aria-label="Target framework"
              data-adaptive-focus="framework"
              data-adaptive-inline=""
              placeholder="Search frameworks…"
              showTrigger={false}
              className="w-full"
            />
            <ComboboxEmpty className="flex">No frameworks found.</ComboboxEmpty>
            <ComboboxList className="max-h-40">
              {(item: string) => (
                <ComboboxItem key={item} value={item}>
                  {item}
                </ComboboxItem>
              )}
            </ComboboxList>
          </Combobox>
        </div>,
      )
    }

    case "select": {
      const [activeValue, onChange] = bindStaged(
        ctx.staged.framework,
        pair.staged,
      )
      return frame(
        "w-full max-w-xs",
        "Selected",
        ctx.staged.framework.committed ?? "None",
        <div className="rounded-lg border border-border bg-card p-2.5">
          <RadioGroup
            aria-label="Target framework"
            value={activeValue ?? FRAMEWORK_OPTIONS[0]!}
            onValueChange={(next) => {
              if (typeof next !== "string") return
              onChange(next)
              if (!pair.staged && !isInline) ctx.onCloseOverlay()
            }}
          >
            {FRAMEWORK_OPTIONS.map((option) => {
              const itemId = `adaptive-studio-framework-${option.toLowerCase().replace(/\W+/g, "-")}`
              return (
                <div key={option} className="flex items-center gap-2.5 py-0.5">
                  <RadioGroupItem id={itemId} value={option} />
                  <Label htmlFor={itemId}>{option}</Label>
                </div>
              )
            })}
          </RadioGroup>
        </div>,
      )
    }

    case "calendar":
    case "calendar-range": {
      const isRange = contentId === "calendar-range"
      const [singleDate, setSingleDate] = bindStaged(
        ctx.staged.date,
        pair.staged,
      )
      const [rangeDate, setRangeDate] = bindStaged(
        ctx.staged.dateRange,
        pair.staged,
      )
      const calendar = {
        "data-slot": "calendar",
        components: { Root, DayButton: FocusableDay },
        month: ctx.state.calendarMonth,
        onMonthChange: (calendarMonth: Date) => ctx.patch({ calendarMonth }),
      }
      return frame(
        "items-center",
        "Selected",
        isRange
          ? formatDateRangeShort(ctx.staged.dateRange.committed)
          : formatDateShort(ctx.staged.date.committed),
        <div
          data-slot="card-content"
          className={cn(
            "flex flex-col items-center",
            isInline ? "rounded-xl border border-border bg-card p-1" : "",
          )}
        >
          {isRange ? (
            <Calendar
              {...calendar}
              mode="range"
              selected={rangeDate}
              onSelect={setRangeDate}
              className="mx-auto w-fit"
            />
          ) : (
            <Calendar
              {...calendar}
              mode="single"
              selected={singleDate}
              onSelect={(next) => {
                setSingleDate(next)
                if (!pair.staged && !isInline) ctx.onCloseOverlay()
              }}
              className="mx-auto w-fit"
            />
          )}
        </div>,
      )
    }

    case "time-picker": {
      const [value, onChange] = bindStaged(ctx.staged.time, pair.staged)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        ctx.staged.time.committed ?? "None",
        <TimePicker
          value={value}
          onValueChange={onChange}
          min="09:00"
          max="14:30"
          minuteStep={30}
        >
          <TimePickerPanel className="w-full">
            <TimePickerSlots
              aria-label="Available times"
              className="grid-cols-3"
            />
            <TimePickerFooter visibility="always">
              <TimePickerNow className="me-auto" />
              <span className="text-xs text-muted-foreground tabular-nums">
                {value ?? "None"}
              </span>
            </TimePickerFooter>
          </TimePickerPanel>
        </TimePicker>,
        true,
      )
    }

    case "time-range-picker": {
      const range = ctx.staged.timeRange
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        formatTimeRangeShort(range.committed),
        <TimeRangePicker
          value={range.committed}
          onValueChange={(next) => range.commit(next)}
          {...(pair.staged
            ? {
                open: ctx.overlayOpen,
                onOpenChange: (next) => {
                  if (!next) ctx.onCloseOverlay()
                },
                commitMode: "staged",
              }
            : {})}
          min="09:00"
          max="14:30"
          minuteStep={30}
        >
          <TimeRangePickerPanel className="w-full">
            <TimeRangePickerSlots
              aria-label="Time range slots"
              className="grid-cols-3"
            />
            <TimeRangePickerFooter visibility="always">
              {pair.staged ? (
                <>
                  <TimeRangePickerDuration className="me-auto" />
                  <TimeRangePickerCancel />
                  <TimeRangePickerApply />
                </>
              ) : (
                <>
                  <span className="me-auto text-xs text-muted-foreground tabular-nums">
                    {formatTimeRangeShort(range.committed)}
                  </span>
                  <TimeRangePickerDuration />
                </>
              )}
            </TimeRangePickerFooter>
          </TimeRangePickerPanel>
        </TimeRangePicker>,
        true,
      )
    }

    case "date-time-picker": {
      const [value, onChange] = bindStaged(ctx.staged.dateTime, pair.staged)
      return frame(
        "w-full max-w-lg items-center",
        "Committed",
        formatDateTimeShort(ctx.staged.dateTime.committed),
        <DateTimePicker
          value={value}
          onValueChange={onChange}
          timeZone={STUDIO_TIME_ZONE}
          locale="en-US"
          hourCycle={24}
          minTime="09:00"
          maxTime="12:30"
          minuteStep={30}
        >
          <DateTimePickerPanel className="w-full overflow-hidden">
            <div className="flex flex-col sm:flex-row">
              <DateTimePickerCalendar className="mx-auto sm:mx-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-2 border-t border-border p-2 sm:border-t-0 sm:border-s">
                <DateTimePickerTimeSlots
                  aria-label="Available times"
                  className="grid-cols-2"
                />
              </div>
            </div>
            <DateTimePickerFooter visibility="always">
              <DateTimePickerNow className="me-auto" />
            </DateTimePickerFooter>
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
          onClose={isInline ? undefined : ctx.onCloseOverlay}
        >
          <SharedMenuItems ctx={ctx} />
        </MenuList>
      ) : (
        <NavList
          mode={pair.content.navMode ?? "drilldown"}
          onNavigate={isInline ? undefined : ctx.onCloseOverlay}
        >
          <SharedNavItems ctx={ctx} />
        </NavList>
      )
      return isInline ? (
        <div className="flex w-full max-w-xs flex-col items-center gap-2.5">
          <div className="w-full rounded-xl border border-border bg-card p-2">
            {list}
          </div>
          <Badge variant="outline">
            {isMenu
              ? `Last: ${ctx.state.lastMenuAction} · ${ctx.state.density}${ctx.state.showGrid ? " · grid" : ""}`
              : `Active route: ${ctx.state.activeRoute}`}
          </Badge>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5 py-1">
          {list}
          {swapper}
        </div>
      )
    }

    case "breadcrumb":
      return isInline ? (
        <StudioBreadcrumbTrailHost ctx={ctx} />
      ) : (
        <StudioCollapsedBreadcrumbMenuList
          collapsed={STUDIO_BREADCRUMB_ITEMS}
          ctx={ctx}
          swapper={swapper}
        />
      )

    case "bulk-actions":
      return isInline ? (
        <div className="flex w-full flex-col items-center gap-3">
          <StudioSelectableRows ctx={ctx} />
          <div className="flex w-full max-w-md flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <span className="text-xs font-medium text-muted-foreground">
              {ctx.state.selectedDocIds.length} selected
            </span>
            <StudioBulkActionButtons ctx={ctx} closeAfterAction={false} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 py-1">
          <p className="text-xs text-muted-foreground">
            {ctx.state.selectedDocIds.length} document
            {ctx.state.selectedDocIds.length === 1 ? "" : "s"} selected. Actions
            sync with desktop ActionBar.
          </p>
          <StudioBulkActionButtons ctx={ctx} closeAfterAction />
          {swapper}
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
          ctx={ctx}
          isInline={isInline}
          swapper={swapper}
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
                    ctx.patch((p) => ({ byInputCount: p.byInputCount + 1 }))
                  }
                >
                  Save draft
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
                    ctx.patch((p) => ({ byInputCount: p.byInputCount + 1 }))
                  }
                >
                  Tap to save draft
                </Button>
              </div>
            }
          />
          <p role="status" className="text-xs text-muted-foreground">
            {ctx.state.byInputCount > 0
              ? `Saved ${ctx.state.byInputCount} time${ctx.state.byInputCount === 1 ? "" : "s"}.`
              : "Toggle Input Capability in the preview toolbar to switch live."}
          </p>
          {swapper}
        </div>
      )

    default: {
      const _exhaustive: never = contentId
      return _exhaustive
    }
  }
}
