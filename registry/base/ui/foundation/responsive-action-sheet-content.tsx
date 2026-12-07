"use client"

import {
  createContext,
  use,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"
import { DrilldownProvider } from "@/components/ui/responsive-drilldown"
import {
  OverlaySlotsProvider,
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
  useOptionalResponsiveOverlayOpen,
  useOptionalResponsiveOverlaySurface,
  useOverlayShowCloseButton,
  useOverlaySlotActions,
  useOverlaySlotElements,
  useSyncedRenderElementId,
  useTitleRegistry,
  type ResponsiveOverlayFinalFocus,
} from "@/components/ui/responsive-overlay"
import {
  renderInOptionalSlot,
  useSlotRegistrationCounter,
} from "@/lib/react-utils"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  getResolvedSurfaceEdge,
  resolveSurfaceEdge,
  type EdgeDirection,
  type OverlayModalMode,
} from "@/lib/responsive-engine"
import {
  isVisuallyHiddenActionSheetChrome,
  useOptionalResponsiveMenu,
  useOptionalResponsiveMenuStable,
  useWarnStandaloneActionSheetChrome,
} from "@/components/ui/responsive-action-sheet-core"
import {
  ActionSheetGroupContext,
  ActionSheetList,
} from "@/components/ui/responsive-action-sheet-items"

const ActionSheetInsideHeaderContext = createContext<boolean>(false)
const ActionSheetInsideFooterContext = createContext<boolean>(false)

export interface ActionSheetPopupState {
  readonly open: boolean
  readonly transitionStatus: DrawerPrimitive.Popup.State["transitionStatus"]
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
  const overlaySurface = useOptionalResponsiveOverlaySurface()
  const overlayOpen = useOptionalResponsiveOverlayOpen()
  const { surface: resolvedSurface, edge: resolvedEdge } =
    useResolvedActionSheetChromeSurface(surfaceProp, edgeProp)
  const resolvedOpen =
    openProp ?? menuContext?.state.open ?? overlayOpen ?? true
  const resolvedModal = modalProp ?? overlaySurface?.modal ?? true
  const resolvedLoopFocus =
    loopFocusProp ?? menuContext?.state.loopFocus ?? true

  const titleRegistry = useTitleRegistry()
  const { count: leadingCount, register: registerLeading } =
    useSlotRegistrationCounter()
  const { count: trailingCount, register: registerTrailing } =
    useSlotRegistrationCounter()
  const [leadingSlot, setLeadingSlot] = useState<HTMLDivElement | null>(null)
  const [trailingSlot, setTrailingSlot] = useState<HTMLDivElement | null>(null)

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

  if (resolvedSurface === "drawer") {
    return (
      <OverlaySlotsProvider
        leadingSlot={leadingSlot}
        trailingSlot={trailingSlot}
        showCloseButton={showCloseButton}
        registerTitle={titleRegistry.registerTitle}
        registerLeading={registerLeading}
        registerTrailing={registerTrailing}
      >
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
              {...listAriaProps}
              className={cn("p-2", trailingCount === 0 && "pb-4")}
            >
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
          {trailingSlotNode}
        </ResponsiveDrawerContentShell>
      </OverlaySlotsProvider>
    )
  }

  const needsSheetCloseClearance = leadingCount === 0 && showCloseButton

