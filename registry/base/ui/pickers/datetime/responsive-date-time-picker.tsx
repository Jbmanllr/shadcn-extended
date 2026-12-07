"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import {
  DateTimePickerApplyBase,
  DateTimePickerCalendarBase,
  DateTimePickerCancelBase,
  DateTimePickerClearBase,
  DateTimePickerContainerContext,
  DateTimePickerFooterBase,
  DateTimePickerNowBase,
  DateTimePickerPresetBase,
  DateTimePickerPresetsBase,
  DateTimePickerResetBase,
  DateTimePickerRootBase,
  DateTimePickerTimeColumnBase,
  DateTimePickerTimeColumnsBase,
  DateTimePickerTimeInputBase,
  DateTimePickerTimeListBase,
  DateTimePickerTimeSlotBase,
  DateTimePickerTimeSlotsBase,
  DateTimePickerTriggerBase,
  DateTimePickerValueBase,
  useDateTimePicker,
  useDateTimePickerConfig,
  useDateTimePickerDisplay,
  useDateTimePickerPartial,
  type AmbiguousOccurrence,
  type DateTimeDstState,
  type DateTimeDstStatus,
  type DateTimeFormValueFormat,
  type DateTimePickerActionBaseProps,
  type DateTimePickerCalendarBaseProps,
  type DateTimePickerFooterBaseProps,
  type DateTimePickerLabels,
  type DateTimePickerNowBaseProps,
  type DateTimePickerPresetBaseProps,
  type DateTimePickerPresetResolveContext,
  type DateTimePickerPresetsBaseProps,
  type DateTimePickerRootBaseProps,
  type DateTimePickerTimeColumnBaseProps,
  type DateTimePickerTimeColumnsBaseProps,
  type DateTimePickerTimeInputBaseProps,
  type DateTimePickerTimeListBaseProps,
  type DateTimePickerTimeSlotBaseProps,
  type DateTimePickerTimeSlotsBaseProps,
  type DateTimePickerTriggerBaseProps,
  type DateTimePickerValueBaseProps,
  type DateTimeSelectionDraft,
  type UseDateTimePickerResult,
} from "@/components/ui/date-time-picker-base"
import {
  PickerTabs,
  PickerTabsList,
  PickerTabsPanel,
  PickerTabsTrigger,
  useTabAutoAdvanceFocus,
  type PickerTabsListProps,
  type PickerTabsPanelProps,
  type PickerTabsTriggerProps,
} from "@/components/ui/picker-tabs"
import {
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import {
  ResponsivePickerShellAdapter,
  ResponsivePickerShellAdapterProvider,
  ResponsivePickerShellClose,
  ResponsivePickerShellContent,
  ResponsivePickerShellDescription,
  ResponsivePickerShellHeader,
  ResponsivePickerShellTitle,
  ResponsivePickerTriggerAdapter,
  getTimeViewFocusSelectors,
  useResponsivePickerShell,
  type ResponsivePickerShellCloseProps,
  type ResponsivePickerShellContentProps,
  type ResponsivePickerShellDescriptionProps,
  type ResponsivePickerShellHeaderProps,
  type ResponsivePickerShellTitleProps,
} from "@/components/ui/responsive-picker-shell"
import type {
  ResponsivePopoverActions,
  ResponsivePopoverChangeEventDetails,
  ResponsivePopoverDrawerProps,
  ResponsivePopoverSheetProps,
  ResponsivePopoverSurface,
} from "@/components/ui/responsive-popover"
import {
  STAGED_ADAPTED_COMMIT_DEFAULTS,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import {
  TimePickerContainerContext,
  type TimeListDisabledBehavior,
  type TimeSlotDescriptor,
  type TimeSlotDisabledBehavior,
} from "@/components/ui/time-picker-base"
import type {
  DstDisambiguation,
  ResolveWallDateTimeOptions,
  ResolveWallDateTimeResult,
  WallDateParts,
  WallDateTimeParts,
} from "@shadcn-extended/time/dst"
import { InputCapabilityContext } from "@/lib/input-capability-context"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import {
  normalizeSurfaceKind,
  warnDevOnce,
  type Breakpoint,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export { useDateTimePicker }

export type ResponsiveDateTimePickerSurface = ResponsivePopoverSurface
export type ResponsiveDateTimePickerActions = ResponsivePopoverActions
export type ResponsiveDateTimePickerChangeEventDetails =
  ResponsivePopoverChangeEventDetails
export type ResponsiveDateTimePickerDrawerProps = ResponsivePopoverDrawerProps
export type ResponsiveDateTimePickerSheetProps = ResponsivePopoverSheetProps

export type ResponsiveDateTimePickerTabValue = "date" | "time"
export type ResponsiveDateTimePickerTabsLayout =
  "auto" | "tabs" | "side-by-side"

export type {
  AmbiguousOccurrence,
  DateTimeDstState,
  DateTimeDstStatus,
  DateTimeFormValueFormat,
  DateTimePickerLabels,
  DateTimePickerPresetResolveContext,
  DateTimeSelectionDraft,
  DstDisambiguation,
  ResolveWallDateTimeOptions,
  ResolveWallDateTimeResult,
  TimeListDisabledBehavior,
  TimeSlotDescriptor,
  TimeSlotDisabledBehavior,
  UseDateTimePickerResult,
  WallDateParts,
  WallDateTimeParts,
}

const NOOP = () => {}

const warnedMissingApplyKeys = new Set<string>()

const ACTIVE_TABPANEL_SELECTOR =
  '[role="tabpanel"]:not([hidden]):not([data-hidden])'

const DATE_FOCUS_SELECTORS: readonly string[] = [
  '[data-slot="calendar"] button[data-selected-single="true"]:not(:disabled)',
  '[data-slot="calendar"] td[data-today="true"] button:not(:disabled)',
  '[data-slot="calendar"] button[data-day][tabindex="0"]:not(:disabled)',
  '[data-slot="calendar"] button[tabindex="0"]:not(:disabled)',
  '[data-slot="calendar"] button:not(:disabled)',
]

const TIME_FOCUS_SELECTORS_WITH_INPUT = getTimeViewFocusSelectors(
  "date-time-picker-time",
  true,
)
const TIME_FOCUS_SELECTORS_NO_INPUT = getTimeViewFocusSelectors(
  "date-time-picker-time",
  false,
)

function queryFirstByPriority(
  scope: ParentNode,
  selectors: readonly string[],
): HTMLElement | null {
  for (const selector of selectors) {
    const match = scope.querySelector<HTMLElement>(selector)
    if (match !== null) {
      return match
    }
  }
  return null
}

function findTimeFocusTarget(
  scope: ParentNode,
  avoidInput: boolean,
): HTMLElement | null {
  return queryFirstByPriority(
    scope,
    avoidInput
      ? TIME_FOCUS_SELECTORS_NO_INPUT
      : TIME_FOCUS_SELECTORS_WITH_INPUT,
  )
}

function getResponsiveDateTimePickerInitialFocusTarget(
  popup: HTMLDivElement | null,
  avoidInput: boolean,
): HTMLElement | null {
  if (popup === null) {
    return null
  }
  const activePanel = popup.querySelector<HTMLElement>(ACTIVE_TABPANEL_SELECTOR)
  const scope: ParentNode = activePanel ?? popup
  const tabValue = activePanel?.getAttribute("data-tab-value")

  if (tabValue === "time") {
    return findTimeFocusTarget(scope, avoidInput) ?? activePanel
  }
  if (tabValue === "date") {
    return queryFirstByPriority(scope, DATE_FOCUS_SELECTORS) ?? activePanel
  }

  return (
    queryFirstByPriority(scope, DATE_FOCUS_SELECTORS) ??
    findTimeFocusTarget(scope, avoidInput)
  )
}

function isResponsiveDateTimePickerTabValue(
  value: unknown,
): value is ResponsiveDateTimePickerTabValue {
  return value === "date" || value === "time"
}

// ---------------------------------------------------------------------------
// Internal Shell & Lifted Tab Contexts
// ---------------------------------------------------------------------------

interface ResponsiveDateTimePickerApplyGuardContextValue {
  readonly dismissPolicy: StagedDismissPolicy
  readonly hasApplyButton: () => boolean
}

const ResponsiveDateTimePickerApplyGuardContext =
  createContext<ResponsiveDateTimePickerApplyGuardContextValue>({
    dismissPolicy: "discard",
    hasApplyButton: () => false,
  })

interface ResponsiveDateTimePickerLiftedTabsStateContextValue {
  readonly activeTab: ResponsiveDateTimePickerTabValue
  readonly hasExplicitActiveTab: boolean
}

const ResponsiveDateTimePickerLiftedTabsContext =
  createContext<ResponsiveDateTimePickerLiftedTabsStateContextValue>({
    activeTab: "date",
    hasExplicitActiveTab: false,
  })

interface ResponsiveDateTimePickerLiftedTabsActionsContextValue {
  readonly setActiveTab: (next: ResponsiveDateTimePickerTabValue) => void
  readonly registerDaySelectAutoAdvance: (handler: () => void) => () => void
}

const ResponsiveDateTimePickerLiftedTabsActionsContext =
  createContext<ResponsiveDateTimePickerLiftedTabsActionsContextValue>({
    setActiveTab: NOOP,
    registerDaySelectAutoAdvance: () => NOOP,
  })

interface ResponsiveDateTimePickerTabsContextValue {
  readonly layout: "tabs" | "side-by-side"
  readonly surface: string
}

const ResponsiveDateTimePickerTabsContext =
  createContext<ResponsiveDateTimePickerTabsContextValue>({
    layout: "side-by-side",
    surface: "popover",
  })

// ---------------------------------------------------------------------------
// Public Root Component
// ---------------------------------------------------------------------------

export interface ResponsiveDateTimePickerProps<
  TBreakpoint extends string = Breakpoint,
> extends Omit<
  DateTimePickerRootBaseProps<ResponsivePopoverChangeEventDetails>,
  | "isControlled"
  | "surface"
  | "edge"
  | "modal"
  | "actionsRef"
  | "renderOverlay"
  | "shellComponent"
  | "scrollBodyAdapter"
  | "triggerAdapter"
  | "componentName"
  | "enableLiveRegion"
  | "defaultCommitMode"
  | "onApplyCountChange"
  | "onDaySelect"
> {
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly actionsRef?:
    RefObject<ResponsiveDateTimePickerActions | null> | undefined
  readonly drawerProps?: ResponsiveDateTimePickerDrawerProps | undefined
  readonly sheetProps?: ResponsiveDateTimePickerSheetProps | undefined
  readonly activeTab?: ResponsiveDateTimePickerTabValue | undefined
  readonly defaultActiveTab?: ResponsiveDateTimePickerTabValue | undefined
  readonly onActiveTabChange?:
    ((tab: ResponsiveDateTimePickerTabValue) => void) | undefined
}

export function ResponsiveDateTimePicker<
  TBreakpoint extends string = Breakpoint,
>(props: ResponsiveDateTimePickerProps<TBreakpoint>) {
  const isControlled = Object.hasOwn(props, "value")
  const {
    responsive,
    modal,
    drawerProps,
    sheetProps,
    activeTab: activeTabProp,
    defaultActiveTab,
    onActiveTabChange,
    dismissPolicy = "discard",
    closeOnSelect = true,
    ...rest
  } = props

  const isActiveTabControlled = activeTabProp !== undefined
  const [tabState, setTabState] = useState<{
    readonly value: ResponsiveDateTimePickerTabValue
    readonly explicit: boolean
  }>(() => ({
    value: defaultActiveTab ?? "date",
    explicit: defaultActiveTab !== undefined,
  }))
  const activeTab: ResponsiveDateTimePickerTabValue = isActiveTabControlled
    ? activeTabProp
    : tabState.value
  const hasExplicitActiveTab = isActiveTabControlled || tabState.explicit

  const onActiveTabChangeRef = useRef(onActiveTabChange)
  const applyCountRef = useRef(0)
  const daySelectAutoAdvanceRef = useRef<(() => void) | null>(null)

  useIsomorphicLayoutEffect(() => {
    onActiveTabChangeRef.current = onActiveTabChange
  }, [onActiveTabChange])

  const setActiveTab = useCallback(
    (next: ResponsiveDateTimePickerTabValue) => {
      if (!isActiveTabControlled) {
        setTabState({ value: next, explicit: true })
      }
      onActiveTabChangeRef.current?.(next)
    },
    [isActiveTabControlled],
  )

  const registerDaySelectAutoAdvance = useCallback((handler: () => void) => {
    daySelectAutoAdvanceRef.current = handler
    return () => {
      if (daySelectAutoAdvanceRef.current === handler) {
        daySelectAutoAdvanceRef.current = null
      }
    }
  }, [])

  const handleDaySelect = useCallback(() => {
    daySelectAutoAdvanceRef.current?.()
  }, [])

  const handleApplyCountChange = useCallback((count: number) => {
    applyCountRef.current = count
  }, [])

  const hasApplyButton = useCallback(() => applyCountRef.current > 0, [])

  const inputCapabilityContext = use(InputCapabilityContext)
  const isCoarseOverride = inputCapabilityContext.inputCapability === "coarse"

  const getInitialFocusTarget = useCallback(
    (popup: HTMLDivElement | null) =>
      getResponsiveDateTimePickerInitialFocusTarget(popup, isCoarseOverride),
    [isCoarseOverride],
  )

  const applyGuardContext =
    useMemo<ResponsiveDateTimePickerApplyGuardContextValue>(
      () => ({
        dismissPolicy,
        hasApplyButton,
      }),
      [dismissPolicy, hasApplyButton],
    )

  const liftedTabsContext =
    useMemo<ResponsiveDateTimePickerLiftedTabsStateContextValue>(
      () => ({
        activeTab,
        hasExplicitActiveTab,
      }),
      [activeTab, hasExplicitActiveTab],
    )

  const liftedTabsActions =
    useMemo<ResponsiveDateTimePickerLiftedTabsActionsContextValue>(
      () => ({
        setActiveTab,
        registerDaySelectAutoAdvance,
      }),
      [registerDaySelectAutoAdvance, setActiveTab],
    )

  return (
    <ResponsivePickerShellAdapterProvider
      responsive={responsive}
      modal={modal}
      drawerProps={drawerProps}
      sheetProps={sheetProps}
      getInitialFocusTarget={getInitialFocusTarget}
    >
      <ResponsiveDateTimePickerApplyGuardContext value={applyGuardContext}>
        <ResponsiveDateTimePickerLiftedTabsActionsContext
          value={liftedTabsActions}
        >
          <ResponsiveDateTimePickerLiftedTabsContext value={liftedTabsContext}>
            <DateTimePickerRootBase<ResponsivePopoverChangeEventDetails>
              {...rest}
              isControlled={isControlled}
              defaultCommitMode={STAGED_ADAPTED_COMMIT_DEFAULTS}
              dismissPolicy={dismissPolicy}
              closeOnSelect={closeOnSelect}
              onDaySelect={handleDaySelect}
              onApplyCountChange={handleApplyCountChange}
              shellComponent={ResponsivePickerShellAdapter}
              scrollBodyAdapter={ResponsivePickerScrollBody}
              triggerAdapter={ResponsivePickerTriggerAdapter}
              componentName="ResponsiveDateTimePicker"
            />
          </ResponsiveDateTimePickerLiftedTabsContext>
        </ResponsiveDateTimePickerLiftedTabsActionsContext>
      </ResponsiveDateTimePickerApplyGuardContext>
    </ResponsivePickerShellAdapterProvider>
  )
}

// ---------------------------------------------------------------------------
// Overlay Shell Parts (preserve host `data-slot`, stamp `data-date-time-picker-part`)
// ---------------------------------------------------------------------------

export type ResponsiveDateTimePickerTriggerProps = Omit<
  DateTimePickerTriggerBaseProps,
  "handle"
>
export const ResponsiveDateTimePickerTrigger: ComponentType<ResponsiveDateTimePickerTriggerProps> =
  DateTimePickerTriggerBase

export type ResponsiveDateTimePickerValueProps = DateTimePickerValueBaseProps
export const ResponsiveDateTimePickerValue = DateTimePickerValueBase

function ResponsiveDateTimePickerApplyWarningGuard() {
  const config = useDateTimePickerConfig()
  const display = useDateTimePickerDisplay()
  const { dismissPolicy, hasApplyButton } = use(
    ResponsiveDateTimePickerApplyGuardContext,
  )

  useEffect(() => {
    if (
      display.mode === "staged" &&
      dismissPolicy !== "commit" &&
      !hasApplyButton()
    ) {
      warnDevOnce(
        warnedMissingApplyKeys,
        `staged-missing-apply:${config.surface}`,
        `[shadcn-extended] ResponsiveDateTimePicker: Surface "${config.surface}" is in staged Selection Commit mode with dismissPolicy="${dismissPolicy}" without a mounted <ResponsiveDateTimePickerApply /> button. Render <ResponsiveDateTimePickerFooter /> (or <ResponsiveDateTimePickerApply />), set dismissPolicy="commit", or switch commitMode to "immediate".`,
      )
    }
  }, [config.surface, dismissPolicy, display.mode, hasApplyButton])

  return null
}

export type ResponsiveDateTimePickerContentProps =
  ResponsivePickerShellContentProps

export function ResponsiveDateTimePickerContent({
  className,
  frameClassName,
  children,
  ...props
}: ResponsiveDateTimePickerContentProps) {
  const isPartial = useDateTimePickerPartial()

  return (
    <ResponsivePickerShellContent
      data-incomplete={isPartial ? "" : undefined}
      className={cn(
        "[@media(max-height:600px)]:data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-1rem)]",
        className,
      )}
      frameClassName={cn(
        "[@media(max-height:600px)]:[--time-picker-rows:3]",
        frameClassName,
      )}
      {...props}
    >
      <DateTimePickerContainerContext value="overlay">
        <TimePickerContainerContext value="overlay">
          <ResponsiveDateTimePickerApplyWarningGuard />
          {children}
        </TimePickerContainerContext>
      </DateTimePickerContainerContext>
    </ResponsivePickerShellContent>
  )
}

export type ResponsiveDateTimePickerHeaderProps = Omit<
  ResponsivePickerShellHeaderProps,
  "dataSlot" | "wrapperClassName"
>

export function ResponsiveDateTimePickerHeader({
  className,
  ...props
}: ResponsiveDateTimePickerHeaderProps) {
  const config = useDateTimePickerConfig()
  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"

  return (
    <ResponsivePickerShellHeader
      className={cn(
        isAdapted && "py-2.5",
        "[@media(max-height:600px)]:py-2",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveDateTimePickerTitleProps = ResponsivePickerShellTitleProps
export const ResponsiveDateTimePickerTitle = ResponsivePickerShellTitle

export type ResponsiveDateTimePickerDescriptionProps =
  ResponsivePickerShellDescriptionProps
export const ResponsiveDateTimePickerDescription =
  ResponsivePickerShellDescription

export type ResponsiveDateTimePickerCloseProps = ResponsivePickerShellCloseProps
export const ResponsiveDateTimePickerClose = ResponsivePickerShellClose

// ---------------------------------------------------------------------------
// Pure-CSS 0 px ResponsiveDateTimePickerTabs
// ---------------------------------------------------------------------------

export interface ResponsiveDateTimePickerTabsProps extends Omit<
  ComponentProps<"div">,
  "value" | "defaultValue" | "onValueChange" | "className"
> {
  readonly layout?: ResponsiveDateTimePickerTabsLayout | undefined
  readonly autoAdvanceToTime?: boolean | undefined
  readonly value?: ResponsiveDateTimePickerTabValue | undefined
  readonly defaultValue?: ResponsiveDateTimePickerTabValue | undefined
  readonly onValueChange?:
    ((value: ResponsiveDateTimePickerTabValue) => void) | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

export function ResponsiveDateTimePickerTabs({
  layout = "auto",
  autoAdvanceToTime = true,
  value: valueProp,
  defaultValue: defaultValueProp,
  onValueChange,
  onPointerDownCapture,
  onKeyDownCapture,
  className,
  children,
  ref,
  ...props
}: ResponsiveDateTimePickerTabsProps) {
  const config = useDateTimePickerConfig()
  const lifted = use(ResponsiveDateTimePickerLiftedTabsContext)
  const { setActiveTab, registerDaySelectAutoAdvance } = use(
    ResponsiveDateTimePickerLiftedTabsActionsContext,
  )
  const inputCapabilityContext = use(InputCapabilityContext)
  const isCoarseOverride = inputCapabilityContext.inputCapability === "coarse"
  const { popupRef } = useResponsivePickerShell()

  const tabsRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(tabsRef, ref)
  const onValueChangeRef = useRef(onValueChange)

  useIsomorphicLayoutEffect(() => {
    onValueChangeRef.current = onValueChange
  }, [onValueChange])

  // Synchronous render-time resolution from `(layout, activeSurface)` (Coding Standards §6).
  const resolvedLayout: "tabs" | "side-by-side" =
    layout === "auto"
      ? normalizeSurfaceKind(config.surface) === "native"
        ? "side-by-side"
        : "tabs"
      : layout

  const effectiveActiveTab: ResponsiveDateTimePickerTabValue =
    valueProp ??
    (lifted.hasExplicitActiveTab
      ? lifted.activeTab
      : (defaultValueProp ?? lifted.activeTab))

  const effectiveActiveTabRef = useRef(effectiveActiveTab)
  useIsomorphicLayoutEffect(() => {
    effectiveActiveTabRef.current = effectiveActiveTab
  }, [effectiveActiveTab])

  const handleTabChange = useCallback(
    (next: unknown) => {
      if (!isResponsiveDateTimePickerTabValue(next)) {
        return
      }
      if (valueProp === undefined) {
        setActiveTab(next)
      }
      onValueChangeRef.current?.(next)
    },
    [setActiveTab, valueProp],
  )

  const resolveTimePanelFocusTarget = useCallback((): HTMLElement | null => {
    const timePanel = tabsRef.current?.querySelector<HTMLElement>(
      '[data-slot="date-time-picker-tab-panel"][data-tab-value="time"]',
    )
    if (timePanel == null) {
      return null
    }
    return findTimeFocusTarget(timePanel, isCoarseOverride) ?? timePanel
  }, [isCoarseOverride])

  const resolveAutoAdvanceFocus = useTouchSafeInitialFocus(
    resolveTimePanelFocusTarget,
    popupRef,
  )

  const {
    scheduleAdvance,
    clearPending: clearPendingAutoAdvance,
    onPointerDownCapture: trackPointerDownCapture,
    onKeyDownCapture: trackKeyDownCapture,
  } = useTabAutoAdvanceFocus<ResponsiveDateTimePickerTabValue>({
    activeTab: effectiveActiveTab,
    enabled: resolvedLayout === "tabs",
    inputCapability: inputCapabilityContext.inputCapability,
    getDepartingPanel: () =>
      tabsRef.current?.querySelector<HTMLElement>(
        '[data-slot="date-time-picker-tab-panel"][data-tab-value="date"]',
      ),
    getEvacuationTarget: (_nextTab, _currentTab, { interaction }) =>
      interaction === "touch" && popupRef.current !== null
        ? popupRef.current
        : (tabsRef.current?.querySelector<HTMLElement>(
            '[data-slot="date-time-picker-tab"][data-tab-value="time"]',
          ) ?? popupRef.current),
    getArrivalTarget: (_arrivedTab, { interaction }) => {
      const target = resolveAutoAdvanceFocus(interaction)
      return target instanceof HTMLElement ? target : null
    },
    onSwitchTab: handleTabChange,
  })

  const handleManualTabChange = useCallback(
    (next: unknown) => {
      clearPendingAutoAdvance()
      handleTabChange(next)
    },
    [clearPendingAutoAdvance, handleTabChange],
  )

  // Register Date -> Time auto-advance strictly when in "tabs" layout.
  useIsomorphicLayoutEffect(() => {
    if (resolvedLayout !== "tabs" || !autoAdvanceToTime) {
      clearPendingAutoAdvance()
      return undefined
    }
    const unregister = registerDaySelectAutoAdvance(() => {
      if (effectiveActiveTabRef.current === "date") {
        scheduleAdvance("time")
      }
    })
    return () => {
      unregister()
      clearPendingAutoAdvance()
    }
  }, [
    autoAdvanceToTime,
    clearPendingAutoAdvance,
    registerDaySelectAutoAdvance,
    resolvedLayout,
    scheduleAdvance,
  ])

  const handlePointerDownCapture = (event: PointerEvent<HTMLDivElement>) => {
    trackPointerDownCapture(event)
    onPointerDownCapture?.(event)
  }

  const handleKeyDownCapture = (
    event: Parameters<
      NonNullable<ComponentProps<"div">["onKeyDownCapture"]>
    >[0],
  ) => {
    trackKeyDownCapture()
    onKeyDownCapture?.(event)
  }

  const tabsContext = useMemo<ResponsiveDateTimePickerTabsContextValue>(
    () => ({
      layout: resolvedLayout,
      surface: config.surface,
    }),
    [config.surface, resolvedLayout],
  )

  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"

  if (resolvedLayout === "side-by-side") {
    return (
      <ResponsiveDateTimePickerTabsContext value={tabsContext}>
        <div
          ref={mergedRef}
          data-slot="date-time-picker-tabs"
          data-layout="side-by-side"
          data-surface={config.surface}
          data-responsive-overlay-body={isAdapted ? "" : undefined}
          onPointerDownCapture={handlePointerDownCapture}
          onKeyDownCapture={handleKeyDownCapture}
          // overflow-x-auto: side-by-side layout scrolls cleanly on narrow viewports while inner Calendar and Time panels own their horizontal and vertical padding.
          // overflow-y-auto: adapted Drawer/Sheet side-by-side body scrolls vertically inside ResponsivePickerFrame while inner panels own padding.
          className={cn(
            "flex max-w-full flex-row items-start divide-x divide-border overflow-x-auto",
            isAdapted && "min-h-0 flex-1 overflow-y-auto overscroll-contain",
            className,
          )}
          {...props}
        >
          {children}
        </div>
      </ResponsiveDateTimePickerTabsContext>
    )
  }

  return (
    <ResponsiveDateTimePickerTabsContext value={tabsContext}>
      <PickerTabs
        ref={mergedRef}
        surface={config.surface}
        value={effectiveActiveTab}
        onValueChange={handleManualTabChange}
        data-slot="date-time-picker-tabs"
        data-layout="tabs"
        data-responsive-overlay-body=""
        onPointerDownCapture={handlePointerDownCapture}
        onKeyDownCapture={handleKeyDownCapture}
        className={cn(
          "relative grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-0 [@media(max-height:600px)]:[--time-picker-rows:3]",
          isAdapted && "grid-rows-[minmax(2.75rem,auto)_minmax(0,1fr)]",
          className,
        )}
        {...props}
      >
        {children}
      </PickerTabs>
    </ResponsiveDateTimePickerTabsContext>
  )
}

export type ResponsiveDateTimePickerTabsListProps = PickerTabsListProps

export function ResponsiveDateTimePickerTabsList({
  className,
  ...props
}: ResponsiveDateTimePickerTabsListProps) {
  const { layout } = use(ResponsiveDateTimePickerTabsContext)

  if (layout === "side-by-side") {
    return null
  }

  return (
    <PickerTabsList
      data-slot="date-time-picker-tabs-list"
      className={cn(
        "col-start-1 col-end-2 row-start-1 row-end-2 mx-3 my-1.5 w-auto shrink-0 [@media(max-height:600px)]:my-1",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveDateTimePickerTabProps extends Omit<
  PickerTabsTriggerProps,
  "value"
> {
  readonly value: ResponsiveDateTimePickerTabValue
}

export function ResponsiveDateTimePickerTab({
  value,
  className,
  children,
  ...props
}: ResponsiveDateTimePickerTabProps) {
  const config = useDateTimePickerConfig()
  const { layout } = use(ResponsiveDateTimePickerTabsContext)

  if (layout === "side-by-side") {
    return null
  }

  const defaultLabel: ReactNode =
    value === "date" ? config.labels.dateTab : config.labels.timeTab

  return (
    <PickerTabsTrigger
      value={value}
      data-slot="date-time-picker-tab"
      data-tab-value={value}
      className={className}
      {...props}
    >
      {children ?? defaultLabel}
    </PickerTabsTrigger>
  )
}

export interface ResponsiveDateTimePickerTabPanelProps extends Omit<
  PickerTabsPanelProps,
  "value" | "keepMounted"
> {
  readonly value: ResponsiveDateTimePickerTabValue
}

const SIDE_BY_SIDE_TAB_PANEL_STATE = Object.freeze({
  hidden: false,
  orientation: "horizontal" as const,
  tabActivationDirection: "none" as const,
  transitionStatus: undefined,
})

const SIDE_BY_SIDE_STATE_ATTRIBUTES_MAPPING = Object.freeze({
  hidden: () => null,
  orientation: () => null,
  tabActivationDirection: () => null,
  transitionStatus: () => null,
})

function ResponsiveDateTimePickerSideBySideTabPanel({
  value,
  surface,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ResponsiveDateTimePickerTabPanelProps & {
  readonly surface: string
}) {
  const isAdapted = normalizeSurfaceKind(surface) !== "native"
  const resolvedStyle =
    typeof style === "function" ? style(SIDE_BY_SIDE_TAB_PANEL_STATE) : style

  return useRender({
    defaultTagName: "div",
    render,
    ref,
    state: SIDE_BY_SIDE_TAB_PANEL_STATE,
    stateAttributesMapping: SIDE_BY_SIDE_STATE_ATTRIBUTES_MAPPING,
    props: {
      "data-slot": "date-time-picker-tab-panel",
      "data-tab-value": value,
      "data-layout": "side-by-side",
      "data-surface": surface,
      ...mergeProps<"div">(
        {
          className: cn(
            isAdapted || value === "date" ? "shrink-0" : "min-w-0",
            value === "time" && "flex min-h-0 flex-col",
            className,
          ),
          ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
          children,
        },
        props as ComponentProps<"div">,
      ),
    },
  })
}

export function ResponsiveDateTimePickerTabPanel({
  value,
  className,
  children,
  ...props
}: ResponsiveDateTimePickerTabPanelProps) {
  const { layout, surface } = use(ResponsiveDateTimePickerTabsContext)

  if (layout === "side-by-side") {
    return (
      <ResponsiveDateTimePickerSideBySideTabPanel
        value={value}
        surface={surface}
        className={className}
        {...props}
      >
        {children}
      </ResponsiveDateTimePickerSideBySideTabPanel>
    )
  }

  const isAdapted = normalizeSurfaceKind(surface) !== "native"

  if (value === "date") {
    return (
      <PickerTabsPanel
        value={value}
        keepMounted
        hidden={false}
        data-slot="date-time-picker-tab-panel"
        data-tab-value={value}
        data-layout="tabs"
        // overflow-y-auto: Date tab panel scrolls vertically inside constrained mobile Drawer/Sheet frames; inner Calendar owns horizontal padding.
        className={cn(
          "col-start-1 col-end-2 row-start-2 row-end-3 max-h-full min-h-0 overflow-y-auto overscroll-contain data-[hidden]:pointer-events-none data-[hidden]:invisible",
          className,
        )}
        {...props}
      >
        {children}
      </PickerTabsPanel>
    )
  }

  return (
    <PickerTabsPanel
      value={value}
      keepMounted
      hidden={false}
      data-slot="date-time-picker-tab-panel"
      data-tab-value={value}
      data-layout="tabs"
      // overflow-y-auto: Time tab panel stays in-flow on desktop Popover for 0x0 px stability and overlays row 2 via absolute inset-0 on adapted Drawer/Sheet for ADR-0014 §5 zero-double-scroll; inner Time views own horizontal padding.
      className={cn(
        "col-start-1 col-end-2 row-start-2 row-end-3 flex min-h-0 flex-col overflow-y-auto overscroll-contain data-[hidden]:pointer-events-none data-[hidden]:invisible",
        isAdapted && "absolute inset-0",
        className,
      )}
      {...props}
    >
      {children}
    </PickerTabsPanel>
  )
}

// ---------------------------------------------------------------------------
// Calendar, Four Spec 1 Time Views (`Time*`), Presets, Now & Commit Actions
// ---------------------------------------------------------------------------

export type ResponsiveDateTimePickerCalendarProps =
  DateTimePickerCalendarBaseProps

export function ResponsiveDateTimePickerCalendar({
  className,
  ...props
}: ResponsiveDateTimePickerCalendarProps) {
  return (
    <DateTimePickerCalendarBase
      className={cn("[@media(max-height:600px)]:py-1.5", className)}
      {...props}
    />
  )
}

export type ResponsiveDateTimePickerTimeColumnsProps =
  DateTimePickerTimeColumnsBaseProps

export function ResponsiveDateTimePickerTimeColumns({
  className,
  ...props
}: ResponsiveDateTimePickerTimeColumnsProps) {
  return (
    <DateTimePickerTimeColumnsBase
      className={cn(
        "shrink-0 data-[surface=drawer]:flex-none data-[surface=sheet]:flex-none [@media(max-height:600px)]:[--time-picker-rows:3]",
        className,
      )}
      {...props}
    />
  )
}

export type ResponsiveDateTimePickerTimeColumnProps =
  DateTimePickerTimeColumnBaseProps
export const ResponsiveDateTimePickerTimeColumn = DateTimePickerTimeColumnBase

export type ResponsiveDateTimePickerTimeSlotsProps =
  DateTimePickerTimeSlotsBaseProps
export const ResponsiveDateTimePickerTimeSlots = DateTimePickerTimeSlotsBase

export type ResponsiveDateTimePickerTimeSlotProps =
  DateTimePickerTimeSlotBaseProps
export const ResponsiveDateTimePickerTimeSlot = DateTimePickerTimeSlotBase

export type ResponsiveDateTimePickerTimeListProps =
  DateTimePickerTimeListBaseProps
export const ResponsiveDateTimePickerTimeList = DateTimePickerTimeListBase

export type ResponsiveDateTimePickerTimeInputProps =
  DateTimePickerTimeInputBaseProps
export const ResponsiveDateTimePickerTimeInput = DateTimePickerTimeInputBase

export type ResponsiveDateTimePickerPresetsProps =
  DateTimePickerPresetsBaseProps
export const ResponsiveDateTimePickerPresets = DateTimePickerPresetsBase

export type ResponsiveDateTimePickerPresetProps = DateTimePickerPresetBaseProps
export const ResponsiveDateTimePickerPreset = DateTimePickerPresetBase

export type ResponsiveDateTimePickerFooterProps = DateTimePickerFooterBaseProps

export function ResponsiveDateTimePickerFooter({
  className,
  ...props
}: ResponsiveDateTimePickerFooterProps) {
  return (
    <DateTimePickerFooterBase
      className={cn("[@media(max-height:600px)]:py-2", className)}
      {...props}
    />
  )
}

export type ResponsiveDateTimePickerNowProps = DateTimePickerNowBaseProps
export const ResponsiveDateTimePickerNow = DateTimePickerNowBase

export type ResponsiveDateTimePickerApplyProps = DateTimePickerActionBaseProps
export const ResponsiveDateTimePickerApply = DateTimePickerApplyBase

export type ResponsiveDateTimePickerClearProps = DateTimePickerActionBaseProps
export const ResponsiveDateTimePickerClear = DateTimePickerClearBase

export type ResponsiveDateTimePickerResetProps = DateTimePickerActionBaseProps
export const ResponsiveDateTimePickerReset = DateTimePickerResetBase

export type ResponsiveDateTimePickerCancelProps = DateTimePickerActionBaseProps
export const ResponsiveDateTimePickerCancel = DateTimePickerCancelBase
