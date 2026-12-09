import type { ReactElement } from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { expect } from "vitest"
import { cdp, page, server, userEvent } from "vitest/browser"

/**
 * Returns `true` when the active Vitest Browser Mode instance runs on Chromium
 * and exposes the Chromium DevTools Protocol (`server.browser === "chromium"`).
 */
export function supportsCdp(): boolean {
  return server.browser === "chromium"
}

/**
 * Presses the platform/engine keyboard Tab navigation key so links and buttons
 * receive real `:focus-visible` keyboard focus across Chromium, Linux WebKit,
 * and macOS WebKit (where Safari/WebKit requires `Alt+Tab` to tab to links).
 */
export async function pressTab(
  options: { readonly shift?: boolean } = {},
): Promise<void> {
  if (server.browser === "webkit" && server.platform === "darwin") {
    await userEvent.keyboard(
      options.shift ? "{Shift>}{Alt>}{Tab}{/Alt}{/Shift}" : "{Alt>}{Tab}{/Alt}",
    )
    return
  }
  await userEvent.tab(options)
}

/**
 * Returns `true` when the active browser engine supports Layout Instability
 * (`layout-shift`) entries via `PerformanceObserver.supportedEntryTypes`.
 */
export function supportsLayoutShiftObserver(): boolean {
  return (
    typeof PerformanceObserver !== "undefined" &&
    Array.isArray(PerformanceObserver.supportedEntryTypes) &&
    PerformanceObserver.supportedEntryTypes.includes("layout-shift")
  )
}

/**
 * Waits for `ms` milliseconds using `setTimeout`.
 */
export function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

/**
 * Parses an element's computed CSS `transform` into its 2D `(x, y)` translation
 * offsets in pixels (`{ x: 0, y: 0 }` when `transform` is `"none"`).
 */
export function getTransformTranslate(element: Element): {
  readonly x: number
  readonly y: number
} {
  const raw = getComputedStyle(element).transform
  if (raw === "none") {
    return { x: 0, y: 0 }
  }
  const matrix = new DOMMatrixReadOnly(raw)
  return { x: matrix.e, y: matrix.f }
}

/**
 * Waits for `count` consecutive `requestAnimationFrame` ticks.
 */
export function nextFrames(count = 3): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count
    const step = () => {
      remaining -= 1
      if (remaining <= 0) {
        resolve()
      } else {
        requestAnimationFrame(step)
      }
    }
    requestAnimationFrame(step)
  })
}

/**
 * Resets all Chromium DevTools Protocol touch, device-metrics, and media
 * emulation overrides back to desktop defaults (safe no-op on non-CDP engines).
 */
export async function resetEmulation(): Promise<void> {
  if (!supportsCdp()) {
    return
  }
  const session = cdp()
  await session.send("Emulation.setEmitTouchEventsForMouse", { enabled: false })
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: false })
  await session.send("Emulation.setSafeAreaInsetsOverride", {
    insets: { top: 0, left: 0, bottom: 0, right: 0 },
  })
  await session.send("Emulation.clearDeviceMetricsOverride")
  await session.send("Emulation.setEmulatedMedia", { features: [] })
}

export interface SafeAreaInsetsOverride {
  readonly top?: number
  readonly left?: number
  readonly bottom?: number
  readonly right?: number
}

/**
 * Emulates CSS `env(safe-area-inset-*)` values on Chromium via CDP. Returns
 * `false` on non-CDP engines (such as WebKit).
 */
export async function emulateSafeAreaInsets(
  insets: SafeAreaInsetsOverride,
): Promise<boolean> {
  if (!supportsCdp()) {
    return false
  }
  await cdp().send("Emulation.setSafeAreaInsetsOverride", {
    insets: {
      top: insets.top ?? 0,
      left: insets.left ?? 0,
      bottom: insets.bottom ?? 0,
      right: insets.right ?? 0,
    },
  })
  await nextFrames(2)
  return true
}

/**
 * Emulates `prefers-reduced-motion` on Chromium via CDP. Returns `false` on
 * non-CDP engines (such as WebKit) so callers can skip CDP-only assertions.
 */
