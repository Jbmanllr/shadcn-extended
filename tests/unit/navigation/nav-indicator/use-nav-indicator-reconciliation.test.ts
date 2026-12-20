import { afterEach, describe, expect, it, vi } from "vitest"

import {
  createNavIndicatorController,
  IDLE_NAV_INDICATOR_STATE,
  type NavIndicatorState,
} from "@/lib/nav-indicator-engine"

import {
  FakeElement,
  installFakeDomEnvironment,
} from "./nav-indicator-fixtures"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("createNavIndicatorController reconciliation and observers", () => {
  it("supports custom measureContainer, activePolicy 'rest', MutationObserver, ResizeObserver, and cancelable document.fonts.ready", async () => {
    const env = installFakeDomEnvironment()
    const nav = new FakeElement("nav", {
      left: 40,
      top: 10,
      width: 600,
      height: 56,
    })
    const list = nav.appendChild(
      new FakeElement("ul", { left: 100, top: 18, width: 400, height: 40 }),
    )
    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 120, top: 20, width: 70, height: 36 },
        { href: "#a", "aria-current": "page" },
      ),
    )
    const itemB = list.appendChild(
      new FakeElement(
        "button",
        { left: 200, top: 20, width: 90, height: 36 },
        { "data-slot": "navigation-menu-trigger" },
      ),
    )

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
    })

    // Immediately snaps to active item measured relative to `nav` (120 - 40 = 80, 20 - 10 = 10)
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 80, y: 10, width: 70, height: 36 },
      reason: "active",
    })
    expect(nav.hasAttribute("data-indicator-visible")).toBe(true)
    expect(nav.style.getPropertyValue("--nav-indicator-x")).toBe("80px")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)

    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)

    // Popup opens on itemB -> MutationObserver switches target to popup
    itemB.setAttribute("data-popup-open", "")
    env.triggerMutation()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 160, y: 10, width: 90, height: 36 },
      reason: "popup",
    })

    // ResizeObserver with unchanged rect does NOT toggle instant
    env.triggerResize()
    expect(controller.getSnapshot().instant).toBe(false)

    // ResizeObserver with changed rect re-measures with instant = true
    itemB.rect = { left: 215, top: 20, width: 95, height: 36 }
    env.triggerResize()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 175, y: 10, width: 95, height: 36 },
      reason: "popup",
    })
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)

    // Popup closes -> falls back to active itemA
    itemB.removeAttribute("data-popup-open")
    env.triggerMutation()
    expect(controller.getSnapshot().reason).toBe("active")
    expect(controller.getSnapshot().rect?.x).toBe(80)

    controller.hide()
    expect(controller.getSnapshot().visible).toBe(false)
    expect(controller.getSnapshot().reason).toBe("idle")

    controller.remeasure()
    expect(controller.getSnapshot().visible).toBe(true)
    expect(controller.getSnapshot().reason).toBe("active")

    // Dispose cancels pending fonts.ready re-measurement and pending rAFs
    controller.dispose()
    expect(env.getPendingRafCount()).toBe(0)
    itemA.rect = { left: 300, top: 20, width: 70, height: 36 }
    await env.resolveFonts()
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
  })

  it("re-measures with instant=true when document.fonts.ready resolves while visible and handles focus-visible priority", async () => {
    const env = installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const itemA = list.appendChild(
      new FakeElement(
        "button",
        { left: 10, top: 2, width: 80, height: 36 },
        { "data-slot": "navigation-menu-trigger", "data-popup-open": "" },
      ),
    )
    const itemB = list.appendChild(
      new FakeElement(
        "a",
        { left: 100, top: 2, width: 90, height: 36 },
        { href: "#b" },
      ),
    )

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
    })
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().reason).toBe("popup")
    expect(controller.getSnapshot().instant).toBe(false)

    // Keyboard focus-visible overrides popup
    itemB.focusVisible = true
    list.dispatch("focusin", { target: itemB })
    expect(controller.getSnapshot().reason).toBe("focus")
    expect(controller.getSnapshot().rect?.x).toBe(100)

    // document.fonts.ready re-measures with instant = true when geometry shifts
    itemB.rect = { left: 104, top: 2, width: 96, height: 36 }
    await env.resolveFonts()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 104, y: 2, width: 96, height: 36 },
      reason: "focus",
    })
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)

    // Non-focus-visible focus (e.g. click) clears focus target and falls back to popup
    itemB.focusVisible = false
    list.dispatch("focusin", { target: itemB })
    expect(controller.getSnapshot().reason).toBe("popup")
    expect(controller.getSnapshot().rect?.x).toBe(10)

    // Leaving focus on itemA also keeps popup while data-popup-open stays present
    list.dispatch("focusout", { relatedTarget: null })
    expect(controller.getSnapshot().reason).toBe("popup")
    expect(itemA.hasAttribute("data-popup-open")).toBe(true)

    controller.dispose()
  })

  it("observes childList mutations so dynamically added active links trigger re-measurement", () => {
    const env = installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 300,
      height: 40,
    })
    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
    })

    expect(env.getLastMutationOptions()).toMatchObject({
      attributes: true,
      childList: true,
      subtree: true,
    })
    expect(controller.getSnapshot().visible).toBe(false)

    const lateActive = new FakeElement(
      "a",
      { left: 16, top: 4, width: 88, height: 32 },
      { href: "#late", "aria-current": "page" },
    )
    list.appendChild(lateActive)
    env.triggerMutation()

    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 16, y: 4, width: 88, height: 32 },
      reason: "active",
    })
    controller.dispose()
  })

  it("updates measureContainer and writeCssVars dynamically in place without tearing down observers or pointer/focus listeners and with at most one re-measurement", () => {
    const env = installFakeDomEnvironment()
    const nav = new FakeElement("nav", {
      left: 40,
      top: 10,
      width: 600,
      height: 56,
    })
    const list = nav.appendChild(
      new FakeElement("ul", { left: 100, top: 18, width: 400, height: 40 }),
    )
    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 120, top: 20, width: 70, height: 36 },
        { href: "#a", "aria-current": "page" },
      ),
    )
    const itemB = list.appendChild(
      new FakeElement(
        "a",
        { left: 210, top: 20, width: 90, height: 36 },
        { href: "#b" },
      ),
    )

    const addSpy = vi.spyOn(list, "addEventListener")
    const removeSpy = vi.spyOn(list, "removeEventListener")
    const itemARectSpy = vi.spyOn(itemA, "getBoundingClientRect")

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      writeCssVars: true,
    })

    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("20px")
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)
    expect(list.listeners.get("scroll")?.size ?? 0).toBe(0)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })

    const initialPointerAdds = addSpy.mock.calls.filter(
      ([type]) => type !== "scroll",
    ).length
    env.flushRaf()
    env.flushRaf()
    itemARectSpy.mockClear()

    // 1. Retarget measureContainer in place from list -> nav (simulating custom NavbarIndicator mount)
    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
      writeCssVars: true,
    })

    expect(itemARectSpy).toHaveBeenCalledTimes(1)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)
    expect(nav.style.getPropertyValue("--nav-indicator-x")).toBe("80px")
    expect(nav.hasAttribute("data-indicator-visible")).toBe(true)
    expect(nav.hasAttribute("data-indicator-instant")).toBe(true)
    expect(controller.getSnapshot().rect).toEqual({
      x: 80,
      y: 10,
      width: 70,
      height: 36,
    })
    expect(env.getObservedResizeTargets().includes(nav)).toBe(true)
    expect(list.listeners.get("scroll")?.size).toBe(1)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })
    expect(addSpy.mock.calls.filter(([type]) => type !== "scroll").length).toBe(
      initialPointerAdds,
    )
    expect(
      removeSpy.mock.calls.filter(([type]) => type !== "scroll").length,
    ).toBe(0)

    // 2. Toggle writeCssVars -> false without changing measureContainer: cleans nav DOM with 0 layout reads
    itemARectSpy.mockClear()
    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
      writeCssVars: false,
    })

    expect(itemARectSpy).toHaveBeenCalledTimes(0)
    expect(nav.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(nav.hasAttribute("data-indicator-visible")).toBe(false)
    expect(nav.hasAttribute("data-indicator-instant")).toBe(false)
    expect(controller.getSnapshot().visible).toBe(true)

    // Store still tracks hover while writeCssVars is false (zero DOM writes)
    list.dispatch("pointerover", { pointerType: "mouse", target: itemB })
    expect(controller.getSnapshot().rect).toEqual({
      x: 170,
      y: 10,
      width: 90,
      height: 36,
    })
    expect(nav.style.getPropertyValue("--nav-indicator-x")).toBe("")
    list.dispatch("pointerleave", { pointerType: "mouse" })

    // 3. Batch-update BOTH measureContainer (back to null -> list) and writeCssVars -> true in one call:
    // at most 1 re-measurement, unobserves nav, removes scroll listener, writes list-relative CSS vars.
    itemARectSpy.mockClear()
    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: null,
      activePolicy: "rest",
      writeCssVars: true,
    })

    expect(itemARectSpy).toHaveBeenCalledTimes(1)
    expect(env.getObservedResizeTargets().includes(nav)).toBe(false)
    expect(list.listeners.get("scroll")?.size ?? 0).toBe(0)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("20px")
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })

    // 4. Updating measureContainer while hidden keeps indicator hidden with 0 re-measurements
    controller.hide()
    itemARectSpy.mockClear()
    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
      writeCssVars: true,
    })
    expect(itemARectSpy).toHaveBeenCalledTimes(0)
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")

    controller.dispose()
  })

  it("derives MutationObserver attributeFilter from baseline eligibility and custom selectors, ignores self-mutations, and drops disabled pointer/focus targets (F28)", () => {
    const env = installFakeDomEnvironment()

    // 1. Default selectors observe baseline eligibility attributes (and do NOT add class/id or self indicator attrs).
    const defaultList = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const btnA = defaultList.appendChild(
      new FakeElement("button", { left: 10, top: 4, width: 80, height: 32 }),
    )
    const btnB = defaultList.appendChild(
      new FakeElement("button", { left: 100, top: 4, width: 80, height: 32 }),
    )

    const defaultController = createNavIndicatorController({
      listElement: defaultList as unknown as HTMLElement,
    })
    const defaultFilter = env.getLastMutationOptions()?.attributeFilter ?? []
    expect(defaultFilter).toEqual(
      expect.arrayContaining([
        "data-popup-open",
        "data-active",
        "aria-current",
        "disabled",
        "data-disabled",
        "aria-disabled",
        "href",
        "data-slot",
      ]),
    )
    expect(defaultFilter).not.toContain("class")
    expect(defaultFilter).not.toContain("data-indicator-visible")
    expect(defaultFilter).not.toContain("data-indicator-instant")
    expect(defaultFilter).not.toContain("style")

    // Hover btnA, then disable it -> MutationObserver re-evaluates and drops ineligible pointerItem.
    defaultList.dispatch("pointerover", { pointerType: "mouse", target: btnA })
    expect(defaultController.getSnapshot().visible).toBe(true)
    expect(defaultController.getSnapshot().reason).toBe("pointer")

    btnA.setAttribute("disabled", "")
    env.triggerMutation([
      {
        type: "attributes",
        target: btnA as unknown as Node,
        attributeName: "disabled",
      },
    ])
    expect(defaultController.getSnapshot().visible).toBe(false)
    expect(defaultController.getSnapshot().reason).toBe("idle")

    // Focus-visible btnB, then mark aria-disabled="true" -> evaluate() drops ineligible focusItem.
    btnB.focusVisible = true
    defaultList.dispatch("focusin", { target: btnB })
    expect(defaultController.getSnapshot().visible).toBe(true)
    expect(defaultController.getSnapshot().reason).toBe("focus")

    // Self-mutations on measureElement (style / data-indicator-*) are ignored with zero re-measurement.
    const btnBRectSpy = vi.spyOn(btnB, "getBoundingClientRect")
    env.triggerMutation([
      {
        type: "attributes",
        target: defaultList as unknown as Node,
        attributeName: "data-indicator-visible",
      },
      {
        type: "attributes",
        target: defaultList as unknown as Node,
        attributeName: "style",
      },
    ])
    expect(btnBRectSpy).not.toHaveBeenCalled()

    btnB.setAttribute("aria-disabled", "true")
    env.triggerMutation([
      {
        type: "attributes",
        target: btnB as unknown as Node,
        attributeName: "aria-disabled",
      },
    ])
    expect(defaultController.getSnapshot().visible).toBe(false)
    expect(defaultController.getSnapshot().reason).toBe("idle")
    defaultController.dispose()

    // 2. Custom activeSelector=".selected" observes "class" and tracks class swaps between items.
    const customList = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const linkA = customList.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 80, height: 32 },
        { href: "#a", class: "selected" },
      ),
    )
    const linkB = customList.appendChild(
      new FakeElement(
        "a",
        { left: 110, top: 4, width: 90, height: 32 },
        { href: "#b" },
      ),
    )

    const classController = createNavIndicatorController({
      listElement: customList as unknown as HTMLElement,
      activePolicy: "rest",
      activeSelector: ".selected",
    })
    const classFilter = env.getLastMutationOptions()?.attributeFilter ?? []
    expect(classFilter).toContain("class")
    expect(classController.getSnapshot().rect).toEqual({
      x: 10,
      y: 4,
      width: 80,
      height: 32,
    })

    linkA.removeAttribute("class")
    linkB.setAttribute("class", "selected")
    env.triggerMutation([
      {
        type: "attributes",
        target: linkB as unknown as Node,
        attributeName: "class",
      },
    ])
    expect(classController.getSnapshot().rect).toEqual({
      x: 110,
      y: 4,
      width: 90,
      height: 32,
    })
    classController.dispose()

    // 3. Custom attribute and id selectors extract attribute names without being fooled by quoted strings.
    const attrController = createNavIndicatorController({
      listElement: customList as unknown as HTMLElement,
      itemSelector: 'a[href="foo.bar#baz"][data-nav-item]:not([data-locked])',
      activeSelector: '[data-state="active"], #pinned-link',
    })
    const attrFilter = env.getLastMutationOptions()?.attributeFilter ?? []
    expect(attrFilter).toContain("data-nav-item")
    expect(attrFilter).toContain("data-locked")
    expect(attrFilter).toContain("data-state")
    expect(attrFilter).toContain("id")
    expect(attrFilter).not.toContain("class")
    attrController.dispose()
  })

  it("supports zero-arg construction, late attachment, enabled toggling, and reversible dispose() without dropping subscribers or letting stale fonts.ready interfere", async () => {
    const env = installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 80, height: 32 },
        { href: "#a", "aria-current": "page" },
      ),
    )

    const changes: NavIndicatorState[] = []
    const storeListener = vi.fn()
    const controller = createNavIndicatorController()
    const unsubscribe = controller.subscribe(storeListener)

    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(controller.getServerSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)

    // Detached remeasure/hide and null listElement sync are safe idle no-ops.
    controller.remeasure()
    controller.hide()
    controller.sync({
      enabled: true,
      listElement: null,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(0)

    // Late attachment attaches once and notifies existing subscribers.
    controller.sync({
      enabled: true,
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 10, y: 4, width: 80, height: 32 },
      reason: "active",
    })
    expect(changes).toHaveLength(1)
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Disabling detaches observers/DOM vars and emits IDLE_NAV_INDICATOR_STATE once while keeping subscriber wired.
    changes.length = 0
    storeListener.mockClear()
    controller.sync({
      enabled: false,
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(changes).toEqual([IDLE_NAV_INDICATOR_STATE])
    expect(storeListener).toHaveBeenCalledTimes(1)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 1,
      mutationConstructed: 1,
      mutationDisconnected: 1,
    })

    // Re-enabling re-attaches cleanly and notifies the preserved subscriber.
    changes.length = 0
    storeListener.mockClear()
    controller.sync({
      enabled: true,
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    expect(controller.getSnapshot().visible).toBe(true)
    expect(changes).toHaveLength(1)
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Reversible dispose() (StrictMode / Activity cleanup) cleans DOM/observers/rAFs without dropping subscribers,
    // notifies preserved store subscribers once when resetting a non-idle snapshot to IDLE (keeping onIndicatorChange silent),
    // and invalidates stale fonts.ready promises from the disposed session.
    changes.length = 0
    storeListener.mockClear()
    controller.dispose()
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(env.getPendingRafCount()).toBe(0)
    expect(changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Disposing again while already idle does not double-notify store subscribers.
    controller.dispose()
    expect(storeListener).toHaveBeenCalledTimes(1)
    storeListener.mockClear()

    // Remount with a fresh fonts.ready promise; resolving the OLD session's fonts.ready is ignored.
    let resolveRemountFonts: () => void = () => {}
    const remountFontsReady = new Promise<void>((resolve) => {
      resolveRemountFonts = resolve
    })
    vi.stubGlobal("document", {
      activeElement: null,
      fonts: { ready: remountFontsReady },
    })

    controller.sync({
      enabled: true,
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
      onIndicatorChange: (s) => changes.push(s),
    })
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)
    expect(storeListener).toHaveBeenCalledTimes(2)

    // Shift item rect and resolve the pre-dispose fonts.ready promise -> MUST be ignored by generation guard.
    changes.length = 0
    storeListener.mockClear()
    itemA.rect = { left: 24, top: 4, width: 88, height: 32 }
    await env.resolveFonts()
    expect(controller.getSnapshot().rect?.x).toBe(10)
    expect(changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(0)

    // Resolving the CURRENT session's fonts.ready re-measures with instant=true.
    resolveRemountFonts()
    await Promise.resolve()
    await Promise.resolve()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 24, y: 4, width: 88, height: 32 },
      reason: "active",
    })
    expect(storeListener).toHaveBeenCalledTimes(1)

    unsubscribe()
    controller.dispose()
  })

  it("reconciles activePolicy, activeSelector, itemSelector, syncKey, listElement swaps, and onIndicatorChange in place with F30 single-emission guarantees", () => {
    const env = installFakeDomEnvironment()
    const listA = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    const itemA1 = listA.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 80, height: 32 },
        { href: "#a1", "aria-current": "page" },
      ),
    )
    const itemA2 = listA.appendChild(
      new FakeElement(
        "a",
        { left: 120, top: 4, width: 90, height: 32 },
        { href: "#a2", class: "alt-active", "data-nav-custom": "" },
      ),
    )

    const listB = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })
    listB.appendChild(
      new FakeElement(
        "a",
        { left: 40, top: 4, width: 70, height: 32 },
        { href: "#b1", "aria-current": "page" },
      ),
    )
    const emptyListC = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 40,
    })

    const changes: NavIndicatorState[] = []
    const storeListener = vi.fn()
    const controller = createNavIndicatorController()
    const unsubscribe = controller.subscribe(storeListener)

    const baseConfig = {
      listElement: listA as unknown as HTMLElement,
      activePolicy: "rest" as const,
      syncKey: "route-1",
      onIndicatorChange: (s: NavIndicatorState) => changes.push(s),
    }

    controller.sync(baseConfig)
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 10, y: 4, width: 80, height: 32 },
      reason: "active",
    })

    // Fresh inline onIndicatorChange identity alone causes zero observer churn and zero emissions.
    const itemA1RectSpy = vi.spyOn(itemA1, "getBoundingClientRect")
    const v2Changes: NavIndicatorState[] = []
    storeListener.mockClear()
    controller.sync({
      ...baseConfig,
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(itemA1RectSpy).toHaveBeenCalledTimes(0)
    expect(storeListener).toHaveBeenCalledTimes(0)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })

    // F30: visible -> activePolicy "none" emits IDLE_NAV_INDICATOR_STATE once to the latest callback without tearing down observers.
    controller.sync({
      ...baseConfig,
      activePolicy: "none",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(v2Changes).toEqual([IDLE_NAV_INDICATOR_STATE])
    expect(storeListener).toHaveBeenCalledTimes(1)
    expect(env.getObserverCounts()).toEqual({
      resizeConstructed: 1,
      resizeDisconnected: 0,
      mutationConstructed: 1,
      mutationDisconnected: 0,
    })

    // F30: idle -> idle ("none" -> "separate") emits 0 times.
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      ...baseConfig,
      activePolicy: "separate",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(v2Changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(0)

    // Hover -> leave leaves held-rect idle; disabling from held-rect idle clears store snapshot without double-emitting onIndicatorChange.
    listA.dispatch("pointerover", { pointerType: "mouse", target: itemA1 })
    listA.dispatch("pointerleave", { pointerType: "mouse" })
    expect(controller.getSnapshot().visible).toBe(false)
    expect(controller.getSnapshot().rect).not.toBeNull()
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      ...baseConfig,
      enabled: false,
      activePolicy: "separate",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(v2Changes).toEqual([])
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Re-enable with activePolicy "rest", then swap activeSelector -> visible-to-visible emits once and updates MutationObserver filter.
    controller.sync({
      ...baseConfig,
      activePolicy: "rest",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      ...baseConfig,
      activePolicy: "rest",
      activeSelector: ".alt-active",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(v2Changes).toHaveLength(1)
    expect(v2Changes[0]).toMatchObject({
      visible: true,
      reason: "active",
      rect: { x: 120, y: 4, width: 90, height: 32 },
    })
    expect(env.getLastMutationOptions()?.attributeFilter).toContain("class")
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Changing itemSelector updates attributeFilter and re-evaluates cleanly in place.
    v2Changes.length = 0
    controller.sync({
      ...baseConfig,
      activePolicy: "rest",
      itemSelector: "[data-nav-custom]",
      activeSelector: ".alt-active",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(env.getLastMutationOptions()?.attributeFilter).toContain(
      "data-nav-custom",
    )
    expect(controller.getSnapshot().rect?.x).toBe(120)

    // syncKey change triggers smooth re-evaluation (instant remains false when already visible).
    env.flushRaf()
    env.flushRaf()
    expect(controller.getSnapshot().instant).toBe(false)
    itemA2.rect = { left: 150, top: 4, width: 90, height: 32 }
    v2Changes.length = 0
    controller.sync({
      ...baseConfig,
      activePolicy: "rest",
      itemSelector: "[data-nav-custom]",
      activeSelector: ".alt-active",
      syncKey: "route-2",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 150, y: 4, width: 90, height: 32 },
      reason: "active",
    })
    expect(v2Changes).toHaveLength(1)

    // Swapping listElement A -> B (both have active items) emits B's visible state directly (1 emission, no intermediate idle).
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      listElement: listB as unknown as HTMLElement,
      activePolicy: "rest",
      syncKey: "route-2",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(v2Changes).toHaveLength(1)
    expect(v2Changes[0]).toMatchObject({
      visible: true,
      instant: true,
      reason: "active",
      rect: { x: 40, y: 4, width: 70, height: 32 },
    })
    expect(listA.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(listB.style.getPropertyValue("--nav-indicator-x")).toBe("40px")
    expect(storeListener).toHaveBeenCalledTimes(1)

    // Swapping listElement B (visible) -> emptyListC (no active item) emits IDLE_NAV_INDICATOR_STATE once.
    v2Changes.length = 0
    storeListener.mockClear()
    controller.sync({
      listElement: emptyListC as unknown as HTMLElement,
      activePolicy: "rest",
      syncKey: "route-2",
      onIndicatorChange: (s) => v2Changes.push(s),
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(v2Changes).toEqual([IDLE_NAV_INDICATOR_STATE])
    expect(listB.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(storeListener).toHaveBeenCalledTimes(1)

    unsubscribe()
    controller.dispose()
  })

  it("resets stale container-relative held rect to IDLE_NAV_INDICATOR_STATE when measureContainer and syncKey change together while idle", () => {
    installFakeDomEnvironment()
    const containerA = new FakeElement("div", {
      left: 20,
      top: 10,
      width: 400,
      height: 48,
    })
    const containerB = new FakeElement("div", {
      left: 100,
      top: 20,
      width: 400,
      height: 48,
    })
    const list = new FakeElement("ul", {
      left: 100,
      top: 20,
      width: 300,
      height: 40,
    })
    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 120, top: 24, width: 80, height: 32 },
        { href: "#a" },
      ),
    )

    const changes: NavIndicatorState[] = []
    const storeListener = vi.fn()
    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      measureContainer: containerA as unknown as HTMLElement,
      syncKey: "route-1",
      onIndicatorChange: (s) => changes.push(s),
    })
    const unsubscribe = controller.subscribe(storeListener)

    list.dispatch("pointerover", { pointerType: "mouse", target: itemA })
    list.dispatch("pointerleave", { pointerType: "mouse" })
    expect(controller.getSnapshot()).toEqual({
      visible: false,
      instant: false,
      rect: { x: 100, y: 14, width: 80, height: 32 },
      reason: "idle",
    })

    changes.length = 0
    storeListener.mockClear()

    controller.sync({
      listElement: list as unknown as HTMLElement,
      measureContainer: containerB as unknown as HTMLElement,
      syncKey: "route-2",
      onIndicatorChange: (s) => changes.push(s),
    })

    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(containerA.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(containerB.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(storeListener).toHaveBeenCalledTimes(1)
    expect(changes).toEqual([])

    unsubscribe()
    controller.dispose()
  })

  it("re-seeds active :focus-visible target when itemSelector updates in place from [data-nav-row] to button", () => {
    installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 400,
      height: 48,
    })
    const row = list.appendChild(
      new FakeElement(
        "div",
        { left: 10, top: 4, width: 120, height: 40 },
        { "data-nav-row": "" },
      ),
    )
    const btn = row.appendChild(
      new FakeElement("button", { left: 20, top: 8, width: 90, height: 32 }),
    )
    row.focusVisible = true
    btn.focusVisible = true
    ;(document as unknown as { activeElement: unknown }).activeElement = btn

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      itemSelector: "[data-nav-row]",
    })
    expect(controller.getSnapshot()).toMatchObject({
      visible: true,
      reason: "focus",
      rect: { x: 10, y: 4, width: 120, height: 40 },
    })

    controller.sync({
      listElement: list as unknown as HTMLElement,
      itemSelector: "button",
    })
    expect(controller.getSnapshot()).toMatchObject({
      visible: true,
      reason: "focus",
      rect: { x: 20, y: 8, width: 90, height: 32 },
    })

    controller.dispose()
  })
})
