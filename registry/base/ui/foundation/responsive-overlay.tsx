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
  useSyncExternalStore,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useCompiledResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
} from "@/lib/react-utils"
import { useResponsiveConfig } from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  resolveOverlayShowCloseButton,
  resolveSurfaceEdge,
  type Breakpoint,
  type CompiledResponsiveTable,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
  type ResponsiveModalProp,
  type ResponsiveShowCloseButton,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleState,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayHandleRootBridge,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"
import {
  createOverlayChangeEventDetails,
  EMPTY_INLINE_TRIGGER_IDS,
  resolveSurfaceModal,
  useAccessibleDialogNameWarning,
  useAnchoredNativeTriggerGuard,
  useDrawerSnapPointsGuard,
  useInlineTriggerRegistry,
  useOverlayPrimitiveHandleBridge,
  type AnchoredOverlayPrimitiveHandleLike,
  type DrawerSnapPointsConfig,
  type OverlayPrimitiveHandleBridge,
  type OverlayPrimitiveHandleBridgeState,
  type OverlayPrimitiveHandleLike,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayPrimitiveActions,
} from "@/lib/responsive-overlay-helpers"

export {
  getRenderElementId,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
  useTitleRegistry,
  type SyncedRenderElementIdResult,
  type TitleRegistryResult,
  type UseSyncedRenderElementIdOptions,
} from "@/lib/react-utils"

export { resolveOverlayShowCloseButton, type ResponsiveShowCloseButton }

export {
  createOverlayChangeEventDetails,
  extractPlainText,
  hasVerticalDrawerInTable,
  isOpenTriggerKey,
  isVerticalEdge,
  resolveAndFocusTarget,
  resolveDrawerSnapPoints,
  resolveFinalFocusTarget,
  resolveForcedNativeNonModal,
  resolveOverlayTriggerSurface,
  resolveSurfaceModal,
  toBooleanModal,
  useAccessibleDialogNameWarning,
  useAnchoredNativeTriggerGuard,
  useDetachedOverlayTrigger,
  useDevModalPopoverCloseWarning,
  useDevPostOpenCheck,
  useDrawerSnapPointsGuard,
  useNativeOverlayLifecycle,
  useOverlayPrimitiveHandleBridge,
  type AnchoredNativeTriggerGuardResult,
  type AnchoredOverlayPrimitiveHandleLike,
  type CreateOverlayChangeEventDetailsOptions,
  type DrawerSnapPoint,
  type DrawerSnapPointsConfig,
  type InlineTriggerRegistry,
  type OverlayPrimitiveHandleBridge,
  type OverlayPrimitiveHandleLike,
  type ResolveAndFocusTargetOptions,
  type ResolvedDrawerSnapPointsResult,
  type ResolvedFinalFocusTarget,
  type ResolvedOverlayTriggerSurface,
  type ResolveOverlayTriggerSurfaceOptions,
  type ResponsiveDrawerOptions,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayFinalFocusInteractionType,
  type ResponsiveOverlayPrimitiveActions,
  type ResponsiveSheetOptions,
  type SyntheticOverlayChangeEventDetails,
  type UseAccessibleDialogNameWarningOptions,
  type UseAnchoredNativeTriggerGuardOptions,
  type UseDetachedOverlayTriggerOptions,
  type UseDetachedOverlayTriggerResult,
  type UseDevModalPopoverCloseWarningOptions,
  type UseDevPostOpenCheckOptions,
  type UseNativeOverlayLifecycleOptions,
} from "@/lib/responsive-overlay-helpers"

function getDrawerPrimitiveHandle<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
  active: boolean,
): DrawerPrimitive.Handle<Payload> | undefined {
  return handle !== undefined && active
    ? handle.getPrimitiveHandle("drawer", () =>
        DrawerPrimitive.createHandle<Payload>(),
      )
    : undefined
}

function getSheetPrimitiveHandle<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
  active: boolean,
): DialogPrimitive.Handle<Payload> | undefined {
  return handle !== undefined && active
    ? handle.getPrimitiveHandle("sheet", () =>
        DialogPrimitive.createHandle<Payload>(),
      )
    : undefined
}

function useSyncOverlayPrimitiveHandle<Payload = unknown>(
  bridge: OverlayPrimitiveHandleBridge<Payload>,
  state: OverlayPrimitiveHandleBridgeState<Payload>,
): void {
  const { syncState } = bridge
  const { activeHandle, anchored, inlineTriggerIds } = state

  useIsomorphicLayoutEffect(() => {
    if (anchored) {
      syncState({
        anchored: true,
        activeHandle,
        inlineTriggerIds,
      })
    } else {
      syncState({
        anchored: false,
        activeHandle,
        inlineTriggerIds,
      })
    }
  }, [activeHandle, anchored, inlineTriggerIds, syncState])
}

export interface ResponsiveOverlaySurfaceState<S extends string = string> {
  readonly resolved: ResolvedSurfaceVariant<S>
  readonly surface: S
  readonly modal: OverlayModalMode
}

export interface ResponsiveOverlayState<
  S extends string = string,
  Payload = unknown,
