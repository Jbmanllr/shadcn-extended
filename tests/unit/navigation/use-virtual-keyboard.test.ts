import { createElement, useRef } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  computeKeyboardInset,
  isVirtualKeyboardEditableTarget,
  useVirtualKeyboard,
  type UseVirtualKeyboardOptions,
  type VisualViewportLike,
} from "@/hooks/use-virtual-keyboard"
import {
  createVirtualKeyboardController,
  DEFAULT_VIRTUAL_KEYBOARD_CSS_VAR,
} from "@/lib/virtual-keyboard"

describe("computeKeyboardInset", () => {
  it("calculates rounded inset from innerHeight, visualViewport height, and offsetTop", () => {
    const vv: VisualViewportLike = { height: 544, offsetTop: 0, scale: 1 }
    expect(computeKeyboardInset(844, vv)).toBe(300)
    expect(
      computeKeyboardInset(844, { height: 500, offsetTop: 44, scale: 1.01 }),
    ).toBe(300)
    expect(
      computeKeyboardInset(844, { height: 543.4, offsetTop: 0.2, scale: 1 }),
    ).toBe(300)
    expect(
      computeKeyboardInset(844, { height: 900, offsetTop: 0, scale: 1 }),
    ).toBe(0)
    expect(computeKeyboardInset(844, null)).toBe(0)
    expect(computeKeyboardInset(844, undefined)).toBe(0)
  })

  it("returns 0 when pinch-zoomed (scale > 1.01)", () => {
    expect(
      computeKeyboardInset(844, { height: 422, offsetTop: 0, scale: 2 }),
    ).toBe(0)
    expect(
      computeKeyboardInset(844, { height: 544, offsetTop: 0, scale: 1.02 }),
    ).toBe(0)
    expect(
      computeKeyboardInset(
        844,
        { height: 544, offsetTop: 0, scale: 1.5 },
        { virtualKeyboardHeight: 280 },
      ),
    ).toBe(0)
  })

  it("returns 0 during orientation change or viewport width shift", () => {
    expect(
      computeKeyboardInset(
        844,
        { height: 544, offsetTop: 0, scale: 1 },
        { orientationChanging: true },
      ),
    ).toBe(0)
    expect(
      computeKeyboardInset(
        844,
        { height: 544, offsetTop: 0, scale: 1 },
        { previousWidth: 390, currentWidth: 844 },
      ),
    ).toBe(0)
    expect(
      computeKeyboardInset(
        844,
        { height: 544, offsetTop: 0, scale: 1 },
        { previousWidth: 390, currentWidth: 390 },
      ),
    ).toBe(300)
    expect(
      computeKeyboardInset(
        844,
        { height: 544, offsetTop: 0, scale: 1 },
        { previousWidth: 390, currentWidth: 391 },
      ),
    ).toBe(300)
  })

  it("incorporates navigator.virtualKeyboard height fallback when unzoomed and stable", () => {
    expect(
      computeKeyboardInset(
        844,
        { height: 844, offsetTop: 0, scale: 1 },
        { virtualKeyboardHeight: 280 },
      ),
    ).toBe(280)
    expect(
      computeKeyboardInset(844, null, { virtualKeyboardHeight: 260.4 }),
    ).toBe(260)
  })
})

