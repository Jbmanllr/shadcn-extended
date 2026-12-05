"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type AriaAttributes,
  type ComponentType,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Popover as PopoverPrimitive } from "@base-ui/react/popover"

import {
  PickerFormField,
  PickerShell,
  usePickerContainerScope,
  usePickerFormField,
  usePickerShell,
  type PickerContainerKind,
  type PickerShellActionsHandle,
  type PickerShellOverlayRenderProps,
  type PickerShellProps,
  type PickerShellTriggerProps,
} from "@/components/ui/picker-shell"
import {
  IMMEDIATE_COMMIT_DEFAULTS,
  type PendingInputController,
  type SelectionCommitInput,
  type SelectionCommitMode,
  type SelectionCommitOpenChangeDetails,
  type SelectionCommitSelectOptions,
  type SelectionCommitSurfaceKind,
  type StagedDismissPolicy,
} from "@/components/ui/selection-commit"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/responsive-engine"
import {
  createTimeGrid,
  firstEnabledTime,
  formatDisplayTime,
  formatTimeSegment,
  formatTimeValue,
  nearestEnabledTime,
  normalizeTimeLocaleCode,
  parseTimeValue,
  resolveLocaleTimeFormat,
  resolveTimeParts,
  resolveTimePickerLabels,
  truncateTimeParts,
  type ColumnGoal,
  type TimeDisabledPredicate,
  type TimeGranularity,
  type TimeGrid,
  type TimeHourCycle,
  type TimeIntlHourCycle,
  type TimeLocale,
  type TimeParts,
  type TimePeriod,
  type TimePeriodPosition,
  type TimePickerLabels,
  type TimeValue,
} from "@/lib/time-grid"

const NOOP = () => {}

export interface TimePickerScrollBodyProps {
  readonly className?: string | undefined
  readonly children?: ReactNode | undefined
}

export type TimePickerScrollBodyAdapter =
  ComponentType<TimePickerScrollBodyProps>

export type TimePickerTriggerAdapter = ComponentType<PickerShellTriggerProps>

function DefaultScrollBodyAdapter({ children }: TimePickerScrollBodyProps) {
  return <>{children}</>
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (target === null || typeof target !== "object") {
    return false
  }
  const el = target as {
    readonly tagName?: unknown
    readonly isContentEditable?: unknown
    readonly closest?: ((selector: string) => unknown) | undefined
  }
  if (el.isContentEditable === true) {
    return true
  }
  if (typeof el.tagName === "string") {
    const tag = el.tagName.toUpperCase()
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
      return true
    }
  }
  if (
    typeof el.closest === "function" &&
    el.closest(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]',
    ) !== null
  ) {
    return true
  }
  return false
}

export function shouldIgnorePickerKeyEvent(event: {
  readonly currentTarget: HTMLElement
  readonly target: EventTarget | null
}): boolean {
  if (
    event.target !== null &&
    typeof Node !== "undefined" &&
    event.target instanceof Node &&
    !event.currentTarget.contains(event.target)
  ) {
    return true
  }
  return isEditableEventTarget(event.target)
}

export function readCurrentWallTimeParts(
  getNow?: (() => TimeParts | TimeValue) | undefined,
): TimeParts {
  if (getNow !== undefined) {
    const raw = getNow()
    const resolved = resolveTimeParts(raw)
    if (resolved !== null) {
      return resolved
    }
  }
  const now = new Date()
  return {
    hour: now.getHours(),
    minute: now.getMinutes(),
    second: now.getSeconds(),
  }
}

export type TimePickerFormatFn = (value: TimeValue | TimeParts) => string

export interface TimePickerSegmentFormatFn {
  (segment: "period", value: TimePeriod): string
  (segment: "hour" | "minute" | "second", value: number): string
}

export interface TimePickerConfigContextValue {
  readonly id: string | undefined
  readonly granularity: TimeGranularity
  readonly hourCycle: TimeHourCycle
  readonly intlHourCycle: TimeIntlHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly locale: TimeLocale | undefined
  readonly localeCode: string | undefined
  readonly labels: Readonly<Required<TimePickerLabels>>
  readonly grid: TimeGrid
  readonly firstEnabled: TimeParts | null
  readonly surface: string
  readonly edge: EdgeDirection | undefined
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly ariaInvalid: boolean
  readonly closeOnSelect: boolean
  readonly format: TimePickerFormatFn
  readonly formatSegment: TimePickerSegmentFormatFn
  readonly getNow: (() => TimeParts | TimeValue) | undefined
  readonly onInvalidInput: ((rawText: string) => void) | undefined
  readonly scrollBodyAdapter: TimePickerScrollBodyAdapter
  readonly triggerAdapter: TimePickerTriggerAdapter | undefined
  readonly componentName: string
  readonly hasLiveRegion: boolean
  readonly isTimeNonexistent?: ((parts: TimeParts) => boolean) | undefined
  readonly dataSlotPrefix?: string | undefined
  readonly bound?: "from" | "to" | undefined
  readonly incomplete?: boolean | undefined
  readonly inputTriggerId?: string | undefined
  readonly inputValidityMessage?: string | undefined
}

