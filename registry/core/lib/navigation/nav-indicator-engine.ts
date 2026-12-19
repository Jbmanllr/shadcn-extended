export interface NavIndicatorRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export type NavIndicatorReason =
  "pointer" | "focus" | "popup" | "active" | "idle"

export type NavIndicatorState = {
  readonly visible: boolean
  readonly instant: boolean
  readonly rect: NavIndicatorRect | null
  readonly reason: NavIndicatorReason
}

export type NavIndicatorActivePolicy = "separate" | "rest" | "none"

export interface NavIndicatorStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => NavIndicatorState
  readonly getServerSnapshot: () => NavIndicatorState
}

export interface NavIndicatorSyncOptions {
  readonly instant?: boolean | undefined
}

export interface NavIndicatorSyncConfig {
  readonly enabled?: boolean | undefined
  readonly listElement: HTMLElement | null
  readonly measureContainer?: HTMLElement | null | undefined
  readonly itemSelector?: string | undefined
  readonly activeSelector?: string | undefined
  readonly activePolicy?: NavIndicatorActivePolicy | undefined
  readonly syncKey?: unknown
  readonly writeCssVars?: boolean | undefined
  readonly onIndicatorChange?: ((state: NavIndicatorState) => void) | undefined
}

export interface NavIndicatorController extends NavIndicatorStore {
  readonly sync: (config: NavIndicatorSyncConfig) => void
  readonly remeasure: (options?: NavIndicatorSyncOptions) => void
  readonly hide: () => void
  readonly dispose: () => void
}

interface MeasurableRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

interface MeasurableContainer {
  readonly getBoundingClientRect: () => MeasurableRect
  readonly clientLeft: number
  readonly clientTop: number
  readonly scrollLeft: number
  readonly scrollTop: number
  readonly offsetWidth?: number | undefined
  readonly offsetHeight?: number | undefined
}

interface MeasurableItem {
  readonly getBoundingClientRect: () => MeasurableRect
}

interface NavIndicatorCandidates<TItem = HTMLElement> {
  readonly pointerItem: TItem | null
  readonly focusItem: TItem | null
  readonly popupItem: TItem | null
  readonly activeItem: TItem | null
  readonly activePolicy: NavIndicatorActivePolicy
}

interface NavIndicatorTarget<TItem = HTMLElement> {
  readonly item: TItem | null
  readonly reason: NavIndicatorReason
}

/**
 * Deterministic frozen idle snapshot used for SSR, disabled state, and initial
 * pre-interaction mounts.
 */
export const IDLE_NAV_INDICATOR_STATE: NavIndicatorState = Object.freeze({
  visible: false,
  instant: false,
  rect: null,
  reason: "idle",
})

export const DEFAULT_NAV_INDICATOR_ITEM_SELECTOR =
  '[data-slot="navigation-menu-trigger"]:not([disabled]):not([data-disabled]):not([aria-disabled="true"]), [data-slot="navigation-menu-link"]:not([disabled]):not([data-disabled]):not([aria-disabled="true"]), [data-slot="navbar-link"]:not([disabled]):not([data-disabled]):not([aria-disabled="true"]), a[href]:not([data-disabled]):not([aria-disabled="true"]), button:not([disabled]):not([data-disabled]):not([aria-disabled="true"])'

export const DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR =
  '[data-active]:not([data-active="false"]), [aria-current]:not([aria-current="false"])'

const POPUP_OPEN_SELECTOR = '[data-popup-open]:not([data-popup-open="false"])'

const BASE_MUTATION_ATTRIBUTE_FILTER = [
  "data-popup-open",
  "data-active",
  "aria-current",
  "disabled",
  "data-disabled",
  "aria-disabled",
  "href",
  "data-slot",
] as const

const CSS_VAR_X = "--nav-indicator-x"
const CSS_VAR_Y = "--nav-indicator-y"
const CSS_VAR_W = "--nav-indicator-w"
const CSS_VAR_H = "--nav-indicator-h"
const CSS_VAR_PROPS = [CSS_VAR_X, CSS_VAR_Y, CSS_VAR_W, CSS_VAR_H] as const
const ATTR_VISIBLE = "data-indicator-visible"
const ATTR_INSTANT = "data-indicator-instant"