export async function emulateReducedMotion(
  value: "reduce" | "no-preference" = "reduce",
): Promise<boolean> {
  if (!supportsCdp()) {
    return false
  }
  const session = cdp()
  await session.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value }],
  })
  await nextFrames(2)
  return true
}

export interface EmulateCoarseTouchOptions {
  /** Also call `page.viewport(width, height)` before applying CDP metrics. Defaults to `true`. */
  readonly setViewport?: boolean
  /** Number of animation frames to wait after enabling emulation. Defaults to `2`. */
  readonly settleFrames?: number
}

/**
 * Emulates a mobile coarse-pointer touch device via CDP metrics + touch emulation.
 * Resizes the viewport on all engines and returns `true` when CDP touch/media
 * emulation was applied (`false` on non-Chromium engines).
 */
export async function emulateCoarseTouch(
  width = 390,
  height = 844,
  options: EmulateCoarseTouchOptions = {},
): Promise<boolean> {
  const { setViewport = true, settleFrames = 2 } = options
  if (setViewport) {
    await page.viewport(width, height)
  }
  if (!supportsCdp()) {
    if (settleFrames > 0) {
      await nextFrames(settleFrames)
    }
    return false
  }
  const session = cdp()
  await session.send("Emulation.setEmitTouchEventsForMouse", { enabled: false })
  await session.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await session.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  })
  if (settleFrames > 0) {
    await nextFrames(settleFrames)
  }
  return true
}

/**
 * Resets emulation to a fine-pointer desktop viewport.
 */
export async function emulateFineDesktop(
  width = 1280,
  height = 800,
): Promise<void> {
  await resetEmulation()
  await page.viewport(width, height)
  await nextFrames(2)
}

function getFrameViewportOffset(): { readonly x: number; readonly y: number } {
  const frameRect = window.frameElement?.getBoundingClientRect()
  return {
    x: frameRect?.left ?? 0,
    y: frameRect?.top ?? 0,
  }
}

/**
 * Dispatches a single CDP `touchStart` + `touchEnd` tap at viewport coordinates.
 */
export async function dispatchTouchTapAt(x: number, y: number): Promise<void> {
  if (!supportsCdp()) {
    return
  }
  const session = cdp()
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: Math.round(x), y: Math.round(y), id: 1 }],
  })
  await nextFrames(1)
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
}

export interface DispatchTouchTapOptions {
  /** Enable CDP touch emulation before tapping. Defaults to `true`. */
  readonly enableTouch?: boolean
  /** Override mobile 390x844 device metrics before tapping. Defaults to `false`. */
  readonly mobileMetrics?: boolean
  /** Extra animation frames to wait after `touchEnd`. Defaults to `0`. */
  readonly settleFrames?: number
}

/**
 * Dispatches a CDP touch tap on the center of `element`.
 */
export async function dispatchTouchTap(
  element: Element,
  options: DispatchTouchTapOptions = {},
): Promise<void> {
  if (!supportsCdp()) {
    return
  }
  const {
    enableTouch = true,
    mobileMetrics = false,
    settleFrames = 0,
  } = options
  const session = cdp()
  if (mobileMetrics) {
    await session.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })
    await nextFrames(1)
  }
  if (enableTouch) {
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })
  }
  const rect = element.getBoundingClientRect()
  const frameOffset = getFrameViewportOffset()
  const x = Math.round(frameOffset.x + rect.left + rect.width / 2)
  const y = Math.round(frameOffset.y + rect.top + rect.height / 2)
  await dispatchTouchTapAt(x, y)
  if (settleFrames > 0) {
    await nextFrames(settleFrames)
  }
}

export interface DispatchTouchDragFromPointOptions {
  /** Number of intermediate `touchMove` steps. Defaults to `8`. */
  readonly steps?: number
  /** Enable CDP touch emulation before dispatching touch events. Defaults to `false`. */
  readonly enableTouch?: boolean
  /** Extra animation frames to wait after `touchEnd`. Defaults to `3`. */
  readonly settleFrames?: number
  /** Optional callback invoked halfway through the drag (`step === Math.floor(steps / 2)`). */
  readonly onMidDrag?: () => void
}