export interface TimePickerExternalEnterDetails {
  readonly valid: boolean
  readonly nextCanonical: TimeValue
  readonly event: KeyboardEvent<HTMLInputElement>
}

export interface TimePickerSelectOptions extends SelectionCommitSelectOptions {
  readonly suppressAnnouncement?: boolean | undefined
  readonly preserveColumnGoal?: boolean | undefined
}

export interface TimePickerActionsContextValue {
  readonly select: (next: TimeValue, options?: TimePickerSelectOptions) => void
  readonly setValue: (next: TimeValue) => void
  readonly commitExternalValue: (next: TimeValue) => void
  readonly now: () => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
  readonly requestClose: () => void
  readonly announceValue: (value: TimeValue) => void
  readonly announceText: (text: string) => void
  readonly getColumnGoal: () => ColumnGoal | null
  readonly setColumnGoal: (goal: ColumnGoal | null) => void
  readonly resetColumnGoal: () => void
  readonly registerPendingInput: (
    controller: PendingInputController,
  ) => () => void
  readonly flushPendingInputs: () => boolean
  readonly discardPendingInputs: () => void
  readonly registerFocusTarget: (
    role: "external-input" | "trigger" | "panel",
    element: HTMLElement | null,
  ) => () => void
  readonly syncProxyDomValue: (canonical: string) => void
  readonly onConfirm?: (() => boolean) | undefined
  readonly onExternalEnter?:
    ((details: TimePickerExternalEnterDetails) => boolean) | undefined
  readonly onExternalBlur?:
    ((event: FocusEvent<HTMLInputElement>) => void) | undefined
  readonly registerInputElement?:
    ((element: HTMLInputElement | null) => () => void) | undefined
}

export interface TimePickerCommittedContextValue {
  readonly committedValue: TimeValue
  readonly committedParts: TimeParts | null
  readonly open: boolean
}

export interface TimePickerDisplayContextValue {
  readonly displayValue: TimeValue
  readonly displayParts: TimeParts | null
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly mode: SelectionCommitMode
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
}

export const TimePickerConfigContext =
  createContext<TimePickerConfigContextValue | null>(null)

export const TimePickerActionsContext =
  createContext<TimePickerActionsContextValue | null>(null)

export const TimePickerCommittedContext =
  createContext<TimePickerCommittedContextValue | null>(null)

export const TimePickerDisplayContext =
  createContext<TimePickerDisplayContextValue | null>(null)

export const TimePickerContainerContext =
  createContext<PickerContainerKind>("external")

export function useTimePickerConfig(): TimePickerConfigContextValue {
  const ctx = use(TimePickerConfigContext)
  if (ctx === null) {
    throw new Error("TimePicker parts must be used within a TimePicker root.")
  }
  return ctx
}

export function useTimePickerActions(): TimePickerActionsContextValue {
  const ctx = use(TimePickerActionsContext)
  if (ctx === null) {
    throw new Error("TimePicker parts must be used within a TimePicker root.")
  }
  return ctx
}

export function useTimePickerCommitted(): TimePickerCommittedContextValue {
  const ctx = use(TimePickerCommittedContext)
  if (ctx === null) {
    throw new Error("TimePicker parts must be used within a TimePicker root.")
  }
  return ctx
}

export function useTimePickerDisplay(): TimePickerDisplayContextValue {
  const ctx = use(TimePickerDisplayContext)
  if (ctx === null) {
    throw new Error("TimePicker parts must be used within a TimePicker root.")
  }
  return ctx
}

export function useTimePickerContainer(): PickerContainerKind {
  const container = use(TimePickerContainerContext)
  const scope = usePickerContainerScope()
  return container !== "external" ? container : scope.container
}

export interface TimePickerHookState {
  readonly value: TimeValue
  readonly committedValue: TimeValue
  readonly parts: TimeParts | null
  readonly committedParts: TimeParts | null
  readonly open: boolean
  readonly surface: string
  readonly edge: EdgeDirection | undefined
  readonly mode: SelectionCommitMode
  readonly isDirty: boolean
  readonly isEmpty: boolean
  readonly canCommit: boolean
  readonly canClear: boolean
  readonly canReset: boolean
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly invalid: boolean
}

export interface TimePickerHookActions {
  readonly select: (
    next: TimeValue,
    options?: SelectionCommitSelectOptions,
  ) => void
  readonly setValue: (next: TimeValue) => void
  readonly now: () => void
  readonly clear: () => void
  readonly reset: () => void
  readonly commit: () => boolean
  readonly discard: () => void
  readonly cancel: () => void
  readonly setOpen: (nextOpen: boolean) => void
}

export interface TimePickerHookMeta {
  readonly id: string | undefined
  readonly granularity: TimeGranularity
  readonly hourCycle: TimeHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly format: TimePickerFormatFn
}

export interface UseTimePickerResult {
  readonly state: TimePickerHookState
  readonly actions: TimePickerHookActions
  readonly meta: TimePickerHookMeta
}

