"use client"

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type RefObject,
} from "react"

import {
  compileBarTable,
  getBarEdgeOffsetToken,
  resolveBarSafeArea,
  resolveBarVisualAxes,
  type BarBehavior,
  type BarBorder,
  type BarChrome,
  type BarDensity,
  type BarEdgeOffset,
  type BarFill,
  type BarFlow,
  type BarItemDisplay,
  type BarKeyboardBehavior,
  type BarLandmark,
  type BarOrientation,
  type BarPopupSide,
  type BarPreset,
  type BarRailMode,
  type BarSafeAreaConfig,
  type BarShadow,
  type BarToggleableScrollBehavior,
  type BarVisibility,
  type UntypedBarAxisConfigInput,
} from "@/lib/bar-axis-engine"
import {
  createBarRetractionLockController,
  type BarPositionMethod,
  type BarRetractionLockController,
} from "@/lib/bar-retraction-lock-context"
import { isEditableEventTarget } from "@/lib/dom-utils"
import { useIsomorphicLayoutEffect } from "@/lib/react-utils"
import type { EdgeDirection } from "@/lib/responsive-config"
import {
  useBarDisclosure,
  type BarDisclosureActions,
  type BarDisclosureConfigOptions,
  type BarDisclosureRuntime,
  type BarDisclosureSnapshot,
  type BarFocusOnOpen,
} from "@/hooks/use-bar-disclosure"
import {
  useCompiledBreakpointValue,
  useResponsiveBreakpointConfig,
} from "@/hooks/use-responsive-surface"
import {
  isWindowScrollContainer,
  resolveScrollContainer,
  useScrollState,
  type ScrollContainerInput,
  type ScrollCssVarsConfig,
  type ScrollDirection,
  type ScrollLandmarkInput,
  type ScrollLandmarkPhase,
  type ScrollMetrics,
  type ScrollPrimaryThresholdOption,
  type ScrollRange,
  type ScrollRetractConfig,
  type ScrollThresholdConfig,
} from "@/hooks/use-scroll-state"
import {
  isVirtualKeyboardEditableTarget,
  useVirtualKeyboard,
} from "@/hooks/use-virtual-keyboard"

export type {
  BarDisclosureConfigOptions,
  BarDisclosureRuntime,
  BarDisclosureSnapshot,
  BarFocusOnOpen,
}

export type BarScrollCssVarsOption =
  | boolean
  | (Omit<ScrollCssVarsConfig, "element"> & {
      readonly element?: ScrollCssVarsConfig["element"] | undefined
    })

export interface BarRuntimeConfigOptions<
  TThresholds extends string = string,
  TLandmarks extends string = string,
> extends BarDisclosureConfigOptions {
  /** Static HTML landmark element for `<Navbar>` (`"navigation"` -> `<nav>`, `"banner"` -> `<header>`, `"none"` -> `<div>`). Defaults to `"navigation"`. */
  readonly landmark?: BarLandmark | undefined
  /** Scroll container (`undefined` -> `window`, `null` or `.current === null` -> idle). */
  readonly container?: ScrollContainerInput
  /** Primary scroll threshold (`number | { enter, exit } | false`). Defaults to `{ enter: 8, exit: 0 }`. */
  readonly scrollThreshold?: ScrollPrimaryThresholdOption | undefined
  /** Optional named pixel thresholds with optional hysteresis. */
  readonly thresholds?:
    Readonly<Record<TThresholds, ScrollThresholdConfig>> | undefined
  /** Optional named Scroll Landmarks observed via pooled `IntersectionObserver` instances. */
  readonly landmarks?:
    Readonly<Record<TLandmarks, ScrollLandmarkInput>> | undefined
  /** Whether to track scroll direction (`"idle" | "up" | "down"`). Auto-enabled when any tier uses `scrollingDown` or `scrollingUp`. */
  readonly trackDirection?: boolean | undefined
  /** Cumulative pixel deadband before `direction` transitions. Defaults to `8`. */
  readonly directionDeadband?: number | undefined
  /** Fine-tuning for retractable **Bar Behavior** (`threshold`, `revealAtTop`, `hideDelta`, `showDelta`, `minVelocity`, `showOnScrollUp`). */
  readonly retract?: ScrollRetractConfig | undefined
  /** Fine-tuning for minimizable **Bar Behavior** on `edge="bottom"`. Defaults to iOS 26 thresholds (`threshold: 64`, `revealAtTop: 32`, `hideDelta: 16`, `showDelta: 10`, `minVelocity: 0`, `showOnScrollUp: true`). */
  readonly minimize?: ScrollRetractConfig | undefined
  /** Explicit external **Retraction Lock**. Combines with `BarRetractionLockContext` and keyboard-aware `hasFocusWithin`. */
  readonly retractionLocked?: boolean | undefined
  /** Continuous scroll range `{ start?, end? }` used when `scrollCssVars` or `onScrollProgress` is opted in. */
  readonly range?: ScrollRange | undefined
  /** Opt-in imperative CSS custom properties (`--navbar-scroll-y`, `--navbar-scroll-progress`) written directly onto `<Navbar>` with zero React re-renders. */
  readonly scrollCssVars?: BarScrollCssVarsOption | undefined
  /** Opt-in imperative scroll progress callback invoked inside the store rAF pipeline. */
  readonly onScrollProgress?: ((metrics: ScrollMetrics) => void) | undefined
  /** Single-owner 4-edge safe-area clearance. Defaults to `true` on `window` and `false` on custom scroll containers. */
  readonly safeArea?: BarSafeAreaConfig | undefined
  /**
   * Synchronizes active-edge `scrollPadding*` on `document.documentElement`
   * when scrolling on `window` (with per-edge reference counting and clean
   * restoration) so keyboard `Tab` focus clears pinned and overlay bars
   * (WCAG 2.2 SC 2.4.11). Defaults to `true` on `window`; opt out via `false`.
   */
  readonly syncDocumentScrollPadding?: boolean | undefined
}

export interface BarLayoutSnapshot {
  readonly edge: EdgeDirection
  readonly orientation: BarOrientation
  readonly popupSide: BarPopupSide
  readonly behavior: BarBehavior
  readonly flow: BarFlow
  readonly keyboardBehavior: BarKeyboardBehavior
  readonly landmark: BarLandmark
  readonly railMode: BarRailMode | undefined
  readonly isCustomScrollContainer: boolean
  readonly safeArea: Readonly<Record<EdgeDirection, boolean>>
  readonly barId: string
  readonly offsets: Readonly<Record<EdgeDirection, string>>
}