describe("isVirtualKeyboardEditableTarget", () => {
  it("recognizes text inputs, textareas, and contenteditable elements while excluding non-text or non-editable targets", () => {
    expect(isVirtualKeyboardEditableTarget(null)).toBe(false)
    expect(isVirtualKeyboardEditableTarget(undefined)).toBe(false)

    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "INPUT",
        type: "text",
      } as unknown as EventTarget),
    ).toBe(true)
    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "input",
        type: "search",
      } as unknown as EventTarget),
    ).toBe(true)
    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "INPUT",
        type: "email",
      } as unknown as EventTarget),
    ).toBe(true)
    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "INPUT",
      } as unknown as EventTarget),
    ).toBe(true)

    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "INPUT",
        type: "text",
        disabled: true,
      } as unknown as EventTarget),
    ).toBe(false)
    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "INPUT",
        type: "text",
        readOnly: true,
      } as unknown as EventTarget),
    ).toBe(false)
    for (const nonTextType of [
      "checkbox",
      "radio",
      "button",
      "submit",
      "reset",
      "file",
      "range",
      "color",
      "image",
      "hidden",
    ]) {
      expect(
        isVirtualKeyboardEditableTarget({
          tagName: "INPUT",
          type: nonTextType,
        } as unknown as EventTarget),
        `Expected input[type=${nonTextType}] to return false`,
      ).toBe(false)
    }

    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "TEXTAREA",
      } as unknown as EventTarget),
    ).toBe(true)
    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "TEXTAREA",
        readOnly: true,
      } as unknown as EventTarget),
    ).toBe(false)

    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "DIV",
        isContentEditable: true,
      } as unknown as EventTarget),
    ).toBe(true)
    const editableParent = {
      tagName: "DIV",
      getAttribute: (name: string) =>
        name === "contenteditable" ? "true" : null,
      parentElement: null,
    }
    const editableChild = {
      tagName: "SPAN",
      getAttribute: () => null,
      parentElement: editableParent,
    }
    const nonEditableIsland = {
      tagName: "SPAN",
      getAttribute: (name: string) =>
        name === "contenteditable" ? "false" : null,
      parentElement: editableParent,
    }
    expect(
      isVirtualKeyboardEditableTarget(editableChild as unknown as EventTarget),
    ).toBe(true)
    expect(
      isVirtualKeyboardEditableTarget(
        nonEditableIsland as unknown as EventTarget,
      ),
    ).toBe(false)
    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "DIV",
        getAttribute: (name: string) =>
          name === "contenteditable" ? "plaintext-only" : null,
      } as unknown as EventTarget),
    ).toBe(true)

    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "BUTTON",
      } as unknown as EventTarget),
    ).toBe(false)
    expect(
      isVirtualKeyboardEditableTarget({
        tagName: "SELECT",
      } as unknown as EventTarget),
    ).toBe(false)
  })
})

describe("useVirtualKeyboard SSR", () => {
  it("returns deterministic keyboardOpen=false snapshot during Node SSR without window", () => {
    expect(DEFAULT_VIRTUAL_KEYBOARD_CSS_VAR).toBe("--virtual-keyboard-inset")

    let capturedSnapshot: { readonly keyboardOpen: boolean } | undefined
    function Probe(props: { readonly options?: UseVirtualKeyboardOptions }) {
      const ref = useRef<HTMLDivElement | null>(null)
      const snapshot = useVirtualKeyboard({
        targetRef: ref,
        ...props.options,
      })
      capturedSnapshot = snapshot
      const { keyboardOpen } = snapshot
      return createElement(
        "div",
        { ref, "data-keyboard-open-state": String(keyboardOpen) },
        keyboardOpen ? "open" : "closed",
      )
    }

    const defaultHtml = renderToString(createElement(Probe))
    expect(capturedSnapshot).toEqual({ keyboardOpen: false })
    expect(defaultHtml).toContain('data-keyboard-open-state="false"')
    expect(defaultHtml).toContain("closed")

    const subscribedHtml = renderToString(
      createElement(Probe, {
        options: {
          cssVarName: "--action-bar-keyboard-inset",
          subscribeKeyboardOpen: true,
        },
      }),
    )
    expect(subscribedHtml).toContain('data-keyboard-open-state="false"')
  })
})

interface FakeDomTarget {
  readonly styles: Map<string, string>
  readonly attributes: Map<string, string>
  readonly style: {
    setProperty: (name: string, value: string) => void
    removeProperty: (name: string) => string
  }
  setAttribute: (name: string, value: string) => void
  removeAttribute: (name: string) => void
}

function createFakeDomTarget(): FakeDomTarget {
  const styles = new Map<string, string>()
  const attributes = new Map<string, string>()
  return {
    styles,
    attributes,
    style: {
      setProperty(name: string, value: string) {
        styles.set(name, value)
      },
      removeProperty(name: string) {
        const prev = styles.get(name) ?? ""
        styles.delete(name)
        return prev
      },
    },
    setAttribute(name: string, value: string) {
      attributes.set(name, value)
    },
    removeAttribute(name: string) {
      attributes.delete(name)
    },
  }
}