> extends ResponsiveOverlaySurfaceState<S> {
  readonly open: boolean
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface ResponsiveOverlayActions {
  readonly setOpen: (open: boolean) => boolean | void
  readonly close: () => boolean | void
  readonly onOpenChange: (
    open: boolean,
    eventDetails: ResponsiveOverlayChangeEventDetails,
  ) => void
  readonly setTriggerElement: (element: HTMLElement | null) => void
}

export interface ResponsiveOverlayMeta<Payload = unknown> {
  readonly triggerRef: RefObject<HTMLElement | null>
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly resolveFinalFocus: (
    userFinalFocus?: ResponsiveOverlayFinalFocus,
  ) => ResponsiveOverlayFinalFocus
  readonly getTriggerElement?: (() => HTMLElement | null) | undefined
  readonly registerInlineTrigger?:
    ((triggerId: string) => () => void) | undefined
}

export interface ResponsiveOverlayActionsContextValue<Payload = unknown> {
  readonly actions: ResponsiveOverlayActions
  readonly meta: ResponsiveOverlayMeta<Payload>
}

export interface ResponsiveOverlayContextValue<
  S extends string = string,
  Payload = unknown,
> {
  readonly state: ResponsiveOverlayState<S, Payload>
  readonly actions: ResponsiveOverlayActions
  readonly meta: ResponsiveOverlayMeta<Payload>
}

const ResponsiveOverlayContext =
  createContext<ResponsiveOverlayContextValue | null>(null)
const ResponsiveOverlaySurfaceContext =
  createContext<ResponsiveOverlaySurfaceState | null>(null)
const ResponsiveOverlayActionsContext =
  createContext<ResponsiveOverlayActionsContextValue | null>(null)

export function useResponsiveOverlay<
  S extends string = string,
  Payload = unknown,
>(): ResponsiveOverlayContextValue<S, Payload> {
  const context = use(ResponsiveOverlayContext)
  if (context === null) {
    throw new Error(
      "useResponsiveOverlay must be used within a ResponsiveOverlayProvider.",
    )
  }
  return context as ResponsiveOverlayContextValue<S, Payload>
}

export function useOptionalResponsiveOverlay(): ResponsiveOverlayContextValue | null {
  return use(ResponsiveOverlayContext)
}

export function useResponsiveOverlaySurface<
  S extends string = string,
>(): ResponsiveOverlaySurfaceState<S> {
  const context = use(ResponsiveOverlaySurfaceContext)
  if (context === null) {
    throw new Error(
      "useResponsiveOverlaySurface must be used within a ResponsiveOverlayProvider.",
    )
  }
  return context as ResponsiveOverlaySurfaceState<S>
}

export function useOptionalResponsiveOverlaySurface(): ResponsiveOverlaySurfaceState | null {
  return use(ResponsiveOverlaySurfaceContext)
}

export function useResponsiveOverlayActions<
  Payload = unknown,
>(): ResponsiveOverlayActionsContextValue<Payload> {
  const context = use(ResponsiveOverlayActionsContext)
  if (context === null) {
    throw new Error(
      "useResponsiveOverlayActions must be used within a ResponsiveOverlayProvider.",
    )
  }
  return context as ResponsiveOverlayActionsContextValue<Payload>
}

export function useOptionalResponsiveOverlayActions(): ResponsiveOverlayActionsContextValue | null {
  return use(ResponsiveOverlayActionsContext)
}

export interface ResponsiveOverlayProviderProps<
  S extends string = string,
  Payload = unknown,
> {
  readonly value: ResponsiveOverlayContextValue<S, Payload>
  readonly children: ReactNode
}

export function ResponsiveOverlayProvider<
  S extends string = string,
  Payload = unknown,
>({ value, children }: ResponsiveOverlayProviderProps<S, Payload>) {
  const { state, actions, meta } = value
  const surfaceValue = useMemo<ResponsiveOverlaySurfaceState>(
    () => ({
      resolved: state.resolved,
      surface: state.surface,
      modal: state.modal,
    }),
    [state.modal, state.resolved, state.surface],
  )
  const actionsValue = useMemo<ResponsiveOverlayActionsContextValue>(
    () => ({
      actions: {
        setOpen: actions.setOpen,
        close: actions.close,
        onOpenChange: actions.onOpenChange,
        setTriggerElement: actions.setTriggerElement,
      },
      meta: {
        triggerRef: meta.triggerRef,
        handle: meta.handle,
        resolveFinalFocus: meta.resolveFinalFocus,
        getTriggerElement: meta.getTriggerElement,
        registerInlineTrigger: meta.registerInlineTrigger,
      },
    }),
    [
      actions.close,
      actions.onOpenChange,
      actions.setOpen,
      actions.setTriggerElement,
      meta.getTriggerElement,
      meta.handle,
      meta.registerInlineTrigger,
      meta.resolveFinalFocus,
      meta.triggerRef,
    ],
  )

  return (
    <ResponsiveOverlaySurfaceContext value={surfaceValue}>
      <ResponsiveOverlayActionsContext value={actionsValue}>
        <ResponsiveOverlayContext
          value={value as ResponsiveOverlayContextValue<string, unknown>}
        >
          {children}
        </ResponsiveOverlayContext>
      </ResponsiveOverlayActionsContext>
    </ResponsiveOverlaySurfaceContext>
  )
}

type OverlayOpenChangeCallback<
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
> = {
  bivarianceHack(open: boolean, eventDetails: TEventDetails): void
}["bivarianceHack"]

export interface UseResponsiveOverlayControllerOptions<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
> {
  readonly responsive?: ResponsiveInput<S, TBreakpoint> | undefined
  readonly nativeSurface: S
  readonly transformResolved?:
    | ((
        stage1: ResolvedSurfaceVariant<S | "drawer" | "sheet">,
      ) => ResolvedSurfaceVariant<TResolvedSurface>)
    | undefined
  readonly extraSnapSurfaces?:
    readonly ResolvedSurfaceVariant<string>[] | undefined
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?: OverlayOpenChangeCallback<TEventDetails> | undefined
  readonly modal?: ResponsiveModalProp<TResolvedSurface> | undefined
  readonly defaultModal:
    OverlayModalMode | Readonly<Record<TResolvedSurface, OverlayModalMode>>
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly drawerSnapPoints?: DrawerSnapPointsConfig | undefined
  readonly componentName?: string | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly closePrimitive?: (() => boolean) | undefined
  readonly primitiveHandleAdapter?:
    ResponsiveOverlayHandleRootBridge<Payload> | undefined
  readonly registerInlineTrigger?:
    ((triggerId: string) => () => void) | undefined
}

export interface ResponsiveOverlayControllerResult<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TResolvedSurface extends string = S | "drawer" | "sheet",
> {
  readonly resolved: ResolvedSurfaceVariant<TResolvedSurface>
  readonly compiled: CompiledResponsiveTable<
    S | "drawer" | "sheet",
    Readonly<Record<string, string>>
  >
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly snapPointsProps: DrawerSnapPointsConfig
  readonly triggerId: string | null | undefined
  readonly payload: Payload | undefined
  readonly actionsRef: RefObject<ResponsiveOverlayPrimitiveActions | null>
  readonly onOpenChange: (open: boolean, eventDetails: TEventDetails) => void
  readonly contextValue: ResponsiveOverlayContextValue<
    TResolvedSurface,
    Payload
  >
  readonly renderPayloadChildren: (
    children: ReactNode | ResponsiveOverlayPayloadRenderFn<Payload>,
  ) => ReactNode
}

/**
 * Shared overlay lifecycle controller powering responsive overlays across
 * Tiers 1–3: lifts uncontrolled `open` across Breakpoint Surface swaps,
 * preserves Base UI `eventDetails` and `details.cancel()` vetoes, captures
 * `triggerRef` for post-swap `finalFocus` restoration, coordinates lazy
 * detached `ResponsiveOverlayHandle` stores, and guards `modal` + `snapPoints`.
 */
export function useResponsiveOverlayController<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
>(
  options: UseResponsiveOverlayControllerOptions<
    S,
    TEventDetails,
    Payload,
    TBreakpoint,
    TResolvedSurface
  >,
): ResponsiveOverlayControllerResult<
  S,
  TEventDetails,
  Payload,
  TResolvedSurface
>
export function useResponsiveOverlayController({
  responsive,
  nativeSurface,
  transformResolved,
  extraSnapSurfaces,
  open: openProp,
  defaultOpen,
  onOpenChange: onOpenChangeProp,
  modal: modalProp,
  defaultModal,
  handle,
  triggerId: triggerIdProp,
  defaultTriggerId,
  drawerSnapPoints,
  componentName = "ResponsiveOverlay",
  actionsRef: actionsRefProp,
  closePrimitive,
  primitiveHandleAdapter,
  registerInlineTrigger,
}: UseResponsiveOverlayControllerOptions<
  string,
  ResponsiveOverlayChangeEventDetails,
  unknown,
  string,
  string
>): ResponsiveOverlayControllerResult<
  string,
  ResponsiveOverlayChangeEventDetails,
  unknown,
  string
> {
  const config = useResponsiveConfig()
  const compiled = compileResponsiveTable<
    string,
    Readonly<Record<string, string>>
  >(responsive, nativeSurface, config)
  const stage1Resolved = useCompiledResponsiveSurface(compiled)
  const resolved =
    transformResolved !== undefined
      ? transformResolved(stage1Resolved)
      : stage1Resolved

  const resolvedSurface = resolved.surface
  const edge = getResolvedSurfaceEdge(resolved)

  const resolvedModal = resolveSurfaceModal<string>(
    modalProp,
    resolvedSurface,
    defaultModal,
  )
  const snapPointsProps = useDrawerSnapPointsGuard(
    drawerSnapPoints,
    resolved,
    compiled,
    componentName,
    extraSnapSurfaces,
  )

  const handleState = useResponsiveOverlayHandleState(handle)
  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )

  const normalizedDefaultTriggerId =
    defaultTriggerId !== undefined &&
    defaultTriggerId !== null &&
    defaultTriggerId.length > 0
      ? defaultTriggerId
      : null

  let effectiveOpen: boolean
  if (isControlled) {
    effectiveOpen = openProp
  } else if (handle !== undefined) {
    effectiveOpen = handleState.open
  } else {
    effectiveOpen = uncontrolledOpen
  }

  const effectivePayload =
    handle !== undefined ? handleState.payload : undefined

  let effectiveTriggerId: string | null | undefined
  if (triggerIdProp !== undefined) {
    effectiveTriggerId = triggerIdProp
  } else if (handle !== undefined) {
    if (handleState.openedWithoutTrigger) {
      effectiveTriggerId = null
    } else if (handleState.activeTriggerId !== null) {
      effectiveTriggerId = handleState.activeTriggerId
    } else if (normalizedDefaultTriggerId !== null) {
      effectiveTriggerId =
        !isControlled && defaultOpen === true
          ? normalizedDefaultTriggerId
          : undefined
    } else {
      effectiveTriggerId = null
    }
  }

  const triggerRef = useRef<HTMLElement | null>(null)
  const lastOpenTriggerRef = useRef<HTMLElement | null>(null)
  const prevSurfaceRef = useRef<string>(resolvedSurface)
  const prevOpenRef = useRef<boolean>(effectiveOpen)
  const openedViaEventRef = useRef<boolean>(false)
  const swappedWhileOpenRef = useRef<boolean>(false)
  const openChangeDispatchedRef = useRef<boolean>(false)
  const lastOpenCanceledRef = useRef<boolean>(false)
  const lastCloseCanceledRef = useRef<boolean>(false)
  const initializedHandleRef = useRef<
    ResponsiveOverlayHandle<unknown> | undefined
  >(undefined)

  const internalActionsRef = useRef<ResponsiveOverlayPrimitiveActions | null>(
    null,
  )
  const effectiveActionsRef = actionsRefProp ?? internalActionsRef
  const primitiveActionsRefHolder = useRef(effectiveActionsRef)
  const closePrimitiveRef = useRef(closePrimitive)
  const effectiveOpenRef = useRef(effectiveOpen)

  const onOpenChangeRef = useRef(onOpenChangeProp)
  const primitiveHandleAdapterRef = useRef(primitiveHandleAdapter)

  useIsomorphicLayoutEffect(() => {
    onOpenChangeRef.current = onOpenChangeProp
    primitiveHandleAdapterRef.current = primitiveHandleAdapter
    primitiveActionsRefHolder.current = effectiveActionsRef
    closePrimitiveRef.current = closePrimitive
    effectiveOpenRef.current = effectiveOpen
  }, [
    closePrimitive,
    effectiveActionsRef,
    effectiveOpen,
    onOpenChangeProp,
    primitiveHandleAdapter,
  ])

  useIsomorphicLayoutEffect(() => {
    const surfaceChanged = prevSurfaceRef.current !== resolvedSurface
    const openedNow = !prevOpenRef.current && effectiveOpen

    if (openedNow) {
      swappedWhileOpenRef.current = false
      if (!openedViaEventRef.current) {
        lastOpenTriggerRef.current = null
      }
      openedViaEventRef.current = false
    } else if (!effectiveOpen && surfaceChanged) {
      swappedWhileOpenRef.current = false
      lastOpenTriggerRef.current = null
    }

    if (surfaceChanged) {
      if (effectiveOpen && prevOpenRef.current) {
        swappedWhileOpenRef.current = true
      }
      prevSurfaceRef.current = resolvedSurface
    }

    prevOpenRef.current = effectiveOpen
  }, [effectiveOpen, resolvedSurface])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      initializedHandleRef.current = undefined
      return
    }
    if (initializedHandleRef.current === handle) {
      return
    }
    initializedHandleRef.current = handle
    if (!isControlled && defaultOpen === true && !handle.isOpen) {
      if (normalizedDefaultTriggerId !== null) {
        const registered = handle.getTrigger(normalizedDefaultTriggerId)
        handle.syncState({
          open: true,
          activeTriggerId: normalizedDefaultTriggerId,
          openedWithoutTrigger: false,
          payload: registered?.payload,
        })
      } else {
        handle.syncState({ open: true })
      }
    }
  }, [defaultOpen, handle, isControlled, normalizedDefaultTriggerId])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    const nextEdge = edge ?? null
    handle.setActiveSurface(resolvedSurface, nextEdge)
    return () => {
      const current = handle.getSnapshot()
      if (
        current.activeSurface === resolvedSurface &&
        current.activeEdge === nextEdge
      ) {
        handle.setActiveSurface(null, null)
      }
    }
  }, [edge, handle, resolvedSurface])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined || !isControlled) {
      return
    }
    handle.syncState({ open: openProp })
  }, [handle, isControlled, openProp])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: ResponsiveOverlayChangeEventDetails) => {
      openChangeDispatchedRef.current = true
      onOpenChangeRef.current?.(nextOpen, eventDetails)

      if (eventDetails.isCanceled) {
        if (nextOpen) {
          lastOpenCanceledRef.current = true
        } else {
          lastCloseCanceledRef.current = true
        }
        return
      }

      if (nextOpen) {
        swappedWhileOpenRef.current = false
        openedViaEventRef.current = true
        lastOpenTriggerRef.current =
          eventDetails.trigger instanceof HTMLElement
            ? eventDetails.trigger
            : null
      }

      if (handle !== undefined) {
        if (nextOpen) {
          const pendingIntent = handle.getPendingOpenIntent()
          if (pendingIntent !== undefined) {
            handle.syncState({
              ...(isControlled ? {} : { open: true }),
              activeTriggerId: pendingIntent.activeTriggerId,
              openedWithoutTrigger: pendingIntent.openedWithoutTrigger,
              payload: pendingIntent.payload,
            })
            return
          }

          const matchedTriggerId = handle.findTriggerIdByElement(
            eventDetails.trigger,
          )
          if (matchedTriggerId !== null) {
            const registered = handle.getTrigger(matchedTriggerId)
            handle.syncState({
              ...(isControlled ? {} : { open: true }),
              activeTriggerId: matchedTriggerId,
              openedWithoutTrigger: false,
              payload: registered?.payload,
            })
          } else {
            handle.syncState({
              ...(isControlled ? {} : { open: true }),
              activeTriggerId: null,
              openedWithoutTrigger:
                eventDetails.reason === "imperative-action" &&
                eventDetails.trigger === undefined,
              payload: undefined,
            })
          }
          return
        }

        if (!isControlled) {
          handle.syncState({ open: false })
        }
        return
      }

      if (!isControlled) {
        setUncontrolledOpen(nextOpen)
      }
    },
    [handle, isControlled],
  )

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }

    const dispatchToAdapter = (
      nextOpen: boolean,
      invoke: (adapter: ResponsiveOverlayHandleRootBridge<unknown>) => boolean,
      trigger?: Element,
    ): boolean => {
      const adapter = primitiveHandleAdapterRef.current
      openChangeDispatchedRef.current = false
      if (
        adapter !== undefined &&
        invoke(adapter) &&
        openChangeDispatchedRef.current
      ) {
        return true
      }

      if (nextOpen) {
        const snap = handle.getSnapshot()
        const intent = handle.getPendingOpenIntent()
        if (
          effectiveOpenRef.current &&
          snap.open &&
          intent !== undefined &&
          snap.activeTriggerId === intent.activeTriggerId &&
          snap.openedWithoutTrigger === intent.openedWithoutTrigger &&
          Object.is(snap.payload, intent.payload)
        ) {
          return true
        }
      } else if (!effectiveOpenRef.current && !handle.isOpen) {
        return true
      }

      handleOpenChange(
        nextOpen,
        createOverlayChangeEventDetails({
          reason: "imperative-action",
          event: new Event(nextOpen ? "open" : "close"),
          trigger,
        }),
      )
      return true
    }

    const bridge: ResponsiveOverlayHandleRootBridge<unknown> = {
      open: (nextTriggerId) => {
        const triggerElement =
          nextTriggerId !== null
            ? (handle.getTrigger(nextTriggerId)?.element ?? undefined)
            : undefined
        return dispatchToAdapter(
          true,
          (adapter) => adapter.open(nextTriggerId),
          triggerElement,
        )
      },
      openWithPayload: (nextPayload) =>
        dispatchToAdapter(true, (adapter) =>
          adapter.openWithPayload(nextPayload),
        ),
      close: () => dispatchToAdapter(false, (adapter) => adapter.close()),
    }

    return handle.attachRoot(bridge)
  }, [handle, handleOpenChange])

  const closeImperative = useCallback((): boolean => {
    if (!effectiveOpenRef.current && !(handle?.isOpen ?? false)) {
      return true
    }

    lastCloseCanceledRef.current = false
    openChangeDispatchedRef.current = false

    if (handle !== undefined) {
      handle.close()
      if (!openChangeDispatchedRef.current) {
        handleOpenChange(
          false,
          createOverlayChangeEventDetails({ reason: "imperative-action" }),
        )
      }
      return !lastCloseCanceledRef.current
    }

    const primitiveActions = primitiveActionsRefHolder.current.current
    if (primitiveActions !== null) {
      primitiveActions.close()
      if (openChangeDispatchedRef.current) {
        return !lastCloseCanceledRef.current
      }
    }

    if (closePrimitiveRef.current?.() && openChangeDispatchedRef.current) {
      return !lastCloseCanceledRef.current
    }

    handleOpenChange(
      false,
      createOverlayChangeEventDetails({ reason: "imperative-action" }),
    )
    return !lastCloseCanceledRef.current
  }, [handle, handleOpenChange])

  const setOpenImperative = useCallback(
    (nextOpen: boolean): boolean => {
      if (!nextOpen) {
        return closeImperative()
      }
      if (
        effectiveOpenRef.current ||
        (!isControlled && (handle?.isOpen ?? false))
      ) {
        return true
      }

      lastOpenCanceledRef.current = false

      if (handle !== undefined) {
        openChangeDispatchedRef.current = false
        handle.open(null)
        if (openChangeDispatchedRef.current) {
          return !lastOpenCanceledRef.current
        }
      }

      const details = createOverlayChangeEventDetails({
        reason: "imperative-action",
        event: new Event("open"),
      })
      handleOpenChange(true, details)
      return !details.isCanceled
    },
    [closeImperative, handle, handleOpenChange, isControlled],
  )

  const setTriggerElement = useCallback((element: HTMLElement | null) => {
    triggerRef.current = element
  }, [])

  const getTriggerElement = useCallback((): HTMLElement | null => {
    if (handle !== undefined) {
      const snap = handle.getSnapshot()
      if (!snap.openedWithoutTrigger && snap.activeTriggerId !== null) {
        const triggerEl = handle.getTrigger(snap.activeTriggerId)?.element
        if (
          triggerEl !== null &&
          triggerEl !== undefined &&
          triggerEl.isConnected
        ) {
          return triggerEl
        }
      }
    }

    if (triggerRef.current !== null && triggerRef.current.isConnected) {
      return triggerRef.current
    }
    if (
      lastOpenTriggerRef.current !== null &&
      lastOpenTriggerRef.current.isConnected
    ) {
      return lastOpenTriggerRef.current
    }
    return null
  }, [handle])

  const fallbackFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    if (!swappedWhileOpenRef.current) {
      if (!effectiveOpenRef.current) {
        lastOpenTriggerRef.current = null
      }
      return true
    }

    const target: HTMLElement | true = getTriggerElement() ?? true

    // Consume swap/trigger state once the overlay is actually closing so
    // subsequent controlled or triggerless sessions never hijack finalFocus.
    if (!effectiveOpenRef.current) {
      swappedWhileOpenRef.current = false
      lastOpenTriggerRef.current = null
    }

    return target
  }, [getTriggerElement])

  const resolveFinalFocus = useCallback(
    (
      userFinalFocus?: ResponsiveOverlayFinalFocus,
    ): ResponsiveOverlayFinalFocus => {
      if (userFinalFocus !== undefined) {
        return userFinalFocus
      }
      return fallbackFinalFocus
    },
    [fallbackFinalFocus],
  )

  const overlayActions = useMemo<ResponsiveOverlayActions>(
    () => ({
      setOpen: setOpenImperative,
      close: closeImperative,
      onOpenChange: handleOpenChange,
      setTriggerElement,
    }),
    [closeImperative, handleOpenChange, setOpenImperative, setTriggerElement],
  )

  const overlayMeta = useMemo<ResponsiveOverlayMeta<unknown>>(
    () => ({
      triggerRef,
      handle,
      resolveFinalFocus,
      getTriggerElement,
      registerInlineTrigger,
    }),
    [getTriggerElement, handle, registerInlineTrigger, resolveFinalFocus],
  )

  const contextValue = useMemo<ResponsiveOverlayContextValue<string, unknown>>(
    () => ({
      state: {
        resolved,
        surface: resolvedSurface,
        open: effectiveOpen,
        modal: resolvedModal,
        payload: effectivePayload,
        activeTriggerId:
          handle !== undefined ? handleState.activeTriggerId : null,
        openedWithoutTrigger:
          handle !== undefined ? handleState.openedWithoutTrigger : false,
      },
      actions: overlayActions,
      meta: overlayMeta,
    }),
    [
      effectiveOpen,
      effectivePayload,
      handle,
      handleState.activeTriggerId,
      handleState.openedWithoutTrigger,
      overlayActions,
      overlayMeta,
      resolved,
      resolvedModal,
      resolvedSurface,
    ],
  )

  const renderPayloadChildren = useCallback(
    (children: ReactNode | ResponsiveOverlayPayloadRenderFn<unknown>) => {
      if (typeof children === "function") {
        return children({ payload: effectivePayload })
      }
      return children
    },
    [effectivePayload],
  )

  return {
    resolved,
    compiled,
    open: effectiveOpen,
    modal: resolvedModal,
    snapPointsProps,
    triggerId: effectiveTriggerId,
    payload: effectivePayload,
    actionsRef: effectiveActionsRef,
    onOpenChange: handleOpenChange,
    contextValue,
    renderPayloadChildren,
  }
}

