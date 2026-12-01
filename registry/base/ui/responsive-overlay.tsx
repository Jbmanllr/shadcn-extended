"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { DrawerContent } from "@/components/ui/drawer"
import { useResponsiveConfig } from "@/components/ui/responsive-provider"
import { SheetContent } from "@/components/ui/sheet"
import { useResponsiveSurface } from "@/hooks/use-responsive-surface"
import {
  compileResponsiveTable,
  type Breakpoint,
  type CompiledResponsiveTable,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveInput,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import {
  useResponsiveOverlayHandleSnapshot,
  type ResponsiveOverlayHandle,
  type ResponsiveOverlayHandleRootBridge,
  type ResponsiveOverlayPayloadRenderFn,
} from "@/lib/responsive-overlay-handle"

declare const process: { readonly env: { readonly NODE_ENV?: string } }

export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

export function isDevEnvironment(): boolean {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return false
  }
}

/**
 * Pure anchor resolver shared by anchored overlays (Popover, DropdownMenu) for
 * detached `ResponsiveOverlayHandle` usage:
 * - When `requestedTriggerId` is provided, requires it to be mounted.
 * - When unanchored (`null` / `undefined`), falls back to a lone mounted inline
 *   trigger or lone mounted detached trigger; returns `null` when absent or
 *   ambiguous so anchored overlays close gracefully instead of letting Base UI throw.
 */
export function resolveAnchoredTriggerId(
  requestedTriggerId: string | null | undefined,
  detachedTriggerIds: readonly string[],
  inlineTriggerIds: readonly string[],
): string | null {
  const mounted = new Set<string>([...inlineTriggerIds, ...detachedTriggerIds])

  if (
    requestedTriggerId !== null &&
    requestedTriggerId !== undefined &&
    requestedTriggerId.length > 0
  ) {
    return mounted.has(requestedTriggerId) ? requestedTriggerId : null
  }

  if (inlineTriggerIds.length === 1) {
    return inlineTriggerIds[0] ?? null
  }

  if (inlineTriggerIds.length === 0 && detachedTriggerIds.length === 1) {
    return detachedTriggerIds[0] ?? null
  }

  return null
}

export interface InlineTriggerRegistry {
  readonly inlineTriggerIds: readonly string[]
  readonly inlineTriggerIdsRef: RefObject<readonly string[]>
  readonly registerInlineTrigger: (inlineId: string) => () => void
}

/**
 * Tracks mounted inline trigger ids for anchored overlays that also accept a
 * detached `ResponsiveOverlayHandle`.
 */
export function useInlineTriggerRegistry(): InlineTriggerRegistry {
  const [inlineTriggerIds, setInlineTriggerIds] = useState<readonly string[]>(
    () => [],
  )
  const inlineTriggerIdsRef = useRef<readonly string[]>(inlineTriggerIds)

  const registerInlineTrigger = useCallback((inlineId: string) => {
    setInlineTriggerIds((previous) => {
      if (previous.includes(inlineId)) {
        return previous
      }
      const next = [...previous, inlineId]
      inlineTriggerIdsRef.current = next
      return next
    })
    return () => {
      setInlineTriggerIds((previous) => {
        if (!previous.includes(inlineId)) {
          return previous
        }
        const next = previous.filter((id) => id !== inlineId)
        inlineTriggerIdsRef.current = next
        return next
      })
    }
  }, [])

  return {
    inlineTriggerIds,
    inlineTriggerIdsRef,
    registerInlineTrigger,
  }
}

/**
 * Structural subset shared by every Base UI `Root.ChangeEventDetails` union
 * (`Dialog`, `Drawer`, `Popover`, `Menu`, `AlertDialog`).
 */
export interface ResponsiveOverlayChangeEventDetails {
  readonly reason: string
  readonly event: Event
  cancel(): void
  allowPropagation(): void
  readonly isCanceled: boolean
  readonly isPropagationAllowed: boolean
  readonly trigger?: Element | undefined
}

