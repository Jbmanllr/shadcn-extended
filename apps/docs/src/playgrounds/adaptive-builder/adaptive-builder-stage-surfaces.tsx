"use client"

import type { ComponentType, ReactNode } from "react"
import {
  STUDIO_TIMES,
  TEMPORAL_SPECS,
  type TemporalContentId,
} from "./adaptive-builder-temporal"
import { cn } from "cn"
import {
  CalendarClockIcon,
  CheckIcon,
  ClockIcon,
  ShieldAlertIcon,
} from "lucide-react"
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
} from "@/components/ui/shadcn-extended/alert-drawer"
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
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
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
  DateTimePickerContent,
  DateTimePickerFooter,
  DateTimePickerHeader,
  DateTimePickerTitle,
  DateTimePickerClear,
  DateTimePickerOccurrence,
  DateTimePickerTimeField,
  DateTimePickerTimeSlots,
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  TimePicker,
  TimePickerApply,
  TimePickerCancel,
  TimePickerField,
  TimePickerSlots,
  TimePickerContent,
  TimePickerFooter,
  TimePickerHeader,
  TimePickerClear,
  TimePickerTitle,
  TimePickerTrigger,
  TimePickerValue,
} from "@/components/ui/shadcn-extended/time-picker"
import {
  TimeRangePicker,
  TimeRangePickerApply,
  TimeRangePickerCancel,
  TimeRangePickerContent,
  TimeRangePickerClear,
  TimeRangePickerFooter,
  TimeRangePickerHeader,
  TimeRangePickerField,
  TimeRangePickerSlots,
  TimeRangePickerTitle,
  TimeRangePickerTrigger,
  TimeRangePickerValue,
} from "@/components/ui/shadcn-extended/time-range-picker"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayRootProps,
} from "@/hooks/use-adaptive-overlay"
import type { useMenuListSession } from "@/components/ui/shadcn-extended/menu-list"
import type { useNavListSession } from "@/components/ui/shadcn-extended/nav-list"
import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  SAMPLE_PROJECTS,
  type BuilderContentId,
  type BuilderPopoverAlign,
  CONTENT_STATE_KEY,
  FRAMEWORK_OPTIONS,
  type StudioPairPlan,
} from "./adaptive-builder-model"
import {
  FACET_ITEMS,
  formatDateTimeShort,
  formatPickerDates,
  formatTimeShort,
  formatTimeRangeShort,
  FRAMEWORK_SELECT_ITEMS,
  getStagedSummaryForContent,
  renderPayloadContentBody,
  StagedDraftBanner,
  type StudioContentContext,
  type StudioStagedControllers,
} from "./adaptive-builder-payloads"

export function StageBadgeFrame({
  badge,
  children,
}: {
  readonly badge: string
  readonly children: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-2.5">
      {children}
      <Badge variant="outline" role="status">
        {badge}
      </Badge>
    </div>
  )
}

export function menuStatusLabel(ctx: StudioContentContext): string {
  return `Last: ${ctx.state.lastMenuAction} · ${ctx.state.density}${ctx.state.showGrid ? " · grid" : ""}`
}

export function StagedActionButtons({
  size = "xs",
  onCancel,
  onApply,
}: {
  readonly size?: "xs" | "sm" | "default"
  readonly onCancel: () => void
  readonly onApply: () => void
}) {
  return (
    <>
      <Button type="button" size={size} variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      <Button type="button" size={size} onClick={onApply}>
        Apply
      </Button>
    </>
  )
}