function skipQuotedString(selector: string, start: number) {
  const quote = selector[start]
  let i = start + 1
  while (i < selector.length) {
    const c = selector[i++]
    if (c === "\\") i++
    else if (c === quote) break
  }
  return i
}

function collectSelectorObservedAttributes(
  selector: string,
  attributes: Set<string>,
): void {
  let i = 0
  const len = selector.length
  while (i < len) {
    const ch = selector[i]
    if (ch === "\\") {
      i += 2
      continue
    }
    if (ch === '"' || ch === "'") {
      i = skipQuotedString(selector, i)
      continue
    }
    if (ch === "[") {
      i += 1
      while (i < len && /\s/.test(selector[i] ?? "")) {
        i += 1
      }
      const nameStart = i
      while (i < len) {
        const c = selector[i] ?? ""
        if (c === "\\") {
          i += 2
          continue
        }
        if (
          c === "]" ||
          c === "=" ||
          c === "~" ||
          c === "^" ||
          c === "$" ||
          c === "*" ||
          /\s/.test(c)
        ) {
          break
        }
        if (c === "|") {
          if (selector[i + 1] === "=") {
            break
          }
          i += 1
          continue
        }
        i += 1
      }
      const rawName = selector.slice(nameStart, i).trim()
      const pipeIdx = rawName.lastIndexOf("|")
      const attrName = (
        pipeIdx !== -1 ? rawName.slice(pipeIdx + 1) : rawName
      ).toLowerCase()
      if (
        attrName.length > 0 &&
        attrName !== ATTR_VISIBLE &&
        attrName !== ATTR_INSTANT
      ) {
        attributes.add(attrName)
      }
      while (i < len) {
        const c = selector[i]
        if (c === "\\") {
          i += 2
          continue
        }
        if (c === '"' || c === "'") {
          i = skipQuotedString(selector, i)
          continue
        }
        i += 1
        if (c === "]") {
          break
        }
      }
      continue
    }
    if (ch === ".") {
      attributes.add("class")
      i += 1
      continue
    }
    if (ch === "#") {
      attributes.add("id")
      i += 1
      continue
    }
    i += 1
  }
}

function deriveMutationAttributeFilter(
  itemSelector: string,
  activeSelector: string,
): string[] {
  const attributes = new Set<string>(BASE_MUTATION_ATTRIBUTE_FILTER)
  collectSelectorObservedAttributes(itemSelector, attributes)
  collectSelectorObservedAttributes(activeSelector, attributes)
  return [...attributes]
}

function axisScale(size: number, offset: number | undefined) {
  const factor = offset !== undefined && offset > 0 ? size / offset : 1
  return Number.isFinite(factor) && factor > 0 ? factor : 1
}

/**
 * Measures an item's subpixel bounding box relative to `container`'s
 * padding-box (`clientLeft`/`clientTop` subtracted, `scrollLeft`/`scrollTop`
 * added), normalized into `container`'s local CSS-pixel coordinate system
 * when an ancestor CSS transform scales the container. Returns `null` when
 * the item has zero width or height.
 */
function measureNavIndicatorRect(
  item: MeasurableItem,
  container: MeasurableContainer,
): NavIndicatorRect | null {
  const itemRect = item.getBoundingClientRect()
  if (itemRect.width <= 0 || itemRect.height <= 0) {
    return null
  }
  const containerRect = container.getBoundingClientRect()
  const horizontalFactor = axisScale(containerRect.width, container.offsetWidth)
  const verticalFactor = axisScale(containerRect.height, container.offsetHeight)

  const rawX =
    (itemRect.left - containerRect.left) / horizontalFactor -
    container.clientLeft +
    container.scrollLeft
  const rawY =
    (itemRect.top - containerRect.top) / verticalFactor -
    container.clientTop +
    container.scrollTop

  return Object.freeze({
    x: rawX === 0 ? 0 : rawX,
    y: rawY === 0 ? 0 : rawY,
    width: itemRect.width / horizontalFactor,
    height: itemRect.height / verticalFactor,
  })
}

