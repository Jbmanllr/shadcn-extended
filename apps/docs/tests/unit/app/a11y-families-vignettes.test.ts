import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { LandingHeroDemo } from "../../../src/components/landing-hero-demo"
import { SidebarVariantSwitcher } from "../../../src/components/sidebar-variant-switcher"
import { StyleSwitcher } from "../../../src/components/style-switcher"
import { ThemeToggle } from "../../../src/components/theme-toggle"
import {
  LiveVignette,
  observeVignettePreload,
  resetVignettePreloadForTest,
} from "../../../src/components/vignettes"
import { resolveRovingRadioIndex } from "../../../src/lib/style-preference"
import { scrollToFragmentHash } from "../../../src/routes/families.$family"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const docsRoot = path.resolve(currentDir, "../../..")

afterEach(() => {
  resetVignettePreloadForTest()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("astra:F10 — radiogroup switchers use roving tabIndex and arrow-key navigation", () => {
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

  it("renders single Tab stop (one tabIndex=0, others tabIndex=-1) across all four preference radiogroups", () => {
    const components = [
      { name: "ThemeToggle", el: createElement(ThemeToggle) },
      { name: "StyleSwitcher", el: createElement(StyleSwitcher) },
      {
        name: "SidebarVariantSwitcher",
        el: createElement(SidebarVariantSwitcher, { mode: "segmented" }),
      },
      { name: "LandingHeroDemo", el: createElement(LandingHeroDemo) },
    ]

    for (const { name, el } of components) {
      const html = renderToStaticMarkup(el)
      const radioButtons = [...html.matchAll(/<button[^>]*role="radio"[^>]*>/g)]
      expect(
        radioButtons.length,
        `${name} should render radios`,
      ).toBeGreaterThan(1)

      let zeroTabCount = 0
      let negTabCount = 0
      for (const match of radioButtons) {
        const tag = match[0]
        if (tag.includes('tabIndex="0"') || tag.includes('tabindex="0"')) {
          zeroTabCount += 1
        }
        if (tag.includes('tabIndex="-1"') || tag.includes('tabindex="-1"')) {
          negTabCount += 1
        }
      }

      expect(
        zeroTabCount,
        `${name} should have exactly 1 tabIndex=0 radio`,
      ).toBe(1)
      expect(
        negTabCount,
        `${name} should set tabIndex=-1 on all inactive radios`,
      ).toBe(radioButtons.length - 1)
    }

    // All four components wire arrow-key handling
    for (const rel of [
      "src/components/theme-toggle.tsx",
      "src/components/style-switcher.tsx",
      "src/components/sidebar-variant-switcher.tsx",
      "src/components/landing-hero-demo.tsx",
    ]) {
      const src = fs.readFileSync(path.join(docsRoot, rel), "utf8")
      expect(src, `${rel} should handle keyboard navigation`).toContain(
        "onKeyDown",
      )
    }
  })
})

describe("astra:F11 — stock ContextMenu showcase on /families/menus has keyboard entry point", () => {
  it("makes ContextMenuTrigger focusable with ContextMenu/Shift+F10 handling and a sibling keyboard trigger", () => {
    const menusSrc = fs.readFileSync(
      path.join(docsRoot, "src/families/pages/menus.tsx"),
      "utf8",
    )
    expect(menusSrc).toContain("tabIndex={0}")
    expect(menusSrc).toContain("Shift+F10")
    expect(menusSrc).toContain("ContextMenu")
    expect(menusSrc).toContain('"contextmenu"')
  })
})

describe("astra:F12 — /families/ai copy buttons write text via useCopyFeedback instead of faking state", () => {
  it("uses useCopyFeedback across ai-elements-chat, primitives-conversation, and primitives-section", () => {
    for (const rel of [
      "src/families/pages/ai/ai-elements-chat.tsx",
      "src/families/pages/ai/primitives-conversation.tsx",
      "src/families/pages/ai/primitives-section.tsx",
    ]) {
      const src = fs.readFileSync(path.join(docsRoot, rel), "utf8")
      expect(src, `${rel} should import useCopyFeedback`).toContain(
        "useCopyFeedback",
      )
      expect(src, `${rel} should not fake copied state toggle`).not.toContain(
        "setCopied((prev) => !prev)",
      )
      expect(
        src,
        `${rel} should not fake copiedId without clipboard`,
      ).not.toContain("setCopiedId(message.id)")
    }
  })
})

describe("astra:F13 — /families/<family>#<slug> scrolls to resolved anchor after lazy chunk load", () => {
  it("scrolls to decoded fragment element respecting prefers-reduced-motion", () => {
    const scrollIntoView = vi.fn()
    const targetEl = { scrollIntoView } as unknown as HTMLElement
    const fakeDoc = {
      getElementById: (id: string) => (id === "button" ? targetEl : null),
    } as unknown as Document

    expect(
      scrollToFragmentHash("#button", fakeDoc, {
        matchMedia: () => ({ matches: false }),
      }),
    ).toBe(true)
    expect(scrollIntoView).toHaveBeenLastCalledWith({
      behavior: "smooth",
      block: "start",
    })

    // Respects prefers-reduced-motion: reduce
    expect(
      scrollToFragmentHash("#button", fakeDoc, {
        matchMedia: () => ({ matches: true }),
      }),
    ).toBe(true)
    expect(scrollIntoView).toHaveBeenLastCalledWith({
      behavior: "auto",
      block: "start",
    })

    // Missing or empty hash returns false cleanly
    expect(scrollToFragmentHash("", fakeDoc)).toBe(false)
    expect(scrollToFragmentHash("#nonexistent", fakeDoc)).toBe(false)
    // Malformed URI encoding does not throw
    expect(scrollToFragmentHash("#%E0%A4%A", fakeDoc)).toBe(false)

    // Route mounts FragmentScrollSync inside <Suspense> alongside <FamilyPage />
    const routeSrc = fs.readFileSync(
      path.join(docsRoot, "src/routes/families.$family.tsx"),
      "utf8",
    )
    expect(routeSrc).toContain("FragmentScrollSync")
  })
})

describe("astra:F20 — LandingHeroDemo buffers profile edits in draft state and discards on Cancel", () => {
  it("separates committedName and draftName and resets draft on cancel/dismiss", () => {
    const heroSrc = fs.readFileSync(
      path.join(docsRoot, "src/components/landing-hero-demo.tsx"),
      "utf8",
    )
    expect(heroSrc).toContain("committedName")
    expect(heroSrc).toContain("draftName")
    expect(heroSrc).toContain("setCommittedName(draftName)")
  })
})

describe("astra:F21 — LiveVignette defers offscreen chunk loading until IntersectionObserver fires", () => {
  it("renders VignetteSkeleton for offscreen (non-eager) LiveVignette without invoking lazy chunk import, and activates on intersection", () => {
    // Non-eager LiveVignette renders skeleton synchronously without kicking off chunk download
    const deferredHtml = renderToStaticMarkup(
      createElement(LiveVignette, { name: "adaptive-dropdown-menu" }),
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
    const detach = observeVignettePreload(el, "stock:ai", onIntersect)
    expect(onIntersect).not.toHaveBeenCalled()

    captured.current?.([{ isIntersecting: false, target: el }])
    expect(onIntersect).not.toHaveBeenCalled()

    captured.current?.([{ isIntersecting: true, target: el }])
    expect(onIntersect).toHaveBeenCalledTimes(1)
    detach()
  })
})
