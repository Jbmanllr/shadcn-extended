const PINCH_ZOOM_SCALE_THRESHOLD = 1.01
const WIDTH_SHIFT_TOLERANCE_PX = 1
const DEFAULT_KEYBOARD_OPEN_INSET_THRESHOLD = 120
const DEFAULT_INNER_HEIGHT_REDUCTION_THRESHOLD = 150
const DEFAULT_ORIENTATION_SETTLE_MS = 300

export const DEFAULT_VIRTUAL_KEYBOARD_CSS_VAR = "--virtual-keyboard-inset"

const NON_TEXT_INPUT_TYPES: ReadonlySet<string> = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "hidden",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
])

export interface VisualViewportLike {
  readonly width?: number | undefined
  readonly height: number
  readonly offsetTop?: number | undefined
  readonly scale?: number | undefined
}

export interface ComputeKeyboardInsetOptions {
  /** Previous viewport width used to suppress measurements across width/orientation shifts. */
  readonly previousWidth?: number | undefined
  /** Current viewport width (`window.innerWidth` or `visualViewport.width`). */
  readonly currentWidth?: number | undefined
  /** Suppresses measurements while an `orientationchange` transition is settling. */
  readonly orientationChanging?: boolean | undefined
  /** Optional `navigator.virtualKeyboard.boundingRect.height` reading. */
  readonly virtualKeyboardHeight?: number | undefined
}

export interface VirtualKeyboardSnapshot {
  readonly keyboardOpen: boolean
}

export const SSR_VIRTUAL_KEYBOARD_SNAPSHOT: VirtualKeyboardSnapshot =
  Object.freeze({ keyboardOpen: false })

export interface VirtualKeyboardDomTarget {
  readonly style: {
    setProperty(name: string, value: string): void
    removeProperty(name: string): string
  }
  setAttribute(name: string, value: string): void
  removeAttribute(name: string): void
}

export interface VirtualKeyboardSyncConfig {
  readonly enabled: boolean
  readonly target: VirtualKeyboardDomTarget | null
  readonly cssVarName: string
  readonly writeCssVar: boolean
  readonly openThreshold?: number | undefined
  readonly innerHeightReductionThreshold?: number | undefined
}

export interface VirtualKeyboardControllerOptions {
  readonly window?: Window | null | undefined
  readonly orientationSettleMs?: number | undefined
}

export interface VirtualKeyboardController {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => boolean
  readonly getServerSnapshot: () => boolean
  readonly sync: (config: VirtualKeyboardSyncConfig) => void
  readonly dispose: () => void
}

interface VirtualKeyboardApiLike {
  readonly boundingRect?: { readonly height?: unknown } | undefined
  readonly addEventListener?:
    | ((
        type: string,
        listener: EventListener,
        options?: AddEventListenerOptions | boolean,
      ) => void)
    | undefined
  readonly removeEventListener?:
    ((type: string, listener: EventListener) => void) | undefined
}