/**
 * Resolves the active Nav Indicator target according to strict priority:
 * `"pointer"` -> `"focus"` -> `"popup"` -> `"active"` (when `activePolicy === "rest"`) -> `"idle"`.
 */
function resolveNavIndicatorTarget<TItem>(
  candidates: NavIndicatorCandidates<TItem>,
): NavIndicatorTarget<TItem> {
  if (candidates.pointerItem !== null) {
    return { item: candidates.pointerItem, reason: "pointer" }
  }
  if (candidates.focusItem !== null) {
    return { item: candidates.focusItem, reason: "focus" }
  }
  if (candidates.popupItem !== null) {
    return { item: candidates.popupItem, reason: "popup" }
  }
  if (candidates.activePolicy === "rest" && candidates.activeItem !== null) {
    return { item: candidates.activeItem, reason: "active" }
  }
  return { item: null, reason: "idle" }
}

function rectsEqual(
  a: NavIndicatorRect | null,
  b: NavIndicatorRect | null,
): boolean {
  if (a === b) {
    return true
  }
  if (a === null || b === null) {
    return false
  }
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  )
}

function statesEqual(a: NavIndicatorState, b: NavIndicatorState): boolean {
  return (
    a.visible === b.visible &&
    a.instant === b.instant &&
    a.reason === b.reason &&
    rectsEqual(a.rect, b.rect)
  )
}

function isFocusVisibleElement(element: HTMLElement): boolean {
  try {
    return element.matches(":focus-visible")
  } catch {
    // Non-browser DOM shims can reject :focus-visible; fall back to not highlighting.
    return false
  }
}

function isContainedHtmlElement(
  node: unknown,
  listElement: HTMLElement,
): node is HTMLElement {
  return (
    typeof HTMLElement !== "undefined" &&
    node instanceof HTMLElement &&
    node !== listElement &&
    listElement.contains(node)
  )
}

function resolveNavItem(
  target: EventTarget | null,
  listElement: HTMLElement,
  itemSelector: string,
): HTMLElement | null {
  if (typeof Element === "undefined" || !(target instanceof Element)) {
    return null
  }
  const matched = target.closest(itemSelector)
  return isContainedHtmlElement(matched, listElement) ? matched : null
}

function findPopupOpenItem(
  listElement: HTMLElement,
  itemSelector: string,
): HTMLElement | null {
  if (typeof HTMLElement === "undefined") {
    return null
  }
  const candidates = listElement.querySelectorAll(POPUP_OPEN_SELECTOR)
  for (const candidate of candidates) {
    if (!(candidate instanceof HTMLElement)) {
      continue
    }
    if (candidate.matches(itemSelector)) {
      return candidate
    }
    const closest = candidate.closest(itemSelector)
    if (isContainedHtmlElement(closest, listElement)) {
      return closest
    }
  }
  return null
}

function findActiveItem(
  listElement: HTMLElement,
  itemSelector: string,
  activeSelector: string,
): HTMLElement | null {
  if (typeof HTMLElement === "undefined") {
    return null
  }
  const candidates = listElement.querySelectorAll(activeSelector)
  for (const candidate of candidates) {
    if (!(candidate instanceof HTMLElement)) {
      continue
    }
    if (candidate.matches(itemSelector)) {
      return candidate
    }
    const nested = candidate.querySelector(itemSelector)
    if (isContainedHtmlElement(nested, listElement)) {
      return nested
    }
  }
  return null
}

function stringArraysEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a.length !== b.length) {
    return false
  }
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      return false
    }
  }
  return true
}

function getServerSnapshot(): NavIndicatorState {
  return IDLE_NAV_INDICATOR_STATE
}

/**
 * Pure persistent DOM measurement and lifecycle controller for a native
 * CSS/DOM Nav Indicator.
 *
 * Supports zero-arg SSR-safe construction, full in-place `sync(config)`
 * reconciliation without dropping `useSyncExternalStore` subscribers,
 * reversible `dispose()` for React StrictMode remounts, pointer/focus/popup/
 * active priority resolution, CSS custom property writes, first-appearance &
 * resize `data-indicator-instant` double-rAF clearing, `ResizeObserver`,
 * generation-guarded `document.fonts.ready`, and targeted `MutationObserver`.
 */