export function useTimePicker(): UseTimePickerResult {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const committed = useTimePickerCommitted()
  const display = useTimePickerDisplay()

  const state = useMemo<TimePickerHookState>(
    () => ({
      value: display.displayValue,
      committedValue: committed.committedValue,
      parts: display.displayParts,
      committedParts: committed.committedParts,
      open: committed.open,
      surface: config.surface,
      edge: config.edge,
      mode: display.mode,
      isDirty: display.isDirty,
      isEmpty: display.isEmpty,
      canCommit: display.canCommit,
      canClear: display.canClear,
      canReset: display.canReset,
      disabled: config.disabled,
      readOnly: config.readOnly,
      required: config.required,
      invalid: config.ariaInvalid,
    }),
    [
      committed.committedParts,
      committed.committedValue,
      committed.open,
      config.ariaInvalid,
      config.disabled,
      config.edge,
      config.readOnly,
      config.required,
      config.surface,
      display.canClear,
      display.canCommit,
      display.canReset,
      display.displayParts,
      display.displayValue,
      display.isDirty,
      display.isEmpty,
      display.mode,
    ],
  )

  const publicSelect = useCallback(
    (next: TimeValue, options?: SelectionCommitSelectOptions) => {
      actions.select(next, { close: options?.close ?? false })
    },
    [actions],
  )

  const hookActions = useMemo<TimePickerHookActions>(
    () => ({
      select: publicSelect,
      setValue: actions.setValue,
      now: actions.now,
      clear: actions.clear,
      reset: actions.reset,
      commit: actions.commit,
      discard: actions.discard,
      cancel: actions.cancel,
      setOpen: actions.setOpen,
    }),
    [actions, publicSelect],
  )

  const meta = useMemo<TimePickerHookMeta>(
    () => ({
      id: config.id,
      granularity: config.granularity,
      hourCycle: config.hourCycle,
      periodPosition: config.periodPosition,
      format: config.format,
    }),
    [
      config.format,
      config.granularity,
      config.hourCycle,
      config.id,
      config.periodPosition,
    ],
  )

  return useMemo<UseTimePickerResult>(
    () => ({ state, actions: hookActions, meta }),
    [hookActions, meta, state],
  )
}

export type TimePickerActionsHandle = PickerShellActionsHandle

export type TimePickerShellRenderProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> = Omit<PickerShellProps<TimeValue, TDetails>, "children"> & {
  readonly children: ReactNode
}

export interface TimePickerRootBaseProps<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
> {
  readonly id?: string | undefined
  readonly value?: TimeValue | undefined
  readonly defaultValue?: TimeValue | undefined
  readonly resetValue?: TimeValue | undefined
  readonly isControlled?: boolean | undefined
  readonly onValueChange?: ((value: TimeValue) => void) | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?: RefObject<TimePickerActionsHandle | null> | undefined
  readonly modal?: PopoverPrimitive.Root.Props["modal"]
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly granularity?: TimeGranularity | undefined
  readonly hourCycle?: TimeHourCycle | undefined
  readonly hourStep?: number | undefined
  readonly minuteStep?: number | undefined
  readonly secondStep?: number | undefined
  readonly min?: TimeValue | TimeParts | undefined
  readonly max?: TimeValue | TimeParts | undefined
  readonly isTimeDisabled?: TimeDisabledPredicate | undefined
  readonly locale?: TimeLocale | undefined
  readonly labels?: TimePickerLabels | undefined
  readonly format?: ((value: string, parts: TimeParts) => string) | undefined
  readonly commitMode?: SelectionCommitInput | undefined
  readonly defaultCommitMode?:
    | SelectionCommitMode
    | Readonly<Record<SelectionCommitSurfaceKind, SelectionCommitMode>>
    | undefined
  readonly dismissPolicy?: StagedDismissPolicy | undefined
  readonly closeOnSelect?: boolean | undefined
  readonly closeOnCommit?: boolean | undefined
  readonly onCancel?:
    | ((draft: TimeValue, details?: SelectionCommitOpenChangeDetails) => void)
    | undefined
  readonly onDirtyDismissAttempt?:
    ((details: SelectionCommitOpenChangeDetails) => void) | undefined
  readonly onInvalidInput?: ((rawText: string) => void) | undefined
  readonly getNow?: (() => TimeParts | TimeValue) | undefined
  readonly getSelectionAnnouncement?: ((value: TimeValue) => string) | undefined
  readonly enableLiveRegion?: boolean | undefined
  readonly name?: string | undefined
  readonly form?: string | undefined
  readonly inputRef?: Ref<HTMLInputElement> | undefined
  readonly disabled?: boolean | undefined
  readonly readOnly?: boolean | undefined
  readonly required?: boolean | undefined
  readonly "aria-invalid"?: AriaAttributes["aria-invalid"]
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
  readonly renderOverlay?:
    ((props: PickerShellOverlayRenderProps<TDetails>) => ReactNode) | undefined
  readonly shellComponent?:
    ComponentType<TimePickerShellRenderProps<TDetails>> | undefined
  readonly scrollBodyAdapter?: TimePickerScrollBodyAdapter | undefined
  readonly triggerAdapter?: TimePickerTriggerAdapter | undefined
  readonly componentName?: string | undefined
  readonly children?: ReactNode | undefined
}

function normalizeAriaInvalid(value: AriaAttributes["aria-invalid"]): boolean {
  return value === true || value === "true"
}

