import { createElement, useRef, useSyncExternalStore } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  NAV_INDICATOR_ELEMENT_CLASS,
  NAV_INDICATOR_PSEUDO_CLASS,
  NAV_INDICATOR_REST_ACTIVE_RESET_CLASS,
  NAV_INDICATOR_TRIGGER_RESET_CLASS,
} from "@/components/ui/shadcn-extended/nav-indicator-classes"
import * as useNavIndicatorModule from "@/hooks/use-nav-indicator"
import { useNavIndicator } from "@/hooks/use-nav-indicator"
import * as navIndicatorEngineModule from "@/lib/nav-indicator-engine"
import {
  createNavIndicatorController,
  DEFAULT_NAV_INDICATOR_ITEM_SELECTOR,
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

describe("createNavIndicatorController geometry", () => {
  it("measures subpixel coordinates relative to the container padding-box accounting for clientLeft/clientTop and scrollLeft/scrollTop", () => {
    installFakeDomEnvironment()
    const container = new FakeElement("div", {
      left: 100.25,
      top: 40.5,
      width: 400,
      height: 48,
    })
    container.clientLeft = 2
    container.clientTop = 1
    container.scrollLeft = 18.5
    container.scrollTop = 4.25

    const list = container.appendChild(
      new FakeElement("ul", {
        left: 102.25,
        top: 41.5,
        width: 396,
        height: 46,
      }),
    )
    list.appendChild(
      new FakeElement(
        "a",
        { left: 152.75, top: 47.25, width: 84.5, height: 36.25 },
        { href: "#subpixel", "aria-current": "page" },
      ),
    )

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      measureContainer: container as unknown as HTMLElement,
      activePolicy: "rest",
    })
    const snapshot = controller.getSnapshot()

    expect(snapshot).toEqual({
      visible: true,
      instant: true,
      rect: {
        x: 69,
        y: 10,
        width: 84.5,
        height: 36.25,
      },
      reason: "active",
    })
    expect(Object.isFrozen(snapshot)).toBe(true)
    expect(Object.isFrozen(snapshot.rect)).toBe(true)
    expect(container.style.getPropertyValue("--nav-indicator-x")).toBe("69px")
    expect(container.style.getPropertyValue("--nav-indicator-y")).toBe("10px")
    expect(container.style.getPropertyValue("--nav-indicator-w")).toBe("84.5px")
    expect(container.style.getPropertyValue("--nav-indicator-h")).toBe(
      "36.25px",
    )

    controller.dispose()
  })

  it("resolves zero-width and zero-height targets to idle", () => {
    installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 300,
      height: 40,
    })
    const zeroWidthItem = list.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 0, height: 32 },
        { href: "#zero-w", "aria-current": "page" },
      ),
    )
    const zeroHeightItem = list.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 80, height: 0 },
        { href: "#zero-h" },
      ),
    )
    const validItem = list.appendChild(
      new FakeElement(
        "a",
        { left: 100, top: 4, width: 80, height: 32 },
        { href: "#valid" },
      ),
    )

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
    })

    // Zero-width active item starts idle
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)

    // Hovering a zero-height item stays idle
    list.dispatch("pointerover", {
      pointerType: "mouse",
      target: zeroHeightItem,
    })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)

    // Hovering a valid item becomes visible, then hovering zero-width or zero-height hides to idle
    list.dispatch("pointerover", { pointerType: "mouse", target: validItem })
    expect(controller.getSnapshot().visible).toBe(true)
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)

    list.dispatch("pointerover", {
      pointerType: "mouse",
      target: zeroWidthItem,
    })
    expect(controller.getSnapshot().visible).toBe(false)
    expect(controller.getSnapshot().reason).toBe("idle")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)

    list.dispatch("pointerover", { pointerType: "mouse", target: validItem })
    expect(controller.getSnapshot().visible).toBe(true)

    list.dispatch("pointerover", {
      pointerType: "mouse",
      target: zeroHeightItem,
    })
    expect(controller.getSnapshot().visible).toBe(false)
    expect(controller.getSnapshot().reason).toBe("idle")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)

    controller.dispose()
  })

  it("normalizes viewport rects into local container CSS pixels when the container is scaled by CSS transforms (F29)", () => {
    installFakeDomEnvironment()

    // (a) Uniform scale(0.5) with border (clientLeft/clientTop = 2) and scroll offsets (20, 10).
    const scaledHalf = new FakeElement("ul", {
      left: 50,
      top: 20,
      width: 200,
      height: 24,
    })
    scaledHalf.offsetWidth = 400
    scaledHalf.offsetHeight = 48
    scaledHalf.clientLeft = 2
    scaledHalf.clientTop = 2
    scaledHalf.scrollLeft = 20
    scaledHalf.scrollTop = 10
    scaledHalf.appendChild(
      new FakeElement(
        "a",
        { left: 91, top: 19, width: 40, height: 18 },
        { href: "#half", "aria-current": "page" },
      ),
    )

    const scaledHalfController = createNavIndicatorController({
      listElement: scaledHalf as unknown as HTMLElement,
      activePolicy: "rest",
    })
    expect(scaledHalfController.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: {
        x: 100,
        y: 6,
        width: 80,
        height: 36,
      },
      reason: "active",
    })
    expect(scaledHalf.style.getPropertyValue("--nav-indicator-x")).toBe("100px")
    expect(scaledHalf.style.getPropertyValue("--nav-indicator-y")).toBe("6px")
    expect(scaledHalf.style.getPropertyValue("--nav-indicator-w")).toBe("80px")
    expect(scaledHalf.style.getPropertyValue("--nav-indicator-h")).toBe("36px")
    scaledHalfController.dispose()

    // (b) Non-uniform scale(2, 0.5).
    const nonUniform = new FakeElement("ul", {
      left: 10,
      top: 10,
      width: 400,
      height: 20,
    })
    nonUniform.offsetWidth = 200
    nonUniform.offsetHeight = 40
    nonUniform.appendChild(
      new FakeElement(
        "a",
        { left: 90, top: 14, width: 160, height: 16 },
        { href: "#non-uniform", "aria-current": "page" },
      ),
    )

    const nonUniformController = createNavIndicatorController({
      listElement: nonUniform as unknown as HTMLElement,
      activePolicy: "rest",
    })
    expect(nonUniformController.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: {
        x: 40,
        y: 8,
        width: 80,
        height: 32,
      },
      reason: "active",
    })
    expect(nonUniform.style.getPropertyValue("--nav-indicator-x")).toBe("40px")
    expect(nonUniform.style.getPropertyValue("--nav-indicator-y")).toBe("8px")
    expect(nonUniform.style.getPropertyValue("--nav-indicator-w")).toBe("80px")
    expect(nonUniform.style.getPropertyValue("--nav-indicator-h")).toBe("32px")
    nonUniformController.dispose()

    // (c) Zero offsetWidth/offsetHeight falls back safely to 1 without NaN/Infinity.
    const zeroOffset = new FakeElement("ul", {
      left: 10,
      top: 20,
      width: 300,
      height: 40,
    })
    zeroOffset.offsetWidth = 0
    zeroOffset.offsetHeight = 0
    zeroOffset.appendChild(
      new FakeElement(
        "a",
        { left: 30, top: 24, width: 80, height: 32 },
        { href: "#zero-offset", "aria-current": "page" },
      ),
    )

    const zeroOffsetController = createNavIndicatorController({
      listElement: zeroOffset as unknown as HTMLElement,
      activePolicy: "rest",
    })
    expect(zeroOffsetController.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: {
        x: 20,
        y: 4,
        width: 80,
        height: 32,
      },
      reason: "active",
    })
    zeroOffsetController.dispose()
  })
})