interface EditableElementLike {
  readonly tagName?: unknown
  readonly type?: unknown
  readonly disabled?: unknown
  readonly readOnly?: unknown
  readonly isContentEditable?: unknown
  readonly parentElement?: unknown
  readonly getAttribute?: ((name: string) => string | null) | undefined
  readonly closest?: ((selector: string) => unknown) | undefined
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isEditableElementLike(value: unknown): value is EditableElementLike {
  return isObjectRecord(value)
}

function readAttributeLower(
  element: EditableElementLike,
  name: string,
): string | null {
  if (typeof element.getAttribute !== "function") {
    return null
  }
  const value: unknown = element.getAttribute(name)
  return typeof value === "string" ? value.toLowerCase() : null
}

function hasBooleanPropOrAttr(
  element: EditableElementLike,
  prop: "disabled" | "readOnly",
  attrName: string,
): boolean {
  if (element[prop] === true) {
    return true
  }
  if (typeof element.getAttribute === "function") {
    return element.getAttribute(attrName) !== null
  }
  return false
}

/**
 * Pure virtual-keyboard inset calculator in CSS pixels (`>= 0`).
 *
 * Returns `0` when pinch-zoomed (`scale > 1.01`), during `orientationchange`
 * settling, or across viewport width shifts so zoom and device rotation never
 * masquerade as an on-screen keyboard.
 */
export function computeKeyboardInset(
  innerHeight: number,
  visualViewport: VisualViewportLike | null | undefined,
  options?: ComputeKeyboardInsetOptions,
): number {
  if (options?.orientationChanging === true) {
    return 0
  }

  if (
    options?.previousWidth !== undefined &&
    options?.currentWidth !== undefined
  ) {
    if (
      !Number.isFinite(options.previousWidth) ||
      !Number.isFinite(options.currentWidth) ||
      Math.abs(options.currentWidth - options.previousWidth) >
        WIDTH_SHIFT_TOLERANCE_PX
    ) {
      return 0
    }
  }

  if (
    visualViewport != null &&
    (visualViewport.scale ?? 1) > PINCH_ZOOM_SCALE_THRESHOLD
  ) {
    return 0
  }

  let vvInset = 0
  if (
    visualViewport != null &&
    Number.isFinite(innerHeight) &&
    Number.isFinite(visualViewport.height)
  ) {
    const offsetTop = visualViewport.offsetTop ?? 0
    if (Number.isFinite(offsetTop)) {
      vvInset = Math.max(
        0,
        Math.round(innerHeight - visualViewport.height - offsetTop),
      )
    }
  }

  let vkInset = 0
  if (
    options?.virtualKeyboardHeight !== undefined &&
    Number.isFinite(options.virtualKeyboardHeight) &&
    options.virtualKeyboardHeight > 0
  ) {
    vkInset = Math.round(options.virtualKeyboardHeight)
  }

  return Math.max(vvInset, vkInset)
}

/**
 * Determines whether an `EventTarget` is a text-editable control capable of
 * invoking a mobile virtual keyboard (text-entry `<input>`, `<textarea>`, or
 * `contenteditable` element). Named distinctly from `ResponsiveActionSheet`'s
 * `isEditableElement` export.
 */
export function isVirtualKeyboardEditableTarget(
  target: EventTarget | null | undefined,
): boolean {
  if (!isEditableElementLike(target)) {
    return false
  }

  const tagName =
    typeof target.tagName === "string" ? target.tagName.toUpperCase() : ""

  if (tagName === "TEXTAREA") {
    return (
      !hasBooleanPropOrAttr(target, "disabled", "disabled") &&
      !hasBooleanPropOrAttr(target, "readOnly", "readonly")
    )
  }

  if (tagName === "INPUT") {
    if (
      hasBooleanPropOrAttr(target, "disabled", "disabled") ||
      hasBooleanPropOrAttr(target, "readOnly", "readonly")
    ) {
      return false
    }
    const rawType =
      typeof target.type === "string" && target.type.length > 0
        ? target.type.toLowerCase()
        : (readAttributeLower(target, "type") ?? "text")
    return !NON_TEXT_INPUT_TYPES.has(rawType)
  }

  let current: unknown = target
  let walkedParent = false
  while (isEditableElementLike(current)) {
    if (current.isContentEditable === true) {
      return true
    }
    const attr = readAttributeLower(current, "contenteditable")
    if (attr === "false") {
      return false
    }
    if (attr === "" || attr === "true" || attr === "plaintext-only") {
      return true
    }
    if (current.isContentEditable === false) {
      return false
    }
    if (current.parentElement !== undefined) {
      walkedParent = true
    }
    current = current.parentElement
  }

  if (!walkedParent && typeof target.closest === "function") {
    return (
      target.closest('[contenteditable]:not([contenteditable="false"])') !==
      null
    )
  }

  return false
}

function getVirtualKeyboardApi(win: Window): VirtualKeyboardApiLike | null {
  const nav: unknown = win.navigator
  if (!isObjectRecord(nav)) {
    return null
  }
  const vk: unknown = nav.virtualKeyboard
  if (!isObjectRecord(vk)) {
    return null
  }
  return vk as VirtualKeyboardApiLike
}

function readVirtualKeyboardHeight(vk: VirtualKeyboardApiLike | null): number {
  const height = vk?.boundingRect?.height
  return typeof height === "number" && Number.isFinite(height) && height > 0
    ? height
    : 0
}

function getServerKeyboardOpenSnapshot(): boolean {
  return SSR_VIRTUAL_KEYBOARD_SNAPSHOT.keyboardOpen
}

function clearTargetDomState(
  target: VirtualKeyboardDomTarget | null,
  cssVarName: string,
): void {
  if (target === null) {
    return
  }
  target.style.removeProperty(cssVarName)
  target.removeAttribute("data-keyboard-open")
}

function writeTargetDomState(
  target: VirtualKeyboardDomTarget | null,
  cssVarName: string,
  inset: number,
): void {
  if (target === null) {
    return
  }
  if (inset > 0) {
    target.style.setProperty(cssVarName, `${inset}px`)
    target.setAttribute("data-keyboard-open", "")
  } else {
    target.style.setProperty(cssVarName, "0px")
    target.removeAttribute("data-keyboard-open")
  }
}

/**
 * Pure external controller powering `useVirtualKeyboard`.
 *
 * Tracks `visualViewport`, `window` resize/orientationchange, and optional
 * `navigator.virtualKeyboard` geometry changes using passive listeners,
 * writes the configured CSS custom property and `data-keyboard-open` directly
 * to the DOM with zero React re-renders, and notifies discrete subscribers
 * strictly on `keyboardOpen` boolean transitions.
 */
export function createVirtualKeyboardController(
  options?: VirtualKeyboardControllerOptions,
): VirtualKeyboardController {
  const orientationSettleMs =
    options?.orientationSettleMs ?? DEFAULT_ORIENTATION_SETTLE_MS

  const listeners = new Set<() => void>()

  let attached = false
  let enabled = false
  let target: VirtualKeyboardDomTarget | null = null
  let cssVarName = DEFAULT_VIRTUAL_KEYBOARD_CSS_VAR
  let writeCssVar = true
  let openThreshold = DEFAULT_KEYBOARD_OPEN_INSET_THRESHOLD
  let innerHeightReductionThreshold = DEFAULT_INNER_HEIGHT_REDUCTION_THRESHOLD

  let keyboardOpen = false
  let lastInset = 0
  let lastWidth: number | null = null
  let baselineInnerHeight: number | null = null
  let orientationChanging = false
  let orientationTimer: ReturnType<typeof globalThis.setTimeout> | null = null

  let attachedWindow: Window | null = null
  let attachedVisualViewport: VisualViewport | null = null
  let attachedVirtualKeyboard: VirtualKeyboardApiLike | null = null

  function resolveWindow(): Window | null {
    if (options?.window !== undefined) {
      return options.window
    }
    return typeof window !== "undefined" ? window : null
  }

  function notifyListeners(): void {
    for (const listener of [...listeners]) {
      if (listeners.has(listener)) {
        listener()
      }
    }
  }

  function setKeyboardOpen(nextOpen: boolean): void {
    if (keyboardOpen === nextOpen) {
      return
    }
    keyboardOpen = nextOpen
    notifyListeners()
  }

  function clearOrientationTimer(): void {
    if (orientationTimer !== null) {
      globalThis.clearTimeout(orientationTimer)
      orientationTimer = null
    }
  }

  function applyMeasuredState(inset: number, nextOpen: boolean): void {
    lastInset = inset
    if (writeCssVar) {
      writeTargetDomState(target, cssVarName, inset)
    }
    setKeyboardOpen(nextOpen)
  }

  function measure(): void {
    const win = attachedWindow
    if (!attached || win === null) {
      return
    }

    if (orientationChanging) {
      applyMeasuredState(0, false)
      return
    }

    const vv = win.visualViewport ?? null
    const isPinchZoomed =
      vv !== null && (vv.scale ?? 1) > PINCH_ZOOM_SCALE_THRESHOLD

    if (isPinchZoomed) {
      // Bail out without corrupting baselineInnerHeight or lastWidth.
      applyMeasuredState(0, false)
      return
    }

    const currentInnerWidth = win.innerWidth
    const currentInnerHeight = win.innerHeight
    const vvWidth =
      vv !== null && typeof vv.width === "number" && Number.isFinite(vv.width)
        ? Math.round(vv.width)
        : undefined
    const effectiveWidth =
      vvWidth !== undefined &&
      lastWidth !== null &&
      Math.abs(vvWidth - lastWidth) > WIDTH_SHIFT_TOLERANCE_PX
        ? vvWidth
        : currentInnerWidth

    const widthShifted =
      lastWidth !== null &&
      Math.abs(effectiveWidth - lastWidth) > WIDTH_SHIFT_TOLERANCE_PX

    if (widthShifted) {
      lastWidth = currentInnerWidth
      baselineInnerHeight = currentInnerHeight
      applyMeasuredState(0, false)
      return
    }

    if (lastWidth === null) {
      lastWidth = currentInnerWidth
    }

    if (
      baselineInnerHeight === null ||
      currentInnerHeight > baselineInnerHeight
    ) {
      baselineInnerHeight = currentInnerHeight
    }

    const vkHeight = readVirtualKeyboardHeight(getVirtualKeyboardApi(win))
    const inset = computeKeyboardInset(currentInnerHeight, vv, {
      previousWidth: lastWidth,
      currentWidth: currentInnerWidth,
      orientationChanging: false,
      virtualKeyboardHeight: vkHeight,
    })

    const heightReduction = Math.max(
      0,
      baselineInnerHeight - currentInnerHeight,
    )
    const nextOpen =
      inset >= openThreshold ||
      vkHeight > 0 ||
      heightReduction >= innerHeightReductionThreshold

    applyMeasuredState(inset, nextOpen)
  }

  const handleViewportEvent: EventListener = () => {
    measure()
  }

  const handleOrientationChange: EventListener = () => {
    const win = attachedWindow
    if (!attached || win === null) {
      return
    }
    orientationChanging = true
    clearOrientationTimer()
    applyMeasuredState(0, false)

    orientationTimer = globalThis.setTimeout(() => {
      orientationTimer = null
      orientationChanging = false
      if (!attached || attachedWindow === null) {
        return
      }
      lastWidth = attachedWindow.innerWidth
      baselineInnerHeight = attachedWindow.innerHeight
      measure()
    }, orientationSettleMs)
  }

  function attach(): void {
    if (attached) {
      return
    }
    const win = resolveWindow()
    if (win === null || typeof win.addEventListener !== "function") {
      return
    }

    attached = true
    attachedWindow = win
    lastWidth = win.innerWidth
    baselineInnerHeight = win.innerHeight
    orientationChanging = false

    const passiveOptions: AddEventListenerOptions = { passive: true }
    win.addEventListener("resize", handleViewportEvent, passiveOptions)
    win.addEventListener(
      "orientationchange",
      handleOrientationChange,
      passiveOptions,
    )

    const vv = win.visualViewport ?? null
    if (vv !== null && typeof vv.addEventListener === "function") {
      attachedVisualViewport = vv
      vv.addEventListener("resize", handleViewportEvent, passiveOptions)
      vv.addEventListener("scroll", handleViewportEvent, passiveOptions)
    }

    const vk = getVirtualKeyboardApi(win)
    if (vk !== null && typeof vk.addEventListener === "function") {
      attachedVirtualKeyboard = vk
      vk.addEventListener("geometrychange", handleViewportEvent, passiveOptions)
    }

    measure()
  }

  function detach(): void {
    clearOrientationTimer()
    orientationChanging = false

    if (attachedVisualViewport !== null) {
      attachedVisualViewport.removeEventListener("resize", handleViewportEvent)
      attachedVisualViewport.removeEventListener("scroll", handleViewportEvent)
      attachedVisualViewport = null
    }

    if (attachedVirtualKeyboard !== null) {
      attachedVirtualKeyboard.removeEventListener?.(
        "geometrychange",
        handleViewportEvent,
      )
      attachedVirtualKeyboard = null
    }

    if (attachedWindow !== null) {
      attachedWindow.removeEventListener("resize", handleViewportEvent)
      attachedWindow.removeEventListener(
        "orientationchange",
        handleOrientationChange,
      )
      attachedWindow = null
    }

    attached = false
    lastWidth = null
    baselineInnerHeight = null
    lastInset = 0
  }

  return {
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    getSnapshot(): boolean {
      return keyboardOpen
    },

    getServerSnapshot: getServerKeyboardOpenSnapshot,

    sync(config: VirtualKeyboardSyncConfig): void {
      const nextOpenThreshold =
        config.openThreshold ?? DEFAULT_KEYBOARD_OPEN_INSET_THRESHOLD
      const nextHeightReductionThreshold =
        config.innerHeightReductionThreshold ??
        DEFAULT_INNER_HEIGHT_REDUCTION_THRESHOLD

      if (
        enabled === config.enabled &&
        target === config.target &&
        cssVarName === config.cssVarName &&
        writeCssVar === config.writeCssVar &&
        openThreshold === nextOpenThreshold &&
        innerHeightReductionThreshold === nextHeightReductionThreshold
      ) {
        return
      }

      const prevTarget = target
      const prevCssVarName = cssVarName
      const prevWriteCssVar = writeCssVar
      const prevEnabled = enabled

      enabled = config.enabled
      target = config.target
      cssVarName = config.cssVarName
      writeCssVar = config.writeCssVar
      openThreshold = nextOpenThreshold
      innerHeightReductionThreshold = nextHeightReductionThreshold

      if (
        prevWriteCssVar &&
        prevTarget !== null &&
        (!enabled ||
          !writeCssVar ||
          prevTarget !== target ||
          prevCssVarName !== cssVarName)
      ) {
        clearTargetDomState(prevTarget, prevCssVarName)
      }

      if (!enabled) {
        if (prevEnabled || attached) {
          detach()
        }
        setKeyboardOpen(false)
        return
      }

      if (!attached) {
        attach()
        return
      }

      if (writeCssVar && target !== null) {
        writeTargetDomState(target, cssVarName, lastInset)
      }
      measure()
    },

    /**
     * Detaches active listeners, clears timers and DOM state, and resets
     * internal flags reversibly without clearing React subscribers so
     * StrictMode / `<Activity>` `dispose() -> sync()` remount cycles stay wired.
     */
    dispose(): void {
      if (writeCssVar) {
        clearTargetDomState(target, cssVarName)
      }
      detach()
      target = null
      enabled = false
      keyboardOpen = false
    },
  }
}