function createFakeWindowEnv(initial?: {
  innerWidth?: number
  innerHeight?: number
  vvWidth?: number
  vvHeight?: number
  vvOffsetTop?: number
  vvScale?: number
  withVisualViewport?: boolean
  vkHeight?: number
}) {
  const winListeners = new Map<string, Set<EventListener>>()
  const vvListeners = new Map<string, Set<EventListener>>()
  const vkListeners = new Map<string, Set<EventListener>>()
  let winAddCount = 0
  let vvAddCount = 0
  let lastAddOptions: AddEventListenerOptions | boolean | undefined

  const add = (
    map: Map<string, Set<EventListener>>,
    type: string,
    listener: EventListener,
  ) => {
    let bucket = map.get(type)
    if (!bucket) {
      bucket = new Set()
      map.set(type, bucket)
    }
    bucket.add(listener)
  }

  const dispatch = (map: Map<string, Set<EventListener>>, type: string) => {
    for (const listener of [...(map.get(type) ?? [])]) {
      listener({ type } as Event)
    }
  }

  const visualViewport =
    initial?.withVisualViewport === false
      ? null
      : {
          width: initial?.vvWidth ?? initial?.innerWidth ?? 390,
          height: initial?.vvHeight ?? initial?.innerHeight ?? 844,
          offsetTop: initial?.vvOffsetTop ?? 0,
          scale: initial?.vvScale ?? 1,
          addEventListener(
            type: string,
            listener: EventListener,
            options?: AddEventListenerOptions | boolean,
          ) {
            vvAddCount += 1
            lastAddOptions = options
            add(vvListeners, type, listener)
          },
          removeEventListener(type: string, listener: EventListener) {
            vvListeners.get(type)?.delete(listener)
          },
        }

  const virtualKeyboard =
    initial?.vkHeight === undefined
      ? undefined
      : {
          boundingRect: { height: initial.vkHeight },
          addEventListener(type: string, listener: EventListener) {
            add(vkListeners, type, listener)
          },
          removeEventListener(type: string, listener: EventListener) {
            vkListeners.get(type)?.delete(listener)
          },
        }

  const fakeWindow = {
    innerWidth: initial?.innerWidth ?? 390,
    innerHeight: initial?.innerHeight ?? 844,
    visualViewport,
    navigator: virtualKeyboard ? { virtualKeyboard } : {},
    addEventListener(
      type: string,
      listener: EventListener,
      options?: AddEventListenerOptions | boolean,
    ) {
      winAddCount += 1
      lastAddOptions = options
      add(winListeners, type, listener)
    },
    removeEventListener(type: string, listener: EventListener) {
      winListeners.get(type)?.delete(listener)
    },
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  }

  return {
    fakeWindow,
    visualViewport,
    virtualKeyboard,
    get winAddCount() {
      return winAddCount
    },
    get vvAddCount() {
      return vvAddCount
    },
    get lastAddOptions() {
      return lastAddOptions
    },
    get activeWinListeners() {
      let count = 0
      for (const bucket of winListeners.values()) count += bucket.size
      return count
    },
    get activeVvListeners() {
      let count = 0
      for (const bucket of vvListeners.values()) count += bucket.size
      return count
    },
    dispatchWindow(type: string) {
      dispatch(winListeners, type)
    },
    dispatchVisualViewport(type: string) {
      dispatch(vvListeners, type)
    },
    dispatchVirtualKeyboard(type: string) {
      dispatch(vkListeners, type)
    },
  }
}

