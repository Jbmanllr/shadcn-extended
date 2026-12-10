"use client"

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"

import {
  useAdaptiveOverlay,
  type AdaptiveOverlayActions,
  type AdaptiveOverlayChangeEventDetails,
  type AdaptiveOverlayTriggerPropOverrides,
  type AdaptiveOverlayTriggerProps,
  type AdaptiveOverlayContentPropOverrides,
  type AdaptiveOverlayContentProps,
  type AdaptiveOverlayRootProps,
} from "@/hooks/use-adaptive-overlay"
import type { AdaptiveOverlayHandle } from "@/lib/adaptive-handle"
import {
  isConnectedOverlayHTMLElement,
  isVerticalEdge,
  resolveOverlayChildren,
  resolveOverlayFinalFocusTarget,
  type OverlayDrawerOptions,
  type OverlayDrawerSnapPointsConfig,
  type OverlaySheetOptions,
  type OverlaySheetSurfaceAdapter,
  type OverlaySurfaceChangeEventDetails,
  type OverlaySurfaceFinalFocus,
  type OverlaySurfaceFinalFocusInteractionType,
  type OverlaySurfacePayloadRenderFn,
  type OverlaySurfacePrimitiveActions,
  type SheetSurfaceOptInProps,
} from "@/lib/overlay-surface-contract"
import {
  useIsomorphicLayoutEffect,
  useRequiredContext,
  useTitleRegistry,
} from "@/lib/react-utils"
import {
  ResponsiveDefaultResponsiveContext,
  useResponsiveBreakpointConfig,
  useResponsiveDefaultEdge,
} from "@/lib/responsive-config-context"
import {
  compileResponsiveTable,
  getResolvedSurfaceEdge,
  isDevEnvironment,
  warnDevOnce,
  type Breakpoint,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"

export type AdaptiveInspectorSurface = "panel" | "drawer" | "sheet"

export type InspectorSnapPoint = number | string

/**
 * Dismissal policy for `AdaptiveInspector`.
 *
 * - `"dismissible"` (default): swiping past the lowest snap point or pressing
 *   `Escape` closes the inspector.
 * - `"peek-locked"`: applies specifically to vertical snap-point **Drawer**
 *   **Surfaces** (`edge="bottom"` or `"top"` with configured `snapPoints`),
 *   preventing swipe-to-dismiss below the minimum peek point and stepping back
 *   to the minimum peek point on `Escape` while still allowing explicit
 *   `<AdaptiveInspectorClose>` and controlled `open={false}` dismissal. On
 *   **Panel**, **Sheet**, and horizontal **Drawer** **Surfaces**,
 *   `"peek-locked"` has no peek-locking effect and standard dismissal applies.
 */
export type InspectorDismissBehavior = "dismissible" | "peek-locked"

export type AdaptiveInspectorChangeEventDetails =
  | DialogPrimitive.Root.ChangeEventDetails
  | DrawerPrimitive.Root.ChangeEventDetails
  | AdaptiveOverlayChangeEventDetails
  | OverlaySurfaceChangeEventDetails

export interface AdaptiveInspectorState {
  readonly open: boolean
  readonly surface: AdaptiveInspectorSurface
  readonly edge: EdgeDirection | undefined
  readonly resolvedModal: OverlayModalMode
  readonly dismissBehavior: InspectorDismissBehavior
  readonly snapPoints: readonly InspectorSnapPoint[]
  readonly activeSnapPoint: InspectorSnapPoint | null
  readonly isVerticalSnapActive: boolean
  readonly isExpanded: boolean
  readonly isAtMinSnapPoint: boolean
}

export interface AdaptiveInspectorActions {
  readonly setOpen: (
    nextOpen: boolean,
    reason?: "trigger-press" | "close-press" | "none",
    event?: Event,
  ) => void
  readonly setSnapPoint: (nextSnapPoint: InspectorSnapPoint) => void
  readonly cycleSnapPoint: () => void
}

export interface AdaptiveInspectorContextValue {
  readonly state: AdaptiveInspectorState
  readonly actions: AdaptiveInspectorActions
}

export interface AdaptiveInspectorPanelProps extends Omit<
  ComponentProps<"aside">,
  "children"
> {
  readonly side?: "right" | "left" | undefined
  readonly keepMounted?: boolean | undefined
}

type DrawerSnapPointOptionKeys =
  | "snapPoints"
  | "snapPoint"
  | "defaultSnapPoint"
  | "onSnapPointChange"
  | "snapToSequentialPoints"

export type AdaptiveInspectorDrawerProps = Omit<
  OverlayDrawerOptions,
  DrawerSnapPointOptionKeys
>

export type AdaptiveInspectorSheetProps = OverlaySheetOptions

interface AdaptiveInspectorBaseProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly onOpenChange?:
    | ((
        open: boolean,
        eventDetails: AdaptiveInspectorChangeEventDetails,
      ) => void)
    | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly modal?: ResponsiveModalProp<"drawer" | "sheet"> | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly snapPoints?: readonly InspectorSnapPoint[] | undefined
  readonly snapPoint?: InspectorSnapPoint | null | undefined
  readonly defaultSnapPoint?: InspectorSnapPoint | null | undefined
  readonly onSnapPointChange?:
    DrawerPrimitive.Root.Props["onSnapPointChange"] | undefined
  readonly snapToSequentialPoints?: boolean | undefined
  /**
   * Controls whether swiping past the minimum snap point or pressing `Escape`
   * dismisses the inspector or locks it at the minimum peek point.
   * `"peek-locked"` applies specifically to vertical snap-point **Drawer**
   * **Surfaces** (`edge="bottom"` or `"top"`); **Panel**, **Sheet**, and
   * horizontal **Drawer** **Surfaces** dismiss normally.
   * @default "dismissible"
   */
  readonly dismissBehavior?: InspectorDismissBehavior | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly handle?: AdaptiveOverlayHandle<Payload> | undefined
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly panelProps?: AdaptiveInspectorPanelProps | undefined
  readonly drawerProps?: AdaptiveInspectorDrawerProps | undefined
  readonly children?:
    ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined
}

export type AdaptiveInspectorProps<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
> = AdaptiveInspectorBaseProps<Payload> &
  SheetSurfaceOptInProps<
    "panel",
    OverlaySheetSurfaceAdapter,
    AdaptiveInspectorSheetProps,
    TBreakpoint
  >

interface InspectorSnapPointValidationResult {
  readonly valid: readonly InspectorSnapPoint[]
  readonly invalid: readonly InspectorSnapPoint[]
}

const DEFAULT_INSPECTOR_SNAP_POINTS: readonly InspectorSnapPoint[] =
  Object.freeze([0.3, 0.6, 1])

const DEFAULT_INSPECTOR_MODAL: Readonly<
  Record<AdaptiveInspectorSurface, OverlayModalMode>
> = Object.freeze({
  panel: false,
  drawer: false,
  sheet: false,
})

