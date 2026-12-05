"use client"

import {
  createContext,
  use,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type FocusEvent,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"
import { createPortal } from "react-dom"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"
import {
  ResponsiveAdaptedOverlayClose,
  ResponsiveAdaptedOverlayDescription,
  ResponsiveAdaptedOverlayFooter,
  ResponsiveAdaptedOverlayHeader,
  ResponsiveAdaptedOverlayTitle,
  ResponsiveDrawerContentShell,
  ResponsiveOverlayBody,
  ResponsiveSheetContentShell,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useOptionalResponsiveOverlay,
  useOptionalResponsiveOverlaySurface,
  useSyncedRenderElementId,
  useTitleRegistry,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  getResolvedSurfaceEdge,
  resolveSurfaceEdge,
  type EdgeDirection,
  type OverlayModalMode,
} from "@/lib/responsive-engine"
import {
  ActionSheetDrilldownContext,
  ActionSheetDrilldownProvider,
  ActionSheetDrilldownStableContext,
  isVisuallyHiddenActionSheetChrome,
  renderInOptionalActionSheetSlot,
  useOptionalActionSheetDrilldown,
  useOptionalResponsiveMenu,
  useOptionalResponsiveMenuStable,
  useSlotRegistrationCounter,
  useWarnStandaloneActionSheetChrome,
  type ActionSheetDrilldownContextValue,
  type ActionSheetDrilldownStableValue,
} from "@/components/ui/responsive-action-sheet-core"
import {
  ActionSheetGroupContext,
  ActionSheetList,
  ActionSheetRovingContext,
  type ActionSheetListPortalRuntime,
  type ActionSheetRovingStore,
} from "@/components/ui/responsive-action-sheet-items"

interface ActionSheetSurfaceSlotsContextValue {
  readonly leadingSlot: HTMLDivElement | null
  readonly trailingSlot: HTMLDivElement | null
  readonly showCloseButton: boolean
  readonly registerTitle: (id?: string) => () => void
  readonly registerLeading: () => () => void
  readonly registerTrailing: () => () => void
}

export const ActionSheetSurfaceSlotsContext =
  createContext<ActionSheetSurfaceSlotsContextValue | null>(null)

const ActionSheetInsideHeaderContext = createContext<boolean>(false)
const ActionSheetInsideFooterContext = createContext<boolean>(false)

export interface ActionSheetPopupState {
  readonly open: boolean
  readonly transitionStatus: DrawerPrimitive.Popup.State["transitionStatus"]
}

export interface ActionSheetPortalTarget {
  readonly listElement: HTMLDivElement
  readonly slots: ActionSheetSurfaceSlotsContextValue
  readonly rovingStore: ActionSheetRovingStore
  readonly drilldown: ActionSheetDrilldownContextValue | null
  readonly drilldownStable: ActionSheetDrilldownStableValue | null
  readonly handleListFocus: (event: FocusEvent<HTMLDivElement>) => void
  readonly handleListKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
}

function ActionSheetPortalPublisher({
  listRuntime,
  slots,
  onPortalTargetChange,
}: {
  readonly listRuntime: ActionSheetListPortalRuntime | null
  readonly slots: ActionSheetSurfaceSlotsContextValue
  readonly onPortalTargetChange: (
    target: ActionSheetPortalTarget | null,
  ) => void
}) {
  const drilldown = useOptionalActionSheetDrilldown()
  const drilldownStable = use(ActionSheetDrilldownStableContext)
  const onPortalTargetChangeRef = useRef(onPortalTargetChange)

  useIsomorphicLayoutEffect(() => {
    onPortalTargetChangeRef.current = onPortalTargetChange
  }, [onPortalTargetChange])

  useIsomorphicLayoutEffect(() => {
    if (listRuntime === null) {
      return
    }
    onPortalTargetChangeRef.current({
      listElement: listRuntime.listElement,
      slots,
      rovingStore: listRuntime.rovingStore,
      drilldown,
      drilldownStable,
      handleListFocus: listRuntime.handleFocus,
      handleListKeyDown: listRuntime.handleKeyDown,
    })
  }, [drilldown, drilldownStable, listRuntime, slots])

  useIsomorphicLayoutEffect(() => {
    return () => {
      onPortalTargetChangeRef.current(null)
    }
  }, [])

  return null
}

export function ActionSheetPortalContextProvider({
  target,
  children,
}: {
  readonly target: ActionSheetPortalTarget
  readonly children: ReactNode
}) {
  return (
    <ActionSheetSurfaceSlotsContext value={target.slots}>
      <ActionSheetRovingContext value={target.rovingStore}>
        <ActionSheetDrilldownStableContext value={target.drilldownStable}>
          <ActionSheetDrilldownContext value={target.drilldown}>
            {children}
          </ActionSheetDrilldownContext>
        </ActionSheetDrilldownStableContext>
      </ActionSheetRovingContext>
    </ActionSheetSurfaceSlotsContext>
  )
}

export interface ActionSheetSurfaceContentProps extends Omit<
  ComponentProps<"div">,
  "className" | "style" | "ref"
> {
  readonly ref?: Ref<HTMLDivElement> | undefined
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
  readonly open?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly defaultAriaLabel?: string | undefined
  readonly loopFocus?: boolean | undefined
  readonly componentName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly bodyDataSlot?: string | undefined
  readonly initialFocus?: DrawerPrimitive.Popup.Props["initialFocus"]
  readonly finalFocus?: ResponsiveOverlayFinalFocus | undefined
  readonly onPortalTargetChange?:
    ((target: ActionSheetPortalTarget | null) => void) | undefined
  readonly className?: string | undefined
  readonly style?:
    | CSSProperties
    | ((state: ActionSheetPopupState) => CSSProperties | undefined)
    | undefined
  readonly render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLDivElement>,
        state: ActionSheetPopupState,
      ) => ReactElement)
    | undefined
}