export interface BarActions extends BarDisclosureActions {
  readonly reveal: () => void
  readonly retract: () => void
  readonly expand: () => void
  readonly minimize: () => void
}

export interface BarScrollSnapshot<
  TThresholds extends string = string,
  TLandmarks extends string = string,
> {
  readonly preset: BarPreset
  readonly scrolled: boolean
  readonly retracted: boolean
  readonly minimized: boolean
  readonly hidden: boolean
  readonly locked: boolean
  readonly direction: ScrollDirection
  readonly thresholds: Readonly<Record<TThresholds, boolean>>
  readonly landmarks: Readonly<Record<TLandmarks, ScrollLandmarkPhase>>
  readonly passedLandmarks: readonly TLandmarks[]
  readonly activeLandmark: TLandmarks | null
  readonly chrome: BarChrome
  readonly fill: BarFill
  readonly border: BarBorder
  readonly shadow: BarShadow
  readonly edgeOffset: BarEdgeOffset
  readonly density: BarDensity | undefined
  readonly itemDisplay: BarItemDisplay
  readonly visibility: BarVisibility
}

export interface BarNavStateSnapshot {
  readonly minimized: boolean
  readonly itemDisplay: BarItemDisplay
}

export interface BarRuntimeHandlers {
  readonly onPointerDownCapture: () => void
  readonly onKeyDownCapture: () => void
  readonly onFocus: (event: FocusEvent<HTMLElement>) => void
  readonly onBlur: (event: FocusEvent<HTMLElement>) => void
}

export interface UseBarRuntimeOptions
  extends UntypedBarAxisConfigInput, BarRuntimeConfigOptions {
  readonly id?: string | undefined
  readonly parentOffsets?: Readonly<Record<EdgeDirection, string>> | undefined
}

export interface BarRuntimeInternals {
  readonly tierUsesGlass: boolean
  readonly trackHeight: string
  readonly parentSameEdgeOffset: string | undefined
  readonly parentTopOffset: string | undefined
  readonly defaultBarId: string
  readonly barLockController: BarRetractionLockController
  readonly focusGuard: BarRuntimeHandlers
  readonly setNavbarElement: (element: HTMLElement | null) => void
  readonly registerAccessoryElement: (element: HTMLElement) => () => void
  readonly registerLandmarkMount: () => () => void
  readonly registerContentMount: () => () => void
  readonly notifyContentHidingSettled: (settledHidden: boolean) => void
  readonly registerBarId: (id: string) => () => void
}

export interface UseBarRuntimeReturn {
  readonly layout: BarLayoutSnapshot
  readonly disclosure: BarDisclosureSnapshot
  readonly disclosureRuntime: BarDisclosureRuntime
  readonly actions: BarActions
  readonly scroll: BarScrollSnapshot<string, string>
  readonly navState: BarNavStateSnapshot
  readonly runtime: BarRuntimeInternals
}

type BarEditableFocusScope = "none" | "internal" | "external"
type ActiveBarScrollMode = "retractable" | "minimizable" | "none"

interface BarRevealState {
  readonly prevOpen: boolean
  readonly active: boolean
  readonly signature: string
}

interface ScrollPaddingStyleTarget {
  scrollPaddingTop: string
  scrollPaddingBottom: string
  scrollPaddingLeft: string
  scrollPaddingRight: string
}

interface ScrollPaddingElementLike {
  readonly style: ScrollPaddingStyleTarget
}

type ScrollPaddingPropertyName = keyof ScrollPaddingStyleTarget

interface EdgeScrollPaddingBucket {
  readonly originalValue: string
  readonly entries: Map<symbol, string>
}

const DEFAULT_MINIMIZE_SCROLL_CONFIG: ScrollRetractConfig = Object.freeze({
  threshold: 64,
  revealAtTop: 32,
  hideDelta: 16,
  showDelta: 10,
  minVelocity: 0,
  showOnScrollUp: true,
})

const EDGE_SCROLL_PADDING_PROP: Readonly<
  Record<EdgeDirection, ScrollPaddingPropertyName>
> = Object.freeze({
  top: "scrollPaddingTop",
  bottom: "scrollPaddingBottom",
  left: "scrollPaddingLeft",
  right: "scrollPaddingRight",
})

const scrollPaddingRegistriesByElement = new WeakMap<
  ScrollPaddingElementLike,
  Map<EdgeDirection, EdgeScrollPaddingBucket>
>()

const NOOP = (): void => {}

const BAR_FOCUS_EDITABLE_ARIA_ROLES: ReadonlySet<string> = new Set([
  "textbox",
  "combobox",
  "searchbox",
])

function resolveDefaultBarId(
  idProp: string | undefined,
  reactId: string,
): string {
  return idProp !== undefined && idProp.length > 0
    ? idProp
    : `navbar-${reactId}`
}

function resolveCustomScrollContainerElement(
  container: ScrollContainerInput,
): HTMLElement | null {
  const resolved = resolveScrollContainer(container)
  if (resolved === null || isWindowScrollContainer(resolved)) {
    return null
  }
  return resolved
}

function resolveActiveBarScrollMode(
  behavior: BarBehavior,
  scrollBehavior: BarToggleableScrollBehavior,
  effectiveOpen: boolean,
): ActiveBarScrollMode {
  if (behavior === "retractable" || behavior === "minimizable") {
    return behavior
  }
  if (
    behavior === "toggleable" &&
    effectiveOpen &&
    (scrollBehavior === "retractable" || scrollBehavior === "minimizable")
  ) {
    return scrollBehavior
  }
  return "none"
}

function resolveBarEffectiveRetract(params: {
  readonly behavior: BarBehavior
  readonly scrollBehavior: BarToggleableScrollBehavior
  readonly effectiveOpen: boolean
  readonly retract: ScrollRetractConfig | undefined
  readonly minimizeConfig: ScrollRetractConfig
}): boolean | ScrollRetractConfig {
  const scrollMode = resolveActiveBarScrollMode(
    params.behavior,
    params.scrollBehavior,
    params.effectiveOpen,
  )
  if (scrollMode === "retractable") {
    return params.retract ?? true
  }
  if (scrollMode === "minimizable") {
    return params.minimizeConfig
  }
  return false
}

