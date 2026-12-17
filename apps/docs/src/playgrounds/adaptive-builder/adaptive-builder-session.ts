import {
  CalendarDate,
  parseZonedDateTime,
  Time,
  type ZonedDateTime,
} from "@internationalized/date"
import type { DateRange } from "react-day-picker"

import type { useMenuListSession } from "@/components/ui/shadcn-extended/menu-list"
import type { useNavListSession } from "@/components/ui/shadcn-extended/nav-list"
import type {
  AdaptiveOverlayContentProps,
  AdaptiveOverlayRootProps,
  AdaptiveOverlayTriggerProps,
  useAdaptiveOverlay,
} from "@/hooks/use-adaptive-overlay"
import type { useAdaptiveSelection } from "@/hooks/use-adaptive-selection"
import type { UseDrilldownResult } from "@/hooks/use-drilldown"
import type { UseStagedValueResult } from "@/hooks/use-staged-value"
import type { Breakpoint } from "@/lib/responsive-config"
import type { EdgeDirection } from "@/lib/responsive-engine"

import type {
  PreviewDeferredReason,
  PreviewOpeningMode,
} from "../../lib/preview/bridge"
import {
  CONTENT_STATE_KEY,
  FRAMEWORK_OPTIONS,
  INITIAL_PROJECT,
  STUDIO_SEEDS,
  pairSupportsStaged,
  type BuilderContainerId,
  type BuilderContentId,
  type EffectiveBuilderPair,
  type StagedStateKey,
  type StudioPairPlan,
} from "./adaptive-builder-model"
import { STUDIO_TIMES } from "./adaptive-builder-temporal"

export const FRAMEWORK_SELECT_ITEMS: Readonly<Record<string, string>> =
  Object.freeze(Object.fromEntries(FRAMEWORK_OPTIONS.map((o) => [o, o])))

export interface SelectableDoc {
  readonly id: string
  readonly name: string
  readonly owner: string
}

export const SELECTABLE_DOCS: readonly SelectableDoc[] = [
  { id: "doc-1", name: "Q4 Launch Plan", owner: "Ada" },
  { id: "doc-2", name: "Design Tokens Spec", owner: "Grace" },
  { id: "doc-3", name: "Accessibility Audit", owner: "Linus" },
] as const

export interface StudioBreadcrumbSegment {
  readonly id: string
  readonly label: string
  readonly href: string
}

export const STUDIO_BREADCRUMB_ITEMS: readonly StudioBreadcrumbSegment[] = [
  { id: "home", label: "Home", href: "/" },
  { id: "workspace", label: "Workspace", href: "/workspace" },
  {
    id: "design-system",
    label: "Design System",
    href: "/workspace/design-system",
  },
  {
    id: "components",
    label: "Components",
    href: "/workspace/design-system/components",
  },
  {
    id: "breadcrumb",
    label: "Breadcrumb",
    href: "/workspace/design-system/components/breadcrumb",
  },
] as const

export const INITIAL_STUDIO_DATE = new Date(STUDIO_SEEDS.calendar)
export const INITIAL_STUDIO_DATE_RANGE: DateRange = {
  from: new Date(STUDIO_SEEDS["calendar-range"].from),
  to: new Date(STUDIO_SEEDS["calendar-range"].to),
}
export const INITIAL_PICKER_DATE = new CalendarDate(
  ...STUDIO_SEEDS["date-picker"],
)
export const INITIAL_PICKER_DATES = {
  start: new CalendarDate(...STUDIO_SEEDS["date-range-picker"].start),
  end: new CalendarDate(...STUDIO_SEEDS["date-range-picker"].end),
}
export const INITIAL_STUDIO_TIME = new Time(...STUDIO_SEEDS["time-picker"])
export const INITIAL_STUDIO_TIME_RANGE = {
  start: new Time(...STUDIO_SEEDS["time-range-picker"].start),
  end: new Time(...STUDIO_SEEDS["time-range-picker"].end),
}
export const INITIAL_STUDIO_DATE_TIME = parseZonedDateTime(
  STUDIO_SEEDS["date-time-picker"],
)

export type BuilderDrilldownView =
  "root" | "notifications" | "quiet-hours" | "security" | "two-factor"

