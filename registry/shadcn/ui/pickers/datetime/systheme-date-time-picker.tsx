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
  useDateTimePickerActions,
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
  PickerContainerScopeProvider,
  getPickerShellPartProps,
  usePickerRootIdOwner,
  usePickerShellChrome,
  usePickerShellOpen,
  useRegisterPickerOverlayContent,
  useSyncedBaseUiElementProps,
  type PickerShellOverlayRenderProps,
  type PickerShellTriggerProps,
} from "@/components/ui/picker-shell"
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
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
} from "@/components/ui/responsive-picker-frame"
import {
  SysthemePopover,
  SysthemePopoverClose,
  SysthemePopoverContent,
  SysthemePopoverDescription,
  SysthemePopoverHeader,
  SysthemePopoverTitle,
  SysthemePopoverTrigger,
  useSysthemePopoverSurface,
  type SysthemePopoverActions,
  type SysthemePopoverChangeEventDetails,
  type SysthemePopoverCloseProps,
  type SysthemePopoverContentProps,
  type SysthemePopoverDescriptionProps,
  type SysthemePopoverDrawerProps,
  type SysthemePopoverHeaderProps,
  type SysthemePopoverSheetProps,
  type SysthemePopoverSurface,
  type SysthemePopoverTitleProps,
} from "@/components/ui/systheme-popover"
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
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import type {
  DstDisambiguation,
  ResolveWallDateTimeOptions,
  ResolveWallDateTimeResult,
  WallDateParts,
  WallDateTimeParts,
} from "@systheme/time/dst"
import { InputCapabilityContext } from "@/lib/input-capability-context"
import {
  resolveSheetSurfaceFallback,
  warnSheetSurfaceFallbackOnce,
  type OverlaySheetSurfaceAdapter,
  type ResponsiveOverlayInputWithoutSheet,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  getTimeViewFocusSelectors,
  useStabilizedOverlayOptions,
  useStabilizedResponsiveInput,
} from "@/lib/picker-overlay-helpers"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { useResponsiveDefaultEdge } from "@/lib/responsive-config-context"
import {
  getResolvedSurfaceEdge,
  normalizeSurfaceKind,
  warnDevOnce,
  type Breakpoint,
  type EdgeDirection,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"

export { useDateTimePicker }

/** Active presentation **Surface** rendered by `<SysthemeDateTimePicker>`. */
export type SysthemeDateTimePickerSurface = SysthemePopoverSurface
/** Imperative overlay actions handle for `<SysthemeDateTimePicker>`. */
export type SysthemeDateTimePickerActions = SysthemePopoverActions
/** Change-event details emitted by `<SysthemeDateTimePicker>` across Popover, **Drawer**, and **Sheet**. */
export type SysthemeDateTimePickerChangeEventDetails =
  SysthemePopoverChangeEventDetails
/** Options forwarded to the adapted **Drawer** surface. */
export type SysthemeDateTimePickerDrawerProps = SysthemePopoverDrawerProps
/** Options forwarded to the adapted **Sheet** surface. */
export type SysthemeDateTimePickerSheetProps = SysthemePopoverSheetProps

/** Tab identifier (`"date"` or `"time"`) inside `<SysthemeDateTimePickerTabs>`. */
export type SysthemeDateTimePickerTabValue = "date" | "time"
/** Layout mode (`"auto"`, `"tabs"`, or `"side-by-side"`) for `<SysthemeDateTimePickerTabs>`. */
export type SysthemeDateTimePickerTabsLayout = "auto" | "tabs" | "side-by-side"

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
): value is SysthemeDateTimePickerTabValue {
  return value === "date" || value === "time"
}

// ---------------------------------------------------------------------------
// Internal Shell & Lifted Tab Contexts
// ---------------------------------------------------------------------------

interface SysthemeDateTimePickerApplyGuardContextValue {
  readonly dismissPolicy: StagedDismissPolicy
  readonly hasApplyButton: () => boolean
}

const SysthemeDateTimePickerApplyGuardContext =
  createContext<SysthemeDateTimePickerApplyGuardContextValue>({
    dismissPolicy: "discard",
    hasApplyButton: () => false,
  })

