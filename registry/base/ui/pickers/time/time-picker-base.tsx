"use client"

export {
  TimePickerActionsContext,
  TimePickerCommittedContext,
  TimePickerConfigContext,
  TimePickerContainerContext,
  TimePickerDisplayContext,
  TimePickerRootBase,
  isEditableEventTarget,
  readCurrentWallTimeParts,
  shouldIgnorePickerKeyEvent,
  useTimePicker,
  useTimePickerActions,
  useTimePickerCommitted,
  useTimePickerConfig,
  useTimePickerContainer,
  useTimePickerDisplay,
  type TimePickerActionsContextValue,
  type TimePickerActionsHandle,
  type TimePickerCommittedContextValue,
  type TimePickerConfigContextValue,
  type TimePickerDisplayContextValue,
  type TimePickerExternalEnterDetails,
  type TimePickerFormatFn,
  type TimePickerHookActions,
  type TimePickerHookMeta,
  type TimePickerHookState,
  type TimePickerRootBaseProps,
  type TimePickerScrollBodyAdapter,
  type TimePickerScrollBodyProps,
  type TimePickerSegmentFormatFn,
  type TimePickerSelectOptions,
  type TimePickerShellRenderProps,
  type TimePickerTriggerAdapter,
  type UseTimePickerResult,
} from "@/components/ui/time-picker-base-core"

export {
  TimePickerColumnBase,
  TimePickerColumnsBase,
  TimePickerInputBase,
  type TimePickerColumnBaseProps,
  type TimePickerColumnsBaseProps,
  type TimePickerInputBaseProps,
} from "@/components/ui/time-picker-base-views"

export {
  DEFAULT_TIME_VIEW_MAX_ITEMS,
  TimePickerListBase,
  TimePickerSlotBase,
  TimePickerSlotsBase,
  type TimeListDisabledBehavior,
  type TimePickerListBaseProps,
  type TimePickerSlotBaseProps,
  type TimePickerSlotsBaseProps,
  type TimeSlotDescriptor,
  type TimeSlotDisabledBehavior,
  type TimeSlotRangeDecoration,
} from "@/components/ui/time-picker-base-items"

import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  PickerApply,
  PickerCancel,
  PickerClear,
  PickerFooter,
  PickerPreset,
  PickerPresets,
  PickerReset,
  PickerShellClose,
  PickerShellContent,
  PickerShellDescription,
  PickerShellHeader,
  PickerShellPanel,
  PickerShellTitle,
  PickerShellTrigger,
  PickerValue,
  type PickerActionProps,
  type PickerFooterProps,
  type PickerPresetProps,
  type PickerPresetsProps,
  type PickerShellCloseProps,
  type PickerShellContentProps,
  type PickerShellDescriptionProps,
  type PickerShellHeaderProps,
  type PickerShellPanelProps,
  type PickerShellTitleProps,
  type PickerShellTriggerProps,
  type PickerValueProps,
} from "@/components/ui/picker-shell"
import {
  TimePickerContainerContext,
  readCurrentWallTimeParts,
  useTimePickerActions,
  useTimePickerCommitted,
  useTimePickerConfig,
  useTimePickerDisplay,
  type TimePickerActionsHandle,
  type TimePickerFormatFn,
  type TimePickerSegmentFormatFn,
} from "@/components/ui/time-picker-base-core"
import type { SelectionCommitOpenChangeDetails } from "@/components/ui/selection-commit"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import { normalizeSurfaceKind } from "@/lib/responsive-engine"
import {
  formatDisplayTime,
  formatTimeSegment,
  formatTimeValue,
  isTimeEnabled,
  normalizeTimeLocaleCode,
  parseTimeValue,
  resolveLocaleTimeFormat,
  resolveTimeParts,
  type TimeGranularity,
  type TimeGrid,
  type TimeHourCycle,
  type TimeIntlHourCycle,
  type TimeLocale,
  type TimeParts,
  type TimePeriod,
  type TimePeriodPosition,
  type TimeValue,
} from "@/lib/time-grid"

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

const DEFAULT_TRIGGER_RENDER = <Button variant="outline" />

function hasTimeValue(value: TimeValue): value is string {
  return typeof value === "string" && value.length > 0
}