function resolveBarVisibilityState(params: {
  readonly edge: EdgeDirection
  readonly behavior: BarBehavior
  readonly scrollBehavior: BarToggleableScrollBehavior
  readonly effectiveOpen: boolean
  readonly visibility: BarVisibility
  readonly scrollRetracted: boolean
  readonly manualRevealActive: boolean
  readonly effectiveLocked: boolean
  readonly keyboardHidden: boolean
}): {
  readonly retracted: boolean
  readonly hidden: boolean
  readonly minimized: boolean
} {
  const scrollMode = resolveActiveBarScrollMode(
    params.behavior,
    params.scrollBehavior,
    params.effectiveOpen,
  )

  let rawRetracted = false
  if (params.effectiveOpen) {
    if (params.visibility === "retracted") {
      rawRetracted = !params.manualRevealActive
    } else if (params.visibility === "auto") {
      rawRetracted = scrollMode === "retractable" && params.scrollRetracted
    }
  }

  let rawMinimized = false
  if (params.effectiveOpen && params.edge === "bottom") {
    if (params.visibility === "minimized") {
      rawMinimized = !params.manualRevealActive
    } else if (params.visibility === "auto") {
      rawMinimized = scrollMode === "minimizable" && params.scrollRetracted
    }
  }

  const retracted = rawRetracted && !params.effectiveLocked
  const hidden = !params.effectiveOpen || retracted || params.keyboardHidden
  const minimized = !hidden && rawMinimized && !params.effectiveLocked

  return { retracted, hidden, minimized }
}

function resolveMinimizeScrollConfig(
  minimize: ScrollRetractConfig | undefined,
): ScrollRetractConfig {
  if (minimize === undefined) {
    return DEFAULT_MINIMIZE_SCROLL_CONFIG
  }
  return {
    threshold: minimize.threshold ?? 64,
    revealAtTop: minimize.revealAtTop ?? 32,
    hideDelta: minimize.hideDelta ?? 16,
    showDelta: minimize.showDelta ?? 10,
    minVelocity: minimize.minVelocity ?? 0,
    showOnScrollUp: minimize.showOnScrollUp ?? true,
  }
}

function addCssOffsetValues(parentOffset: string, ownOffset: string): string {
  if (parentOffset === "0px") {
    return ownOffset
  }
  if (ownOffset === "0px") {
    return parentOffset
  }
  return `calc(${parentOffset} + ${ownOffset})`
}

function getScrollSignature(
  scrolled: boolean,
  direction: ScrollDirection,
  activeLandmark: string | null,
  passedLandmarks: readonly string[],
  thresholds: Readonly<Record<string, boolean>>,
): string {
  let thresholdPart = ""
  for (const [key, passed] of Object.entries(thresholds)) {
    if (passed) {
      thresholdPart += `${key},`
    }
  }
  return `${scrolled ? "1" : "0"}|${direction}|${activeLandmark ?? ""}|${passedLandmarks.join(",")}|${thresholdPart}`
}

function isElementInsideBar(
  element: Node | null,
  navbarEl: HTMLElement | null,
  accessoryEls: ReadonlySet<HTMLElement>,
): boolean {
  if (element === null) {
    return false
  }
  if (navbarEl !== null && navbarEl.contains(element)) {
    return true
  }
  for (const accEl of accessoryEls) {
    if (accEl.contains(element)) {
      return true
    }
  }
  return false
}

function isEditableFocusTarget(element: HTMLElement): boolean {
  return isEditableEventTarget(element, {
    ariaRoles: BAR_FOCUS_EDITABLE_ARIA_ROLES,
    walkAncestors: false,
  })
}

function shouldLockFocusTarget(
  target: EventTarget | null,
  pointerOrigin: boolean,
): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) {
    return !pointerOrigin
  }
  if (isEditableFocusTarget(target)) {
    return true
  }
  if (pointerOrigin) {
    return false
  }
  try {
    return target.matches(":focus-visible")
  } catch {
    return true
  }
}

function resolveEditableFocusScope(
  candidate: Element | null,
  navbarEl: HTMLElement | null,
  accessoryEls: ReadonlySet<HTMLElement>,
): BarEditableFocusScope {
  if (!isVirtualKeyboardEditableTarget(candidate) || candidate === null) {
    return "none"
  }
  return isElementInsideBar(candidate, navbarEl, accessoryEls)
    ? "internal"
    : "external"
}

function resolveEffectiveTrackDirection(params: {
  readonly trackDirection: boolean | undefined
  readonly tierUsesDirection: boolean
  readonly behavior: BarBehavior
  readonly scrollBehavior: BarToggleableScrollBehavior
  readonly effectiveOpen: boolean
  readonly revealActive: boolean
  readonly reopenedInRender: boolean
}): boolean {
  const hasDynamicRetractionOrMinimize =
    resolveActiveBarScrollMode(
      params.behavior,
      params.scrollBehavior,
      params.effectiveOpen,
    ) !== "none" || params.tierUsesDirection
  return (
    Boolean(params.trackDirection) ||
    params.tierUsesDirection ||
    ((params.revealActive || params.reopenedInRender) &&
      hasDynamicRetractionOrMinimize)
  )
}

function reconcileBarRevealState(
  prev: BarRevealState,
  effectiveOpen: boolean,
  scrollSignature: string,
): {
  readonly nextState: BarRevealState
  readonly changed: boolean
} {
  const reopenedInRender = !prev.prevOpen && effectiveOpen
  const openChangedInRender = prev.prevOpen !== effectiveOpen
  const manualRevealActive = reopenedInRender
    ? true
    : prev.active && prev.signature !== scrollSignature
      ? false
      : prev.active
  const nextRevealSignature =
    reopenedInRender || (prev.active && prev.signature !== scrollSignature)
      ? scrollSignature
      : prev.signature
  const changed =
    openChangedInRender ||
    manualRevealActive !== prev.active ||
    nextRevealSignature !== prev.signature

  return {
    changed,
    nextState: changed
      ? {
          prevOpen: effectiveOpen,
          active: manualRevealActive,
          signature: nextRevealSignature,
        }
      : prev,
  }
}