function isTimeEmpty(value: TimeValue): boolean {
  return value === null || value === ""
}

export function useStabilizedFlatLabels<T extends object>(
  labels: T | undefined,
  resolve: (input: T | undefined) => Readonly<Required<T>>,
): Readonly<Required<T>> {
  const signature =
    labels === undefined
      ? ""
      : JSON.stringify(
          Object.entries(labels)
            .filter(([, value]) => value !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
  return useMemo<Readonly<Required<T>>>(
    () =>
      signature.length === 0
        ? resolve(undefined)
        : resolve(
            Object.fromEntries(
              JSON.parse(signature) as [string, unknown][],
            ) as T,
          ),
    [resolve, signature],
  )
}

export function useTimeOverlayOpenState<
  TDetails extends SelectionCommitOpenChangeDetails,
>({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  actionsRef,
  disabled,
  readOnly,
  onBeforeOpen,
  onAfterClose,
}: {
  readonly open: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    ((open: boolean, details: TDetails) => void) | undefined
  readonly actionsRef?: RefObject<TimePickerActionsHandle | null> | undefined
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly onBeforeOpen?: ((triggerId?: string) => void) | undefined
  readonly onAfterClose?: (() => void) | undefined
}) {
  const isOpenControlled = openProp !== undefined
  const [internalOpen, setInternalOpen] = useState(defaultOpen)
  const open = isOpenControlled ? openProp : internalOpen
  const openRef = useRef(open)
  const internalActionsRef = useRef<TimePickerActionsHandle | null>(null)
  const effectiveActionsRef = actionsRef ?? internalActionsRef
  const latestRef = useRef({
    onOpenChange,
    disabledOrReadOnly: disabled || readOnly,
    onBeforeOpen,
    onAfterClose,
  })
  useIsomorphicLayoutEffect(() => {
    openRef.current = open
    latestRef.current = {
      onOpenChange,
      disabledOrReadOnly: disabled || readOnly,
      onBeforeOpen,
      onAfterClose,
    }
  })

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: TDetails) => {
      latestRef.current.onOpenChange?.(nextOpen, details)
      if (nextOpen && !details.isCanceled) {
        const trigger = (
          details as unknown as { readonly trigger?: { readonly id?: string } }
        ).trigger
        latestRef.current.onBeforeOpen?.(
          typeof trigger?.id === "string" && trigger.id.length > 0
            ? trigger.id
            : undefined,
        )
      }
    },
    [],
  )

  const handleAfterOpenChange = useCallback(
    (nextOpen: boolean) => {
      openRef.current = nextOpen
      if (!isOpenControlled) {
        setInternalOpen(nextOpen)
      }
      if (!nextOpen) {
        latestRef.current.onAfterClose?.()
      }
    },
    [isOpenControlled],
  )

  const setOpenImperative = useCallback(
    (nextOpen: boolean) => {
      const makeDetails = () => {
        const d = {
          reason: "none",
          isCanceled: false,
          cancel() {
            d.isCanceled = true
          },
        }
        return d as unknown as TDetails
      }
      if (nextOpen) {
        if (latestRef.current.disabledOrReadOnly || openRef.current) {
          return
        }
        const details = makeDetails()
        handleOpenChange(true, details)
        if (!details.isCanceled && !isOpenControlled) {
          openRef.current = true
          setInternalOpen(true)
        }
        return
      }
      if (!openRef.current) {
        return
      }
      if (effectiveActionsRef.current !== null) {
        effectiveActionsRef.current.close()
        return
      }
      const details = makeDetails()
      handleOpenChange(false, details)
      if (!details.isCanceled && !isOpenControlled) {
        openRef.current = false
        setInternalOpen(false)
        latestRef.current.onAfterClose?.()
      }
    },
    [effectiveActionsRef, handleOpenChange, isOpenControlled],
  )

  return {
    open,
    effectiveActionsRef,
    handleOpenChange,
    handleAfterOpenChange,
    setOpenImperative,
  }
}

export function useTimeLocaleFormatting({
  locale: localeProp,
  hourCycle: hourCycleProp,
  granularity,
  format: formatProp,
}: {
  readonly locale: TimeLocale | undefined
  readonly hourCycle: TimeHourCycle | undefined
  readonly granularity: TimeGranularity
  readonly format: ((value: string, parts: TimeParts) => string) | undefined
}): {
  readonly locale: TimeLocale | undefined
  readonly localeCode: string | undefined
  readonly hourCycle: TimeHourCycle
  readonly intlHourCycle: TimeIntlHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly format: TimePickerFormatFn
  readonly formatSegment: TimePickerSegmentFormatFn
} {
  const localeCode = normalizeTimeLocaleCode(localeProp)
  const locale = useMemo<TimeLocale | undefined>(
    () => (localeCode !== undefined ? localeCode : undefined),
    [localeCode],
  )
  const resolved = useMemo(
    () => resolveLocaleTimeFormat(locale, hourCycleProp),
    [hourCycleProp, locale],
  )
  const format = useCallback<TimePickerFormatFn>(
    (input) => {
      const parts = resolveTimeParts(input)
      if (parts === null) {
        return ""
      }
      return formatProp !== undefined
        ? formatProp(formatTimeValue(parts, granularity), parts)
        : formatDisplayTime(parts, {
            granularity,
            hourCycle: resolved.hourCycle,
            locale,
          })
    },
    [formatProp, granularity, locale, resolved.hourCycle],
  )
  const formatSegment = useCallback(
    (
      segment: "hour" | "minute" | "second" | "period",
      val: number | TimePeriod,
    ) =>
      segment === "period"
        ? formatTimeSegment("period", val as TimePeriod, {
            hourCycle: resolved.hourCycle,
            locale,
          })
        : formatTimeSegment(segment, val as number, {
            hourCycle: resolved.hourCycle,
            locale,
          }),
    [locale, resolved.hourCycle],
  ) as TimePickerSegmentFormatFn

  return {
    locale,
    localeCode,
    hourCycle: resolved.hourCycle,
    intlHourCycle: resolved.intlHourCycle,
    periodPosition: resolved.periodPosition,
    format,
    formatSegment,
  }
}

