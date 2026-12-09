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

export interface NavIndicatorControllerUpdateOptions {
  readonly measureContainer?: HTMLElement | null | undefined
  readonly writeCssVars?: boolean | undefined
}

export interface NavIndicatorController extends NavIndicatorStore {
  readonly sync: (options?: NavIndicatorSyncOptions) => void
  readonly update: (options: NavIndicatorControllerUpdateOptions) => void
  readonly hide: () => void
  readonly destroy: () => void
}

export interface NavIndicatorControllerOptions {
  readonly listElement: HTMLElement
  readonly measureContainer?: HTMLElement | null | undefined
  readonly itemSelector?: string | undefined
  readonly activeSelector?: string | undefined
  readonly activePolicy?: NavIndicatorActivePolicy | undefined
  readonly writeCssVars?: boolean | undefined
  readonly onIndicatorChange?: ((state: NavIndicatorState) => void) | undefined
}

export interface MeasurableRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

export interface MeasurableContainer {
  readonly getBoundingClientRect: () => MeasurableRect
  readonly clientLeft: number
  readonly clientTop: number
  readonly scrollLeft: number
  readonly scrollTop: number
  readonly offsetWidth?: number | undefined
  readonly offsetHeight?: number | undefined
}

export interface MeasurableItem {
  readonly getBoundingClientRect: () => MeasurableRect
}

export interface NavIndicatorCandidates<TItem = HTMLElement> {
  readonly pointerItem: TItem | null
  readonly focusItem: TItem | null
  readonly popupItem: TItem | null
  readonly activeItem: TItem | null
  readonly activePolicy: NavIndicatorActivePolicy
}

