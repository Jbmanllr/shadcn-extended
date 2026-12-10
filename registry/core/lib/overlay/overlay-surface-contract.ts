import type { ComponentProps, ReactElement, ReactNode, RefObject } from "react"

import type {
  Breakpoint,
  DrawerSwipeDirection,
  EdgeDirection,
  OverlayModalMode,
  ResolvedSurfaceVariant,
  ResponsiveInput,
  ResponsiveModalProp,
  ResponsiveOverlayInput,
  ResponsiveSurfaceSpec,
} from "@/lib/responsive-engine"
import { warnDevOnce } from "@/lib/runtime-primitives"

/**
 * Adapted Surface union available by default without opting into `sheetSurface`.
 */
export type AdaptedSurfaceWithoutSheet = "drawer"

/**
 * Surface spec union excluding `"sheet"` / `"sheet-*"` for components without
 * opt-in `sheetSurface`.
 */
export type ResponsiveSurfaceSpecWithoutSheet<TNative extends string> =
  ResponsiveSurfaceSpec<TNative | AdaptedSurfaceWithoutSheet>

/**
 * Breakpoint-to-Surface input excluding `"sheet"` / `"sheet-*"` when
 * `sheetSurface` is omitted.
 */
export type ResponsiveOverlayInputWithoutSheet<
  TNative extends string,
  TBreakpoint extends string = Breakpoint,
> = ResponsiveInput<TNative | AdaptedSurfaceWithoutSheet, TBreakpoint>

/**
 * Breakpoint-to-Surface input unlocking `"sheet"` / `"sheet-*"` when
 * `sheetSurface` is explicitly opted in.
 */
export type ResponsiveOverlayInputWithSheet<
  TNative extends string,
  TBreakpoint extends string = Breakpoint,
> = ResponsiveOverlayInput<TNative, TBreakpoint>

export type OverlayDrawerSnapPoint = number | string

export interface OverlaySurfaceChangeEventDetails {
  readonly reason: string
  readonly event: Event
  cancel(): void
  allowPropagation(): void
  readonly isCanceled: boolean
  readonly isPropagationAllowed: boolean
  readonly preventUnmountOnClose?: (() => void) | undefined
  readonly trigger?: Element | undefined
}

export interface SyntheticOverlayChangeEventDetails<
  TReason extends string = "none",
  TEvent extends Event = Event,
> extends OverlaySurfaceChangeEventDetails {
  readonly reason: TReason
  readonly event: TEvent
  readonly preventUnmountOnClose: () => void
  readonly trigger: Element | undefined
}

export interface CreateOverlayChangeEventDetailsOptions<
  TReason extends string = "none",
  TEvent extends Event = Event,
> {
  readonly reason?: TReason | undefined
  readonly event?: TEvent | undefined
  readonly trigger?: Element | undefined
  readonly onPreventUnmountOnClose?: (() => void) | undefined
}

/**
 * Canonical synthetic Base UI `ChangeEventDetails` factory shared across
 * imperative close, keyboard shortcuts, drill-down, and custom-surface dismiss paths.
 */
export function createOverlayChangeEventDetails<
  TReason extends string = "none",
  TEvent extends Event = Event,
>(
  options?: CreateOverlayChangeEventDetailsOptions<TReason, TEvent>,
): SyntheticOverlayChangeEventDetails<TReason, TEvent>
export function createOverlayChangeEventDetails(
  options?: CreateOverlayChangeEventDetailsOptions<string, Event>,
): SyntheticOverlayChangeEventDetails<string, Event> {
  let canceled = false
  let propagationAllowed = false
  const reason = options?.reason ?? "none"
  const event = options?.event ?? new Event("close")
  const trigger = options?.trigger
  const onPreventUnmountOnClose = options?.onPreventUnmountOnClose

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
    preventUnmountOnClose() {
      onPreventUnmountOnClose?.()
    },
    get isCanceled() {
      return canceled
    },
    get isPropagationAllowed() {
      return propagationAllowed
    },
  }
}