const SNAP_POINT_UNIT_PATTERN = /^(?:\d+(?:\.\d+)?|\.\d+)(px|rem)$/
const warnedInvalidSnapPoints = new Set<string>()
const EMPTY_SNAP_POINTS_PROPS: OverlayDrawerSnapPointsConfig = Object.freeze({})

function createInspectorChangeEventDetails<TReason extends string>(options?: {
  readonly reason?: TReason | undefined
  readonly event?: Event | undefined
  readonly trigger?: Element | undefined
}): OverlaySurfaceChangeEventDetails & {
  readonly reason: TReason
  readonly trigger: Element | undefined
  readonly preventUnmountOnClose: () => void
} {
  let canceled = false
  let propagationAllowed = false
  const reason = (options?.reason ?? "none") as TReason
  const event = options?.event ?? new Event("change")
  const trigger = options?.trigger
  return {
    reason,
    event,
    trigger,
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
}

function resolveForcedPanelNonModal(
  modal: ResponsiveModalProp<"drawer" | "sheet"> | undefined,
): Partial<Record<AdaptiveInspectorSurface, OverlayModalMode>> | undefined {
  if (modal === undefined) {
    return undefined
  }
  if (typeof modal === "boolean" || modal === "trap-focus") {
    return {
      panel: false,
      drawer: modal,
      sheet: modal,
    }
  }
  return {
    ...modal,
    panel: false,
  }
}

function isValidInspectorSnapPoint(value: InspectorSnapPoint): boolean {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0
  }
  const trimmed = value.trim()
  if (!SNAP_POINT_UNIT_PATTERN.test(trimmed)) {
    return false
  }
  const numeric = Number.parseFloat(trimmed)
  return Number.isFinite(numeric) && numeric > 0
}

function getSnapPointsSignature(
  snapPoints: readonly InspectorSnapPoint[],
): string {
  let signature = ""
  for (let i = 0; i < snapPoints.length; i += 1) {
    const point = snapPoints[i]
    if (i > 0) {
      signature += "\0"
    }
    signature +=
      typeof point === "number"
        ? `n:${Object.is(point, -0) ? "-0" : String(point)}`
        : `s:${JSON.stringify(point)}`
  }
  return signature
}

function parseSnapPointsSignature(
  signature: string,
): readonly InspectorSnapPoint[] {
  if (signature.length === 0) {
    return []
  }
  return signature.split("\0").map((token) => {
    if (token.startsWith("n:")) {
      return Number(token.slice(2))
    }
    return JSON.parse(token.slice(2)) as string
  })
}

function validateInspectorSnapPoints(
  snapPoints: readonly InspectorSnapPoint[],
): InspectorSnapPointValidationResult {
  const valid: InspectorSnapPoint[] = []
  const invalid: InspectorSnapPoint[] = []
  for (const point of snapPoints) {
    if (isValidInspectorSnapPoint(point)) {
      valid.push(point)
    } else {
      invalid.push(point)
    }
  }
  return { valid, invalid }
}

function isNodeInDocumentRealm(
  target: unknown,
  doc: Document | null,
): target is Node {
  if (target === null || target === undefined || typeof target !== "object") {
    return false
  }
  const realmNode = doc?.defaultView?.Node
  if (realmNode !== undefined && target instanceof realmNode) {
    return true
  }
  if (
    "ownerDocument" in target &&
    target.ownerDocument !== null &&
    typeof target.ownerDocument === "object"
  ) {
    const targetRealmNode = (target.ownerDocument as Document).defaultView?.Node
    if (targetRealmNode !== undefined && target instanceof targetRealmNode) {
      return true
    }
  }
  return typeof Node !== "undefined" && target instanceof Node
}

function isFocusableExternalElement(
  target: EventTarget | null,
  contentElement: HTMLElement | null,
  doc: Document | null,
): target is HTMLElement {
  if (!isConnectedOverlayHTMLElement(target)) {
    return false
  }
  const targetDoc = target.ownerDocument ?? doc
  return (
    target !== targetDoc?.body &&
    target !== targetDoc?.documentElement &&
    (contentElement === null || !contentElement.contains(target))
  )
}

function isFocusDroppedToDocument(
  activeElement: Element | null,
  doc: Document | null,
): boolean {
  return (
    activeElement === null ||
    activeElement === doc?.body ||
    activeElement === doc?.documentElement
  )
}

function isDisabledTriggerElement(element: HTMLElement): boolean {
  if (typeof element.matches === "function" && element.matches(":disabled")) {
    return true
  }
  return (
    (typeof element.hasAttribute === "function" &&
      element.hasAttribute("disabled")) ||
    (typeof element.getAttribute === "function" &&
      element.getAttribute("aria-disabled") === "true")
  )
}

type NonModalFinalFocusFn = Exclude<
  OverlaySurfaceFinalFocus,
  boolean | RefObject<HTMLElement | null> | undefined
>