export type TimePickerTriggerBaseProps = PickerShellTriggerProps

export function TimePickerTriggerBase({
  render,
  nativeButton,
  disabled: disabledProp,
  "aria-invalid": ariaInvalidProp,
  "aria-required": ariaRequiredProp,
  className,
  ref,
  ...props
}: TimePickerTriggerBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const TriggerComponent = config.triggerAdapter ?? PickerShellTrigger

  const registerTriggerRef = useCallback(
    (node: HTMLElement | null) => actions.registerFocusTarget("trigger", node),
    [actions],
  )
  const mergedRef = useMergedRefs(registerTriggerRef, ref)

  const resolvedDisabled = disabledProp ?? config.disabled
  const resolvedAriaInvalid =
    ariaInvalidProp ?? (config.ariaInvalid ? true : undefined)
  const resolvedAriaRequired =
    ariaRequiredProp ?? (config.required ? true : undefined)
  const isInvalid =
    resolvedAriaInvalid === true || resolvedAriaInvalid === "true"

  return (
    <TriggerComponent
      ref={mergedRef}
      data-time-picker-part="trigger"
      data-readonly={config.readOnly ? "" : undefined}
      data-invalid={isInvalid ? "" : undefined}
      disabled={resolvedDisabled}
      aria-invalid={resolvedAriaInvalid}
      aria-required={resolvedAriaRequired}
      render={render ?? DEFAULT_TRIGGER_RENDER}
      nativeButton={
        nativeButton !== undefined
          ? nativeButton
          : render === undefined
            ? true
            : undefined
      }
      className={cn("justify-between font-normal tabular-nums", className)}
      {...props}
    />
  )
}

export type TimePickerValueBaseProps = Omit<
  PickerValueProps<TimeValue, string>,
  "dataSlot" | "value" | "open" | "hasValue" | "defaultFormat"
>

export function TimePickerValueBase({
  className,
  ...props
}: TimePickerValueBaseProps) {
  const config = useTimePickerConfig()
  const { committedValue, open } = useTimePickerCommitted()

  return (
    <PickerValue<TimeValue, string>
      dataSlot="time-picker-value"
      value={committedValue}
      open={open}
      hasValue={hasTimeValue}
      defaultFormat={config.format}
      className={cn("tabular-nums", className)}
      {...props}
    />
  )
}

export type TimePickerContentBaseProps = PickerShellContentProps

export function TimePickerContentBase({
  className,
  children,
  ...props
}: TimePickerContentBaseProps) {
  const config = useTimePickerConfig()

  return (
    <PickerShellContent
      data-time-picker-part="content"
      data-surface={config.surface}
      className={cn(
        "w-auto p-0 has-[>[data-presets-layout=side]]:grid has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
        className,
      )}
      {...props}
    >
      <TimePickerContainerContext value="overlay">
        {children}
      </TimePickerContainerContext>
    </PickerShellContent>
  )
}

export type TimePickerPanelBaseProps = Omit<PickerShellPanelProps, "dataSlot">

export function TimePickerPanelBase({
  className,
  children,
  ref,
  ...props
}: TimePickerPanelBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()

  const registerPanelRef = useCallback(
    (node: HTMLDivElement | null) => actions.registerFocusTarget("panel", node),
    [actions],
  )
  const mergedRef = useMergedRefs(registerPanelRef, ref)

  return (
    <PickerShellPanel
      ref={mergedRef}
      dataSlot="time-picker-panel"
      data-readonly={config.readOnly ? "" : undefined}
      data-disabled={config.disabled ? "" : undefined}
      data-invalid={config.ariaInvalid ? "" : undefined}
      className={cn(
        "has-[>[data-presets-layout=side]]:grid has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
        className,
      )}
      {...props}
    >
      <TimePickerContainerContext value="inline">
        {children}
      </TimePickerContainerContext>
    </PickerShellPanel>
  )
}

export type TimePickerHeaderBaseProps = Omit<PickerShellHeaderProps, "dataSlot">

