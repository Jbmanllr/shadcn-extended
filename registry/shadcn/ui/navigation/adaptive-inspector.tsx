"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { mergeProps } from "@base-ui/react/merge-props"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { useRender } from "@base-ui/react/use-render"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  DrawerSurfaceBody,
  DrawerSurfaceClose,
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceFooter,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
} from "@/components/ui/drawer-surface"
import {
  EMPTY_INSPECTOR_PANEL_META_SNAPSHOT,
  getInspectorPanelMetaStore,
  getInspectorSheetSurfaceStore,
  AdaptiveInspector,
  AdaptiveInspectorInternalActionsContext,
  AdaptiveInspectorPanelMetaContext,
  AdaptiveInspectorSurfaceContext,
  useAdaptiveInspectorAdaptedRoot,
  useAdaptiveInspectorInternalActions,
  useAdaptiveInspectorPanelMeta,
  useAdaptiveInspectorSurface,
  type InspectorPanelMetaSnapshot,
  type AdaptiveInspectorSurface,
} from "@/components/ui/adaptive-inspector-root"
import type {
  AdaptiveOverlayHandle,
  AdaptiveOverlayHandleSurfaceSnapshot,
} from "@/lib/adaptive-handle"
import {
  hasAccessibleDialogName,
  isVerticalEdge,
  resolveOverlayFinalFocusTarget,
  resolveOverlayShowCloseButton,
  type OverlaySheetSurfaceAdapter,
  type OverlayShowCloseButton,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfaceRenderProp,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import { resolveSurfaceEdge, type EdgeDirection } from "@/lib/responsive-engine"
import { isDevEnvironment, subscribeNoop } from "@/lib/runtime-primitives"

export {
  type AdaptiveInspectorSurface,
  type InspectorSnapPoint,
  type InspectorDismissBehavior,
  type AdaptiveInspectorChangeEventDetails,
  type AdaptiveInspectorState,
  type AdaptiveInspectorActions,
  type AdaptiveInspectorContextValue,
  type AdaptiveInspectorPanelProps,
  type AdaptiveInspectorDrawerProps,
  type AdaptiveInspectorSheetProps,
  type AdaptiveInspectorProps,
  useAdaptiveInspector,
  useAdaptiveInspectorActions,
} from "@/components/ui/adaptive-inspector-root"

export interface AdaptiveInspectorTriggerProps<Payload = unknown> extends Omit<
  DialogPrimitive.Trigger.Props<Payload>,
  "handle"
> {
  readonly handle?: AdaptiveOverlayHandle<Payload> | undefined
  readonly ref?: Ref<HTMLButtonElement> | undefined
}

export type AdaptiveInspectorContentState = Pick<
  DialogPrimitive.Popup.State,
  "open" | "transitionStatus"
>

export interface AdaptiveInspectorContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className" | "render" | "style" | "ref"
> {
  readonly showCloseButton?:
    OverlayShowCloseButton<AdaptiveInspectorSurface> | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
  readonly style?: CSSProperties | undefined
  readonly render?:
    | ReactElement
    | ComponentRenderFn<HTMLProps, AdaptiveInspectorContentState>
    | undefined
  readonly ref?: Ref<HTMLElement> | undefined
}

export type AdaptiveInspectorHeaderProps = ComponentProps<"div">

export interface AdaptiveInspectorTitleProps extends Omit<
  DialogPrimitive.Title.Props,
  "className"
> {
  readonly className?: string | undefined
}

export interface AdaptiveInspectorDescriptionProps extends Omit<
  DialogPrimitive.Description.Props,
  "className"
> {
  readonly className?: string | undefined
}

export type AdaptiveInspectorBodyProps = ComponentProps<"div">

export type AdaptiveInspectorFooterProps = ComponentProps<"div">

export interface AdaptiveInspectorCloseProps extends Omit<
  DialogPrimitive.Close.Props,
  "className"
> {
  readonly className?: string | undefined
}

// overflow-y-auto: panel inner scroll fallback when AdaptiveInspectorBody is omitted; children supply horizontal padding
const INSPECTOR_PANEL_INNER_CLASS =
  "flex min-h-0 flex-1 flex-col gap-4 [&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto [&:not(:has([data-responsive-overlay-body]))]:overscroll-contain"

const INSPECTOR_PANEL_CLOSE_BUTTON_CLASS =
  "absolute top-3 end-3 after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 any-pointer-coarse:after:content-['']"

const INSPECTOR_DRAWER_SWIPE_HANDLE_CLASS =
  "data-[swipe-axis=y]:[&_[data-slot=drawer-swipe-handle]]:forced-colors:after:border-2 data-[swipe-axis=y]:[&_[data-slot=drawer-swipe-handle]]:forced-colors:after:border-current"

const INSPECTOR_DEFAULT_CLOSE_ICON = (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
)

const PANEL_STATE_ATTRIBUTES_MAPPING = {
  open() {
    return null
  },
  transitionStatus() {
    return null
  },
} as const

const EMPTY_HANDLE_SURFACE_SNAPSHOT: AdaptiveOverlayHandleSurfaceSnapshot =
  Object.freeze({
    activeSurface: null,
    activeEdge: null,
  })

const InsideInspectorContentContext = createContext<boolean>(false)
const InspectorShowCloseContext = createContext<boolean>(false)

function isInspectorSurface(
  value: string | null | undefined,
): value is AdaptiveInspectorSurface {
  return value === "panel" || value === "drawer" || value === "sheet"
}

function getFalseSnapshot(): boolean {
  return false
}

function getNullSheetSurface(): OverlaySheetSurfaceAdapter | null {
  return null
}

function getEmptyHandleSurfaceSnapshot(): AdaptiveOverlayHandleSurfaceSnapshot {
  return EMPTY_HANDLE_SURFACE_SNAPSHOT
}

function getEmptyPanelMetaSnapshot(): InspectorPanelMetaSnapshot {
  return EMPTY_INSPECTOR_PANEL_META_SNAPSHOT
}

function AdaptiveInspectorPanelTrigger<Payload = unknown>({
  id,
  handle,
  isDetached,
  isOpen,
  ariaControls,
  onClick,
  render,
  nativeButton = true,
  disabled,
  className,
  style,
  ref,
  onPanelToggle,
  ...rest
}: Omit<AdaptiveInspectorTriggerProps<Payload>, "payload" | "handle"> & {
  readonly handle: AdaptiveOverlayHandle<Payload> | undefined
  readonly isDetached: boolean
  readonly isOpen: boolean
  readonly ariaControls: string | undefined
  readonly onPanelToggle: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  const isDisabled = Boolean(disabled)
  const triggerState: DialogPrimitive.Trigger.State = {
    open: isOpen,
    disabled: isDisabled,
  }
  const resolvedClassName =
    typeof className === "function" ? className(triggerState) : className
  const resolvedStyle =
    typeof style === "function" ? style(triggerState) : style
  const resolvedRender: ButtonPrimitive.Props["render"] =
    typeof render === "function"
      ? (renderProps) => render(renderProps, triggerState)
      : render

  const handleToggleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.defaultPrevented) {
      return
    }
    if (isDetached && handle !== undefined) {
      const snapshot = handle.getSnapshot()
      if (
        snapshot.open &&
        id !== undefined &&
        snapshot.activeTriggerId === id
      ) {
        handle.close()
      } else {
        handle.open(id ?? null)
      }
      return
    }
    onPanelToggle(event)
  }

  const buttonProps = mergeProps<"button">(
    {
      id,
      "aria-expanded": Boolean(isOpen),
      ...(ariaControls !== undefined ? { "aria-controls": ariaControls } : {}),
      className: resolvedClassName,
      ...(resolvedStyle !== undefined ? { style: resolvedStyle } : {}),
      onClick: handleToggleClick,
    },
    { ...rest, onClick },
  )

  return (
    <ButtonPrimitive
      data-slot="adaptive-inspector-trigger"
      data-surface="panel"
      data-popup-open={isOpen ? "" : undefined}
      ref={ref}
      disabled={disabled}
      nativeButton={nativeButton}
      render={resolvedRender}
      {...buttonProps}
    />
  )
}