export type ResponsiveOverlayFinalFocus =
  DialogPrimitive.Popup.Props["finalFocus"]

export type DrawerSnapPoint = number | string

export interface DrawerSnapPointsConfig {
  readonly snapPoints?: DrawerSnapPoint[] | undefined
  readonly snapPoint?: DrawerSnapPoint | null | undefined
  readonly defaultSnapPoint?: DrawerSnapPoint | null | undefined
  readonly onSnapPointChange?:
    DrawerPrimitive.Root.Props["onSnapPointChange"] | undefined
  readonly snapToSequentialPoints?: boolean | undefined
}

export interface ResolvedDrawerSnapPointsResult {
  readonly snapPointsProps: DrawerSnapPointsConfig
  readonly hasVerticalDrawerBreakpoint: boolean
  readonly shouldWarnNoVerticalDrawer: boolean
}

const EMPTY_SNAP_POINTS_PROPS: DrawerSnapPointsConfig = Object.freeze({
  snapPoints: undefined,
  snapPoint: undefined,
  defaultSnapPoint: undefined,
  onSnapPointChange: undefined,
  snapToSequentialPoints: undefined,
})

function isOverlayModalMode(value: unknown): value is OverlayModalMode {
  return typeof value === "boolean" || value === "trap-focus"
}

/**
 * Resolves a scalar `modal` value or per-Surface `modal` map in O(1) time.
 */
export function resolveSurfaceModal<S extends string>(
  modal: ResponsiveModalProp<S> | undefined,
  surface: NoInfer<S>,
  defaults: Readonly<Record<S, OverlayModalMode>>,
): OverlayModalMode
export function resolveSurfaceModal<S extends string>(
  modal: ResponsiveModalProp<S> | undefined,
  surface: S,
  defaults: OverlayModalMode | Readonly<Record<S, OverlayModalMode>>,
): OverlayModalMode
export function resolveSurfaceModal<S extends string>(
  modal: ResponsiveModalProp<S> | undefined,
  surface: S,
  defaults: OverlayModalMode | Readonly<Record<S, OverlayModalMode>>,
): OverlayModalMode {
  const surfaceDefault: OverlayModalMode = isOverlayModalMode(defaults)
    ? defaults
    : defaults[surface]

  if (modal === undefined) {
    return surfaceDefault
  }
  if (isOverlayModalMode(modal)) {
    return modal
  }
  return modal[surface] ?? surfaceDefault
}

/**
 * Returns true when an Edge Direction operates along the vertical axis
 * (`"bottom"` or `"top"`), where Base UI `Drawer` supports `snapPoints`.
 */
export function isVerticalEdge(edge: EdgeDirection): boolean {
  return edge === "bottom" || edge === "top"
}

/**
 * Returns true if at least one Breakpoint in `compiled.table` resolves to a
 * vertical Drawer (`edge === "bottom" | "top"`).
 */
export function hasVerticalDrawerInTable<S extends string>(
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
): boolean {
  for (const variant of Object.values(compiled.table)) {
    if (
      variant.surface === "drawer" &&
      "edge" in variant &&
      isVerticalEdge(variant.edge)
    ) {
      return true
    }
  }
  return false
}

/**
 * Pure vertical-only `snapPoints` guard:
 * - Forwards `snapPoints*` only when `resolved` is a vertical Drawer (`"bottom"` or `"top"`).
 * - Strips all `snapPoints*` props to `undefined` on horizontal Drawer edges or non-Drawer Surfaces.
 * - Flags `shouldWarnNoVerticalDrawer` only when `snapPoints` is non-empty and no configured
 *   Breakpoint in `compiled` resolves to a vertical Drawer edge.
 */