// overflow-y-auto: unstructured shell fallback; horizontal padding is supplied by RESPONSIVE_OVERLAY_UNSTRUCTURED_*_INNER_CLASS or caller innerClassName
export const RESPONSIVE_OVERLAY_INNER_CLASS =
  "flex min-h-0 flex-1 flex-col [&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto [&:not(:has([data-responsive-overlay-body]))]:overscroll-contain"

const RESPONSIVE_OVERLAY_UNSTRUCTURED_DRAWER_INNER_CLASS =
  "[:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])))]:gap-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-header],[data-slot=drawer-footer])))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-header],[data-slot=drawer-footer])))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=drawer-header],[data-slot=drawer-footer])>*:not([data-slot=drawer-header],[data-slot=drawer-footer]))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=drawer-header],[data-slot=drawer-footer])>*:first-child:not([data-slot=drawer-header],[data-slot=drawer-footer]))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=drawer-footer])))]:[--responsive-overlay-unstructured-pb:calc(1rem+var(--responsive-overlay-resolved-bottom-inset,0px))]"

const RESPONSIVE_OVERLAY_UNSTRUCTURED_SHEET_INNER_CLASS =
  "[:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])))]:gap-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=sheet-header],[data-slot=sheet-footer])))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=sheet-header],[data-slot=sheet-footer])))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=sheet-header],[data-slot=sheet-footer])>*:not([data-slot=sheet-header],[data-slot=sheet-footer]))]:px-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame])):has([data-slot=sheet-header],[data-slot=sheet-footer])>*:first-child:not([data-slot=sheet-header],[data-slot=sheet-footer]))]:pt-4 [:where(&:not(:has([data-responsive-overlay-body],[data-responsive-picker-frame],[data-slot=sheet-footer])))]:[--responsive-overlay-unstructured-pb:calc(1rem+var(--responsive-overlay-resolved-bottom-inset,0px))]"

export interface ResponsiveOverlayBodyProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

export function ResponsiveOverlayBody({
  className,
  dataSlot = "responsive-overlay-body",
  ...props
}: ResponsiveOverlayBodyProps) {
  return (
    <div
      data-slot={dataSlot}
      data-responsive-overlay-body=""
      // overflow-y-auto: shared scrollable body primitive; callers supply horizontal padding (e.g. px-4)
      className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain",
        className,
      )}
      {...props}
    />
  )
}

export interface ResponsiveDrawerContentShellProps extends Omit<
  DrawerPrimitive.Popup.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly edge: EdgeDirection
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
  readonly open?: boolean | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Shared Drawer shell wrapping unmodified host `DrawerContent` unconditionally
 * inside `<Drawer.VirtualKeyboardProvider>` across all 4 Edge Directions:
 * - Preserves identical React tree depth so `Drawer ↔ Drawer` edge morphs never unmount.
 * - Attaches dynamic snap-point padding directly on `DrawerContent` (`Drawer.Popup`)
 *   because Base UI registers `--drawer-snap-point-offset` and `--drawer-swipe-movement-y`
 *   with `inherits: false`.
 * - Coordinates structured `*Body` scrolling and CSS `:has()` unstructured drop-in scrolling.
 * - Applies `max(env(safe-area-inset-bottom, 0px), var(--drawer-keyboard-inset, 0px))`
 *   on `edge === "bottom"` and `env(safe-area-inset-bottom, 0px)` on full-height
 *   lateral edges (`edge === "left"` / `"right"`) purely via CSS custom-property gating.
 */