function resolveBarScrollPaddingTarget(
  ownEdgeOffset: string,
  isWindowContainer: boolean,
  syncDocumentScrollPadding: boolean,
  container: ScrollContainerInput,
): HTMLElement | null {
  if (ownEdgeOffset === "0px") {
    return null
  }
  if (isWindowContainer) {
    return syncDocumentScrollPadding && typeof document !== "undefined"
      ? document.documentElement
      : null
  }
  const el = resolveCustomScrollContainerElement(container)
  return el !== null && el.getAttribute("data-slot") !== "navbar-inset"
    ? el
    : null
}

function computeMergedBarOffsets(
  parentOffsets: Readonly<Record<EdgeDirection, string>> | undefined,
  edge: EdgeDirection,
  ownEdgeOffset: string,
): {
  readonly offsets: Readonly<Record<EdgeDirection, string>>
  readonly parentSameEdgeOffset: string | undefined
  readonly parentTopOffset: string | undefined
} {
  const base: Record<EdgeDirection, string> = {
    top: parentOffsets?.top ?? "0px",
    bottom: parentOffsets?.bottom ?? "0px",
    left: parentOffsets?.left ?? "0px",
    right: parentOffsets?.right ?? "0px",
  }
  base[edge] = addCssOffsetValues(base[edge], ownEdgeOffset)
  return {
    offsets: Object.freeze(base),
    parentSameEdgeOffset:
      parentOffsets !== undefined && parentOffsets[edge] !== "0px"
        ? parentOffsets[edge]
        : undefined,
    parentTopOffset:
      parentOffsets !== undefined && parentOffsets.top !== "0px"
        ? parentOffsets.top
        : undefined,
  }
}

function combineScrollPaddingOffsets(offsets: Iterable<string>): string {
  const active: string[] = []
  for (const offset of offsets) {
    if (offset !== "0px" && offset.trim().length > 0) {
      active.push(offset)
    }
  }
  if (active.length === 0) {
    return "0px"
  }
  if (active.length === 1) {
    return active[0] ?? "0px"
  }
  return `calc(${active.join(" + ")})`
}

function syncElementScrollPadding(
  target: ScrollPaddingElementLike,
  edge: EdgeDirection,
  offset: string,
): () => void {
  if (offset === "0px" || offset.trim().length === 0) {
    return NOOP
  }

  const prop = EDGE_SCROLL_PADDING_PROP[edge]
  let edgeMap = scrollPaddingRegistriesByElement.get(target)
  if (edgeMap === undefined) {
    edgeMap = new Map<EdgeDirection, EdgeScrollPaddingBucket>()
    scrollPaddingRegistriesByElement.set(target, edgeMap)
  }

  let bucket = edgeMap.get(edge)
  if (bucket === undefined) {
    bucket = {
      originalValue: target.style[prop],
      entries: new Map<symbol, string>(),
    }
    edgeMap.set(edge, bucket)
  }

  const entryKey = Symbol("navbar-scroll-padding")
  bucket.entries.set(entryKey, offset)
  target.style[prop] = combineScrollPaddingOffsets(bucket.entries.values())

  let released = false
  return () => {
    if (released) {
      return
    }
    released = true

    const currentBucket = edgeMap.get(edge)
    if (currentBucket === undefined) {
      return
    }
    currentBucket.entries.delete(entryKey)
    if (currentBucket.entries.size === 0) {
      target.style[prop] = currentBucket.originalValue
      edgeMap.delete(edge)
    } else {
      target.style[prop] = combineScrollPaddingOffsets(
        currentBucket.entries.values(),
      )
    }
  }
}

function syncElementScrollportHeight(
  navEl: HTMLElement,
  containerEl: HTMLElement,
): () => void {
  const syncHeight = () => {
    navEl.style.setProperty(
      "--navbar-scrollport-height",
      `${containerEl.clientHeight}px`,
    )
  }
  syncHeight()
  const observer =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(syncHeight)
      : null
  observer?.observe(containerEl)
  return () => {
    observer?.disconnect()
    navEl.style.removeProperty("--navbar-scrollport-height")
  }
}

function useBarScrollportSync(
  navbarElementRef: RefObject<HTMLElement | null>,
  isCustomScrollContainer: boolean,
  container: ScrollContainerInput,
): {
  readonly reconcileScrollportSync: () => void
  readonly setNavbarElement: (element: HTMLElement | null) => void
} {
  const scrollportConfigRef = useRef({
    isCustomScrollContainer,
    container,
  })
  useIsomorphicLayoutEffect(() => {
    scrollportConfigRef.current = {
      isCustomScrollContainer,
      container,
    }
  }, [container, isCustomScrollContainer])

  const scrollportSyncRef = useRef<{
    navEl: HTMLElement | null
    containerEl: HTMLElement | null
    cleanup: (() => void) | null
    microtaskScheduled: boolean
    unmounted: boolean
  }>({
    navEl: null,
    containerEl: null,
    cleanup: null,
    microtaskScheduled: false,
    unmounted: false,
  })

  const reconcileScrollportSync = useCallback(() => {
    const navEl = navbarElementRef.current
    const { isCustomScrollContainer: isCustom, container: containerInput } =
      scrollportConfigRef.current
    const containerEl =
      isCustom && navEl !== null
        ? resolveCustomScrollContainerElement(containerInput)
        : null
    const current = scrollportSyncRef.current
    if (current.navEl === navEl && current.containerEl === containerEl) {
      return
    }
    if (current.cleanup !== null) {
      current.cleanup()
      current.cleanup = null
    }
    current.navEl = navEl
    current.containerEl = containerEl
    if (navEl === null || containerEl === null) {
      return
    }
    current.cleanup = syncElementScrollportHeight(navEl, containerEl)
  }, [navbarElementRef])

  // Sync `--navbar-scrollport-height` on custom scroll containers (supports late ref attachment).
  useEffect(() => {
    reconcileScrollportSync()
  })

  useEffect(() => {
    const sync = scrollportSyncRef.current
    sync.unmounted = false
    return () => {
      sync.unmounted = true
      if (sync.cleanup !== null) {
        sync.cleanup()
        sync.cleanup = null
        sync.navEl = null
        sync.containerEl = null
      }
    }
  }, [])

  const setNavbarElement = useCallback(
    (element: HTMLElement | null) => {
      navbarElementRef.current = element
      const sync = scrollportSyncRef.current
      if (element !== sync.navEl && !sync.microtaskScheduled) {
        sync.microtaskScheduled = true
        queueMicrotask(() => {
          sync.microtaskScheduled = false
          if (!sync.unmounted && navbarElementRef.current !== sync.navEl) {
            reconcileScrollportSync()
          }
        })
      }
    },
    [navbarElementRef, reconcileScrollportSync],
  )

  return { reconcileScrollportSync, setNavbarElement }
}

