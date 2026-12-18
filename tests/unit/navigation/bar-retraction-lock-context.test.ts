// @vitest-environment jsdom
import { createElement, use, useSyncExternalStore } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, onTestFinished, vi } from "vitest"

import {
  BarRetractionLockContext,
  createBarRetractionLockController,
  useBarRetractionLock,
  useBarRetractionLockContext,
  type BarOrientation,
  type BarPopupSide,
  type BarPositionMethod,
  type BarRetractionLockContextValue,
  type BarRetractionLockController,
} from "@/lib/bar-retraction-lock-context"
import { createTestRoot } from "../../setup/react-client"

describe("bar-retraction-lock-context", () => {
  it("notifies subscribers strictly on 0 <-> 1 transitions with re-entrant ref-counting and idempotent releases", () => {
    const controller: BarRetractionLockController =
      createBarRetractionLockController()
    expect(Object.isFrozen(controller)).toBe(true)
    expect(controller.isLocked()).toBe(false)
    expect(controller.getSnapshot()).toBe(false)
    expect(controller.getServerSnapshot()).toBe(false)
    expect(controller.positionMethod).toBeUndefined()
    expect(controller.popupSide).toBeUndefined()
    expect(controller.orientation).toBeUndefined()
    expect(controller.insideNavigationLandmark).toBeUndefined()

    const snapshots: boolean[] = []
    const listener = vi.fn(() => {
      snapshots.push(controller.getSnapshot())
    })
    const unsubscribe = controller.subscribe(listener)

    const releaseFirst = controller.acquire()
    expect(controller.isLocked()).toBe(true)
    expect(controller.getSnapshot()).toBe(true)
    expect(controller.getServerSnapshot()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(snapshots).toEqual([true])

    const releaseSecond = controller.acquire()
    expect(controller.isLocked()).toBe(true)
    expect(controller.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    releaseFirst()
    expect(controller.isLocked()).toBe(true)
    expect(controller.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    releaseFirst()
    expect(controller.isLocked()).toBe(true)
    expect(controller.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    releaseSecond()
    expect(controller.isLocked()).toBe(false)
    expect(controller.getSnapshot()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)
    expect(snapshots).toEqual([true, false])

    releaseSecond()
    expect(controller.isLocked()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)

    const releaseThird = controller.acquire()
    expect(controller.isLocked()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(3)
    releaseThird()
    expect(controller.isLocked()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(4)
    expect(snapshots).toEqual([true, false, true, false])

    unsubscribe()
  })

  it("isolates duplicate listener registrations, idempotent unsubscribes, and concurrent controller instances", () => {
    const controllerA = createBarRetractionLockController({
      positionMethod: "fixed",
      popupSide: "top",
      orientation: "horizontal",
      insideNavigationLandmark: true,
    })
    const controllerB = createBarRetractionLockController({
      positionMethod: "absolute",
      popupSide: "right",
      orientation: "vertical",
      insideNavigationLandmark: false,
    })

    expect(controllerA.positionMethod).toBe("fixed")
    expect(controllerA.popupSide).toBe("top")
    expect(controllerA.orientation).toBe("horizontal")
    expect(controllerA.insideNavigationLandmark).toBe(true)

    expect(controllerB.positionMethod).toBe("absolute")
    expect(controllerB.popupSide).toBe("right")
    expect(controllerB.orientation).toBe("vertical")
    expect(controllerB.insideNavigationLandmark).toBe(false)

    const sharedListener = vi.fn()
    const unsubFirst = controllerA.subscribe(sharedListener)
    const unsubSecond = controllerA.subscribe(sharedListener)

    const listenerB = vi.fn()
    const unsubB = controllerB.subscribe(listenerB)

    const releaseA = controllerA.acquire()
    expect(controllerA.isLocked()).toBe(true)
    expect(controllerB.isLocked()).toBe(false)
    expect(sharedListener).toHaveBeenCalledTimes(2)
    expect(listenerB).not.toHaveBeenCalled()

    unsubFirst()
    unsubFirst()
    releaseA()
    expect(sharedListener).toHaveBeenCalledTimes(3)

    unsubSecond()
    const releaseA2 = controllerA.acquire()
    expect(sharedListener).toHaveBeenCalledTimes(3)
    releaseA2()

    // Sibling unsubscribe during notification prevents calling removed sibling
    let unsubSibling: (() => void) | null = null
    const siblingListener = vi.fn()
    const unsubLead = controllerB.subscribe(() => {
      unsubSibling?.()
    })
    unsubSibling = controllerB.subscribe(siblingListener)

    const releaseB = controllerB.acquire()
    expect(listenerB).toHaveBeenCalledTimes(1)
    expect(siblingListener).not.toHaveBeenCalled()
    releaseB()

    unsubLead()
    unsubB()
  })

  it("degrades useBarRetractionLock and BarRetractionLockContext to safe no-ops outside a provider", () => {
    let rawContext: BarRetractionLockContextValue | null =
      createBarRetractionLockController()
    let helperContext: BarRetractionLockContextValue | null =
      createBarRetractionLockController()

    function OutsideBarProbe() {
      rawContext = use(BarRetractionLockContext)
      helperContext = useBarRetractionLockContext()
      useBarRetractionLock(true)
      useBarRetractionLock(false)
      return createElement("output", { "data-context": String(helperContext) })
    }

    const html = renderToString(createElement(OutsideBarProbe))

    expect(rawContext).toBeNull()
    expect(helperContext).toBeNull()
    expect(html).toContain('data-context="null"')
  })

  it("propagates 4-edge metadata and controller via BarRetractionLockContext with clean deterministic SSR", () => {
    const edgeConfigs: ReadonlyArray<{
      readonly positionMethod: BarPositionMethod
      readonly popupSide: BarPopupSide
      readonly orientation: BarOrientation
      readonly insideNavigationLandmark: boolean
    }> = [
      {
        positionMethod: "fixed",
        popupSide: "bottom",
        orientation: "horizontal",
        insideNavigationLandmark: false,
      },
      {
        positionMethod: "fixed",
        popupSide: "top",
        orientation: "horizontal",
        insideNavigationLandmark: true,
      },
      {
        positionMethod: "fixed",
        popupSide: "right",
        orientation: "vertical",
        insideNavigationLandmark: true,
      },
      {
        positionMethod: "absolute",
        popupSide: "left",
        orientation: "vertical",
        insideNavigationLandmark: false,
      },
    ]

    function BarConsumerProbe({ active }: { readonly active: boolean }) {
      const ctx = useBarRetractionLockContext()
      useBarRetractionLock(active)
      const locked = useSyncExternalStore(
        ctx ? ctx.subscribe : () => () => {},
        ctx ? ctx.getSnapshot : () => false,
        ctx ? ctx.getServerSnapshot : () => false,
      )
      return createElement("output", {
        "data-position-method": ctx?.positionMethod ?? "none",
        "data-popup-side": ctx?.popupSide ?? "none",
        "data-orientation": ctx?.orientation ?? "none",
        "data-inside-nav":
          ctx?.insideNavigationLandmark === undefined
            ? "none"
            : String(ctx.insideNavigationLandmark),
        "data-locked": String(locked),
      })
    }

    const controllers = edgeConfigs.map((config) =>
      createBarRetractionLockController(config),
    )

    for (let i = 0; i < edgeConfigs.length; i += 1) {
      const config = edgeConfigs[i]
      const controller = controllers[i]
      const html = renderToString(
        createElement(
          BarRetractionLockContext,
          { value: controller },
          createElement(BarConsumerProbe, { active: true }),
        ),
      )

      expect(html).toContain(`data-position-method="${config.positionMethod}"`)
      expect(html).toContain(`data-popup-side="${config.popupSide}"`)
      expect(html).toContain(`data-orientation="${config.orientation}"`)
      expect(html).toContain(
        `data-inside-nav="${String(config.insideNavigationLandmark)}"`,
      )
      expect(html).toContain('data-locked="false"')

      // SSR must not acquire or leak any locks onto the controller
      expect(controller.isLocked()).toBe(false)
      expect(controller.getSnapshot()).toBe(false)
    }

    // Overriding 4-edge metadata via spread preserves the same stable acquire/subscribe callbacks
    const baseController = controllers[0]
    const derivedValue: BarRetractionLockContextValue = {
      ...baseController,
      positionMethod: "absolute",
      popupSide: "right",
      orientation: "vertical",
      insideNavigationLandmark: true,
    }
    expect(derivedValue.acquire).toBe(baseController.acquire)
    expect(derivedValue.subscribe).toBe(baseController.subscribe)
    expect(derivedValue.positionMethod).toBe("absolute")
    expect(derivedValue.popupSide).toBe("right")
    expect(derivedValue.orientation).toBe("vertical")
    expect(derivedValue.insideNavigationLandmark).toBe(true)

    const release = derivedValue.acquire()
    expect(baseController.isLocked()).toBe(true)
    // Even if locked on a client controller, getServerSnapshot remains deterministically false
    expect(baseController.getServerSnapshot()).toBe(false)
    release()
    expect(baseController.isLocked()).toBe(false)
  })

  it("reads fallbackRef.current at close time so a late-mounted fallback receives focus when the opening trigger detaches", async () => {
    const controller = createBarRetractionLockController()
    const triggerEl = document.body.appendChild(
      document.createElement("button"),
    )
    const lateFallbackEl = document.body.appendChild(
      document.createElement("button"),
    )
    onTestFinished(() => {
      triggerEl.remove()
      lateFallbackEl.remove()
    })

    const triggerRef = { current: triggerEl as HTMLElement | null }
    const fallbackRef = { current: null as HTMLElement | null }

    function LockProbe({ phase }: { readonly phase: "live" | "ended" }) {
      useBarRetractionLock(
        {
          session: { phase },
          triggerRef,
        },
        fallbackRef,
      )
      return null
    }

    const root = createTestRoot()
    root.render(
      createElement(
        BarRetractionLockContext,
        { value: controller },
        createElement(LockProbe, { phase: "live" }),
      ),
    )
    expect(controller.isLocked()).toBe(true)

    // Mount fallback while overlay is already open and detach original trigger
    fallbackRef.current = lateFallbackEl
    triggerEl.remove()
    document.body.focus()

    root.render(
      createElement(
        BarRetractionLockContext,
        { value: controller },
        createElement(LockProbe, { phase: "ended" }),
      ),
    )
    expect(controller.isLocked()).toBe(false)
    await Promise.resolve()
    expect(document.activeElement).toBe(lateFallbackEl)
  })
})
