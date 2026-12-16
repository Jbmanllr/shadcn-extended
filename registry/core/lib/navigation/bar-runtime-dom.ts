import type {
  BarBehavior,
  BarBorder,
  BarChrome,
  BarDensity,
  BarEdgeOffset,
  BarFill,
  BarFlow,
  BarItemDisplay,
  BarKeyboardBehavior,
  BarLandmark,
  BarOrientation,
  BarPopupSide,
  BarPreset,
  BarRailMode,
  BarSafeAreaConfig,
  BarShadow,
  BarToggleableScrollBehavior,
  BarVisibility,
} from "@/lib/bar-axis-engine"
import { isEditableEventTarget } from "@/lib/dom-utils"
import type { CommandShortcutOptions } from "@/lib/keyboard-shortcut-store"
import type {
  BarOpenInteractionModality,
  NavbarCloseOptions,
  NavbarHandle,
  NavbarOpenChangeEventDetails,
} from "@/lib/navbar-handle"
import type { EdgeDirection } from "@/lib/responsive-config"
import type {
  ScrollContainerInput,
  ScrollCssVarsConfig,
  ScrollDirection,
  ScrollLandmarkInput,
  ScrollLandmarkPhase,
  ScrollMetrics,
  ScrollPrimaryThresholdOption,
  ScrollRange,
  ScrollRetractConfig,
  ScrollThresholdConfig,
} from "@/lib/scroll-state-store"

export type BarFocusOnOpen = "auto" | "first" | "container" | "none"

export type BarEditableFocusScope = "none" | "internal" | "external"

export type BarScrollCssVarsOption =
  | boolean
  | (Omit<ScrollCssVarsConfig, "element"> & {
      readonly element?: ScrollCssVarsConfig["element"] | undefined
    })

export interface BarRuntimeConfigOptions<
  TThresholds extends string = string,
  TLandmarks extends string = string,