export interface NavIndicatorTarget<TItem = HTMLElement> {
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
      const quote = ch
      i += 1
      while (i < len) {
        const q = selector[i]
        if (q === "\\") {
          i += 2
          continue
        }
        i += 1
        if (q === quote) {
          break
        }
      }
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
          const quote = c
          i += 1
          while (i < len) {
            const q = selector[i]
            if (q === "\\") {
              i += 2
              continue
            }
            i += 1
            if (q === quote) {
              break
            }
          }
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

/**
 * Measures an item's subpixel bounding box relative to `container`'s
 * padding-box (`clientLeft`/`clientTop` subtracted, `scrollLeft`/`scrollTop`
 * added), normalized into `container`'s local CSS-pixel coordinate system
 * when an ancestor CSS transform scales the container. Returns `null` when
 * the item has zero width or height.
 */
export function measureNavIndicatorRect(
  item: MeasurableItem,
  container: MeasurableContainer,
): NavIndicatorRect | null {
  const itemRect = item.getBoundingClientRect()
  if (itemRect.width <= 0 || itemRect.height <= 0) {
    return null
  }
  const containerRect = container.getBoundingClientRect()
  const rawHorizontalFactor =
    container.offsetWidth !== undefined && container.offsetWidth > 0
      ? containerRect.width / container.offsetWidth
      : 1
  const rawVerticalFactor =
    container.offsetHeight !== undefined && container.offsetHeight > 0
      ? containerRect.height / container.offsetHeight
      : 1
  const horizontalFactor =
    Number.isFinite(rawHorizontalFactor) && rawHorizontalFactor > 0
      ? rawHorizontalFactor
      : 1
  const verticalFactor =
    Number.isFinite(rawVerticalFactor) && rawVerticalFactor > 0
      ? rawVerticalFactor
      : 1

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
export function resolveNavIndicatorTarget<TItem>(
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

function getServerSnapshot(): NavIndicatorState {
  return IDLE_NAV_INDICATOR_STATE
}

/**
 * Pure DOM measurement and state controller for a native CSS/DOM Nav Indicator.
 * Manages pointer/focus/popup/active priority resolution, CSS custom property
 * writes, first-appearance & resize `data-indicator-instant` double-rAF clearing,
 * `ResizeObserver`, cancelable `document.fonts.ready`, targeted `MutationObserver`,
 * and `useSyncExternalStore`-compatible subscriptions.
 */
export function createNavIndicatorController(
  options: NavIndicatorControllerOptions,
): NavIndicatorController {
  const {
    listElement,
    measureContainer,
    itemSelector = DEFAULT_NAV_INDICATOR_ITEM_SELECTOR,
    activeSelector = DEFAULT_NAV_INDICATOR_ACTIVE_SELECTOR,
    activePolicy = "separate",
    writeCssVars: initialWriteCssVars = true,
    onIndicatorChange,
  } = options

  let measureElement = measureContainer ?? listElement
  let shouldWriteCssVars = initialWriteCssVars
  const listeners = new Set<() => void>()

  let destroyed = false
  let pointerItem: HTMLElement | null = null
  let focusItem: HTMLElement | null = null
  let currentTargetItem: HTMLElement | null = null
  let observedItem: HTMLElement | null = null
  let state: NavIndicatorState = IDLE_NAV_INDICATOR_STATE

  const writtenCssVars = new Map<string, string>()
  let wroteDomState = false

  let raf1: number | null = null
  let raf2: number | null = null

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

  function emitState(nextState: NavIndicatorState): void {
    if (statesEqual(state, nextState)) {
      return
    }
    state = nextState
    onIndicatorChange?.(nextState)
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  function setCssVar(prop: string, value: string): void {
    if (writtenCssVars.get(prop) !== value) {
      measureElement.style.setProperty(prop, value)
      writtenCssVars.set(prop, value)
    }
  }

  function setBoolAttribute(attr: string, active: boolean): void {
    if (active) {
      if (!measureElement.hasAttribute(attr)) {
        measureElement.setAttribute(attr, "")
      }
      wroteDomState = true
    } else if (measureElement.hasAttribute(attr)) {
      measureElement.removeAttribute(attr)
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
    if (!shouldWriteCssVars) {
      return
    }
    setCssVar(CSS_VAR_X, `${rect.x}px`)
    setCssVar(CSS_VAR_Y, `${rect.y}px`)
    setCssVar(CSS_VAR_W, `${rect.width}px`)
    setCssVar(CSS_VAR_H, `${rect.height}px`)
    wroteDomState = true
  }

  function applyDomAttributes(visible: boolean, instant: boolean): void {
    if (!shouldWriteCssVars) {
      return
    }
    setBoolAttribute(ATTR_INSTANT, instant)
    setBoolAttribute(ATTR_VISIBLE, visible)
  }

  function clearInstantAfterPaint(): void {
    if (destroyed || !state.instant) {
      return
    }
    if (shouldWriteCssVars && measureElement.hasAttribute(ATTR_INSTANT)) {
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
    raf1 = requestAnimationFrame(() => {
      raf1 = null
      if (destroyed) {
        return
      }
      raf2 = requestAnimationFrame(() => {
        raf2 = null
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

  function transitionToIdle(): void {
    cancelPendingInstantClear()
    currentTargetItem = null
    syncObservedItem(null)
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

  function evaluate(forceInstant: boolean, onlyIfRectChanged = false): void {
    if (destroyed) {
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
      transitionToIdle()
      return
    }

    const rect = measureNavIndicatorRect(target.item, measureElement)
    if (rect === null) {
      transitionToIdle()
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
      applyDomAttributes(state.visible, true)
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
    if (shouldBeInstant) {
      scheduleClearInstant()
    }
  }

  function clearPointerItem(): void {
    if (pointerItem === null) {
      return
    }
    pointerItem = null
    evaluate(false)
  }

  function handlePointerOver(event: PointerEvent): void {
    if (event.pointerType === "touch") {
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
    const item = resolveNavItem(event.target, listElement, itemSelector)
    if (item !== null && isFocusVisibleElement(item)) {
      focusItem = item
    } else {
      focusItem = null
    }
    evaluate(false)
  }

  function handleFocusOut(event: FocusEvent): void {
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

  const resizeObserver =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          if (destroyed) {
            return
          }
          if (state.visible) {
            evaluate(true, true)
          } else if (activePolicy === "rest") {
            evaluate(true)
          }
        })
      : null

  if (resizeObserver !== null) {
    resizeObserver.observe(listElement)
    if (measureElement !== listElement) {
      resizeObserver.observe(measureElement)
    }
  }

  const mutationAttributeFilter = deriveMutationAttributeFilter(
    itemSelector,
    activeSelector,
  )

  const mutationObserver =
    typeof MutationObserver === "function"
      ? new MutationObserver((records) => {
          if (destroyed) {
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
      : null

  if (mutationObserver !== null) {
    mutationObserver.observe(listElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: mutationAttributeFilter,
    })
  }

  let scrollRafId: number | null = null

  function cancelPendingScrollSync(): void {
    if (scrollRafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(scrollRafId)
    }
    scrollRafId = null
  }

  function syncActiveItemGeometryOnScroll(): void {
    scrollRafId = null
    if (destroyed || !state.visible) {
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
      scheduleClearInstant()
      return
    }
    evaluate(true, true)
  }

  function handleListScroll(): void {
    if (destroyed || !state.visible || scrollRafId !== null) {
      return
    }
    if (typeof requestAnimationFrame === "function") {
      scrollRafId = requestAnimationFrame(syncActiveItemGeometryOnScroll)
      return
    }
    syncActiveItemGeometryOnScroll()
  }

  listElement.addEventListener("pointerover", handlePointerOver)
  listElement.addEventListener("pointerleave", handlePointerLeave)
  listElement.addEventListener("pointercancel", clearPointerItem)
  listElement.addEventListener("focusin", handleFocusIn)
  listElement.addEventListener("focusout", handleFocusOut)
  if (measureElement !== listElement) {
    listElement.addEventListener("scroll", handleListScroll, { passive: true })
  }

  if (typeof document !== "undefined") {
    const activeEl = document.activeElement
    if (activeEl !== null && listElement.contains(activeEl)) {
      const focused = resolveNavItem(activeEl, listElement, itemSelector)
      if (focused !== null && isFocusVisibleElement(focused)) {
        focusItem = focused
      }
    }

    const fontsReady = document.fonts?.ready
    if (fontsReady && typeof fontsReady.then === "function") {
      void fontsReady.then(
        () => {
          if (!destroyed && state.visible) {
            evaluate(true, true)
          }
        },
        () => {
          // Ignore rejected font readiness promises in synthetic environments.
        },
      )
    }
  }

  // Initial evaluation (e.g. activePolicy === "rest", already-open popup, or already focus-visible).
  evaluate(true)

  return {
    sync(syncOptions?: NavIndicatorSyncOptions): void {
      if (destroyed) {
        return
      }
      evaluate(syncOptions?.instant ?? false)
    },
    update(updateOptions: NavIndicatorControllerUpdateOptions): void {
      if (destroyed) {
        return
      }
      const nextMeasureElement =
        "measureContainer" in updateOptions
          ? (updateOptions.measureContainer ?? listElement)
          : measureElement
      const nextWriteCssVars =
        updateOptions.writeCssVars !== undefined
          ? updateOptions.writeCssVars
          : shouldWriteCssVars

      const measureElementChanged = nextMeasureElement !== measureElement
      const writeCssVarsChanged = nextWriteCssVars !== shouldWriteCssVars
      if (!measureElementChanged && !writeCssVarsChanged) {
        return
      }

      const prevMeasureElement = measureElement
      if (measureElementChanged || !nextWriteCssVars) {
        clearDomState(prevMeasureElement)
      }

      shouldWriteCssVars = nextWriteCssVars

      if (measureElementChanged) {
        if (resizeObserver !== null) {
          if (
            prevMeasureElement !== listElement &&
            prevMeasureElement !== observedItem
          ) {
            resizeObserver.unobserve(prevMeasureElement)
          }
          if (
            nextMeasureElement !== listElement &&
            nextMeasureElement !== observedItem
          ) {
            resizeObserver.observe(nextMeasureElement)
          }
        }
        const hadScrollListener = prevMeasureElement !== listElement
        const needsScrollListener = nextMeasureElement !== listElement
        if (hadScrollListener && !needsScrollListener) {
          cancelPendingScrollSync()
          listElement.removeEventListener("scroll", handleListScroll)
        } else if (!hadScrollListener && needsScrollListener) {
          listElement.addEventListener("scroll", handleListScroll, {
            passive: true,
          })
        }
        measureElement = nextMeasureElement
      }

      if (!state.visible) {
        if (measureElementChanged && state.rect !== null) {
          emitState(IDLE_NAV_INDICATOR_STATE)
        }
        return
      }

      if (measureElementChanged || shouldWriteCssVars) {
        evaluate(true)
      }
    },
    hide(): void {
      if (destroyed) {
        return
      }
      pointerItem = null
      focusItem = null
      transitionToIdle()
    },
    subscribe(listener: () => void): () => void {
      if (destroyed) {
        return () => {}
      }
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot(): NavIndicatorState {
      return state
    },
    getServerSnapshot,
    destroy(): void {
      if (destroyed) {
        return
      }
      destroyed = true
      cancelPendingInstantClear()
      cancelPendingScrollSync()

      listElement.removeEventListener("pointerover", handlePointerOver)
      listElement.removeEventListener("pointerleave", handlePointerLeave)
      listElement.removeEventListener("pointercancel", clearPointerItem)
      listElement.removeEventListener("focusin", handleFocusIn)
      listElement.removeEventListener("focusout", handleFocusOut)
      if (measureElement !== listElement) {
        listElement.removeEventListener("scroll", handleListScroll)
      }

      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
      observedItem = null
      currentTargetItem = null
      pointerItem = null
      focusItem = null

      clearDomState(measureElement)
      listeners.clear()
      state = IDLE_NAV_INDICATOR_STATE
    },
  }
}