export function ActionSheetSurfaceContent({
  surface: surfaceProp,
  edge: edgeProp,
  open: openProp,
  modal: modalProp,
  showCloseButton = true,
  closeIcon,
  defaultAriaLabel = "Menu",
  loopFocus: loopFocusProp,
  componentName = "ActionSheet",
  innerDataSlot = "action-sheet-inner",
  bodyDataSlot = "action-sheet-body",
  initialFocus,
  finalFocus,
  onPortalTargetChange,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  className,
  style,
  render,
  ref,
  children,
  ...props
}: ActionSheetSurfaceContentProps) {
  const menuContext = useOptionalResponsiveMenu()
  const overlayContext = useOptionalResponsiveOverlay()
  const { surface: resolvedSurface, edge: resolvedEdge } =
    useResolvedActionSheetChromeSurface(surfaceProp, edgeProp)
  const resolvedOpen =
    openProp ?? menuContext?.state.open ?? overlayContext?.state.open ?? true
  const resolvedModal = modalProp ?? overlayContext?.state.modal ?? true
  const resolvedLoopFocus =
    loopFocusProp ?? menuContext?.state.loopFocus ?? true

  const titleRegistry = useTitleRegistry()
  const { count: leadingCount, register: registerLeading } =
    useSlotRegistrationCounter()
  const { count: trailingCount, register: registerTrailing } =
    useSlotRegistrationCounter()
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [trailingSlot, setTrailingSlot] = useState<HTMLDivElement | null>(null)
  const [listRuntime, setListRuntime] =
    useState<ActionSheetListPortalRuntime | null>(null)

  const slotsContextValue = useMemo<ActionSheetSurfaceSlotsContextValue>(
    () => ({
      leadingSlot,
      trailingSlot,
      showCloseButton,
      registerTitle: titleRegistry.registerTitle,
      registerLeading,
      registerTrailing,
    }),
    [
      leadingSlot,
      registerLeading,
      registerTrailing,
      showCloseButton,
      titleRegistry.registerTitle,
      trailingSlot,
    ],
  )

  const fallbackAriaLabel =
    defaultAriaLabel !== undefined && defaultAriaLabel.trim().length > 0
      ? defaultAriaLabel
      : undefined

  let resolvedPopupAriaLabel: string | undefined = ariaLabel
  if (
    resolvedPopupAriaLabel === undefined &&
    ariaLabelledBy === undefined &&
    !titleRegistry.hasMountedTitle
  ) {
    resolvedPopupAriaLabel = fallbackAriaLabel
  }
  const popupAriaProps = {
    ...(resolvedPopupAriaLabel !== undefined
      ? { "aria-label": resolvedPopupAriaLabel }
      : {}),
    ...(ariaLabelledBy !== undefined
      ? { "aria-labelledby": ariaLabelledBy }
      : {}),
  }

  let listAriaProps: {
    readonly "aria-labelledby"?: string
    readonly "aria-label"?: string
  } = {}
  if (ariaLabelledBy !== undefined) {
    listAriaProps = {
      "aria-labelledby": ariaLabelledBy,
      ...(ariaLabel !== undefined ? { "aria-label": ariaLabel } : {}),
    }
  } else if (ariaLabel !== undefined) {
    listAriaProps = { "aria-label": ariaLabel }
  } else if (titleRegistry.titleId !== null) {
    listAriaProps = { "aria-labelledby": titleRegistry.titleId }
  } else if (fallbackAriaLabel !== undefined) {
    listAriaProps = { "aria-label": fallbackAriaLabel }
  }

  const leadingSlotNode = (
    <div
      ref={setLeadingSlot}
      data-slot="action-sheet-leading-slot"
      className="contents"
    />
  )

  const trailingSlotNode = (
    <div
      ref={setTrailingSlot}
      data-slot="action-sheet-trailing-slot"
      className="contents"
    />
  )

  const externalPortalHandler =
    onPortalTargetChange !== undefined ? setListRuntime : undefined

  if (resolvedSurface === "drawer") {
    return (
      <ActionSheetSurfaceSlotsContext value={slotsContextValue}>
        <ResponsiveDrawerContentShell
          ref={ref}
          edge={resolvedEdge}
          open={resolvedOpen}
          componentName={componentName}
          warnMissingAccessibleName={false}
          innerDataSlot={innerDataSlot}
          initialFocus={initialFocus}
          finalFocus={finalFocus}
          className={className}
          style={style}
          render={render}
          {...popupAriaProps}
          {...props}
        >
          {leadingSlotNode}
          <ResponsiveOverlayBody dataSlot={bodyDataSlot}>
            <ActionSheetList
              loopFocus={resolvedLoopFocus}
              onExternalPortalReady={externalPortalHandler}
              {...listAriaProps}
              className={cn("p-2", trailingCount === 0 && "pb-4")}
            >
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
          {onPortalTargetChange !== undefined ? (
            <ActionSheetPortalPublisher
              listRuntime={listRuntime}
              slots={slotsContextValue}
              onPortalTargetChange={onPortalTargetChange}
            />
          ) : null}
          {trailingSlotNode}
        </ResponsiveDrawerContentShell>
      </ActionSheetSurfaceSlotsContext>
    )
  }

  const needsSheetCloseClearance = leadingCount === 0 && showCloseButton

  return (
    <ActionSheetSurfaceSlotsContext value={slotsContextValue}>
      <ResponsiveSheetContentShell
        ref={ref}
        edge={resolvedEdge}
        modal={resolvedModal}
        showCloseButton={showCloseButton}
        closeIcon={closeIcon}
        open={resolvedOpen}
        componentName={componentName}
        warnMissingAccessibleName={false}
        innerDataSlot={innerDataSlot}
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={className}
        style={style}
        render={render}
        {...popupAriaProps}
        {...props}
      >
        <ActionSheetDrilldownProvider>
          {leadingSlotNode}
          <ResponsiveOverlayBody dataSlot={bodyDataSlot}>
            <ActionSheetList
              loopFocus={resolvedLoopFocus}
              onExternalPortalReady={externalPortalHandler}
              {...listAriaProps}
              className={cn("p-2", needsSheetCloseClearance && "pt-12")}
            >
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
          {onPortalTargetChange !== undefined ? (
            <ActionSheetPortalPublisher
              listRuntime={listRuntime}
              slots={slotsContextValue}
              onPortalTargetChange={onPortalTargetChange}
            />
          ) : null}
          {trailingSlotNode}
        </ActionSheetDrilldownProvider>
      </ResponsiveSheetContentShell>
    </ActionSheetSurfaceSlotsContext>
  )
}

