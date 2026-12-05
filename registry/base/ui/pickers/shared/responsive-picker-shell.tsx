"use client"

import {
  cloneElement,
  createContext,
  isValidElement,
  use,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react"
import { cn } from "cn"

import {
  PickerContainerScopeProvider,
  PickerShell,
  usePickerRootIdOwner,
  usePickerShellChrome,
  useRegisterPickerOverlayContent,
  type PickerShellOverlayRenderProps,
  type PickerShellProps,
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
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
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

export function ResponsivePickerShell<
  TValue,
  TBreakpoint extends string = Breakpoint,
>({
  responsive: responsiveProp,
  modal,
  actionsRef,
  triggerId,
  defaultTriggerId,
  drawerProps,
  sheetProps,
  getInitialFocusTarget,
  children,
  ...shellProps
}: ResponsivePickerShellProps<TValue, TBreakpoint>) {
  const responsive = useStabilizedResponsiveInput(responsiveProp)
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
  const { state } = usePickerShellChrome()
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
        <PickerContainerScopeProvider
          container="overlay"
          isVisible={state.open}
        >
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
  dataSlot = "picker-header",
  wrapperClassName,
  className,
  ...props
}: ResponsivePickerShellHeaderProps) {
  const { surface } = useResponsivePickerShell()

  return (
    <ResponsivePickerHeader
      data-slot={dataSlot}
      className={cn("col-span-full", wrapperClassName)}
    >
      <ResponsivePopoverHeader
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
  return <ResponsivePopoverTitle {...props} />
}

export type ResponsivePickerShellDescriptionProps =
  ResponsivePopoverDescriptionProps

export function ResponsivePickerShellDescription({
  id,
  render,
  ref,
  ...props
}: ResponsivePickerShellDescriptionProps) {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLParagraphElement>({
    render,
    id,
    ref,
  })

  let effectiveRender = render
  if (syncedId !== fallbackId) {
    if (typeof render === "function") {
      effectiveRender = ((
        renderProps: Record<string, unknown>,
        state: unknown,
      ) =>
        (render as (p: Record<string, unknown>, s: unknown) => ReactNode)(
          { ...renderProps, id: fallbackId },
          state,
        )) as typeof render
    } else if (isValidElement(render)) {
      effectiveRender = cloneElement(
        render as ReactElement<{ readonly id?: string | undefined }>,
        { id: fallbackId },
      ) as typeof render
    }
  }

  const resolvedId = render === undefined ? id : syncedId

  return (
    <ResponsivePopoverDescription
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
  return <ResponsivePopoverClose {...props} />
}