interface TimePickerBaseInnerProps<
  TDetails extends SelectionCommitOpenChangeDetails,
> {
  readonly id: string | undefined
  readonly isControlled: boolean
  readonly defaultValue: TimeValue
  readonly onValueChange: ((value: TimeValue) => void) | undefined
  readonly granularity: TimeGranularity
  readonly hourCycle: TimeHourCycle
  readonly intlHourCycle: TimeIntlHourCycle
  readonly periodPosition: TimePeriodPosition
  readonly locale: TimeLocale | undefined
  readonly localeCode: string | undefined
  readonly labels: Readonly<Required<TimePickerLabels>>
  readonly grid: TimeGrid
  readonly firstEnabled: TimeParts | null
  readonly disabled: boolean
  readonly readOnly: boolean
  readonly required: boolean
  readonly ariaInvalid: boolean
  readonly closeOnSelect: boolean
  readonly format: TimePickerFormatFn
  readonly formatSegment: TimePickerSegmentFormatFn
  readonly getNow: (() => TimeParts | TimeValue) | undefined
  readonly onInvalidInput: ((rawText: string) => void) | undefined
  readonly scrollBodyAdapter: TimePickerScrollBodyAdapter
  readonly triggerAdapter: TimePickerTriggerAdapter | undefined
  readonly componentName: string
  readonly name: string | undefined
  readonly form: string | undefined
  readonly inputRef: Ref<HTMLInputElement> | undefined
  readonly setOpenImperative: (nextOpen: boolean) => void
  readonly bindFlushOnOpen: (fn: () => boolean) => void
  readonly bindResetColumnGoal: (fn: () => void) => void
  readonly children: ReactNode | undefined
  readonly _detailsBrand?: TDetails | undefined
}

function TimePickerBaseInner<
  TDetails extends SelectionCommitOpenChangeDetails,
