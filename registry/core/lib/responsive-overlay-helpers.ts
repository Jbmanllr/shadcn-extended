"use client"

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type Ref,
  type RefObject,
} from "react"
import type { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import type { ComponentRenderFn, HTMLProps } from "@base-ui/react/types"

import {
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSlotRegistrationStore,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
  type SlotRegistrationStore,
} from "@/lib/react-utils"
import {
  getResolvedSurfaceEdge,
  isDevEnvironment,
  type CompiledResponsiveTable,
  type EdgeDirection,
  type OverlayModalMode,
  type ResolvedSurfaceVariant,
  type ResponsiveModalProp,
} from "@/lib/responsive-engine"
import type {
  ResponsiveOverlayHandle,
  ResponsiveOverlayHandleRootBridge,
  ResponsiveOverlayHandleSurfaceSnapshot,
} from "@/lib/responsive-overlay-handle"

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
        `[systheme] ${componentName}: Cannot open anchored "${surfaceName}" Surface without a mounted trigger. Pass a mounted trigger id to \`handle.open(triggerId)\` or mount a single trigger as fallback; closing gracefully.`,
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
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => readonly string[]
  readonly getServerSnapshot: () => readonly string[]
  readonly registerInlineTrigger: (inlineId: string) => () => void
}

function createInlineTriggerStore(): InlineTriggerRegistry {
  let ids: readonly string[] = EMPTY_INLINE_TRIGGER_IDS
  const listeners = new Set<() => void>()

  function notify(): void {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot() {
      return ids
    },
    getServerSnapshot() {
      return EMPTY_INLINE_TRIGGER_IDS
    },
    registerInlineTrigger(inlineId) {
      if (!ids.includes(inlineId)) {
        ids = Object.freeze([...ids, inlineId])
        notify()
      }
      return () => {
        if (ids.includes(inlineId)) {
          const next = ids.filter((id) => id !== inlineId)
          ids =
            next.length === 0 ? EMPTY_INLINE_TRIGGER_IDS : Object.freeze(next)
          notify()
        }
      }
    },
  }
}

/**
 * Tracks mounted inline trigger ids for anchored overlays that also accept a
 * detached `ResponsiveOverlayHandle` via a lightweight external store so
 * mounting inline triggers while closed incurs zero root re-renders.
 */
export function useInlineTriggerRegistry(): InlineTriggerRegistry {
  const [store] = useState(createInlineTriggerStore)
  return store
}

export {
  createOverlayChangeEventDetails,
  resolveAndFocusTarget,
  resolveFinalFocusTarget,
  useNonModalFocusRestoration,
  useTrapFocusOutsideDismiss,
  type CreateOverlayChangeEventDetailsOptions,
  type ResolveAndFocusTargetOptions,
  type ResolvedFinalFocusTarget,
  type ResponsiveOverlayChangeEventDetails,
  type ResponsiveOverlayFinalFocus,
  type ResponsiveOverlayFinalFocusInteractionType,
  type SyntheticOverlayChangeEventDetails,
  type UseNonModalFocusRestorationOptions,
  type UseNonModalFocusRestorationResult,
  type UseTrapFocusOutsideDismissOptions,
} from "@/lib/responsive-overlay-focus"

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

function isOverlayModalMode(value: unknown): value is OverlayModalMode {
  return typeof value === "boolean" || value === "trap-focus"
}

export type ResponsiveShowCloseButton<S extends string = "drawer" | "sheet"> =
  boolean | Partial<Record<S, boolean>>