interface SysthemeDateTimePickerLiftedTabsStateContextValue {
  readonly activeTab: SysthemeDateTimePickerTabValue
  readonly hasExplicitActiveTab: boolean
}

const SysthemeDateTimePickerLiftedTabsContext =
  createContext<SysthemeDateTimePickerLiftedTabsStateContextValue>({
    activeTab: "date",
    hasExplicitActiveTab: false,
  })

interface SysthemeDateTimePickerLiftedTabsActionsContextValue {
  readonly setActiveTab: (next: SysthemeDateTimePickerTabValue) => void
  readonly registerDaySelectAutoAdvance: (handler: () => void) => () => void
}

const SysthemeDateTimePickerLiftedTabsActionsContext =
  createContext<SysthemeDateTimePickerLiftedTabsActionsContextValue>({
    setActiveTab: NOOP,
    registerDaySelectAutoAdvance: () => NOOP,
  })

interface SysthemeDateTimePickerTabsContextValue {
  readonly layout: "tabs" | "side-by-side"
  readonly surface: string
}

const SysthemeDateTimePickerTabsContext =
  createContext<SysthemeDateTimePickerTabsContextValue>({
    layout: "side-by-side",
    surface: "popover",
  })

interface SysthemeDateTimePickerOverlayContextValue {
  readonly popupRef: RefObject<HTMLDivElement | null>
  readonly initialFocus: PickerInitialFocusFn
}

const SysthemeDateTimePickerOverlayContext =
  createContext<SysthemeDateTimePickerOverlayContextValue | null>(null)

function useSysthemeDateTimePickerOverlay(): SysthemeDateTimePickerOverlayContextValue {
  const ctx = use(SysthemeDateTimePickerOverlayContext)
  if (ctx === null) {
    throw new Error(
      "SysthemeDateTimePicker overlay parts must be used within a SysthemeDateTimePicker root.",
    )
  }
  return ctx
}