function useBarFocusAndKeyboard(params: {
  readonly navbarElementRef: RefObject<HTMLElement | null>
  readonly accessoryElementsRef: RefObject<Set<HTMLElement>>
  readonly edge: EdgeDirection
  readonly keyboardBehavior: BarKeyboardBehavior
}): {
  readonly hasFocusWithin: boolean
  readonly clearFocusWithin: () => void
  readonly markKeyboardFocusWithin: () => void
  readonly focusGuardHandlers: BarRuntimeHandlers
  readonly keyboardHidden: boolean
} {
  const { navbarElementRef, accessoryElementsRef, edge, keyboardBehavior } =
    params

  const [hasFocusWithin, setHasFocusWithinState] = useState(false)
  const pointerOriginRef = useRef(false)
  const removePointerListenersRef = useRef<(() => void) | null>(null)

  const disarmPointerOrigin = useCallback(() => {
    pointerOriginRef.current = false
    if (removePointerListenersRef.current !== null) {
      removePointerListenersRef.current()
      removePointerListenersRef.current = null
    }
  }, [])

  useEffect(() => disarmPointerOrigin, [disarmPointerOrigin])

  const setHasFocusWithin = useCallback((active: boolean) => {
    setHasFocusWithinState((prev) => (prev === active ? prev : active))
  }, [])

  const clearFocusWithin = useCallback(() => {
    disarmPointerOrigin()
    setHasFocusWithin(false)
  }, [disarmPointerOrigin, setHasFocusWithin])

  const markKeyboardFocusWithin = useCallback(() => {
    disarmPointerOrigin()
    setHasFocusWithin(true)
  }, [disarmPointerOrigin, setHasFocusWithin])

  const focusGuardHandlers = useMemo<BarRuntimeHandlers>(
    () => ({
      onPointerDownCapture: () => {
        pointerOriginRef.current = true
        if (
          typeof window !== "undefined" &&
          removePointerListenersRef.current === null
        ) {
          const handlePointerEnd = () => {
            queueMicrotask(disarmPointerOrigin)
          }
          window.addEventListener("keydown", disarmPointerOrigin, {
            capture: true,
            once: true,
          })
          window.addEventListener("pointerup", handlePointerEnd, {
            capture: true,
            once: true,
          })
          window.addEventListener("pointercancel", handlePointerEnd, {
            capture: true,
            once: true,
          })
          removePointerListenersRef.current = () => {
            window.removeEventListener("keydown", disarmPointerOrigin, true)
            window.removeEventListener("pointerup", handlePointerEnd, true)
            window.removeEventListener("pointercancel", handlePointerEnd, true)
          }
        }
      },
      onKeyDownCapture: disarmPointerOrigin,
      onFocus: (event: FocusEvent<HTMLElement>) => {
        const wasPointer = pointerOriginRef.current
        disarmPointerOrigin()
        setHasFocusWithin(shouldLockFocusTarget(event.target, wasPointer))
      },
      onBlur: (event: FocusEvent<HTMLElement>) => {
        const nextTarget = event.relatedTarget
        if (
          typeof Node === "undefined" ||
          !(nextTarget instanceof Node) ||
          !event.currentTarget.contains(nextTarget)
        ) {
          clearFocusWithin()
        }
      },
    }),
    [clearFocusWithin, disarmPointerOrigin, setHasFocusWithin],
  )

  // Bottom-edge virtual-keyboard tracking & editable-focus scope.
  const effectiveKeyboardBehavior: BarKeyboardBehavior =
    edge === "bottom" ? keyboardBehavior : "none"
  const [editableFocusScope, setEditableFocusScopeState] =
    useState<BarEditableFocusScope>("none")
  const setEditableFocusScope = useCallback((next: BarEditableFocusScope) => {
    setEditableFocusScopeState((prev) => (prev === next ? prev : next))
  }, [])

  const virtualKeyboard = useVirtualKeyboard({
    enabled: effectiveKeyboardBehavior !== "none",
    targetRef: navbarElementRef,
    cssVarName: "--navbar-keyboard-inset",
    writeCssVar:
      effectiveKeyboardBehavior === "lift" ||
      (effectiveKeyboardBehavior === "hide" &&
        editableFocusScope === "internal"),
    subscribeKeyboardOpen: effectiveKeyboardBehavior === "hide",
  })

  const trackEditableFocus =
    effectiveKeyboardBehavior === "hide" && virtualKeyboard.keyboardOpen

  // Clear stale editable focus scope immediately when leaving `hide` + open OSK
  // without coupling the reset to `hasFocusWithin` effect cleanups.
  if (!trackEditableFocus && editableFocusScope !== "none") {
    setEditableFocusScopeState("none")
  }
  const activeEditableFocusScope: BarEditableFocusScope = trackEditableFocus
    ? editableFocusScope
    : "none"
  const keyboardHidden =
    trackEditableFocus && activeEditableFocusScope === "external"

  // Single document capture `focusin` listener serving both focus-within
  // Retraction Lock and bottom-bar OSK editable-focus scope.
  useEffect(() => {
    if (typeof document === "undefined") {
      return
    }
    const containerEl = hasFocusWithin ? navbarElementRef.current : null
    const watchFocusWithin = containerEl !== null
    if (!watchFocusWithin && !trackEditableFocus) {
      return
    }

    let cancelled = false

    const syncFocusWithin = () => {
      if (cancelled || containerEl === null) {
        return
      }
      const active = document.activeElement
      if (active === null || !containerEl.contains(active)) {
        setHasFocusWithin(false)
      }
    }

    const syncEditableScope = (candidate: Element | null) => {
      if (cancelled || !trackEditableFocus) {
        return
      }
      const next = resolveEditableFocusScope(
        candidate,
        navbarElementRef.current,
        accessoryElementsRef.current,
      )
      setEditableFocusScope(next)
    }

    queueMicrotask(() => {
      if (watchFocusWithin) {
        syncFocusWithin()
      }
      if (trackEditableFocus) {
        syncEditableScope(document.activeElement)
      }
    })

    const handleFocusIn = (event: globalThis.FocusEvent) => {
      if (watchFocusWithin) {
        syncFocusWithin()
      }
      if (trackEditableFocus) {
        syncEditableScope(
          event.target instanceof Element
            ? event.target
            : document.activeElement,
        )
      }
    }
    document.addEventListener("focusin", handleFocusIn, true)

    const handleFocusOut = trackEditableFocus
      ? (event: globalThis.FocusEvent) => {
          if (event.relatedTarget instanceof Element) {
            syncEditableScope(event.relatedTarget)
            return
          }
          queueMicrotask(() => syncEditableScope(document.activeElement))
        }
      : null
    if (handleFocusOut !== null) {
      document.addEventListener("focusout", handleFocusOut, true)
    }

    const observer =
      watchFocusWithin && typeof MutationObserver === "function"
        ? new MutationObserver(() => {
            syncFocusWithin()
            if (trackEditableFocus) {
              syncEditableScope(document.activeElement)
            }
          })
        : null
    if (observer !== null && containerEl !== null) {
      observer.observe(containerEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["disabled", "inert"],
      })
    }

    return () => {
      cancelled = true
      document.removeEventListener("focusin", handleFocusIn, true)
      if (handleFocusOut !== null) {
        document.removeEventListener("focusout", handleFocusOut, true)
      }
      observer?.disconnect()
    }
  }, [
    accessoryElementsRef,
    hasFocusWithin,
    navbarElementRef,
    setEditableFocusScope,
    setHasFocusWithin,
    trackEditableFocus,
  ])

  return {
    hasFocusWithin,
    clearFocusWithin,
    markKeyboardFocusWithin,
    focusGuardHandlers,
    keyboardHidden,
  }
}