export function resolveDrawerSnapPoints<S extends string>(
  drawerSnapConfig: DrawerSnapPointsConfig | undefined,
  resolved: ResolvedSurfaceVariant<S>,
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
): ResolvedDrawerSnapPointsResult {
  const hasConfiguredSnapPoints =
    drawerSnapConfig?.snapPoints != null &&
    drawerSnapConfig.snapPoints.length > 0

  const hasVertical = hasVerticalDrawerInTable(compiled)

  if (!hasConfiguredSnapPoints) {
    return {
      snapPointsProps: EMPTY_SNAP_POINTS_PROPS,
      hasVerticalDrawerBreakpoint: hasVertical,
      shouldWarnNoVerticalDrawer: false,
    }
  }

  if (
    resolved.surface === "drawer" &&
    "edge" in resolved &&
    isVerticalEdge(resolved.edge)
  ) {
    return {
      snapPointsProps: {
        snapPoints: drawerSnapConfig.snapPoints,
        snapPoint: drawerSnapConfig.snapPoint,
        defaultSnapPoint: drawerSnapConfig.defaultSnapPoint,
        onSnapPointChange: drawerSnapConfig.onSnapPointChange,
        snapToSequentialPoints: drawerSnapConfig.snapToSequentialPoints,
      },
      hasVerticalDrawerBreakpoint: hasVertical,
      shouldWarnNoVerticalDrawer: false,
    }
  }

  return {
    snapPointsProps: EMPTY_SNAP_POINTS_PROPS,
    hasVerticalDrawerBreakpoint: hasVertical,
    shouldWarnNoVerticalDrawer: !hasVertical,
  }
}

/**
 * Emits a one-time development warning when `snapPoints` are configured on a
 * responsive overlay whose Breakpoint table never resolves to a vertical Drawer.
 */
export function useDrawerSnapPointsGuard<S extends string>(
  drawerSnapConfig: DrawerSnapPointsConfig | undefined,
  resolved: ResolvedSurfaceVariant<S>,
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
  componentName = "ResponsiveOverlay",
): DrawerSnapPointsConfig {
  const warnedRef = useRef(false)
  const result = resolveDrawerSnapPoints(drawerSnapConfig, resolved, compiled)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !result.shouldWarnNoVerticalDrawer ||
      warnedRef.current
    ) {
      return
    }
    warnedRef.current = true
    console.warn(
      `[shadcn-extended] ${componentName}: \`snapPoints\` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. \`snapPoints\` props have been ignored.`,
    )
  }, [componentName, result.shouldWarnNoVerticalDrawer])

  // Keep uncontrolled `defaultSnapPoint` stable across live vertical ↔ horizontal
  // Drawer morphs so Base UI's `useControlled` does not warn when `snapPoints`
  // suspends to `undefined` on horizontal edges (`snapPoints: undefined` disables
  // snap-point behavior completely in both Base UI and host `Drawer`).
  if (
    result.snapPointsProps.snapPoints === undefined &&
    result.hasVerticalDrawerBreakpoint &&
    drawerSnapConfig?.snapPoints != null &&
    drawerSnapConfig.snapPoints.length > 0 &&
    drawerSnapConfig.snapPoint === undefined
  ) {
    return {
      ...result.snapPointsProps,
      defaultSnapPoint:
        drawerSnapConfig.defaultSnapPoint ?? drawerSnapConfig.snapPoints[0],
    }
  }

  return result.snapPointsProps
}

/**
 * Checks whether a dialog-role popup element exposes a non-empty `aria-label`
 * or `aria-labelledby` attribute.
 */
export function hasAccessibleDialogName(element: Element): boolean {
  const ariaLabel = element.getAttribute("aria-label")
  if (ariaLabel !== null && ariaLabel.trim().length > 0) {
    return true
  }
  const ariaLabelledBy = element.getAttribute("aria-labelledby")
  if (ariaLabelledBy !== null && ariaLabelledBy.trim().length > 0) {
    return true
  }
  return false
}

