// @vitest-environment jsdom
import { act, createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, assert, describe, expect, it, vi } from "vitest"

import { createTestRoot } from "../../../../../tests/setup/react-client"

import {
  resolveRovingRadioIndex,
  ThemeToggle,
} from "../../../src/components/theme-toggle"
import {
  LiveVignette,
  observeVignettePreload,
  resetVignettePreloadForTest,
} from "../../../src/components/vignettes"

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

  it("ignores modifier-chorded arrow keys (Cmd/Alt/Ctrl) so browser shortcuts are not hijacked", async ({
    onTestFinished,
  }) => {
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
    })

    await root.render(createElement(ThemeToggle))

    const lightRadio = root.container.querySelector<HTMLButtonElement>(
      '[data-theme-option="light"]',
    )
    const darkRadio = root.container.querySelector<HTMLButtonElement>(
      '[data-theme-option="dark"]',
    )
    assert.isNotNull(lightRadio)
    assert.isNotNull(darkRadio)

    darkRadio.focus()
    expect(document.activeElement).toBe(darkRadio)

    for (const init of [
      { key: "ArrowLeft", metaKey: true },
      { key: "ArrowLeft", altKey: true },
      { key: "ArrowRight", ctrlKey: true },
    ] as const) {
      const event = new KeyboardEvent("keydown", {
        ...init,
        bubbles: true,
        cancelable: true,
      })
      await act(async () => {
        darkRadio.dispatchEvent(event)
      })
      expect(event.defaultPrevented).toBe(false)
      expect(document.activeElement).toBe(darkRadio)
    }

    const plainArrowLeft = new KeyboardEvent("keydown", {
      key: "ArrowLeft",
      bubbles: true,
      cancelable: true,
    })
    await act(async () => {
      darkRadio.dispatchEvent(plainArrowLeft)
    })
    expect(plainArrowLeft.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(lightRadio)
  })
})

describe("astra:F21 — LiveVignette defers offscreen chunk loading until IntersectionObserver fires", () => {
  it("renders VignetteSkeleton for offscreen (non-eager) LiveVignette without invoking lazy chunk import, and activates on intersection", () => {
    const deferredHtml = renderToStaticMarkup(
      createElement(LiveVignette, { name: "menu-list" }),
    )
    expect(deferredHtml).toContain('data-slot="vignette-frame"')
    expect(deferredHtml).toContain('data-slot="vignette-skeleton"')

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