> {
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
  /** Optional detached external store (`createNavbarHandle()`) for cross-bar triggers and imperative actions. */
  readonly handle?: NavbarHandle | undefined
  /** Controlled open state when `behavior="toggleable"`. */
  readonly open?: boolean | undefined
  /** Initial uncontrolled open state when `behavior="toggleable"`. Defaults to `false`. */
  readonly defaultOpen?: boolean | undefined
  /** Cancelable open-state change callback invoked before mutating uncontrolled state. */
  readonly onOpenChange?:
    | ((open: boolean, eventDetails: NavbarOpenChangeEventDetails) => void)
    | undefined
  /** Callback invoked after an `open` transition finishes (or immediately under `prefers-reduced-motion: reduce`). */
  readonly onOpenChangeComplete?: ((open: boolean) => void) | undefined
  /** Opt-in global toggle shortcut (`"mod+j"` or options) wired via `keyboard-shortcut-store`. Defaults to `undefined`. */
  readonly shortcut?: string | CommandShortcutOptions | false | undefined
  /** Dismisses an open `toggleable` bar on global `Escape` in LIFO order. Defaults to `true`. */
  readonly closeOnEscape?: boolean | undefined
  /** Initial focus policy on `open: false -> true` (`"auto"` keyboard-only default, `"first"`, `"container"`, `"none"`). */
  readonly focusOnOpen?: BarFocusOnOpen | undefined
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

export interface BarDisclosureSnapshot {
  readonly open: boolean
  readonly toggleable: boolean
}

export interface BarActions {
  readonly open: (trigger?: HTMLElement | null) => void
  readonly close: (options?: NavbarCloseOptions) => void
  readonly toggle: (trigger?: HTMLElement | null) => void
  readonly setOpen: (next: boolean) => void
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

const NOOP_RELEASE = (): void => {}

const BAR_FOCUS_EDITABLE_ARIA_ROLES: ReadonlySet<string> = new Set([
  "textbox",
  "combobox",
  "searchbox",
])

const TABBABLE_CANDIDATE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ")

const FIELDSET_DISABLEABLE_TAGS: ReadonlySet<string> = new Set([
  "BUTTON",
  "FIELDSET",
  "INPUT",
  "OPTGROUP",
  "OPTION",
  "SELECT",
  "TEXTAREA",
])

export type ActiveBarScrollMode = "retractable" | "minimizable" | "none"

export function resolveActiveBarScrollMode(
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

export function resolveBarEffectiveRetract(params: {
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

export function resolveBarVisibilityState(params: {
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

export function resolveMinimizeScrollConfig(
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

export function addCssOffsetValues(
  parentOffset: string,
  ownOffset: string,
): string {
  if (parentOffset === "0px") {
    return ownOffset
  }
  if (ownOffset === "0px") {
    return parentOffset
  }
  return `calc(${parentOffset} + ${ownOffset})`
}

export function getScrollSignature(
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

/**
 * Synchronizes active-edge `scrollPadding*` on `target` (`document.documentElement`
 * for `window` scrolling or a custom scroll container element) with per-edge
 * reference counting, additive stacked same-edge `calc(...)` accumulation, and
 * clean restoration of any pre-existing inline `scrollPadding*` value on unmount,
 * edge switch, or bar closure (WCAG 2.2 SC 2.4.11).
 */
export function syncElementScrollPadding(
  target: ScrollPaddingElementLike,
  edge: EdgeDirection,
  offset: string,
): () => void {
  if (offset === "0px" || offset.trim().length === 0) {
    return NOOP_RELEASE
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

/**
 * Synchronizes `--navbar-scrollport-height` on `navEl` to `containerEl.clientHeight`
 * via a `ResizeObserver` and removes the property cleanly on teardown.
 */
export function syncElementScrollportHeight(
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

function isEditableFocusTarget(element: HTMLElement): boolean {
  return isEditableEventTarget(element, {
    ariaRoles: BAR_FOCUS_EDITABLE_ARIA_ROLES,
    walkAncestors: false,
  })
}

export function shouldLockFocusTarget(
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

function isDisabledByAncestorFieldset(element: HTMLElement): boolean {
  if (typeof element.tagName !== "string") {
    return false
  }
  if (!FIELDSET_DISABLEABLE_TAGS.has(element.tagName.toUpperCase())) {
    return false
  }
  let child: HTMLElement = element
  let parent: HTMLElement | null = element.parentElement ?? null
  while (parent !== null) {
    if (
      typeof parent.tagName === "string" &&
      parent.tagName.toUpperCase() === "FIELDSET" &&
      typeof parent.hasAttribute === "function" &&
      parent.hasAttribute("disabled")
    ) {
      let firstLegend: Element | null = null
      const children = parent.children
      if (children !== undefined) {
        for (let i = 0; i < children.length; i += 1) {
          const entry = children[i]
          if (
            entry !== undefined &&
            typeof entry.tagName === "string" &&
            entry.tagName.toUpperCase() === "LEGEND"
          ) {
            firstLegend = entry
            break
          }
        }
      }
      if (firstLegend === null || firstLegend !== child) {
        return true
      }
    }
    child = parent
    parent = parent.parentElement ?? null
  }
  return false
}

function isNativelyDisabled(element: HTMLElement): boolean {
  if ("disabled" in element && element.disabled === true) {
    return true
  }
  if (typeof element.matches === "function") {
    try {
      return element.matches(":disabled")
    } catch {
      return isDisabledByAncestorFieldset(element)
    }
  }
  return isDisabledByAncestorFieldset(element)
}

function hasActiveElement(
  value: unknown,
): value is { readonly activeElement: Element | null } {
  return typeof value === "object" && value !== null && "activeElement" in value
}

function tryFocusElement(element: HTMLElement): boolean {
  element.focus({ preventScroll: true })
  const doc = element.ownerDocument
  if (doc == null || !("activeElement" in doc)) {
    return true
  }
  const root =
    typeof element.getRootNode === "function" ? element.getRootNode() : null
  const activeRoot = hasActiveElement(root) ? root : doc
  return activeRoot.activeElement === element
}

function isElementRenderedVisible(
  element: HTMLElement,
  boundary: HTMLElement | null,
): boolean {
  if (
    element.closest("[inert], [hidden]") !== null ||
    element.closest('[aria-hidden="true"]') !== null
  ) {
    return false
  }
  if (
    typeof window === "undefined" ||
    typeof window.getComputedStyle !== "function"
  ) {
    return true
  }
  let current: HTMLElement | null = element
  while (current !== null) {
    const style = window.getComputedStyle(current)
    if (style.display === "none" || style.visibility === "hidden") {
      return false
    }
    if (current === boundary) {
      break
    }
    current = current.parentElement
  }
  return true
}

function focusFirstTabbableInBar(
  container: HTMLElement,
  options?: { readonly skipEditable?: boolean | undefined },
): HTMLElement | null {
  const skipEditable = options?.skipEditable ?? false
  const candidates = container.querySelectorAll<HTMLElement>(
    TABBABLE_CANDIDATE_SELECTOR,
  )
  for (const candidate of candidates) {
    if (candidate.tabIndex < 0) {
      continue
    }
    if (isNativelyDisabled(candidate)) {
      continue
    }
    if (candidate.getAttribute("aria-disabled") === "true") {
      continue
    }
    if (skipEditable && isEditableFocusTarget(candidate)) {
      continue
    }
    if (!isElementRenderedVisible(candidate, container)) {
      continue
    }
    if (tryFocusElement(candidate)) {
      return candidate
    }
  }
  return null
}

/**
 * Moves focus into `container` on `open: false -> true` according to
 * `focusOnOpen` (`"auto"`, `"first"`, `"container"`, `"none"`) and the open
 * interaction modality (`"keyboard"`, `"mouse"`, `"touch"`), always passing
 * `{ preventScroll: true }`.
 */
export function focusBarOnOpen(
  container: HTMLElement | null,
  focusOnOpen: BarFocusOnOpen,
  modality: BarOpenInteractionModality,
): HTMLElement | null {
  if (container === null || focusOnOpen === "none") {
    return null
  }
  if (focusOnOpen === "auto" && modality !== "keyboard") {
    return null
  }
  if (focusOnOpen === "container") {
    if (modality === "touch") {
      return null
    }
    return tryFocusElement(container) ? container : null
  }

  const focusedCandidate = focusFirstTabbableInBar(container, {
    skipEditable: modality === "touch",
  })
  if (focusedCandidate !== null) {
    return focusedCandidate
  }
  return tryFocusElement(container) ? container : null
}

/**
 * Restores focus to a connected, enabled, visible `trigger` element with
 * `{ preventScroll: true }`.
 */
export function restoreFocusToTrigger(
  trigger: HTMLElement | null | undefined,
): boolean {
  if (trigger === null || trigger === undefined || !trigger.isConnected) {
    return false
  }
  if (isNativelyDisabled(trigger)) {
    return false
  }
  if (trigger.getAttribute("aria-disabled") === "true") {
    return false
  }
  if (!isElementRenderedVisible(trigger, null)) {
    return false
  }
  return tryFocusElement(trigger)
}

export function isElementInsideBar(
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

export function isFocusInsideBar(
  navbarEl: HTMLElement | null,
  accessoryEls: ReadonlySet<HTMLElement>,
  hasFocusWithin: boolean,
): boolean {
  if (hasFocusWithin) {
    return true
  }
  if (typeof document === "undefined") {
    return false
  }
  return isElementInsideBar(document.activeElement, navbarEl, accessoryEls)
}