function AdaptiveInspectorTrigger<Payload = unknown>({
  handle,
  id,
  payload,
  onClick,
  ref,
  ...props
}: AdaptiveInspectorTriggerProps<Payload>) {
  const surfaceCtx = use(AdaptiveInspectorSurfaceContext)
  const internalActions = use(AdaptiveInspectorInternalActionsContext)
  const panelMeta = use(AdaptiveInspectorPanelMetaContext)
  const generatedId = useId()
  const isDetached = handle !== undefined

  if (!isDetached && surfaceCtx === null) {
    throw new Error(
      "AdaptiveInspectorTrigger must be used within an AdaptiveInspector or provided a handle prop.",
    )
  }

  const resolvedId = id ?? (isDetached ? generatedId : undefined)

  const handleSurfaceSnapshot = useSyncExternalStore(
    handle !== undefined ? handle.subscribeSurface : subscribeNoop,
    handle !== undefined
      ? handle.getSurfaceSnapshot
      : getEmptyHandleSurfaceSnapshot,
    handle !== undefined
      ? handle.getServerSurfaceSnapshot
      : getEmptyHandleSurfaceSnapshot,
  )

  const detachedSheetSurfaceStore =
    isDetached && handle !== undefined
      ? getInspectorSheetSurfaceStore(handle)
      : null
  const detachedSheetSurface = useSyncExternalStore(
    detachedSheetSurfaceStore !== null
      ? detachedSheetSurfaceStore.subscribe
      : subscribeNoop,
    detachedSheetSurfaceStore !== null
      ? detachedSheetSurfaceStore.getSnapshot
      : getNullSheetSurface,
    detachedSheetSurfaceStore !== null
      ? detachedSheetSurfaceStore.getServerSnapshot
      : getNullSheetSurface,
  )

  const surface: AdaptiveInspectorSurface =
    !isDetached && surfaceCtx !== null
      ? surfaceCtx.surface
      : isInspectorSurface(handleSurfaceSnapshot.activeSurface)
        ? handleSurfaceSnapshot.activeSurface
        : "panel"

  const edge: EdgeDirection | undefined =
    !isDetached && surfaceCtx !== null
      ? surfaceCtx.edge
      : surface === "drawer" || surface === "sheet"
        ? (handleSurfaceSnapshot.activeEdge ?? undefined)
        : undefined

  // Leak-free handle trigger registration for detached/handle-bound triggers
  const elementRef = useRef<HTMLButtonElement | null>(null)
  const payloadRef = useRef<Payload | undefined>(payload)
  const activeUnregisterRef = useRef<(() => void) | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (!isDetached || handle === undefined || resolvedId === undefined) {
      activeUnregisterRef.current?.()
      activeUnregisterRef.current = null
      return
    }
    const existing = handle.getTrigger(resolvedId)
    if (
      activeUnregisterRef.current === null ||
      existing === undefined ||
      !Object.is(existing.payload, payloadRef.current) ||
      existing.element !== elementRef.current
    ) {
      activeUnregisterRef.current = handle.registerTrigger(resolvedId, {
        payload: payloadRef.current,
        element: elementRef.current,
      })
    }
    return () => {
      activeUnregisterRef.current?.()
      activeUnregisterRef.current = null
    }
  }, [handle, isDetached, resolvedId])

  useIsomorphicLayoutEffect(() => {
    payloadRef.current = payload
    if (!isDetached || handle === undefined || resolvedId === undefined) {
      return
    }
    const existing = handle.getTrigger(resolvedId)
    if (existing !== undefined && Object.is(existing.payload, payload)) {
      return
    }
    activeUnregisterRef.current = handle.registerTrigger(resolvedId, {
      payload,
      element: elementRef.current,
    })
  }, [handle, isDetached, payload, resolvedId])

  const registerInlineTriggerElement =
    internalActions?.registerInlineTriggerElement

  const attachElementRef = useCallback(
    (node: HTMLButtonElement | null) => {
      elementRef.current = node
      if (!isDetached) {
        registerInlineTriggerElement?.(resolvedId, node)
      }
      if (isDetached && handle !== undefined && resolvedId !== undefined) {
        if (node !== null) {
          activeUnregisterRef.current = handle.registerTrigger(resolvedId, {
            payload: payloadRef.current,
            element: node,
          })
        } else {
          activeUnregisterRef.current?.()
          activeUnregisterRef.current = null
        }
      }
    },
    [handle, isDetached, registerInlineTriggerElement, resolvedId],
  )

  const mergedTriggerRef = useMergedRefs<HTMLButtonElement>(
    attachElementRef,
    ref,
  )

  const watchDetachedPanelExpanded =
    isDetached &&
    surface === "panel" &&
    handle !== undefined &&
    resolvedId !== undefined

  const detachedPanelExpanded = useSyncExternalStore(
    watchDetachedPanelExpanded ? handle.subscribeState : subscribeNoop,
    watchDetachedPanelExpanded
      ? () => {
          const state = handle.getStateSnapshot()
          return state.open && state.activeTriggerId === resolvedId
        }
      : getFalseSnapshot,
    getFalseSnapshot,
  )

  const watchDetachedPanelMeta =
    isDetached && surface === "panel" && handle !== undefined
  const detachedPanelMetaStore = watchDetachedPanelMeta
    ? getInspectorPanelMetaStore(handle)
    : null
  const detachedPanelMeta = useSyncExternalStore(
    detachedPanelMetaStore !== null
      ? detachedPanelMetaStore.subscribe
      : subscribeNoop,
    detachedPanelMetaStore !== null
      ? detachedPanelMetaStore.getSnapshot
      : getEmptyPanelMetaSnapshot,
    detachedPanelMetaStore !== null
      ? detachedPanelMetaStore.getServerSnapshot
      : getEmptyPanelMetaSnapshot,
  )

  const inlineOpen = surfaceCtx?.open ?? false
  const inlineActiveTriggerId = surfaceCtx?.activeTriggerId ?? null
  const internalSetOpen = internalActions?.setOpen

  const inlineTriggerProps =
    !isDetached && surfaceCtx !== null
      ? surfaceCtx.getTriggerProps({
          id: resolvedId,
          payload,
          ref: mergedTriggerRef as Ref<HTMLElement>,
          onClick: onClick as
            ((event: MouseEvent<HTMLElement>) => void) | undefined,
        })
      : null

  const handlePanelToggle = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      if (internalSetOpen === undefined) {
        return
      }
      const nextOpen =
        inlineOpen &&
        resolvedId !== undefined &&
        inlineActiveTriggerId !== resolvedId
          ? true
          : !inlineOpen
      internalSetOpen(
        nextOpen,
        "trigger-press",
        event.nativeEvent,
        event.currentTarget,
      )
    },
    [inlineActiveTriggerId, inlineOpen, internalSetOpen, resolvedId],
  )

  if (surface === "panel") {
    const isExpanded = isDetached ? detachedPanelExpanded : inlineOpen

    const ariaControls = isDetached
      ? detachedPanelMeta.panelId !== null &&
        (isExpanded || detachedPanelMeta.isPanelMounted)
        ? detachedPanelMeta.panelId
        : undefined
      : panelMeta !== null && (isExpanded || panelMeta.isPanelMounted)
        ? panelMeta.panelId
        : undefined

    return (
      <AdaptiveInspectorPanelTrigger
        id={resolvedId}
        ref={
          (inlineTriggerProps?.ref ??
            mergedTriggerRef) as Ref<HTMLButtonElement>
        }
        handle={handle}
        isDetached={isDetached}
        isOpen={isExpanded}
        ariaControls={ariaControls}
        onClick={
          (inlineTriggerProps?.onClick ?? onClick) as
            ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
        }
        onPanelToggle={handlePanelToggle}
        {...props}
      />
    )
  }

  const resolvedSheetSurface = isDetached
    ? (detachedSheetSurface ?? surfaceCtx?.sheetSurface)
    : surfaceCtx?.sheetSurface

  if (surface === "sheet" && resolvedSheetSurface !== undefined) {
    const resolvedSheetHandle =
      handle !== undefined
        ? handle.getPrimitiveHandle("sheet", () =>
            DialogPrimitive.createHandle<Payload>(),
          )
        : surfaceCtx?.sheetHandle
    const SheetTriggerPart = resolvedSheetSurface.Trigger
    return (
      <SheetTriggerPart
        edge={edge}
        handle={resolvedSheetHandle}
        id={resolvedId}
        payload={payload}
        ref={
          (inlineTriggerProps?.ref ??
            mergedTriggerRef) as Ref<HTMLButtonElement>
        }
        onClick={
          (inlineTriggerProps?.onClick ?? onClick) as
            ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
        }
        {...(props as Omit<
          ComponentProps<"button">,
          "className" | "id" | "onClick" | "ref"
        > & {
          readonly className?: string | undefined
          readonly nativeButton?: boolean | undefined
          readonly render?: OverlaySurfaceRenderProp | undefined
        })}
      />
    )
  }

  const resolvedDrawerHandle =
    handle !== undefined
      ? handle.getPrimitiveHandle("drawer", () =>
          DrawerPrimitive.createHandle<Payload>(),
        )
      : (surfaceCtx?.drawerHandle as
          DrawerPrimitive.Handle<Payload> | undefined)

  return (
    <DrawerSurfaceTrigger
      edge={edge}
      handle={resolvedDrawerHandle}
      id={resolvedId}
      payload={payload}
      ref={
        (inlineTriggerProps?.ref ?? mergedTriggerRef) as Ref<HTMLButtonElement>
      }
      onClick={
        (inlineTriggerProps?.onClick ?? onClick) as
          ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
      }
      {...(props as Omit<
        DrawerPrimitive.Trigger.Props<Payload>,
        "handle" | "id" | "payload" | "onClick" | "ref"
      >)}
    />
  )
}