describe("createVirtualKeyboardController", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("writes configurable cssVarName passively, notifies subscribers strictly on discrete keyboardOpen transitions, and cleans up on disable/dispose", () => {
    const env = createFakeWindowEnv({ innerWidth: 390, innerHeight: 844 })
    const target = createFakeDomTarget()
    const controller = createVirtualKeyboardController({
      window: env.fakeWindow as unknown as Window,
    })

    controller.sync({
      enabled: false,
      target: target as unknown as HTMLElement,
      cssVarName: "--action-bar-keyboard-inset",
      writeCssVar: true,
    })
    expect(env.vvAddCount).toBe(0)
    expect(env.winAddCount).toBe(0)
    expect(controller.getSnapshot()).toBe(false)

    const onChange = vi.fn()
    const unsub = controller.subscribe(onChange)

    controller.sync({
      enabled: true,
      target: target as unknown as HTMLElement,
      cssVarName: "--action-bar-keyboard-inset",
      writeCssVar: true,
    })
    expect(env.lastAddOptions).toEqual({ passive: true })
    expect(target.styles.get("--action-bar-keyboard-inset")).toBe("0px")
    expect(target.attributes.has("data-keyboard-open")).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(0)

    env.visualViewport!.height = 564
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--action-bar-keyboard-inset")).toBe("280px")
    expect(target.attributes.get("data-keyboard-open")).toBe("")
    expect(controller.getSnapshot()).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    env.visualViewport!.height = 524
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--action-bar-keyboard-inset")).toBe("320px")
    expect(controller.getSnapshot()).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    controller.sync({
      enabled: true,
      target: target as unknown as HTMLElement,
      cssVarName: "--navbar-keyboard-inset",
      writeCssVar: true,
    })
    expect(target.styles.has("--action-bar-keyboard-inset")).toBe(false)
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("320px")
    expect(target.attributes.get("data-keyboard-open")).toBe("")

    env.visualViewport!.height = 844
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(target.attributes.has("data-keyboard-open")).toBe(false)
    expect(controller.getSnapshot()).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    unsub()
    controller.dispose()
    expect(env.activeVvListeners).toBe(0)
    expect(env.activeWinListeners).toBe(0)
    expect(target.styles.has("--navbar-keyboard-inset")).toBe(false)
  })

  it("guards against pinch-zoom, orientationchange settling, and viewport width shifts while detecting resizes-content and VirtualKeyboard API", () => {
    vi.useFakeTimers()
    const env = createFakeWindowEnv({
      innerWidth: 390,
      innerHeight: 844,
      vkHeight: 0,
    })
    const target = createFakeDomTarget()
    const controller = createVirtualKeyboardController({
      window: env.fakeWindow as unknown as Window,
    })
    const onChange = vi.fn()
    controller.subscribe(onChange)

    controller.sync({
      enabled: true,
      target: target as unknown as HTMLElement,
      cssVarName: "--navbar-keyboard-inset",
      writeCssVar: true,
    })

    // 1. Pinch-zoom (scale > 1.01) yields inset 0 and keyboardOpen=false without corrupting baseline
    env.visualViewport!.scale = 1.5
    env.visualViewport!.height = 500
    env.visualViewport!.width = 260
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(target.attributes.has("data-keyboard-open")).toBe(false)
    expect(controller.getSnapshot()).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(0)

    // Un-zoom restores normal baseline
    env.visualViewport!.scale = 1
    env.visualViewport!.height = 844
    env.visualViewport!.width = 390
    env.dispatchVisualViewport("resize")

    // 2. orientationchange suppresses transient mismatched viewport measurements until settled
    env.dispatchWindow("orientationchange")
    env.visualViewport!.height = 390
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(controller.getSnapshot()).toBe(false)

    // Complete rotation to landscape 844x390 and settle timer
    env.fakeWindow.innerWidth = 844
    env.fakeWindow.innerHeight = 390
    env.visualViewport!.width = 844
    env.visualViewport!.height = 390
    vi.advanceTimersByTime(350)
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(controller.getSnapshot()).toBe(false)

    // 3. Width shift without orientationchange re-baselines height without false positive
    env.fakeWindow.innerWidth = 390
    env.fakeWindow.innerHeight = 844
    env.visualViewport!.width = 390
    env.visualViewport!.height = 844
    env.dispatchWindow("resize")
    expect(controller.getSnapshot()).toBe(false)

    // 4. Firefox Android / WebView resizes-content: innerHeight drops >= 150px at constant innerWidth
    env.fakeWindow.innerHeight = 544
    env.visualViewport!.height = 544
    env.dispatchWindow("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(target.attributes.get("data-keyboard-open")).toBe("")
    expect(controller.getSnapshot()).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    // Restoring innerHeight clears keyboardOpen and removes data-keyboard-open
    env.fakeWindow.innerHeight = 844
    env.visualViewport!.height = 844
    env.dispatchWindow("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(target.attributes.has("data-keyboard-open")).toBe(false)
    expect(controller.getSnapshot()).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    // 5. Chromium VirtualKeyboard API (boundingRect.height > 0)
    env.virtualKeyboard!.boundingRect.height = 260
    env.dispatchVirtualKeyboard("geometrychange")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("260px")
    expect(target.attributes.get("data-keyboard-open")).toBe("")
    expect(controller.getSnapshot()).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(3)

    controller.dispose()
  })

  it("cleanly tears down and re-attaches across StrictMode / Activity dispose -> sync remount cycles while keeping subscribers wired", () => {
    const env = createFakeWindowEnv({ innerWidth: 390, innerHeight: 844 })
    const target = createFakeDomTarget()
    const controller = createVirtualKeyboardController({
      window: env.fakeWindow as unknown as Window,
    })

    const onChange = vi.fn()
    const unsub = controller.subscribe(onChange)

    const syncConfig = {
      enabled: true,
      target: target as unknown as HTMLElement,
      cssVarName: "--navbar-keyboard-inset",
      writeCssVar: true,
    }

    controller.sync(syncConfig)
    expect(env.activeVvListeners).toBe(2)
    expect(env.activeWinListeners).toBe(2)
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")

    // Simulated StrictMode / Activity cleanup (dispose must be reversible and preserve subscribers)
    controller.dispose()
    expect(env.activeVvListeners).toBe(0)
    expect(env.activeWinListeners).toBe(0)
    expect(target.styles.has("--navbar-keyboard-inset")).toBe(false)
    expect(target.attributes.has("data-keyboard-open")).toBe(false)
    expect(controller.getSnapshot()).toBe(false)

    // Simulated StrictMode / Activity remount
    controller.sync(syncConfig)
    expect(env.activeVvListeners).toBe(2)
    expect(env.activeWinListeners).toBe(2)
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")

    // Subsequent visualViewport resize still writes CSS var, data-keyboard-open, and notifies subscriber
    env.visualViewport!.height = 564
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("280px")
    expect(target.attributes.get("data-keyboard-open")).toBe("")
    expect(controller.getSnapshot()).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    env.visualViewport!.height = 844
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(target.attributes.has("data-keyboard-open")).toBe(false)
    expect(controller.getSnapshot()).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    unsub()
    controller.dispose()
    expect(env.activeVvListeners).toBe(0)
    expect(env.activeWinListeners).toBe(0)
  })

  it("notifies preserved subscribers when dispose() resets an open keyboard snapshot so dispose -> sync remounts never leave subscribers stale", () => {
    const env = createFakeWindowEnv({ innerWidth: 390, innerHeight: 844 })
    const target = createFakeDomTarget()
    const controller = createVirtualKeyboardController({
      window: env.fakeWindow as unknown as Window,
    })

    let observedOpen = controller.getSnapshot()
    const onChange = vi.fn(() => {
      observedOpen = controller.getSnapshot()
    })
    const unsub = controller.subscribe(onChange)

    const syncConfig = {
      enabled: true,
      target: target as unknown as HTMLElement,
      cssVarName: "--navbar-keyboard-inset",
      writeCssVar: true,
    }

    controller.sync(syncConfig)
    expect(observedOpen).toBe(false)

    // Keyboard opens -> subscriber sees true
    env.visualViewport!.height = 544
    env.dispatchVisualViewport("resize")
    expect(controller.getSnapshot()).toBe(true)
    expect(observedOpen).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    // Dispose while keyboard is open -> must reset snapshot to false AND notify preserved subscriber once
    controller.dispose()
    expect(controller.getSnapshot()).toBe(false)
    expect(observedOpen).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    // Second dispose while already closed -> zero redundant notifications
    controller.dispose()
    expect(onChange).toHaveBeenCalledTimes(2)

    // Keyboard closes while hidden, then controller remounts via sync() -> subscriber stays cleanly synced at false
    env.visualViewport!.height = 844
    controller.sync(syncConfig)
    expect(controller.getSnapshot()).toBe(false)
    expect(observedOpen).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    // Subsequent open still notifies the preserved subscriber
    env.visualViewport!.height = 544
    env.dispatchVisualViewport("resize")
    expect(controller.getSnapshot()).toBe(true)
    expect(observedOpen).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(3)

    unsub()
    controller.dispose()
  })

  it("detects virtual keyboard opening on viewports with a classic vertical scrollbar (innerWidth > visualViewport.width) without infinite width-shift bailout", () => {
    // Classic 15px vertical scrollbar: innerWidth includes it (1280), visualViewport.width excludes it (1265).
    const env = createFakeWindowEnv({
      innerWidth: 1280,
      innerHeight: 800,
      vvWidth: 1265,
      vvHeight: 800,
    })
    const target = createFakeDomTarget()
    const controller = createVirtualKeyboardController({
      window: env.fakeWindow as unknown as Window,
    })
    const onChange = vi.fn()
    const unsub = controller.subscribe(onChange)

    controller.sync({
      enabled: true,
      target: target as unknown as HTMLElement,
      cssVarName: "--navbar-keyboard-inset",
      writeCssVar: true,
    })
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(controller.getSnapshot()).toBe(false)

    // Keyboard opens by 300px while classic scrollbar offset stays constant (innerWidth=1280, vv.width=1265)
    env.visualViewport!.height = 500
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("300px")
    expect(target.attributes.get("data-keyboard-open")).toBe("")
    expect(controller.getSnapshot()).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)

    env.visualViewport!.height = 800
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(target.attributes.has("data-keyboard-open")).toBe(false)
    expect(controller.getSnapshot()).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    // Genuine viewport width resize (preserving 15px scrollbar) suppresses false keyboard positive and re-baselines cleanly
    env.fakeWindow.innerWidth = 900
    env.fakeWindow.innerHeight = 600
    env.visualViewport!.width = 885
    env.visualViewport!.height = 600
    env.dispatchWindow("resize")
    expect(controller.getSnapshot()).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    // Keyboard still opens after re-baselining on the resized scrollbar viewport
    env.visualViewport!.height = 320
    env.dispatchVisualViewport("resize")
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("280px")
    expect(controller.getSnapshot()).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(3)

    unsub()
    controller.dispose()
  })

  it("synchronizes data-keyboard-open strictly with keyboardOpen and gates non-zero CSS inset writes on keyboardOpen across sub-threshold browser chrome shifts and resizes-content", () => {
    const env = createFakeWindowEnv({ innerWidth: 390, innerHeight: 844 })
    const target = createFakeDomTarget()
    const controller = createVirtualKeyboardController({
      window: env.fakeWindow as unknown as Window,
    })
    const onChange = vi.fn()
    const unsub = controller.subscribe(onChange)

    controller.sync({
      enabled: true,
      target: target as unknown as HTMLElement,
      cssVarName: "--navbar-keyboard-inset",
      writeCssVar: true,
      openThreshold: 120,
    })

    // Sub-threshold mobile browser toolbar shift (56px < 120px openThreshold):
    // keyboardOpen stays false, CSS var stays 0px, and data-keyboard-open stays absent.
    env.visualViewport!.height = 788
    env.dispatchVisualViewport("resize")
    expect(controller.getSnapshot()).toBe(false)
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(target.attributes.has("data-keyboard-open")).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(0)

    // Lowering openThreshold below 56px opens keyboard and writes 56px + data-keyboard-open.
    controller.sync({
      enabled: true,
      target: target as unknown as HTMLElement,
      cssVarName: "--navbar-keyboard-inset",
      writeCssVar: true,
      openThreshold: 40,
    })
    expect(controller.getSnapshot()).toBe(true)
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("56px")
    expect(target.attributes.get("data-keyboard-open")).toBe("")
    expect(onChange).toHaveBeenCalledTimes(1)

    // Raising openThreshold back above 56px closes keyboard and resets DOM state cleanly.
    controller.sync({
      enabled: true,
      target: target as unknown as HTMLElement,
      cssVarName: "--navbar-keyboard-inset",
      writeCssVar: true,
      openThreshold: 120,
    })
    expect(controller.getSnapshot()).toBe(false)
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(target.attributes.has("data-keyboard-open")).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)

    // Layout-resizing keyboard (resizes-content): innerHeight drops 200px >= 150px with vv inset === 0.
    // data-keyboard-open is present while CSS var remains 0px (no double lift).
    env.fakeWindow.innerHeight = 644
    env.visualViewport!.height = 644
    env.dispatchWindow("resize")
    expect(controller.getSnapshot()).toBe(true)
    expect(target.styles.get("--navbar-keyboard-inset")).toBe("0px")
    expect(target.attributes.get("data-keyboard-open")).toBe("")
    expect(onChange).toHaveBeenCalledTimes(3)

    unsub()
    controller.dispose()
  })
})