function DateTimePickerPopoverTriggerAdapter({
  id: idProp,
  handle: _handle,
  ...props
}: PickerShellTriggerProps) {
  const resolvedId = usePickerRootIdOwner("trigger", idProp)

  return (
    <SysthemePopoverTrigger
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// Public Root Component
// ---------------------------------------------------------------------------

interface SysthemeDateTimePickerBaseProps extends Omit<
  DateTimePickerRootBaseProps<SysthemePopoverChangeEventDetails>,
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
  /** Per-Surface modal configuration. */
  readonly modal?: ResponsiveModalProp<SysthemePopoverSurface> | undefined
  /** Imperative handle exposing `close()` and `unmount()` overlay actions. */
  readonly actionsRef?:
    RefObject<SysthemeDateTimePickerActions | null> | undefined
  /** Props forwarded to the adapted **Drawer** surface. */
  readonly drawerProps?: SysthemeDateTimePickerDrawerProps | undefined
  /** Controlled active tab (`"date"` or `"time"`) when `SysthemeDateTimePickerTabs` is in `"tabs"` layout. */
  readonly activeTab?: SysthemeDateTimePickerTabValue | undefined
  /** Initial uncontrolled active tab (`"date"` default). */
  readonly defaultActiveTab?: SysthemeDateTimePickerTabValue | undefined
  /** Callback fired when the active tab switches between `"date"` and `"time"`. */
  readonly onActiveTabChange?:
    ((tab: SysthemeDateTimePickerTabValue) => void) | undefined
}

/** Props for `<SysthemeDateTimePicker>`. */
export type SysthemeDateTimePickerProps<
  TBreakpoint extends string = Breakpoint,
> = SysthemeDateTimePickerBaseProps &
  SheetSurfaceOptInProps<
    "popover",
    OverlaySheetSurfaceAdapter,
    SysthemeDateTimePickerSheetProps,
    TBreakpoint
  >

/**
 * Responsive combined date and **Wall Time** picker adapting across `"popover"`
 * (**Native Surface**) and **Drawer** by default (`0 B` stock **Sheet**, opt-in
 * `sheetSurface`) with staged **Selection Commit** defaults on adapted Surfaces,
 * adaptive `Tabs` layout, **DST Disambiguation**, and **Partial Selection** guards.
 */
export function SysthemeDateTimePicker<TBreakpoint extends string = Breakpoint>(
  props: SysthemeDateTimePickerProps<TBreakpoint>,
) {
  const isControlled = Object.hasOwn(props, "value")
  const {
    responsive: responsiveProp,
    sheetSurface,
    modal,
    drawerProps: drawerPropsProp,
    sheetProps: sheetPropsProp,
    triggerId,
    defaultTriggerId,
    activeTab: activeTabProp,
    defaultActiveTab,
    onActiveTabChange,
    dismissPolicy = "discard",
    closeOnSelect = true,
    ...rest
  } = props

  const responsive = useStabilizedResponsiveInput(responsiveProp)
  const drawerProps = useStabilizedOverlayOptions(drawerPropsProp)
  const sheetProps = useStabilizedOverlayOptions(sheetPropsProp)
  const rawResolved = useResponsiveSurface(responsive, "popover")
  const defaultEdge = useResponsiveDefaultEdge()
  const { resolved, didFallback } = resolveSheetSurfaceFallback(rawResolved, {
    allowSheet: sheetSurface !== undefined,
    defaultDrawerEdge: defaultEdge.drawer,
  })

  useEffect(() => {
    if (didFallback) {
      warnSheetSurfaceFallbackOnce("SysthemeDateTimePicker")
    }
  }, [didFallback])

  const surface: SysthemePopoverSurface = resolved.surface
  const edge: EdgeDirection | undefined = getResolvedSurfaceEdge(resolved)

  const isActiveTabControlled = activeTabProp !== undefined
  const [tabState, setTabState] = useState<{
    readonly value: SysthemeDateTimePickerTabValue
    readonly explicit: boolean
  }>(() => ({
    value: defaultActiveTab ?? "date",
    explicit: defaultActiveTab !== undefined,
  }))
  const activeTab: SysthemeDateTimePickerTabValue = isActiveTabControlled
    ? activeTabProp
    : tabState.value
  const hasExplicitActiveTab = isActiveTabControlled || tabState.explicit

  const onActiveTabChangeRef = useRef(onActiveTabChange)
  const applyCountRef = useRef(0)
  const daySelectAutoAdvanceRef = useRef<(() => void) | null>(null)
  const popupRef = useRef<HTMLDivElement | null>(null)

  useIsomorphicLayoutEffect(() => {
    onActiveTabChangeRef.current = onActiveTabChange
  }, [onActiveTabChange])

  const setActiveTab = useCallback(
    (next: SysthemeDateTimePickerTabValue) => {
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

  const resolveInitialFocusTarget = useCallback(
    () =>
      getResponsiveDateTimePickerInitialFocusTarget(
        popupRef.current,
        isCoarseOverride,
      ),
    [isCoarseOverride],
  )
  const defaultInitialFocus = useTouchSafeInitialFocus(
    resolveInitialFocusTarget,
    popupRef,
  )

  const overlayContextValue =
    useMemo<SysthemeDateTimePickerOverlayContextValue>(
      () => ({
        popupRef,
        initialFocus: defaultInitialFocus,
      }),
      [defaultInitialFocus],
    )

  const applyGuardContext =
    useMemo<SysthemeDateTimePickerApplyGuardContextValue>(
      () => ({
        dismissPolicy,
        hasApplyButton,
      }),
      [dismissPolicy, hasApplyButton],
    )

  const liftedTabsContext =
    useMemo<SysthemeDateTimePickerLiftedTabsStateContextValue>(
      () => ({
        activeTab,
        hasExplicitActiveTab,
      }),
      [activeTab, hasExplicitActiveTab],
    )

  const liftedTabsActions =
    useMemo<SysthemeDateTimePickerLiftedTabsActionsContextValue>(
      () => ({
        setActiveTab,
        registerDaySelectAutoAdvance,
      }),
      [registerDaySelectAutoAdvance, setActiveTab],
    )

  const renderOverlay = useCallback(
    ({
      open,
      onOpenChange,
      onOpenChangeComplete,
      actionsRef,
      children: overlayChildren,
    }: PickerShellOverlayRenderProps<SysthemePopoverChangeEventDetails>) => {
      if (sheetSurface !== undefined) {
        return (
          <SysthemePopover<unknown, TBreakpoint>
            responsive={responsive}
            sheetSurface={sheetSurface}
            sheetProps={sheetProps}
            open={open}
            onOpenChange={onOpenChange}
            onOpenChangeComplete={onOpenChangeComplete}
            actionsRef={actionsRef}
            modal={modal}
            triggerId={triggerId}
            defaultTriggerId={defaultTriggerId}
            drawerProps={drawerProps}
          >
            {overlayChildren}
          </SysthemePopover>
        )
      }

      return (
        <SysthemePopover<unknown, TBreakpoint>
          responsive={
            responsive as
              | ResponsiveOverlayInputWithoutSheet<"popover", TBreakpoint>
              | undefined
          }
          open={open}
          onOpenChange={onOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          actionsRef={actionsRef}
          modal={modal}
          triggerId={triggerId}
          defaultTriggerId={defaultTriggerId}
          drawerProps={drawerProps}
        >
          {overlayChildren}
        </SysthemePopover>
      )
    },
    [
      defaultTriggerId,
      drawerProps,
      modal,
      responsive,
      sheetProps,
      sheetSurface,
      triggerId,
    ],
  )

  return (
    <SysthemeDateTimePickerOverlayContext value={overlayContextValue}>
      <SysthemeDateTimePickerApplyGuardContext value={applyGuardContext}>
        <SysthemeDateTimePickerLiftedTabsActionsContext
          value={liftedTabsActions}
        >
          <SysthemeDateTimePickerLiftedTabsContext value={liftedTabsContext}>
            <DateTimePickerRootBase<SysthemePopoverChangeEventDetails>
              {...rest}
              surface={surface}
              edge={edge}
              triggerId={triggerId}
              defaultTriggerId={defaultTriggerId}
              renderOverlay={renderOverlay}
              isControlled={isControlled}
              defaultCommitMode={STAGED_ADAPTED_COMMIT_DEFAULTS}
              dismissPolicy={dismissPolicy}
              closeOnSelect={closeOnSelect}
              onDaySelect={handleDaySelect}
              onApplyCountChange={handleApplyCountChange}
              scrollBodyAdapter={ResponsivePickerScrollBody}
              triggerAdapter={DateTimePickerPopoverTriggerAdapter}
              componentName="SysthemeDateTimePicker"
            />
          </SysthemeDateTimePickerLiftedTabsContext>
        </SysthemeDateTimePickerLiftedTabsActionsContext>
      </SysthemeDateTimePickerApplyGuardContext>
    </SysthemeDateTimePickerOverlayContext>
  )
}

// ---------------------------------------------------------------------------
// Overlay Shell Parts (preserve host `data-slot`, stamp `data-date-time-picker-part`)
// ---------------------------------------------------------------------------

/** Props for `<SysthemeDateTimePickerTrigger>`. */
export type SysthemeDateTimePickerTriggerProps = Omit<
  DateTimePickerTriggerBaseProps,
  "handle"
>
/** Trigger button opening `<SysthemeDateTimePickerContent>`. */
export const SysthemeDateTimePickerTrigger: ComponentType<SysthemeDateTimePickerTriggerProps> =
  DateTimePickerTriggerBase

/** Props for `<SysthemeDateTimePickerValue>`. */
export type SysthemeDateTimePickerValueProps = DateTimePickerValueBaseProps
/** Formatted readout of the committed date-time inside `<SysthemeDateTimePickerTrigger>`. */
export const SysthemeDateTimePickerValue = DateTimePickerValueBase

function SysthemeDateTimePickerApplyWarningGuard() {
  const config = useDateTimePickerConfig()
  const display = useDateTimePickerDisplay()
  const { dismissPolicy, hasApplyButton } = use(
    SysthemeDateTimePickerApplyGuardContext,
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
        `[systheme] SysthemeDateTimePicker: Surface "${config.surface}" is in staged Selection Commit mode with dismissPolicy="${dismissPolicy}" without a mounted <SysthemeDateTimePickerApply /> button. Render <SysthemeDateTimePickerFooter /> (or <SysthemeDateTimePickerApply />), set dismissPolicy="commit", or switch commitMode to "immediate".`,
      )
    }
  }, [config.surface, dismissPolicy, display.mode, hasApplyButton])

  return null
}

/** Props for `<SysthemeDateTimePickerContent>`. */
export interface SysthemeDateTimePickerContentProps extends SysthemePopoverContentProps {
  readonly frameClassName?: string | undefined
}

/** Adaptive overlay container rendering calendar and time views on `"popover"`, **Drawer**, or opt-in **Sheet**. */
export function SysthemeDateTimePickerContent({
  align = "start",
  sideOffset = 4,
  initialFocus,
  finalFocus,
  className,
  innerClassName,
  frameClassName,
  ref,
  children,
  ...props
}: SysthemeDateTimePickerContentProps) {
  const { family } = usePickerShellChrome()
  const isOpen = usePickerShellOpen()
  const { surface, edge } = useSysthemePopoverSurface()
  const { popupRef, initialFocus: defaultInitialFocus } =
    useSysthemeDateTimePickerOverlay()
  const isPartial = useDateTimePickerPartial()
  const mergedPopupRef = useMergedRefs(popupRef, ref)

  useRegisterPickerOverlayContent()

  return (
    <SysthemePopoverContent
      ref={mergedPopupRef}
      {...getPickerShellPartProps(family, "content")}
      data-incomplete={isPartial ? "" : undefined}
      align={align}
      sideOffset={sideOffset}
      initialFocus={initialFocus ?? defaultInitialFocus}
      finalFocus={finalFocus}
      className={cn(
        surface === "popover" ? "w-auto p-0" : "p-0",
        "[@media(max-height:600px)]:data-[swipe-axis=y]:[--drawer-content-max-height:calc(100dvh-1rem)]",
        className,
      )}
      innerClassName={innerClassName}
      {...props}
    >
      <ResponsivePickerFrame
        surface={normalizeSurfaceKind(surface)}
        edge={edge}
        className={cn(
          "data-[surface=native]:has-[>[data-presets-layout=side]]:grid data-[surface=native]:has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
          "[@media(max-height:600px)]:[--time-picker-rows:3]",
          frameClassName,
        )}
      >
        <PickerContainerScopeProvider container="overlay" isVisible={isOpen}>
          <DateTimePickerContainerContext value="overlay">
            <TimePickerContainerContext value="overlay">
              <SysthemeDateTimePickerApplyWarningGuard />
              {children}
            </TimePickerContainerContext>
          </DateTimePickerContainerContext>
        </PickerContainerScopeProvider>
      </ResponsivePickerFrame>
    </SysthemePopoverContent>
  )
}

/** Props for `<SysthemeDateTimePickerHeader>`. */
export type SysthemeDateTimePickerHeaderProps = SysthemePopoverHeaderProps

/** Header region for `<SysthemeDateTimePickerTitle>` and `<SysthemeDateTimePickerDescription>`. */
export function SysthemeDateTimePickerHeader({
  className,
  ...props
}: SysthemeDateTimePickerHeaderProps) {
  const { family } = usePickerShellChrome()
  const config = useDateTimePickerConfig()
  const { surface } = useSysthemePopoverSurface()
  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"
  const resolvedDataSlot =
    family !== undefined ? `${family.slotPrefix}-header` : "picker-header"

  return (
    <ResponsivePickerHeader
      data-slot={resolvedDataSlot}
      className="col-span-full"
    >
      <SysthemePopoverHeader
        {...getPickerShellPartProps(family, "header")}
        className={cn(
          surface === "popover" && "border-b border-border px-3 py-2.5",
          isAdapted && "py-2.5",
          "[@media(max-height:600px)]:py-2",
          className,
        )}
        {...props}
      />
    </ResponsivePickerHeader>
  )
}

/** Props for `<SysthemeDateTimePickerTitle>`. */
export type SysthemeDateTimePickerTitleProps = SysthemePopoverTitleProps
/** Accessible title for `<SysthemeDateTimePickerContent>`. */
export function SysthemeDateTimePickerTitle(
  props: SysthemeDateTimePickerTitleProps,
) {
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverTitle
      {...getPickerShellPartProps(family, "title")}
      {...props}
    />
  )
}