/**
 * Dispatches a multi-step CDP touch drag starting at viewport coordinates
 * `(startX, startY)` by `(dx, dy)` (no-op on non-CDP engines).
 */
export async function dispatchTouchDragFromPoint(
  startX: number,
  startY: number,
  dx: number,
  dy: number,
  options: DispatchTouchDragFromPointOptions = {},
): Promise<void> {
  if (!supportsCdp()) {
    return
  }
  const {
    steps = 8,
    enableTouch = false,
    settleFrames = 3,
    onMidDrag,
  } = options
  const frameOffset = getFrameViewportOffset()
  const originX = Math.round(frameOffset.x + startX)
  const originY = Math.round(frameOffset.y + startY)

  const session = cdp()
  if (enableTouch) {
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })
  }
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: originX, y: originY, id: 1 }],
  })

  const midStep = Math.floor(steps / 2)
  for (let i = 1; i <= steps; i += 1) {
    const x = Math.round(originX + (dx * i) / steps)
    const y = Math.round(originY + (dy * i) / steps)
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y, id: 1 }],
    })
    await nextFrames(1)
    if (i === midStep) {
      onMidDrag?.()
    }
  }

  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
  if (settleFrames > 0) {
    await nextFrames(settleFrames)
  }
}

export interface DispatchTouchDragOptions extends DispatchTouchDragFromPointOptions {
  /** Clamp the starting Y offset from the top of the element (e.g. `32` for top-edge drag handles). */
  readonly maxStartYOffset?: number
}

/**
 * Dispatches a multi-step CDP touch drag starting inside `element` by `(dx, dy)`.
 */
export async function dispatchTouchDrag(
  element: Element,
  dx: number,
  dy: number,
  options: DispatchTouchDragOptions = {},
): Promise<void> {
  if (!supportsCdp()) {
    return
  }
  const { maxStartYOffset, ...dragOptions } = options
  const rect = element.getBoundingClientRect()
  const startX = rect.left + rect.width / 2
  const startY =
    rect.top +
    (maxStartYOffset !== undefined
      ? Math.min(rect.height / 2, maxStartYOffset)
      : rect.height / 2)

  await dispatchTouchDragFromPoint(startX, startY, dx, dy, dragOptions)
}

export interface DispatchPointerDragFromPointOptions {
  /** Number of intermediate `mouseMoved` steps. Defaults to `10`. */
  readonly steps?: number
  /** Extra animation frames to wait after `mouseReleased`. Defaults to `4`. */
  readonly settleFrames?: number
  /** Optional callback invoked halfway through the drag (`step === Math.floor(steps / 2)`). */
  readonly onMidDrag?: () => void
}

/**
 * Dispatches a multi-step CDP mouse drag starting at viewport coordinates
 * `(startX, startY)` by `(dx, dy)` (no-op on non-CDP engines).
 */
export async function dispatchPointerDragFromPoint(
  startX: number,
  startY: number,
  dx: number,
  dy: number,
  options: DispatchPointerDragFromPointOptions = {},
): Promise<void> {
  if (!supportsCdp()) {
    return
  }
  const { steps = 10, settleFrames = 4, onMidDrag } = options
  const frameOffset = getFrameViewportOffset()
  const originX = Math.round(frameOffset.x + startX)
  const originY = Math.round(frameOffset.y + startY)

  const session = cdp()
  await session.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: originX,
    y: originY,
    button: "left",
    buttons: 1,
    clickCount: 1,
  })

  const midStep = Math.floor(steps / 2)
  for (let i = 1; i <= steps; i += 1) {
    const x = Math.round(originX + (dx * i) / steps)
    const y = Math.round(originY + (dy * i) / steps)
    await session.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x,
      y,
      button: "left",
      buttons: 1,
    })
    await nextFrames(1)
    if (i === midStep) {
      onMidDrag?.()
    }
  }

  await session.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: Math.round(originX + dx),
    y: Math.round(originY + dy),
    button: "left",
    buttons: 0,
    clickCount: 1,
  })
  if (settleFrames > 0) {
    await nextFrames(settleFrames)
  }
}