function useBarScrollPaddingSync(params: {
  readonly ownEdgeOffset: string
  readonly edge: EdgeDirection
  readonly isWindowContainer: boolean
  readonly syncDocumentScrollPadding: boolean
  readonly container: ScrollContainerInput
}): void {
  const {
    ownEdgeOffset,
    edge,
    isWindowContainer,
    syncDocumentScrollPadding,
    container,
  } = params
  const scrollPaddingSyncRef = useRef<{
    element: HTMLElement | null
    edge: EdgeDirection
    offset: string
    cleanup: (() => void) | null
  }>({
    element: null,
    edge,
    offset: "0px",
    cleanup: null,
  })

  // Sync active-edge scroll-padding (handles late `container={ref}` attachment cleanly).
  useEffect(() => {
    const targetEl = resolveBarScrollPaddingTarget(
      ownEdgeOffset,
      isWindowContainer,
      syncDocumentScrollPadding,
      container,
    )

    const current = scrollPaddingSyncRef.current
    if (
      current.element === targetEl &&
      current.edge === edge &&
      current.offset === ownEdgeOffset
    ) {
      return
    }
    if (current.cleanup !== null) {
      current.cleanup()
      current.cleanup = null
    }
    current.element = targetEl
    current.edge = edge
    current.offset = ownEdgeOffset
    if (targetEl !== null) {
      current.cleanup = syncElementScrollPadding(targetEl, edge, ownEdgeOffset)
    }
  })

  useEffect(() => {
    const sync = scrollPaddingSyncRef.current
    return () => {
      if (sync.cleanup !== null) {
        sync.cleanup()
        sync.cleanup = null
        sync.element = null
      }
    }
  }, [])
}

/**
 * Unified headless navigation bar runtime consolidating breakpoint axis
 * compilation, 4-edge safe-area & offset merging, keyboard-aware focus guard,
 * bottom-edge virtual-keyboard tracking (sharing a single capture `focusin`
 * listener), toggleable disclosure (`useBarDisclosure`), scroll tracking,
 * transient manual-reveal state, and ref-counted active-edge `scrollPadding`.
 */