function useResolvedActionSheetChromeSurface(
  surfaceProp: "drawer" | "sheet" | undefined,
  edgeProp: EdgeDirection | undefined,
): {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection
} {
  const { defaultEdge } = useResponsiveConfig()
  const menuContext = useOptionalResponsiveMenuStable()
  const overlaySurface = useOptionalResponsiveOverlaySurface()

  const inheritedSurface =
    menuContext !== null ? menuContext.state.surface : overlaySurface?.surface
  const surface: "drawer" | "sheet" =
    surfaceProp ?? (inheritedSurface === "sheet" ? "sheet" : "drawer")
  const edge = resolveSurfaceEdge(
    surface,
    edgeProp ??
      menuContext?.state.edge ??
      getResolvedSurfaceEdge(overlaySurface?.resolved),
    defaultEdge,
  )

  return { surface, edge }
}

export interface ActionSheetHeaderProps extends ComponentProps<"div"> {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
  readonly clearSheetCloseButton?: boolean | undefined
}

export function ActionSheetHeader({
  surface: surfaceProp,
  edge: edgeProp,
  clearSheetCloseButton: clearSheetCloseButtonProp,
  className,
  children,
  ...props
}: ActionSheetHeaderProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const registerLeading = slots?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [registerLeading])

  const hasSheetClose =
    surface === "sheet" &&
    (clearSheetCloseButtonProp ?? slots?.showCloseButton ?? true)

  const content = (
    <ActionSheetInsideHeaderContext value={true}>
      <ResponsiveAdaptedOverlayHeader
        surface={surface}
        edge={edge}
        data-has-close={hasSheetClose ? "" : undefined}
        className={cn(hasSheetClose && "pe-12", className)}
        {...props}
      >
        {children}
      </ResponsiveAdaptedOverlayHeader>
    </ActionSheetInsideHeaderContext>
  )

  return renderInOptionalActionSheetSlot(
    content,
    slots !== null,
    slots?.leadingSlot,
  )
}