/**
 * Waits for a bottom-edge `[data-slot="drawer-popup"]` to finish its opening or
 * snap-point transition and settle within `tolerancePx` of `expectedTop`, then
 * waits one animation frame so descendant `getBoundingClientRect()` reads are stable.
 */
export async function waitForDrawerSnapSettled(
  popup: HTMLElement,
  expectedTop: number,
  tolerancePx = 4,
): Promise<void> {
  await expect
    .poll(
      () =>
        popup.isConnected &&
        !popup.hasAttribute("data-starting-style") &&
        !popup.hasAttribute("data-ending-style") &&
        Math.abs(popup.getBoundingClientRect().top - expectedTop) <=
          tolerancePx,
    )
    .toBe(true)
  await nextFrames(1)
}

export interface DispatchVerticalSwipeDismissOptions {
  /** Enable CDP touch emulation before dispatching touch events. Defaults to `false`. */
  readonly enableTouch?: boolean
  /** Clamp the starting Y offset from the top of `element`. Defaults to `48`. */
  readonly maxStartYOffset?: number
}

/**
 * Waits for an enclosing `[data-slot="drawer-popup"]` (if any) to finish its
 * opening transition, then dispatches a vertical CDP swipe-down gesture whose
 * travel exceeds Base UI's 50% popup-height dismiss threshold even on slow CI
 * runners where frame velocity is low.
 */
export async function dispatchVerticalSwipeDismiss(
  element: HTMLElement,
  options: DispatchVerticalSwipeDismissOptions = {},
): Promise<void> {
  if (!supportsCdp()) {
    return
  }
  const { enableTouch = false, maxStartYOffset = 48 } = options
  const popup = element.closest<HTMLElement>('[data-slot="drawer-popup"]')
  if (popup) {
    await expect
      .poll(() => {
        if (
          !popup.isConnected ||
          popup.hasAttribute("data-starting-style") ||
          popup.hasAttribute("data-ending-style")
        ) {
          return false
        }
        const translate = getTransformTranslate(popup)
        return Math.abs(translate.x) < 1 && Math.abs(translate.y) < 1
      })
      .toBe(true)
    await nextFrames(1)
  }

  const rect = element.getBoundingClientRect()
  const popupHeight = popup ? popup.offsetHeight : rect.height
  const startX = rect.left + rect.width / 2
  const startY = rect.top + Math.min(maxStartYOffset, rect.height / 2)
  const distance = Math.max(260, Math.round(popupHeight * 0.65))

  await dispatchTouchDragFromPoint(startX, startY, 0, distance, {
    steps: 6,
    enableTouch,
    settleFrames: 0,
  })
}

/**
 * Checks that neither `document.body` nor `document.documentElement` has
 * scroll-locking `overflow: hidden`.
 */
export function isScrollUnlocked(): boolean {
  const bodyOverflow = getComputedStyle(document.body).overflow
  const htmlOverflow = getComputedStyle(document.documentElement).overflow
  return bodyOverflow !== "hidden" && htmlOverflow !== "hidden"
}

export async function waitForSettledOpacity(
  selectorOrElement: string | Element,
): Promise<void> {
  await expect
    .poll(() => {
      const el =
        typeof selectorOrElement === "string"
          ? document.querySelector<HTMLElement>(selectorOrElement)
          : selectorOrElement
      return el ? getComputedStyle(el).opacity : null
    })
    .toBe("1")
}

export async function waitForNoEndingOverlays(): Promise<void> {
  await expect
    .poll(() => document.querySelector("[data-ending-style]"))
    .toBeNull()
}