describe("createNavIndicatorController priority state machine", () => {
  it("exposes a frozen deterministic idle state", () => {
    expect(IDLE_NAV_INDICATOR_STATE).toEqual({
      visible: false,
      instant: false,
      rect: null,
      reason: "idle",
    })
    expect(Object.isFrozen(IDLE_NAV_INDICATOR_STATE)).toBe(true)
  })

  it("resolves strict priority: pointer > focus > popup > active (rest) > idle", () => {
    const env = installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 420,
      height: 40,
    })
    const pointerItem = list.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 80, height: 32 },
        { href: "#pointer" },
      ),
    )
    const focusItem = list.appendChild(
      new FakeElement(
        "a",
        { left: 110, top: 4, width: 80, height: 32 },
        { href: "#focus" },
      ),
    )
    const popupItem = list.appendChild(
      new FakeElement(
        "button",
        { left: 210, top: 4, width: 80, height: 32 },
        { "data-slot": "navigation-menu-trigger", "data-popup-open": "" },
      ),
    )
    const activeItem = list.appendChild(
      new FakeElement(
        "a",
        { left: 310, top: 4, width: 80, height: 32 },
        { href: "#active", "aria-current": "page" },
      ),
    )

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
    })
    env.flushRaf()
    env.flushRaf()

    // Popup beats active when neither pointer nor focus is active
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 210, y: 4, width: 80, height: 32 },
      reason: "popup",
    })

    // Focus-visible beats popup and active
    focusItem.focusVisible = true
    list.dispatch("focusin", { target: focusItem })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 110, y: 4, width: 80, height: 32 },
      reason: "focus",
    })

    // All 4 candidates active simultaneously: pointer beats focus, popup, and active
    list.dispatch("pointerover", { pointerType: "mouse", target: pointerItem })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 10, y: 4, width: 80, height: 32 },
      reason: "pointer",
    })

    // Re-focusing while pointer remains active still keeps pointer on top
    list.dispatch("focusin", { target: focusItem })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 10, y: 4, width: 80, height: 32 },
      reason: "pointer",
    })

    // Clearing pointer falls back to focus
    list.dispatch("pointerleave", { pointerType: "mouse" })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 110, y: 4, width: 80, height: 32 },
      reason: "focus",
    })

    // Clearing focus falls back to popup
    list.dispatch("focusout", { relatedTarget: null })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 210, y: 4, width: 80, height: 32 },
      reason: "popup",
    })

    // Closing popup falls back to active under activePolicy "rest"
    popupItem.removeAttribute("data-popup-open")
    env.triggerMutation()
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 310, y: 4, width: 80, height: 32 },
      reason: "active",
    })

    // Clearing active resolves to idle
    activeItem.removeAttribute("aria-current")
    env.triggerMutation()
    expect(controller.getSnapshot()).toEqual({
      visible: false,
      instant: false,
      rect: { x: 310, y: 4, width: 80, height: 32 },
      reason: "idle",
    })

    controller.dispose()
  })

  it("treats active item as idle under 'separate' and 'none' active policies", () => {
    installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 300,
      height: 40,
    })
    list.appendChild(
      new FakeElement(
        "a",
        { left: 10, top: 4, width: 80, height: 32 },
        { href: "#active", "aria-current": "page" },
      ),
    )

    const separateController = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "separate",
    })
    expect(separateController.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    separateController.dispose()

    const noneController = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "none",
    })
    expect(noneController.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    noneController.dispose()
  })
})