export function ResponsiveDrawerContentShell({
  edge,
  showCloseButton = false,
  closeIcon,
  className,
  innerClassName,
  innerDataSlot = "responsive-overlay-inner",
  padUnstructured = false,
  open: openProp,
  warnMissingAccessibleName = true,
  componentName = "ResponsiveOverlay",
  finalFocus: finalFocusProp,
  ref,
  children,
  ...props
}: ResponsiveDrawerContentShellProps) {
  const overlayContext = useOptionalResponsiveOverlay()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
  const resolvedOpen = openProp ?? overlayContext?.state.open ?? true
  const resolvedFinalFocus = overlayContext
    ? overlayContext.meta.resolveFinalFocus(finalFocusProp)
    : finalFocusProp

  useAccessibleDialogNameWarning({
    open: resolvedOpen,
    popupRef,
    enabled: warnMissingAccessibleName,
    componentName,
  })

  return (
    <DrawerPrimitive.VirtualKeyboardProvider>
      <DrawerContent
        ref={mergedRef}
        data-surface="drawer"
        data-edge={edge}
        finalFocus={resolvedFinalFocus}
        className={cn(
          "motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none motion-reduce:data-ending-style:duration-0",
          "data-[edge=bottom]:data-snap-points:pb-[max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))]",
          "data-[edge=top]:data-snap-points:pt-[max(0px,calc(-1*var(--drawer-snap-point-offset,0px)-var(--drawer-swipe-movement-y,0px)))]",
          className,
        )}
        {...props}
      >
        <div
          data-slot={innerDataSlot}
          data-edge={edge}
          className={cn(
            RESPONSIVE_OVERLAY_INNER_CLASS,
            "[--responsive-overlay-default-bottom-inset:0px] data-[edge=bottom]:[--responsive-overlay-default-bottom-inset:max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))] data-[edge=left]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=right]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] [--responsive-overlay-resolved-bottom-inset:var(--responsive-overlay-bottom-inset,var(--responsive-overlay-default-bottom-inset,0px))] [:where(&)]:pb-(--responsive-overlay-unstructured-pb,var(--responsive-overlay-resolved-bottom-inset))",
            "[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]",
            padUnstructured &&
              RESPONSIVE_OVERLAY_UNSTRUCTURED_DRAWER_INNER_CLASS,
            innerClassName,
          )}
        >
          {children}
        </div>
        {showCloseButton ? (
          <ResponsiveOverlayCloseButton
            surface="drawer"
            closeIcon={closeIcon}
            className="group-data-[swipe-direction=left]/drawer-popup:end-5"
          />
        ) : null}
      </DrawerContent>
    </DrawerPrimitive.VirtualKeyboardProvider>
  )
}