function establishesFixedContainingBlock(style: CSSStyleDeclaration): boolean {
  if (
    style.transform !== "none" ||
    style.perspective !== "none" ||
    style.filter !== "none" ||
    (style.backdropFilter !== "" && style.backdropFilter !== "none")
  ) {
    return true
  }
  const { contain, willChange } = style
  if (
    contain.includes("paint") ||
    contain.includes("layout") ||
    contain.includes("strict") ||
    contain.includes("content")
  ) {
    return true
  }
  return (
    willChange.includes("transform") ||
    willChange.includes("perspective") ||
    willChange.includes("filter") ||
    willChange.includes("backdrop-filter")
  )
}

function getClippingRect(ancestor: HTMLElement): {
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
} {
  if (ancestor === document.documentElement) {
    return {
      left: 0,
      top: 0,
      right: ancestor.clientWidth,
      bottom: ancestor.clientHeight,
    }
  }
  const rect = ancestor.getBoundingClientRect()
  const style = getComputedStyle(ancestor)
  const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0
  const borderTop = Number.parseFloat(style.borderTopWidth) || 0
  const borderRight = Number.parseFloat(style.borderRightWidth) || 0
  const borderBottom = Number.parseFloat(style.borderBottomWidth) || 0
  const rawScrollbarX =
    ancestor.offsetWidth -
    ancestor.clientWidth -
    Math.round(borderLeft + borderRight)
  const rawScrollbarY =
    ancestor.offsetHeight -
    ancestor.clientHeight -
    Math.round(borderTop + borderBottom)
  const scrollbarX = rawScrollbarX > 1 ? rawScrollbarX : 0
  const scrollbarY = rawScrollbarY > 1 ? rawScrollbarY : 0
  const isRtl = style.direction === "rtl"

  return {
    left: rect.left + borderLeft + (isRtl ? scrollbarX : 0),
    right: rect.right - borderRight - (isRtl ? 0 : scrollbarX),
    top: rect.top + borderTop,
    bottom: rect.bottom - borderBottom - scrollbarY,
  }
}

function nextPositionRequirement(
  node: HTMLElement,
  current: "none" | "positioned" | "fixed-cb",
): "none" | "positioned" | "fixed-cb" {
  const pos = getComputedStyle(node).position
  if (pos === "fixed") {
    return "fixed-cb"
  }
  if (pos === "absolute" && current === "none") {
    return "positioned"
  }
  return current
}

/**
 * Walks all ancestors up to `document.documentElement` (respecting `fixed` and
 * `absolute` containing-block boundaries), collects every ancestor clipping on
 * X (`overflowX !== "visible"`) and/or Y (`overflowY !== "visible"`), requires
 * at least one clipping/scrolling ancestor, and asserts at least
 * `minClearancePx` on each clipped axis against every applicable ancestor's
 * padding/client clipping rect so focus rings (such as `ring-3`) are never
 * clipped by an inner `overflow: hidden|clip` or outer scroller.
 */
