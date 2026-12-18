"use client"

import {
  Fragment,
  useCallback,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react"
import type { CalendarDate, Time, ZonedDateTime } from "@internationalized/date"
import { cn } from "cn"
import type { DateRange } from "react-day-picker"

import { Badge } from "@/components/ui/badge"
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldLabel } from "@/components/ui/field"
import { createFacetItems } from "@/components/ui/shadcn-extended/faceted-filter"
import {
  MenuItem,
  MenuList,
  useMenuListSession,
} from "@/components/ui/shadcn-extended/menu-list"
import { useNavListSession } from "@/components/ui/shadcn-extended/nav-list"
import {
  TimeRangePickerField,
  TimeRangePickerPanel,
  TimeRangePickerSlots,
} from "@/components/ui/shadcn-extended/time-range-picker"
import {
  useAdaptiveOverlay,
  type AdaptiveOverlayRootProps,
} from "@/hooks/use-adaptive-overlay"
import { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"
import { useBreadcrumbCollapse } from "@/hooks/use-breadcrumb-collapse"
import { useDrilldown } from "@/hooks/use-drilldown"
import { useStagedValue } from "@/hooks/use-staged-value"
import type { Breakpoint } from "@/lib/responsive-config"

import { isDeferredReason } from "../../lib/preview/bridge"
import {
  STATUS_OPTIONS,
  STUDIO_SEEDS,
  type ResolvedStudio,
} from "./adaptive-builder-model"
import {
  applyStudioDomainPatch,
  bindStagedValue,
  createStagedActionHandlers,
  getStagedActions,
  getStagedSummaryForContent,
  INITIAL_PICKER_DATE,
  INITIAL_PICKER_DATES,
  INITIAL_STUDIO_DATE,
  INITIAL_STUDIO_DATE_RANGE,
  INITIAL_STUDIO_DATE_TIME,
  INITIAL_STUDIO_DOMAIN_STATE,
  INITIAL_STUDIO_TIME,
  INITIAL_STUDIO_TIME_RANGE,
  isSameStudioDate,
  isSameStudioDateRange,
  isSameStudioStringList,
  isStagedActive,
  resolveBooleanModalRootProps,
  resolveLocalPickerOpenChange,
  resolveNoModalOverlayRootProps,
  resolveOpeningMode,
  resolveOverlayRootProps,
  resolveSummaryKey,
  SELECTABLE_DOCS,
  shouldShowDraft,
  STUDIO_BREADCRUMB_ITEMS,
  summarizeStagedState,
  type BuilderDrilldownView,
  type StagedDraftSummary,
  type StudioBreadcrumbSegment,
  type StudioDomainPatch,
  type StudioDomainState,
  type StudioOverlayPolicySnapshot,
  type StudioOverlayRootSources,
  type StudioPayloadSession,
  type StudioSession,
  type StudioSessionQueries,
  type StudioStagedControllers,
} from "./adaptive-builder-session"
import {
  BULK_ACTIONS_SPEC,
  TEMPORAL_FIELD_SPECS,
} from "./definitions/payload-specs"
import { documentItems } from "./menus-nav/adaptive-builder-menu-items"
import { navigationItems } from "./menus-nav/adaptive-builder-nav-items"

export const FACET_ITEMS = createFacetItems(STATUS_OPTIONS)

function useLocalStaged<T>(
  initialValue: T,
  isEqual?: ((a: T, b: T) => boolean) | undefined,
) {
  const [value, setValue] = useState<T>(initialValue)
  return useStagedValue({ value, onValueChange: setValue, isEqual })
}

function useStudioStagedPickers(): StudioStagedControllers {
  const calendar = useLocalStaged<Date | undefined>(
    INITIAL_STUDIO_DATE,
    isSameStudioDate,
  )
  const calendarRange = useLocalStaged<DateRange | undefined>(
    INITIAL_STUDIO_DATE_RANGE,
    isSameStudioDateRange,
  )
  const datePicker = useLocalStaged<CalendarDate | null>(INITIAL_PICKER_DATE)
  const dateRangePicker = useLocalStaged<typeof INITIAL_PICKER_DATES | null>(
    INITIAL_PICKER_DATES,
  )
  const timePicker = useLocalStaged<Time | null>(INITIAL_STUDIO_TIME)
  const timeRangePicker = useLocalStaged<
    typeof INITIAL_STUDIO_TIME_RANGE | null
  >(INITIAL_STUDIO_TIME_RANGE)
  const dateTimePicker = useLocalStaged<ZonedDateTime | null>(
    INITIAL_STUDIO_DATE_TIME,
  )
  const facetedFilter = useLocalStaged<readonly string[]>(
    STUDIO_SEEDS["faceted-filter"],
    isSameStudioStringList,
  )
  const framework = useLocalStaged<string | null>(STUDIO_SEEDS.framework)
  return {
    calendar,
    "calendar-range": calendarRange,
    "date-picker": datePicker,
    "date-range-picker": dateRangePicker,
    "time-picker": timePicker,
    "time-range-picker": timeRangePicker,
    "date-time-picker": dateTimePicker,
    "faceted-filter": facetedFilter,
    framework,
  }
}

export function SharedMenuItems({
  state,
  patch,
}: {
  readonly state: Pick<StudioDomainState, "showGrid" | "density">
  readonly patch: (update: StudioDomainPatch) => void
}) {
  const onAction = (action: string) => patch({ lastMenuAction: action })
  return documentItems(
    state.showGrid,
    (showGrid) => patch({ showGrid }),
    state.density,
    (density) => patch({ density }),
    onAction,
  )
}

export function SharedNavItems({
  state,
  patch,
}: {
  readonly state: Pick<StudioDomainState, "activeRoute">
  readonly patch: (update: StudioDomainPatch) => void
}) {
  return navigationItems(state.activeRoute, (activeRoute) =>
    patch({ activeRoute }),
  )
}

export function secondaryMenuItems(
  items: readonly string[],
  patch: (update: StudioDomainPatch) => void,
) {
  return items.map((label) => (
    <MenuItem key={label} onClick={() => patch({ lastMenuAction: label })}>
      {label}
    </MenuItem>
  ))
}

export function useStudioSession(
  studio: ResolvedStudio,
  liveBreakpoint: Breakpoint,
): StudioSession {
  const {
    activeBranchByBreakpoint,
    breadcrumbCollapseMap,
    stagedStateKey,
    syncOverlay,
    sharedRange,
  } = studio
  const activeBranch = activeBranchByBreakpoint[liveBreakpoint]
  const activePair = activeBranch.plan?.pair ?? null
  const nextMode = activePair?.staged ? "staged" : "immediate"

  const projectFormId = useId()
  const selectAllRef = useRef<HTMLButtonElement>(null)
  const setSelectAllButton = useCallback((button: HTMLButtonElement | null) => {
    selectAllRef.current = button
  }, [])
  const getSelectAllButton = useCallback(() => selectAllRef.current, [])

  const [commandQuery, setCommandQuery] = useState("")
  const [facetQuery, setFacetQuery] = useState("")
  const [frameworkQuery, setFrameworkQuery] = useState<string | null>(null)
  const rawOverlay = useAdaptiveOverlay({
    commitMode: nextMode,
    onOpenChangeComplete(open) {
      if (!open) {
        setCommandQuery("")
        setFacetQuery("")
        setFrameworkQuery(null)
      }
    },
  })
  const drilldown = useDrilldown<BuilderDrilldownView>({ defaultView: "root" })
  const section = useAdaptiveSelection<string>("overview")
  const staged = useStudioStagedPickers()
  const [domainState, setDomainState] = useState<StudioDomainState>(
    INITIAL_STUDIO_DOMAIN_STATE,
  )
  const patchDomainState = useCallback((update: StudioDomainPatch) => {
    setDomainState((prev) => applyStudioDomainPatch(prev, update))
  }, [])

  const controller =
    syncOverlay && stagedStateKey ? staged[stagedStateKey] : null
  const overlay = controller ? controller.bindOverlay(rawOverlay) : rawOverlay

  const openingTier = activeBranch.openingBreakpoint
  const [openedAt, setOpenedAt] = useState<Breakpoint | null>(null)
  if (openedAt !== null && (openedAt !== openingTier || syncOverlay)) {
    setOpenedAt(null)
  }
  const localPicker: Pick<AdaptiveOverlayRootProps, "open" | "onOpenChange"> = {
    open: openedAt === openingTier,
    onOpenChange(next, details) {
      const decision = resolveLocalPickerOpenChange({
        nextOpen: next,
        reason: details?.reason,
        activePairStaged: activePair?.staged === true,
        openingBreakpoint: openingTier,
      })
      if (decision.canceled) {
        details?.cancel()
        return
      }
      if (decision.discardStaged && activePair) {
        getStagedActions(activePair.content.id, staged)?.discard()
      }
      setOpenedAt(decision.nextOpenedAt)
    },
  }

  const overlayOpen = syncOverlay ? overlay.open : localPicker.open
  const closeOverlay = syncOverlay ? overlay.close : () => setOpenedAt(null)
  const showDraft = shouldShowDraft(syncOverlay, overlayOpen)

  const nav = useNavListSession(
    overlay,
    <SharedNavItems state={domainState} patch={patchDomainState} />,
    {
      entry: "menu",
      mode: activePair?.content.navMode ?? "drilldown",
    },
  )
  const menu = useMenuListSession(
    overlay,
    <SharedMenuItems state={domainState} patch={patchDomainState} />,
    activePair?.content.menuSubMode,
  )

  const rootSources: StudioOverlayRootSources = {
    syncOverlay,
    overlayRoot: overlay.root,
    navRoot: nav.root,
    menuRoot: menu.root,
    localPicker,
    bindDrilldown: drilldown.bindOverlay,
  }
  const policySnapshot: StudioOverlayPolicySnapshot = {
    syncOverlay,
    isSwapActive: overlay.isSwapActive,
    commitMode: overlay.commitMode,
  }

  const queries: StudioSessionQueries = {
    commandProps: {
      value: syncOverlay ? commandQuery : undefined,
      onValueChange: syncOverlay ? setCommandQuery : undefined,
    },
    facetProps: {
      inputValue: syncOverlay ? facetQuery : undefined,
      onInputValueChange: syncOverlay ? setFacetQuery : undefined,
    },
    inlineFrameworkProps: {
      inputValue: syncOverlay ? (frameworkQuery ?? "") : undefined,
      onInputValueChange: syncOverlay ? setFrameworkQuery : undefined,
    },
    popupFrameworkProps: {
      inputValue: syncOverlay
        ? (frameworkQuery ?? staged.framework.committed ?? "")
        : undefined,
      onInputValueChange(next, details) {
        if (syncOverlay && details.reason !== "none") {
          setFrameworkQuery(next)
        }
      },
    },
  }

  const summaryKey = resolveSummaryKey({
    activePair,
    sharedRange,
    stagedStateKey,
  })
  const stagedSummary =
    summaryKey !== undefined ? summarizeStagedState(summaryKey, staged) : null
  const showPendingEdits =
    stagedSummary !== null && stagedSummary.isDirty && showDraft
  const openingMode = resolveOpeningMode({
    syncOverlay,
    overlayOpen: overlay.open,
    activePair,
    commitMode: overlay.commitMode,
  })
  const rawDeferred = syncOverlay
    ? overlay.content["data-adaptive-deferred"]
    : undefined
  const deferred = isDeferredReason(rawDeferred) ? rawDeferred : undefined

  const getSessionContentProps: StudioSession["getSessionContentProps"] = (
    plan,
  ) =>
    syncOverlay
      ? plan.sessionChannel === "nav"
        ? nav.content
        : plan.sessionChannel === "menu"
          ? menu.content
          : overlay.content
      : {}

  return {
    state: domainState,
    patch: patchDomainState,
    projectFormId,
    closeOverlay,
    queries,
    drilldown,
    section,
    breadcrumbCollapseMap,
    bindStaged: (key, hookStaged) =>
      bindStagedValue(staged[key], { hookStaged, showDraft }),
    getStagedSummary: (contentId) =>
      getStagedSummaryForContent(contentId, staged),
    syncOverlay,
    sharedRange,
    overlayOpen,
    overlay,
    nav,
    menu,
    setSelectAllButton,
    isStagedActive: (plan) => isStagedActive(plan, policySnapshot),
    getStagedHandlers: (contentId) =>
      createStagedActionHandlers(contentId, staged, closeOverlay),
    getOverlayRootProps: (plan) => resolveOverlayRootProps(plan, rootSources),
    getNoModalOverlayRootProps: (plan) =>
      resolveNoModalOverlayRootProps(plan, rootSources),
    getBooleanModalRootProps: (plan, options) =>
      resolveBooleanModalRootProps(plan, rootSources, options),
    getTriggerProps: () => (syncOverlay ? overlay.trigger : {}),
    getSessionContentProps,
    getOverlayContentProps: (plan, options) => {
      const focusAfterAction = { finalFocus: getSelectAllButton }
      return {
        ...(options?.focusSelectAll
          ? syncOverlay
            ? overlay.getContentProps(focusAfterAction)
            : focusAfterAction
          : getSessionContentProps(plan)),
        "data-surface": plan.pair.container.id,
        "data-edge": plan.pair.container.edge,
      }
    },
    stagedSummary,
    showPendingEdits,
    openingMode,
    deferred,
  }
}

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

export function StagedDraftBanner({
  summary,
}: {
  readonly summary: StagedDraftSummary
}) {
  return (
    <div
      data-testid="adaptive-builder-staged-banner"
      className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={summary.isDirty ? "default" : "secondary"}>
          {summary.isDirty ? "Draft (unsaved)" : "Synced"}
        </Badge>
        <span className="font-mono text-foreground">{summary.draftLabel}</span>
      </div>
      <span className="text-muted-foreground">
        Committed:{" "}
        <span className="font-mono text-foreground">
          {summary.committedLabel}
        </span>
      </span>
    </div>
  )
}

export function StudioReadoutText({
  label,
  value,
  mono = false,
}: {
  readonly label: string
  readonly value: string
  readonly mono?: boolean | undefined
}) {
  return (
    <p className={cn("text-xs text-muted-foreground", mono ? "font-mono" : "")}>
      {label}: <span className="font-medium text-foreground">{value}</span>
    </p>
  )
}

export function StudioReadoutFrame({
  label,
  value,
  mono = false,
  showReadout = true,
  banner,
  className,
  children,
}: {
  readonly label: string
  readonly value: string
  readonly mono?: boolean | undefined
  readonly showReadout?: boolean | undefined
  readonly banner?: ReactNode | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {banner}
      {children}
      {showReadout ? (
        <StudioReadoutText label={label} value={value} mono={mono} />
      ) : null}
    </div>
  )
}

export function StudioTimeRangeFields() {
  return (
    <>
      {TEMPORAL_FIELD_SPECS.timeRangeBounds.map(
        ({ bound, fieldAriaLabel, slotsAriaLabel }) => (
          <Fragment key={bound}>
            <TimeRangePickerField bound={bound} aria-label={fieldAriaLabel} />
            <TimeRangePickerSlots
              bound={bound}
              aria-label={slotsAriaLabel}
              className="max-h-36 grid-cols-3"
            />
          </Fragment>
        ),
      )}
    </>
  )
}

export function StudioTimeRangePanel({
  className,
}: {
  readonly className?: string | undefined
}) {
  return (
    <TimeRangePickerPanel className={className}>
      <StudioTimeRangeFields />
    </TimeRangePickerPanel>
  )
}

export function StudioSelectableRows({
  state,
  patch,
  selectAllRef,
}: {
  readonly state: Pick<StudioDomainState, "selectedDocIds" | "lastBulkAction">
  readonly patch: (update: StudioDomainPatch) => void
  readonly selectAllRef?: Ref<HTMLButtonElement> | undefined
}) {
  const { selectedDocIds, lastBulkAction } = state
  const allSelected = selectedDocIds.length === SELECTABLE_DOCS.length
  return (
    <div className="flex w-full max-w-md flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          ref={selectAllRef}
          type="button"
          size="xs"
          variant="outline"
          onClick={() =>
            patch((prev) => ({
              selectedDocIds:
                prev.selectedDocIds.length === SELECTABLE_DOCS.length
                  ? []
                  : SELECTABLE_DOCS.map((doc) => doc.id),
            }))
          }
        >
          {allSelected
            ? BULK_ACTIONS_SPEC.clearAllLabel
            : BULK_ACTIONS_SPEC.selectAllLabel}
        </Button>
        <Badge variant="outline">
          {selectedDocIds.length} selected · Last: {lastBulkAction}
        </Badge>
      </div>
      <ul
        aria-label="Selectable studio documents"
        className="flex w-full flex-col divide-y divide-border rounded-lg border border-border bg-card"
      >
        {SELECTABLE_DOCS.map((doc) => {
          const checkboxId = `adaptive-studio-doc-${doc.id}`
          return (
            <li
              key={doc.id}
              className="flex items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-muted/50"
            >
              <Field orientation="horizontal" className="min-w-0">
                <Checkbox
                  id={checkboxId}
                  checked={selectedDocIds.includes(doc.id)}
                  onCheckedChange={() =>
                    patch((prev) => ({
                      selectedDocIds: prev.selectedDocIds.includes(doc.id)
                        ? prev.selectedDocIds.filter((item) => item !== doc.id)
                        : [...prev.selectedDocIds, doc.id],
                    }))
                  }
                />
                <FieldLabel htmlFor={checkboxId}>{doc.name}</FieldLabel>
              </Field>
              <span className="text-xs text-muted-foreground">{doc.owner}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function StudioCollapsedBreadcrumbMenuList({
  collapsed,
  session,
}: {
  readonly collapsed: readonly StudioBreadcrumbSegment[]
  readonly session: Pick<
    StudioPayloadSession,
    "state" | "patch" | "closeOverlay"
  >
}) {
  return (
    <div className="flex flex-col gap-2.5 py-1">
      <MenuList onClose={session.closeOverlay}>
        {collapsed.map((item) => (
          <MenuItem
            key={item.id}
            onClick={() => session.patch({ activeBreadcrumbId: item.id })}
          >
            <span>{item.label}</span>
            {item.id === session.state.activeBreadcrumbId ? (
              <Badge variant="secondary" className="ms-auto">
                Current
              </Badge>
            ) : null}
          </MenuItem>
        ))}
      </MenuList>
    </div>
  )
}

export function StudioBreadcrumbTrailHost({
  session,
  renderEllipsisOverlay,
}: {
  readonly session: Pick<
    StudioPayloadSession,
    "state" | "patch" | "breadcrumbCollapseMap"
  >
  readonly renderEllipsisOverlay?:
    ((collapsed: readonly StudioBreadcrumbSegment[]) => ReactNode) | undefined
}) {
  const { head, collapsed, tail, isCollapsed } = useBreadcrumbCollapse(
    STUDIO_BREADCRUMB_ITEMS,
    session.breadcrumbCollapseMap,
  )
  const activeId = session.state.activeBreadcrumbId
  const activeItem =
    STUDIO_BREADCRUMB_ITEMS.find((item) => item.id === activeId) ??
    STUDIO_BREADCRUMB_ITEMS[STUDIO_BREADCRUMB_ITEMS.length - 1]!
  const activeBadgeText = `Active: ${activeItem.label} (${activeItem.href})`

  const renderSegment = (item: StudioBreadcrumbSegment) =>
    item.id === activeId ? (
      <BreadcrumbPage>{item.label}</BreadcrumbPage>
    ) : (
      <BreadcrumbLink
        href={item.href}
        onClick={(event) => {
          event.preventDefault()
          session.patch({ activeBreadcrumbId: item.id })
        }}
      >
        {item.label}
      </BreadcrumbLink>
    )

  return (
    <div
      data-testid="studio-breadcrumb-trail"
      data-collapsed={String(isCollapsed)}
      data-collapsed-count={String(collapsed.length)}
      className="flex w-full max-w-xl min-w-0 flex-col items-center gap-2.5 rounded-xl border border-border bg-card px-4 py-3.5"
    >
      <Breadcrumb aria-label="Studio breadcrumb trail">
        <BreadcrumbList>
          {head.map((item, idx) => (
            <Fragment key={item.id}>
              <BreadcrumbItem>{renderSegment(item)}</BreadcrumbItem>
              {isCollapsed || idx < head.length - 1 ? (
                <BreadcrumbSeparator />
              ) : null}
            </Fragment>
          ))}
          {isCollapsed ? (
            <>
              <BreadcrumbItem>
                {renderEllipsisOverlay !== undefined ? (
                  renderEllipsisOverlay(collapsed)
                ) : (
                  <BreadcrumbEllipsis />
                )}
              </BreadcrumbItem>
              {tail.length > 0 ? <BreadcrumbSeparator /> : null}
            </>
          ) : null}
          {tail.map((item, idx) => (
            <Fragment key={item.id}>
              <BreadcrumbItem>{renderSegment(item)}</BreadcrumbItem>
              {idx < tail.length - 1 ? <BreadcrumbSeparator /> : null}
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>

      <div className="flex w-full max-w-full min-w-0 flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
        <Badge
          variant="outline"
          title={activeBadgeText}
          className="max-w-full min-w-0 shrink"
        >
          <span className="min-w-0 truncate">{activeBadgeText}</span>
        </Badge>
        <span>
          {isCollapsed
            ? `${collapsed.length} segment${collapsed.length === 1 ? "" : "s"} collapsed in …`
            : `All ${STUDIO_BREADCRUMB_ITEMS.length} segments visible — resize or lower Max items to collapse into …`}
        </span>
      </div>
    </div>
  )
}