export function TimePickerHeaderBase({
  className,
  ...props
}: TimePickerHeaderBaseProps) {
  return (
    <PickerShellHeader
      dataSlot="time-picker-header"
      data-time-picker-part="header"
      className={cn("col-span-full", className)}
      {...props}
    />
  )
}

export type TimePickerTitleBaseProps = Omit<PickerShellTitleProps, "dataSlot">

export function TimePickerTitleBase(props: TimePickerTitleBaseProps) {
  return (
    <PickerShellTitle
      dataSlot="time-picker-title"
      data-time-picker-part="title"
      {...props}
    />
  )
}

export type TimePickerDescriptionBaseProps = Omit<
  PickerShellDescriptionProps,
  "dataSlot"
>

export function TimePickerDescriptionBase(
  props: TimePickerDescriptionBaseProps,
) {
  return (
    <PickerShellDescription
      dataSlot="time-picker-description"
      data-time-picker-part="description"
      {...props}
    />
  )
}

export type TimePickerCloseBaseProps = PickerShellCloseProps

export function TimePickerCloseBase(props: TimePickerCloseBaseProps) {
  return <PickerShellClose data-time-picker-part="close" {...props} />
}

export type TimePickerPresetsBaseProps = Omit<PickerPresetsProps, "dataSlot">

export function TimePickerPresetsBase(props: TimePickerPresetsBaseProps) {
  return <PickerPresets dataSlot="time-picker-presets" {...props} />
}

export interface TimePickerPresetResolveContext {
  readonly now: () => TimeParts
  readonly grid: TimeGrid
}

export interface TimePickerPresetBaseProps extends Omit<
  PickerPresetProps<TimeValue>,
  "dataSlot" | "value" | "resolveOnSelect" | "isActive" | "onSelectPreset"
> {
  readonly value?: TimeValue | undefined
  readonly resolveOnSelect?:
    ((context: TimePickerPresetResolveContext) => TimeValue) | undefined
}

export function TimePickerPresetBase({
  value,
  resolveOnSelect,
  disabled: disabledProp,
  children,
  ...props
}: TimePickerPresetBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()

  const normalizedStaticValue = useMemo<TimeValue | undefined>(() => {
    if (resolveOnSelect !== undefined || value === undefined) {
      return undefined
    }
    if (value === null) {
      return null
    }
    const parsed = parseTimeValue(value)
    if (parsed === null) {
      return undefined
    }
    return formatTimeValue(parsed, config.grid.granularity)
  }, [config.grid.granularity, resolveOnSelect, value])

  const isStaticPresetValid = useMemo(() => {
    if (resolveOnSelect !== undefined) {
      return true
    }
    if (value === undefined) {
      return false
    }
    if (value === null) {
      return !config.required
    }
    return isTimeEnabled(config.grid, value)
  }, [config.grid, config.required, resolveOnSelect, value])

  const isActive =
    resolveOnSelect === undefined &&
    normalizedStaticValue !== undefined &&
    display.displayValue === normalizedStaticValue

  const isDisabled =
    disabledProp ?? (config.disabled || config.readOnly || !isStaticPresetValid)

  const handleSelectPreset = useCallback(() => {
    if (config.disabled || config.readOnly) {
      return
    }
    if (resolveOnSelect !== undefined) {
      const resolved = resolveOnSelect({
        now: () => readCurrentWallTimeParts(config.getNow),
        grid: config.grid,
      })
      if (resolved === null) {
        if (!config.required) {
          actions.select(null, { close: config.closeOnSelect })
        }
        return
      }
      if (!isTimeEnabled(config.grid, resolved)) {
        return
      }
      const parsed = parseTimeValue(resolved)
      if (parsed === null) {
        return
      }
      actions.select(formatTimeValue(parsed, config.grid.granularity), {
        close: config.closeOnSelect,
      })
      return
    }
    if (normalizedStaticValue === undefined || !isStaticPresetValid) {
      return
    }
    actions.select(normalizedStaticValue, { close: config.closeOnSelect })
  }, [
    actions,
    config.closeOnSelect,
    config.disabled,
    config.getNow,
    config.grid,
    config.readOnly,
    config.required,
    isStaticPresetValid,
    normalizedStaticValue,
    resolveOnSelect,
  ])

  const defaultLabel: ReactNode =
    children ??
    (normalizedStaticValue != null
      ? config.format(normalizedStaticValue)
      : null)

  return (
    <PickerPreset<TimeValue>
      dataSlot="time-picker-preset"
      value={normalizedStaticValue}
      isActive={isActive}
      disabled={isDisabled}
      onSelectPreset={handleSelectPreset}
      {...props}
    >
      {defaultLabel}
    </PickerPreset>
  )
}