function useInspectorNonModalFocusRestoration({
  open,
  isNativeSurface,
  contentRef,
  finalFocus,
  getFallbackElement,
}: {
  readonly open: boolean
  readonly isNativeSurface: boolean
  readonly contentRef: RefObject<HTMLElement | null>
  readonly finalFocus: NonModalFinalFocusFn
  readonly getFallbackElement: () => HTMLElement | null
}): { readonly nonModalFinalFocus: NonModalFinalFocusFn } {
  const stateRef = useRef({
    lastExternalFocus: null as HTMLElement | null,
    ownerDoc: null as Document | null,
    focusInside: false,
    focusWasInsideOnClose: false,
    prevOpen: open,
    isOpen: open,
    isDisposed: false,
    closeTransitionSeq: 0,
    clearTimer: null as ReturnType<typeof setTimeout> | null,
  })
  const configRef = useRef({
    contentRef,
    finalFocus,
    getFallbackElement,
  })

  useIsomorphicLayoutEffect(() => {
    configRef.current = {
      contentRef,
      finalFocus,
      getFallbackElement,
    }
  }, [contentRef, finalFocus, getFallbackElement])

  useIsomorphicLayoutEffect(() => {
    const state = stateRef.current
    state.isDisposed = false
    return () => {
      state.isDisposed = true
      state.closeTransitionSeq += 1
      if (state.clearTimer !== null) {
        clearTimeout(state.clearTimer)
        state.clearTimer = null
      }
      state.lastExternalFocus = null
      state.ownerDoc = null
      state.focusInside = false
      state.focusWasInsideOnClose = false
    }
  }, [])

  useIsomorphicLayoutEffect(() => {
    if (!open) {
      return
    }
    const state = stateRef.current
    if (state.clearTimer !== null) {
      clearTimeout(state.clearTimer)
      state.clearTimer = null
    }
    const contentEl = configRef.current.contentRef.current
    const doc =
      contentEl?.ownerDocument ??
      state.ownerDoc ??
      state.lastExternalFocus?.ownerDocument ??
      (typeof document !== "undefined" ? document : null)
    if (doc === null) {
      return
    }
    state.ownerDoc = doc
    const active = doc.activeElement
    if (contentEl !== null && active !== null && contentEl.contains(active)) {
      state.focusInside = true
    } else if (isFocusableExternalElement(active, contentEl, doc)) {
      state.lastExternalFocus = active
      state.focusInside = false
    }

    const handleFocusIn = (event: FocusEvent) => {
      const currentEl = configRef.current.contentRef.current
      if (currentEl !== null && currentEl.ownerDocument !== null) {
        state.ownerDoc = currentEl.ownerDocument
      }
      const eventDoc = state.ownerDoc ?? doc
      const target = event.target
      if (
        currentEl !== null &&
        isNodeInDocumentRealm(target, eventDoc) &&
        currentEl.contains(target)
      ) {
        if (
          !state.focusInside &&
          isFocusableExternalElement(event.relatedTarget, currentEl, eventDoc)
        ) {
          state.lastExternalFocus = event.relatedTarget
        }
        state.focusInside = true
        return
      }
      state.focusInside = false
      if (isFocusableExternalElement(target, currentEl, eventDoc)) {
        state.lastExternalFocus = target
      }
    }

    doc.addEventListener("focusin", handleFocusIn, true)
    return () => {
      doc.removeEventListener("focusin", handleFocusIn, true)
    }
  }, [isNativeSurface, open])

  useIsomorphicLayoutEffect(() => {
    const state = stateRef.current
    const wasOpen = state.prevOpen
    state.prevOpen = open
    state.isOpen = open

    if (wasOpen && !open) {
      state.closeTransitionSeq += 1
      const closeSeq = state.closeTransitionSeq
      if (state.clearTimer !== null) {
        clearTimeout(state.clearTimer)
        state.clearTimer = null
      }

      const contentEl = configRef.current.contentRef.current
      const doc =
        contentEl?.ownerDocument ??
        state.ownerDoc ??
        state.lastExternalFocus?.ownerDocument ??
        (typeof document !== "undefined" ? document : null)
      const activeEl = doc?.activeElement ?? null
      const focusInsideNow =
        contentEl !== null && activeEl !== null && contentEl.contains(activeEl)
      const wasInside =
        state.focusWasInsideOnClose || state.focusInside || focusInsideNow
      state.focusWasInsideOnClose = wasInside
      state.focusInside = false

      if (
        !wasInside ||
        (!focusInsideNow && !isFocusDroppedToDocument(activeEl, doc))
      ) {
        state.lastExternalFocus = null
        return
      }

      if (!isNativeSurface) {
        state.clearTimer = setTimeout(() => {
          state.clearTimer = null
          state.lastExternalFocus = null
          state.focusWasInsideOnClose = false
        }, 600)
        return
      }

      const fallback =
        configRef.current.getFallbackElement() ?? state.lastExternalFocus
      state.lastExternalFocus = null
      const resolvedTarget = resolveOverlayFinalFocusTarget(
        configRef.current.finalFocus,
        fallback,
        "",
      )
      if (typeof resolvedTarget !== "boolean") {
        const closeDoc = doc
        queueMicrotask(() => {
          if (
            state.isDisposed ||
            state.isOpen ||
            state.closeTransitionSeq !== closeSeq
          ) {
            return
          }
          const currentContentEl = configRef.current.contentRef.current
          const currentDoc =
            currentContentEl?.ownerDocument ??
            state.ownerDoc ??
            closeDoc ??
            resolvedTarget.ownerDocument ??
            (typeof document !== "undefined" ? document : null)
          const currentActiveEl = currentDoc?.activeElement ?? null
          const stillInsideContent =
            currentContentEl !== null &&
            currentActiveEl !== null &&
            currentContentEl.contains(currentActiveEl)
          if (
            !stillInsideContent &&
            !isFocusDroppedToDocument(currentActiveEl, currentDoc)
          ) {
            return
          }
          if (resolvedTarget.isConnected) {
            resolvedTarget.focus({ preventScroll: true })
          }
        })
      }
    } else if (!wasOpen && open) {
      state.closeTransitionSeq += 1
      if (state.clearTimer !== null) {
        clearTimeout(state.clearTimer)
        state.clearTimer = null
      }
      state.focusWasInsideOnClose = false
    }
  }, [isNativeSurface, open])

  const nonModalFinalFocus = useCallback<NonModalFinalFocusFn>(
    (interactionType: OverlaySurfaceFinalFocusInteractionType) => {
      const state = stateRef.current
      state.closeTransitionSeq += 1
      if (state.clearTimer !== null) {
        clearTimeout(state.clearTimer)
        state.clearTimer = null
      }
      const contentEl = configRef.current.contentRef.current
      const doc =
        contentEl?.ownerDocument ??
        state.ownerDoc ??
        state.lastExternalFocus?.ownerDocument ??
        (typeof document !== "undefined" ? document : null)
      const activeEl = doc?.activeElement ?? null
      const focusInsideNow =
        contentEl !== null && activeEl !== null && contentEl.contains(activeEl)
      const shouldRestore =
        focusInsideNow ||
        (isFocusDroppedToDocument(activeEl, doc) &&
          (state.focusWasInsideOnClose || state.focusInside))
      state.focusInside = false
      state.focusWasInsideOnClose = false

      const capturedExternalFocus = state.lastExternalFocus
      state.lastExternalFocus = null

      if (!shouldRestore) {
        return false
      }

      const fallback =
        configRef.current.getFallbackElement() ?? capturedExternalFocus
      return resolveOverlayFinalFocusTarget(true, fallback, interactionType)
    },
    [],
  )

  return { nonModalFinalFocus }
}

interface AdaptiveInspectorInternalActionsValue {
  readonly registerPanelTitleId: (id: string) => () => void
  readonly registerPanelDescriptionId: (id: string) => () => void
  readonly registerPanelId: (id: string) => () => void
  readonly registerPanelFinalFocus: (
    finalFocus: OverlaySurfaceFinalFocus,
  ) => () => void
  readonly registerInlineTriggerElement: (
    id: string | undefined,
    element: HTMLElement | null,
  ) => void
  readonly setContentElement: (element: HTMLElement | null) => void
  readonly getTriggerElement: () => HTMLElement | null
  readonly nonModalFinalFocus: NonModalFinalFocusFn
  readonly getOpen: () => boolean
  readonly setOpen: (
    nextOpen: boolean,
    reason?: "trigger-press" | "close-press" | "none",
    event?: Event,
    trigger?: Element,
  ) => void
}

interface AdaptiveInspectorPanelMetaValue {
  readonly defaultPanelId: string
  readonly panelId: string
  readonly isPanelMounted: boolean
  readonly panelProps: AdaptiveInspectorPanelProps | undefined
  readonly panelTitleId: string | null
  readonly panelDescriptionId: string | null
}

export interface InspectorPanelMetaSnapshot {
  readonly panelId: string | null
  readonly isPanelMounted: boolean
}

export interface InspectorPanelMetaStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => InspectorPanelMetaSnapshot
  readonly getServerSnapshot: () => InspectorPanelMetaSnapshot
  readonly publish: (next: InspectorPanelMetaSnapshot) => void
}

