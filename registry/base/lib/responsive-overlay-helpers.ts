"use client"

import {
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"

import {
  isDevEnvironment,
  isEdgeDirection,
  type CompiledResponsiveTable,
  type DrawerSwipeDirection,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import type {
  ResponsiveOverlayHandle,
  ResponsiveOverlayHandleRootBridge,
  ResponsiveOverlayHandleSnapshot,
} from "@/lib/responsive-overlay-handle"

export { isDevEnvironment }

export const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect

export interface UseAnchoredNativeTriggerGuardOptions {
  readonly handle:
    { readonly getTriggerIds: () => readonly string[] } | undefined
  readonly triggerCount: number
  readonly isAnchoredSurface: boolean
  readonly open: boolean
  readonly triggerId: string | null | undefined
  readonly inlineTriggerIds: readonly string[]
  readonly closeOverlay: () => void
  readonly componentName: string
  readonly surfaceName: string
}

export interface AnchoredNativeTriggerGuardResult {
  readonly resolvedAnchorTriggerId: string | null | undefined
  readonly canAnchor: boolean
}

/**
 * Guards unanchored or missing-trigger opens on anchored Native Surfaces
 * (`"popover"`, `"dropdown"`, `"hover-card"`), including live Drawer/Sheet →
 * Native Surface resizes. Checks post-commit so sibling detached triggers can
 * register before deciding whether to close gracefully.
 */
export function useAnchoredNativeTriggerGuard({
  handle,
  triggerCount,
  isAnchoredSurface,
  open,
  triggerId,
  inlineTriggerIds,
  closeOverlay,
  componentName,
  surfaceName,
}: UseAnchoredNativeTriggerGuardOptions): AnchoredNativeTriggerGuardResult {
  const resolvedAnchorTriggerId =
    handle !== undefined && isAnchoredSurface
      ? resolveAnchoredTriggerId(
          triggerId,
          handle.getTriggerIds(),
          inlineTriggerIds,
        )
      : triggerId

  const canAnchor =
    handle === undefined ||
    !isAnchoredSurface ||
    resolvedAnchorTriggerId !== null

  const handleCloseOverlay = useEffectEvent(closeOverlay)

  useEffect(() => {
    if (handle === undefined || !isAnchoredSurface || !open) {
      return
    }
    const anchorId = resolveAnchoredTriggerId(
      triggerId,
      handle.getTriggerIds(),
      inlineTriggerIds,
    )
    if (anchorId !== null) {
      return
    }
    if (isDevEnvironment()) {
      console.warn(
        `[shadcn-extended] ${componentName}: Cannot open anchored "${surfaceName}" Surface without a mounted trigger. Pass a mounted trigger id to \`handle.open(triggerId)\` or mount a single trigger as fallback; closing gracefully.`,
      )
    }
    handleCloseOverlay()
  }, [
    componentName,
    handle,
    inlineTriggerIds,
    isAnchoredSurface,
    open,
    surfaceName,
    triggerCount,
    triggerId,
  ])

  return { resolvedAnchorTriggerId, canAnchor }
}

/**
 * Anchor resolver for detached `ResponsiveOverlayHandle` usage on anchored
 * Native Surfaces: requires `requestedTriggerId` to be mounted when provided,
 * falls back to a lone mounted inline or detached trigger when unanchored, and
 * returns `null` when absent or ambiguous so callers close instead of letting Base UI throw.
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

  const registerInlineTrigger = useCallback((inlineId: string) => {
    setInlineTriggerIds((previous) =>
      previous.includes(inlineId) ? previous : [...previous, inlineId],
    )
    return () => {
      setInlineTriggerIds((previous) =>
        previous.includes(inlineId)
          ? previous.filter((id) => id !== inlineId)
          : previous,
      )
    }
  }, [])

  return {
    inlineTriggerIds,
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

export type ResponsiveOverlayFinalFocusInteractionType = Parameters<
  Extract<ResponsiveOverlayFinalFocus, (...args: never[]) => unknown>
>[0]

export type ResolvedFinalFocusTarget = HTMLElement | boolean

export interface ResolveAndFocusTargetOptions {
  readonly interactionType?:
    ResponsiveOverlayFinalFocusInteractionType | undefined
  readonly preventScroll?: boolean | undefined
}

function resolveConnectedElement(
  element: HTMLElement | null | undefined,
): HTMLElement | null {
  if (element !== null && element !== undefined && element.isConnected) {
    return element
  }
  return null
}

/**
 * Pure resolver for Base UI `finalFocus` values (`boolean`, `RefObject`, or
 * callback). Preserves explicit `false` (suppress focus) vs `true` (default
 * Base UI focus restoration) semantics while filtering disconnected elements.
 */
export function resolveFinalFocusTarget(
  finalFocus: ResponsiveOverlayFinalFocus,
  fallbackElement: HTMLElement | null = null,
  interactionType: ResponsiveOverlayFinalFocusInteractionType = "",
): ResolvedFinalFocusTarget {
  const connectedFallback = resolveConnectedElement(fallbackElement)

  if (finalFocus === false) {
    return false
  }
  if (finalFocus === true || finalFocus === undefined) {
    return connectedFallback ?? true
  }
  if (typeof finalFocus === "function") {
    const result = finalFocus(interactionType)
    if (result === false || result === undefined) {
      return false
    }
    if (result === true || result === null) {
      return connectedFallback ?? true
    }
    return resolveConnectedElement(result) ?? false
  }
  return resolveConnectedElement(finalFocus.current) ?? false
}

/**
 * Resolves a Base UI `finalFocus` target and calls `.focus(...)` when it
 * resolves to a connected `HTMLElement`. Returns the focused element, or
 * `null` when focus was suppressed, disconnected, or deferred to Base UI.
 */
export function resolveAndFocusTarget(
  finalFocus: ResponsiveOverlayFinalFocus,
  fallbackElement: HTMLElement | null = null,
  options?: ResolveAndFocusTargetOptions,
): HTMLElement | null {
  const target = resolveFinalFocusTarget(
    finalFocus,
    fallbackElement,
    options?.interactionType ?? "",
  )
  if (typeof target === "boolean" || !target.isConnected) {
    return null
  }
  if (options?.preventScroll !== undefined) {
    target.focus({ preventScroll: options.preventScroll })
  } else {
    target.focus()
  }
  return target
}

export type DrawerSnapPoint = number | string

export interface DrawerSnapPointsConfig {
  readonly snapPoints?: DrawerSnapPoint[] | undefined
  readonly snapPoint?: DrawerSnapPoint | null | undefined
  readonly defaultSnapPoint?: DrawerSnapPoint | null | undefined
  readonly onSnapPointChange?:
    DrawerPrimitive.Root.Props["onSnapPointChange"] | undefined
  readonly snapToSequentialPoints?: boolean | undefined
}

export interface ResponsiveDrawerOptions extends DrawerSnapPointsConfig {
  readonly showSwipeHandle?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
}

export interface ResponsiveSheetOptions {
  readonly disablePointerDismissal?: boolean | undefined
}

/**
 * Coerces a 3-state `OverlayModalMode` (`boolean | "trap-focus"`) into the
 * strict boolean `modal` prop expected by Base UI Menu / Select roots.
 */
export function toBooleanModal(mode: OverlayModalMode): boolean {
  return mode !== false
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

export function isDrawerSwipeDirection(
  value: unknown,
): value is DrawerSwipeDirection {
  return (
    value === "down" || value === "up" || value === "left" || value === "right"
  )
}

function isOverlayModalMode(value: unknown): value is OverlayModalMode {
  return typeof value === "boolean" || value === "trap-focus"
}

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

export function resolveForcedNativeNonModal<Native extends string>(
  modal: ResponsiveModalProp<Native | "drawer" | "sheet"> | undefined,
  nativeSurface: Native,
): Partial<Record<Native | "drawer" | "sheet", OverlayModalMode>> | undefined {
  if (modal === undefined) {
    return undefined
  }
  const next: Partial<Record<Native | "drawer" | "sheet", OverlayModalMode>> =
    {}
  if (isOverlayModalMode(modal)) {
    const adapted: Partial<Record<"drawer" | "sheet", OverlayModalMode>> = {
      drawer: modal,
      sheet: modal,
    }
    Object.assign(next, adapted)
  } else {
    Object.assign(next, modal)
  }
  next[nativeSurface] = false
  return next
}

export function isVerticalEdge(edge: EdgeDirection): boolean {
  return edge === "bottom" || edge === "top"
}

function isVerticalDrawerVariant(
  variant: ResolvedSurfaceVariant<string>,
): boolean {
  return (
    variant.surface === "drawer" &&
    "edge" in variant &&
    isEdgeDirection(variant.edge) &&
    isVerticalEdge(variant.edge)
  )
}

export function hasVerticalDrawerInTable<S extends string>(
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
): boolean {
  return Object.values(compiled.table).some(isVerticalDrawerVariant)
}

function hasVerticalDrawer<S extends string>(
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
  extraSurfaces?: readonly ResolvedSurfaceVariant<string>[] | undefined,
): boolean {
  return (
    hasVerticalDrawerInTable(compiled) ||
    (extraSurfaces?.some(isVerticalDrawerVariant) ?? false)
  )
}

function hasConfiguredSnapPoints(
  drawerSnapConfig: DrawerSnapPointsConfig | undefined,
): drawerSnapConfig is DrawerSnapPointsConfig & {
  readonly snapPoints: readonly DrawerSnapPoint[]
} {
  return (
    drawerSnapConfig?.snapPoints != null &&
    drawerSnapConfig.snapPoints.length > 0
  )
}

/**
 * Resolves `DrawerSnapPointsConfig` for a specific Drawer edge, preserving an
 * uncontrolled `defaultSnapPoint` across vertical ↔ horizontal morphs when any
 * vertical Drawer exists so Base UI's `useControlled` does not warn.
 */
function resolveVerticalSnapPointsForEdge(
  drawerSnapConfig: DrawerSnapPointsConfig | undefined,
  edge: EdgeDirection,
  hasAnyVerticalDrawer: boolean,
): DrawerSnapPointsConfig {
  if (!hasConfiguredSnapPoints(drawerSnapConfig)) {
    return EMPTY_SNAP_POINTS_PROPS
  }

  if (isVerticalEdge(edge)) {
    return {
      snapPoints: drawerSnapConfig.snapPoints,
      snapPoint: drawerSnapConfig.snapPoint,
      defaultSnapPoint: drawerSnapConfig.defaultSnapPoint,
      onSnapPointChange: drawerSnapConfig.onSnapPointChange,
      snapToSequentialPoints: drawerSnapConfig.snapToSequentialPoints,
    }
  }

  if (hasAnyVerticalDrawer && drawerSnapConfig.snapPoint === undefined) {
    return {
      ...EMPTY_SNAP_POINTS_PROPS,
      defaultSnapPoint:
        drawerSnapConfig.defaultSnapPoint ?? drawerSnapConfig.snapPoints[0],
    }
  }

  return EMPTY_SNAP_POINTS_PROPS
}

export function resolveDrawerSnapPoints<S extends string>(
  drawerSnapConfig: DrawerSnapPointsConfig | undefined,
  resolved: ResolvedSurfaceVariant<S>,
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
  extraSurfaces?: readonly ResolvedSurfaceVariant<string>[] | undefined,
): ResolvedDrawerSnapPointsResult {
  const hasVertical = hasVerticalDrawer(compiled, extraSurfaces)

  if (!hasConfiguredSnapPoints(drawerSnapConfig)) {
    return {
      snapPointsProps: EMPTY_SNAP_POINTS_PROPS,
      hasVerticalDrawerBreakpoint: hasVertical,
      shouldWarnNoVerticalDrawer: false,
    }
  }

  const snapPointsProps =
    resolved.surface === "drawer" &&
    "edge" in resolved &&
    isEdgeDirection(resolved.edge)
      ? resolveVerticalSnapPointsForEdge(
          drawerSnapConfig,
          resolved.edge,
          hasVertical,
        )
      : EMPTY_SNAP_POINTS_PROPS

  return {
    snapPointsProps,
    hasVerticalDrawerBreakpoint: hasVertical,
    shouldWarnNoVerticalDrawer: !hasVertical,
  }
}

export function useDrawerSnapPointsGuard<S extends string>(
  drawerSnapConfig: DrawerSnapPointsConfig | undefined,
  resolved: ResolvedSurfaceVariant<S>,
  compiled: CompiledResponsiveTable<S, Readonly<Record<string, string>>>,
  componentName = "ResponsiveOverlay",
  extraSurfaces?: readonly ResolvedSurfaceVariant<string>[] | undefined,
): DrawerSnapPointsConfig {
  const warnedRef = useRef(false)
  const { snapPointsProps, shouldWarnNoVerticalDrawer } =
    resolveDrawerSnapPoints(drawerSnapConfig, resolved, compiled, extraSurfaces)

  useEffect(() => {
    if (
      !isDevEnvironment() ||
      !shouldWarnNoVerticalDrawer ||
      warnedRef.current
    ) {
      return
    }
    warnedRef.current = true
    console.warn(
      `[shadcn-extended] ${componentName}: \`snapPoints\` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. \`snapPoints\` props have been ignored.`,
    )
  }, [componentName, shouldWarnNoVerticalDrawer])

  return snapPointsProps
}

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

export interface UseDevPostOpenCheckOptions {
  readonly active: boolean
  /** Return `true` after emitting a warning so the check stops re-running for this mount. */
  readonly check: () => boolean
}

export function useDevPostOpenCheck({
  active,
  check,
}: UseDevPostOpenCheckOptions): void {
  const warnedRef = useRef(false)
  const runCheck = useEffectEvent(check)

  useEffect(() => {
    if (!isDevEnvironment() || !active || warnedRef.current) {
      return
    }

    const execute = () => {
      if (warnedRef.current) {
        return
      }
      if (runCheck()) {
        warnedRef.current = true
      }
    }

    if (typeof requestAnimationFrame === "function") {
      const frameId = requestAnimationFrame(execute)
      return () => {
        cancelAnimationFrame(frameId)
      }
    }

    execute()
    return undefined
  }, [active])
}

export interface UseDevModalPopoverCloseWarningOptions {
  readonly open: boolean
  readonly surface: string
  readonly modal: OverlayModalMode
  readonly popupRef: RefObject<HTMLElement | null>
  readonly componentName: string
  readonly closeComponentName: string
  readonly contentComponentName: string
}

/**
 * Pure DOM dev-only check verifying that a modal `"popover"` Surface mounts a
 * `[data-slot="popover-close"]` element so Base UI enables modal focus trapping.
 */
export function useDevModalPopoverCloseWarning({
  open,
  surface,
  modal,
  popupRef,
  componentName,
  closeComponentName,
  contentComponentName,
}: UseDevModalPopoverCloseWarningOptions): void {
  useDevPostOpenCheck({
    active: open && surface === "popover" && modal !== false,
    check: () => {
      const element = popupRef.current
      if (!element) {
        return false
      }
      if (element.querySelector('[data-slot="popover-close"]') !== null) {
        return false
      }
      console.warn(
        `[shadcn-extended] ${componentName}: \`modal\` is enabled on the "popover" Surface, but no <${closeComponentName}> is mounted inside <${contentComponentName}>. Base UI only enables modal focus trapping on Popover when Popover.Close is rendered inside the popup (you can visually hide it with \`className="sr-only"\`).`,
      )
      return true
    },
  })
}

export interface UseAccessibleDialogNameWarningOptions {
  readonly open: boolean
  readonly popupRef: RefObject<HTMLElement | null>
  readonly enabled?: boolean | undefined
  readonly componentName?: string | undefined
  readonly requireDialogRole?: boolean | undefined
  readonly warningMessage?: string | undefined
}

export function useAccessibleDialogNameWarning({
  open,
  popupRef,
  enabled = true,
  componentName = "ResponsiveOverlay",
  requireDialogRole = true,
  warningMessage,
}: UseAccessibleDialogNameWarningOptions): void {
  useDevPostOpenCheck({
    active: open && enabled,
    check: () => {
      const element = popupRef.current
      if (!element) {
        return false
      }
      const role = element.getAttribute("role")
      if (requireDialogRole && role !== "dialog" && role !== "alertdialog") {
        return false
      }
      if (hasAccessibleDialogName(element)) {
        return false
      }
      console.warn(
        warningMessage ??
          `[shadcn-extended] ${componentName}: Open ${role ?? "dialog"} popup is missing an accessible name. Render a Title component or provide \`aria-label\` / \`aria-labelledby\` on Content.`,
      )
      return true
    },
  })
}

/**
 * Merges multiple React 19 callback or object refs into a single callback ref
 * that preserves React 19 callback ref cleanup return values (falling back to
 * calling `ref(null)` when a callback ref returns no cleanup function).
 */
export function mergeRefs<T>(
  ...refs: ReadonlyArray<Ref<T> | undefined>
): (value: T | null) => () => void {
  return (value: T | null) => {
    const cleanups: Array<() => void> = []

    for (const ref of refs) {
      if (ref == null) {
        continue
      }
      if (typeof ref === "function") {
        const cleanup = ref(value)
        if (typeof cleanup === "function") {
          cleanups.push(cleanup)
        } else if (value !== null) {
          cleanups.push(() => {
            ref(null)
          })
        }
      } else {
        ref.current = value
        if (value !== null) {
          cleanups.push(() => {
            ref.current = null
          })
        }
      }
    }

    return () => {
      for (const cleanup of cleanups) {
        cleanup()
      }
    }
  }
}

/**
 * Memoized React 19 ref merger so JSX call sites avoid detaching and
 * re-attaching refs on every render while preserving callback ref cleanups.
 */
export function useMergedRefs<T>(
  refA: Ref<T> | undefined,
  refB?: Ref<T> | undefined,
  refC?: Ref<T> | undefined,
  refD?: Ref<T> | undefined,
): (value: T | null) => () => void {
  return useMemo(
    () => mergeRefs(refA, refB, refC, refD),
    [refA, refB, refC, refD],
  )
}

export interface ResponsiveOverlayPrimitiveActions {
  readonly unmount: () => void
  readonly close: () => void
}

export interface SyntheticOverlayChangeEventDetails<
  TReason extends string = string,
  TEvent extends Event = Event,
> extends ResponsiveOverlayChangeEventDetails {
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
}

/**
 * Canonical synthetic Base UI `ChangeEventDetails` factory shared across
 * imperative close, keyboard shortcuts, and custom-surface dismiss paths.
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

export interface TitleRegistryResult {
  /** Ordered list of registered explicit title element IDs. */
  readonly titleIds: readonly string[]
  /** Primary (first) registered explicit title ID, or `null` when none is registered. */
  readonly titleId: string | null
  /** Whether at least one title (with or without an explicit ID) is currently mounted. */
  readonly hasMountedTitle: boolean
  /**
   * Stable callback (identity never churns when titles register or unregister).
   * Pass an element `id` for `aria-labelledby` wiring, or omit it to track
   * mounted-title presence only. Returns an idempotent cleanup function.
   */
  readonly registerTitle: (id?: string) => () => void
}

interface TitleRegistrationEntry {
  readonly id: string | undefined
}

/**
 * Tracks mounted overlay titles and explicit title IDs with a referentially
 * stable `registerTitle` callback that never churns child effects.
 */
export function useTitleRegistry(): TitleRegistryResult {
  const [entries, setEntries] = useState<readonly TitleRegistrationEntry[]>(
    () => [],
  )

  const registerTitle = useCallback((id?: string) => {
    const entry: TitleRegistrationEntry = { id }
    setEntries((previous) => {
      if (id !== undefined && previous.some((item) => item.id === id)) {
        return previous
      }
      return [...previous, entry]
    })

    let unregistered = false
    return () => {
      if (unregistered) {
        return
      }
      unregistered = true
      setEntries((previous) => {
        const next =
          id !== undefined
            ? previous.filter((item) => item.id !== id)
            : previous.filter((item) => item !== entry)
        return next.length === previous.length ? previous : next
      })
    }
  }, [])

  const titleIds = useMemo<readonly string[]>(() => {
    const ids: string[] = []
    for (const entry of entries) {
      if (entry.id !== undefined) {
        ids.push(entry.id)
      }
    }
    return ids
  }, [entries])

  return {
    titleIds,
    titleId: titleIds[0] ?? null,
    hasMountedTitle: entries.length > 0,
    registerTitle,
  }
}

export interface PartitionedElementChildren {
  readonly leading: readonly ReactNode[]
  readonly body: readonly ReactNode[]
  readonly trailing: readonly ReactNode[]
}

export interface PartitionElementChildrenOptions {
  readonly leadingTypes?: ReadonlySet<unknown> | ReadonlyArray<unknown>
  readonly trailingTypes?: ReadonlySet<unknown> | ReadonlyArray<unknown>
}

function toTypeSet(
  types: ReadonlySet<unknown> | ReadonlyArray<unknown> | undefined,
): ReadonlySet<unknown> | null {
  if (types === undefined) {
    return null
  }
  return types instanceof Set ? types : new Set(types)
}

function collectPartitionedChildren(
  node: ReactNode,
  leadingSet: ReadonlySet<unknown> | null,
  trailingSet: ReadonlySet<unknown> | null,
  leading: ReactNode[],
  body: ReactNode[],
  trailing: ReactNode[],
): void {
  if (node === null || node === undefined || typeof node === "boolean") {
    return
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      collectPartitionedChildren(
        child,
        leadingSet,
        trailingSet,
        leading,
        body,
        trailing,
      )
    }
    return
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    if (node.type === Fragment) {
      collectPartitionedChildren(
        node.props.children,
        leadingSet,
        trailingSet,
        leading,
        body,
        trailing,
      )
      return
    }
    if (leadingSet !== null && leadingSet.has(node.type)) {
      leading.push(node)
      return
    }
    if (trailingSet !== null && trailingSet.has(node.type)) {
      trailing.push(node)
      return
    }
  }
  body.push(node)
}

/**
 * Flattens arrays and `React.Fragment` wrappers and partitions elements into
 * `{ leading, body, trailing }` slots with zero type assertions.
 */
export function partitionElementChildren(
  children: ReactNode,
  options: PartitionElementChildrenOptions,
): PartitionedElementChildren {
  const leading: ReactNode[] = []
  const body: ReactNode[] = []
  const trailing: ReactNode[] = []
  collectPartitionedChildren(
    children,
    toTypeSet(options.leadingTypes),
    toTypeSet(options.trailingTypes),
    leading,
    body,
    trailing,
  )
  return { leading, body, trailing }
}

/**
 * Recursively checks whether `node` contains a React element whose `type`
 * matches `targetTypes`, flattening arrays, `React.Fragment`, and optional
 * `descendIntoTypes` wrapper components with zero type assertions.
 */
export function containsElementOfType(
  node: ReactNode,
  targetTypes: unknown | ReadonlySet<unknown> | ReadonlyArray<unknown>,
  descendIntoTypes?: ReadonlySet<unknown> | ReadonlyArray<unknown>,
): boolean {
  let targetSet: ReadonlySet<unknown>
  if (targetTypes instanceof Set) {
    targetSet = targetTypes
  } else if (Array.isArray(targetTypes)) {
    targetSet = new Set(targetTypes)
  } else {
    targetSet = new Set([targetTypes])
  }
  const descendSet = toTypeSet(descendIntoTypes)

  const visit = (current: ReactNode): boolean => {
    if (
      current === null ||
      current === undefined ||
      typeof current === "boolean"
    ) {
      return false
    }
    if (Array.isArray(current)) {
      return current.some(visit)
    }
    if (isValidElement<{ readonly children?: ReactNode }>(current)) {
      if (targetSet.has(current.type)) {
        return true
      }
      if (
        current.type === Fragment ||
        (descendSet !== null && descendSet.has(current.type))
      ) {
        return visit(current.props.children)
      }
    }
    return false
  }

  return visit(node)
}

export interface UseNativeOverlayLifecycleOptions {
  readonly isNativeSurface: boolean
  readonly open: boolean
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly nativeActions: ResponsiveOverlayPrimitiveActions
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
}

/**
 * Shared lifecycle wiring for non-portal Native Surfaces (such as
 * `ResponsiveActionBar`'s `"bar"` and `ResponsiveInspector`'s `"panel"`):
 * - Binds `nativeActions` to `actionsRef` while on the Native Surface.
 * - Synthesizes `onOpenChangeComplete(open)` transitions strictly while
 *   remaining on the Native Surface (ignoring cross-surface mounts).
 */
export function useNativeOverlayLifecycle({
  isNativeSurface,
  open,
  actionsRef,
  nativeActions,
  onOpenChangeComplete,
}: UseNativeOverlayLifecycleOptions): void {
  useIsomorphicLayoutEffect(() => {
    if (!isNativeSurface || actionsRef === undefined) {
      return
    }
    actionsRef.current = nativeActions
    return () => {
      if (actionsRef.current === nativeActions) {
        actionsRef.current = null
      }
    }
  }, [actionsRef, isNativeSurface, nativeActions])

  const notifyOpenChangeComplete = useEffectEvent((nextOpen: boolean) => {
    onOpenChangeComplete?.(nextOpen)
  })

  const prevOpenRef = useRef(open)
  const prevNativeRef = useRef(isNativeSurface)
  useEffect(() => {
    const wasNative = prevNativeRef.current
    prevNativeRef.current = isNativeSurface
    if (!isNativeSurface || !wasNative) {
      prevOpenRef.current = open
      return
    }
    if (prevOpenRef.current !== open) {
      prevOpenRef.current = open
      notifyOpenChangeComplete(open)
    }
  }, [isNativeSurface, open])
}

/**
 * Recursively extracts plain text from a `ReactNode` tree (used for search
 * indexing, typeahead, and drill-down section titles).
 */
export function extractPlainText(node: ReactNode, separator = ""): string {
  if (node === null || node === undefined || typeof node === "boolean") {
    return ""
  }
  if (typeof node === "string" || typeof node === "number") {
    return String(node)
  }
  if (Array.isArray(node)) {
    const joined = node
      .map((child) => extractPlainText(child, separator))
      .join(separator)
    return separator.length > 0 ? joined.trim() : joined
  }
  if (isValidElement<{ readonly children?: ReactNode }>(node)) {
    return extractPlainText(node.props.children, separator)
  }
  return ""
}

export function isOpenTriggerKey(key: string): boolean {
  return (
    key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " "
  )
}

export interface OverlayTriggerSurfaceLike {
  readonly surface: string
  readonly edge: EdgeDirection | undefined
}

export interface OverlayTriggerContextLike {
  readonly state: OverlayTriggerSurfaceLike
  readonly actions: {
    readonly setTriggerElement: (element: HTMLElement | null) => void
  }
  readonly meta: {
    readonly registerInlineTrigger?:
      ((triggerId: string) => () => void) | undefined
  }
}

export interface OverlayTriggerActionsLike {
  readonly actions: {
    readonly setTriggerElement: (element: HTMLElement | null) => void
  }
  readonly meta: {
    readonly registerInlineTrigger?:
      ((triggerId: string) => () => void) | undefined
  }
}

export interface ResolveOverlayTriggerSurfaceOptions<S extends string> {
  readonly isDetached: boolean
  readonly overlayContext?: OverlayTriggerContextLike | null | undefined
  readonly overlaySurface?: OverlayTriggerSurfaceLike | null | undefined
  readonly handleSnapshot: ResponsiveOverlayHandleSnapshot<unknown>
  readonly isSurface: (value: string | null | undefined) => value is S
  readonly fallbackSurface: S
}

export interface ResolvedOverlayTriggerSurface<S extends string> {
  readonly surface: S
  readonly edge: EdgeDirection | undefined
}

/**
 * Resolves the active Surface and Edge Direction for an inline or detached
 * overlay trigger. Always checks `!isDetached && surfaceState !== null`
 * first so detached triggers rendered inside a nested parent overlay never
 * inherit the parent overlay's Surface or Edge Direction.
 */
export function resolveOverlayTriggerSurface<S extends string>({
  isDetached,
  overlayContext,
  overlaySurface,
  handleSnapshot,
  isSurface,
  fallbackSurface,
}: ResolveOverlayTriggerSurfaceOptions<S>): ResolvedOverlayTriggerSurface<S> {
  const surfaceState = overlaySurface ?? overlayContext?.state ?? null
  if (!isDetached && surfaceState !== null && isSurface(surfaceState.surface)) {
    const surface = surfaceState.surface
    return {
      surface,
      edge:
        surface === "drawer" || surface === "sheet"
          ? surfaceState.edge
          : undefined,
    }
  }

  const surface = isSurface(handleSnapshot.activeSurface)
    ? handleSnapshot.activeSurface
    : fallbackSurface
  const edge =
    surface === "drawer" || surface === "sheet"
      ? (handleSnapshot.activeEdge ?? undefined)
      : undefined

  return { surface, edge }
}

export interface AnchoredOverlayPrimitiveHandleLike<Payload = unknown> {
  open(triggerId: string): void
  openWithPayload?(payload: Payload): void
  close(): void
}

export interface OverlayPrimitiveHandleLike<Payload = unknown> {
  open(triggerId: string | null): void
  openWithPayload?(payload: Payload): void
  close(): void
}

export type OverlayPrimitiveHandleBridgeState<Payload = unknown> =
  | {
      readonly anchored: true
      readonly activeHandle: AnchoredOverlayPrimitiveHandleLike<Payload> | null
      readonly inlineTriggerIds: readonly string[]
    }
  | {
      readonly anchored: false
      readonly activeHandle: OverlayPrimitiveHandleLike<Payload> | null
      readonly inlineTriggerIds: readonly string[]
    }

export interface OverlayPrimitiveHandleBridge<Payload = unknown> {
  /** Pass to `useResponsiveOverlayController({ primitiveHandleAdapter })`. */
  readonly adapter: ResponsiveOverlayHandleRootBridge<Payload> | undefined
  /** Internal state updater invoked by `useOverlaySurfaceHandles`. */
  readonly syncState: (next: OverlayPrimitiveHandleBridgeState<Payload>) => void
}

export const EMPTY_INLINE_TRIGGER_IDS: readonly string[] = Object.freeze([])

/**
 * Creates a reusable `ResponsiveOverlayHandleRootBridge` for Tier 1–3 overlays
 * so roots do not repeat per-Surface `primitiveHandleAdapter` boilerplate.
 * Pair with `useOverlaySurfaceHandles` after resolving the active Surface.
 */
export function useOverlayPrimitiveHandleBridge<Payload = unknown>(
  handle: ResponsiveOverlayHandle<Payload> | undefined,
): OverlayPrimitiveHandleBridge<Payload> {
  const handleRef = useRef(handle)
  const stateRef = useRef<OverlayPrimitiveHandleBridgeState<Payload>>({
    activeHandle: null,
    anchored: false,
    inlineTriggerIds: EMPTY_INLINE_TRIGGER_IDS,
  })

  useIsomorphicLayoutEffect(() => {
    handleRef.current = handle
  }, [handle])

  const syncState = useCallback(
    (next: OverlayPrimitiveHandleBridgeState<Payload>) => {
      stateRef.current = next
    },
    [],
  )

  const stableAdapter = useMemo<
    ResponsiveOverlayHandleRootBridge<Payload>
  >(() => {
    const openAnchored = (
      activeHandle: AnchoredOverlayPrimitiveHandleLike<Payload>,
      requestedTriggerId: string | null,
      inlineTriggerIds: readonly string[],
    ): boolean => {
      const currentHandle = handleRef.current
      if (currentHandle === undefined) {
        return false
      }
      const anchorId = resolveAnchoredTriggerId(
        requestedTriggerId,
        currentHandle.getTriggerIds(),
        inlineTriggerIds,
      )
      if (anchorId === null) {
        return false
      }
      try {
        activeHandle.open(anchorId)
        return true
      } catch (error) {
        // Base UI throws when an anchored trigger unmounts mid-commit before registration settles.
        if (error instanceof Error && error.message.includes("Base UI")) {
          return false
        }
        throw error
      }
    }

    return {
      open(nextTriggerId) {
        const current = stateRef.current
        if (current.activeHandle === null) {
          return false
        }
        if (current.anchored) {
          return openAnchored(
            current.activeHandle,
            nextTriggerId,
            current.inlineTriggerIds,
          )
        }
        current.activeHandle.open(nextTriggerId)
        return true
      },
      openWithPayload(nextPayload) {
        const current = stateRef.current
        if (current.activeHandle === null) {
          return false
        }
        if (current.anchored) {
          return openAnchored(
            current.activeHandle,
            null,
            current.inlineTriggerIds,
          )
        }
        if (typeof current.activeHandle.openWithPayload === "function") {
          current.activeHandle.openWithPayload(nextPayload)
          return true
        }
        return false
      },
      close() {
        const { activeHandle } = stateRef.current
        if (activeHandle === null) {
          return false
        }
        activeHandle.close()
        return true
      },
    }
  }, [])

  return {
    adapter: handle !== undefined ? stableAdapter : undefined,
    syncState,
  }
}

export interface UseDetachedOverlayTriggerOptions<
  Payload = unknown,
  TElement extends HTMLElement = HTMLElement,
> {
  readonly handle: ResponsiveOverlayHandle<Payload> | undefined
  readonly id: string | undefined
  readonly payload: Payload | undefined
  readonly overlayContext?: OverlayTriggerContextLike | null | undefined
  readonly overlayActions?: OverlayTriggerActionsLike | null | undefined
  readonly userRef: Ref<TElement> | undefined
  readonly registerInlineTrigger?:
    ((triggerId: string) => () => void) | undefined
}

export interface UseDetachedOverlayTriggerResult<
  TElement extends HTMLElement = HTMLElement,
> {
  readonly triggerId: string | undefined
  readonly triggerRef: (node: TElement | null) => () => void
  readonly isDetached: boolean
}

/**
 * Shared leak-free trigger registration hook for all responsive overlays:
 * - Tracks and invokes the latest `registerTrigger` cleanup across re-renders,
 *   prop changes, surface swaps, StrictMode double-invocations, and unmounts
 *   so `handle.getTriggerIds()` never retains stale IDs or leaked DOM nodes.
 * - Registers inline trigger IDs when an anchored overlay also uses a handle.
 * - Captures inline trigger DOM elements for post-swap `finalFocus` using the
 *   stable `setTriggerElement` callback without detaching refs on state updates.
 * - Avoids double unregister/register churn on mount and inline `payload` updates.
 */
export function useDetachedOverlayTrigger<
  Payload = unknown,
  TElement extends HTMLElement = HTMLElement,
>({
  handle,
  id,
  payload,
  overlayContext,
  overlayActions,
  userRef,
  registerInlineTrigger: registerInlineTriggerProp,
}: UseDetachedOverlayTriggerOptions<
  Payload,
  TElement
>): UseDetachedOverlayTriggerResult<TElement> {
  const generatedId = useId()
  const elementRef = useRef<TElement | null>(null)
  const payloadRef = useRef<Payload | undefined>(payload)
  const activeUnregisterRef = useRef<(() => void) | null>(null)
  const setTriggerElement =
    overlayActions?.actions.setTriggerElement ??
    overlayContext?.actions.setTriggerElement
  const registerInlineTrigger =
    registerInlineTriggerProp ??
    overlayActions?.meta.registerInlineTrigger ??
    overlayContext?.meta.registerInlineTrigger

  const isDetached = handle !== undefined
  const needsStableInlineId = !isDetached && registerInlineTrigger !== undefined
  const resolvedId =
    id ?? (isDetached || needsStableInlineId ? generatedId : undefined)

  // Lifecycle registration keyed strictly by (handle, isDetached, resolvedId)
  // so inline payload changes never unregister/re-register or churn triggerCount.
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

  // Sync payload updates in-place without unregistering first.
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
      if (!isDetached && setTriggerElement !== undefined) {
        setTriggerElement(node)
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
    [handle, isDetached, resolvedId, setTriggerElement],
  )

  const triggerRef = useMergedRefs<TElement>(attachElementRef, userRef)

  return {
    triggerId: resolvedId,
    triggerRef,
    isDetached,
  }
}