export function wrapOverlayChangeEventDetails(
  rawDetails: OverlaySurfaceChangeEventDetails | undefined,
  onPreventUnmountOnClose: () => void,
): OverlaySurfaceChangeEventDetails {
  if (rawDetails === undefined) {
    return createOverlayChangeEventDetails({
      reason: "none",
      event: new Event("change"),
      onPreventUnmountOnClose,
    })
  }
  return {
    get reason() {
      return rawDetails.reason
    },
    get event() {
      return rawDetails.event
    },
    get trigger() {
      return rawDetails.trigger
    },
    get isCanceled() {
      return rawDetails.isCanceled
    },
    get isPropagationAllowed() {
      return rawDetails.isPropagationAllowed
    },
    cancel() {
      rawDetails.cancel()
    },
    allowPropagation() {
      rawDetails.allowPropagation()
    },
    preventUnmountOnClose() {
      onPreventUnmountOnClose()
      rawDetails.preventUnmountOnClose?.()
    },
  }
}

function isOverlayModalMode(value: unknown): value is OverlayModalMode {
  return typeof value === "boolean" || value === "trap-focus"
}

export function resolveOverlayModalMode(
  modal: ResponsiveModalProp<string> | undefined,
  surface: string,
  defaults: OverlayModalMode | Readonly<Record<string, OverlayModalMode>>,
): OverlayModalMode {
  const surfaceDefault = isOverlayModalMode(defaults)
    ? defaults
    : (defaults[surface] ?? true)
  if (modal === undefined) {
    return surfaceDefault
  }
  if (isOverlayModalMode(modal)) {
    return modal
  }
  return modal[surface] ?? surfaceDefault
}

type OverlaySnapPointChangeCallback = {
  bivarianceHack(
    snapPoint: OverlayDrawerSnapPoint | null,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ): void
}["bivarianceHack"]

type OverlaySurfaceOpenChangeCallback = {
  bivarianceHack(
    open: boolean,
    eventDetails: OverlaySurfaceChangeEventDetails,
  ): void
}["bivarianceHack"]

export interface OverlayDrawerSnapPointsConfig {
  readonly snapPoints?: OverlayDrawerSnapPoint[] | undefined
  readonly snapPoint?: OverlayDrawerSnapPoint | null | undefined
  readonly defaultSnapPoint?: OverlayDrawerSnapPoint | null | undefined
  readonly onSnapPointChange?: OverlaySnapPointChangeCallback | undefined
  readonly snapToSequentialPoints?: boolean | undefined
}

export const EMPTY_SNAP_POINTS: OverlayDrawerSnapPointsConfig =
  /* @__PURE__ */ Object.freeze({
    snapPoints: undefined,
    snapPoint: undefined,
    defaultSnapPoint: undefined,
    onSnapPointChange: undefined,
    snapToSequentialPoints: undefined,
  })

export interface AdaptiveOverlaySurfaceSnapshot {
  readonly activeSurface: string | null
  readonly activeEdge: EdgeDirection | null
}

export const EMPTY_SURFACE_SNAPSHOT: AdaptiveOverlaySurfaceSnapshot =
  /* @__PURE__ */ Object.freeze({
    activeSurface: null,
    activeEdge: null,
  })

export function getEmptySurfaceSnapshot(): AdaptiveOverlaySurfaceSnapshot {
  return EMPTY_SURFACE_SNAPSHOT
}

/**
 * Structural handle interfaces declared inline inside `overlay-surface-contract.ts`
 * (zero `import` or `import type` from `@/lib/adaptive-handle`) so consumers
 * that omit `createAdaptiveOverlayHandle` bundle literal `0 B` and write `0`
 * unused handle files to disk.
 */