export function createNavIndicatorController(
  initialConfig?: NavIndicatorSyncConfig,
): NavIndicatorController {
  const listeners = new Set<() => void>()

  let attached = false
  let sessionGeneration = 0
  let listElement: HTMLElement | null = null
  let measureElement: HTMLElement | null = null
  let itemSelector = DEFAULT_NAV_INDICATOR_ITEM_SELECTOR
  let activeSelector = DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR
  let activePolicy: NavIndicatorActivePolicy = "separate"
  let shouldWriteCssVars = true
  let onIndicatorChange: ((state: NavIndicatorState) => void) | undefined
  let hasSyncKey = false
  let lastSyncKey: unknown

  let pointerItem: HTMLElement | null = null
  let focusItem: HTMLElement | null = null
  let currentTargetItem: HTMLElement | null = null
  let observedItem: HTMLElement | null = null
  let state: NavIndicatorState = IDLE_NAV_INDICATOR_STATE

  let resizeObserver: ResizeObserver | null = null
  let mutationObserver: MutationObserver | null = null
  let mutationAttributeFilter: readonly string[] = []
  let hasScrollListener = false

  const writtenCssVars = new Map<string, string>()
  let wroteDomState = false

  let raf1: number | null = null
  let raf2: number | null = null
  let scrollRafId: number | null = null

  function cancelPendingInstantClear(): void {
    if (raf1 !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(raf1)
    }
    if (raf2 !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(raf2)
    }
    raf1 = null
    raf2 = null
  }

  function cancelPendingScrollSync(): void {
    if (scrollRafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(scrollRafId)
    }
    scrollRafId = null
  }

  function notifyListeners(): void {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  function emitState(
    nextState: NavIndicatorState,
    notifyCallback = true,
  ): void {
    if (statesEqual(state, nextState)) {
      return
    }
    state = nextState
    if (notifyCallback) {
      onIndicatorChange?.(nextState)
    }
    notifyListeners()
  }

  function setCssVar(target: HTMLElement, prop: string, value: string): void {
    if (writtenCssVars.get(prop) !== value) {
      target.style.setProperty(prop, value)
      writtenCssVars.set(prop, value)
    }
  }

  function setBoolAttribute(
    target: HTMLElement,
    attr: string,
    active: boolean,
  ): void {
    if (active) {
      if (!target.hasAttribute(attr)) {
        target.setAttribute(attr, "")
      }
      wroteDomState = true
    } else if (target.hasAttribute(attr)) {
      target.removeAttribute(attr)
    }
  }

  function clearDomState(element: HTMLElement): void {
    if (wroteDomState) {
      for (const prop of CSS_VAR_PROPS) {
        element.style.removeProperty(prop)
      }
      element.removeAttribute(ATTR_VISIBLE)
      element.removeAttribute(ATTR_INSTANT)
    }
    writtenCssVars.clear()
    wroteDomState = false
  }

  function applyDomRect(rect: NavIndicatorRect): void {
    if (!shouldWriteCssVars || measureElement === null) {
      return
    }
    setCssVar(measureElement, CSS_VAR_X, `${rect.x}px`)
    setCssVar(measureElement, CSS_VAR_Y, `${rect.y}px`)
    setCssVar(measureElement, CSS_VAR_W, `${rect.width}px`)
    setCssVar(measureElement, CSS_VAR_H, `${rect.height}px`)
    wroteDomState = true
  }

  function applyDomAttributes(visible: boolean, instant: boolean): void {
    if (!shouldWriteCssVars || measureElement === null) {
      return
    }
    setBoolAttribute(measureElement, ATTR_INSTANT, instant)
    setBoolAttribute(measureElement, ATTR_VISIBLE, visible)
  }

  function clearInstantAfterPaint(): void {
    if (!attached || !state.instant) {
      return
    }
    if (
      shouldWriteCssVars &&
      measureElement !== null &&
      measureElement.hasAttribute(ATTR_INSTANT)
    ) {
      measureElement.removeAttribute(ATTR_INSTANT)
    }
    emitState(
      Object.freeze({
        visible: state.visible,
        instant: false,
        rect: state.rect,
        reason: state.reason,
      }),
    )
  }

  function scheduleClearInstant(): void {
    cancelPendingInstantClear()
    if (typeof requestAnimationFrame !== "function") {
      clearInstantAfterPaint()
      return
    }
    const generation = sessionGeneration
    raf1 = requestAnimationFrame(() => {
      raf1 = null
      if (!attached || generation !== sessionGeneration) {
        return
      }
      raf2 = requestAnimationFrame(() => {
        raf2 = null
        if (!attached || generation !== sessionGeneration) {
          return
        }
        clearInstantAfterPaint()
      })
    })
  }

  function syncObservedItem(nextItem: HTMLElement | null): void {
    if (resizeObserver === null || observedItem === nextItem) {
      return
    }
    if (
      observedItem !== null &&
      observedItem !== listElement &&
      observedItem !== measureElement
    ) {
      resizeObserver.unobserve(observedItem)
    }
    observedItem = nextItem
    if (
      observedItem !== null &&
      observedItem !== listElement &&
      observedItem !== measureElement
    ) {
      resizeObserver.observe(observedItem)
    }
  }

  function transitionToIdle(clearRect = false): void {
    cancelPendingInstantClear()
    currentTargetItem = null
    syncObservedItem(null)
    if (clearRect) {
      if (measureElement !== null) {
        clearDomState(measureElement)
      }
      const wasVisible = state.visible
      emitState(IDLE_NAV_INDICATOR_STATE, wasVisible)
      return
    }
    applyDomAttributes(false, false)

    // Hold the last measured rect (and CSS vars) during fade-out while signaling idle.
    const nextState =
      state.rect === null
        ? IDLE_NAV_INDICATOR_STATE
        : Object.freeze({
            visible: false,
            instant: false,
            rect: state.rect,
            reason: "idle" as const,
          })
    emitState(nextState)
  }

  function evaluate(
    forceInstant: boolean,
    onlyIfRectChanged = false,
    clearRectOnIdle = false,
  ): void {
    if (!attached || listElement === null || measureElement === null) {
      return
    }

    if (
      pointerItem !== null &&
      (!listElement.contains(pointerItem) || !pointerItem.matches(itemSelector))
    ) {
      pointerItem = null
    }
    if (
      focusItem !== null &&
      (!listElement.contains(focusItem) ||
        !focusItem.matches(itemSelector) ||
        !isFocusVisibleElement(focusItem))
    ) {
      focusItem = null
    }

    const popupItem = findPopupOpenItem(listElement, itemSelector)
    const activeItem =
      activePolicy === "rest"
        ? findActiveItem(listElement, itemSelector, activeSelector)
        : null

    const target = resolveNavIndicatorTarget({
      pointerItem,
      focusItem,
      popupItem,
      activeItem,
      activePolicy,
    })

    if (target.item === null) {
      transitionToIdle(clearRectOnIdle)
      return
    }

    const rect = measureNavIndicatorRect(target.item, measureElement)
    if (rect === null) {
      transitionToIdle(clearRectOnIdle)
      return
    }

    if (
      onlyIfRectChanged &&
      state.visible &&
      currentTargetItem === target.item &&
      state.reason === target.reason &&
      rectsEqual(state.rect, rect)
    ) {
      return
    }

    const isFirstAppearance = !state.visible
    const shouldBeInstant = isFirstAppearance || forceInstant
    const nextInstant = shouldBeInstant ? true : state.instant

    currentTargetItem = target.item
    syncObservedItem(target.item)

    if (shouldBeInstant) {
      // Set data-indicator-instant BEFORE updating coordinates and visibility
      // so the browser commits snapped geometry with opacity-only transition.
      applyDomAttributes(wroteDomState && state.visible, true)
    }
    applyDomRect(rect)
    applyDomAttributes(true, nextInstant)
    emitState(
      Object.freeze({
        visible: true,
        instant: nextInstant,
        rect,
        reason: target.reason,
      }),
    )
    if (shouldBeInstant && attached && state.instant) {
      scheduleClearInstant()
    }
  }

  function clearPointerItem(): void {
    if (!attached || pointerItem === null) {
      return
    }
    pointerItem = null
    evaluate(false)
  }

  function handlePointerOver(event: PointerEvent): void {
    if (!attached || listElement === null || event.pointerType === "touch") {
      return
    }
    const item = resolveNavItem(event.target, listElement, itemSelector)
    if (item === null) {
      return
    }
    pointerItem = item
    evaluate(false)
  }

  function handlePointerLeave(event: PointerEvent): void {
    if (event.pointerType === "touch") {
      return
    }
    clearPointerItem()
  }

  function handleFocusIn(event: FocusEvent): void {
    if (!attached || listElement === null) {
      return
    }
    const item = resolveNavItem(event.target, listElement, itemSelector)
    if (item !== null && isFocusVisibleElement(item)) {
      focusItem = item
    } else {
      focusItem = null
    }
    evaluate(false)
  }

  function handleFocusOut(event: FocusEvent): void {
    if (!attached || listElement === null) {
      return
    }
    const nextTarget = event.relatedTarget
    const staysInsideList =
      typeof Node !== "undefined" &&
      nextTarget instanceof Node &&
      listElement.contains(nextTarget)

    if (
      !staysInsideList ||
      resolveNavItem(nextTarget, listElement, itemSelector) === null
    ) {
      if (focusItem !== null) {
        focusItem = null
        evaluate(false)
      }
    }
  }

  function syncActiveItemGeometryOnScroll(): void {
    scrollRafId = null
    if (
      !attached ||
      listElement === null ||
      measureElement === null ||
      !state.visible
    ) {
      return
    }
    const targetItem = currentTargetItem
    if (
      targetItem !== null &&
      targetItem.isConnected &&
      listElement.contains(targetItem) &&
      targetItem.matches(itemSelector)
    ) {
      const rect = measureNavIndicatorRect(targetItem, measureElement)
      if (rect === null) {
        transitionToIdle()
        return
      }
      if (rectsEqual(state.rect, rect)) {
        return
      }
      applyDomAttributes(true, true)
      applyDomRect(rect)
      emitState(
        Object.freeze({
          visible: true,
          instant: true,
          rect,
          reason: state.reason,
        }),
      )
      if (attached && state.instant) {
        scheduleClearInstant()
      }
      return
    }
    evaluate(true, true)
  }

  function handleListScroll(): void {
    if (!attached || !state.visible || scrollRafId !== null) {
      return
    }
    if (typeof requestAnimationFrame === "function") {
      scrollRafId = requestAnimationFrame(syncActiveItemGeometryOnScroll)
      return
    }
    syncActiveItemGeometryOnScroll()
  }

  function attachMutationObserver(
    targetList: HTMLElement,
    filter: readonly string[],
  ): void {
    mutationObserver?.disconnect()
    mutationObserver = null
    mutationAttributeFilter = filter
    if (typeof MutationObserver !== "function") {
      return
    }
    const observer = new MutationObserver((records) => {
      if (!attached) {
        return
      }
      if (
        Array.isArray(records) &&
        records.length > 0 &&
        records.every(
          (record) =>
            record.type === "attributes" &&
            record.target === measureElement &&
            (record.attributeName === ATTR_VISIBLE ||
              record.attributeName === ATTR_INSTANT ||
              record.attributeName === "style"),
        )
      ) {
        return
      }
      evaluate(false)
    })
    observer.observe(targetList, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [...filter],
    })
    mutationObserver = observer
  }

  function seedFocusFromDocument(targetList: HTMLElement): void {
    if (typeof document === "undefined") {
      return
    }
    const activeEl = document.activeElement
    if (activeEl !== null && targetList.contains(activeEl)) {
      const focused = resolveNavItem(activeEl, targetList, itemSelector)
      if (focused !== null && isFocusVisibleElement(focused)) {
        focusItem = focused
      }
    }
  }

  function detachDom(): void {
    sessionGeneration += 1
    cancelPendingInstantClear()
    cancelPendingScrollSync()

    if (listElement !== null) {
      listElement.removeEventListener("pointerover", handlePointerOver)
      listElement.removeEventListener("pointerleave", handlePointerLeave)
      listElement.removeEventListener("pointercancel", clearPointerItem)
      listElement.removeEventListener("focusin", handleFocusIn)
      listElement.removeEventListener("focusout", handleFocusOut)
      if (hasScrollListener) {
        listElement.removeEventListener("scroll", handleListScroll)
      }
    }
    hasScrollListener = false

    resizeObserver?.disconnect()
    resizeObserver = null
    mutationObserver?.disconnect()
    mutationObserver = null
    mutationAttributeFilter = []

    observedItem = null
    currentTargetItem = null
    pointerItem = null
    focusItem = null

    if (measureElement !== null) {
      clearDomState(measureElement)
    }

    listElement = null
    measureElement = null
    attached = false
  }

  function attachDom(
    nextListElement: HTMLElement,
    nextMeasureElement: HTMLElement,
  ): void {
    const generation = ++sessionGeneration
    attached = true
    listElement = nextListElement
    measureElement = nextMeasureElement

    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(() => {
        if (!attached) {
          return
        }
        if (state.visible) {
          evaluate(true, true)
        } else if (activePolicy === "rest") {
          evaluate(true)
        }
      })
      observer.observe(nextListElement)
      if (nextMeasureElement !== nextListElement) {
        observer.observe(nextMeasureElement)
      }
      resizeObserver = observer
    }

    attachMutationObserver(
      nextListElement,
      deriveMutationAttributeFilter(itemSelector, activeSelector),
    )

    nextListElement.addEventListener("pointerover", handlePointerOver)
    nextListElement.addEventListener("pointerleave", handlePointerLeave)
    nextListElement.addEventListener("pointercancel", clearPointerItem)
    nextListElement.addEventListener("focusin", handleFocusIn)
    nextListElement.addEventListener("focusout", handleFocusOut)
    if (nextMeasureElement !== nextListElement) {
      nextListElement.addEventListener("scroll", handleListScroll, {
        passive: true,
      })
      hasScrollListener = true
    }

    seedFocusFromDocument(nextListElement)

    if (typeof document !== "undefined") {
      const fontsReady = document.fonts?.ready
      if (fontsReady && typeof fontsReady.then === "function") {
        void fontsReady.then(
          () => {
            if (attached && generation === sessionGeneration && state.visible) {
              evaluate(true, true)
            }
          },
          () => {
            // Ignore rejected font readiness promises in synthetic environments.
          },
        )
      }
    }
  }

  function sync(config: NavIndicatorSyncConfig): void {
    onIndicatorChange = config.onIndicatorChange

    const nextEnabled = config.enabled ?? true
    const nextListElement = nextEnabled ? config.listElement : null
    const nextItemSelector =
      config.itemSelector ?? DEFAULT_NAV_INDICATOR_ITEM_SELECTOR
    const nextActiveSelector =
      config.activeSelector ?? DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR
    const nextActivePolicy = config.activePolicy ?? "separate"
    const nextWriteCssVars = config.writeCssVars ?? true
    const nextSyncKey = config.syncKey
    const syncKeyChanged = hasSyncKey && !Object.is(lastSyncKey, nextSyncKey)
    hasSyncKey = true
    lastSyncKey = nextSyncKey

    if (nextListElement === null) {
      itemSelector = nextItemSelector
      activeSelector = nextActiveSelector
      activePolicy = nextActivePolicy
      shouldWriteCssVars = nextWriteCssVars
      if (attached) {
        detachDom()
      }
      const wasVisible = state.visible
      emitState(IDLE_NAV_INDICATOR_STATE, wasVisible)
      return
    }

    const nextMeasureElement = config.measureContainer ?? nextListElement

    if (!attached || listElement !== nextListElement) {
      if (attached) {
        detachDom()
      }
      itemSelector = nextItemSelector
      activeSelector = nextActiveSelector
      activePolicy = nextActivePolicy
      shouldWriteCssVars = nextWriteCssVars
      attachDom(nextListElement, nextMeasureElement)
      evaluate(true, false, true)
      return
    }

    const measureElementChanged = nextMeasureElement !== measureElement
    const itemSelectorChanged = nextItemSelector !== itemSelector
    const activeSelectorChanged = nextActiveSelector !== activeSelector
    const activePolicyChanged = nextActivePolicy !== activePolicy
    const writeCssVarsChanged = nextWriteCssVars !== shouldWriteCssVars

    if (
      !measureElementChanged &&
      !itemSelectorChanged &&
      !activeSelectorChanged &&
      !activePolicyChanged &&
      !writeCssVarsChanged &&
      !syncKeyChanged
    ) {
      return
    }

    const prevMeasureElement = measureElement
    if (
      prevMeasureElement !== null &&
      (measureElementChanged || !nextWriteCssVars)
    ) {
      clearDomState(prevMeasureElement)
    }

    itemSelector = nextItemSelector
    activeSelector = nextActiveSelector
    activePolicy = nextActivePolicy
    shouldWriteCssVars = nextWriteCssVars

    if (measureElementChanged && prevMeasureElement !== null) {
      if (resizeObserver !== null) {
        if (
          prevMeasureElement !== nextListElement &&
          prevMeasureElement !== observedItem
        ) {
          resizeObserver.unobserve(prevMeasureElement)
        }
        if (
          nextMeasureElement !== nextListElement &&
          nextMeasureElement !== observedItem
        ) {
          resizeObserver.observe(nextMeasureElement)
        }
      }
      const needsScrollListener = nextMeasureElement !== nextListElement
      if (hasScrollListener && !needsScrollListener) {
        cancelPendingScrollSync()
        nextListElement.removeEventListener("scroll", handleListScroll)
        hasScrollListener = false
      } else if (!hasScrollListener && needsScrollListener) {
        nextListElement.addEventListener("scroll", handleListScroll, {
          passive: true,
        })
        hasScrollListener = true
      }
      measureElement = nextMeasureElement
    }

    if (itemSelectorChanged || activeSelectorChanged) {
      const nextFilter = deriveMutationAttributeFilter(
        itemSelector,
        activeSelector,
      )
      if (!stringArraysEqual(mutationAttributeFilter, nextFilter)) {
        attachMutationObserver(nextListElement, nextFilter)
      }
      if (
        itemSelectorChanged &&
        (focusItem === null || !focusItem.matches(itemSelector))
      ) {
        focusItem = null
        seedFocusFromDocument(nextListElement)
      }
    }

    const selectorOrPolicyChanged =
      itemSelectorChanged || activeSelectorChanged || activePolicyChanged
    const mustWriteDom =
      measureElementChanged || (writeCssVarsChanged && shouldWriteCssVars)

    if (selectorOrPolicyChanged) {
      evaluate(true, !mustWriteDom, true)
      return
    }

    if (syncKeyChanged) {
      evaluate(mustWriteDom, false, measureElementChanged)
      return
    }

    if (!state.visible) {
      if (measureElementChanged && state.rect !== null) {
        emitState(IDLE_NAV_INDICATOR_STATE, false)
      }
      return
    }

    if (mustWriteDom) {
      evaluate(true)
    }
  }

  function remeasure(syncOptions?: NavIndicatorSyncOptions): void {
    if (!attached) {
      return
    }
    evaluate(syncOptions?.instant ?? false)
  }

  function hide(): void {
    if (!attached) {
      return
    }
    pointerItem = null
    focusItem = null
    transitionToIdle()
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  function getSnapshot(): NavIndicatorState {
    return state
  }

  /**
   * Detaches active listeners, observers, rAFs, and DOM state reversibly while
   * preserving `listeners` so React StrictMode / `<Activity>`
   * `dispose() -> sync()` remount cycles keep `useSyncExternalStore` wired.
   */
  function dispose(): void {
    detachDom()
    onIndicatorChange = undefined
    hasSyncKey = false
    lastSyncKey = undefined
    itemSelector = DEFAULT_NAV_INDICATOR_ITEM_SELECTOR
    activeSelector = DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR
    activePolicy = "separate"
    shouldWriteCssVars = true
    state = IDLE_NAV_INDICATOR_STATE
  }

  if (initialConfig !== undefined) {
    sync(initialConfig)
  }

  return {
    sync,
    remeasure,
    hide,
    subscribe,
    getSnapshot,
    getServerSnapshot,
    dispose,
  }
}