describe("createNavIndicatorController", () => {
  it("applies data-indicator-instant on first appearance, clears after double rAF, transitions smoothly on retarget, and holds CSS vars on fade-out", () => {
    const env = installFakeDomEnvironment()
    const list = new FakeElement("ul", {
      left: 100,
      top: 20,
      width: 400,
      height: 40,
    })
    list.clientLeft = 2
    list.clientTop = 1

    const itemA = list.appendChild(
      new FakeElement(
        "a",
        { left: 112.5, top: 23, width: 80.5, height: 34 },
        { href: "#a" },
      ),
    )
    const itemB = list.appendChild(
      new FakeElement(
        "a",
        { left: 210, top: 23, width: 96, height: 34 },
        { href: "#b" },
      ),
    )

    const states: NavIndicatorState[] = []
    const storeListener = vi.fn()
    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      onIndicatorChange: (s) => states.push(s),
    })
    const unsubscribe = controller.subscribe(storeListener)

    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(controller.getServerSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)

    list.dispatch("pointerover", { pointerType: "touch", target: itemA })
    expect(controller.getSnapshot()).toBe(IDLE_NAV_INDICATOR_STATE)
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)

    // First mouse pointer appearance -> instant = true
    list.dispatch("pointerover", { pointerType: "mouse", target: itemA })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 10.5, y: 2, width: 80.5, height: 34 },
      reason: "pointer",
    })
    expect(list.hasAttribute("data-indicator-visible")).toBe(true)
    expect(list.hasAttribute("data-indicator-instant")).toBe(true)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("10.5px")
    expect(list.style.getPropertyValue("--nav-indicator-y")).toBe("2px")
    expect(list.style.getPropertyValue("--nav-indicator-w")).toBe("80.5px")
    expect(list.style.getPropertyValue("--nav-indicator-h")).toBe("34px")

    // First rAF does NOT clear instant yet (requires double rAF)
    env.flushRaf()
    expect(list.hasAttribute("data-indicator-instant")).toBe(true)
    expect(controller.getSnapshot().instant).toBe(true)

    // Second rAF clears instant
    env.flushRaf()
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)
    expect(controller.getSnapshot().instant).toBe(false)

    // Retargeting while visible does NOT re-apply instant
    list.dispatch("pointerover", { pointerType: "mouse", target: itemB })
    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: false,
      rect: { x: 108, y: 2, width: 96, height: 34 },
      reason: "pointer",
    })
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("108px")
    expect(list.style.getPropertyValue("--nav-indicator-w")).toBe("96px")

    // Pointer leave hides indicator while holding last CSS vars & rect during fade-out
    list.dispatch("pointerleave", { pointerType: "mouse" })
    expect(controller.getSnapshot()).toEqual({
      visible: false,
      instant: false,
      rect: { x: 108, y: 2, width: 96, height: 34 },
      reason: "idle",
    })
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("108px")
    expect(list.style.getPropertyValue("--nav-indicator-w")).toBe("96px")

    expect(storeListener).toHaveBeenCalledTimes(states.length)
    unsubscribe()

    controller.dispose()
    expect(list.style.getPropertyValue("--nav-indicator-x")).toBe("")
    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)
  })

  it("matches navbar-link items cleanly and exposes forced-colors highlight borders", () => {
    installFakeDomEnvironment()

    expect(DEFAULT_NAV_INDICATOR_ITEM_SELECTOR).toBe(
      '[data-slot="navigation-menu-trigger"]:not([disabled]):not([data-disabled]):not([aria-disabled="true"]), [data-slot="navigation-menu-link"]:not([disabled]):not([data-disabled]):not([aria-disabled="true"]), [data-slot="navbar-link"]:not([disabled]):not([data-disabled]):not([aria-disabled="true"]), a[href]:not([data-disabled]):not([aria-disabled="true"]), button:not([disabled]):not([data-disabled]):not([aria-disabled="true"])',
    )
    expect(NAV_INDICATOR_TRIGGER_RESET_CLASS).toContain(
      "**:data-[slot=navbar-link]:hover:bg-transparent",
    )
    expect(NAV_INDICATOR_TRIGGER_RESET_CLASS).toContain(
      "**:data-[slot=navbar-link]:data-active:focus:bg-transparent",
    )
    expect(NAV_INDICATOR_PSEUDO_CLASS).toContain("forced-colors:before:border")
    expect(NAV_INDICATOR_PSEUDO_CLASS).toContain(
      "forced-colors:before:border-[Highlight]",
    )
    expect(NAV_INDICATOR_ELEMENT_CLASS).toContain("forced-colors:border")
    expect(NAV_INDICATOR_ELEMENT_CLASS).toContain(
      "forced-colors:border-[Highlight]",
    )
    expect(NAV_INDICATOR_REST_ACTIVE_RESET_CLASS).toContain(
      "**:data-[slot=navbar-link]:data-active:bg-transparent",
    )
    expect(NAV_INDICATOR_REST_ACTIVE_RESET_CLASS).toContain(
      "**:data-[slot=navigation-menu-link]:data-active:bg-transparent",
    )
    for (const classExport of [
      "NAV_INDICATOR_PSEUDO_CLASS",
      "NAV_INDICATOR_ELEMENT_CLASS",
      "NAV_INDICATOR_TRIGGER_RESET_CLASS",
      "NAV_INDICATOR_REST_ACTIVE_RESET_CLASS",
    ]) {
      expect(classExport in navIndicatorEngineModule).toBe(false)
      expect(classExport in useNavIndicatorModule).toBe(false)
    }

    const list = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 300,
      height: 48,
    })
    const navbarLink = list.appendChild(
      new FakeElement(
        "span",
        { left: 12, top: 6, width: 72, height: 36 },
        { "data-slot": "navbar-link", "data-active": "" },
      ),
    )
    const disabledNavbarLink = list.appendChild(
      new FakeElement(
        "span",
        { left: 96, top: 6, width: 72, height: 36 },
        { "data-slot": "navbar-link", "aria-disabled": "true" },
      ),
    )
    const secondNavbarLink = list.appendChild(
      new FakeElement(
        "span",
        { left: 180, top: 6, width: 72, height: 36 },
        { "data-slot": "navbar-link" },
      ),
    )

    const controller = createNavIndicatorController({
      listElement: list as unknown as HTMLElement,
      activePolicy: "rest",
    })

    expect(controller.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 12, y: 6, width: 72, height: 36 },
      reason: "active",
    })

    list.dispatch("pointerover", {
      pointerType: "mouse",
      target: disabledNavbarLink,
    })
    expect(controller.getSnapshot().rect).toEqual({
      x: 12,
      y: 6,
      width: 72,
      height: 36,
    })

    list.dispatch("pointerover", {
      pointerType: "mouse",
      target: secondNavbarLink,
    })
    expect(controller.getSnapshot()).toMatchObject({
      visible: true,
      reason: "pointer",
      rect: { x: 180, y: 6, width: 72, height: 36 },
    })

    list.dispatch("pointerleave", { pointerType: "mouse" })
    expect(controller.getSnapshot().rect?.x).toBe(12)
    expect(navbarLink.getAttribute("data-slot")).toBe("navbar-link")

    controller.dispose()
  })

  it("attaches a passive scroll listener on listElement strictly when measureElement !== listElement to track scrollable vertical rails synchronously", () => {
    const env = installFakeDomEnvironment()

    // 1. Default pseudo-element mode (measureElement === listElement): zero scroll listener overhead.
    const defaultList = new FakeElement("ul", {
      left: 0,
      top: 0,
      width: 80,
      height: 320,
    })
    defaultList.appendChild(
      new FakeElement(
        "span",
        { left: 8, top: 16, width: 64, height: 48 },
        { "data-slot": "navbar-link", "aria-current": "page" },
      ),
    )
    const defaultController = createNavIndicatorController({
      listElement: defaultList as unknown as HTMLElement,
      activePolicy: "rest",
    })
    expect(defaultList.listeners.get("scroll")?.size ?? 0).toBe(0)
    defaultController.dispose()

    // 2. Scrollable vertical rail with separate measureContainer (measureElement !== listElement):
    // passive scroll listener on listElement recalculates synchronously with instant = true.
    const nav = new FakeElement("nav", {
      left: 0,
      top: 0,
      width: 80,
      height: 320,
    })
    const railList = nav.appendChild(
      new FakeElement("ul", { left: 0, top: 0, width: 80, height: 320 }),
    )
    const railItem = railList.appendChild(
      new FakeElement(
        "span",
        { left: 8, top: 120, width: 64, height: 48 },
        { "data-slot": "navbar-link", "aria-current": "page" },
      ),
    )

    const notifications = vi.fn()
    const railController = createNavIndicatorController({
      listElement: railList as unknown as HTMLElement,
      measureContainer: nav as unknown as HTMLElement,
      activePolicy: "rest",
    })
    railController.subscribe(notifications)

    expect(railList.listeners.get("scroll")?.size).toBe(1)
    expect(railList.listenerOptions.get("scroll")).toEqual({ passive: true })

    env.flushRaf()
    env.flushRaf()
    expect(railController.getSnapshot().instant).toBe(false)
    notifications.mockClear()

    // Scroll listElement vertically by 48px -> coalesced into a single rAF frame, item viewport rect shifts up by 48px.
    railList.scrollTop = 48
    railItem.rect = { left: 8, top: 72, width: 64, height: 48 }
    railList.dispatch("scroll", { type: "scroll" })
    railList.dispatch("scroll", { type: "scroll" })
    env.flushRaf()

    expect(railController.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 8, y: 72, width: 64, height: 48 },
      reason: "active",
    })
    expect(nav.style.getPropertyValue("--nav-indicator-y")).toBe("72px")
    expect(nav.hasAttribute("data-indicator-instant")).toBe(true)
    expect(notifications).toHaveBeenCalledTimes(1)

    // Clear instant after paint, then a no-op scroll (unchanged rect) does not notify or re-enable instant.
    env.flushRaf()
    env.flushRaf()
    expect(railController.getSnapshot().instant).toBe(false)
    notifications.mockClear()

    railList.dispatch("scroll", { type: "scroll" })
    env.flushRaf()
    expect(railController.getSnapshot().instant).toBe(false)
    expect(notifications).toHaveBeenCalledTimes(0)

    // Structural orientation transition via remeasure({ instant: true }) snaps synchronously without diagonal slide.
    railItem.rect = { left: 160, top: 8, width: 96, height: 36 }
    railController.remeasure({ instant: true })
    expect(railController.getSnapshot()).toEqual({
      visible: true,
      instant: true,
      rect: { x: 160, y: 8, width: 96, height: 36 },
      reason: "active",
    })

    railController.dispose()
    expect(railList.listeners.get("scroll")?.size ?? 0).toBe(0)
  })
})