>({
  id,
  isControlled,
  defaultValue,
  onValueChange,
  granularity,
  hourCycle,
  intlHourCycle,
  periodPosition,
  locale,
  localeCode,
  labels,
  grid,
  firstEnabled,
  disabled,
  readOnly,
  required,
  ariaInvalid,
  closeOnSelect,
  format,
  formatSegment,
  getNow,
  onInvalidInput,
  scrollBodyAdapter,
  triggerAdapter,
  componentName,
  name,
  form,
  inputRef,
  setOpenImperative,
  bindFlushOnOpen,
  bindResetColumnGoal,
  children,
}: TimePickerBaseInnerProps<TDetails>) {
  const shell = usePickerShell<TimeValue>()
  const { commit } = shell

  const columnGoalRef = useRef<ColumnGoal | null>(null)
  const proxyInputRef = useRef<HTMLInputElement | null>(null)
  const focusTargetsRef = useRef<{
    "external-input": HTMLElement | null
    trigger: HTMLElement | null
    panel: HTMLElement | null
  }>({
    "external-input": null,
    trigger: null,
    panel: null,
  })
  const focusTargetRef = useRef<HTMLElement | null>(null)

  const syncResolvedFocusTarget = useCallback(() => {
    const targets = focusTargetsRef.current
    focusTargetRef.current =
      targets["external-input"] ?? targets.trigger ?? targets.panel
  }, [])

  const registerFocusTarget = useCallback(
    (
      role: "external-input" | "trigger" | "panel",
      element: HTMLElement | null,
    ) => {
      if (element === null) {
        return NOOP
      }
      focusTargetsRef.current[role] = element
      syncResolvedFocusTarget()
      return () => {
        if (focusTargetsRef.current[role] === element) {
          focusTargetsRef.current[role] = null
          syncResolvedFocusTarget()
        }
      }
    },
    [syncResolvedFocusTarget],
  )

  const resetColumnGoal = useCallback(() => {
    columnGoalRef.current = null
  }, [])

  const getColumnGoal = useCallback(() => columnGoalRef.current, [])

  const setColumnGoal = useCallback((goal: ColumnGoal | null) => {
    columnGoalRef.current = goal
  }, [])

  const syncProxyDomValue = useCallback((canonical: string) => {
    if (proxyInputRef.current !== null) {
      proxyInputRef.current.value = canonical
    }
  }, [])

  const latestRef = useRef({
    disabled,
    readOnly,
    required,
    grid,
    getNow,
    onValueChange,
    isControlled,
    committedValue: commit.state.committedValue,
    displayValue: commit.state.value,
    resetValue: commit.state.resetValue,
    canClear: commit.state.canClear,
    canReset: commit.state.canReset,
    canCommit: commit.state.canCommit,
    isDirty: commit.state.isDirty,
    mode: commit.state.mode,
    closeOnSelect,
    setOpenImperative,
  })

  useIsomorphicLayoutEffect(() => {
    const latest = latestRef.current
    latest.disabled = disabled
    latest.readOnly = readOnly
    latest.required = required
    latest.grid = grid
    latest.getNow = getNow
    latest.onValueChange = onValueChange
    latest.isControlled = isControlled
    latest.committedValue = commit.state.committedValue
    latest.displayValue = commit.state.value
    latest.resetValue = commit.state.resetValue
    latest.canClear = commit.state.canClear
    latest.canReset = commit.state.canReset
    latest.canCommit = commit.state.canCommit
    latest.isDirty = commit.state.isDirty
    latest.mode = commit.state.mode
    latest.closeOnSelect = closeOnSelect
    latest.setOpenImperative = setOpenImperative
  })

  useIsomorphicLayoutEffect(() => {
    bindFlushOnOpen(shell.actions.flushPendingInputs)
    bindResetColumnGoal(resetColumnGoal)
  }, [
    bindFlushOnOpen,
    bindResetColumnGoal,
    resetColumnGoal,
    shell.actions.flushPendingInputs,
  ])

  const select = useCallback(
    (next: TimeValue, options?: TimePickerSelectOptions) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return
      }
      if (options?.preserveColumnGoal !== true) {
        columnGoalRef.current = null
      }
      shell.actions.discardPendingInputs()
      const changed = !Object.is(next, latest.displayValue)
      commit.actions.select(next, {
        close: options?.close ?? false,
      })
      if (changed && options?.suppressAnnouncement !== true) {
        shell.actions.announceValue(next)
      }
    },
    [commit.actions, shell.actions],
  )

  const commitExternalValue = useCallback(
    (next: TimeValue) => {
      const latest = latestRef.current
      if (latest.disabled || latest.readOnly) {
        return
      }
      if (next === null && latest.required) {
        return
      }
      if (next !== null && parseTimeValue(next) === null) {
        return
      }
      columnGoalRef.current = null
      const changed = !Object.is(next, latest.committedValue)
      shell.actions.setCommittedValue(next)
      if (changed) {
        latest.onValueChange?.(next)
        shell.actions.announceValue(next)
      }
    },
    [shell.actions],
  )

  const setValue = useCallback(
    (next: TimeValue) => {
      commitExternalValue(next)
    },
    [commitExternalValue],
  )

  const now = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    const rawParts = readCurrentWallTimeParts(latest.getNow)
    const truncated = truncateTimeParts(rawParts, latest.grid.granularity)
    const snapped = nearestEnabledTime(latest.grid, truncated)
    if (snapped === null) {
      return
    }
    const formatted = formatTimeValue(snapped, latest.grid.granularity)
    select(formatted, { close: false })
  }, [select])

  const clear = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    columnGoalRef.current = null
    const willClear = latest.canClear
    commit.actions.clear()
    if (willClear) {
      shell.actions.announceValue(null)
    }
  }, [commit.actions, shell.actions])

  const reset = useCallback(() => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return
    }
    columnGoalRef.current = null
    const willReset = latest.canReset
    const target = latest.resetValue
    commit.actions.reset()
    if (willReset) {
      shell.actions.announceValue(target)
    }
  }, [commit.actions, shell.actions])

  const commitAction = useCallback((): boolean => {
    const latest = latestRef.current
    if (latest.disabled || latest.readOnly) {
      return false
    }
    return commit.actions.commit((committedValue) => {
      columnGoalRef.current = null
      shell.actions.announceValue(committedValue)
    })
  }, [commit.actions, shell.actions])

  const discard = useCallback(() => {
    columnGoalRef.current = null
    commit.actions.discard()
  }, [commit.actions])

  const cancel = useCallback(() => {
    columnGoalRef.current = null
    commit.actions.cancel()
  }, [commit.actions])

  const setOpen = useCallback((nextOpen: boolean) => {
    latestRef.current.setOpenImperative(nextOpen)
  }, [])

  const formController = usePickerFormField<TimeValue>({
    form,
    isControlled,
    defaultValue,
    emptyValue: null,
    fallbackElementRef: focusTargetRef,
    resetCommittedValue: shell.actions.setCommittedValue,
    discardPendingInputs: shell.actions.discardPendingInputs,
    onFormReset: ({ isControlled: controlled, initialDefaultValue }) => {
      const latest = latestRef.current
      columnGoalRef.current = null
      if (controlled) {
        commit.actions.discard()
        syncProxyDomValue(latest.committedValue ?? "")
        return
      }
      syncProxyDomValue(initialDefaultValue ?? "")
    },
  })

  const mergedProxyRef = useMergedRefs(proxyInputRef, inputRef)

  const configValue = useMemo<TimePickerConfigContextValue>(
    () => ({
      id,
      granularity,
      hourCycle,
      intlHourCycle,
      periodPosition,
      locale,
      localeCode,
      labels,
      grid,
      firstEnabled,
      surface: shell.state.surface,
      edge: shell.state.edge,
      disabled,
      readOnly,
      required,
      ariaInvalid,
      closeOnSelect,
      format,
      formatSegment,
      getNow,
      onInvalidInput,
      scrollBodyAdapter,
      triggerAdapter,
      componentName,
      hasLiveRegion: shell.meta.hasLiveRegion,
    }),
    [
      ariaInvalid,
      closeOnSelect,
      componentName,
      disabled,
      firstEnabled,
      format,
      formatSegment,
      getNow,
      granularity,
      grid,
      hourCycle,
      id,
      intlHourCycle,
      labels,
      locale,
      localeCode,
      onInvalidInput,
      periodPosition,
      readOnly,
      required,
      scrollBodyAdapter,
      shell.meta.hasLiveRegion,
      shell.state.edge,
      shell.state.surface,
      triggerAdapter,
    ],
  )

  const actionsValue = useMemo<TimePickerActionsContextValue>(
    () => ({
      select,
      setValue,
      commitExternalValue,
      now,
      clear,
      reset,
      commit: commitAction,
      discard,
      cancel,
      setOpen,
      requestClose: shell.actions.requestClose,
      announceValue: shell.actions.announceValue,
      announceText: shell.actions.announceText,
      getColumnGoal,
      setColumnGoal,
      resetColumnGoal,
      registerPendingInput: shell.actions.registerPendingInput,
      flushPendingInputs: shell.actions.flushPendingInputs,
      discardPendingInputs: shell.actions.discardPendingInputs,
      registerFocusTarget,
      syncProxyDomValue,
    }),
    [
      cancel,
      clear,
      commitAction,
      commitExternalValue,
      discard,
      getColumnGoal,
      now,
      registerFocusTarget,
      reset,
      resetColumnGoal,
      select,
      setColumnGoal,
      setOpen,
      setValue,
      shell.actions.announceText,
      shell.actions.announceValue,
      shell.actions.discardPendingInputs,
      shell.actions.flushPendingInputs,
      shell.actions.registerPendingInput,
      shell.actions.requestClose,
      syncProxyDomValue,
    ],
  )

  const committedParts = useMemo(
    () => parseTimeValue(commit.state.committedValue),
    [commit.state.committedValue],
  )

  const committedValue = useMemo<TimePickerCommittedContextValue>(
    () => ({
      committedValue: commit.state.committedValue,
      committedParts,
      open: shell.state.open,
    }),
    [commit.state.committedValue, committedParts, shell.state.open],
  )

  const displayParts = useMemo(
    () => parseTimeValue(commit.state.value),
    [commit.state.value],
  )

  const displayValue = useMemo<TimePickerDisplayContextValue>(
    () => ({
      displayValue: commit.state.value,
      displayParts,
      isDirty: commit.state.isDirty,
      isEmpty: commit.state.isEmpty,
      mode: commit.state.mode,
      canCommit: commit.state.canCommit,
      canClear: commit.state.canClear,
      canReset: commit.state.canReset,
    }),
    [
      commit.state.canClear,
      commit.state.canCommit,
      commit.state.canReset,
      commit.state.isDirty,
      commit.state.isEmpty,
      commit.state.mode,
      commit.state.value,
      displayParts,
    ],
  )

  return (
    <TimePickerConfigContext value={configValue}>
      <TimePickerActionsContext value={actionsValue}>
        <TimePickerCommittedContext value={committedValue}>
          <TimePickerDisplayContext value={displayValue}>
            <TimePickerContainerContext value="external">
              {children}
              <PickerFormField
                controller={formController}
                name={name}
                form={form}
                value={commit.state.committedValue ?? ""}
                disabled={disabled}
                readOnly={readOnly}
                required={required}
                inputRef={mergedProxyRef}
                focusTargetRef={focusTargetRef}
                dataSlot="time-picker-field"
              />
            </TimePickerContainerContext>
          </TimePickerDisplayContext>
        </TimePickerCommittedContext>
      </TimePickerActionsContext>
    </TimePickerConfigContext>
  )
}

