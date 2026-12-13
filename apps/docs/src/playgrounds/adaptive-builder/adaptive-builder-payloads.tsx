"use client"

import {
  COMMAND_ITEMS,
  type CommandActionItem,
} from "./adaptive-builder-catalog"
import { STUDIO_TIMES } from "./adaptive-builder-temporal"

import type { ReactNode } from "react"
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs"
import { NavbarMiniPreview } from "./menus-nav/reading-navbar"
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
import { ByInput } from "@/components/ui/shadcn-extended/by-input"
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
} from "@/components/ui/shadcn-extended/command-panel"
import { DateField } from "@/components/ui/shadcn-extended/date-field"
import { TimeField } from "@/components/ui/shadcn-extended/time-field"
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
  DateTimePickerTimeField,
  DateTimePickerPanel,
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
import { Field, FieldLabel } from "@/components/ui/field"
import { MenuList } from "@/components/ui/shadcn-extended/menu-list"
import { NavList } from "@/components/ui/shadcn-extended/nav-list"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Switch } from "@/components/ui/switch"
import { TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  TimePicker,
  TimePickerField,
  TimePickerPanel,
  TimePickerSlots,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerField,
  TimeRangePickerSlots,
  TimeRangePickerPanel,
} from "@/components/ui/shadcn-extended/time-range-picker"
import type { UseStagedValueResult } from "@/hooks/use-staged-value"
import { calendarProps } from "../../recipes/examples/choose-date"
import { surfaceClasses } from "../../recipes/surface-classes"
import {
  FRAMEWORK_OPTIONS,
  isPanel,
  pairUsesStagedValueHook,
  WORKSPACE_SECTIONS,
  type EffectiveBuilderPair,
} from "./adaptive-builder-model"

import {
  FACET_ITEMS,
  STUDIO_BREADCRUMB_ITEMS,
  formatDateShort,
  formatDateRangeShort,
  formatPickerDates,
  formatTimeShort,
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
  type PayloadContentId,
  type StudioContentContext,
} from "./adaptive-builder-payload-shared"

export * from "./adaptive-builder-payload-shared"