export interface UseAccessibleDialogNameWarningOptions {
  readonly open: boolean
  readonly popupRef: RefObject<HTMLElement | null>
  readonly enabled?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Dev-only accessible-name check: warns at most once per mounted overlay when
 * an open `role="dialog"` / `role="alertdialog"` popup has neither `aria-label`
 * nor `aria-labelledby`, without injecting hardcoded English fallback text.
 */
export function useAccessibleDialogNameWarning({
  open,
  popupRef,
  enabled = true,
  componentName = "ResponsiveOverlay",
}: UseAccessibleDialogNameWarningOptions): void {
  const warnedRef = useRef(false)

  useEffect(() => {
    if (!isDevEnvironment() || !open || !enabled || warnedRef.current) {
      return
    }

    const check = () => {
      if (warnedRef.current) {
        return
      }
      const element = popupRef.current
      if (!element) {
        return
      }
      const role = element.getAttribute("role")
      if (role !== "dialog" && role !== "alertdialog") {
        return
      }
      if (!hasAccessibleDialogName(element)) {
        warnedRef.current = true
        console.warn(
          `[shadcn-extended] ${componentName}: Open ${role} popup is missing an accessible name. Render a Title component or provide \`aria-label\` / \`aria-labelledby\` on Content.`,
        )
      }
    }

    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(check)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }

    check()
    return undefined
  }, [componentName, enabled, open, popupRef])
}

/**
 * Merges multiple React 19 callback or object refs into a single callback ref.
 */
export function mergeRefs<T>(
  ...refs: ReadonlyArray<Ref<T> | undefined>
): (value: T | null) => void {
  return (value: T | null) => {
    for (const ref of refs) {
      if (ref == null) {
        continue
      }
      if (typeof ref === "function") {
        ref(value)
      } else {
        ref.current = value
      }
    }
  }
}

export interface ResponsiveOverlayPrimitiveActions {
  readonly unmount: () => void
  readonly close: () => void
}

function createImperativeCloseEventDetails<
  TEventDetails extends ResponsiveOverlayChangeEventDetails,