export function TimePickerRootBase<
  TDetails extends SelectionCommitOpenChangeDetails =
    PopoverPrimitive.Root.ChangeEventDetails,
>(props: TimePickerRootBaseProps<TDetails>) {
  const isControlled = props.isControlled ?? Object.hasOwn(props, "value")
  const {
    id,
    value,
    defaultValue = null,
    resetValue,
    onValueChange,
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    onOpenChangeComplete,
    actionsRef,
    modal,
    triggerId,
    defaultTriggerId,
    granularity = "minute",
    hourCycle: hourCycleProp,
    hourStep,
    minuteStep,
    secondStep,
    min,
    max,
    isTimeDisabled,
    locale: localeProp,
    labels: labelsProp,
    format: formatProp,
    commitMode,
    defaultCommitMode = IMMEDIATE_COMMIT_DEFAULTS,
    dismissPolicy = "discard",
    closeOnSelect = true,
    closeOnCommit = true,
    onCancel,
    onDirtyDismissAttempt,
    onInvalidInput,
    getNow,
    getSelectionAnnouncement,
    enableLiveRegion = false,
    name,
    form,
    inputRef,
    disabled = false,
    readOnly = false,
    required = false,
    "aria-invalid": ariaInvalidProp,
    surface = "popover",
    edge,
    renderOverlay,
    shellComponent,
    scrollBodyAdapter = DefaultScrollBodyAdapter,
    triggerAdapter,
    componentName = "TimePicker",
    children,
  } = props

  const ariaInvalid = normalizeAriaInvalid(ariaInvalidProp)
  const flushOnOpenRef = useRef<(() => boolean) | null>(null)
  const resetColumnGoalRef = useRef<(() => void) | null>(null)

  const bindFlushOnOpen = useCallback((fn: () => boolean) => {
    flushOnOpenRef.current = fn
  }, [])

  const bindResetColumnGoal = useCallback((fn: () => void) => {
    resetColumnGoalRef.current = fn
  }, [])

  const openState = useTimeOverlayOpenState<TDetails>({
    open: openProp,
    defaultOpen,
    onOpenChange,
    actionsRef,
    disabled,
    readOnly,
    onBeforeOpen: () => {
      flushOnOpenRef.current?.()
      resetColumnGoalRef.current?.()
    },
    onAfterClose: () => {
      resetColumnGoalRef.current?.()
    },
  })

  const fmt = useTimeLocaleFormatting({
    locale: localeProp,
    hourCycle: hourCycleProp,
    granularity,
    format: formatProp,
  })

  const stabilizedLabels = useStabilizedFlatLabels(
    labelsProp,
    resolveTimePickerLabels,
  )

  const resolvedMinParts = resolveTimeParts(min)
  const resolvedMaxParts = resolveTimeParts(max)
  const minKey =
    resolvedMinParts !== null
      ? formatTimeValue(resolvedMinParts, "second")
      : undefined
  const maxKey =
    resolvedMaxParts !== null
      ? formatTimeValue(resolvedMaxParts, "second")
      : undefined

  const grid = useMemo(
    () =>
      createTimeGrid({
        granularity,
        hourStep,
        minuteStep,
        secondStep,
        min: minKey,
        max: maxKey,
        isTimeDisabled,
      }),
    [
      granularity,
      hourStep,
      isTimeDisabled,
      maxKey,
      minKey,
      minuteStep,
      secondStep,
    ],
  )

  const firstEnabled = useMemo(() => firstEnabledTime(grid), [grid])

  const isDraftValid = useCallback(
    (draft: TimeValue): boolean => {
      if (draft === null || draft === "") {
        return !required
      }
      return parseTimeValue(draft) !== null
    },
    [required],
  )

  const innerTree = (
    <TimePickerBaseInner<TDetails>
      id={id}
      isControlled={isControlled}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      granularity={granularity}
      hourCycle={fmt.hourCycle}
      intlHourCycle={fmt.intlHourCycle}
      periodPosition={fmt.periodPosition}
      locale={fmt.locale}
      localeCode={fmt.localeCode}
      labels={stabilizedLabels}
      grid={grid}
      firstEnabled={firstEnabled}
      disabled={disabled}
      readOnly={readOnly}
      required={required}
      ariaInvalid={ariaInvalid}
      closeOnSelect={closeOnSelect}
      format={fmt.format}
      formatSegment={fmt.formatSegment}
      getNow={getNow}
      onInvalidInput={onInvalidInput}
      scrollBodyAdapter={scrollBodyAdapter}
      triggerAdapter={triggerAdapter}
      componentName={componentName}
      name={name}
      form={form}
      inputRef={inputRef}
      setOpenImperative={openState.setOpenImperative}
      bindFlushOnOpen={bindFlushOnOpen}
      bindResetColumnGoal={bindResetColumnGoal}
    >
      {children}
    </TimePickerBaseInner>
  )

  const shellProps: TimePickerShellRenderProps<TDetails> = {
    id,
    surface,
    edge,
    value,
    defaultValue,
    resetValue,
    isControlled,
    emptyValue: null,
    onValueChange,
    open: openState.open,
    onOpenChange: openState.handleOpenChange,
    onOpenChangeComplete,
    preventOpen: disabled || readOnly,
    onAfterOpenChange: openState.handleAfterOpenChange,
    actionsRef: openState.effectiveActionsRef,
    modal,
    triggerId,
    defaultTriggerId,
    commitMode,
    defaultCommitMode,
    dismissPolicy,
    isEmpty: isTimeEmpty,
    isDraftValid,
    canClear: !required && !disabled && !readOnly,
    closeOnCommit,
    closeOnSelect,
    onCancel,
    onDirtyDismissAttempt,
    getSelectionAnnouncement,
    enableLiveRegion,
    liveRegionDataSlot: "time-picker-live-region",
    renderOverlay,
    children: innerTree,
  }

  if (shellComponent !== undefined) {
    const ShellComponent = shellComponent
    return <ShellComponent {...shellProps} />
  }

  return <PickerShell<TimeValue, TDetails> {...shellProps} />
}