function StudioSectionsView({
  mode,
  orientation,
  ctx,
  isInline,
  inPanel,
  swapper,
}: {
  readonly mode: "accordion" | "tabs"
  readonly orientation: "horizontal" | "vertical"
  readonly ctx: StudioContentContext
  readonly isInline: boolean
  readonly inPanel: boolean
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
          className={surfaceClasses.tabsRoot}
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
    <Field orientation="horizontal" className="min-h-11">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Switch
        id={id}
        checked={ctx.state[key]}
        onCheckedChange={(checked) => ctx.patch({ [key]: checked })}
      />
    </Field>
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
  const run = (label?: string) => {
    ctx.patch((prev) => ({
      lastBulkAction: label
        ? `${label} (${prev.selectedDocIds.length})`
        : prev.lastBulkAction,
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
    <div
      className={
        closeAfterAction
          ? "grid grid-cols-2 gap-2 *:min-h-11 @max-[15rem]:grid-cols-1 @min-[31rem]:grid-cols-4"
          : "flex flex-wrap items-center gap-2"
      }
    >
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
        onClick={() => run()}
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
  const inPanel = isPanel(pair.container)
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
        contentId === "faceted-filter" && "min-h-0",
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
                onClick={() =>
                  ctx.patch({ projectName: "shadcn-extended Studio" })
                }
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
            className={
              isInline
                ? "overflow-hidden rounded-xl border border-border bg-card shadow-2xs"
                : undefined
            }
          >
            <CommandPanel
              value={ctx.syncOverlay ? ctx.commandQuery : undefined}
              onValueChange={ctx.syncOverlay ? ctx.setCommandQuery : undefined}
              items={COMMAND_ITEMS}
              itemToStringValue={(i) => i.label}
            >
              <CommandPanelInput
                data-adaptive-focus="command-search"
                aria-label="Search workspace commands"
                placeholder="Search workspace commands..."
              />
              <CommandPanelList className="max-h-44">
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
              <CommandPanelEmpty>No matching command.</CommandPanelEmpty>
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
          className={inPanel ? "min-h-60" : undefined}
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
        <div
          className={cn(
            "flex min-h-0 flex-col gap-2",
            isInline && "rounded-lg border border-border bg-card p-2",
          )}
        >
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
              className={
                inPanel ? "min-h-11 w-full [&_input]:min-h-11" : "w-full"
              }
            />
            <ComboboxEmpty className="flex empty:hidden">
              No frameworks found.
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
      const [activeValue, onChange] = bindStaged(
        ctx.staged.framework,
        pair.staged,
      )
      return frame(
        "w-full max-w-xs",
        "Selected",
        ctx.staged.framework.committed ?? "None",
        <div
          className={
            isInline
              ? "rounded-lg border border-border bg-card p-2.5"
              : undefined
          }
        >
          <RadioGroup
            aria-label="Target framework"
            value={activeValue ?? FRAMEWORK_OPTIONS[0]!}
            onValueChange={(next) => {
              if (typeof next !== "string") return
              onChange(next)
              if (!pair.staged && !isInline) ctx.onCloseOverlay()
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
      const [singleDate, setSingleDate] = bindStaged(
        ctx.staged.date,
        pair.staged,
      )
      const [rangeDate, setRangeDate] = bindStaged(
        ctx.staged.dateRange,
        pair.staged,
      )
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
              {...calendarProps(inPanel)}
              month={ctx.state.calendarMonth}
              onMonthChange={(calendarMonth) => ctx.patch({ calendarMonth })}
              mode="range"
              selected={rangeDate}
              onSelect={setRangeDate}
            />
          ) : (
            <Calendar
              {...calendarProps(inPanel)}
              month={ctx.state.calendarMonth}
              onMonthChange={(calendarMonth) => ctx.patch({ calendarMonth })}
              mode="single"
              selected={singleDate}
              onSelect={(next) => {
                setSingleDate(next)
                if (!pair.staged && !isInline) ctx.onCloseOverlay()
              }}
            />
          )}
        </div>,
      )
    }

    case "date-field":
    case "date-picker": {
      const [value, onChange] = bindStaged(ctx.staged.pickerDate, pair.staged)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        ctx.staged.pickerDate.committed?.toString() ?? "None",
        contentId === "date-field" ? (
          <DateField aria-label="Date" value={value} onChange={onChange} />
        ) : (
          <DatePicker value={value} onValueChange={onChange}>
            <DatePickerPanel>
              <DatePickerField aria-label="Date" />
              <DatePickerCalendar />
            </DatePickerPanel>
          </DatePicker>
        ),
        true,
      )
    }

    case "date-range-picker": {
      const [value, onChange] = bindStaged(ctx.staged.pickerDates, pair.staged)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        formatPickerDates(ctx.staged.pickerDates.committed),
        <DateRangePicker value={value} onValueChange={onChange}>
          <DateRangePickerPanel>
            <DateRangePickerField bound="start" aria-label="Check-in" />
            <DateRangePickerField bound="end" aria-label="Check-out" />
            <DateRangePickerCalendar />
          </DateRangePickerPanel>
        </DateRangePicker>,
        true,
      )
    }

    case "time-field":
    case "time-picker": {
      const [value, onChange] = bindStaged(ctx.staged.time, pair.staged)
      return frame(
        "w-full max-w-sm items-center",
        "Committed",
        formatTimeShort(ctx.staged.time.committed),
        contentId === "time-field" ? (
          <TimeField aria-label="Time" value={value} onChange={onChange} />
        ) : (
          <TimePicker
            value={value}
            onValueChange={onChange}
            {...STUDIO_TIMES["time-picker"]}
          >
            <TimePickerPanel className={isInline ? "w-full" : undefined}>
              <TimePickerField aria-label="Meeting time" />
              <TimePickerSlots
                aria-label="Available times"
                className="grid-cols-3"
              />
            </TimePickerPanel>
          </TimePicker>
        ),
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
          {...STUDIO_TIMES["time-range-picker"]}
        >
          <TimeRangePickerPanel className={isInline ? "w-full" : undefined}>
            <TimeRangePickerField bound="start" aria-label="Start time" />
            <TimeRangePickerSlots
              bound="start"
              aria-label="Start options"
              className="max-h-36 grid-cols-3"
            />
            <TimeRangePickerField bound="end" aria-label="End time" />
            <TimeRangePickerSlots
              bound="end"
              aria-label="End options"
              className="max-h-36 grid-cols-3"
            />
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
          {...STUDIO_TIMES["date-time-picker"]}
        >
          <DateTimePickerPanel className={isInline ? "w-full" : undefined}>
            <DateTimePickerCalendar />
            <DateTimePickerTimeField aria-label="Meeting time" />
            <DateTimePickerOccurrence />
            <DateTimePickerTimeSlots aria-label="Available times" />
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
        <div className="@container flex flex-col gap-3 py-1">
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
          inPanel={inPanel}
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