export interface StagedDraftSummary {
  readonly isDirty: boolean
  readonly draftLabel: string
  readonly committedLabel: string
}

export interface StudioStagedValueMap {
  readonly "faceted-filter": readonly string[]
  readonly framework: string | null
  readonly calendar: Date | undefined
  readonly "calendar-range": DateRange | undefined
  readonly "date-picker": CalendarDate | null
  readonly "date-range-picker": typeof INITIAL_PICKER_DATES | null
  readonly "time-picker": Time | null
  readonly "time-range-picker": typeof INITIAL_STUDIO_TIME_RANGE | null
  readonly "date-time-picker": ZonedDateTime | null
}

export type StudioStagedControllers = {
  readonly [K in StagedStateKey]: UseStagedValueResult<StudioStagedValueMap[K]>
}

export interface StudioStagedControllerLike<T> {
  readonly committed: T
  readonly draft: T
  readonly isDirty: boolean
  readonly setDraft: (next: T) => void
  readonly commit: (overrideValue?: T) => void
  readonly discard: () => void
}

export interface StudioStagedActionsLike {
  readonly commit: () => void
  readonly discard: () => void
}

export interface StudioStagedBinding<T> {
  readonly value: T
  readonly committed: T
  readonly draft: T
  readonly isDirty: boolean
  readonly onChange: (next: T) => void
  readonly commit: (overrideValue?: T) => void
  readonly setDraft: (next: T) => void
  readonly discard: () => void
}

export interface StudioStagedActionHandlers {
  readonly applyStaged: () => void
  readonly cancelStaged: () => void
}

export interface StudioDomainState {
  readonly calendarMonth: Date
  readonly projectName: string
  readonly projectRole: string
  readonly savedCount: number
  readonly confirmedCount: number
  readonly pushEnabled: boolean
  readonly quietEnabled: boolean
  readonly twoFactorEnabled: boolean
  readonly selectedProject: string
  readonly lastCommand: string | null
  readonly byInputCount: number
  readonly showGrid: boolean
  readonly density: string
  readonly lastMenuAction: string
  readonly activeRoute: string
  readonly activeBreadcrumbId: string
  readonly selectedDocIds: readonly string[]
  readonly lastBulkAction: string
}

export const INITIAL_STUDIO_DOMAIN_STATE: StudioDomainState = Object.freeze({
  ...INITIAL_PROJECT,
  calendarMonth: INITIAL_STUDIO_DATE,
  savedCount: 0,
  confirmedCount: 0,
  pushEnabled: true,
  quietEnabled: true,
  twoFactorEnabled: true,
  selectedProject: "shadcn-extended-core",
  lastCommand: null,
  byInputCount: 0,
  showGrid: true,
  density: "comfortable",
  lastMenuAction: "None",
  activeRoute: "#analytics",
  activeBreadcrumbId: "breadcrumb",
  selectedDocIds: ["doc-1", "doc-2"],
  lastBulkAction: "None",
})

export type StudioDomainPatch =
  | Partial<StudioDomainState>
  | ((prev: StudioDomainState) => Partial<StudioDomainState>)

export function applyStudioDomainPatch(
  prev: StudioDomainState,
  update: StudioDomainPatch,
): StudioDomainState {
  return {
    ...prev,
    ...(typeof update === "function" ? update(prev) : update),
  }
}

export function isSameStudioDate(
  a: Date | undefined,
  b: Date | undefined,
): boolean {
  return a?.getTime() === b?.getTime()
}

export function isSameStudioDateRange(
  a: DateRange | undefined,
  b: DateRange | undefined,
): boolean {
  return isSameStudioDate(a?.from, b?.from) && isSameStudioDate(a?.to, b?.to)
}

export function isSameStudioStringList(
  a: readonly string[],
  b: readonly string[],
): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i])
}