>(): TEventDetails {
  let canceled = false
  let propagationAllowed = false
  const details: ResponsiveOverlayChangeEventDetails & {
    preventUnmountOnClose: () => void
  } = {
    reason: "imperative-action",
    event: new Event("close"),
    cancel() {
      canceled = true
    },
    allowPropagation() {
      propagationAllowed = true
    },
    preventUnmountOnClose() {},
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
  return details as unknown as TEventDetails
}

export interface UseDetachedOverlayTriggerOptions<
  Payload = unknown,
  TElement extends HTMLElement = HTMLElement,
> {
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly id: string | undefined
  readonly payload: Payload | undefined
  readonly overlayContext: ResponsiveOverlayContextValue | null
  readonly userRef: Ref<TElement> | undefined
  readonly registerInlineTrigger?:
    ((triggerId: string) => () => void) | undefined
}

export interface UseDetachedOverlayTriggerResult<
  TElement extends HTMLElement = HTMLElement,
> {
  readonly triggerId: string | undefined
  readonly triggerRef: (node: TElement | null) => void
  readonly isDetached: boolean
}

/**
 * Shared leak-free trigger registration hook for all responsive overlays:
 * - Tracks and invokes the latest `registerTrigger` cleanup across re-renders,
 *   prop changes, surface swaps, StrictMode double-invocations, and unmounts
 *   so `handle.getTriggerIds()` never retains stale IDs or leaked DOM nodes.
 * - Registers inline trigger IDs when an anchored overlay also uses a handle.
 * - Captures inline trigger DOM elements for post-swap `finalFocus`.
 */
export function useDetachedOverlayTrigger<
  Payload = unknown,
  TElement extends HTMLElement = HTMLElement,
>({
  handle,
  id,
  payload,
  overlayContext,
  userRef,
  registerInlineTrigger,
}: UseDetachedOverlayTriggerOptions<
  Payload,
  TElement
>): UseDetachedOverlayTriggerResult<TElement> {
  const generatedId = useId()
  const elementRef = useRef<TElement | null>(null)
  const activeUnregisterRef = useRef<(() => void) | null>(null)

  const isDetached = handle !== undefined
  const needsStableInlineId = !isDetached && registerInlineTrigger !== undefined
  const resolvedId =
    id ?? (isDetached || needsStableInlineId ? generatedId : undefined)

  useIsomorphicLayoutEffect(() => {
    if (!isDetached || handle === undefined || resolvedId === undefined) {
      activeUnregisterRef.current?.()
      activeUnregisterRef.current = null
      return
    }
    activeUnregisterRef.current?.()
    activeUnregisterRef.current = handle.registerTrigger(resolvedId, {
      payload,
      element: elementRef.current,
    })
    return () => {
      activeUnregisterRef.current?.()
      activeUnregisterRef.current = null
    }
  }, [handle, isDetached, payload, resolvedId])

  useIsomorphicLayoutEffect(() => {
    if (
      isDetached ||
      registerInlineTrigger === undefined ||
      resolvedId === undefined
    ) {
      return
    }
    return registerInlineTrigger(resolvedId)
  }, [isDetached, registerInlineTrigger, resolvedId])

  const attachElementRef = useCallback(
    (node: TElement | null) => {
      elementRef.current = node
      if (!isDetached && overlayContext !== null) {
        overlayContext.actions.setTriggerElement(node)
      }
      if (isDetached && handle !== undefined && resolvedId !== undefined) {
        activeUnregisterRef.current?.()
        activeUnregisterRef.current =
          node !== null
            ? handle.registerTrigger(resolvedId, {
                payload,
                element: node,
              })
            : null
      }
    },
    [handle, isDetached, overlayContext, payload, resolvedId],
  )

  const triggerRef = useCallback(
    (node: TElement | null) => {
      mergeRefs<TElement>(attachElementRef, userRef)(node)
    },
    [attachElementRef, userRef],
  )

  return {
    triggerId: resolvedId,
    triggerRef,
    isDetached,
  }
}

export interface ResponsiveOverlayState<
  S extends string = string,
  Payload = unknown,
> {
  readonly resolved: ResolvedSurfaceVariant<S>
  readonly surface: S
  readonly edge: EdgeDirection | undefined
  readonly swipeDirection: DrawerSwipeDirection | undefined
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface ResponsiveOverlayActions {
  readonly setOpen: (open: boolean) => void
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
}

export interface ResponsiveOverlayContextValue<
  S extends string = string,
  Payload = unknown,
> {
  readonly state: ResponsiveOverlayState<S, Payload>
  readonly actions: ResponsiveOverlayActions
  readonly meta: ResponsiveOverlayMeta<Payload>
}

export const ResponsiveOverlayContext =
  createContext<ResponsiveOverlayContextValue | null>(null)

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
  return (
    <ResponsiveOverlayContext
      value={value as ResponsiveOverlayContextValue<string, unknown>}
    >
      {children}
    </ResponsiveOverlayContext>
  )
}

export interface UseResponsiveOverlayControllerOptions<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> {
  readonly responsive?: ResponsiveInput<S, TBreakpoint> | undefined
  readonly nativeSurface: S
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    ((open: boolean, eventDetails: TEventDetails) => void) | undefined
  readonly modal?: ResponsiveModalProp<S | "drawer"> | undefined
  readonly defaultModal:
    OverlayModalMode | Readonly<Record<S | "drawer", OverlayModalMode>>
  readonly handle?: ResponsiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly drawerSnapPoints?: DrawerSnapPointsConfig | undefined
  readonly componentName?: string | undefined
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly closePrimitive?: (() => boolean) | undefined
  readonly primitiveHandleAdapter?:
    ResponsiveOverlayHandleRootBridge<Payload> | undefined
}

export interface ResponsiveOverlayControllerResult<
  S extends string,
  TEventDetails extends ResponsiveOverlayChangeEventDetails =
    ResponsiveOverlayChangeEventDetails,
  Payload = unknown,
> {
  readonly resolved: ResolvedSurfaceVariant<S | "drawer">
  readonly compiled: CompiledResponsiveTable<
    S | "drawer",
    Readonly<Record<string, string>>
  >
  readonly open: boolean
  readonly modal: OverlayModalMode
  readonly snapPointsProps: DrawerSnapPointsConfig
  readonly triggerId: string | null | undefined
  readonly payload: Payload | undefined
  readonly actionsRef: RefObject<ResponsiveOverlayPrimitiveActions | null>
  readonly onOpenChange: (open: boolean, eventDetails: TEventDetails) => void
  readonly contextValue: ResponsiveOverlayContextValue<S | "drawer", Payload>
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
>({
  responsive,
  nativeSurface,
  open: openProp,
  defaultOpen,
  onOpenChange: onOpenChangeProp,
  modal: modalProp,
  defaultModal,
  handle,
  triggerId: triggerIdProp,
  drawerSnapPoints,
  componentName = "ResponsiveOverlay",
  actionsRef: actionsRefProp,
  closePrimitive,
  primitiveHandleAdapter,
}: UseResponsiveOverlayControllerOptions<
  S,
  TEventDetails,
  Payload,
  TBreakpoint
>): ResponsiveOverlayControllerResult<S, TEventDetails, Payload> {
  const config = useResponsiveConfig()
  const compiled = compileResponsiveTable<S, Readonly<Record<string, string>>>(
    responsive,
    nativeSurface,
    config,
  )
  const resolved = useResponsiveSurface<S, TBreakpoint>(
    responsive,
    nativeSurface,
  )

  const resolvedSurface = resolved.surface as S | "drawer"
  const resolvedModal = resolveSurfaceModal<S | "drawer">(
    modalProp,
    resolvedSurface,
    defaultModal,
  )
  const snapPointsProps = useDrawerSnapPointsGuard(
    drawerSnapPoints,
    resolved,
    compiled,
    componentName,
  )

  const handleSnapshot = useResponsiveOverlayHandleSnapshot(handle)
  const isControlled = openProp !== undefined
  const [uncontrolledOpen, setUncontrolledOpen] = useState<boolean>(
    () => defaultOpen ?? false,
  )

  const effectiveOpen = isControlled
    ? openProp
    : handle !== undefined
      ? handleSnapshot.open
      : uncontrolledOpen

  const effectivePayload =
    handle !== undefined ? handleSnapshot.payload : undefined

  const effectiveTriggerId =
    triggerIdProp !== undefined
      ? triggerIdProp
      : handle !== undefined
        ? handleSnapshot.openedWithoutTrigger
          ? null
          : handleSnapshot.activeTriggerId
        : undefined

  const triggerRef = useRef<HTMLElement | null>(null)
  const lastOpenTriggerRef = useRef<HTMLElement | null>(null)
  const prevSurfaceRef = useRef<string>(resolved.surface)
  const swappedWhileOpenRef = useRef<boolean>(false)
  const openChangeDispatchedRef = useRef<boolean>(false)
  const lastCloseCanceledRef = useRef<boolean>(false)
  const initializedHandleDefaultOpenRef = useRef<boolean>(false)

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
    if (prevSurfaceRef.current !== resolved.surface) {
      if (effectiveOpen) {
        swappedWhileOpenRef.current = true
      }
      prevSurfaceRef.current = resolved.surface
    }
  }, [effectiveOpen, resolved.surface])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    if (
      !initializedHandleDefaultOpenRef.current &&
      !isControlled &&
      defaultOpen === true &&
      !handle.isOpen
    ) {
      initializedHandleDefaultOpenRef.current = true
      handle.syncState({ open: true })
    }
  }, [defaultOpen, handle, isControlled])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    handle.setActiveSurface(resolved.surface)
    return () => {
      if (handle.getSnapshot().activeSurface === resolved.surface) {
        handle.setActiveSurface(null)
      }
    }
  }, [handle, resolved.surface])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined || !isControlled) {
      return
    }
    handle.syncState({ open: openProp })
  }, [handle, isControlled, openProp])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }

    const bridge: ResponsiveOverlayHandleRootBridge<Payload> = {
      open(nextTriggerId) {
        const adapter = primitiveHandleAdapterRef.current
        if (!adapter) {
          return false
        }
        openChangeDispatchedRef.current = false
        const handled = adapter.open(nextTriggerId)
        return handled && openChangeDispatchedRef.current
      },
      openWithPayload(nextPayload) {
        const adapter = primitiveHandleAdapterRef.current
        if (!adapter) {
          return false
        }
        openChangeDispatchedRef.current = false
        const handled = adapter.openWithPayload(nextPayload)
        return handled && openChangeDispatchedRef.current
      },
      close() {
        const adapter = primitiveHandleAdapterRef.current
        if (!adapter) {
          return false
        }
        openChangeDispatchedRef.current = false
        const handled = adapter.close()
        return handled && openChangeDispatchedRef.current
      },
    }

    return handle.attachRoot(bridge)
  }, [handle])

  const handleOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: TEventDetails) => {
      openChangeDispatchedRef.current = true
      onOpenChangeRef.current?.(nextOpen, eventDetails)

      if (eventDetails.isCanceled) {
        if (!nextOpen) {
          lastCloseCanceledRef.current = true
        }
        return
      }

      if (nextOpen) {
        swappedWhileOpenRef.current = false
        if (eventDetails.trigger instanceof HTMLElement) {
          lastOpenTriggerRef.current = eventDetails.trigger
        }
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
              openedWithoutTrigger: false,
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
          createImperativeCloseEventDetails<TEventDetails>(),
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

    handleOpenChange(false, createImperativeCloseEventDetails<TEventDetails>())
    return !lastCloseCanceledRef.current
  }, [handle, handleOpenChange])

  const setOpenImperative = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen) {
        closeImperative()
        return
      }
      if (handle !== undefined) {
        handle.open(null)
        return
      }
      if (!isControlled) {
        setUncontrolledOpen(true)
      }
    },
    [closeImperative, handle, isControlled],
  )

  const setTriggerElement = useCallback((element: HTMLElement | null) => {
    triggerRef.current = element
  }, [])

  const fallbackFinalFocus = useCallback<
    Exclude<
      ResponsiveOverlayFinalFocus,
      boolean | RefObject<HTMLElement | null> | undefined
    >
  >(() => {
    if (!swappedWhileOpenRef.current) {
      return true
    }

    if (handle !== undefined) {
      const snap = handle.getSnapshot()
      if (snap.openedWithoutTrigger) {
        return true
      }
      if (snap.activeTriggerId !== null) {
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

    return true
  }, [handle])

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

  const edge = "edge" in resolved ? resolved.edge : undefined
  const swipeDirection =
    "swipeDirection" in resolved ? resolved.swipeDirection : undefined

  const contextValue = useMemo<
    ResponsiveOverlayContextValue<S | "drawer", Payload>
  >(
    () => ({
      state: {
        resolved,
        surface: resolvedSurface,
        edge,
        swipeDirection,
        open: effectiveOpen,
        modal: resolvedModal,
        payload: effectivePayload,
        activeTriggerId:
          handle !== undefined ? handleSnapshot.activeTriggerId : null,
        openedWithoutTrigger:
          handle !== undefined ? handleSnapshot.openedWithoutTrigger : false,
      },
      actions: {
        setOpen: setOpenImperative,
        close: closeImperative,
        onOpenChange:
          handleOpenChange as ResponsiveOverlayActions["onOpenChange"],
        setTriggerElement,
      },
      meta: {
        triggerRef,
        handle,
        resolveFinalFocus,
      },
    }),
    [
      closeImperative,
      edge,
      effectiveOpen,
      effectivePayload,
      handle,
      handleOpenChange,
      handleSnapshot.activeTriggerId,
      handleSnapshot.openedWithoutTrigger,
      resolveFinalFocus,
      resolved,
      resolvedModal,
      resolvedSurface,
      setOpenImperative,
      setTriggerElement,
      swipeDirection,
    ],
  )

  const renderPayloadChildren = useCallback(
    (children: ReactNode | ResponsiveOverlayPayloadRenderFn<Payload>) => {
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

export const RESPONSIVE_OVERLAY_INNER_CLASS =
  "flex min-h-0 flex-1 flex-col [&:not(:has([data-responsive-overlay-body]))]:overflow-y-auto [&:not(:has([data-responsive-overlay-body]))]:overscroll-contain"

export interface ResponsiveOverlayBodyProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
}

/**
 * Shared structured scrollable body slot for adapted Drawer and Sheet Surfaces.
 * Stamps `data-responsive-overlay-body` so the surrounding inner flex shell
 * delegates vertical scroll ownership to this container.
 */
export function ResponsiveOverlayBody({
  className,
  dataSlot = "responsive-overlay-body",
  ...props
}: ResponsiveOverlayBodyProps) {
  return (
    <div
      data-slot={dataSlot}
      data-responsive-overlay-body=""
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
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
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
 *   clearance purely via CSS strictly when `edge === "bottom"`.
 */
export function ResponsiveDrawerContentShell({
  edge,
  className,
  innerClassName,
  innerDataSlot = "responsive-overlay-inner",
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
        ref={mergeRefs(popupRef, ref)}
        data-surface="drawer"
        data-edge={edge}
        finalFocus={resolvedFinalFocus}
        className={cn(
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
            "data-[edge=bottom]:pb-[max(env(safe-area-inset-bottom,0px),var(--drawer-keyboard-inset,0px))]",
            innerClassName,
          )}
        >
          {children}
        </div>
      </DrawerContent>
    </DrawerPrimitive.VirtualKeyboardProvider>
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
  readonly closeLabel?: string | undefined
  readonly open?: boolean | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

/**
 * Approved ADR-0002 exception for DRY non-modal Sheet reuse (`ResponsiveActionBar`,
 * `ResponsiveInspector`, and non-modal Sheet overlays):
 * - When `modal !== false`, delegates directly to unmodified host `SheetContent`.
 * - When `modal === false`, renders `DialogPrimitive.Portal` + `DialogPrimitive.Popup`
 *   with semantic tokens, a host `Button` close control (accepting optional `closeIcon`
 *   for zero icon-library dependency), `data-slot="sheet-content"`, `data-side={side}`,
 *   and zero blocking `SheetOverlay` backdrop.
 */
export function ResponsiveNonModalSheetContent({
  side = "right",
  modal = true,
  showCloseButton = true,
  closeIcon,
  closeLabel = "Close",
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

  if (modal !== false) {
    return (
      <SheetContent
        ref={mergeRefs(popupRef, ref)}
        side={side}
        showCloseButton={showCloseButton}
        finalFocus={resolvedFinalFocus}
        className={className}
        {...props}
      >
        {children}
      </SheetContent>
    )
  }

  return (
    <DialogPrimitive.Portal data-slot="sheet-portal">
      <DialogPrimitive.Popup
        ref={mergeRefs(popupRef, ref)}
        data-slot="sheet-content"
        data-side={side}
        finalFocus={resolvedFinalFocus}
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0 data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-3 right-3"
                size="icon-sm"
              />
            }
          >
            {closeIcon ?? (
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
            )}
            <span className="sr-only">{closeLabel}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  )
}