interface AdaptiveInspectorPanelContentProps {
  readonly isOpen: boolean
  readonly resolvedShowClose: boolean
  readonly closeIcon: ReactNode | undefined
  readonly className: string | undefined
  readonly style: CSSProperties | undefined
  readonly render: AdaptiveInspectorContentProps["render"]
  readonly contentProps: Omit<
    AdaptiveInspectorContentProps,
    | "showCloseButton"
    | "closeIcon"
    | "initialFocus"
    | "finalFocus"
    | "className"
    | "style"
    | "render"
    | "children"
    | "ref"
  >
  readonly mergedContentRef: (value: HTMLElement | null) => () => void
  readonly popupElementRef: RefObject<HTMLElement | null>
  readonly children: ReactNode
}

function AdaptiveInspectorPanelContent({
  isOpen,
  resolvedShowClose,
  closeIcon,
  className,
  style,
  render,
  contentProps,
  mergedContentRef,
  popupElementRef,
  children,
}: AdaptiveInspectorPanelContentProps) {
  const panelMeta = useAdaptiveInspectorPanelMeta()
  const { getOpen, registerPanelId, setOpen } =
    useAdaptiveInspectorInternalActions()
  const warnedMissingNameRef = useRef(false)

  const {
    side: panelSide = "right",
    keepMounted: _keepMounted,
    className: panelClassName,
    style: panelStyle,
    ref: panelRef,
    id: panelPropId,
    "aria-labelledby": panelAriaLabelledBy,
    "aria-describedby": panelAriaDescribedBy,
    children: _ignoredPanelChildren,
    ...restPanelProps
  } = (panelMeta.panelProps ?? {}) as NonNullable<
    typeof panelMeta.panelProps
  > & {
    readonly children?: unknown
  }

  const {
    id: contentIdProp,
    "aria-labelledby": ariaLabelledByProp,
    "aria-describedby": ariaDescribedByProp,
    ...restHtmlProps
  } = contentProps

  const combinedPanelRef = useMergedRefs<HTMLElement>(
    mergedContentRef,
    panelRef,
  )

  const {
    fallbackId: resolvedFallbackId,
    syncedId: syncedPanelId,
    ref: syncedPanelRef,
  } = useSyncedRenderElementId<HTMLElement>({
    render,
    id: contentIdProp ?? panelPropId,
    fallbackId: panelMeta.defaultPanelId,
    ref: combinedPanelRef,
  })

  useIsomorphicLayoutEffect(() => {
    return registerPanelId(syncedPanelId)
  }, [registerPanelId, syncedPanelId])

  useEffect(() => {
    if (!isDevEnvironment() || !isOpen || warnedMissingNameRef.current) {
      return
    }
    const runCheck = () => {
      if (warnedMissingNameRef.current) {
        return
      }
      const element = popupElementRef.current
      if (!element || hasAccessibleDialogName(element)) {
        return
      }
      warnedMissingNameRef.current = true
      console.warn(
        "[systheme] AdaptiveInspector: Open panel `<aside>` is missing an accessible name. Render `<AdaptiveInspectorTitle>` or provide `aria-label` / `aria-labelledby` on `<AdaptiveInspectorContent>`.",
      )
    }
    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(runCheck)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }
    runCheck()
    return undefined
  }, [isOpen, popupElementRef])

  const handlePanelCloseClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.defaultPrevented || !getOpen()) {
      return
    }
    setOpen(false, "close-press", event.nativeEvent)
  }

  const panelState: AdaptiveInspectorContentState = {
    open: isOpen,
    transitionStatus: undefined,
  }

  const resolvedAriaLabelledBy =
    ariaLabelledByProp ??
    panelAriaLabelledBy ??
    panelMeta.panelTitleId ??
    undefined
  const resolvedAriaDescribedBy =
    ariaDescribedByProp ??
    panelAriaDescribedBy ??
    panelMeta.panelDescriptionId ??
    undefined

  const mergedStyle: CSSProperties | undefined =
    panelStyle !== undefined || style !== undefined
      ? { ...panelStyle, ...style }
      : undefined

  const baseProps: ComponentProps<"div"> = {
    id: resolvedFallbackId,
    hidden: !isOpen,
    ...(!isOpen ? { "aria-hidden": true as const } : {}),
    ...(resolvedAriaLabelledBy !== undefined
      ? { "aria-labelledby": resolvedAriaLabelledBy }
      : {}),
    ...(resolvedAriaDescribedBy !== undefined
      ? { "aria-describedby": resolvedAriaDescribedBy }
      : {}),
    className: cn(
      "relative flex min-h-0 w-80 shrink-0 flex-col border-border bg-popover text-sm text-popover-foreground data-[side=left]:border-r data-[side=right]:border-l",
      panelClassName,
      className,
    ),
    ...(mergedStyle !== undefined ? { style: mergedStyle } : {}),
    children: (
      <InspectorShowCloseContext value={resolvedShowClose}>
        <div
          data-slot="adaptive-inspector-inner"
          data-surface="panel"
          data-edge={panelSide}
          className={INSPECTOR_PANEL_INNER_CLASS}
        >
          {children}
        </div>
        {resolvedShowClose ? (
          <Button
            variant="ghost"
            size="icon-sm"
            data-slot="adaptive-inspector-close"
            data-surface="panel"
            className={INSPECTOR_PANEL_CLOSE_BUTTON_CLASS}
            onClick={handlePanelCloseClick}
          >
            {closeIcon !== undefined ? (
              <span aria-hidden="true" className="contents">
                {closeIcon}
              </span>
            ) : (
              INSPECTOR_DEFAULT_CLOSE_ICON
            )}
            <span className="sr-only">Close</span>
          </Button>
        ) : null}
      </InspectorShowCloseContext>
    ),
  }

  const mergedAsideProps = mergeProps<"div">(
    baseProps,
    restPanelProps,
    restHtmlProps,
  )

  return useRender<AdaptiveInspectorContentState, HTMLElement>({
    defaultTagName: "aside",
    render,
    state: panelState,
    stateAttributesMapping: PANEL_STATE_ATTRIBUTES_MAPPING,
    ref: syncedPanelRef,
    props: {
      "data-slot": "adaptive-inspector-panel",
      "data-surface": "panel",
      "data-edge": panelSide,
      "data-side": panelSide,
      "data-open": isOpen ? "" : undefined,
      "data-closed": !isOpen ? "" : undefined,
      ...mergedAsideProps,
    },
  })
}