export function resolveOverlayShowCloseButton<S extends string>(
  showCloseButton: ResponsiveShowCloseButton<S> | undefined,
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

export interface ResolveAdaptedPointerDismissalOptions {
  readonly drawerDisablePointerDismissal?: boolean | undefined
  readonly sheetDisablePointerDismissal?: boolean | undefined
  readonly disablePointerDismissal?: boolean | undefined
  readonly modal?: OverlayModalMode | undefined
}

export interface ResolvedAdaptedPointerDismissal<
  TValue extends boolean | undefined = boolean | undefined,
> {
  readonly drawerDisablePointerDismissal: TValue
  readonly sheetDisablePointerDismissal: TValue
}

/**
 * Resolves adapted Drawer and Sheet `disablePointerDismissal` values using
 * canonical precedence: per-surface option > root `disablePointerDismissal` >
 * non-modal default (`modal === false`, when `modal` is supplied).
 */
export function resolveAdaptedPointerDismissal(
  options: ResolveAdaptedPointerDismissalOptions & {
    readonly modal: OverlayModalMode
  },
): ResolvedAdaptedPointerDismissal<boolean>
export function resolveAdaptedPointerDismissal(
  options: ResolveAdaptedPointerDismissalOptions,
): ResolvedAdaptedPointerDismissal<boolean | undefined>
export function resolveAdaptedPointerDismissal({
  drawerDisablePointerDismissal,
  sheetDisablePointerDismissal,
  disablePointerDismissal,
  modal,
}: ResolveAdaptedPointerDismissalOptions): ResolvedAdaptedPointerDismissal {
  const fallback =
    disablePointerDismissal ??
    (modal !== undefined ? modal === false : undefined)
  return {
    drawerDisablePointerDismissal: drawerDisablePointerDismissal ?? fallback,
    sheetDisablePointerDismissal: sheetDisablePointerDismissal ?? fallback,
  }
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
  const edge = getResolvedSurfaceEdge(variant)
  return (
    variant.surface === "drawer" && edge !== undefined && isVerticalEdge(edge)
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

  const resolvedEdge = getResolvedSurfaceEdge(resolved)
  const snapPointsProps =
    resolved.surface === "drawer" && resolvedEdge !== undefined
      ? resolveVerticalSnapPointsForEdge(
          drawerSnapConfig,
          resolvedEdge,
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
      `[systheme] ${componentName}: \`snapPoints\` is only supported on vertical Drawer edges ("bottom" or "top"), but no configured Breakpoint resolves to a vertical Drawer. \`snapPoints\` props have been ignored.`,
    )
  }, [componentName, shouldWarnNoVerticalDrawer])

  return snapPointsProps
}

interface RootWithGetElementById {
  getElementById(id: string): Element | null
}

function getIdLookupRoot(element: Element): RootWithGetElementById | null {
  if (typeof element.getRootNode === "function") {
    const root = element.getRootNode()
    if (
      root !== null &&
      typeof root === "object" &&
      "getElementById" in root &&
      typeof root.getElementById === "function"
    ) {
      return root as RootWithGetElementById
    }
  }
  const ownerDoc = element.ownerDocument
  if (
    ownerDoc !== null &&
    ownerDoc !== undefined &&
    typeof ownerDoc.getElementById === "function"
  ) {
    return ownerDoc
  }
  return null
}