function PickerReadoutFrame({
  label,
  value,
  mono = false,
  maxWidth = false,
  children,
}: {
  readonly label: string
  readonly value: string
  readonly mono?: boolean
  readonly maxWidth?: boolean
  readonly children: ReactNode
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2",
        maxWidth ? "w-full max-w-xs" : "items-center",
      )}
    >
      {children}
      <p
        className={cn("text-xs text-muted-foreground", mono ? "font-mono" : "")}
      >
        {label}: <span className="font-medium text-foreground">{value}</span>
      </p>
    </div>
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
  ctx,
  isInline,
}: {
  readonly kind: "card-list" | "data-table" | "split-workbench"
  readonly ctx: StudioContentContext
  readonly isInline: boolean
}) {
  const selectProject = (id: string) => ctx.patch({ selectedProject: id })
  const save = () => ctx.patch((p) => ({ savedCount: p.savedCount + 1 }))

  if (kind === "card-list") {
    return (
      <div
        className={cn("grid w-full gap-2.5", isInline ? "max-w-md" : "py-1")}
      >
        {SAMPLE_PROJECTS.map((project) => {
          const selected = project.id === ctx.state.selectedProject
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
                {["Project", "Owner", "Status", "Updated"].map((heading) => (
                  <TableHead className={cellClassName} key={heading}>
                    {heading}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {SAMPLE_PROJECTS.map((project) => {
                const selected = project.id === ctx.state.selectedProject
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
    SAMPLE_PROJECTS.find((item) => item.id === ctx.state.selectedProject) ??
    SAMPLE_PROJECTS[0]!
  return (
    <div className="@container flex w-full flex-col gap-2.5">
      <div className="grid w-full grid-cols-1 gap-3 @min-[32rem]:grid-cols-12">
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
                {ctx.state.savedCount
                  ? `Saved (${ctx.state.savedCount})`
                  : "Save changes"}
              </Button>
            }
          />
        </div>
      </div>
    </div>
  )
}

export function renderContentBody(
  plan: StudioPairPlan,
  stagedActive: boolean,
  ctx: StudioContentContext,
  presentation: "overlay" | "inline",
): ReactNode {
  const isInline = presentation === "inline"
  const contentId = plan.pair.content.id
  if (
    contentId === "card-list" ||
    contentId === "data-table" ||
    contentId === "split-workbench"
  ) {
    return <StudioProjectView kind={contentId} ctx={ctx} isInline={isInline} />
  }
  return renderPayloadContentBody({
    contentId,
    plan,
    stagedActive,
    ctx,
    presentation,
  })
}

export interface StageRenderContext {
  readonly setSelectAllButton: (button: HTMLButtonElement | null) => void
  readonly getSelectAllButton: () => HTMLButtonElement | null
  readonly menu: ReturnType<
    typeof useMenuListSession<ReturnType<typeof useAdaptiveOverlay>>
  >
  readonly nav: ReturnType<
    typeof useNavListSession<ReturnType<typeof useAdaptiveOverlay>>
  >
  readonly localPicker: Pick<AdaptiveOverlayRootProps, "open" | "onOpenChange">
  readonly contentCtx: StudioContentContext
  readonly activeOverlay: ReturnType<typeof useAdaptiveOverlay>
  readonly syncOverlay: boolean
  readonly sharedRange: boolean
}

export function toNoModalRootProps<T extends Partial<AdaptiveOverlayRootProps>>(
  root: T,
): Omit<T, "modal"> {
  const { modal: _, ...rest } = root
  return rest
}

export function toBooleanModalRootProps(
  root: AdaptiveOverlayRootProps,
  modal: boolean,
  vetoItemPress = false,
): Omit<AdaptiveOverlayRootProps, "modal"> & { readonly modal: boolean } {
  const base = { ...toNoModalRootProps(root), modal }
  if (!vetoItemPress) return base
  return {
    ...base,
    onOpenChange: (nextOpen, details) => {
      if (!nextOpen && details?.reason === "item-press") {
        details.cancel()
        return
      }
      root.onOpenChange(nextOpen, details)
    },
  }
}

export function getStagedActions(
  contentId: BuilderContentId,
  staged: StudioStagedControllers,
) {
  const key = CONTENT_STATE_KEY[contentId]
  return key ? staged[key] : null
}

export function stagedHandlers(
  id: BuilderContentId,
  ctx: StudioContentContext,
) {
  const actions = getStagedActions(id, ctx.staged)
  return {
    applyStaged() {
      actions?.commit()
      ctx.onCloseOverlay()
    },
    cancelStaged() {
      actions?.discard()
      ctx.onCloseOverlay()
    },
  }
}

export function StudioAlertSurface({
  plan,
  ctx,
}: {
  readonly plan: StudioPairPlan
  readonly ctx: StageRenderContext
}) {
  const { syncOverlay, activeOverlay, contentCtx } = ctx
  const { projectName, confirmedCount } = contentCtx.state
  const kind =
    plan.pair.container.id === "alert-dialog" ? "alert-dialog" : "alert-drawer"
  const edge = plan.pair.container.edge
  const rootProps = toNoModalRootProps(
    syncOverlay
      ? activeOverlay.root
      : plan.needsLocalOpen
        ? ctx.localPicker
        : {},
  )
  const triggerProps = syncOverlay ? activeOverlay.trigger : {}
  const contentProps = syncOverlay ? activeOverlay.content : {}
  const handleConfirm = () => {
    contentCtx.patch((p) => ({ confirmedCount: p.confirmedCount + 1 }))
    contentCtx.onCloseOverlay()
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
          <AlertDrawerContent
            {...contentProps}
            edge={edge}
            className="data-[swipe-axis=y]:max-h-[calc(100dvh-1rem)]"
          >
            <AlertDrawerHeader className="mb-4 shrink overflow-y-auto">
              <AlertDrawerTitle>{titleText}</AlertDrawerTitle>
              <AlertDrawerDescription>
                Non-dismissible AlertDrawer ({edge} edge) with Cancel-first
                focus.
              </AlertDrawerDescription>
            </AlertDrawerHeader>
            <AlertDrawerFooter className="*:min-h-11">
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
            </AlertDrawerFooter>
          </AlertDrawerContent>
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

export function renderNativePopoverFastPath(
  plan: StudioPairPlan,
  stagedActive: boolean,
  ctx: StageRenderContext,
): ReactNode {
  const { pair } = plan
  const { contentCtx, activeOverlay, syncOverlay } = ctx
  const side = pair.container.edge
  const align = pair.container.align
  const hookStaged = plan.stagedBinding === "hook" && stagedActive
  const nativeStaged = plan.stagedBinding === "native" && stagedActive
  const showDraft = syncOverlay || ctx.localPicker.open
  const rootProps = syncOverlay
    ? activeOverlay.root
    : plan.needsLocalOpen
      ? ctx.localPicker
      : {}
  const triggerProps = syncOverlay ? activeOverlay.trigger : {}
  const contentProps = syncOverlay ? activeOverlay.content : {}
  const stagedSummary = hookStaged
    ? getStagedSummaryForContent(pair.content.id, contentCtx.staged)
    : null
  const stagedBanner =
    stagedSummary !== null ? (
      <StagedDraftBanner summary={stagedSummary} />
    ) : null
  const { applyStaged, cancelStaged } = stagedHandlers(
    pair.content.id,
    contentCtx,
  )
  const popupStagedFooter = hookStaged ? (
    <div className="flex items-center justify-end gap-1.5 border-t border-border p-1.5">
      <StagedActionButtons onCancel={cancelStaged} onApply={applyStaged} />
    </div>
  ) : null

  switch (pair.content.id) {
    case "faceted-filter": {
      const ctrl = contentCtx.staged["faceted-filter"]
      return (
        <PickerReadoutFrame
          label="Active"
          value={ctrl.committed.join(", ") || "None"}
        >
          <FacetedFilter
            inputValue={syncOverlay ? contentCtx.facetQuery : undefined}
            onInputValueChange={
              syncOverlay ? contentCtx.setFacetQuery : undefined
            }
            {...rootProps}
            title="Status"
            items={FACET_ITEMS}
            value={hookStaged && showDraft ? ctrl.draft : ctrl.committed}
            onValueChange={(next) =>
              hookStaged ? ctrl.setDraft(next) : ctrl.commit(next)
            }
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
                  {ctrl.isDirty ? "Unsaved" : "Synced"} · {ctrl.draft.length}{" "}
                  selected · {ctrl.committed.length} saved
                </p>
              )}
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
        </PickerReadoutFrame>
      )
    }

    case "combobox": {
      const ctrl = contentCtx.staged.framework
      return (
        <PickerReadoutFrame
          maxWidth
          label="Selected"
          value={ctrl.committed ?? "None"}
        >
          <Combobox
            inputValue={
              syncOverlay
                ? (contentCtx.frameworkQuery ?? ctrl.committed ?? "")
                : undefined
            }
            onInputValueChange={(next, details) => {
              if (syncOverlay && details.reason !== "none")
                contentCtx.setFrameworkQuery(next)
            }}
            {...(syncOverlay
              ? toBooleanModalRootProps(activeOverlay.root, false, hookStaged)
              : { ...rootProps, modal: false as const })}
            items={FRAMEWORK_OPTIONS}
            value={hookStaged && showDraft ? ctrl.draft : ctrl.committed}
            onValueChange={(next) => {
              const resolved = typeof next === "string" ? next : null
              if (hookStaged) ctrl.setDraft(resolved)
              else ctrl.commit(resolved)
            }}
          >
            <ComboboxInput
              {...triggerProps}
              aria-label="Target framework"
              data-adaptive-focus="framework"
              placeholder="Search frameworks…"
              className="w-full"
            />
            <ComboboxContent {...contentProps} side={side} align={align}>
              {stagedBanner !== null ? (
                <div className="p-1.5">{stagedBanner}</div>
              ) : null}
              <ComboboxEmpty>No frameworks found.</ComboboxEmpty>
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
        </PickerReadoutFrame>
      )
    }

    case "select": {
      const ctrl = contentCtx.staged.framework
      return (
        <PickerReadoutFrame
          maxWidth
          label="Selected"
          value={ctrl.committed ?? "None"}
        >
          <Select
            {...(syncOverlay
              ? toBooleanModalRootProps(
                  activeOverlay.root,
                  activeOverlay.modal === true,
                  hookStaged,
                )
              : rootProps)}
            items={FRAMEWORK_SELECT_ITEMS}
            value={
              (hookStaged && showDraft ? ctrl.draft : ctrl.committed) ??
              FRAMEWORK_OPTIONS[0]!
            }
            onValueChange={(next) =>
              hookStaged ? ctrl.setDraft(next) : ctrl.commit(next)
            }
          >
            <SelectTrigger
              {...triggerProps}
              aria-label="Target framework"
              className="w-full"
            >
              <SelectValue placeholder="Choose framework" />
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
        </PickerReadoutFrame>
      )
    }

    case "date-picker":
    case "date-range-picker":
    case "time-picker":
    case "time-range-picker":
    case "date-time-picker": {
      const temporalProps = <T,>(ctrl: {
        readonly draft: T
        readonly committed: T
        readonly setDraft: (next: T) => void
        readonly commit: (next: T) => void
      }) => ({
        ...rootProps,
        commitMode: (nativeStaged ? "staged" : "immediate") as
          "staged" | "immediate",
        closeOnSelect: !hookStaged,
        value: hookStaged && showDraft ? ctrl.draft : ctrl.committed,
        onValueChange: (next: T) =>
          hookStaged ? ctrl.setDraft(next) : ctrl.commit(next),
      })
      const renderTemporalPopup = <T,>({
        id,
        committedLabel,
        ctrl,
        parts,
        triggerIcon,
        body,
        wrapRoot,
      }: {
        readonly id: TemporalContentId
        readonly committedLabel: string
        readonly ctrl: {
          readonly draft: T
          readonly committed: T
          readonly setDraft: (next: T) => void
          readonly commit: (next: T) => void
        }
        readonly parts: TemporalPopupParts
        readonly triggerIcon?: ReactNode
        readonly body: ReactNode
        readonly wrapRoot: (
          props: ReturnType<typeof temporalProps<T>>,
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
          <PickerReadoutFrame mono label="Committed" value={committedLabel}>
            {wrapRoot(
              temporalProps(ctrl),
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
          </PickerReadoutFrame>
        )
      }

      if (pair.content.id === "date-picker") {
        const ctrl = contentCtx.staged["date-picker"]
        return renderTemporalPopup({
          id: "date-picker",
          committedLabel: ctrl.committed?.toString() ?? "None",
          ctrl,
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
              <DatePickerField aria-label="Date" />
              <DatePickerCalendar />
            </>
          ),
          wrapRoot: (props, children) => (
            <DatePicker {...props}>{children}</DatePicker>
          ),
        })
      }

      if (pair.content.id === "date-range-picker") {
        const ctrl = contentCtx.staged["date-range-picker"]
        return renderTemporalPopup({
          id: "date-range-picker",
          committedLabel: formatPickerDates(ctrl.committed),
          ctrl,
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
              <DateRangePickerField bound="start" aria-label="Check-in" />
              <DateRangePickerField bound="end" aria-label="Check-out" />
              <DateRangePickerCalendar />
            </>
          ),
          wrapRoot: (props, children) => (
            <DateRangePicker {...props}>{children}</DateRangePicker>
          ),
        })
      }

      if (pair.content.id === "time-picker") {
        const ctrl = contentCtx.staged["time-picker"]
        return renderTemporalPopup({
          id: "time-picker",
          committedLabel: formatTimeShort(ctrl.committed),
          ctrl,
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
              <TimePickerField aria-label="Meeting time" />
              <TimePickerSlots
                aria-label="Available times"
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
        const ctrl = contentCtx.staged["time-range-picker"]
        return renderTemporalPopup({
          id: "time-range-picker",
          committedLabel: formatTimeRangeShort(ctrl.committed),
          ctrl,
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
          body: (
            <>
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
            </>
          ),
          wrapRoot: (props, children) => (
            <TimeRangePicker {...props} {...STUDIO_TIMES["time-range-picker"]}>
              {children}
            </TimeRangePicker>
          ),
        })
      }

      const ctrl = contentCtx.staged["date-time-picker"]
      return renderTemporalPopup({
        id: "date-time-picker",
        committedLabel: formatDateTimeShort(ctrl.committed),
        ctrl,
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
            <DateTimePickerTimeField aria-label="Meeting time" />
            <DateTimePickerOccurrence />
            <DateTimePickerTimeSlots aria-label="Available times" />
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
