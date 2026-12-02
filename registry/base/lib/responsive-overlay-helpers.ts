"use client"

import {
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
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

import type {
  CompiledResponsiveTable,
  DrawerSwipeDirection,
  EdgeDirection,
  OverlayModalMode,
  ResolvedSurfaceVariant,
  ResponsiveModalProp,
} from "@/lib/responsive-engine"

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

  useIsomorphicLayoutEffect(() => {
    inlineTriggerIdsRef.current = inlineTriggerIds
  }, [inlineTriggerIds])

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

export function isEdgeDirection(value: unknown): value is EdgeDirection {
  return (
    value === "bottom" ||
    value === "top" ||
    value === "left" ||
    value === "right"
  )
}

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
  const targetSet =
    targetTypes instanceof Set
      ? targetTypes
      : Array.isArray(targetTypes)
        ? new Set(targetTypes)
        : new Set([targetTypes])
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