function AdaptiveInspectorContent({
  showCloseButton,
  closeIcon,
  initialFocus,
  finalFocus,
  className,
  style,
  render,
  children,
  ref,
  ...props
}: AdaptiveInspectorContentProps) {
  const surfaceCtx = useAdaptiveInspectorSurface()
  const { surface, edge, modal, open: isOpen, sheetSurface } = surfaceCtx
  const {
    getTriggerElement,
    nonModalFinalFocus,
    registerPanelFinalFocus,
    setContentElement,
  } = useAdaptiveInspectorInternalActions()
  const panelMeta = useAdaptiveInspectorPanelMeta()
  const adaptedRoot = useAdaptiveInspectorAdaptedRoot()
  const popupElementRef = useRef<HTMLElement | null>(null)

  useIsomorphicLayoutEffect(() => {
    if (surface !== "panel") {
      return
    }
    return registerPanelFinalFocus(finalFocus)
  }, [finalFocus, registerPanelFinalFocus, surface])

  const handlePopupRef = useCallback(
    (node: HTMLElement | null) => {
      popupElementRef.current = node
      setContentElement(node)
    },
    [setContentElement],
  )

  const mergedContentRef = useMergedRefs<HTMLElement>(handlePopupRef, ref)

  const resolvedShowClose = resolveOverlayShowCloseButton(
    showCloseButton,
    surface,
  )

  if (surface === "panel") {
    if (!isOpen && !panelMeta.panelProps?.keepMounted) {
      return null
    }
    return (
      <InsideInspectorContentContext value={true}>
        <AdaptiveInspectorPanelContent
          isOpen={isOpen}
          resolvedShowClose={resolvedShowClose}
          closeIcon={closeIcon}
          className={className}
          style={style}
          render={render}
          contentProps={props}
          mergedContentRef={mergedContentRef}
          popupElementRef={popupElementRef}
        >
          {children}
        </AdaptiveInspectorPanelContent>
      </InsideInspectorContentContext>
    )
  }

  const isNonModal = modal === false
  const effectiveInitialFocus = initialFocus ?? (isNonModal ? false : undefined)
  const resolvedFinalFocusOption: OverlaySurfaceFinalFocus =
    finalFocus !== undefined
      ? finalFocus
      : isNonModal
        ? nonModalFinalFocus
        : (interactionType) =>
            resolveOverlayFinalFocusTarget(
              true,
              getTriggerElement(),
              interactionType,
            )

  const adaptedContentProps = surfaceCtx.getContentProps({
    ref: mergedContentRef,
    finalFocus: resolvedFinalFocusOption,
  })

  const resolvedEdge = resolveSurfaceEdge(surface, edge)

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetRootPart = sheetSurface.Root
    const SheetContentPart = sheetSurface.Content
    return (
      <SheetRootPart
        {...adaptedRoot.rootProps}
        disablePointerDismissal={adaptedRoot.sheetDisablePointerDismissal}
        handle={adaptedRoot.sheetHandle}
        triggerId={adaptedRoot.triggerId}
        defaultTriggerId={adaptedRoot.defaultTriggerId}
      >
        <InsideInspectorContentContext value={true}>
          <InspectorShowCloseContext value={resolvedShowClose}>
            <SheetContentPart
              {...adaptedContentProps}
              edge={resolvedEdge}
              modal={modal}
              open={isOpen}
              disablePointerDismissal={adaptedRoot.sheetDisablePointerDismissal}
              outsideDismissHandle={surfaceCtx.handle}
              getDismissTriggerElement={getTriggerElement}
              showCloseButton={resolvedShowClose}
              closeIcon={closeIcon}
              innerDataSlot="adaptive-inspector-inner"
              initialFocus={effectiveInitialFocus}
              componentName="AdaptiveInspector"
              className={className}
              style={style}
              render={render as OverlaySurfaceRenderProp | undefined}
              {...(props as Omit<ComponentProps<"div">, "className" | "style">)}
            >
              {children}
            </SheetContentPart>
          </InspectorShowCloseContext>
        </InsideInspectorContentContext>
      </SheetRootPart>
    )
  }

  return (
    <DrawerSurfaceRoot
      {...adaptedRoot.rootProps}
      edge={resolvedEdge}
      swipeDirection={adaptedRoot.swipeDirection}
      showSwipeHandle={adaptedRoot.showSwipeHandle}
      disablePointerDismissal={adaptedRoot.drawerDisablePointerDismissal}
      handle={adaptedRoot.drawerHandle}
      triggerId={adaptedRoot.triggerId}
      defaultTriggerId={adaptedRoot.defaultTriggerId}
      {...adaptedRoot.snapPointsProps}
    >
      <InsideInspectorContentContext value={true}>
        <InspectorShowCloseContext value={resolvedShowClose}>
          <DrawerSurfaceContent
            {...adaptedContentProps}
            edge={resolvedEdge}
            open={isOpen}
            showCloseButton={resolvedShowClose}
            closeIcon={closeIcon}
            innerDataSlot="adaptive-inspector-inner"
            initialFocus={effectiveInitialFocus}
            componentName="AdaptiveInspector"
            className={cn(INSPECTOR_DRAWER_SWIPE_HANDLE_CLASS, className)}
            style={style}
            render={render}
            {...props}
          >
            {children}
          </DrawerSurfaceContent>
        </InspectorShowCloseContext>
      </InsideInspectorContentContext>
    </DrawerSurfaceRoot>
  )
}