export function useBarRuntime({
  edge,
  preset,
  behavior,
  flow,
  chrome,
  fill,
  border,
  shadow,
  edgeOffset,
  density,
  itemDisplay,
  visibility,
  railMode,
  scrollBehavior,
  keyboardBehavior,
  landmark = "navigation",
  container,
  scrollThreshold,
  thresholds,
  landmarks,
  trackDirection,
  directionDeadband,
  retract,
  minimize,
  retractionLocked = false,
  range,
  scrollCssVars,
  onScrollProgress,
  safeArea: safeAreaProp,
  syncDocumentScrollPadding = true,
  handle,
  open: openProp,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  shortcut,
  closeOnEscape = true,
  focusOnOpen = "auto",
  id: idProp,
  parentOffsets,
}: UseBarRuntimeOptions): UseBarRuntimeReturn {
  const breakpointConfig = useResponsiveBreakpointConfig()
  const reactId = useId()
  const [registeredBarId, setRegisteredBarId] = useState<string | null>(null)
  const defaultBarId = resolveDefaultBarId(idProp, reactId)
  const barId = registeredBarId ?? defaultBarId
  const registerBarId = useCallback((explicitId: string) => {
    setRegisteredBarId(explicitId)
    return () => {
      setRegisteredBarId((prev) => (prev === explicitId ? null : prev))
    }
  }, [])

  const compiledTable = useMemo(
    () =>
      compileBarTable(
        {
          edge,
          preset,
          behavior,
          flow,
          chrome,
          fill,
          border,
          shadow,
          edgeOffset,
          density,
          itemDisplay,
          visibility,
          railMode,
          scrollBehavior,
          keyboardBehavior,
        },
        breakpointConfig,
      ),
    [
      behavior,
      border,
      breakpointConfig,
      chrome,
      density,
      edge,
      edgeOffset,
      fill,
      flow,
      itemDisplay,
      keyboardBehavior,
      preset,
      railMode,
      scrollBehavior,
      shadow,
      visibility,
    ],
  )

  const tier = useCompiledBreakpointValue(compiledTable, { breakpointConfig })
  const isWindowContainer = isWindowScrollContainer(container)
  const isCustomScrollContainer = !isWindowContainer
  const safeArea = useMemo(
    () => resolveBarSafeArea(safeAreaProp, isWindowContainer, parentOffsets),
    [isWindowContainer, parentOffsets, safeAreaProp],
  )

  const [baseLockController] = useState(() =>
    createBarRetractionLockController(),
  )
  const contextLocked = useSyncExternalStore(
    baseLockController.subscribe,
    baseLockController.getSnapshot,
    baseLockController.getServerSnapshot,
  )

  const navbarElementRef = useRef<HTMLElement | null>(null)
  const [accessoryElements] = useState(() => new Set<HTMLElement>())
  const accessoryElementsRef = useRef<Set<HTMLElement>>(accessoryElements)
  const registerAccessoryElement = useCallback(
    (element: HTMLElement) => {
      accessoryElements.add(element)
      return () => {
        accessoryElements.delete(element)
      }
    },
    [accessoryElements],
  )

  const { reconcileScrollportSync, setNavbarElement } = useBarScrollportSync(
    navbarElementRef,
    isCustomScrollContainer,
    container,
  )

  const {
    hasFocusWithin,
    clearFocusWithin,
    markKeyboardFocusWithin,
    focusGuardHandlers,
    keyboardHidden,
  } = useBarFocusAndKeyboard({
    navbarElementRef,
    accessoryElementsRef,
    edge: tier.edge,
    keyboardBehavior: tier.keyboardBehavior,
  })

  const positionMethod: BarPositionMethod =
    tier.behavior === "static" ? "absolute" : "fixed"
  const insideNavigationLandmark = landmark === "navigation"

  const barLockController = useMemo<BarRetractionLockController>(
    () =>
      Object.freeze({
        ...baseLockController,
        positionMethod,
        popupSide: tier.popupSide,
        orientation: tier.orientation,
        insideNavigationLandmark,
      }),
    [
      baseLockController,
      insideNavigationLandmark,
      positionMethod,
      tier.orientation,
      tier.popupSide,
    ],
  )

  const effectiveLocked =
    Boolean(retractionLocked) || contextLocked || hasFocusWithin

  const toggleable = tier.behavior === "toggleable"
  const [revealState, setRevealState] = useState<BarRevealState>(() => ({
    prevOpen: toggleable ? (openProp ?? defaultOpen ?? false) : true,
    active: false,
    signature: "",
  }))

  const scrollLiveRef = useRef({
    reveal: NOOP,
    retract: NOOP,
    signature: "",
  })

  const revealAction = useCallback(() => {
    const current = scrollLiveRef.current
    current.reveal()
    setRevealState((prev) =>
      prev.active && prev.signature === current.signature
        ? prev
        : { ...prev, active: true, signature: current.signature },
    )
  }, [])

  const retractAction = useCallback(() => {
    const current = scrollLiveRef.current
    setRevealState((prev) =>
      !prev.active && prev.signature === current.signature
        ? prev
        : { ...prev, active: false, signature: current.signature },
    )
    current.retract()
  }, [])

  const dispatchOpenScrollReveal = useCallback(() => {
    scrollLiveRef.current.reveal()
  }, [])

  const getBarElement = useCallback(() => navbarElementRef.current, [])
  const getAccessoryElements = useCallback(
    () => accessoryElementsRef.current,
    [],
  )

  // Disclosure runs before `useScrollState` so `effectiveRetract` activates strictly while open.
  const {
    disclosure,
    disclosureRuntime,
    actions: disclosureActions,
    registerContentMount,
    notifyContentHidingSettled,
    reconcileOpenCompletion,
  } = useBarDisclosure({
    barId,
    toggleable,
    handle,
    open: openProp,
    defaultOpen,
    onOpenChange,
    onOpenChangeComplete,
    shortcut,
    closeOnEscape,
    focusOnOpen,
    host: {
      getBarElement,
      getAccessoryElements,
      hasFocusWithin,
      isEscapeBlocked: () =>
        Boolean(retractionLocked) || baseLockController.isLocked(),
      clearFocusWithin,
      markKeyboardFocusWithin,
      onReveal: revealAction,
      onMinimize: retractAction,
      onOpenReveal: dispatchOpenScrollReveal,
    },
  })
  const effectiveOpen = disclosure.open
  const reopenedInRender = !revealState.prevOpen && effectiveOpen

  const effectiveCssVars = useMemo<ScrollCssVarsConfig | undefined>(() => {
    if (!scrollCssVars) {
      return undefined
    }
    if (scrollCssVars === true) {
      return {
        element: navbarElementRef,
        prefix: "navbar-scroll",
      }
    }
    return {
      element: scrollCssVars.element ?? navbarElementRef,
      prefix: scrollCssVars.prefix ?? "navbar-scroll",
      writeY: scrollCssVars.writeY,
      writeProgress: scrollCssVars.writeProgress,
    }
  }, [scrollCssVars])

  const effectiveMinimizeConfig = useMemo<ScrollRetractConfig>(
    () => resolveMinimizeScrollConfig(minimize),
    [minimize],
  )

  const effectiveRetract = resolveBarEffectiveRetract({
    behavior: tier.behavior,
    scrollBehavior: tier.scrollBehavior,
    effectiveOpen,
    retract,
    minimizeConfig: effectiveMinimizeConfig,
  })
  const effectiveTrackDirection = resolveEffectiveTrackDirection({
    trackDirection,
    tierUsesDirection: tier.tierUsesDirection,
    behavior: tier.behavior,
    scrollBehavior: tier.scrollBehavior,
    effectiveOpen,
    revealActive: revealState.active,
    reopenedInRender,
  })

  const scrollSnapshot = useScrollState<string, string>({
    container,
    threshold: scrollThreshold,
    thresholds,
    landmarks,
    trackDirection: effectiveTrackDirection,
    directionDeadband,
    retract: effectiveRetract,
    locked: effectiveLocked,
    range,
    cssVars: effectiveCssVars,
    onProgress: onScrollProgress,
  })

  const scrollSignature = getScrollSignature(
    scrollSnapshot.scrolled,
    scrollSnapshot.direction,
    scrollSnapshot.activeLandmark,
    scrollSnapshot.passedLandmarks,
    scrollSnapshot.thresholds,
  )

  // Transient manual reveal override clears automatically on the next discrete
  // scroll, direction, threshold, or landmark transition and activates during
  // render on `open: false -> true` (avoiding synchronous nested-update commits).
  const revealReconciliation = reconcileBarRevealState(
    revealState,
    effectiveOpen,
    scrollSignature,
  )
  if (revealReconciliation.changed) {
    setRevealState(revealReconciliation.nextState)
  }

  const visualAxes = useMemo(
    () =>
      resolveBarVisualAxes(tier, {
        scrolled: scrollSnapshot.scrolled,
        direction: scrollSnapshot.direction,
        thresholds: scrollSnapshot.thresholds,
        passedLandmarks: scrollSnapshot.passedLandmarks,
      }),
    [
      tier,
      scrollSnapshot.scrolled,
      scrollSnapshot.direction,
      scrollSnapshot.thresholds,
      scrollSnapshot.passedLandmarks,
    ],
  )

  const {
    retracted,
    hidden: effectivelyHidden,
    minimized,
  } = resolveBarVisibilityState({
    edge: tier.edge,
    behavior: tier.behavior,
    scrollBehavior: tier.scrollBehavior,
    effectiveOpen,
    visibility: visualAxes.visibility,
    scrollRetracted: scrollSnapshot.retracted,
    manualRevealActive: revealReconciliation.nextState.active,
    effectiveLocked,
    keyboardHidden,
  })

  useIsomorphicLayoutEffect(() => {
    scrollLiveRef.current = {
      reveal: scrollSnapshot.reveal,
      retract: scrollSnapshot.retract,
      signature: scrollSignature,
    }
  }, [scrollSignature, scrollSnapshot.retract, scrollSnapshot.reveal])

  // Flush `onOpenChangeComplete` when no `<NavbarContent>` is mounted or when
  // `effectivelyHidden` did not transition (e.g., hidden by OSK or retraction).
  const prevEffectivelyHiddenRef = useRef(effectivelyHidden)
  useEffect(() => {
    const hiddenDidNotTransition =
      prevEffectivelyHiddenRef.current === effectivelyHidden
    prevEffectivelyHiddenRef.current = effectivelyHidden
    reconcileOpenCompletion(hiddenDidNotTransition)
  }, [effectiveOpen, effectivelyHidden, reconcileOpenCompletion])

  const actions = useMemo<BarActions>(
    () => ({
      ...disclosureActions,
      reveal: revealAction,
      retract: retractAction,
      expand: revealAction,
      minimize: retractAction,
    }),
    [disclosureActions, retractAction, revealAction],
  )

  const landmarkMountCountRef = useRef(0)
  const registerLandmarkMount = useCallback(() => {
    landmarkMountCountRef.current += 1
    reconcileScrollportSync()
    let released = false
    return () => {
      if (released) {
        return
      }
      released = true
      landmarkMountCountRef.current = Math.max(
        0,
        landmarkMountCountRef.current - 1,
      )
      if (landmarkMountCountRef.current === 0) {
        clearFocusWithin()
      }
      reconcileScrollportSync()
    }
  }, [clearFocusWithin, reconcileScrollportSync])

  const ownEdgeOffset = getBarEdgeOffsetToken({
    edge: tier.edge,
    behavior: tier.behavior,
    open: effectiveOpen,
    trackDensity: tier.trackDensity,
    railMode: tier.railMode,
    maxScrollEdgeOffset: tier.maxScrollEdgeOffset,
    safeArea: safeArea[tier.edge],
  })

  useBarScrollPaddingSync({
    ownEdgeOffset,
    edge: tier.edge,
    isWindowContainer,
    syncDocumentScrollPadding,
    container,
  })

  const {
    offsets: mergedOffsets,
    parentSameEdgeOffset,
    parentTopOffset,
  } = useMemo(
    () => computeMergedBarOffsets(parentOffsets, tier.edge, ownEdgeOffset),
    [parentOffsets, tier.edge, ownEdgeOffset],
  )

  const layout = useMemo<BarLayoutSnapshot>(
    () =>
      Object.freeze({
        edge: tier.edge,
        orientation: tier.orientation,
        popupSide: tier.popupSide,
        behavior: tier.behavior,
        flow: tier.flow,
        keyboardBehavior: tier.keyboardBehavior,
        landmark,
        railMode: tier.railMode,
        isCustomScrollContainer,
        safeArea,
        barId,
        offsets: mergedOffsets,
      }),
    [
      barId,
      isCustomScrollContainer,
      landmark,
      mergedOffsets,
      safeArea,
      tier.behavior,
      tier.edge,
      tier.flow,
      tier.keyboardBehavior,
      tier.orientation,
      tier.popupSide,
      tier.railMode,
    ],
  )

  const scroll = useMemo<BarScrollSnapshot<string, string>>(
    () =>
      Object.freeze({
        preset: tier.preset,
        scrolled: scrollSnapshot.scrolled,
        retracted,
        minimized,
        hidden: effectivelyHidden,
        locked: effectiveLocked,
        direction: scrollSnapshot.direction,
        thresholds: scrollSnapshot.thresholds,
        landmarks: scrollSnapshot.landmarks,
        passedLandmarks: scrollSnapshot.passedLandmarks,
        activeLandmark: scrollSnapshot.activeLandmark,
        chrome: visualAxes.chrome,
        fill: visualAxes.fill,
        border: visualAxes.border,
        shadow: visualAxes.shadow,
        edgeOffset: visualAxes.edgeOffset,
        density: visualAxes.density,
        itemDisplay: visualAxes.itemDisplay,
        visibility: visualAxes.visibility,
      }),
    [
      effectiveLocked,
      effectivelyHidden,
      minimized,
      retracted,
      scrollSnapshot,
      tier.preset,
      visualAxes,
    ],
  )

  const navState = useMemo<BarNavStateSnapshot>(
    () =>
      Object.freeze({
        minimized,
        itemDisplay: visualAxes.itemDisplay,
      }),
    [minimized, visualAxes.itemDisplay],
  )

  const runtime = useMemo<BarRuntimeInternals>(
    () => ({
      tierUsesGlass: tier.tierUsesGlass,
      trackHeight: tier.trackHeight,
      parentSameEdgeOffset,
      parentTopOffset,
      defaultBarId,
      barLockController,
      focusGuard: focusGuardHandlers,
      setNavbarElement,
      registerAccessoryElement,
      registerLandmarkMount,
      registerContentMount,
      notifyContentHidingSettled,
      registerBarId,
    }),
    [
      barLockController,
      defaultBarId,
      focusGuardHandlers,
      notifyContentHidingSettled,
      parentSameEdgeOffset,
      parentTopOffset,
      registerAccessoryElement,
      registerBarId,
      registerContentMount,
      registerLandmarkMount,
      setNavbarElement,
      tier.tierUsesGlass,
      tier.trackHeight,
    ],
  )

  return {
    layout,
    disclosure,
    disclosureRuntime,
    actions,
    scroll,
    navState,
    runtime,
  }
}