function hasNonEmptyAccessibleLabelText(target: Element): boolean {
  const targetAriaLabel = target.getAttribute("aria-label")
  if (targetAriaLabel !== null && targetAriaLabel.trim().length > 0) {
    return true
  }
  const text = target.textContent
  if (text !== null && text.trim().length > 0) {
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

/**
 * Instantiates a headless `SlotRegistrationStore` tracking mounted Close
 * controls inside a modal overlay without coupling `registry/core/` to any
 * Style Target's DOM attribute conventions.
 */
export function useOverlayCloseRegistry(): SlotRegistrationStore {
  return useSlotRegistrationStore()
}

/**
 * Registers a mounted Close part with an overlay's headless close registry
 * while `active` is `true`, unregistering automatically on unmount or toggle.
 */
export function useRegisterOverlayClose(
  registry: SlotRegistrationStore | null | undefined,
  active = true,
): void {
  useIsomorphicLayoutEffect(() => {
    if (!active || registry === null || registry === undefined) {
      return
    }
    return registry.register()
  }, [active, registry])
}

export interface ModalPopoverCloseCheckOptions {
  /**
   * Headless Close-part registration store (preferred over DOM attribute
   * heuristics so custom `data-slot` overrides and non-shadcn Style Targets
   * never emit false warnings).
   */
  readonly closeRegistry?: SlotRegistrationStore | undefined
  /**
   * Optional Style Target predicate inspecting `popup` for a mounted Close
   * control when `closeRegistry` is not supplied.
   */
  readonly hasCloseControl?: ((popup: HTMLElement) => boolean) | undefined
}

export function hasRegisteredModalPopoverClose(
  popup: HTMLElement,
  options?: ModalPopoverCloseCheckOptions,
): boolean {
  if (options?.closeRegistry !== undefined) {
    return options.closeRegistry.getHasRegistered()
  }
  if (options?.hasCloseControl !== undefined) {
    return options.hasCloseControl(popup)
  }
  // Temporary compatibility fallback for Style Target callers migrating to `closeRegistry`.
  return popup.querySelector('[data-slot="popover-close"]') !== null
}

export function formatModalPopoverCloseWarning(
  componentName: string,
  closeComponentName: string,
  contentComponentName: string,
): string {
  return `[systheme] ${componentName}: \`modal\` is enabled on the "popover" Surface, but no <${closeComponentName}> is mounted inside <${contentComponentName}>. Base UI only enables modal focus trapping on Popover when a Close part is rendered inside the popup (you can visually hide it with screen-reader-only styling).`
}

export interface UseDevModalPopoverCloseWarningOptions extends ModalPopoverCloseCheckOptions {
  readonly open: boolean
  readonly surface: string
  readonly modal: OverlayModalMode
  readonly popupRef: RefObject<HTMLElement | null>
  readonly componentName: string
  readonly closeComponentName: string
  readonly contentComponentName: string
}

/**
 * Dev-only check verifying that a modal `"popover"` Surface mounts a Close part
 * (via headless `closeRegistry` registration or Style Target predicate) so Base
 * UI enables modal focus trapping.
 */
export function useDevModalPopoverCloseWarning({
  open,
  surface,
  modal,
  popupRef,
  componentName,
  closeComponentName,
  contentComponentName,
  closeRegistry,
  hasCloseControl,
}: UseDevModalPopoverCloseWarningOptions): void {
  useDevPostOpenCheck({
    active: open && surface === "popover" && modal !== false,
    check: () => {
      const element = popupRef.current
      if (!element) {
        return false
      }
      if (
        hasRegisteredModalPopoverClose(element, {
          closeRegistry,
          hasCloseControl,
        })
      ) {
        return false
      }
      console.warn(
        formatModalPopoverCloseWarning(
          componentName,
          closeComponentName,
          contentComponentName,
        ),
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
          `[systheme] ${componentName}: Open ${role ?? "dialog"} popup is missing an accessible name. Render a Title component or provide \`aria-label\` / \`aria-labelledby\` on Content.`,
      )
      return true
    },
  })
}

export interface ResponsiveOverlayPrimitiveActions {
  readonly unmount: () => void
  readonly close: () => void
}

export interface UseNativeOverlayLifecycleOptions {
  readonly isNativeSurface: boolean
  readonly open: boolean
  readonly actionsRef?:
    RefObject<ResponsiveOverlayPrimitiveActions | null> | undefined
  readonly onClose: () => void
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
}

/**
 * Shared lifecycle wiring for non-portal Native Surfaces (such as
 * `SysthemeActionBar`'s `"bar"` and `SysthemeInspector`'s `"panel"`):
 * - Binds a memoized `onClose` adapter (guarded by a live `openRef`) to
 *   `actionsRef` while on the Native Surface.
 * - Synthesizes `onOpenChangeComplete(open)` transitions strictly while
 *   remaining on the Native Surface (ignoring cross-surface mounts).
 */
export function useNativeOverlayLifecycle({
  isNativeSurface,
  open,
  actionsRef,
  onClose,
  onOpenChangeComplete,
}: UseNativeOverlayLifecycleOptions): void {
  const openRef = useRef(open)
  const onCloseRef = useRef(onClose)

  useIsomorphicLayoutEffect(() => {
    openRef.current = open
    onCloseRef.current = onClose
  }, [onClose, open])

  const nativeActions = useMemo<ResponsiveOverlayPrimitiveActions>(
    () => ({
      close() {
        if (openRef.current) {
          onCloseRef.current()
        }
      },
      unmount() {
        if (openRef.current) {
          onCloseRef.current()
        }
      },
    }),
    [],
  )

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

export interface OverlayTriggerSurfaceLike {
  readonly resolved: ResolvedSurfaceVariant<string>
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
  readonly handleSnapshot: ResponsiveOverlayHandleSurfaceSnapshot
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
  const resolved =
    overlaySurface?.resolved ?? overlayContext?.state.resolved ?? null
  if (!isDetached && resolved !== null && isSurface(resolved.surface)) {
    const surface = resolved.surface
    return {
      surface,
      edge:
        surface === "drawer" || surface === "sheet"
          ? getResolvedSurfaceEdge(resolved)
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
      readonly inlineTriggerIds?: readonly string[] | undefined
      readonly getInlineTriggerIds?: (() => readonly string[]) | undefined
    }
  | {
      readonly anchored: false
      readonly activeHandle: OverlayPrimitiveHandleLike<Payload> | null
      readonly inlineTriggerIds?: readonly string[] | undefined
      readonly getInlineTriggerIds?: (() => readonly string[]) | undefined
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
      const registeredTrigger = currentHandle.getTrigger(anchorId)
      const resolvedElement =
        registeredTrigger?.element ??
        (typeof document !== "undefined"
          ? document.getElementById(anchorId)
          : null)
      if (resolvedElement !== null) {
        if (!resolvedElement.isConnected) {
          return false
        }
      } else if (typeof document !== "undefined") {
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
            current.getInlineTriggerIds?.() ??
              current.inlineTriggerIds ??
              EMPTY_INLINE_TRIGGER_IDS,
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
            current.getInlineTriggerIds?.() ??
              current.inlineTriggerIds ??
              EMPTY_INLINE_TRIGGER_IDS,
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

export function resolveEmptyStateClassName<
  TState extends object = Record<string, never>,
>(
  className: string | ((state: TState) => string | undefined) | undefined,
): string | undefined {
  return typeof className === "function" ? className({} as TState) : className
}

/**
 * Synchronizes a stock-delegating Base UI `Title` or `Description` component's
 * `id` prop with custom `render` DOM `id` overrides (both element-form and
 * function-form) so Base UI's `aria-labelledby` / `aria-describedby` matches
 * the rendered DOM node without feeding the derived DOM `id` back into
 * function-form `render` props (`Coding Standards` §4).
 */
export function useSyncedOverlayElementIdProps<
  TElement extends HTMLElement,
  TRender extends
    ReactElement | ComponentRenderFn<HTMLProps, never> | undefined,
  TState extends object = Record<string, never>,
>({
  render,
  id,
  ref,
  className,
}: {
  readonly render?: TRender
  readonly id?: string | undefined
  readonly ref?: Ref<TElement> | undefined
  readonly className?:
    string | ((state: TState) => string | undefined) | undefined
}): {
  readonly id?: string | undefined
  readonly className?: string | undefined
  readonly render: TRender
  readonly ref: (node: TElement | null) => () => void
} {
  const {
    fallbackId,
    syncedId,
    ref: mergedRef,
  } = useSyncedRenderElementId<TElement>({
    render,
    id,
    ref,
  })

  const effectiveRender = useSyncedFallbackRender(
    render as TRender,
    fallbackId,
    syncedId,
  )

  const resolvedId = render === undefined ? id : syncedId
  const resolvedClassName = resolveEmptyStateClassName(className)

  return {
    ...(resolvedId !== undefined ? { id: resolvedId } : {}),
    ...(resolvedClassName !== undefined
      ? { className: resolvedClassName }
      : {}),
    render: effectiveRender,
    ref: mergedRef,
  }
}