export function expectFocusRingUnclipped(
  element: HTMLElement,
  minClearancePx = 3,
): void {
  const rootStyle = getComputedStyle(document.documentElement)
  let waitingFor = nextPositionRequirement(element, "none")

  const clippingAncestors: Array<{
    readonly el: HTMLElement
    readonly clipsX: boolean
    readonly clipsY: boolean
  }> = []

  let current: HTMLElement | null = element.parentElement
  while (current !== null) {
    const style = getComputedStyle(current)
    if (waitingFor === "fixed-cb") {
      if (!establishesFixedContainingBlock(style)) {
        current = current.parentElement
        continue
      }
      waitingFor = "none"
    } else if (waitingFor === "positioned") {
      if (
        style.position === "static" &&
        !establishesFixedContainingBlock(style)
      ) {
        current = current.parentElement
        continue
      }
      waitingFor = "none"
    }

    const isBodyPropagatingToViewport =
      current === document.body &&
      rootStyle.overflowX === "visible" &&
      rootStyle.overflowY === "visible"

    if (!isBodyPropagatingToViewport) {
      const clipsX = style.overflowX !== "visible"
      const clipsY = style.overflowY !== "visible"
      if (clipsX || clipsY) {
        clippingAncestors.push({ el: current, clipsX, clipsY })
      }
    }

    waitingFor = nextPositionRequirement(current, waitingFor)
    current = current.parentElement
  }

  const escapedToViewport = waitingFor === "fixed-cb"

  if (!escapedToViewport) {
    expect(
      clippingAncestors.length,
      'Expected at least one scrollable or clipping ancestor with overflow !== "visible"',
    ).toBeGreaterThan(0)
  }

  const elRect = element.getBoundingClientRect()
  for (const { el: ancestor, clipsX, clipsY } of clippingAncestors) {
    const clipRect = getClippingRect(ancestor)
    if (clipsX) {
      expect(elRect.left - clipRect.left).toBeGreaterThanOrEqual(minClearancePx)
      expect(clipRect.right - elRect.right).toBeGreaterThanOrEqual(
        minClearancePx,
      )
    }
    if (clipsY) {
      expect(elRect.top - clipRect.top).toBeGreaterThanOrEqual(minClearancePx)
      expect(clipRect.bottom - elRect.bottom).toBeGreaterThanOrEqual(
        minClearancePx,
      )
    }
  }
  if (escapedToViewport) {
    expect(elRect.left).toBeGreaterThanOrEqual(minClearancePx)
    expect(window.innerWidth - elRect.right).toBeGreaterThanOrEqual(
      minClearancePx,
    )
    expect(elRect.top).toBeGreaterThanOrEqual(minClearancePx)
    expect(window.innerHeight - elRect.bottom).toBeGreaterThanOrEqual(
      minClearancePx,
    )
  }
}

function parseAlphaToken(rawToken: string): number {
  const token = rawToken.trim().toLowerCase()
  if (token === "none") {
    return 0
  }
  if (token.endsWith("%")) {
    const parsed = Number.parseFloat(token.slice(0, -1))
    return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed / 100)) : 1
  }
  const parsed = Number.parseFloat(token)
  return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : 1
}

/**
 * Extracts the normalized `[0, 1]` alpha channel from a computed CSS color
 * string, handling `"transparent"`, legacy comma-separated `rgba`/`hsla`,
 * CSS Color 4 slash-alpha (`rgb(... / a)`, `oklch(... / a)`, `color(... / a)`),
 * percentage alpha, and `#rgba`/`#rrggbbaa` hex forms.
 */
export function parseComputedColorAlpha(color: string): number {
  const trimmed = color.trim().toLowerCase()
  if (trimmed === "" || trimmed === "transparent") {
    return 0
  }

  if (trimmed.startsWith("#")) {
    const hex = trimmed.slice(1)
    if (hex.length === 4) {
      const parsed = Number.parseInt(hex[3] + hex[3], 16)
      return Number.isFinite(parsed) ? parsed / 255 : 1
    }
    if (hex.length === 8) {
      const parsed = Number.parseInt(hex.slice(6, 8), 16)
      return Number.isFinite(parsed) ? parsed / 255 : 1
    }
    return 1
  }

  const fnMatch = /^[a-z0-9-]+\((.+)\)$/.exec(trimmed)
  if (fnMatch === null) {
    return 1
  }
  const args = fnMatch[1] ?? ""

  const slashIndex = args.lastIndexOf("/")
  if (slashIndex !== -1) {
    return parseAlphaToken(args.slice(slashIndex + 1))
  }

  const commaParts = args.split(",")
  if (commaParts.length === 4) {
    return parseAlphaToken(commaParts[3] ?? "")
  }

  return 1
}

/**
 * Asserts that a checkbox/selection indicator element renders a visible
 * non-transparent fill when `expectedChecked` is `true`, or a transparent
 * background (`alpha === 0`) when `false`.
 */
export function expectVisuallyChecked(
  indicatorEl: HTMLElement,
  expectedChecked: boolean,
): void {
  const { backgroundColor } = getComputedStyle(indicatorEl)
  const isTransparent = parseComputedColorAlpha(backgroundColor) === 0

  if (expectedChecked) {
    expect(
      isTransparent,
      `Expected visually checked fill, got transparent backgroundColor="${backgroundColor}"`,
    ).toBe(false)
  } else {
    expect(
      isTransparent,
      `Expected transparent unchecked background, got backgroundColor="${backgroundColor}"`,
    ).toBe(true)
  }
}