function AdaptiveInspectorHeader({
  className,
  children,
  ...props
}: AdaptiveInspectorHeaderProps) {
  const { surface, edge, sheetSurface } = useAdaptiveInspectorSurface()
  const hasCloseButton = use(InspectorShowCloseContext)

  if (surface === "panel") {
    return (
      <div
        data-slot="sheet-header"
        data-surface="panel"
        data-has-close={hasCloseButton ? "" : undefined}
        className={cn(
          "flex shrink-0 flex-col gap-0.5 p-4",
          hasCloseButton && "pe-12",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    )
  }

  const resolvedEdge = resolveSurfaceEdge(surface, edge)

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetHeaderPart = sheetSurface.Header
    return (
      <SheetHeaderPart
        edge={resolvedEdge}
        clearCloseButton={hasCloseButton}
        className={className}
        {...props}
      >
        {children}
      </SheetHeaderPart>
    )
  }

  const needsCenteredMobileSymmetry =
    hasCloseButton && isVerticalEdge(resolvedEdge)

  return (
    <DrawerSurfaceHeader
      edge={resolvedEdge}
      clearCloseButton={hasCloseButton}
      className={cn(needsCenteredMobileSymmetry && "max-md:ps-12", className)}
      {...props}
    >
      {children}
    </DrawerSurfaceHeader>
  )
}

function AdaptiveInspectorPanelText({
  defaultTagName,
  dataSlot,
  baseClassName,
  registerId,
  id: idProp,
  render,
  className,
  style,
  ref,
  ...props
}: AdaptiveInspectorTitleProps & {
  readonly defaultTagName: "h2" | "p"
  readonly dataSlot: string
  readonly baseClassName: string
  readonly registerId: (id: string) => () => void
}) {
  const {
    fallbackId,
    syncedId,
    ref: syncedRef,
  } = useSyncedRenderElementId<HTMLElement>({
    render,
    id: idProp,
    ref: ref as Ref<HTMLElement> | undefined,
  })

  useIsomorphicLayoutEffect(() => {
    return registerId(syncedId)
  }, [registerId, syncedId])

  const resolvedStyle =
    typeof style === "function" ? style({}) : (style ?? undefined)

  return useRender({
    defaultTagName,
    render,
    ref: syncedRef,
    props: {
      id: fallbackId,
      "data-slot": dataSlot,
      "data-surface": "panel",
      className: cn(baseClassName, className),
      style: resolvedStyle,
      ...props,
    },
  })
}

function AdaptiveInspectorTitle(props: AdaptiveInspectorTitleProps) {
  const { surface, edge, sheetSurface } = useAdaptiveInspectorSurface()
  const { registerPanelTitleId } = useAdaptiveInspectorInternalActions()

  if (surface === "panel") {
    return (
      <AdaptiveInspectorPanelText
        defaultTagName="h2"
        dataSlot="adaptive-inspector-title"
        baseClassName="font-heading text-base font-medium text-foreground"
        registerId={registerPanelTitleId}
        {...props}
      />
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetTitlePart = sheetSurface.Title
    return (
      <SheetTitlePart
        edge={edge}
        {...(props as Omit<ComponentProps<"h2">, "className"> & {
          readonly className?: string | undefined
          readonly render?: OverlaySurfaceRenderProp | undefined
        })}
      />
    )
  }

  return <DrawerSurfaceTitle edge={edge} {...props} />
}

function AdaptiveInspectorDescription(
  props: AdaptiveInspectorDescriptionProps,
) {
  const { surface, edge, sheetSurface } = useAdaptiveInspectorSurface()
  const { registerPanelDescriptionId } = useAdaptiveInspectorInternalActions()

  if (surface === "panel") {
    return (
      <AdaptiveInspectorPanelText
        defaultTagName="p"
        dataSlot="adaptive-inspector-description"
        baseClassName="text-sm text-muted-foreground"
        registerId={registerPanelDescriptionId}
        {...props}
      />
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetDescriptionPart = sheetSurface.Description
    return (
      <SheetDescriptionPart
        edge={edge}
        {...(props as Omit<ComponentProps<"p">, "className"> & {
          readonly className?: string | undefined
          readonly render?: OverlaySurfaceRenderProp | undefined
        })}
      />
    )
  }

  return <DrawerSurfaceDescription edge={edge} {...props} />
}

function AdaptiveInspectorBody({
  className,
  ...props
}: AdaptiveInspectorBodyProps) {
  const { surface, edge, sheetSurface } = useAdaptiveInspectorSurface()

  if (surface === "panel") {
    return (
      <div
        data-slot="adaptive-inspector-body"
        data-responsive-overlay-body=""
        data-surface="panel"
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain -my-1 px-4 py-1 first:mt-0 first:pt-4 last:mb-0 last:pb-4",
          className,
        )}
        {...props}
      />
    )
  }

  const resolvedEdge = resolveSurfaceEdge(surface, edge)

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetBodyPart = sheetSurface.Body
    return (
      <SheetBodyPart
        dataSlot="adaptive-inspector-body"
        edge={resolvedEdge}
        className={className}
        {...props}
      />
    )
  }

  return (
    <DrawerSurfaceBody
      dataSlot="adaptive-inspector-body"
      edge={resolvedEdge}
      className={cn("py-2 last:pb-4", className)}
      {...props}
    />
  )
}