export interface AdaptiveOverlayHandleStateSnapshotLike<Payload = unknown> {
  readonly open: boolean
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayHandleTriggerMetaSnapshotLike<
  Payload = unknown,
> {
  readonly payload: Payload | undefined
  readonly activeTriggerId: string | null
  readonly openedWithoutTrigger: boolean
}

export interface AdaptiveOverlayHandleRootBridgeLike<Payload = unknown> {
  readonly open: (triggerId: string | null) => boolean
  readonly openWithPayload: (payload: Payload) => boolean
  readonly close: () => boolean
}

export interface AdaptiveOverlayHandleLike<Payload = unknown> {
  open(triggerId: string | null): void
  openWithPayload(payload: Payload): void
  close(): void
  readonly isOpen: boolean
  subscribeState(listener: () => void): () => void
  getStateSnapshot(): AdaptiveOverlayHandleStateSnapshotLike<Payload>
  getServerStateSnapshot(): AdaptiveOverlayHandleStateSnapshotLike<Payload>
  subscribeTriggerMeta(listener: () => void): () => void
  getTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>
  getServerTriggerMetaSnapshot(): AdaptiveOverlayHandleTriggerMetaSnapshotLike<Payload>
  setActiveSurface(surface: string | null, edge?: EdgeDirection | null): void
  syncState(
    next: Partial<AdaptiveOverlayHandleStateSnapshotLike<Payload>>,
  ): void
  registerTrigger(
    triggerId: string,
    entry: Partial<{
      readonly payload: Payload | undefined
      readonly element: HTMLElement | null
    }>,
  ): () => void
  getTrigger(triggerId: string):
    | {
        readonly payload: Payload | undefined
        readonly element: HTMLElement | null
      }
    | undefined
  getTriggerIds(): readonly string[]
  findTriggerIdByElement(element: Element | null | undefined): string | null
  attachRoot(bridge: AdaptiveOverlayHandleRootBridgeLike<Payload>): () => void
  getPendingOpenIntent():
    | {
        readonly activeTriggerId: string | null
        readonly openedWithoutTrigger: boolean
        readonly payload: Payload | undefined
      }
    | undefined
}

export interface AdaptiveOverlaySurfaceHandleLike<
  Payload = unknown,
> extends AdaptiveOverlayHandleLike<Payload> {
  readonly subscribeSurface?: ((listener: () => void) => () => void) | undefined
  readonly getSurfaceSnapshot?:
    (() => AdaptiveOverlaySurfaceSnapshot) | undefined
  readonly getServerSurfaceSnapshot?:
    (() => AdaptiveOverlaySurfaceSnapshot) | undefined
  readonly getPrimitiveHandle?:
    (<THandle>(key: string, factory: () => THandle) => THandle) | undefined
}

export function getOverlayPrimitiveHandle<THandle>(
  handle:
    | {
        readonly getPrimitiveHandle?:
          (<T>(key: string, factory: () => T) => T) | undefined
      }
    | undefined,
  key: string,
  factory: () => THandle,
  active = true,
): THandle | undefined {
  return handle !== undefined &&
    active &&
    handle.getPrimitiveHandle !== undefined
    ? handle.getPrimitiveHandle(key, factory)
    : undefined
}

export interface OverlayDrawerOptions extends OverlayDrawerSnapPointsConfig {
  readonly showSwipeHandle?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface OverlaySheetOptions {
  readonly disablePointerDismissal?: boolean | undefined
}

export type OverlayShowCloseButton<S extends string = "drawer" | "sheet"> =
  boolean | Partial<Record<S, boolean>>

export interface OverlaySurfacePrimitiveActions {
  readonly close: () => void
  readonly unmount: () => void
}

export type OverlaySurfaceFinalFocusInteractionType =
  "mouse" | "touch" | "pen" | "keyboard" | ""

export type OverlaySurfaceFinalFocus =
  | boolean
  | RefObject<HTMLElement | null>
  | ((
      closeType: OverlaySurfaceFinalFocusInteractionType,
    ) => boolean | HTMLElement | null | void)
  | undefined

export type OverlaySurfacePayloadRenderFn<Payload = unknown> = (arg: {
  readonly payload: Payload | undefined
}) => ReactNode

export interface OverlaySurfaceTriggerHandleLike {
  readonly getTriggerIds: () => readonly string[]
  readonly getTrigger: (
    triggerId: string,
  ) => { readonly element: HTMLElement | null } | undefined
}

export type OverlaySurfaceRenderProp =
  | ReactElement
  | ((
      props: Record<string, unknown>,
      state: Record<string, unknown>,
    ) => ReactElement)

export interface OverlaySheetSurfaceRootProps<Payload = unknown> {
  readonly open?: boolean | undefined
  readonly defaultOpen?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly onOpenChange?: OverlaySurfaceOpenChangeCallback | undefined
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  readonly actionsRef?:
    RefObject<OverlaySurfacePrimitiveActions | null> | undefined
  readonly handle?: unknown
  readonly triggerId?: string | null | undefined
  readonly defaultTriggerId?: string | null | undefined
  readonly children?: ReactNode | undefined
  readonly _payloadType?: Payload | undefined
}

export interface OverlaySheetSurfaceTriggerProps<
  Payload = unknown,
> extends Omit<ComponentProps<"button">, "className"> {
  readonly edge?: EdgeDirection | undefined
  readonly handle?: unknown
  readonly payload?: Payload | undefined
  readonly nativeButton?: boolean | undefined
  readonly render?: OverlaySurfaceRenderProp | undefined
  readonly className?: string | undefined
}

export interface OverlaySheetSurfaceContentProps extends Omit<
  ComponentProps<"div">,
  "className"
> {
  readonly edge: EdgeDirection
  readonly className?: string | undefined
  readonly innerClassName?: string | undefined
  readonly innerDataSlot?: string | undefined
  readonly padUnstructured?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
  readonly showCloseButton?: boolean | undefined
  readonly closeIcon?: ReactNode | undefined
  readonly open?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly initialFocus?: OverlaySurfaceFinalFocus | undefined
  readonly finalFocus?: OverlaySurfaceFinalFocus | undefined
  readonly render?: OverlaySurfaceRenderProp | undefined
  readonly onOutsideDismissOpenChange?:
    OverlaySurfaceOpenChangeCallback | undefined
  readonly outsideDismissHandle?: OverlaySurfaceTriggerHandleLike | undefined
  readonly getDismissTriggerElement?: (() => HTMLElement | null) | undefined
  readonly warnMissingAccessibleName?: boolean | undefined
  readonly componentName?: string | undefined
}

export interface OverlaySheetSurfaceHeaderProps extends ComponentProps<"div"> {
  readonly edge?: EdgeDirection | undefined
  readonly clearCloseButton?: boolean | undefined
}

export interface OverlaySheetSurfaceFooterProps extends ComponentProps<"div"> {
  readonly edge?: EdgeDirection | undefined
  readonly showCloseButton?: boolean | undefined
}

export interface OverlaySheetSurfaceBodyProps extends ComponentProps<"div"> {
  readonly dataSlot?: string | undefined
  readonly edge?: EdgeDirection | undefined
}

export interface OverlaySheetSurfaceTitleProps extends Omit<
  ComponentProps<"h2">,
  "className"
> {
  readonly edge?: EdgeDirection | undefined
  readonly className?: string | undefined
  readonly render?: OverlaySurfaceRenderProp | undefined
}

export interface OverlaySheetSurfaceDescriptionProps extends Omit<
  ComponentProps<"p">,
  "className"
> {
  readonly edge?: EdgeDirection | undefined
  readonly className?: string | undefined
  readonly render?: OverlaySurfaceRenderProp | undefined
}

export interface OverlaySheetSurfaceCloseProps extends Omit<
  ComponentProps<"button">,
  "className"
> {
  readonly edge?: EdgeDirection | undefined
  readonly nativeButton?: boolean | undefined
  readonly className?: string | undefined
  readonly render?: OverlaySurfaceRenderProp | undefined
}

/**
 * Structural adapter interface satisfied by `sheetSurface` exported from
 * `@/components/ui/sheet-surface`. Declared in pure `registry/core/` with zero
 * `@base-ui/react` or UI imports so default adaptive components type their
 * opt-in `sheetSurface` prop with literal `0 B` `sheet-surface.tsx` and
 * `0 B` `sheet.tsx`.
 */
export interface OverlaySheetSurfaceAdapter {
  readonly kind: "sheet"
  readonly Root: <Payload = unknown>(
    props: OverlaySheetSurfaceRootProps<Payload>,
  ) => ReactNode
  readonly Trigger: <Payload = unknown>(
    props: OverlaySheetSurfaceTriggerProps<Payload>,
  ) => ReactNode
  readonly Content: (props: OverlaySheetSurfaceContentProps) => ReactNode
  readonly Header: (props: OverlaySheetSurfaceHeaderProps) => ReactNode
  readonly Footer: (props: OverlaySheetSurfaceFooterProps) => ReactNode
  readonly Body: (props: OverlaySheetSurfaceBodyProps) => ReactNode
  readonly Title: (props: OverlaySheetSurfaceTitleProps) => ReactNode
  readonly Description: (
    props: OverlaySheetSurfaceDescriptionProps,
  ) => ReactNode
  readonly Close: (props: OverlaySheetSurfaceCloseProps) => ReactNode
}

/**
 * Discriminated-union prop contract for opt-in `sheetSurface` narrowing
 * (ADR-0018):
 * - When `sheetSurface` is omitted (`undefined`), TypeScript rejects `"sheet"` /
 *   `"sheet-*"` in `responsive` and rejects `sheetProps` (`never`).
 * - When `sheetSurface` is provided, `"sheet"` / `"sheet-*"` and `sheetProps`
 *   are accepted cleanly.
 */
export type SheetSurfaceOptInProps<
  TNative extends string,
  TSheetSurface = OverlaySheetSurfaceAdapter,
  TSheetProps = OverlaySheetOptions,
  TBreakpoint extends string = Breakpoint,
> =
  | {
      readonly sheetSurface?: undefined
      readonly responsive?:
        ResponsiveOverlayInputWithoutSheet<TNative, TBreakpoint> | undefined
      readonly sheetProps?: never
    }
  | {
      readonly sheetSurface: TSheetSurface
      readonly responsive?:
        ResponsiveOverlayInputWithSheet<TNative, TBreakpoint> | undefined
      readonly sheetProps?: TSheetProps | undefined
    }

/**
 * Discriminated-union prop contract for Hybrid Components (`coarseSurface` +
 * `responsive`) with opt-in `sheetSurface` narrowing (ADR-0018):
 * - When `sheetSurface` is omitted (`undefined`), TypeScript rejects `"sheet"` /
 *   `"sheet-*"` in BOTH `responsive` and `coarseSurface`, and rejects `sheetProps`.
 * - When `sheetSurface` is provided, `"sheet"` / `"sheet-*"` in both props and
 *   `sheetProps` are accepted cleanly.
 */
export type HybridSheetSurfaceOptInProps<
  TNative extends string,
  TCoarseNative extends string = TNative,
  TSheetSurface = OverlaySheetSurfaceAdapter,
  TSheetProps = OverlaySheetOptions,
  TBreakpoint extends string = Breakpoint,
> =
  | {
      readonly sheetSurface?: undefined
      readonly responsive?:
        ResponsiveOverlayInputWithoutSheet<TNative, TBreakpoint> | undefined
      readonly coarseSurface?:
        | ResponsiveSurfaceSpec<TCoarseNative | AdaptedSurfaceWithoutSheet>
        | undefined
      readonly sheetProps?: never
    }
  | {
      readonly sheetSurface: TSheetSurface
      readonly responsive?:
        ResponsiveOverlayInputWithSheet<TNative, TBreakpoint> | undefined
      readonly coarseSurface?:
        ResponsiveSurfaceSpec<TCoarseNative | "drawer" | "sheet"> | undefined
      readonly sheetProps?: TSheetProps | undefined
    }

const SHEET_FALLBACK_WARNED_COMPONENTS = /* @__PURE__ */ new Set<string>()

/**
 * Maps a domain Edge Direction (`"bottom" | "top" | "left" | "right"`) to
 * Base UI stock `Drawer`'s `swipeDirection` (`"down" | "up" | "left" | "right"`).
 */
export function edgeToDrawerSwipeDirection(
  edge: EdgeDirection | undefined,
): DrawerSwipeDirection {
  switch (edge) {
    case "top":
      return "up"
    case "left":
      return "left"
    case "right":
      return "right"
    default:
      return "down"
  }
}

export function isVerticalEdge(edge: EdgeDirection | undefined): boolean {
  return edge === "bottom" || edge === "top"
}

export function resolveOverlayDrawerSnapPoints(
  hasVerticalDrawer: boolean,
  surface: string,
  edge: EdgeDirection | undefined,
  drawerProps: OverlayDrawerOptions | undefined,
): OverlayDrawerSnapPointsConfig {
  const hasSnapPoints =
    drawerProps?.snapPoints != null && drawerProps.snapPoints.length > 0
  if (!hasSnapPoints) {
    return EMPTY_SNAP_POINTS
  }
  if (surface === "drawer" && isVerticalEdge(edge)) {
    return {
      snapPoints: drawerProps.snapPoints,
      snapPoint: drawerProps.snapPoint,
      defaultSnapPoint: drawerProps.defaultSnapPoint,
      onSnapPointChange: drawerProps.onSnapPointChange,
      snapToSequentialPoints: drawerProps.snapToSequentialPoints,
    }
  }
  if (
    surface === "drawer" &&
    hasVerticalDrawer &&
    drawerProps.snapPoint === undefined
  ) {
    return {
      ...EMPTY_SNAP_POINTS,
      defaultSnapPoint:
        drawerProps.defaultSnapPoint ?? drawerProps.snapPoints[0],
    }
  }
  return EMPTY_SNAP_POINTS
}

export function resolveOverlayShowCloseButton<S extends string>(
  showCloseButton: OverlayShowCloseButton<S> | undefined,
  surface: S,
): boolean {
  const defaultShow = surface !== "drawer"
  if (showCloseButton === undefined) {
    return defaultShow
  }
  if (typeof showCloseButton === "boolean") {
    return showCloseButton
  }
  return showCloseButton[surface] ?? defaultShow
}

export function resolveOverlayChildren<Payload>(
  children: ReactNode | OverlaySurfacePayloadRenderFn<Payload> | undefined,
  payload: Payload | undefined,
): ReactNode {
  return typeof children === "function" ? children({ payload }) : children
}

export interface ResolveSheetSurfaceFallbackOptions {
  readonly allowSheet: boolean
  readonly defaultDrawerEdge: EdgeDirection
}

export interface ResolvedSheetSurfaceFallbackResult<TNative extends string> {
  readonly resolved: ResolvedSurfaceVariant<TNative | "drawer" | "sheet">
  readonly didFallback: boolean
}

/**
 * Pure runtime fallback guard: when a component resolves to `"sheet"` via
 * global `<ResponsiveProvider defaultResponsive={...}>` or untyped JavaScript
 * without opting into `sheetSurface`, downgrades to the Default Fallback
 * Surface (`"drawer"`) at `defaultDrawerEdge`.
 */
export function resolveSheetSurfaceFallback<TNative extends string>(
  resolved: ResolvedSurfaceVariant<TNative | "drawer" | "sheet">,
  { allowSheet, defaultDrawerEdge }: ResolveSheetSurfaceFallbackOptions,
): ResolvedSheetSurfaceFallbackResult<TNative> {
  if (allowSheet || resolved.surface !== "sheet") {
    return { resolved, didFallback: false }
  }
  const fallback = Object.freeze({
    surface: "drawer" as const,
    edge: defaultDrawerEdge,
    swipeDirection: edgeToDrawerSwipeDirection(defaultDrawerEdge),
  }) as ResolvedSurfaceVariant<TNative | "drawer" | "sheet">
  return { resolved: fallback, didFallback: true }
}

/**
 * Emits a single deduplicated `[systheme]` dev warning when a component
 * falls back from `"sheet"` to `"drawer"` because `sheetSurface` was omitted.
 */
export function warnSheetSurfaceFallbackOnce(componentName: string): void {
  warnDevOnce(
    SHEET_FALLBACK_WARNED_COMPONENTS,
    `${componentName}:sheet-fallback`,
    `[systheme] ${componentName}: resolved to "sheet" without \`sheetSurface\` opted in; falling back to the Default Fallback Surface ("drawer").`,
  )
}

export function isConnectedOverlayHTMLElement(
  target: unknown,
): target is HTMLElement {
  if (target === null || target === undefined || typeof target !== "object") {
    return false
  }
  if (!("isConnected" in target) || target.isConnected !== true) {
    return false
  }
  const ownerView =
    "ownerDocument" in target &&
    target.ownerDocument !== null &&
    typeof target.ownerDocument === "object"
      ? (target.ownerDocument as Document).defaultView
      : null
  if (
    ownerView?.HTMLElement !== undefined &&
    target instanceof ownerView.HTMLElement
  ) {
    return true
  }
  if (typeof HTMLElement !== "undefined") {
    return target instanceof HTMLElement
  }
  return "focus" in target && typeof target.focus === "function"
}

export function resolveOverlayFinalFocusTarget(
  userFinalFocus: OverlaySurfaceFinalFocus,
  fallbackElement: HTMLElement | null,
  interactionType: OverlaySurfaceFinalFocusInteractionType,
): HTMLElement | boolean {
  const connectedFallback = isConnectedOverlayHTMLElement(fallbackElement)
    ? fallbackElement
    : null
  if (userFinalFocus === false) {
    return false
  }
  if (userFinalFocus === true || userFinalFocus === undefined) {
    return connectedFallback ?? true
  }
  if (typeof userFinalFocus === "function") {
    const result = userFinalFocus(interactionType)
    if (result === false || result === undefined) {
      return false
    }
    if (result === true || result === null) {
      return connectedFallback ?? true
    }
    return isConnectedOverlayHTMLElement(result) ? result : false
  }
  return isConnectedOverlayHTMLElement(userFinalFocus.current)
    ? userFinalFocus.current
    : false
}

export function resolveEmptyStateClassName<
  TState extends object = Record<string, never>,
>(
  className: string | ((state: TState) => string | undefined) | undefined,
): string | undefined {
  return typeof className === "function" ? className({} as TState) : className
}

function getIdLookupRoot(element: Element): Document | ShadowRoot | null {
  if (typeof element.getRootNode === "function") {
    const root = element.getRootNode()
    if (
      root !== null &&
      typeof root === "object" &&
      "getElementById" in root &&
      typeof (root as Document | ShadowRoot).getElementById === "function"
    ) {
      return root as Document | ShadowRoot
    }
  }
  return element.ownerDocument ?? null
}

function hasNonEmptyAccessibleLabelText(target: Element): boolean {
  if ((target.textContent ?? "").trim().length > 0) {
    return true
  }
  const ariaLabel = target.getAttribute("aria-label")
  if (ariaLabel !== null && ariaLabel.trim().length > 0) {
    return true
  }
  const alt = target.getAttribute("alt")
  if (alt !== null && alt.trim().length > 0) {
    return true
  }
  if (typeof target.querySelectorAll === "function") {
    const labelledDescendants = target.querySelectorAll(
      "img[alt], [aria-label]",
    )
    for (const descendant of labelledDescendants) {
      const descAriaLabel = descendant.getAttribute("aria-label")
      if (descAriaLabel !== null && descAriaLabel.trim().length > 0) {
        return true
      }
      const descAlt = descendant.getAttribute("alt")
      if (descAlt !== null && descAlt.trim().length > 0) {
        return true
      }
    }
  }
  return false
}

/**
 * Pure DOM accessibility check verifying a `dialog` / `alertdialog` element
 * carries a non-empty `aria-label` or connected `aria-labelledby` target.
 */
export function hasAccessibleDialogName(element: Element): boolean {
  const ariaLabel = element.getAttribute("aria-label")
  if (ariaLabel !== null && ariaLabel.trim().length > 0) {
    return true
  }
  const ariaLabelledBy = element.getAttribute("aria-labelledby")
  if (ariaLabelledBy === null) {
    return false
  }
  const trimmedLabelledBy = ariaLabelledBy.trim()
  if (trimmedLabelledBy.length === 0) {
    return false
  }
  if (element.isConnected === true) {
    const idRoot = getIdLookupRoot(element)
    if (idRoot !== null) {
      for (const id of trimmedLabelledBy.split(/\s+/)) {
        const target = idRoot.getElementById(id)
        if (target !== null && hasNonEmptyAccessibleLabelText(target)) {
          return true
        }
      }
      return false
    }
  }
  return true
}
