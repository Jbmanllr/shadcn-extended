import { createElement, use, useSyncExternalStore } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  createHeaderRetractionLockController,
  HeaderRetractionLockContext,
  useHeaderRetractionLock,
  useHeaderRetractionLockContext,
  type HeaderPositionMethod,
  type HeaderRetractionLockContextValue,
  type HeaderRetractionLockController,
} from "@/lib/header-retraction-lock-context"

describe("header-retraction-lock-context", () => {
  it("notifies subscribers strictly on 0 <-> 1 transitions with re-entrant ref-counting and idempotent releases", () => {
    const controller: HeaderRetractionLockController =
      createHeaderRetractionLockController()
    expect(Object.isFrozen(controller)).toBe(true)
    expect(controller.isLocked()).toBe(false)
    expect(controller.getSnapshot()).toBe(false)
    expect(controller.getServerSnapshot()).toBe(false)
    expect(controller.positionMethod).toBeUndefined()

    const snapshots: boolean[] = []
    const listener = vi.fn(() => {
      snapshots.push(controller.getSnapshot())
    })
    const unsubscribe = controller.subscribe(listener)

    // 0 -> 1 notifies once
    const releaseFirst = controller.acquire()
    expect(controller.isLocked()).toBe(true)
    expect(controller.getSnapshot()).toBe(true)
    expect(controller.getServerSnapshot()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(snapshots).toEqual([true])

    // 1 -> 2 does not notify
    const releaseSecond = controller.acquire()
    expect(controller.isLocked()).toBe(true)
    expect(controller.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    // 2 -> 1 does not notify
    releaseFirst()
    expect(controller.isLocked()).toBe(true)
    expect(controller.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    // Duplicate release of first token is an idempotent no-op and must not drop second lock
    releaseFirst()
    expect(controller.isLocked()).toBe(true)
    expect(controller.getSnapshot()).toBe(true)
    expect(listener).toHaveBeenCalledTimes(1)

    // 1 -> 0 notifies once
    releaseSecond()
    expect(controller.isLocked()).toBe(false)
    expect(controller.getSnapshot()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)
    expect(snapshots).toEqual([true, false])

    // Duplicate release after unlock is an idempotent no-op
    releaseSecond()
    expect(controller.isLocked()).toBe(false)
    expect(listener).toHaveBeenCalledTimes(2)

    // Re-acquiring after unlock notifies again (0 -> 1 -> 0)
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
    const controllerA = createHeaderRetractionLockController({
      positionMethod: "fixed",
    })
    const controllerB = createHeaderRetractionLockController({
      positionMethod: "absolute",
    })

    expect(controllerA.positionMethod).toBe("fixed")
    expect(controllerB.positionMethod).toBe("absolute")

    const sharedListener = vi.fn()
    const unsubFirst = controllerA.subscribe(sharedListener)
    const unsubSecond = controllerA.subscribe(sharedListener)

    const listenerB = vi.fn()
    const unsubB = controllerB.subscribe(listenerB)

    // Acquiring on A does not affect B
    const releaseA = controllerA.acquire()
    expect(controllerA.isLocked()).toBe(true)
    expect(controllerB.isLocked()).toBe(false)
    expect(sharedListener).toHaveBeenCalledTimes(2)
    expect(listenerB).not.toHaveBeenCalled()

    // Unsubscribing first registration (twice) keeps second active
    unsubFirst()
    unsubFirst()
    releaseA()
    expect(sharedListener).toHaveBeenCalledTimes(3)

    // Unsubscribing second stops all future notifications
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

  it("degrades useHeaderRetractionLock and HeaderRetractionLockContext to safe no-ops outside a provider", () => {
    let rawContext: HeaderRetractionLockContextValue | null =
      createHeaderRetractionLockController()
    let helperContext: HeaderRetractionLockContextValue | null =
      createHeaderRetractionLockController()

    function OutsideHeaderProbe() {
      rawContext = use(HeaderRetractionLockContext)
      helperContext = useHeaderRetractionLockContext()
      useHeaderRetractionLock(true)
      useHeaderRetractionLock(false)
      return createElement("output", { "data-context": String(helperContext) })
    }

    const html = renderToString(createElement(OutsideHeaderProbe))

    expect(rawContext).toBeNull()
    expect(helperContext).toBeNull()
    expect(html).toContain('data-context="null"')
  })

  it("propagates controller and positionMethod via HeaderRetractionLockContext with clean deterministic SSR", () => {
    const fixedController = createHeaderRetractionLockController({
      positionMethod: "fixed",
    })
    const absoluteController = createHeaderRetractionLockController({
      positionMethod: "absolute",
    })

    function HeaderConsumerProbe({ active }: { readonly active: boolean }) {
      const ctx = useHeaderRetractionLockContext()
      useHeaderRetractionLock(active)
      const locked = useSyncExternalStore(
        ctx ? ctx.subscribe : () => () => {},
        ctx ? ctx.getSnapshot : () => false,
        ctx ? ctx.getServerSnapshot : () => false,
      )
      const method: HeaderPositionMethod | "none" =
        ctx?.positionMethod ?? "none"
      return createElement("output", {
        "data-position-method": method,
        "data-locked": String(locked),
      })
    }

    const fixedHtml = renderToString(
      createElement(
        HeaderRetractionLockContext,
        { value: fixedController },
        createElement(HeaderConsumerProbe, { active: true }),
      ),
    )
    expect(fixedHtml).toContain('data-position-method="fixed"')
    expect(fixedHtml).toContain('data-locked="false"')

    // SSR must not acquire or leak any locks onto the controller
    expect(fixedController.isLocked()).toBe(false)
    expect(fixedController.getSnapshot()).toBe(false)

    // Subsequent SSR render with a separate controller stays isolated
    const absoluteHtml = renderToString(
      createElement(
        HeaderRetractionLockContext,
        { value: absoluteController },
        createElement(HeaderConsumerProbe, { active: true }),
      ),
    )
    expect(absoluteHtml).toContain('data-position-method="absolute"')
    expect(absoluteHtml).toContain('data-locked="false"')
    expect(absoluteController.isLocked()).toBe(false)

    // Overriding positionMethod via spread preserves the same stable acquire callback
    const derivedValue: HeaderRetractionLockContextValue = {
      ...fixedController,
      positionMethod: "absolute",
    }
    expect(derivedValue.acquire).toBe(fixedController.acquire)
    expect(derivedValue.subscribe).toBe(fixedController.subscribe)
    expect(derivedValue.positionMethod).toBe("absolute")

    const release = derivedValue.acquire()
    expect(fixedController.isLocked()).toBe(true)
    // Even if locked on a client controller, getServerSnapshot remains deterministically false
    expect(fixedController.getServerSnapshot()).toBe(false)
    release()
    expect(fixedController.isLocked()).toBe(false)
  })
})