export const DEFAULT_OVERLAY_CLOSE_ICON = (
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

const OVERLAY_DRAWER_CLOSE_CLASS =
  "absolute top-3 end-3 after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']"

const OVERLAY_SHEET_CLOSE_CLASS =
  "absolute top-3 end-3 after:content-none after:absolute after:top-1/2 after:left-1/2 after:size-full after:min-h-11 after:min-w-11 after:-translate-x-1/2 after:-translate-y-1/2 pointer-coarse:after:content-['']"

export const OVERLAY_SHEET_CLOSE_BUTTON_RENDER = (
  <Button
    variant="ghost"
    size="icon-sm"
    className={OVERLAY_SHEET_CLOSE_CLASS}
  />
)

const SHEET_MODAL_RTL_CLOSE_FLIP_CLASS =
  "rtl:[&>:where([data-slot=sheet-close].right-3)]:right-auto rtl:[&>:where([data-slot=sheet-close].right-3)]:left-3 rtl:[&>:where([data-slot=sheet-close].right-4)]:right-auto rtl:[&>:where([data-slot=sheet-close].right-4)]:left-4"

export interface ResponsiveOverlayCloseButtonProps {
  readonly surface: "drawer" | "sheet"
  readonly closeIcon?: ReactNode | undefined
  readonly className?: string | undefined
}

export function ResponsiveOverlayCloseButton({
  surface,
  closeIcon,
  className,
}: ResponsiveOverlayCloseButtonProps) {
  const button = (
    <Button
      variant="ghost"
      className={cn(
        surface === "drawer"
          ? OVERLAY_DRAWER_CLOSE_CLASS
          : OVERLAY_SHEET_CLOSE_CLASS,
        className,
      )}
      size="icon-sm"
    />
  )
  const content = (
    <>
      {closeIcon ?? DEFAULT_OVERLAY_CLOSE_ICON}
      <span className="sr-only">Close</span>
    </>
  )
  return surface === "drawer" ? (
    <DrawerClose render={button}>{content}</DrawerClose>
  ) : (
    <SheetClose render={button}>{content}</SheetClose>
  )
}

export interface ResponsiveNonModalSheetContentProps extends Omit<
  DialogPrimitive.Popup.Props,
  "className"
> {
  readonly className?: string | undefined
  readonly side?: EdgeDirection | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Approved ADR-0002 exception for non-modal Sheet reuse:
 * delegates to unmodified host `SheetContent` when `modal !== false`, and
 * renders zero-backdrop `DialogPrimitive.Portal` + `DialogPrimitive.Popup`
 * strictly when `modal === false`.
 */
export function ResponsiveNonModalSheetContent({
  side = "right",
  modal: modalProp,
  showCloseButton = true,
  closeIcon,
  open: openProp,
  warnMissingAccessibleName = true,
  componentName = "ResponsiveOverlay",
  finalFocus: finalFocusProp,
  className,
  children,
  ref,
  ...props
}: ResponsiveNonModalSheetContentProps) {
  const overlayContext = useOptionalResponsiveOverlay()
  const popupRef = useRef<HTMLDivElement | null>(null)
  const mergedRef = useMergedRefs(popupRef, ref)
  const resolvedModal = modalProp ?? overlayContext?.state.modal ?? true
  const resolvedOpen = openProp ?? overlayContext?.state.open ?? true
  const resolvedFinalFocus = overlayContext
    ? overlayContext.meta.resolveFinalFocus(finalFocusProp)
    : finalFocusProp
  const hasCustomCloseControl = closeIcon !== undefined

  useAccessibleDialogNameWarning({
    open: resolvedOpen,
    popupRef,
    enabled: warnMissingAccessibleName,
    componentName,
  })

  const customCloseButton = showCloseButton ? (
    <ResponsiveOverlayCloseButton surface="sheet" closeIcon={closeIcon} />
  ) : null

  if (resolvedModal !== false) {
    return (
      <SheetContent
        ref={mergedRef}
        side={side}
        showCloseButton={hasCustomCloseControl ? false : showCloseButton}
        finalFocus={resolvedFinalFocus}
        className={cn(
          "motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none",
          !hasCustomCloseControl && SHEET_MODAL_RTL_CLOSE_FLIP_CLASS,
          className,
        )}
        {...props}
      >
        {children}
        {hasCustomCloseControl ? customCloseButton : null}
      </SheetContent>
    )
  }

  return (
    <DialogPrimitive.Portal data-slot="sheet-portal">
      <DialogPrimitive.Popup
        ref={mergedRef}
        data-slot="sheet-content"
        data-side={side}
        finalFocus={resolvedFinalFocus}
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out motion-reduce:transition-none motion-reduce:duration-0 motion-reduce:animate-none data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          className,
        )}
        {...props}
      >
        {children}
        {customCloseButton}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}

export interface ResponsiveSheetContentShellProps extends Omit<
  ResponsiveNonModalSheetContentProps,
  "side"
> {
  readonly edge: EdgeDirection
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
}

/**
 * Shared Sheet shell mirroring `ResponsiveDrawerContentShell`:
 * - Wraps `ResponsiveNonModalSheetContent` (delegating to unmodified host `SheetContent`
 *   when modal, and rendering zero-backdrop Sheet when non-modal).
 * - Applies `max-h-dvh`, stamps `data-surface="sheet"` and `data-edge={edge}`,
 *   and coordinates structured `*Body` vs unstructured scrolling with CSS-gated
 *   bottom safe-area clearance (`edge === "bottom" | "left" | "right"`).
 */
export function ResponsiveSheetContentShell({
  edge,
  className,
  innerClassName,
  innerDataSlot = "responsive-overlay-inner",
  padUnstructured = false,
  modal,
  showCloseButton = true,
  closeIcon,
  open,
  warnMissingAccessibleName = true,
  componentName = "ResponsiveOverlay",
  finalFocus,
  ref,
  children,
  ...props
}: ResponsiveSheetContentShellProps) {
  return (
    <ResponsiveNonModalSheetContent
      ref={ref}
      side={edge}
      modal={modal}
      showCloseButton={showCloseButton}
      closeIcon={closeIcon}
      open={open}
      warnMissingAccessibleName={warnMissingAccessibleName}
      componentName={componentName}
      finalFocus={finalFocus}
      data-surface="sheet"
      data-edge={edge}
      className={cn("max-h-dvh", className)}
      {...props}
    >
      <div
        data-slot={innerDataSlot}
        data-surface="sheet"
        data-edge={edge}
        className={cn(
          RESPONSIVE_OVERLAY_INNER_CLASS,
          "[--responsive-overlay-default-bottom-inset:0px] data-[edge=bottom]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=left]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] data-[edge=right]:[--responsive-overlay-default-bottom-inset:env(safe-area-inset-bottom,0px)] [--responsive-overlay-resolved-bottom-inset:var(--responsive-overlay-bottom-inset,var(--responsive-overlay-default-bottom-inset,0px))] [:where(&)]:pb-(--responsive-overlay-unstructured-pb,var(--responsive-overlay-resolved-bottom-inset))",
          "[&:has([data-responsive-picker-frame])]:[--responsive-overlay-bottom-inset:0px]",
          padUnstructured && RESPONSIVE_OVERLAY_UNSTRUCTURED_SHEET_INNER_CLASS,
          innerClassName,
        )}
      >
        {children}
      </div>
    </ResponsiveNonModalSheetContent>
  )
}

export interface ResponsiveAdaptedOverlayRootProps<Payload = unknown> {
  readonly surface: "drawer" | "sheet"
  readonly open: boolean
  readonly modal?: OverlayModalMode | undefined
  readonly swipeDirection?: DrawerSwipeDirection | undefined
  readonly showSwipeHandle?: boolean | undefined
  readonly drawerDisablePointerDismissal?: boolean | undefined
  readonly sheetDisablePointerDismissal?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails:
          | DrawerPrimitive.Root.ChangeEventDetails
          | DialogPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onDrawerOpenChange?:
    | ((
        open: boolean,
        eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onSheetOpenChange?:
    | ((
        open: boolean,
        eventDetails: DialogPrimitive.Root.ChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly drawerHandle?: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle?: DialogPrimitive.Handle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly snapPointsProps?: DrawerSnapPointsConfig | undefined
  readonly children: ReactNode
}

export function ResponsiveAdaptedOverlayRoot<Payload = unknown>({
  surface,
  open,
  modal,
  swipeDirection = "down",
  showSwipeHandle,
  drawerDisablePointerDismissal,
  sheetDisablePointerDismissal,
  onOpenChange,
  onDrawerOpenChange,
  onSheetOpenChange,
  onOpenChangeComplete,
  actionsRef,
  drawerHandle,
  sheetHandle,
  triggerId,
  defaultTriggerId,
  snapPointsProps,
  children,
}: ResponsiveAdaptedOverlayRootProps<Payload>) {
  if (surface === "drawer") {
    return (
      <Drawer
        open={open}
        modal={modal}
        swipeDirection={swipeDirection}
        showSwipeHandle={showSwipeHandle}
        disablePointerDismissal={drawerDisablePointerDismissal}
        onOpenChange={onDrawerOpenChange ?? onOpenChange}
        onOpenChangeComplete={onOpenChangeComplete}
        actionsRef={actionsRef}
        handle={drawerHandle}
        triggerId={triggerId}
        defaultTriggerId={defaultTriggerId}
        snapPoints={snapPointsProps?.snapPoints}
        snapPoint={snapPointsProps?.snapPoint}
        defaultSnapPoint={snapPointsProps?.defaultSnapPoint}
        onSnapPointChange={snapPointsProps?.onSnapPointChange}
        snapToSequentialPoints={snapPointsProps?.snapToSequentialPoints}
      >
        {children}
      </Drawer>
    )
  }

  return (
    <Sheet
      open={open}
      modal={modal}
      disablePointerDismissal={sheetDisablePointerDismissal}
      onOpenChange={onSheetOpenChange ?? onOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      actionsRef={actionsRef}
      handle={sheetHandle}
      triggerId={triggerId}
      defaultTriggerId={defaultTriggerId}
    >
      {children}
    </Sheet>
  )
}

export type UseOverlaySurfaceHandlesOptions<
  Payload = unknown,
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    OverlayPrimitiveHandleLike<Payload>,
> =
  | {
      readonly handle: ResponsiveOverlayHandle<Payload> | undefined
      readonly bridge: OverlayPrimitiveHandleBridge<Payload>
      readonly surface: string
      readonly nativeHandle?: TNativeHandle | undefined
      readonly anchored: true
      readonly inlineTriggerIds?: readonly string[] | undefined
    }
  | {
      readonly handle: ResponsiveOverlayHandle<Payload> | undefined
      readonly bridge: OverlayPrimitiveHandleBridge<Payload>
      readonly surface: string
      readonly nativeHandle?: OverlayPrimitiveHandleLike<Payload> | undefined
      readonly anchored?: false | undefined
      readonly inlineTriggerIds?: readonly string[] | undefined
    }

export function useOverlaySurfaceHandles<
  Payload = unknown,
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    OverlayPrimitiveHandleLike<Payload>,
>(
  options: UseOverlaySurfaceHandlesOptions<Payload, TNativeHandle>,
): {
  readonly drawerHandle: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<Payload> | undefined
} {
  const { handle, bridge, surface, inlineTriggerIds } = options
  const drawerHandle = getDrawerPrimitiveHandle(handle, surface === "drawer")
  const sheetHandle = getSheetPrimitiveHandle(handle, surface === "sheet")
  const resolvedInlineTriggerIds = inlineTriggerIds ?? EMPTY_INLINE_TRIGGER_IDS

  useSyncOverlayPrimitiveHandle(
    bridge,
    options.anchored
      ? {
          anchored: true,
          activeHandle:
            options.nativeHandle ?? drawerHandle ?? sheetHandle ?? null,
          inlineTriggerIds: resolvedInlineTriggerIds,
        }
      : {
          anchored: false,
          activeHandle:
            options.nativeHandle ?? drawerHandle ?? sheetHandle ?? null,
          inlineTriggerIds: resolvedInlineTriggerIds,
        },
  )

  return { drawerHandle, sheetHandle }
}

export interface UseAnchoredOverlayControllerOptions<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    AnchoredOverlayPrimitiveHandleLike<Payload>,
> extends Omit<
  UseResponsiveOverlayControllerOptions<
    S,
    TEventDetails,
    Payload,
    TBreakpoint,
    TResolvedSurface
  >,
  "primitiveHandleAdapter" | "registerInlineTrigger"
> {
  readonly isAnchoredSurface?:
    ((surface: TResolvedSurface) => boolean) | undefined
  readonly getNativeHandle: (
    handle: ResponsiveOverlayHandle<Payload>,
    surface: TResolvedSurface,
  ) => TNativeHandle | undefined
}

export interface AnchoredOverlayControllerResult<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TResolvedSurface extends string = S | "drawer" | "sheet",
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    AnchoredOverlayPrimitiveHandleLike<Payload>,
> {
  readonly controller: ResponsiveOverlayControllerResult<
    S,
    TEventDetails,
    Payload,
    TResolvedSurface
  >
  readonly nativeHandle: TNativeHandle | undefined
  readonly drawerHandle: DrawerPrimitive.Handle<Payload> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<Payload> | undefined
  readonly isAnchoredSurface: boolean
  readonly anchoredOpen: boolean
  readonly anchoredTriggerId: string | null | undefined
}

function noopSubscribe(): () => void {
  return () => {}
}

function getZeroTriggerCount(): number {
  return 0
}

/**
 * Shared anchored-overlay runtime unifying `ResponsivePopover`,
 * `ResponsiveDropdownMenu`, and `ResponsiveHoverCard` detached handle
 * orchestration, inline trigger registration, primitive handle bridging, and
 * unanchored native-surface closing guards.
 */
export function useAnchoredOverlayController<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
  TResolvedSurface extends string = S | "drawer" | "sheet",
  TNativeHandle extends AnchoredOverlayPrimitiveHandleLike<Payload> =
    AnchoredOverlayPrimitiveHandleLike<Payload>,
>({
  isAnchoredSurface: isAnchoredSurfaceProp,
  getNativeHandle,
  handle,
  componentName = "ResponsiveOverlay",
  nativeSurface,
  ...controllerOptions
}: UseAnchoredOverlayControllerOptions<
  S,
  TEventDetails,
  Payload,
  TBreakpoint,
  TResolvedSurface,
  TNativeHandle
>): AnchoredOverlayControllerResult<
  S,
  TEventDetails,
  Payload,
  TResolvedSurface,
  TNativeHandle
> {
  const { inlineTriggerIds, registerInlineTrigger } = useInlineTriggerRegistry()
  const primitiveHandleBridge = useOverlayPrimitiveHandleBridge<Payload>(handle)

  const controller = useResponsiveOverlayController<
    S,
    TEventDetails,
    Payload,
    TBreakpoint,
    TResolvedSurface
  >({
    ...controllerOptions,
    nativeSurface,
    handle,
    componentName,
    primitiveHandleAdapter: primitiveHandleBridge.adapter,
    registerInlineTrigger:
      handle !== undefined ? registerInlineTrigger : undefined,
  })

  const surface: TResolvedSurface = controller.contextValue.state.surface
  const isAnchoredSurface =
    isAnchoredSurfaceProp !== undefined
      ? isAnchoredSurfaceProp(surface)
      : String(surface) === String(nativeSurface)

  const watchHandleTriggers =
    handle !== undefined && isAnchoredSurface && controller.open
  const triggerCount = useSyncExternalStore(
    watchHandleTriggers ? handle.subscribe : noopSubscribe,
    watchHandleTriggers
      ? () => handle.getSnapshot().triggerCount
      : getZeroTriggerCount,
    getZeroTriggerCount,
  )

  const nativeHandle =
    handle !== undefined && isAnchoredSurface
      ? getNativeHandle(handle, surface)
      : undefined

  const { drawerHandle, sheetHandle } = useOverlaySurfaceHandles(
    isAnchoredSurface
      ? {
          handle,
          bridge: primitiveHandleBridge,
          surface,
          nativeHandle,
          anchored: true,
          inlineTriggerIds,
        }
      : {
          handle,
          bridge: primitiveHandleBridge,
          surface,
          anchored: false,
          inlineTriggerIds,
        },
  )

  const { resolvedAnchorTriggerId, canAnchor } = useAnchoredNativeTriggerGuard({
    handle,
    triggerCount,
    isAnchoredSurface,
    open: controller.open,
    triggerId: controller.triggerId,
    inlineTriggerIds,
    closeOverlay: controller.contextValue.actions.close,
    componentName,
    surfaceName: surface,
  })

  const anchoredOpen = isAnchoredSurface && !canAnchor ? false : controller.open
  const anchoredTriggerId =
    handle !== undefined ? resolvedAnchorTriggerId : controller.triggerId

  return {
    controller,
    nativeHandle,
    drawerHandle,
    sheetHandle,
    isAnchoredSurface,
    anchoredOpen,
    anchoredTriggerId,
  }
}

export function ResponsiveAdaptedOverlayHeader({
  surface,
  edge,
  className,
  ...props
}: ComponentProps<"div"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  return surface === "drawer" ? (
    <DrawerHeader
      data-surface="drawer"
      data-edge={resolvedEdge}
      className={className}
      {...props}
    />
  ) : (
    <SheetHeader
      data-surface="sheet"
      data-edge={resolvedEdge}
      className={cn("shrink-0", className)}
      {...props}
    />
  )
}

/**
 * Synchronizes a stock-delegating Base UI `Title` component's `id` prop with
 * custom `render` DOM `id` overrides (both element-form and function-form) so
 * Base UI's `titleElementId` (`aria-labelledby`) matches the rendered DOM node
 * without feeding the derived DOM `id` back into function-form `render` props
 * (`Coding Standards` §4).
 */
export function useSyncedOverlayTitleProps<
  TRender extends
    ReactElement | ComponentRenderFn<HTMLProps, never> | undefined,
>({
  render,
  id,
  ref,
}: {
  readonly render?: TRender
  readonly id?: string | undefined
  readonly ref?: Ref<HTMLHeadingElement> | undefined
}): {
  readonly id?: string | undefined
  readonly render: TRender
  readonly ref: (node: HTMLHeadingElement | null) => () => void
} {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<HTMLHeadingElement>({
    render,
    id,
    ref,
  })

  let effectiveRender: TRender = render as TRender
  if (syncedId !== fallbackId) {
    if (typeof render === "function") {
      effectiveRender = ((renderProps: HTMLProps, state: never) =>
        render({ ...renderProps, id: fallbackId }, state)) as TRender
    } else if (isValidElement(render)) {
      effectiveRender = cloneElement(
        render as ReactElement<{ readonly id?: string | undefined }>,
        { id: fallbackId },
      ) as TRender
    }
  }

  const resolvedId = render === undefined ? id : syncedId

  return {
    ...(resolvedId !== undefined ? { id: resolvedId } : {}),
    render: effectiveRender,
    ref: mergedRef,
  }
}

export function ResponsiveAdaptedOverlayTitle({
  surface,
  edge,
  id,
  render,
  ref,
  ...props
}: DrawerPrimitive.Title.Props & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  const syncedTitleProps = useSyncedOverlayTitleProps({ render, id, ref })
  return surface === "drawer" ? (
    <DrawerTitle
      data-surface="drawer"
      data-edge={resolvedEdge}
      {...props}
      {...syncedTitleProps}
    />
  ) : (
    <SheetTitle
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...props}
      {...syncedTitleProps}
    />
  )
}

export function ResponsiveAdaptedOverlayDescription({
  surface,
  edge,
  ...props
}: DrawerPrimitive.Description.Props & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  return surface === "drawer" ? (
    <DrawerDescription
      data-surface="drawer"
      data-edge={resolvedEdge}
      {...props}
    />
  ) : (
    <SheetDescription
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...props}
    />
  )
}

export function ResponsiveAdaptedOverlayFooter({
  surface,
  edge,
  showCloseButton = false,
  className,
  children,
  ...props
}: ComponentProps<"div"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly showCloseButton?: boolean | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  return surface === "drawer" ? (
    <DrawerFooter
      data-surface="drawer"
      data-edge={resolvedEdge}
      className={className}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <DrawerClose render={<Button variant="outline" />}>Close</DrawerClose>
      ) : null}
    </DrawerFooter>
  ) : (
    <SheetFooter
      data-surface="sheet"
      data-edge={resolvedEdge}
      className={cn("shrink-0", className)}
      {...props}
    >
      {children}
      {showCloseButton ? (
        <SheetClose render={<Button variant="outline" />}>Close</SheetClose>
      ) : null}
    </SheetFooter>
  )
}

export function ResponsiveAdaptedOverlayClose({
  surface,
  edge,
  ...props
}: DrawerPrimitive.Close.Props & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
}) {
  const { defaultEdge } = useResponsiveConfig()
  const resolvedEdge = resolveSurfaceEdge(surface, edge, defaultEdge)
  return surface === "drawer" ? (
    <DrawerClose data-surface="drawer" data-edge={resolvedEdge} {...props} />
  ) : (
    <SheetClose
      data-surface="sheet"
      data-edge={resolvedEdge}
      {...(props as DialogPrimitive.Close.Props)}
    />
  )
}

export function ResponsiveAdaptedOverlayTrigger<Payload = unknown>({
  surface,
  edge,
  handle,
  payload,
  id,
  ref,
  ...props
}: Omit<DrawerPrimitive.Trigger.Props<Payload>, "handle"> & {
  readonly surface: "drawer" | "sheet"
  readonly edge: EdgeDirection | undefined
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
}) {
  if (surface === "drawer") {
    return (
      <DrawerTrigger
        ref={ref}
        id={id}
        handle={getDrawerPrimitiveHandle(handle, true)}
        payload={payload}
        data-surface="drawer"
        data-edge={edge}
        {...props}
      />
    )
  }

  return (
    <SheetTrigger
      ref={ref}
      id={id}
      handle={getSheetPrimitiveHandle(handle, true)}
      payload={payload}
      data-surface="sheet"
      data-edge={edge}
      {...(props as Omit<DialogPrimitive.Trigger.Props<Payload>, "handle">)}
    />
  )
}