export interface ActionSheetTitleProps extends DrawerPrimitive.Title.Props {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetTitle({
  surface: surfaceProp,
  edge: edgeProp,
  id: idProp,
  className,
  render,
  ref,
  ...props
}: ActionSheetTitleProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const localRef = useRef<HTMLHeadingElement | null>(null)

  const registerTitle = slots?.registerTitle
  const registerLeading = slots?.registerLeading
  const needsSlotPortal = !insideHeader && slots !== null
  const canRender = !needsSlotPortal || slots.leadingSlot !== null
  const {
    fallbackId,
    syncedId,
    ref: syncedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({
    render,
    id: idProp,
    ref,
    ready: canRender,
  })
  const mergedRef = useMergedRefs<HTMLHeadingElement>(localRef, syncedRef)

  useIsomorphicLayoutEffect(() => {
    if (registerTitle === undefined) {
      return
    }
    return registerTitle(syncedId)
  }, [registerTitle, syncedId])

  useIsomorphicLayoutEffect(() => {
    if (
      insideHeader ||
      registerLeading === undefined ||
      isVisuallyHiddenActionSheetChrome(
        localRef.current,
        className,
        props.hidden,
        render,
      )
    ) {
      return
    }
    return registerLeading()
  }, [
    canRender,
    className,
    insideHeader,
    props.hidden,
    registerLeading,
    render,
  ])

  useWarnStandaloneActionSheetChrome(
    "ActionSheetTitle",
    insideHeader,
    canRender,
    localRef,
    className,
  )

  const content = (
    <ResponsiveAdaptedOverlayTitle
      ref={mergedRef}
      surface={surface}
      edge={edge}
      id={fallbackId}
      render={render}
      className={className}
      {...props}
    />
  )

  return renderInOptionalActionSheetSlot(
    content,
    needsSlotPortal,
    slots?.leadingSlot,
  )
}

export interface ActionSheetDescriptionProps
  extends DrawerPrimitive.Description.Props {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetDescription({
  surface: surfaceProp,
  edge: edgeProp,
  className,
  render,
  ref,
  ...props
}: ActionSheetDescriptionProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const localRef = useRef<HTMLParagraphElement | null>(null)
  const mergedRef = useMergedRefs<HTMLParagraphElement>(localRef, ref)
  const registerLeading = slots?.registerLeading
  const needsSlotPortal = !insideHeader && slots !== null
  const canRender = !needsSlotPortal || slots.leadingSlot !== null

  useIsomorphicLayoutEffect(() => {
    if (
      insideHeader ||
      registerLeading === undefined ||
      isVisuallyHiddenActionSheetChrome(
        localRef.current,
        className,
        props.hidden,
        render,
      )
    ) {
      return
    }
    return registerLeading()
  }, [
    canRender,
    className,
    insideHeader,
    props.hidden,
    registerLeading,
    render,
  ])

  useWarnStandaloneActionSheetChrome(
    "ActionSheetDescription",
    insideHeader,
    canRender,
    localRef,
    className,
  )

  const content = (
    <ResponsiveAdaptedOverlayDescription
      ref={mergedRef}
      surface={surface}
      edge={edge}
      render={render}
      className={className}
      {...props}
    />
  )

  return renderInOptionalActionSheetSlot(
    content,
    needsSlotPortal,
    slots?.leadingSlot,
  )
}

export interface ActionSheetFooterProps extends ComponentProps<"div"> {
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
}

export function ActionSheetFooter({
  surface: surfaceProp,
  edge: edgeProp,
  className,
  children,
  ...props
}: ActionSheetFooterProps) {
  const { surface, edge } = useResolvedActionSheetChromeSurface(
    surfaceProp,
    edgeProp,
  )
  const slots = use(ActionSheetSurfaceSlotsContext)
  const registerTrailing = slots?.registerTrailing

  useIsomorphicLayoutEffect(() => {
    if (registerTrailing === undefined) {
      return
    }
    return registerTrailing()
  }, [registerTrailing])

  const content = (
    <ActionSheetInsideFooterContext value={true}>
      <ResponsiveAdaptedOverlayFooter
        surface={surface}
        edge={edge}
        className={className}
        {...props}
      >
        {children}
      </ResponsiveAdaptedOverlayFooter>
    </ActionSheetInsideFooterContext>
  )

  return renderInOptionalActionSheetSlot(
    content,
    slots !== null,
    slots?.trailingSlot,
  )
}

export type ActionSheetCloseProps = Omit<
  DrawerPrimitive.Close.Props,
  "onClick" | "onKeyDown"
> & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly surface?: string | undefined
  readonly edge?: EdgeDirection | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly onKeyDown?:
    ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined
}

function ActionSheetFallbackClose({
  surface,
  disabled,
  nativeButton = true,
  onClick,
  onKeyDown,
  render,
  type,
  ref,
  ...props
}: Omit<ActionSheetCloseProps, "edge"> & { readonly surface: string }) {
  const menuContext = useOptionalResponsiveMenuStable()

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (disabled) {
      return
    }
    onClick?.(event)
    if (!event.defaultPrevented) {
      menuContext?.actions.closeAll()
    }
  }

  return (
    <ButtonPrimitive
      data-slot="action-sheet-close"
      data-surface={surface}
      ref={ref}
      nativeButton={nativeButton}
      disabled={disabled}
      render={render}
      type={render === undefined ? (type ?? "button") : type}
      onClick={handleClick}
      onKeyDown={onKeyDown}
      {...props}
    />
  )
}

/**
 * Shared dismiss control across Native Surface menus and adapted Action Sheets:
 * - `"drawer"`: delegates to unmodified host `DrawerClose`.
 * - `"sheet"`: delegates to unmodified host `SheetClose`.
 * - Any other Native Surface (e.g. `"dropdown"`, `"context-menu"`, `"menubar"`):
 *   delegates to Base UI `ButtonPrimitive` (ADR-0002 Exception #5) for
 *   `nativeButton={false}`, `{ disabled }` state parity, keyboard activation,
 *   and calls `ResponsiveMenuContext.actions.closeAll()`.
 */
export function ActionSheetClose({
  surface: surfaceProp,
  edge: edgeProp,
  disabled,
  onClick,
  render,
  nativeButton,
  type,
  ref,
  ...props
}: ActionSheetCloseProps) {
  const { defaultEdge } = useResponsiveConfig()
  const menuContext = useOptionalResponsiveMenuStable()
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const slots = use(ActionSheetSurfaceSlotsContext)
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const insideFooter = use(ActionSheetInsideFooterContext)
  const insideGroup = use(ActionSheetGroupContext) !== null

  const resolvedSurface =
    surfaceProp ??
    menuContext?.state.surface ??
    overlaySurface?.surface ??
    "drawer"
  const resolvedEdge =
    resolvedSurface === "drawer" || resolvedSurface === "sheet"
      ? resolveSurfaceEdge(
          resolvedSurface,
          edgeProp ??
            menuContext?.state.edge ??
            getResolvedSurfaceEdge(overlaySurface?.resolved),
          defaultEdge,
        )
      : undefined

  if (resolvedSurface !== "drawer" && resolvedSurface !== "sheet") {
    return (
      <ActionSheetFallbackClose
        ref={ref}
        surface={resolvedSurface}
        disabled={disabled}
        onClick={onClick}
        render={render}
        nativeButton={nativeButton}
        type={type}
        {...props}
      />
    )
  }

  const content = (
    <ResponsiveAdaptedOverlayClose
      surface={resolvedSurface}
      edge={resolvedEdge}
      ref={ref}
      disabled={disabled}
      onClick={onClick}
      render={render}
      nativeButton={nativeButton}
      type={type}
      {...props}
    />
  )

  if (
    !insideHeader &&
    !insideFooter &&
    !insideGroup &&
    slots !== null &&
    slots.trailingSlot !== null
  ) {
    return createPortal(content, slots.trailingSlot)
  }

  return content
}
