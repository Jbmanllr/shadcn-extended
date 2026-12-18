"use client"

import type { ComponentType, ReactNode } from "react"
import { CalendarClockIcon, ClockIcon, ShieldAlertIcon } from "lucide-react"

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
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerDescription,
  AlertDrawerTitle,
  AlertDrawerTrigger,
} from "@/components/ui/shadcn-extended/alert-drawer"
import {
  DatePicker,
  DatePickerApply,
  DatePickerCalendar,
  DatePickerCancel,
  DatePickerClear,
  DatePickerContent,
  DatePickerField,
  DatePickerFooter,
  DatePickerHeader,
  DatePickerTitle,
  DatePickerTrigger,
  DatePickerValue,
} from "@/components/ui/shadcn-extended/date-picker"
import {
  DateRangePicker,
  DateRangePickerApply,
  DateRangePickerCalendar,
  DateRangePickerCancel,
  DateRangePickerClear,
  DateRangePickerContent,
  DateRangePickerField,
  DateRangePickerFooter,
  DateRangePickerHeader,
  DateRangePickerTitle,
  DateRangePickerTrigger,
  DateRangePickerValue,
} from "@/components/ui/shadcn-extended/date-range-picker"
import {
  DateTimePicker,
  DateTimePickerApply,
  DateTimePickerCalendar,
  DateTimePickerCancel,
  DateTimePickerClear,
  DateTimePickerContent,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerOccurrence,
  DateTimePickerTimeField,
  DateTimePickerTimeSlots,
  DateTimePickerTitle,
  DateTimePickerTrigger,
  DateTimePickerValue,
} from "@/components/ui/shadcn-extended/date-time-picker"
import {
  FacetedFilter,
  FacetedFilterClear,
  FacetedFilterContent,
  FacetedFilterEmpty,
  FacetedFilterFooter,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterSelectAll,
  FacetedFilterTrigger,
} from "@/components/ui/shadcn-extended/faceted-filter"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerClear,
  TimePickerContent,
  TimePickerField,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerSlots,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerClear,
  TimeRangePickerContent,
  TimeRangePickerFooter,
  TimeRangePickerHeader,
  TimeRangePickerTitle,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
} from "@/components/ui/shadcn-extended/time-range-picker"
import type { AdaptiveOverlayRootProps } from "@/hooks/use-adaptive-overlay"
import type { EdgeDirection } from "@/lib/responsive-engine"

import {
  FRAMEWORK_OPTIONS,
  type BuilderPopoverAlign,
  type StudioPairPlan,
} from "./adaptive-builder-model"
import {
  formatDateTimeShort,
  formatPickerDates,
  formatTimeRangeShort,
  formatTimeShort,
  FRAMEWORK_SELECT_ITEMS,
  type StudioSession,
  type StudioStagedBinding,
} from "./adaptive-builder-session"
import {
  FACET_ITEMS,
  StagedActionButtons,
  StagedDraftBanner,
  StudioReadoutFrame,
  StudioTimeRangeFields,
} from "./adaptive-builder-session-ui"
import {
  STUDIO_TIMES,
  TEMPORAL_SPECS,
  type TemporalContentId,
} from "./adaptive-builder-temporal"
import {
  FACETED_FILTER_SPEC,
  FRAMEWORK_PICKER_SPEC,
  TEMPORAL_FIELD_SPECS,
} from "./definitions/payload-specs"
import {
  StudioAlertDrawerShellContent,
  StudioAlertDrawerShellFooter,
  StudioAlertDrawerShellHeader,
} from "./definitions/surface-shell-parts"
import { SURFACE_SHELL } from "./definitions/surface-shells"