/**
 * Asserts that a vertical `<Separator>` renders with `align-self: center`,
 * visible height (`>= 8px`), and vertical center alignment within `tolerancePx`
 * of its parent flex container.
 */
export function expectCenteredVerticalSeparator(
  separatorEl: HTMLElement,
  tolerancePx = 1.5,
): void {
  expect(getComputedStyle(separatorEl).alignSelf).toBe("center")

  const separatorRect = separatorEl.getBoundingClientRect()
  expect(separatorRect.height).toBeGreaterThanOrEqual(8)

  let parentFlex: HTMLElement | null = separatorEl.parentElement
  while (parentFlex !== null) {
    const { display } = getComputedStyle(parentFlex)
    if (display === "flex" || display === "inline-flex") {
      break
    }
    parentFlex = parentFlex.parentElement
  }

  expect(
    parentFlex,
    "Expected vertical separator to sit inside a flex container",
  ).not.toBeNull()
  if (parentFlex === null) {
    return
  }

  const parentRect = parentFlex.getBoundingClientRect()
  const parentCenterY = parentRect.top + parentRect.height / 2
  const separatorCenterY = separatorRect.top + separatorRect.height / 2

  expect(Math.abs(separatorCenterY - parentCenterY)).toBeLessThanOrEqual(
    tolerancePx,
  )
}

/**
 * Parses a CSS pixel string (e.g. `"42.5px"`) into a numeric value.
 */
export function parsePx(value: string): number {
  return Number.parseFloat(value)
}

/**
 * Programmatically scrolls a scrollable element, dispatches a `scroll` event,
 * and waits for `frames` animation frames to settle.
 */
export async function scrollElementTo(
  el: HTMLElement,
  top: number,
  frames = 3,
): Promise<void> {
  el.scrollTop = top
  el.dispatchEvent(new Event("scroll"))
  await nextFrames(frames)
}

/**
 * Programmatically scrolls `window` instantaneously and waits for `frames`
 * animation frames to settle.
 */
export async function scrollWindowTo(top: number, frames = 3): Promise<void> {
  window.scrollTo({ top, behavior: "instant" })
  await nextFrames(frames)
}

export interface WithHydratedRootContext {
  readonly container: HTMLDivElement
  readonly root: Root
  readonly ssrHtml: string
}

export interface WithHydratedRootOptions {
  /** Number of animation frames to wait after calling `hydrateRoot`. Defaults to `3`. */
  readonly settleFrames?: number
  /** Optional callback invoked after SSR markup is appended to `document.body` and before `hydrateRoot` runs. */
  readonly beforeHydrate?: (ctx: {
    readonly container: HTMLDivElement
    readonly ssrHtml: string
  }) => void | Promise<void>
}

/**
 * Renders an element via `renderToString`, appends a temporary `<div>` host to
 * `document.body`, hydrates it with `hydrateRoot`, runs `callback`, and always
 * unmounts the React root and removes the host container in `finally`.
 */
export async function withHydratedRoot<T>(
  elementOrFactory: ReactElement | (() => ReactElement),
  callback: (ctx: WithHydratedRootContext) => T | Promise<T>,
  options: WithHydratedRootOptions = {},
): Promise<T> {
  const { settleFrames = 3, beforeHydrate } = options
  const createElement =
    typeof elementOrFactory === "function"
      ? elementOrFactory
      : () => elementOrFactory
  const container = document.createElement("div")
  let root: Root | null = null
  try {
    const ssrHtml = renderToString(createElement())
    container.innerHTML = ssrHtml
    document.body.appendChild(container)
    if (beforeHydrate) {
      await beforeHydrate({ container, ssrHtml })
    }
    root = hydrateRoot(container, createElement())
    if (settleFrames > 0) {
      await nextFrames(settleFrames)
    }
    return await callback({ container, root, ssrHtml })
  } finally {
    root?.unmount()
    container.remove()
  }
}