function AdaptiveInspectorFooter({
  className,
  ...props
}: AdaptiveInspectorFooterProps) {
  const { surface, edge, sheetSurface } = useAdaptiveInspectorSurface()

  if (surface === "panel") {
    return (
      <div
        data-slot="sheet-footer"
        data-surface="panel"
        className={cn("mt-auto flex shrink-0 flex-col gap-2 p-4", className)}
        {...props}
      />
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetFooterPart = sheetSurface.Footer
    return <SheetFooterPart edge={edge} className={className} {...props} />
  }

  return (
    <DrawerSurfaceFooter
      edge={edge}
      className={cn("pt-2", className)}
      {...props}
    />
  )
}

function AdaptiveInspectorPanelClose({
  surface,
  edge,
  disabled,
  nativeButton = true,
  onClick,
  ...props
}: AdaptiveInspectorCloseProps & {
  readonly surface: AdaptiveInspectorSurface
  readonly edge?: EdgeDirection | undefined
}) {
  const { getOpen, setOpen } = useAdaptiveInspectorInternalActions()

  const handleCloseClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (event.defaultPrevented || !getOpen()) {
      return
    }
    setOpen(false, "close-press", event.nativeEvent)
  }

  const mergedClick = mergeProps<"button">(
    { onClick: handleCloseClick },
    { onClick },
  )

  return (
    <ButtonPrimitive
      data-slot="adaptive-inspector-close"
      data-surface={surface}
      data-edge={edge}
      disabled={disabled}
      nativeButton={nativeButton}
      {...props}
      onClick={mergedClick.onClick}
    />
  )
}