export function StudioAlertSurface({
  plan,
  session,
}: {
  readonly plan: StudioPairPlan
  readonly session: StudioSession
}) {
  const { projectName, confirmedCount } = session.state
  const kind =
    plan.pair.container.id === "alert-dialog" ? "alert-dialog" : "alert-drawer"
  const edge = plan.pair.container.edge
  const rootProps = session.getNoModalOverlayRootProps(plan)
  const triggerProps = session.getTriggerProps()
  const contentProps = session.getSessionContentProps(plan)
  const handleConfirm = () => {
    session.patch((p) => ({ confirmedCount: p.confirmedCount + 1 }))
    session.closeOverlay()
  }

  const titleText = `Delete “${projectName}”?`
  const triggerBody = (label: string) => (
    <>
      <ShieldAlertIcon aria-hidden="true" data-icon="inline-start" />
      {label}
    </>
  )
  const triggerRender = <Button variant="destructive" />

  return (
    <div className="flex flex-col items-center gap-2">
      {kind === "alert-dialog" ? (
        <AlertDialog {...rootProps}>
          <AlertDialogTrigger {...triggerProps} render={triggerRender}>
            {triggerBody("Delete project (AlertDialog)")}
          </AlertDialogTrigger>
          <AlertDialogContent {...contentProps}>
            <AlertDialogHeader>
              <AlertDialogTitle>{titleText}</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently removes the project and its deployments.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel data-adaptive-focus="cancel">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                data-adaptive-focus="delete"
                variant="destructive"
                onClick={handleConfirm}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : (
        <AlertDrawer {...rootProps} edge={edge}>
          <AlertDrawerTrigger {...triggerProps} render={triggerRender}>
            {triggerBody(`Delete project (${edge} AlertDrawer)`)}
          </AlertDrawerTrigger>
          <StudioAlertDrawerShellContent {...contentProps} edge={edge}>
            <StudioAlertDrawerShellHeader>
              <AlertDrawerTitle>{titleText}</AlertDrawerTitle>
              <AlertDrawerDescription>
                Non-dismissible AlertDrawer ({edge} edge) with Cancel-first
                focus.
              </AlertDrawerDescription>
            </StudioAlertDrawerShellHeader>
            <StudioAlertDrawerShellFooter>
              <AlertDrawerCancel data-adaptive-focus="cancel">
                Cancel
              </AlertDrawerCancel>
              <AlertDrawerAction
                data-adaptive-focus="delete"
                variant="destructive"
                onClick={handleConfirm}
              >
                Delete
              </AlertDrawerAction>
            </StudioAlertDrawerShellFooter>
          </StudioAlertDrawerShellContent>
        </AlertDrawer>
      )}
      {confirmedCount > 0 ? (
        <Badge variant="outline">Confirmed ({confirmedCount})</Badge>
      ) : null}
    </div>
  )
}

interface TemporalPopupParts {
  readonly Trigger: ComponentType<{
    readonly className?: string
    readonly children?: ReactNode
  }>
  readonly Value: ComponentType<{ readonly placeholder?: string }>
  readonly Content: ComponentType<{
    readonly side?: EdgeDirection
    readonly align?: BuilderPopoverAlign
    readonly children?: ReactNode
  }>
  readonly Header: ComponentType<{ readonly children?: ReactNode }>
  readonly Title: ComponentType<{ readonly children?: ReactNode }>
  readonly Footer: ComponentType<{
    readonly visibility?: "always" | "staged"
    readonly children?: ReactNode
  }>
  readonly Clear: ComponentType<{ readonly className?: string }>
  readonly Cancel: ComponentType
  readonly Apply: ComponentType
}

interface TemporalPopupRootProps<T> extends Partial<AdaptiveOverlayRootProps> {
  readonly commitMode: "staged" | "immediate"
  readonly closeOnSelect: boolean
  readonly value: T
  readonly onValueChange: (next: T) => void
}

export function renderNativePopoverFastPath(
  plan: StudioPairPlan,
  stagedActive: boolean,
  session: StudioSession,
): ReactNode {
  const { pair } = plan
  const side = pair.container.edge
  const align = pair.container.align
  const hookStaged = plan.stagedBinding === "hook" && stagedActive
  const nativeStaged = plan.stagedBinding === "native" && stagedActive
  const rootProps = session.getOverlayRootProps(plan)
  const triggerProps = session.getTriggerProps()
  const contentProps = session.getSessionContentProps(plan)
  const stagedSummary = hookStaged
    ? session.getStagedSummary(pair.content.id)
    : null
  const stagedBanner =
    stagedSummary !== null ? (
      <StagedDraftBanner summary={stagedSummary} />
    ) : null
  const { applyStaged, cancelStaged } = session.getStagedHandlers(
    pair.content.id,
  )
  const popupStagedFooter = hookStaged ? (
    <div className={SURFACE_SHELL.popover.stagedPopupFooterClassName}>
      <StagedActionButtons onCancel={cancelStaged} onApply={applyStaged} />
    </div>
  ) : null

  switch (pair.content.id) {
    case "faceted-filter": {
      const binding = session.bindStaged("faceted-filter", hookStaged)
      return (
        <StudioReadoutFrame
          className="items-center"
          label="Active"
          value={binding.committed.join(", ") || "None"}
        >
          <FacetedFilter
            {...session.queries.facetProps}
            {...rootProps}
            title={FACETED_FILTER_SPEC.title}
            items={FACET_ITEMS}
            value={binding.value}
            onValueChange={binding.onChange}
          >
            <FacetedFilterTrigger {...triggerProps} />
            <FacetedFilterContent
              {...contentProps}
              side={side}
              align={align}
              className="w-64"
            >
              {hookStaged && (
                <p
                  data-testid="adaptive-builder-staged-banner"
                  className="shrink-0 rounded-lg border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground tabular-nums"
                >
                  {binding.isDirty ? "Unsaved" : "Synced"} ·{" "}
                  {binding.draft.length} selected · {binding.committed.length}{" "}
                  saved
                </p>
              )}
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
                {hookStaged ? (
                  <div className="ms-auto flex items-center gap-1.5">
                    <StagedActionButtons
                      onCancel={cancelStaged}
                      onApply={applyStaged}
                    />
                  </div>
                ) : null}
              </FacetedFilterFooter>
            </FacetedFilterContent>
          </FacetedFilter>
        </StudioReadoutFrame>
      )
    }

    case "combobox": {
      const binding = session.bindStaged("framework", hookStaged)
      return (
        <StudioReadoutFrame
          className="w-full max-w-xs"
          label="Selected"
          value={binding.committed ?? "None"}
        >
          <Combobox
            {...session.queries.popupFrameworkProps}
            {...session.getBooleanModalRootProps(plan, {
              modal: false,
              vetoItemPress: hookStaged,
              forceModalWhenUnsynced: false,
            })}
            items={FRAMEWORK_OPTIONS}
            value={binding.value}
            onValueChange={(next) =>
              binding.onChange(typeof next === "string" ? next : null)
            }
          >
            <ComboboxInput
              {...triggerProps}
              aria-label={FRAMEWORK_PICKER_SPEC.ariaLabel}
              data-adaptive-focus={FRAMEWORK_PICKER_SPEC.focusKey}
              placeholder={FRAMEWORK_PICKER_SPEC.searchPlaceholder}
              className="w-full"
            />
            <ComboboxContent {...contentProps} side={side} align={align}>
              {stagedBanner !== null ? (
                <div className="p-1.5">{stagedBanner}</div>
              ) : null}
              <ComboboxEmpty>{FRAMEWORK_PICKER_SPEC.emptyText}</ComboboxEmpty>
              <ComboboxList>
                {(item: string) => (
                  <ComboboxItem key={item} value={item}>
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxList>
              {popupStagedFooter}
            </ComboboxContent>
          </Combobox>
        </StudioReadoutFrame>
      )
    }

    case "select": {
      const binding = session.bindStaged("framework", hookStaged)
      return (
        <StudioReadoutFrame
          className="w-full max-w-xs"
          label="Selected"
          value={binding.committed ?? "None"}
        >
          <Select
            {...session.getBooleanModalRootProps(plan, {
              modal: session.overlay.modal === true,
              vetoItemPress: hookStaged,
            })}
            items={FRAMEWORK_SELECT_ITEMS}
            value={binding.value ?? FRAMEWORK_OPTIONS[0]!}
            onValueChange={binding.onChange}
          >
            <SelectTrigger
              {...triggerProps}
              aria-label={FRAMEWORK_PICKER_SPEC.ariaLabel}
              className="w-full"
            >
              <SelectValue
                placeholder={FRAMEWORK_PICKER_SPEC.selectPlaceholder}
              />
            </SelectTrigger>
            <SelectContent
              alignItemWithTrigger={false}
              {...contentProps}
              side={side}
              align={align}
            >
              {stagedBanner !== null ? (
                <div className="p-1.5">{stagedBanner}</div>
              ) : null}
              <SelectGroup>
                {FRAMEWORK_OPTIONS.map((option) => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectGroup>
              {popupStagedFooter}
            </SelectContent>
          </Select>
        </StudioReadoutFrame>
      )
    }

    case "date-picker":
    case "date-range-picker":
    case "time-picker":
    case "time-range-picker":
    case "date-time-picker": {
      const temporalProps = <T,>(
        binding: StudioStagedBinding<T>,
      ): TemporalPopupRootProps<T> => ({
        ...rootProps,
        commitMode: nativeStaged ? "staged" : "immediate",
        closeOnSelect: !hookStaged,
        value: binding.value,
        onValueChange: binding.onChange,
      })

      const renderTemporalPopup = <T,>({
        id,
        committedLabel,
        binding,
        parts,
        triggerIcon,
        body,
        wrapRoot,
      }: {
        readonly id: TemporalContentId
        readonly committedLabel: string
        readonly binding: StudioStagedBinding<T>
        readonly parts: TemporalPopupParts
        readonly triggerIcon?: ReactNode
        readonly body: ReactNode
        readonly wrapRoot: (
          props: TemporalPopupRootProps<T>,
          children: ReactNode,
        ) => ReactNode
      }) => {
        const spec = TEMPORAL_SPECS[id]
        const {
          Trigger,
          Value,
          Content,
          Header,
          Title,
          Footer,
          Clear,
          Cancel,
          Apply,
        } = parts
        return (
          <StudioReadoutFrame
            mono
            className="items-center"
            label="Committed"
            value={committedLabel}
          >
            {wrapRoot(
              temporalProps(binding),
              <>
                <Trigger {...triggerProps} className={spec.triggerW}>
                  {triggerIcon}
                  <Value placeholder={spec.placeholder} />
                </Trigger>
                <Content {...contentProps} side={side} align={align}>
                  <Header>
                    <Title>{spec.title}</Title>
                  </Header>
                  {hookStaged ? stagedBanner : null}
                  {body}
                  <Footer visibility="always">
                    <Clear className="me-auto" />
                    {nativeStaged ? (
                      <>
                        <Cancel />
                        <Apply />
                      </>
                    ) : hookStaged ? (
                      <StagedActionButtons
                        onCancel={cancelStaged}
                        onApply={applyStaged}
                      />
                    ) : null}
                  </Footer>
                </Content>
              </>,
            )}
          </StudioReadoutFrame>
        )
      }

      if (pair.content.id === "date-picker") {
        const binding = session.bindStaged("date-picker", hookStaged)
        return renderTemporalPopup({
          id: "date-picker",
          committedLabel: binding.committed?.toString() ?? "None",
          binding,
          parts: {
            Trigger: DatePickerTrigger,
            Value: DatePickerValue,
            Content: DatePickerContent,
            Header: DatePickerHeader,
            Title: DatePickerTitle,
            Footer: DatePickerFooter,
            Clear: DatePickerClear,
            Cancel: DatePickerCancel,
            Apply: DatePickerApply,
          },
          body: (
            <>
              <DatePickerField
                aria-label={TEMPORAL_FIELD_SPECS.dateFieldAriaLabel}
              />
              <DatePickerCalendar />
            </>
          ),
          wrapRoot: (props, children) => (
            <DatePicker {...props}>{children}</DatePicker>
          ),
        })
      }

      if (pair.content.id === "date-range-picker") {
        const binding = session.bindStaged("date-range-picker", hookStaged)
        return renderTemporalPopup({
          id: "date-range-picker",
          committedLabel: formatPickerDates(binding.committed),
          binding,
          parts: {
            Trigger: DateRangePickerTrigger,
            Value: DateRangePickerValue,
            Content: DateRangePickerContent,
            Header: DateRangePickerHeader,
            Title: DateRangePickerTitle,
            Footer: DateRangePickerFooter,
            Clear: DateRangePickerClear,
            Cancel: DateRangePickerCancel,
            Apply: DateRangePickerApply,
          },
          body: (
            <>
              <DateRangePickerField
                bound="start"
                aria-label={TEMPORAL_FIELD_SPECS.dateRangeStartAriaLabel}
              />
              <DateRangePickerField
                bound="end"
                aria-label={TEMPORAL_FIELD_SPECS.dateRangeEndAriaLabel}
              />
              <DateRangePickerCalendar />
            </>
          ),
          wrapRoot: (props, children) => (
            <DateRangePicker {...props}>{children}</DateRangePicker>
          ),
        })
      }

      if (pair.content.id === "time-picker") {
        const binding = session.bindStaged("time-picker", hookStaged)
        return renderTemporalPopup({
          id: "time-picker",
          committedLabel: formatTimeShort(binding.committed),
          binding,
          triggerIcon: (
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
          ),
          parts: {
            Trigger: TimePickerTrigger,
            Value: TimePickerValue,
            Content: TimePickerContent,
            Header: TimePickerHeader,
            Title: TimePickerTitle,
            Footer: TimePickerFooter,
            Clear: TimePickerClear,
            Cancel: TimePickerCancel,
            Apply: TimePickerApply,
          },
          body: (
            <>
              <TimePickerField
                aria-label={TEMPORAL_FIELD_SPECS.timePickerFieldAriaLabel}
              />
              <TimePickerSlots
                aria-label={TEMPORAL_FIELD_SPECS.timePickerSlotsAriaLabel}
                className="grid-cols-3"
              />
            </>
          ),
          wrapRoot: (props, children) => (
            <TimePicker {...props} {...STUDIO_TIMES["time-picker"]}>
              {children}
            </TimePicker>
          ),
        })
      }

      if (pair.content.id === "time-range-picker") {
        const binding = session.bindStaged("time-range-picker", hookStaged)
        return renderTemporalPopup({
          id: "time-range-picker",
          committedLabel: formatTimeRangeShort(binding.committed),
          binding,
          triggerIcon: (
            <ClockIcon data-icon="inline-start" aria-hidden="true" />
          ),
          parts: {
            Trigger: TimeRangePickerTrigger,
            Value: TimeRangePickerValue,
            Content: TimeRangePickerContent,
            Header: TimeRangePickerHeader,
            Title: TimeRangePickerTitle,
            Footer: TimeRangePickerFooter,
            Clear: TimeRangePickerClear,
            Cancel: TimeRangePickerCancel,
            Apply: TimeRangePickerApply,
          },
          body: <StudioTimeRangeFields />,
          wrapRoot: (props, children) => (
            <TimeRangePicker {...props} {...STUDIO_TIMES["time-range-picker"]}>
              {children}
            </TimeRangePicker>
          ),
        })
      }

      const binding = session.bindStaged("date-time-picker", hookStaged)
      return renderTemporalPopup({
        id: "date-time-picker",
        committedLabel: formatDateTimeShort(binding.committed),
        binding,
        triggerIcon: (
          <CalendarClockIcon data-icon="inline-start" aria-hidden="true" />
        ),
        parts: {
          Trigger: DateTimePickerTrigger,
          Value: DateTimePickerValue,
          Content: DateTimePickerContent,
          Header: DateTimePickerHeader,
          Title: DateTimePickerTitle,
          Footer: DateTimePickerFooter,
          Clear: DateTimePickerClear,
          Cancel: DateTimePickerCancel,
          Apply: DateTimePickerApply,
        },
        body: (
          <>
            <DateTimePickerCalendar />
            <DateTimePickerTimeField
              aria-label={TEMPORAL_FIELD_SPECS.dateTimeFieldAriaLabel}
            />
            <DateTimePickerOccurrence />
            <DateTimePickerTimeSlots
              aria-label={TEMPORAL_FIELD_SPECS.dateTimeSlotsAriaLabel}
            />
          </>
        ),
        wrapRoot: (props, children) => (
          <DateTimePicker {...props} {...STUDIO_TIMES["date-time-picker"]}>
            {children}
          </DateTimePicker>
        ),
      })
    }

    default:
      return null
  }
}