  return (
    <OverlaySlotsProvider
      leadingSlot={leadingSlot}
      trailingSlot={trailingSlot}
      showCloseButton={showCloseButton}
      registerTitle={titleRegistry.registerTitle}
      registerLeading={registerLeading}
      registerTrailing={registerTrailing}
    >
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
        <DrilldownProvider>
          {leadingSlotNode}
          <ResponsiveOverlayBody dataSlot={bodyDataSlot}>
            <ActionSheetList
              loopFocus={resolvedLoopFocus}
              {...listAriaProps}
              className={cn("p-2", needsSheetCloseClearance && "pt-12")}
            >
              {children}
            </ActionSheetList>
          </ResponsiveOverlayBody>
          {trailingSlotNode}
        </DrilldownProvider>
      </ResponsiveSheetContentShell>
    </OverlaySlotsProvider>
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
  const slotElements = useOverlaySlotElements()
  const slotActions = useOverlaySlotActions()
  const slotShowClose = useOverlayShowCloseButton()
  const registerLeading = slotActions?.registerLeading

  useIsomorphicLayoutEffect(() => {
    if (registerLeading === undefined) {
      return
    }
    return registerLeading()
  }, [registerLeading])

  const clearCloseButton =
    surface === "sheet"
      ? (clearSheetCloseButtonProp ?? slotShowClose ?? true)
      : false

  const content = (
    <ActionSheetInsideHeaderContext value={true}>
      <ResponsiveAdaptedOverlayHeader
        surface={surface}
        edge={edge}
        clearCloseButton={clearCloseButton}
        className={className}
        {...props}
      >
        {children}
      </ResponsiveAdaptedOverlayHeader>
    </ActionSheetInsideHeaderContext>
  )

  return renderInOptionalSlot(
    content,
    slotElements !== null,
    slotElements?.leadingSlot,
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
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const slotActions = useOverlaySlotActions()
  const slotElements = useOverlaySlotElements(!insideHeader)
  const localRef = useRef<HTMLHeadingElement | null>(null)

  const registerTitle = slotActions?.registerTitle
  const registerLeading = slotActions?.registerLeading
  const needsSlotPortal = !insideHeader && slotElements !== null
  const canRender = !needsSlotPortal || slotElements.leadingSlot !== null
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

  return renderInOptionalSlot(
    content,
    needsSlotPortal,
    slotElements?.leadingSlot,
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
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const slotActions = useOverlaySlotActions()
  const slotElements = useOverlaySlotElements(!insideHeader)
  const localRef = useRef<HTMLParagraphElement | null>(null)
  const mergedRef = useMergedRefs<HTMLParagraphElement>(localRef, ref)
  const registerLeading = slotActions?.registerLeading
  const needsSlotPortal = !insideHeader && slotElements !== null
  const canRender = !needsSlotPortal || slotElements.leadingSlot !== null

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

  return renderInOptionalSlot(
    content,
    needsSlotPortal,
    slotElements?.leadingSlot,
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
  const slotElements = useOverlaySlotElements()
  const slotActions = useOverlaySlotActions()
  const registerTrailing = slotActions?.registerTrailing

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

  return renderInOptionalSlot(
    content,
    slotElements !== null,
    slotElements?.trailingSlot,
  )
}

export type ActionSheetCloseProps = Omit<
  DrawerPrimitive.Close.Props,
  "onClick" | "onKeyDown"
> & {
  readonly ref?: Ref<HTMLButtonElement> | undefined
  readonly surface?: "drawer" | "sheet" | undefined
  readonly edge?: EdgeDirection | undefined
  readonly onClick?:
    ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  readonly onKeyDown?:
    ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined
}

/**
 * Shared dismiss control for adapted Action Sheets:
 * - `"drawer"`: delegates to unmodified host `DrawerClose`.
 * - `"sheet"`: delegates to unmodified host `SheetClose`.
 * - Any other Surface: returns `null` (close controls do not mount inside
 *   native `role="menu"` popups).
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
  const insideHeader = use(ActionSheetInsideHeaderContext)
  const insideFooter = use(ActionSheetInsideFooterContext)
  const insideGroup = use(ActionSheetGroupContext) !== null
  const slotElements = useOverlaySlotElements(
    !insideHeader && !insideFooter && !insideGroup,
  )

  const resolvedSurface =
    surfaceProp ??
    menuContext?.state.surface ??
    overlaySurface?.surface ??
    "drawer"

  if (resolvedSurface !== "drawer" && resolvedSurface !== "sheet") {
    return null
  }

  const resolvedEdge = resolveSurfaceEdge(
    resolvedSurface,
    edgeProp ??
      menuContext?.state.edge ??
      getResolvedSurfaceEdge(overlaySurface?.resolved),
    defaultEdge,
  )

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

  const needsSlotPortal =
    !insideHeader && !insideFooter && !insideGroup && slotElements !== null

  return renderInOptionalSlot(
    content,
    needsSlotPortal,
    slotElements?.trailingSlot,
  )
}
