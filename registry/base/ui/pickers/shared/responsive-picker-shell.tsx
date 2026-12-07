"use client"

import {
  createContext,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "cn"

import {
  PickerContainerScopeProvider,
  PickerShell,
  getPickerShellPartProps,
  usePickerRootIdOwner,
  usePickerShellChrome,
  usePickerShellOpen,
  useRegisterPickerOverlayContent,
  useSyncedBaseUiElementProps,
  type PickerShellOverlayRenderProps,
  type PickerShellProps,
  type PickerShellTriggerProps,
} from "@/components/ui/picker-shell"
import {
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  useTouchSafeInitialFocus,
  type PickerInitialFocusFn,
} from "@/components/ui/responsive-picker-frame"
import {
  ResponsivePopover,
  ResponsivePopoverClose,
  ResponsivePopoverContent,
  ResponsivePopoverDescription,
  ResponsivePopoverHeader,
  ResponsivePopoverTitle,
  ResponsivePopoverTrigger,
  type ResponsivePopoverActions,
  type ResponsivePopoverChangeEventDetails,
  type ResponsivePopoverCloseProps,
  type ResponsivePopoverContentProps,
  type ResponsivePopoverDescriptionProps,
  type ResponsivePopoverDrawerProps,
  type ResponsivePopoverHeaderProps,
  type ResponsivePopoverSheetProps,
  type ResponsivePopoverSurface,
  type ResponsivePopoverTitleProps,
  type ResponsivePopoverTriggerProps,
} from "@/components/ui/responsive-popover"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import { useIsomorphicLayoutEffect, useMergedRefs } from "@/lib/react-utils"
import {
  areResponsiveInputsEqual,
  cloneAndFreezeResponsiveInput,
  getResolvedSurfaceEdge,
  normalizeSurfaceKind,
  type Breakpoint,
  type EdgeDirection,
  type ResponsiveModalProp,
  type ResponsiveOverlayInput,
} from "@/lib/responsive-engine"

export interface ResponsivePickerShellContextValue {
  readonly surface: ResponsivePopoverSurface
  readonly edge: EdgeDirection | undefined
  readonly popupRef: RefObject<HTMLDivElement | null>
  readonly initialFocus: PickerInitialFocusFn
}

const ResponsivePickerShellContext =
  createContext<ResponsivePickerShellContextValue | null>(null)

export function useResponsivePickerShell(): ResponsivePickerShellContextValue {
  const context = use(ResponsivePickerShellContext)
  if (context === null) {
    throw new Error(
      "ResponsivePickerShell parts must be used within a ResponsivePickerShell root.",
    )
  }
  return context
}

export interface ResponsivePickerShellProps<
  TValue,
  TBreakpoint extends string = Breakpoint,
> extends Omit<
  PickerShellProps<TValue, ResponsivePopoverChangeEventDetails>,
  "surface" | "edge" | "modal" | "actionsRef" | "renderOverlay"
> {
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly actionsRef?: RefObject<ResponsivePopoverActions | null> | undefined
  readonly drawerProps?: ResponsivePopoverDrawerProps | undefined
  readonly sheetProps?: ResponsivePopoverSheetProps | undefined
  readonly getInitialFocusTarget?:
    ((popup: HTMLDivElement | null) => HTMLElement | null) | undefined
}

export function useStabilizedResponsiveInput<
  S extends string,
  TBreakpoint extends string = Breakpoint,
>(
  responsive: ResponsiveOverlayInput<S, TBreakpoint> | undefined,
): ResponsiveOverlayInput<S, TBreakpoint> | undefined {
  const [stabilized, setStabilized] = useState<
    ResponsiveOverlayInput<S, TBreakpoint> | undefined
  >(() => cloneAndFreezeResponsiveInput(responsive))

  if (!areResponsiveInputsEqual(stabilized, responsive)) {
    const next = cloneAndFreezeResponsiveInput(responsive)
    setStabilized(next)
    return next
  }

  return stabilized
}

export function areOverlayOptionsEqual<T extends object>(
  a: T | undefined,
  b: T | undefined,
): boolean {
  if (a === undefined && b === undefined) {
    return true
  }
  if (a === undefined || b === undefined) {
    return false
  }
  if (a === b && Object.isFrozen(b)) {
    return true
  }
  const keysA = Object.keys(a)
  const keysB = Object.keys(b)
  if (keysA.length !== keysB.length) {
    return false
  }
  const recA = a as Record<string, unknown>
  const recB = b as Record<string, unknown>
  for (let i = 0; i < keysA.length; i += 1) {
    const key = keysA[i]!
    if (key !== keysB[i]) {
      return false
    }
    const valA = recA[key]
    const valB = recB[key]
    if (Object.is(valA, valB)) {
      continue
    }
    if (Array.isArray(valA) && Array.isArray(valB)) {
      if (valA.length !== valB.length) {
        return false
      }
      for (let j = 0; j < valA.length; j += 1) {
        if (!Object.is(valA[j], valB[j])) {
          return false
        }
      }
      continue
    }
    return false
  }
  return true
}

function cloneAndFreezeOverlayOptions<T extends object>(
  options: T | undefined,
): T | undefined {
  if (options === undefined) {
    return undefined
  }
  const copy: Record<string, unknown> = {}
  for (const key of Object.keys(options)) {
    const value = (options as Record<string, unknown>)[key]
    copy[key] = Array.isArray(value) ? Object.freeze([...value]) : value
  }
  return Object.freeze(copy) as T
}

export function useStabilizedOverlayOptions<T extends object>(
  options: T | undefined,
): T | undefined {
  const [stabilized, setStabilized] = useState<T | undefined>(() =>
    cloneAndFreezeOverlayOptions(options),
  )

  if (!areOverlayOptionsEqual(stabilized, options)) {
    const next = cloneAndFreezeOverlayOptions(options)
    setStabilized(next)
    return next
  }

  return stabilized
}

export function ResponsivePickerShell<
  TValue,
  TBreakpoint extends string = Breakpoint,
>({
  responsive: responsiveProp,
  modal,
  actionsRef,
  triggerId,
  defaultTriggerId,
  drawerProps: drawerPropsProp,
  sheetProps: sheetPropsProp,
  getInitialFocusTarget,
  children,
  ...shellProps
}: ResponsivePickerShellProps<TValue, TBreakpoint>) {
  const responsive = useStabilizedResponsiveInput(responsiveProp)
  const drawerProps = useStabilizedOverlayOptions(drawerPropsProp)
  const sheetProps = useStabilizedOverlayOptions(sheetPropsProp)
  const resolved = useResponsiveSurface(responsive, "popover")
  const surface: ResponsivePopoverSurface = resolved.surface
  const edge: EdgeDirection | undefined = getResolvedSurfaceEdge(resolved)

  const popupRef = useRef<HTMLDivElement | null>(null)
  const internalActionsRef = useRef<ResponsivePopoverActions | null>(null)
  const effectiveActionsRef = actionsRef ?? internalActionsRef
  const getInitialFocusTargetRef = useRef(getInitialFocusTarget)

  useIsomorphicLayoutEffect(() => {
    getInitialFocusTargetRef.current = getInitialFocusTarget
  }, [getInitialFocusTarget])

  const resolveInitialFocusTarget = useCallback((): HTMLElement | null => {
    const getter = getInitialFocusTargetRef.current
    if (getter === undefined) {
      return null
    }
    return getter(popupRef.current)
  }, [])

  const initialFocus = useTouchSafeInitialFocus(
    resolveInitialFocusTarget,
    popupRef,
  )

  const responsiveContextValue = useMemo<ResponsivePickerShellContextValue>(
    () => ({
      surface,
      edge,
      popupRef,
      initialFocus,
    }),
    [edge, initialFocus, surface],
  )

  const renderOverlay = useCallback(
    ({
      open,
      onOpenChange,
      onOpenChangeComplete,
      children: overlayChildren,
    }: PickerShellOverlayRenderProps<ResponsivePopoverChangeEventDetails>): ReactNode => (
      <ResponsivePopover
        responsive={responsive}
        open={open}
        onOpenChange={onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={effectiveActionsRef}
        modal={modal}
        triggerId={triggerId}
        defaultTriggerId={defaultTriggerId}
        drawerProps={drawerProps}
        sheetProps={sheetProps}
      >
        {overlayChildren}
      </ResponsivePopover>
    ),
    [
      defaultTriggerId,
      drawerProps,
      effectiveActionsRef,
      modal,
      responsive,
      sheetProps,
      triggerId,
    ],
  )

  return (
    <ResponsivePickerShellContext value={responsiveContextValue}>
      <PickerShell<TValue, ResponsivePopoverChangeEventDetails>
        {...shellProps}
        surface={surface}
        edge={edge}
        actionsRef={effectiveActionsRef}
        renderOverlay={renderOverlay}
      >
        {children}
      </PickerShell>
    </ResponsivePickerShellContext>
  )
}

export function getTimeViewFocusSelectors(
  slotPrefix: string,
  includeInput = true,
): readonly string[] {
  const selectors = [
    `[data-slot="${slotPrefix}-column-list"] [role="option"][tabindex="0"]`,
    `[data-slot="${slotPrefix}-list"] [role="option"][tabindex="0"]`,
    `[data-slot="${slotPrefix}-slots"] [data-slot="${slotPrefix}-slot"][tabindex="0"]`,
    `[data-slot="${slotPrefix}-column-list"][tabindex="0"]`,
    `[data-slot="${slotPrefix}-list"][tabindex="0"]`,
  ]
  if (includeInput) {
    selectors.unshift(`[data-slot="${slotPrefix}-input"] input:not(:disabled)`)
  }
  return selectors
}

export function createTimeViewInitialFocusTarget(
  slotPrefix: string,
  options?: {
    readonly includeInput?: boolean | undefined
    readonly resolveInTabs?:
      | ((container: ParentNode, selector?: string) => HTMLElement | null)
      | undefined
  },
): (popup: HTMLDivElement | null) => HTMLElement | null {
  const combinedSelector = getTimeViewFocusSelectors(
    slotPrefix,
    options?.includeInput ?? true,
  ).join(", ")
  const resolveInTabs = options?.resolveInTabs

  return (popup) => {
    if (popup === null) {
      return null
    }
    if (resolveInTabs !== undefined) {
      return (
        resolveInTabs(popup, combinedSelector) ??
        resolveInTabs(popup) ??
        popup.querySelector<HTMLElement>(combinedSelector)
      )
    }
    return popup.querySelector<HTMLElement>(combinedSelector)
  }
}

export interface ResponsivePickerShellAdapterConfig {
  readonly responsive?: ResponsiveOverlayInput<"popover", string> | undefined
  readonly modal?: ResponsiveModalProp<ResponsivePopoverSurface> | undefined
  readonly drawerProps?: ResponsivePopoverDrawerProps | undefined
  readonly sheetProps?: ResponsivePopoverSheetProps | undefined
  readonly getInitialFocusTarget?:
    ((popup: HTMLDivElement | null) => HTMLElement | null) | undefined
  readonly trackTriggerId?: boolean | undefined
}

const ResponsivePickerShellAdapterContext =
  createContext<ResponsivePickerShellAdapterConfig>({})

export function ResponsivePickerShellAdapterProvider<
  TBreakpoint extends string = Breakpoint,
>({
  responsive: responsiveProp,
  modal,
  drawerProps: drawerPropsProp,
  sheetProps: sheetPropsProp,
  getInitialFocusTarget,
  trackTriggerId,
  children,
}: Omit<ResponsivePickerShellAdapterConfig, "responsive"> & {
  readonly responsive?:
    ResponsiveOverlayInput<"popover", TBreakpoint> | undefined
  readonly children: ReactNode
}) {
  const responsive = useStabilizedResponsiveInput(responsiveProp)
  const drawerProps = useStabilizedOverlayOptions(drawerPropsProp)
  const sheetProps = useStabilizedOverlayOptions(sheetPropsProp)
  const config = useMemo<ResponsivePickerShellAdapterConfig>(
    () => ({
      responsive: responsive as
        ResponsiveOverlayInput<"popover", string> | undefined,
      modal,
      drawerProps,
      sheetProps,
      getInitialFocusTarget,
      trackTriggerId,
    }),
    [
      drawerProps,
      getInitialFocusTarget,
      modal,
      responsive,
      sheetProps,
      trackTriggerId,
    ],
  )

  return (
    <ResponsivePickerShellAdapterContext value={config}>
      {children}
    </ResponsivePickerShellAdapterContext>
  )
}

export function ResponsivePickerShellAdapter<TValue>({
  surface: _surface,
  edge: _edge,
  modal: _modal,
  renderOverlay: _renderOverlay,
  actionsRef,
  triggerId: triggerIdProp,
  defaultTriggerId,
  onOpenChange,
  children,
  ...shellRest
}: PickerShellProps<TValue, ResponsivePopoverChangeEventDetails>) {
  const {
    responsive,
    modal,
    drawerProps,
    sheetProps,
    getInitialFocusTarget,
    trackTriggerId = false,
  } = use(ResponsivePickerShellAdapterContext)
  const [trackedTriggerId, setTrackedTriggerId] = useState<string | null>(
    defaultTriggerId ?? null,
  )

  const handleOpenChange = useCallback(
    (nextOpen: boolean, details: ResponsivePopoverChangeEventDetails) => {
      onOpenChange?.(nextOpen, details)
      if (
        trackTriggerId &&
        nextOpen &&
        !details.isCanceled &&
        triggerIdProp === undefined
      ) {
        const trigger = (
          details as unknown as { readonly trigger?: { readonly id?: string } }
        ).trigger
        if (typeof trigger?.id === "string" && trigger.id.length > 0) {
          setTrackedTriggerId(trigger.id)
        }
      }
    },
    [onOpenChange, trackTriggerId, triggerIdProp],
  )

  const effectiveTriggerId = trackTriggerId
    ? triggerIdProp !== undefined
      ? triggerIdProp
      : trackedTriggerId
    : triggerIdProp

  return (
    <ResponsivePickerShell<TValue, string>
      {...shellRest}
      responsive={responsive}
      modal={modal}
      actionsRef={actionsRef}
      triggerId={effectiveTriggerId}
      defaultTriggerId={defaultTriggerId}
      onOpenChange={trackTriggerId ? handleOpenChange : onOpenChange}
      drawerProps={drawerProps}
      sheetProps={sheetProps}
      getInitialFocusTarget={getInitialFocusTarget}
    >
      {children}
    </ResponsivePickerShell>
  )
}

export function ResponsivePickerTriggerAdapter({
  handle: _handle,
  ...props
}: PickerShellTriggerProps) {
  return <ResponsivePickerShellTrigger {...props} />
}

export type ResponsivePickerShellTriggerProps = ResponsivePopoverTriggerProps

export function ResponsivePickerShellTrigger({
  id: idProp,
  ...props
}: ResponsivePickerShellTriggerProps) {
  const resolvedId = usePickerRootIdOwner("trigger", idProp)

  return (
    <ResponsivePopoverTrigger
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      {...props}
    />
  )
}

export interface ResponsivePickerShellContentProps extends ResponsivePopoverContentProps {
  readonly frameClassName?: string | undefined
}

export function ResponsivePickerShellContent({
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
}: ResponsivePickerShellContentProps) {
  const { family } = usePickerShellChrome()
  const isOpen = usePickerShellOpen()
  const {
    surface,
    edge,
    popupRef,
    initialFocus: defaultInitialFocus,
  } = useResponsivePickerShell()
  const pickerSurface = normalizeSurfaceKind(surface)
  const mergedPopupRef = useMergedRefs(popupRef, ref)

  useRegisterPickerOverlayContent()

  return (
    <ResponsivePopoverContent
      ref={mergedPopupRef}
      {...getPickerShellPartProps(family, "content")}
      align={align}
      sideOffset={sideOffset}
      initialFocus={initialFocus ?? defaultInitialFocus}
      finalFocus={finalFocus}
      className={cn(surface === "popover" ? "w-auto p-0" : "p-0", className)}
      innerClassName={innerClassName}
      {...props}
    >
      <ResponsivePickerFrame
        surface={pickerSurface}
        edge={edge}
        className={cn(
          "data-[surface=native]:has-[>[data-presets-layout=side]]:grid data-[surface=native]:has-[>[data-presets-layout=side]]:grid-cols-[auto_1fr]",
          frameClassName,
        )}
      >
        <PickerContainerScopeProvider container="overlay" isVisible={isOpen}>
          {children}
        </PickerContainerScopeProvider>
      </ResponsivePickerFrame>
    </ResponsivePopoverContent>
  )
}

export interface ResponsivePickerShellHeaderProps extends ResponsivePopoverHeaderProps {
  readonly dataSlot?: string | undefined
  readonly wrapperClassName?: string | undefined
}

export function ResponsivePickerShellHeader({
  dataSlot,
  wrapperClassName,
  className,
  ...props
}: ResponsivePickerShellHeaderProps) {
  const { family } = usePickerShellChrome()
  const { surface } = useResponsivePickerShell()
  const resolvedDataSlot =
    dataSlot ??
    (family !== undefined ? `${family.slotPrefix}-header` : "picker-header")

  return (
    <ResponsivePickerHeader
      data-slot={resolvedDataSlot}
      className={cn("col-span-full", wrapperClassName)}
    >
      <ResponsivePopoverHeader
        {...getPickerShellPartProps(family, "header")}
        className={cn(
          surface === "popover" && "border-b border-border px-3 py-2.5",
          className,
        )}
        {...props}
      />
    </ResponsivePickerHeader>
  )
}

export type ResponsivePickerShellTitleProps = ResponsivePopoverTitleProps

export function ResponsivePickerShellTitle(
  props: ResponsivePickerShellTitleProps,
) {
  const { family } = usePickerShellChrome()
  return (
    <ResponsivePopoverTitle
      {...getPickerShellPartProps(family, "title")}
      {...props}
    />
  )
}

export type ResponsivePickerShellDescriptionProps =
  ResponsivePopoverDescriptionProps

export function ResponsivePickerShellDescription({
  id,
  render,
  ref,
  ...props
}: ResponsivePickerShellDescriptionProps) {
  const { family } = usePickerShellChrome()
  const {
    resolvedId,
    render: effectiveRender,
    ref: mergedRef,
  } = useSyncedBaseUiElementProps<
    HTMLParagraphElement,
    ResponsivePickerShellDescriptionProps["render"]
  >({
    render,
    id,
    ref,
  })

  return (
    <ResponsivePopoverDescription
      {...getPickerShellPartProps(family, "description")}
      ref={mergedRef}
      {...(resolvedId !== undefined ? { id: resolvedId } : {})}
      render={effectiveRender}
      {...props}
    />
  )
}

export type ResponsivePickerShellCloseProps = ResponsivePopoverCloseProps

export function ResponsivePickerShellClose(
  props: ResponsivePickerShellCloseProps,
) {
  const { family } = usePickerShellChrome()
  return (
    <ResponsivePopoverClose
      {...getPickerShellPartProps(family, "close")}
      {...props}
    />
  )
}