const DATE_SHORT_FMT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" })
const MONTH_DAY_FMT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
})
const DATE_TIME_SHORT_FMT = new Intl.DateTimeFormat("en-US", {
  timeZone: STUDIO_TIMES["date-time-picker"].timeZone,
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

export function formatDateShort(date: Date | undefined): string {
  return date === undefined ? "None" : DATE_SHORT_FMT.format(date)
}

export function formatDateRangeShort(range: DateRange | undefined): string {
  if (range?.from === undefined) return "None"
  if (range.to === undefined) return MONTH_DAY_FMT.format(range.from)
  return `${MONTH_DAY_FMT.format(range.from)} – ${MONTH_DAY_FMT.format(range.to)}`
}

export function formatTimeShort(value: Time | null): string {
  return value?.toString().slice(0, 5) ?? "None"
}

export function formatTimeRangeShort(
  range: typeof INITIAL_STUDIO_TIME_RANGE | null,
): string {
  return range === null
    ? "None"
    : `${formatTimeShort(range.start)} – ${formatTimeShort(range.end)}`
}

export function formatPickerDates(
  range: typeof INITIAL_PICKER_DATES | null,
): string {
  return range === null ? "None" : `${range.start} – ${range.end}`
}

export function formatDateTimeShort(date: ZonedDateTime | null): string {
  return date === null ? "None" : DATE_TIME_SHORT_FMT.format(date.toDate())
}

const STAGED_FORMATTERS: {
  readonly [K in StagedStateKey]: (value: StudioStagedValueMap[K]) => string
} = {
  calendar: formatDateShort,
  "calendar-range": formatDateRangeShort,
  "date-picker": (v) => v?.toString() ?? "None",
  "date-range-picker": formatPickerDates,
  "time-picker": formatTimeShort,
  "time-range-picker": formatTimeRangeShort,
  "date-time-picker": formatDateTimeShort,
  "faceted-filter": (v) => v.join(", ") || "None",
  framework: (v) => v ?? "None",
}

export function summarizeStagedState<K extends StagedStateKey>(
  key: K,
  staged: StudioStagedControllers,
): StagedDraftSummary {
  const ctrl = staged[key]
  const fmt = STAGED_FORMATTERS[key]
  return {
    isDirty: ctrl.isDirty,
    draftLabel: fmt(ctrl.draft),
    committedLabel: fmt(ctrl.committed),
  }
}

export function getStagedSummaryForContent(
  contentId: BuilderContentId,
  staged: StudioStagedControllers,
): StagedDraftSummary | null {
  const key = CONTENT_STATE_KEY[contentId]
  return key ? summarizeStagedState(key, staged) : null
}

export function getStagedActions(
  contentId: BuilderContentId,
  staged: Readonly<Partial<Record<StagedStateKey, StudioStagedActionsLike>>>,
): StudioStagedActionsLike | null {
  const key = CONTENT_STATE_KEY[contentId]
  return key ? (staged[key] ?? null) : null
}

export function menuStatusLabel(
  state: Pick<StudioDomainState, "lastMenuAction" | "density" | "showGrid">,
): string {
  return `Last: ${state.lastMenuAction} · ${state.density}${state.showGrid ? " · grid" : ""}`
}

export interface StudioOverlayPolicySnapshot {
  readonly syncOverlay: boolean
  readonly isSwapActive: boolean
  readonly commitMode: PreviewOpeningMode
}

export function isStagedActive(
  plan: StudioPairPlan,
  policy: StudioOverlayPolicySnapshot,
): boolean {
  const { pair } = plan
  return policy.syncOverlay &&
    policy.isSwapActive &&
    pairSupportsStaged(pair.container.id, pair.content.id)
    ? policy.commitMode === "staged"
    : pair.staged
}

export function resolveOpeningMode(input: {
  readonly syncOverlay: boolean
  readonly overlayOpen: boolean
  readonly activePair: EffectiveBuilderPair | null
  readonly commitMode: PreviewOpeningMode
}): PreviewOpeningMode | undefined {
  if (!input.syncOverlay || !input.overlayOpen || input.activePair === null) {
    return undefined
  }
  const nextMode: PreviewOpeningMode = input.activePair.staged
    ? "staged"
    : "immediate"
  return pairSupportsStaged(
    input.activePair.container.id,
    input.activePair.content.id,
  ) && input.commitMode !== nextMode
    ? input.commitMode
    : undefined
}

export function resolveSummaryKey(input: {
  readonly activePair: EffectiveBuilderPair | null
  readonly sharedRange: boolean
  readonly stagedStateKey: StagedStateKey | undefined
}): StagedStateKey | undefined {
  return input.activePair?.content.id === "time-range-picker" &&
    (input.sharedRange || input.activePair.staged)
    ? "time-range-picker"
    : input.stagedStateKey
}

export function shouldShowDraft(
  syncOverlay: boolean,
  overlayOpen: boolean,
): boolean {
  return syncOverlay || overlayOpen
}

export function bindStagedValue<T>(
  ctrl: StudioStagedControllerLike<T>,
  options: {
    readonly hookStaged: boolean
    readonly showDraft: boolean
  },
): StudioStagedBinding<T> {
  return {
    value:
      options.hookStaged && options.showDraft ? ctrl.draft : ctrl.committed,
    committed: ctrl.committed,
    draft: ctrl.draft,
    isDirty: ctrl.isDirty,
    onChange: options.hookStaged
      ? (next) => ctrl.setDraft(next)
      : (next) => ctrl.commit(next),
    commit: ctrl.commit,
    setDraft: ctrl.setDraft,
    discard: ctrl.discard,
  }
}

export function createStagedActionHandlers(
  contentId: BuilderContentId,
  staged: Readonly<Partial<Record<StagedStateKey, StudioStagedActionsLike>>>,
  closeOverlay: () => void,
): StudioStagedActionHandlers {
  const actions = getStagedActions(contentId, staged)
  return {
    applyStaged() {
      actions?.commit()
      closeOverlay()
    },
    cancelStaged() {
      actions?.discard()
      closeOverlay()
    },
  }
}

export interface LocalPickerOpenChangeDecision {
  readonly canceled: boolean
  readonly discardStaged: boolean
  readonly nextOpenedAt: Breakpoint | null
}

export function resolveLocalPickerOpenChange(input: {
  readonly nextOpen: boolean
  readonly reason: string | undefined
  readonly activePairStaged: boolean
  readonly openingBreakpoint: Breakpoint
}): LocalPickerOpenChangeDecision {
  if (
    !input.nextOpen &&
    input.activePairStaged &&
    input.reason === "item-press"
  ) {
    return {
      canceled: true,
      discardStaged: false,
      nextOpenedAt: input.openingBreakpoint,
    }
  }
  return {
    canceled: false,
    discardStaged: input.nextOpen,
    nextOpenedAt: input.nextOpen ? input.openingBreakpoint : null,
  }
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

export interface StudioOverlayRootSources {
  readonly syncOverlay: boolean
  readonly overlayRoot: AdaptiveOverlayRootProps
  readonly navRoot: Partial<AdaptiveOverlayRootProps>
  readonly menuRoot: Partial<AdaptiveOverlayRootProps>
  readonly localPicker: Pick<AdaptiveOverlayRootProps, "open" | "onOpenChange">
  readonly bindDrilldown: (
    rootProps: Partial<AdaptiveOverlayRootProps>,
  ) => Partial<AdaptiveOverlayRootProps>
}

export function resolveOverlayRootProps(
  plan: StudioPairPlan,
  sources: StudioOverlayRootSources,
): Partial<AdaptiveOverlayRootProps> {
  const base = sources.syncOverlay
    ? plan.sessionChannel === "nav"
      ? sources.navRoot
      : plan.sessionChannel === "menu"
        ? sources.menuRoot
        : sources.overlayRoot
    : plan.needsLocalOpen
      ? sources.localPicker
      : {}
  const bound = plan.bindDrilldown ? sources.bindDrilldown(base) : base
  return plan.pair.container.id === "hover-card" ||
    plan.pair.container.id === "alert-dialog" ||
    plan.pair.container.id === "alert-drawer"
    ? toNoModalRootProps(bound)
    : bound
}

export function resolveNoModalOverlayRootProps(
  plan: StudioPairPlan,
  sources: StudioOverlayRootSources,
): Omit<Partial<AdaptiveOverlayRootProps>, "modal"> {
  return toNoModalRootProps(resolveOverlayRootProps(plan, sources))
}

export function resolveBooleanModalRootProps(
  plan: StudioPairPlan,
  sources: StudioOverlayRootSources,
  options: {
    readonly modal: boolean
    readonly vetoItemPress?: boolean | undefined
    readonly forceModalWhenUnsynced?: boolean | undefined
  },
): Partial<Omit<AdaptiveOverlayRootProps, "modal">> & {
  readonly modal?: boolean | undefined
} {
  if (sources.syncOverlay) {
    return toBooleanModalRootProps(
      sources.overlayRoot,
      options.modal,
      options.vetoItemPress ?? false,
    )
  }
  const base = toNoModalRootProps(resolveOverlayRootProps(plan, sources))
  return options.forceModalWhenUnsynced !== undefined
    ? { ...base, modal: options.forceModalWhenUnsynced }
    : base
}

export interface StudioSessionQueries {
  readonly commandProps: {
    readonly value: string | undefined
    readonly onValueChange: ((query: string) => void) | undefined
  }
  readonly facetProps: {
    readonly inputValue: string | undefined
    readonly onInputValueChange: ((query: string) => void) | undefined
  }
  readonly inlineFrameworkProps: {
    readonly inputValue: string | undefined
    readonly onInputValueChange: ((query: string) => void) | undefined
  }
  readonly popupFrameworkProps: {
    readonly inputValue: string | undefined
    readonly onInputValueChange: (
      next: string,
      details: { readonly reason: string },
    ) => void
  }
}

export interface StudioPayloadSession {
  readonly state: StudioDomainState
  readonly patch: (update: StudioDomainPatch) => void
  readonly projectFormId: string
  readonly closeOverlay: () => void
  readonly queries: StudioSessionQueries
  readonly drilldown: UseDrilldownResult<BuilderDrilldownView>
  readonly section: ReturnType<typeof useAdaptiveSelection<string>>
  readonly breadcrumbCollapseMap: Partial<Record<Breakpoint, number>>
  readonly bindStaged: <K extends StagedStateKey>(
    key: K,
    hookStaged: boolean,
  ) => StudioStagedBinding<StudioStagedValueMap[K]>
  readonly getStagedSummary: (
    contentId: BuilderContentId,
  ) => StagedDraftSummary | null
}

export interface StudioSession extends StudioPayloadSession {
  readonly syncOverlay: boolean
  readonly sharedRange: boolean
  readonly overlayOpen: boolean
  readonly overlay: ReturnType<typeof useAdaptiveOverlay>
  readonly nav: ReturnType<
    typeof useNavListSession<ReturnType<typeof useAdaptiveOverlay>>
  >
  readonly menu: ReturnType<
    typeof useMenuListSession<ReturnType<typeof useAdaptiveOverlay>>
  >
  readonly setSelectAllButton: (button: HTMLButtonElement | null) => void
  readonly isStagedActive: (plan: StudioPairPlan) => boolean
  readonly getStagedHandlers: (
    contentId: BuilderContentId,
  ) => StudioStagedActionHandlers
  readonly getOverlayRootProps: (
    plan: StudioPairPlan,
  ) => Partial<AdaptiveOverlayRootProps>
  readonly getNoModalOverlayRootProps: (
    plan: StudioPairPlan,
  ) => Omit<Partial<AdaptiveOverlayRootProps>, "modal">
  readonly getBooleanModalRootProps: (
    plan: StudioPairPlan,
    options: {
      readonly modal: boolean
      readonly vetoItemPress?: boolean | undefined
      readonly forceModalWhenUnsynced?: boolean | undefined
    },
  ) => Partial<Omit<AdaptiveOverlayRootProps, "modal">> & {
    readonly modal?: boolean | undefined
  }
  readonly getTriggerProps: () => Partial<AdaptiveOverlayTriggerProps>
  readonly getSessionContentProps: (
    plan: StudioPairPlan,
  ) => Partial<AdaptiveOverlayContentProps>
  readonly getOverlayContentProps: (
    plan: StudioPairPlan,
    options?: { readonly focusSelectAll?: boolean | undefined },
  ) => Partial<AdaptiveOverlayContentProps> & {
    readonly "data-surface": BuilderContainerId
    readonly "data-edge"?: EdgeDirection | undefined
  }
  readonly stagedSummary: StagedDraftSummary | null
  readonly showPendingEdits: boolean
  readonly openingMode: PreviewOpeningMode | undefined
  readonly deferred: PreviewDeferredReason | undefined
}
