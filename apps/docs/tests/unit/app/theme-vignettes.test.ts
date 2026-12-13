import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ThemeToggle } from "../../../src/components/theme-toggle"
import {
  LiveVignette,
  observeVignettePreload,
  resetVignettePreloadForTest,
} from "../../../src/components/vignettes"
import { resolveRovingRadioIndex } from "../../../src/lib/preferences"

afterEach(() => {
  resetVignettePreloadForTest()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("astra:F10 — the theme switcher uses roving tabIndex and arrow-key navigation", () => {
  it("computes wrapping LTR/RTL arrow, Home, and End indices via resolveRovingRadioIndex", () => {
    expect(resolveRovingRadioIndex(0, 3, "ArrowRight", false)).toBe(1)
    expect(resolveRovingRadioIndex(2, 3, "ArrowRight", false)).toBe(0)
    expect(resolveRovingRadioIndex(0, 3, "ArrowLeft", false)).toBe(2)
    expect(resolveRovingRadioIndex(0, 3, "ArrowDown", false)).toBe(1)
    expect(resolveRovingRadioIndex(0, 3, "ArrowUp", false)).toBe(2)
    expect(resolveRovingRadioIndex(1, 3, "Home", false)).toBe(0)
    expect(resolveRovingRadioIndex(1, 3, "End", false)).toBe(2)
    // RTL reverses horizontal arrows
    expect(resolveRovingRadioIndex(0, 3, "ArrowRight", true)).toBe(2)
    expect(resolveRovingRadioIndex(0, 3, "ArrowLeft", true)).toBe(1)
    expect(resolveRovingRadioIndex(1, 3, "Enter", false)).toBeNull()
  })

  it("keeps a single tab stop in the theme radiogroup", () => {
    const html = renderToStaticMarkup(createElement(ThemeToggle))
    const radios = [...html.matchAll(/<button[^>]*role="radio"[^>]*>/g)]
    expect(radios).toHaveLength(3)
    expect(radios.filter(([tag]) => /tabindex="0"/i.test(tag))).toHaveLength(1)
    expect(radios.filter(([tag]) => /tabindex="-1"/i.test(tag))).toHaveLength(2)
  })
})

describe("astra:F21 — LiveVignette defers offscreen chunk loading until IntersectionObserver fires", () => {
  it("renders VignetteSkeleton for offscreen (non-eager) LiveVignette without invoking lazy chunk import, and activates on intersection", () => {
    // Non-eager LiveVignette renders skeleton synchronously without kicking off chunk download
    const deferredHtml = renderToStaticMarkup(
      createElement(LiveVignette, { name: "menu-list" }),
    )
    expect(deferredHtml).toContain('data-slot="vignette-frame"')
    expect(deferredHtml).toContain('data-slot="vignette-skeleton"')

    // observeVignettePreload invokes onIntersect callback only when target intersects
    type ObsCallback = (
      entries: Array<{
        readonly isIntersecting: boolean
        readonly target: Element
      }>,
    ) => void
    const captured: { current: ObsCallback | null } = { current: null }
    class MockObserver {
      constructor(cb: ObsCallback) {
        captured.current = cb
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal("window", {})
    vi.stubGlobal("IntersectionObserver", MockObserver)

    const onIntersect = vi.fn()
    const el = {} as Element
    const detach = observeVignettePreload(el, "pickers", onIntersect)
    expect(onIntersect).not.toHaveBeenCalled()

    captured.current?.([{ isIntersecting: false, target: el }])
    expect(onIntersect).not.toHaveBeenCalled()

    captured.current?.([{ isIntersecting: true, target: el }])
    expect(onIntersect).toHaveBeenCalledTimes(1)
    detach()
  })
})