function AdaptiveInspectorClose(props: AdaptiveInspectorCloseProps) {
  const { surface, edge, sheetSurface } = useAdaptiveInspectorSurface()
  const insideContent = use(InsideInspectorContentContext)

  if (surface === "panel" || !insideContent) {
    return (
      <AdaptiveInspectorPanelClose
        surface={surface}
        edge={
          surface === "panel" ? undefined : resolveSurfaceEdge(surface, edge)
        }
        {...props}
      />
    )
  }

  if (surface === "sheet" && sheetSurface !== undefined) {
    const SheetClosePart = sheetSurface.Close
    return (
      <SheetClosePart
        edge={edge}
        {...(props as Omit<ComponentProps<"button">, "className"> & {
          readonly className?: string | undefined
          readonly nativeButton?: boolean | undefined
          readonly render?: OverlaySurfaceRenderProp | undefined
        })}
      />
    )
  }

  return <DrawerSurfaceClose edge={edge} {...props} />
}

export {
  AdaptiveInspector,
  AdaptiveInspectorBody,
  AdaptiveInspectorClose,
  AdaptiveInspectorContent,
  AdaptiveInspectorDescription,
  AdaptiveInspectorFooter,
  AdaptiveInspectorHeader,
  AdaptiveInspectorTitle,
  AdaptiveInspectorTrigger,
}