describe("useNavIndicator SSR", () => {
  function SsrProbe() {
    const listRef = useRef<HTMLUListElement | null>(null)
    const indicator = useNavIndicator({ listRef, activePolicy: "rest" })
    const snapshot = useSyncExternalStore(
      indicator.subscribe,
      indicator.getSnapshot,
      indicator.getServerSnapshot,
    )

    return createElement(
      "output",
      {
        "data-visible": String(snapshot.visible),
        "data-instant": String(snapshot.instant),
        "data-reason": snapshot.reason,
        "data-rect": snapshot.rect === null ? "null" : "present",
        "data-store-match": String(
          indicator.store.getServerSnapshot() === IDLE_NAV_INDICATOR_STATE,
        ),
      },
      snapshot.reason,
    )
  }

  it("produces deterministic idle SSR output", () => {
    expect(typeof window).toBe("undefined")

    const htmlA = renderToString(createElement(SsrProbe))
    const htmlB = renderToString(createElement(SsrProbe))

    expect(htmlA).toBe(htmlB)
    expect(htmlA).toContain('data-visible="false"')
    expect(htmlA).toContain('data-instant="false"')
    expect(htmlA).toContain('data-reason="idle"')
    expect(htmlA).toContain('data-rect="null"')
    expect(htmlA).toContain('data-store-match="true"')
  })
})