export const EMPTY_INSPECTOR_PANEL_META_SNAPSHOT: InspectorPanelMetaSnapshot =
  Object.freeze({
    panelId: null,
    isPanelMounted: false,
  })

export function getInspectorPanelMetaStore<Payload = unknown>(
  handle: AdaptiveOverlayHandle<Payload>,
): InspectorPanelMetaStore {
  return handle.getPrimitiveHandle("inspector-panel-meta", () => {
    let snapshot: InspectorPanelMetaSnapshot =
      EMPTY_INSPECTOR_PANEL_META_SNAPSHOT
    const listeners = new Set<() => void>()
    return {
      subscribe(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
      getSnapshot: () => snapshot,
      getServerSnapshot: () => EMPTY_INSPECTOR_PANEL_META_SNAPSHOT,
      publish(next) {
        if (
          snapshot.panelId === next.panelId &&
          snapshot.isPanelMounted === next.isPanelMounted
        ) {
          return
        }
        snapshot = Object.freeze(next)
        for (const listener of [...listeners]) {
          if (listeners.has(listener)) {
            listener()
          }
        }
      },
    }
  })
}

export interface InspectorSheetSurfaceStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => OverlaySheetSurfaceAdapter | null
  readonly getServerSnapshot: () => OverlaySheetSurfaceAdapter | null
  readonly publish: (next: OverlaySheetSurfaceAdapter | null) => void
}