export type TimePickerNowBaseProps = Omit<
  ComponentProps<typeof Button>,
  "className"
> & {
  readonly className?: string | undefined
}

type NowButtonClickEvent = Parameters<
  NonNullable<ComponentProps<typeof Button>["onClick"]>
>[0]

export function TimePickerNowBase({
  variant = "ghost",
  size,
  type = "button",
  disabled: disabledProp,
  onClick,
  className,
  children,
  ...props
}: TimePickerNowBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const isAdapted = normalizeSurfaceKind(config.surface) !== "native"
  const resolvedSize = size ?? (isAdapted ? "default" : "sm")
  const isDisabled =
    disabledProp ??
    (config.disabled || config.readOnly || config.firstEnabled === null)

  const handleClick = (event: NowButtonClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      actions.now()
    }
  }

  return (
    <Button
      data-slot="time-picker-now"
      data-surface={config.surface}
      type={type}
      variant={variant}
      size={resolvedSize}
      disabled={isDisabled}
      onClick={handleClick}
      className={cn(
        "any-pointer-coarse:min-h-11",
        isAdapted && "min-h-11 px-3",
        className,
      )}
      {...props}
    >
      {children ?? config.labels.now}
    </Button>
  )
}

export type TimePickerActionBaseProps = PickerActionProps

type ActionClickEvent = Parameters<NonNullable<PickerActionProps["onClick"]>>[0]

export function TimePickerApplyBase({
  disabled: disabledProp,
  onClick,
  children,
  ...props
}: TimePickerActionBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.commit()
    }
  }

  return (
    <PickerApply
      disabled={
        disabledProp ??
        (config.disabled || config.readOnly || !display.canCommit)
      }
      onClick={handleClick}
      {...props}
    >
      {children ?? config.labels.apply}
    </PickerApply>
  )
}

export function TimePickerClearBase({
  disabled: disabledProp,
  onClick,
  children,
  ...props
}: TimePickerActionBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.clear()
    }
  }

  return (
    <PickerClear
      disabled={
        disabledProp ??
        (config.disabled || config.readOnly || !display.canClear)
      }
      onClick={handleClick}
      {...props}
    >
      {children ?? config.labels.clear}
    </PickerClear>
  )
}

export function TimePickerResetBase({
  disabled: disabledProp,
  onClick,
  children,
  ...props
}: TimePickerActionBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()
  const display = useTimePickerDisplay()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.reset()
    }
  }

  return (
    <PickerReset
      disabled={
        disabledProp ??
        (config.disabled || config.readOnly || !display.canReset)
      }
      onClick={handleClick}
      {...props}
    >
      {children ?? config.labels.reset}
    </PickerReset>
  )
}

export function TimePickerCancelBase({
  onClick,
  children,
  ...props
}: TimePickerActionBaseProps) {
  const config = useTimePickerConfig()
  const actions = useTimePickerActions()

  const handleClick = (event: ActionClickEvent) => {
    onClick?.(event)
    if (!event.defaultPrevented) {
      event.preventDefault()
      actions.cancel()
    }
  }

  return (
    <PickerCancel onClick={handleClick} {...props}>
      {children ?? config.labels.cancel}
    </PickerCancel>
  )
}

const DEFAULT_TIME_PICKER_FOOTER_ACTIONS = (
  <>
    <TimePickerClearBase className="mr-auto" />
    <TimePickerApplyBase />
  </>
)

export type TimePickerFooterBaseProps = PickerFooterProps

export function TimePickerFooterBase({
  children,
  ...props
}: TimePickerFooterBaseProps) {
  return (
    <PickerFooter {...props}>
      {children ?? DEFAULT_TIME_PICKER_FOOTER_ACTIONS}
    </PickerFooter>
  )
}