/** Props for `<SysthemeDateTimePickerDescription>`. */
export type SysthemeDateTimePickerDescriptionProps =
  SysthemePopoverDescriptionProps
/** Accessible description for `<SysthemeDateTimePickerContent>`. */
export function SysthemeDateTimePickerDescription({
  id,
  render,
  ref,
  ...props
}: SysthemeDateTimePickerDescriptionProps) {
  const { family } = usePickerShellChrome()
  const {
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    SysthemeDateTimePickerDescriptionProps["render"]
  >({
    render,
    id,
    ref,
  })

  return (
    <SysthemePopoverDescription
      {...getPickerShellPartProps(family, "description")}
      ref={mergedRef}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      render={effectiveRender}
      {...props}
    />
  )
}

/** Props for `<SysthemeDateTimePickerClose>`. */
export type SysthemeDateTimePickerCloseProps = SysthemePopoverCloseProps
/** Overlay close button for `<SysthemeDateTimePickerContent>`. */
export function SysthemeDateTimePickerClose(
  props: SysthemeDateTimePickerCloseProps,
) {
  const { family } = usePickerShellChrome()
  return (
    <SysthemePopoverClose
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}

// ---------------------------------------------------------------------------
// Pure-CSS 0 px SysthemeDateTimePickerTabs
// ---------------------------------------------------------------------------

/** Props for `<SysthemeDateTimePickerTabs>`. */
export interface SysthemeDateTimePickerTabsProps extends Omit<
  ComponentProps<"div">,
  "value" | "defaultValue" | "onValueChange" | "className"
> {
  /** Layout mode (`"auto"` switches `"side-by-side"` on Popover and `"tabs"` on Drawer/Sheet). */
  readonly layout?: SysthemeDateTimePickerTabsLayout | undefined
  /** Automatically advances focus from `"date"` to `"time"` tab after day selection in `"tabs"` layout. Defaults to `true`. */
  readonly autoAdvanceToTime?: boolean | undefined
  /** Controlled active tab (`"date"` or `"time"`). */
  readonly value?: SysthemeDateTimePickerTabValue | undefined
  /** Initial uncontrolled active tab. */
  readonly defaultValue?: SysthemeDateTimePickerTabValue | undefined
  /** Callback fired when the active tab changes. */
  readonly onValueChange?:
    ((value: SysthemeDateTimePickerTabValue) => void) | undefined
  readonly className?: string | undefined
  readonly ref?: Ref<HTMLDivElement> | undefined
}

/** Adaptive layout coordinator switching between side-by-side panels and Date/Time tabs. */
export function SysthemeDateTimePickerTabs({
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
}: SysthemeDateTimePickerTabsProps) {
  const config = useDateTimePickerConfig()
  const actions = useDateTimePickerActions()
  const lifted = use(SysthemeDateTimePickerLiftedTabsContext)
  const { setActiveTab, registerDaySelectAutoAdvance } = use(
    SysthemeDateTimePickerLiftedTabsActionsContext,
  )
  const inputCapabilityContext = use(InputCapabilityContext)
  const isCoarseOverride = inputCapabilityContext.inputCapability === "coarse"
  const { popupRef } = useSysthemeDateTimePickerOverlay()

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

  const effectiveActiveTab: SysthemeDateTimePickerTabValue =
    valueProp ??
    (lifted.hasExplicitActiveTab
      ? lifted.activeTab
      : (defaultValueProp ?? lifted.activeTab))

  const effectiveActiveTabRef = useRef(effectiveActiveTab)
  useIsomorphicLayoutEffect(() => {
    effectiveActiveTabRef.current = effectiveActiveTab
  }, [effectiveActiveTab])

  useIsomorphicLayoutEffect(() => {
    actions.syncValidityOwnership()
  }, [actions, effectiveActiveTab, resolvedLayout])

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
  } = useTabAutoAdvanceFocus<SysthemeDateTimePickerTabValue>({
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

  const tabsContext = useMemo<SysthemeDateTimePickerTabsContextValue>(
    () => ({
      layout: resolvedLayout,
      surface: config.surface,
    }),
    [config.surface, resolvedLayout],
  )

  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"

  if (resolvedLayout === "side-by-side") {
    return (
      <SysthemeDateTimePickerTabsContext value={tabsContext}>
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
      </SysthemeDateTimePickerTabsContext>
    )
  }

  return (
    <SysthemeDateTimePickerTabsContext value={tabsContext}>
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
    </SysthemeDateTimePickerTabsContext>
  )
}

/** Props for `<SysthemeDateTimePickerTabsList>`. */
export type SysthemeDateTimePickerTabsListProps = PickerTabsListProps

/** Tab list rendering Date and Time tab triggers when in `"tabs"` layout. */
export function SysthemeDateTimePickerTabsList({
  className,
  ...props
}: SysthemeDateTimePickerTabsListProps) {
  const { layout } = use(SysthemeDateTimePickerTabsContext)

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

/** Props for `<SysthemeDateTimePickerTab>`. */
export interface SysthemeDateTimePickerTabProps extends Omit<
  PickerTabsTriggerProps,
  "value"
> {
  /** Tab section (`"date"` or `"time"`). */
  readonly value: SysthemeDateTimePickerTabValue
}

/** Individual Date or Time tab trigger inside `<SysthemeDateTimePickerTabsList>`. */
export function SysthemeDateTimePickerTab({
  value,
  className,
  children,
  ...props
}: SysthemeDateTimePickerTabProps) {
  const config = useDateTimePickerConfig()
  const { layout } = use(SysthemeDateTimePickerTabsContext)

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

/** Props for `<SysthemeDateTimePickerTabPanel>`. */
export interface SysthemeDateTimePickerTabPanelProps extends Omit<
  PickerTabsPanelProps,
  "value" | "keepMounted"
> {
  /** Tab section (`"date"` or `"time"`) rendered by this panel. */
  readonly value: SysthemeDateTimePickerTabValue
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

function SysthemeDateTimePickerSideBySideTabPanel({
  value,
  surface,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: SysthemeDateTimePickerTabPanelProps & {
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

/** Panel container wrapping the `"date"` calendar or `"time"` view section. */
export function SysthemeDateTimePickerTabPanel({
  value,
  className,
  children,
  ...props
}: SysthemeDateTimePickerTabPanelProps) {
  const { layout, surface } = use(SysthemeDateTimePickerTabsContext)

  if (layout === "side-by-side") {
    return (
      <SysthemeDateTimePickerSideBySideTabPanel
        value={value}
        surface={surface}
        className={className}
        {...props}
      >
        {children}
      </SysthemeDateTimePickerSideBySideTabPanel>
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

/** Props for `<SysthemeDateTimePickerCalendar>`. */
export type SysthemeDateTimePickerCalendarProps =
  DateTimePickerCalendarBaseProps

/** Calendar grid selecting the date part of the combined date-time draft. */
export function SysthemeDateTimePickerCalendar({
  className,
  ...props
}: SysthemeDateTimePickerCalendarProps) {
  return (
    <DateTimePickerCalendarBase
      className={cn("[@media(max-height:600px)]:py-1.5", className)}
      {...props}
    />
  )
}

/** Props for `<SysthemeDateTimePickerTimeColumns>`. */
export type SysthemeDateTimePickerTimeColumnsProps =
  DateTimePickerTimeColumnsBaseProps

/** Multi-column `Columns` **Time View** selecting the **Wall Time** part. */
export function SysthemeDateTimePickerTimeColumns({
  className,
  ...props
}: SysthemeDateTimePickerTimeColumnsProps) {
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

/** Props for `<SysthemeDateTimePickerTimeColumn>`. */
export type SysthemeDateTimePickerTimeColumnProps =
  DateTimePickerTimeColumnBaseProps
/** Individual scrollable column inside `<SysthemeDateTimePickerTimeColumns>`. */
export const SysthemeDateTimePickerTimeColumn = DateTimePickerTimeColumnBase

/** Props for `<SysthemeDateTimePickerTimeSlots>`. */
export type SysthemeDateTimePickerTimeSlotsProps =
  DateTimePickerTimeSlotsBaseProps
/** Grid `Slots` **Time View** rendering pickable **Time Slot** buttons. */
export const SysthemeDateTimePickerTimeSlots = DateTimePickerTimeSlotsBase

/** Props for `<SysthemeDateTimePickerTimeSlot>`. */
export type SysthemeDateTimePickerTimeSlotProps =
  DateTimePickerTimeSlotBaseProps
/** Individual pickable **Time Slot** button inside `<SysthemeDateTimePickerTimeSlots>`. */
export const SysthemeDateTimePickerTimeSlot = DateTimePickerTimeSlotBase

/** Props for `<SysthemeDateTimePickerTimeList>`. */
export type SysthemeDateTimePickerTimeListProps =
  DateTimePickerTimeListBaseProps
/** Single-column `List` **Time View** rendering scrollable time options. */
export const SysthemeDateTimePickerTimeList = DateTimePickerTimeListBase

/** Props for `<SysthemeDateTimePickerTimeInput>`. */
export type SysthemeDateTimePickerTimeInputProps =
  DateTimePickerTimeInputBaseProps
/** Contextual `Input` **Time View** inside `<SysthemeDateTimePickerContent>`. */
export const SysthemeDateTimePickerTimeInput = DateTimePickerTimeInputBase

/** Props for `<SysthemeDateTimePickerPresets>`. */
export type SysthemeDateTimePickerPresetsProps = DateTimePickerPresetsBaseProps
/** Container grouping `<SysthemeDateTimePickerPreset>` shortcuts. */
export const SysthemeDateTimePickerPresets = DateTimePickerPresetsBase

/** Props for `<SysthemeDateTimePickerPreset>`. */
export type SysthemeDateTimePickerPresetProps = DateTimePickerPresetBaseProps
/** Quick-select date-time preset button. */
export const SysthemeDateTimePickerPreset = DateTimePickerPresetBase

/** Props for `<SysthemeDateTimePickerFooter>`. */
export type SysthemeDateTimePickerFooterProps = DateTimePickerFooterBaseProps

/** Footer container for `<SysthemeDateTimePickerNow>`, commit, **Clear**, **Reset**, and cancel actions. */
export function SysthemeDateTimePickerFooter({
  className,
  ...props
}: SysthemeDateTimePickerFooterProps) {
  return (
    <DateTimePickerFooterBase
      className={cn("[@media(max-height:600px)]:py-2", className)}
      {...props}
    />
  )
}

/** Props for `<SysthemeDateTimePickerNow>`. */
export type SysthemeDateTimePickerNowProps = DateTimePickerNowBaseProps
/** Action button selecting the nearest valid date-time to `getNow()`. */
export const SysthemeDateTimePickerNow = DateTimePickerNowBase

/** Props for `<SysthemeDateTimePickerApply>`. */
export type SysthemeDateTimePickerApplyProps = DateTimePickerActionBaseProps
/** Confirms a complete **Staged Draft** and closes the overlay. */
export const SysthemeDateTimePickerApply = DateTimePickerApplyBase

/** Props for `<SysthemeDateTimePickerClear>`. */
export type SysthemeDateTimePickerClearProps = DateTimePickerActionBaseProps
/** Empties the current selection (**Clear**) when permitted without closing the overlay. */
export const SysthemeDateTimePickerClear = DateTimePickerClearBase

/** Props for `<SysthemeDateTimePickerReset>`. */
export type SysthemeDateTimePickerResetProps = DateTimePickerActionBaseProps
/** Restores `resetValue` (or empty baseline) (**Reset**) without closing the overlay. */
export const SysthemeDateTimePickerReset = DateTimePickerResetBase

/** Props for `<SysthemeDateTimePickerCancel>`. */
export type SysthemeDateTimePickerCancelProps = DateTimePickerActionBaseProps
/** Discards the active **Staged Draft** and closes the overlay. */
export const SysthemeDateTimePickerCancel = DateTimePickerCancelBase