export function getInspectorSheetSurfaceStore<Payload = unknown>(
  handle: AdaptiveOverlayHandle<Payload>,
): InspectorSheetSurfaceStore {
  return handle.getPrimitiveHandle("inspector-sheet-surface", () => {
    let snapshot: OverlaySheetSurfaceAdapter | null = null
    const listeners = new Set<() => void>()
    return {
      subscribe(listener) {
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
      getSnapshot: () => snapshot,
      getServerSnapshot: () => null,
      publish(next) {
        if (Object.is(snapshot, next)) {
          return
        }
        snapshot = next
        for (const listener of [...listeners]) {
          if (listeners.has(listener)) {
            listener()
          }
        }
      },
    }
  })
}

export interface AdaptiveInspectorSurfaceContextValue {
  readonly resolved: ResolvedSurfaceVariant<AdaptiveInspectorSurface>
  readonly surface: AdaptiveInspectorSurface
  readonly edge: EdgeDirection | undefined
  readonly modal: OverlayModalMode
  readonly open: boolean
  readonly activeTriggerId: string | null
  readonly sheetSurface: OverlaySheetSurfaceAdapter | undefined
  readonly handle: AdaptiveOverlayHandle<unknown> | undefined
  readonly drawerHandle: DrawerPrimitive.Handle<unknown> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<unknown> | undefined
  readonly getTriggerProps: <
    TProps extends AdaptiveOverlayTriggerPropOverrides<unknown> = Record<
      string,
      never
    >,
  >(
    overrides?: TProps,
  ) => Omit<TProps, "ref" | "onClick" | "payload"> & AdaptiveOverlayTriggerProps
  readonly getContentProps: <
    TProps extends AdaptiveOverlayContentPropOverrides = Record<string, never>,
  >(
    overrides?: TProps,
  ) => Omit<
    TProps,
    "ref" | "finalFocus" | "data-adaptive-swapped" | "data-non-modal"
  > &
    AdaptiveOverlayContentProps
}

export interface AdaptiveInspectorAdaptedRootValue {
  readonly rootProps: AdaptiveOverlayRootProps
  readonly swipeDirection: DrawerSwipeDirection | undefined
  readonly showSwipeHandle: boolean
  readonly drawerDisablePointerDismissal: boolean
  readonly sheetDisablePointerDismissal: boolean
  readonly drawerHandle: DrawerPrimitive.Handle<unknown> | undefined
  readonly sheetHandle: DialogPrimitive.Handle<unknown> | undefined
  readonly triggerId: string | null | undefined
  readonly defaultTriggerId: string | null | undefined
  readonly snapPointsProps: OverlayDrawerSnapPointsConfig
}

const AdaptiveInspectorStateContext =
  createContext<AdaptiveInspectorState | null>(null)
const AdaptiveInspectorActionsContext =
  createContext<AdaptiveInspectorActions | null>(null)
export const AdaptiveInspectorInternalActionsContext =
  createContext<AdaptiveInspectorInternalActionsValue | null>(null)
export const AdaptiveInspectorPanelMetaContext =
  createContext<AdaptiveInspectorPanelMetaValue | null>(null)
export const AdaptiveInspectorSurfaceContext =
  createContext<AdaptiveInspectorSurfaceContextValue | null>(null)
const AdaptiveInspectorAdaptedRootContext =
  createContext<AdaptiveInspectorAdaptedRootValue | null>(null)

export function useAdaptiveInspectorSurface(): AdaptiveInspectorSurfaceContextValue {
  return useRequiredContext(
    AdaptiveInspectorSurfaceContext,
    "AdaptiveInspector parts",
    "<AdaptiveInspector>",
  )
}

export function useAdaptiveInspectorAdaptedRoot(): AdaptiveInspectorAdaptedRootValue {
  return useRequiredContext(
    AdaptiveInspectorAdaptedRootContext,
    "AdaptiveInspector parts",
    "<AdaptiveInspector>",
  )
}

export function useAdaptiveInspectorInternalActions(): AdaptiveInspectorInternalActionsValue {
  return useRequiredContext(
    AdaptiveInspectorInternalActionsContext,
    "AdaptiveInspector parts",
    "<AdaptiveInspector>",
  )
}

export function useAdaptiveInspectorPanelMeta(): AdaptiveInspectorPanelMetaValue {
  return useRequiredContext(
    AdaptiveInspectorPanelMetaContext,
    "AdaptiveInspector parts",
    "<AdaptiveInspector>",
  )
}

/**
 * Subscribes only to stable `AdaptiveInspector` actions (`setOpen`,
 * `setSnapPoint`, `cycleSnapPoint`) without re-rendering when volatile `open`,
 * `surface`, or `activeSnapPoint` state changes.
 */
export function useAdaptiveInspectorActions(): AdaptiveInspectorActions {
  return useRequiredContext(
    AdaptiveInspectorActionsContext,
    "useAdaptiveInspectorActions",
    "an AdaptiveInspector",
  )
}

export function useAdaptiveInspector(): AdaptiveInspectorContextValue {
  const state = useRequiredContext(
    AdaptiveInspectorStateContext,
    "useAdaptiveInspector",
    "an AdaptiveInspector",
  )
  const actions = useRequiredContext(
    AdaptiveInspectorActionsContext,
    "useAdaptiveInspector",
    "an AdaptiveInspector",
  )
  return useMemo(() => ({ state, actions }), [actions, state])
}

function createSnapPointChangeEventDetails(
  reason: "none",
  event?: Event,
): DrawerPrimitive.Root.SnapPointChangeEventDetails {
  return createInspectorChangeEventDetails({
    reason,
    event: event ?? new Event("snap-point-change"),
  })
}

interface InspectorLatestSnapshot {
  readonly open: boolean
  readonly isOpenControlled: boolean
  readonly onOpenChange:
    | ((
        open: boolean,
        eventDetails: AdaptiveInspectorChangeEventDetails,
      ) => void)
    | undefined
  readonly onSnapPointChange:
    DrawerPrimitive.Root.Props["onSnapPointChange"] | undefined
  readonly dismissBehavior: InspectorDismissBehavior
  readonly isSnapPointControlled: boolean
  readonly effectiveSnapPoints: readonly InspectorSnapPoint[]
  readonly activeSnapPoint: InspectorSnapPoint | null
  readonly isVerticalSnapActive: boolean
}

export function AdaptiveInspector<
  Payload = unknown,
  TBreakpoint extends string = Breakpoint,
>(props: AdaptiveInspectorProps<Payload, TBreakpoint>) {
  const {
    responsive,
    sheetSurface,
    open,
    defaultOpen,
    onOpenChange,
    onOpenChangeComplete,
    modal,
    disablePointerDismissal,
    snapPoints: snapPointsProp,
    snapPoint: snapPointProp,
    defaultSnapPoint,
    onSnapPointChange: onSnapPointChangeProp,
    snapToSequentialPoints = true,
    dismissBehavior = "dismissible",
    actionsRef: actionsRefProp,
    handle,
    triggerId,
    defaultTriggerId,
    panelProps,
    drawerProps,
    sheetProps,
    children,
  } = props

  const generatedPanelId = useId()
  const panelIdRegistry = useTitleRegistry()
  const breakpointConfig = useResponsiveBreakpointConfig()
  const defaultEdge = useResponsiveDefaultEdge()
  const defaultResponsive =
    responsive === undefined
      ? use(ResponsiveDefaultResponsiveContext)
      : undefined

  const rawSnapPoints = snapPointsProp ?? DEFAULT_INSPECTOR_SNAP_POINTS
  const snapPointsSignature = getSnapPointsSignature(rawSnapPoints)
  const snapValidation = useMemo(
    () =>
      validateInspectorSnapPoints(
        parseSnapPointsSignature(snapPointsSignature),
      ),
    [snapPointsSignature],
  )
  const effectiveSnapPoints = snapValidation.valid

  useEffect(() => {
    if (snapValidation.invalid.length === 0) {
      return
    }
    const formatted = snapValidation.invalid
      .map((entry) => JSON.stringify(entry))
      .join(", ")
    warnDevOnce(
      warnedInvalidSnapPoints,
      formatted,
      `[systheme] AdaptiveInspector: Unsupported snapPoints unit(s) ${formatted}. Base UI Drawer accepts only finite positive numbers or "px"/"rem" strings (not "dvh" or "%").`,
    )
  }, [snapValidation.invalid])

  const initialSnapPoint: InspectorSnapPoint | null =
    defaultSnapPoint !== undefined
      ? defaultSnapPoint
      : (effectiveSnapPoints[0] ?? null)

  const isSnapPointControlled = snapPointProp !== undefined
  const [uncontrolledSnapPoint, setUncontrolledSnapPoint] =
    useState<InspectorSnapPoint | null>(() => initialSnapPoint)

  const activeSnapPoint: InspectorSnapPoint | null = isSnapPointControlled
    ? snapPointProp
    : effectiveSnapPoints.length === 0
      ? null
      : uncontrolledSnapPoint !== null &&
          effectiveSnapPoints.some((point) =>
            Object.is(point, uncontrolledSnapPoint),
          )
        ? uncontrolledSnapPoint
        : initialSnapPoint

  const panelTitleRegistry = useTitleRegistry()
  const panelDescriptionRegistry = useTitleRegistry()

  const contentElementRef = useRef<HTMLElement | null>(null)
  const inlineTriggerElementsRef = useRef(new Map<string, HTMLElement>())
  const lastInlineTriggerRef = useRef<HTMLElement | null>(null)
  const lastOpenedTriggerRef = useRef<HTMLElement | null>(null)
  const panelFinalFocusEntryRef = useRef<{
    readonly owner: symbol
    readonly finalFocus: OverlaySurfaceFinalFocus
  } | null>(null)

  const setContentElement = useCallback((element: HTMLElement | null) => {
    contentElementRef.current = element
  }, [])

  const registerInlineTriggerElement = useCallback(
    (id: string | undefined, element: HTMLElement | null) => {
      if (id !== undefined) {
        if (element !== null) {
          inlineTriggerElementsRef.current.set(id, element)
        } else {
          inlineTriggerElementsRef.current.delete(id)
        }
      }
      if (element !== null && !isDisabledTriggerElement(element)) {
        lastInlineTriggerRef.current = element
      }
    },
    [],
  )

  const registerPanelFinalFocus = useCallback(
    (finalFocus: OverlaySurfaceFinalFocus) => {
      const owner = Symbol("inspector-panel-final-focus")
      panelFinalFocusEntryRef.current = { owner, finalFocus }
      return () => {
        if (panelFinalFocusEntryRef.current?.owner === owner) {
          panelFinalFocusEntryRef.current = null
        }
      }
    },
    [],
  )

  const isOpenControlled = open !== undefined
  const suppressCloseSnapResetRef = useRef<boolean>(false)

  const latestRef = useRef<InspectorLatestSnapshot>({
    open: false,
    isOpenControlled,
    onOpenChange,
    onSnapPointChange: onSnapPointChangeProp,
    dismissBehavior,
    isSnapPointControlled,
    effectiveSnapPoints,
    activeSnapPoint,
    isVerticalSnapActive: false,
  })

  const getOpen = useCallback(() => {
    return latestRef.current.open
  }, [])

  const applySnapPointChange = useCallback(
    (nextSnapPoint: InspectorSnapPoint, event?: Event) => {
      const latest = latestRef.current
      const details = createSnapPointChangeEventDetails("none", event)
      latest.onSnapPointChange?.(nextSnapPoint, details)
      if (details.isCanceled) {
        return
      }
      if (!latest.isSnapPointControlled) {
        setUncontrolledSnapPoint(nextSnapPoint)
      }
    },
    [],
  )

  const handleDrawerSnapPointChange = useCallback(
    (
      nextSnapPoint: InspectorSnapPoint | null,
      details: DrawerPrimitive.Root.SnapPointChangeEventDetails,
    ) => {
      if (suppressCloseSnapResetRef.current) {
        suppressCloseSnapResetRef.current = false
        details.cancel()
        return
      }
      const latest = latestRef.current
      if (
        latest.dismissBehavior === "peek-locked" &&
        nextSnapPoint === null &&
        details.reason === "swipe"
      ) {
        details.cancel()
        return
      }
      latest.onSnapPointChange?.(nextSnapPoint, details)
      if (details.isCanceled) {
        return
      }
      if (!latest.isSnapPointControlled && nextSnapPoint !== null) {
        setUncontrolledSnapPoint(nextSnapPoint)
      }
    },
    [],
  )

  const handleWrappedOpenChange = useCallback(
    (nextOpen: boolean, eventDetails: AdaptiveInspectorChangeEventDetails) => {
      const latest = latestRef.current
      if (
        !nextOpen &&
        latest.dismissBehavior === "peek-locked" &&
        latest.isVerticalSnapActive &&
        (eventDetails.reason === "escape-key" ||
          eventDetails.reason === "close-watcher")
      ) {
        eventDetails.cancel()
        const peekPoint = latest.effectiveSnapPoints[0]
        if (
          peekPoint !== undefined &&
          !Object.is(latest.activeSnapPoint, peekPoint)
        ) {
          applySnapPointChange(peekPoint, eventDetails.event)
        }
        return
      }

      if (nextOpen) {
        suppressCloseSnapResetRef.current = false
      }

      latest.onOpenChange?.(nextOpen, eventDetails)
      if (eventDetails.isCanceled) {
        return
      }

      if (nextOpen) {
        lastOpenedTriggerRef.current = isConnectedOverlayHTMLElement(
          eventDetails.trigger,
        )
          ? eventDetails.trigger
          : null
      }

      if (!nextOpen && latest.isOpenControlled) {
        // Guard Base UI DrawerRoot.mjs synchronous snap-point reset on
        // rejected controlled `open={true}` close requests (`CODING_STANDARDS §8`).
        suppressCloseSnapResetRef.current = true
        queueMicrotask(() => {
          suppressCloseSnapResetRef.current = false
        })
      }
    },
    [applySnapPointChange],
  )

  const {
    showSwipeHandle = true,
    disablePointerDismissal: drawerDisablePointerDismissal,
  } = drawerProps ?? {}

  const { disablePointerDismissal: sheetDisablePointerDismissal } =
    sheetProps ?? {}

  const effectiveModal = useMemo(
    () => resolveForcedPanelNonModal(modal),
    [modal],
  )

  const overlay = useAdaptiveOverlay<"panel", Payload, TBreakpoint>({
    responsive,
    nativeSurface: "panel",
    allowSheet: sheetSurface !== undefined,
    open,
    defaultOpen,
    onOpenChange: handleWrappedOpenChange,
    onOpenChangeComplete,
    modal: effectiveModal,
    defaultModal: DEFAULT_INSPECTOR_MODAL,
    handle,
    triggerId,
    defaultTriggerId,
    actionsRef: actionsRefProp as
      RefObject<AdaptiveOverlayActions | null> | undefined,
    componentName: "AdaptiveInspector",
  })

  const { resolved, surface, edge, open: isOpen } = overlay
  const overlayRootProps = overlay.getRootProps()
  const overlayRootOnOpenChangeRef = useRef(overlayRootProps.onOpenChange)
  const overlayRootOnOpenChangeCompleteRef = useRef(
    overlayRootProps.onOpenChangeComplete,
  )
  useIsomorphicLayoutEffect(() => {
    overlayRootOnOpenChangeRef.current = overlayRootProps.onOpenChange
    overlayRootOnOpenChangeCompleteRef.current =
      overlayRootProps.onOpenChangeComplete
  })

  // Synthesize generation-guarded `onOpenChangeComplete` strictly for `"panel"`
  // open/close transitions while staying on `"panel"` (never on mount or swaps).
  const prevPanelCompleteRef = useRef({
    open: isOpen,
    wasPanel: surface === "panel",
  })
  useEffect(() => {
    const isPanel = surface === "panel"
    const prev = prevPanelCompleteRef.current
    prevPanelCompleteRef.current = { open: isOpen, wasPanel: isPanel }
    if (!isPanel || !prev.wasPanel) {
      return
    }
    if (prev.open !== isOpen) {
      overlayRootOnOpenChangeCompleteRef.current(isOpen)
    }
  }, [isOpen, surface])

  const compiledTable = compileResponsiveTable<
    AdaptiveInspectorSurface,
    Readonly<Record<string, string>>
  >(responsive, "panel", {
    breakpoints: breakpointConfig.breakpoints,
    defaultEdge,
    defaultResponsive,
    ssrBreakpoint: breakpointConfig.ssrBreakpoint,
  })
  const hasVerticalDrawer = Object.values(compiledTable.table).some(
    (variant) => {
      const resolvedEdge = getResolvedSurfaceEdge(variant)
      return (
        variant.surface === "drawer" &&
        resolvedEdge !== undefined &&
        isVerticalEdge(resolvedEdge)
      )
    },
  )
  const shouldConfigureSnapPoints =
    effectiveSnapPoints.length > 0 &&
    (snapPointsProp !== undefined || hasVerticalDrawer)
  const shouldWarnNoVerticalDrawer =
    shouldConfigureSnapPoints && !hasVerticalDrawer
  const warnedNoVerticalDrawerRef = useRef(false)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !shouldWarnNoVerticalDrawer ||
      warnedNoVerticalDrawerRef.current
    ) {
      return
    }
    warnedNoVerticalDrawerRef.current = true
    console.warn(
      `[systheme] AdaptiveInspector: \`snapPoints\` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. \`snapPoints\` props have been ignored.`,
    )
  }, [shouldWarnNoVerticalDrawer])

  const stableSnapPointsArray = useMemo<InspectorSnapPoint[]>(
    () => [...effectiveSnapPoints],
    [effectiveSnapPoints],
  )

  // Reset uncontrolled activeSnapPoint during render when `open` transitions
  // from true -> false (e.g. controlled `open={false}` or external handle close).
  const [prevOpen, setPrevOpen] = useState(isOpen)
  if (prevOpen !== isOpen) {
    setPrevOpen(isOpen)
    if (prevOpen && !isOpen && !isSnapPointControlled) {
      setUncontrolledSnapPoint(initialSnapPoint)
    }
  }

  const isVerticalSnapActive =
    surface === "drawer" &&
    edge !== undefined &&
    isVerticalEdge(edge) &&
    effectiveSnapPoints.length > 0

  const [localDrawerHandle] = useState<DrawerPrimitive.Handle<Payload>>(() =>
    DrawerPrimitive.createHandle<Payload>(),
  )
  const [localSheetHandle, setLocalSheetHandle] =
    useState<DialogPrimitive.Handle<Payload> | null>(() =>
      handle === undefined && sheetSurface !== undefined
        ? DialogPrimitive.createHandle<Payload>()
        : null,
    )
  if (
    handle === undefined &&
    sheetSurface !== undefined &&
    localSheetHandle === null
  ) {
    setLocalSheetHandle(DialogPrimitive.createHandle<Payload>())
  }

  const effectiveDrawerHandle: DrawerPrimitive.Handle<Payload> | undefined =
    surface === "drawer"
      ? handle !== undefined
        ? handle.getPrimitiveHandle("drawer", () =>
            DrawerPrimitive.createHandle<Payload>(),
          )
        : localDrawerHandle
      : undefined
  const effectiveSheetHandle: DialogPrimitive.Handle<Payload> | undefined =
    surface === "sheet" && sheetSurface !== undefined
      ? handle !== undefined
        ? handle.getPrimitiveHandle("sheet", () =>
            DialogPrimitive.createHandle<Payload>(),
          )
        : (localSheetHandle ?? undefined)
      : undefined

  useIsomorphicLayoutEffect(() => {
    latestRef.current = {
      open: isOpen,
      isOpenControlled,
      onOpenChange,
      onSnapPointChange: onSnapPointChangeProp,
      dismissBehavior,
      isSnapPointControlled,
      effectiveSnapPoints,
      activeSnapPoint,
      isVerticalSnapActive,
    }
  }, [
    activeSnapPoint,
    dismissBehavior,
    effectiveSnapPoints,
    isOpen,
    isOpenControlled,
    isSnapPointControlled,
    isVerticalSnapActive,
    onOpenChange,
    onSnapPointChangeProp,
  ])

  const activeTriggerIdRef = useRef(overlay.activeTriggerId)
  const handleRef = useRef(handle)
  useIsomorphicLayoutEffect(() => {
    activeTriggerIdRef.current = overlay.activeTriggerId
    handleRef.current = handle
  }, [handle, overlay.activeTriggerId])

  const getTriggerElement = useCallback((): HTMLElement | null => {
    const activeId = activeTriggerIdRef.current
    const currentHandle = handleRef.current
    if (activeId !== null) {
      const fromHandle = currentHandle?.getTrigger(activeId)?.element ?? null
      if (isConnectedOverlayHTMLElement(fromHandle)) {
        return fromHandle
      }
      const fromInline = inlineTriggerElementsRef.current.get(activeId) ?? null
      if (isConnectedOverlayHTMLElement(fromInline)) {
        return fromInline
      }
      const fromDom =
        typeof document !== "undefined"
          ? document.getElementById(activeId)
          : null
      if (isConnectedOverlayHTMLElement(fromDom)) {
        return fromDom
      }
    }
    if (
      isConnectedOverlayHTMLElement(lastOpenedTriggerRef.current) &&
      !isDisabledTriggerElement(lastOpenedTriggerRef.current)
    ) {
      return lastOpenedTriggerRef.current
    }
    if (
      isConnectedOverlayHTMLElement(overlay.triggerRef.current) &&
      !isDisabledTriggerElement(overlay.triggerRef.current)
    ) {
      return overlay.triggerRef.current
    }
    if (
      isConnectedOverlayHTMLElement(lastInlineTriggerRef.current) &&
      !isDisabledTriggerElement(lastInlineTriggerRef.current)
    ) {
      return lastInlineTriggerRef.current
    }
    return null
  }, [overlay.triggerRef])

  const getFallbackElement = useCallback(
    () =>
      surface !== "panel" && handle !== undefined ? null : getTriggerElement(),
    [getTriggerElement, handle, surface],
  )

  const panelFinalFocus = useCallback<NonModalFinalFocusFn>(
    (interactionType) => {
      const entry = panelFinalFocusEntryRef.current?.finalFocus
      if (entry === undefined) {
        return true
      }
      return resolveOverlayFinalFocusTarget(
        entry,
        getTriggerElement(),
        interactionType,
      )
    },
    [getTriggerElement],
  )

  const { nonModalFinalFocus } = useInspectorNonModalFocusRestoration({
    open: isOpen,
    isNativeSurface: surface === "panel",
    contentRef: contentElementRef,
    finalFocus: panelFinalFocus,
    getFallbackElement,
  })

  const setInternalOpenAction = useCallback<
    AdaptiveInspectorInternalActionsValue["setOpen"]
  >((nextOpen, reason = "none", event, trigger) => {
    overlayRootOnOpenChangeRef.current(
      nextOpen,
      createInspectorChangeEventDetails({ reason, event, trigger }),
    )
  }, [])

  const setOpenAction = useCallback<AdaptiveInspectorActions["setOpen"]>(
    (nextOpen, reason = "none", event) => {
      setInternalOpenAction(nextOpen, reason, event)
    },
    [setInternalOpenAction],
  )

  const setSnapPointAction = useCallback(
    (nextSnapPoint: InspectorSnapPoint) => {
      applySnapPointChange(nextSnapPoint)
    },
    [applySnapPointChange],
  )

  const cycleSnapPointAction = useCallback(() => {
    const latest = latestRef.current
    const points = latest.effectiveSnapPoints
    if (points.length === 0) {
      return
    }
    const currentIndex = points.findIndex((point) =>
      Object.is(point, latest.activeSnapPoint),
    )
    const nextIndex =
      currentIndex === -1 ? 0 : (currentIndex + 1) % points.length
    const nextPoint = points[nextIndex]
    if (nextPoint !== undefined) {
      applySnapPointChange(nextPoint)
    }
  }, [applySnapPointChange])

  const minSnapPoint = effectiveSnapPoints[0]
  const maxSnapPoint = effectiveSnapPoints[effectiveSnapPoints.length - 1]
  const isAtMinSnapPoint =
    activeSnapPoint !== null &&
    minSnapPoint !== undefined &&
    Object.is(activeSnapPoint, minSnapPoint)
  const isExpanded =
    activeSnapPoint !== null &&
    maxSnapPoint !== undefined &&
    Object.is(activeSnapPoint, maxSnapPoint)

  const internalActionsValue = useMemo<AdaptiveInspectorInternalActionsValue>(
    () => ({
      registerPanelTitleId: panelTitleRegistry.registerTitle,
      registerPanelDescriptionId: panelDescriptionRegistry.registerTitle,
      registerPanelId: panelIdRegistry.registerTitle,
      registerPanelFinalFocus,
      registerInlineTriggerElement,
      setContentElement,
      getTriggerElement,
      nonModalFinalFocus,
      getOpen,
      setOpen: setInternalOpenAction,
    }),
    [
      getOpen,
      getTriggerElement,
      nonModalFinalFocus,
      panelDescriptionRegistry.registerTitle,
      panelIdRegistry.registerTitle,
      panelTitleRegistry.registerTitle,
      registerInlineTriggerElement,
      registerPanelFinalFocus,
      setContentElement,
      setInternalOpenAction,
    ],
  )

  const defaultPanelId = panelProps?.id ?? generatedPanelId
  const resolvedPanelId = panelIdRegistry.titleId ?? defaultPanelId
  const isPanelMounted = isOpen || Boolean(panelProps?.keepMounted)

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    getInspectorPanelMetaStore(handle).publish({
      panelId: resolvedPanelId,
      isPanelMounted: surface === "panel" && isPanelMounted,
    })
  }, [handle, isPanelMounted, resolvedPanelId, surface])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    getInspectorSheetSurfaceStore(handle).publish(sheetSurface ?? null)
  }, [handle, sheetSurface])

  useIsomorphicLayoutEffect(() => {
    if (handle === undefined) {
      return
    }
    const metaStore = getInspectorPanelMetaStore(handle)
    const sheetStore = getInspectorSheetSurfaceStore(handle)
    return () => {
      metaStore.publish(EMPTY_INSPECTOR_PANEL_META_SNAPSHOT)
      sheetStore.publish(null)
    }
  }, [handle])

  const panelMetaValue = useMemo<AdaptiveInspectorPanelMetaValue>(
    () => ({
      defaultPanelId,
      panelId: resolvedPanelId,
      isPanelMounted,
      panelProps,
      panelTitleId: panelTitleRegistry.titleId,
      panelDescriptionId: panelDescriptionRegistry.titleId,
    }),
    [
      defaultPanelId,
      isPanelMounted,
      panelDescriptionRegistry.titleId,
      panelProps,
      panelTitleRegistry.titleId,
      resolvedPanelId,
    ],
  )

  const inspectorStateValue = useMemo<AdaptiveInspectorState>(
    () => ({
      open: isOpen,
      surface,
      edge,
      resolvedModal: overlay.modal,
      dismissBehavior,
      snapPoints: effectiveSnapPoints,
      activeSnapPoint,
      isVerticalSnapActive,
      isExpanded,
      isAtMinSnapPoint,
    }),
    [
      activeSnapPoint,
      dismissBehavior,
      edge,
      effectiveSnapPoints,
      isAtMinSnapPoint,
      isExpanded,
      isOpen,
      isVerticalSnapActive,
      overlay.modal,
      surface,
    ],
  )

  const inspectorActionsValue = useMemo<AdaptiveInspectorActions>(
    () => ({
      setOpen: setOpenAction,
      setSnapPoint: setSnapPointAction,
      cycleSnapPoint: cycleSnapPointAction,
    }),
    [cycleSnapPointAction, setOpenAction, setSnapPointAction],
  )

  const renderedChildren = resolveOverlayChildren(children, overlay.payload)

  // Always pass a non-undefined `snapPoint` to Base UI Drawer (`null` when
  // horizontal/inactive) so `useControlled` never switches controlled ->
  // uncontrolled during zero-unmount `drawer (bottom) <-> drawer (right)` morphs.
  const drawerControlledSnapPoint: InspectorSnapPoint | null =
    isVerticalSnapActive ? activeSnapPoint : null

  const pointerDismissalFallback =
    disablePointerDismissal ?? overlay.modal === false
  const resolvedDrawerDisablePointerDismissal =
    drawerDisablePointerDismissal ?? pointerDismissalFallback
  const resolvedSheetDisablePointerDismissal =
    sheetDisablePointerDismissal ?? pointerDismissalFallback

  const swipeDirection: DrawerSwipeDirection | undefined =
    surface === "drawer" ? overlay.drawerSwipeDirection : undefined

  const guardedSnapPointsProps: OverlayDrawerSnapPointsConfig = useMemo(() => {
    if (!shouldConfigureSnapPoints || !isVerticalSnapActive) {
      return {
        ...EMPTY_SNAP_POINTS_PROPS,
        snapPoint: drawerControlledSnapPoint,
      }
    }
    return {
      snapPoints: stableSnapPointsArray,
      snapPoint: drawerControlledSnapPoint,
      defaultSnapPoint: initialSnapPoint,
      onSnapPointChange: handleDrawerSnapPointChange,
      snapToSequentialPoints,
    }
  }, [
    drawerControlledSnapPoint,
    handleDrawerSnapPointChange,
    initialSnapPoint,
    isVerticalSnapActive,
    shouldConfigureSnapPoints,
    snapToSequentialPoints,
    stableSnapPointsArray,
  ])

  const surfaceContextValue = useMemo<AdaptiveInspectorSurfaceContextValue>(
    () => ({
      resolved,
      surface,
      edge,
      modal: overlay.modal,
      open: isOpen,
      activeTriggerId: overlay.activeTriggerId,
      sheetSurface,
      handle: handle as AdaptiveOverlayHandle<unknown> | undefined,
      drawerHandle: effectiveDrawerHandle as
        DrawerPrimitive.Handle<unknown> | undefined,
      sheetHandle: effectiveSheetHandle as
        DialogPrimitive.Handle<unknown> | undefined,
      getTriggerProps:
        overlay.getTriggerProps as AdaptiveInspectorSurfaceContextValue["getTriggerProps"],
      getContentProps: overlay.getContentProps,
    }),
    [
      edge,
      effectiveDrawerHandle,
      effectiveSheetHandle,
      handle,
      isOpen,
      overlay.activeTriggerId,
      overlay.getContentProps,
      overlay.getTriggerProps,
      overlay.modal,
      resolved,
      sheetSurface,
      surface,
    ],
  )

  const resolvedTriggerId =
    triggerId !== undefined
      ? triggerId
      : handle !== undefined
        ? overlay.activeTriggerId
        : undefined

  const adaptedRootValue = useMemo<AdaptiveInspectorAdaptedRootValue>(
    () => ({
      rootProps: overlayRootProps,
      swipeDirection,
      showSwipeHandle,
      drawerDisablePointerDismissal: resolvedDrawerDisablePointerDismissal,
      sheetDisablePointerDismissal: resolvedSheetDisablePointerDismissal,
      drawerHandle: effectiveDrawerHandle as
        DrawerPrimitive.Handle<unknown> | undefined,
      sheetHandle: effectiveSheetHandle as
        DialogPrimitive.Handle<unknown> | undefined,
      triggerId: resolvedTriggerId,
      defaultTriggerId,
      snapPointsProps: guardedSnapPointsProps,
    }),
    [
      defaultTriggerId,
      effectiveDrawerHandle,
      effectiveSheetHandle,
      guardedSnapPointsProps,
      overlayRootProps,
      resolvedDrawerDisablePointerDismissal,
      resolvedSheetDisablePointerDismissal,
      resolvedTriggerId,
      showSwipeHandle,
      swipeDirection,
    ],
  )

  // Keep renderedChildren at a single invariant fiber position across
  // `"panel" <-> "drawer" <-> "sheet"` so sibling canvas subtrees never
  // remount on Breakpoint Surface swaps. AdaptiveInspectorContent mounts
  // the isolated surface Root on adapted Surfaces and binds triggers via
  // primitive handles.
  return (
    <AdaptiveInspectorSurfaceContext value={surfaceContextValue}>
      <AdaptiveInspectorInternalActionsContext value={internalActionsValue}>
        <AdaptiveInspectorPanelMetaContext value={panelMetaValue}>
          <AdaptiveInspectorAdaptedRootContext value={adaptedRootValue}>
            <AdaptiveInspectorActionsContext value={inspectorActionsValue}>
              <AdaptiveInspectorStateContext value={inspectorStateValue}>
                {renderedChildren}
              </AdaptiveInspectorStateContext>
            </AdaptiveInspectorActionsContext>
          </AdaptiveInspectorAdaptedRootContext>
        </AdaptiveInspectorPanelMetaContext>
      </AdaptiveInspectorInternalActionsContext>
    </AdaptiveInspectorSurfaceContext>
  )
}
