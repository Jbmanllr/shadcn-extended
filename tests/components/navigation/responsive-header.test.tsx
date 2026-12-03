import { Profiler, useRef, useState } from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveHeader,
  ResponsiveHeaderActions,
  ResponsiveHeaderBar,
  ResponsiveHeaderBrand,
  ResponsiveHeaderInset,
  ResponsiveHeaderNav,
  ResponsiveHeaderNavIndicator,
  ResponsiveHeaderNavItem,
  ResponsiveHeaderNavLink,
  ResponsiveHeaderNavList,
  ResponsiveHeaderProvider,
  useResponsiveHeaderLayout,
  useResponsiveHeaderScroll,
  type NavIndicatorState,
} from "@/components/ui/responsive-header"
import {
  useHeaderRetractionLock,
  useHeaderRetractionLockContext,
} from "@/lib/header-retraction-lock-context"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  nextFrames,
  parsePx,
  resetEmulation,
  scrollElementTo as scrollContainerTo,
  scrollWindowTo,
} from "../../setup/browser-helpers"

interface LayoutShiftAttribution {
  readonly node: Node | null
  readonly previousRect: DOMRectReadOnly
  readonly currentRect: DOMRectReadOnly
}

interface LayoutShiftEntry extends PerformanceEntry {
  readonly value: number
  readonly hadRecentInput: boolean
  readonly sources?: readonly LayoutShiftAttribution[]
}

const activeHydratedRoots: Root[] = []
const activeContainers: HTMLElement[] = []

afterEach(async () => {
  vi.restoreAllMocks()

  while (activeHydratedRoots.length > 0) {
    activeHydratedRoots.pop()?.unmount()
  }
  while (activeContainers.length > 0) {
    activeContainers.pop()?.remove()
  }

  window.scrollTo({ top: 0, behavior: "instant" })
  await resetEmulation()
  await page.viewport(1280, 800)
  await nextFrames(2)
})

describe("ResponsiveHeader in Playwright Chromium", () => {
  it("achieves 0 page-content CLS via PerformanceObserver across overlay morph-pill and inline scrolling density transitions while keeping outer <header> free of containing-block CSS", async () => {
    await emulateFineDesktop(1280, 800)

    const recordedEntries: LayoutShiftEntry[] = []
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as LayoutShiftEntry[]) {
        if (!entry.hadRecentInput) {
          recordedEntries.push(entry)
        }
      }
    })
    observer.observe({ type: "layout-shift", buffered: false })

    const countContentCls = (insetEl: HTMLElement): number => {
      let cls = 0
      for (const entry of recordedEntries) {
        const sources = entry.sources ?? []
        const shiftedContent =
          sources.length === 0 ||
          sources.some(
            (source) =>
              source.node !== null &&
              (source.node === insetEl || insetEl.contains(source.node)),
          )
        if (shiftedContent) {
          cls += entry.value
        }
      }
      return cls
    }

    try {
      const { rerender } = await render(
        <ResponsiveHeaderProvider
          preset="morph-pill"
          density={{ atTop: "lg", scrolled: "sm" }}
        >
          <ResponsiveHeader data-testid="header">
            <ResponsiveHeaderBar data-testid="bar">
              <ResponsiveHeaderBrand>Acme</ResponsiveHeaderBrand>
              <ResponsiveHeaderNav aria-label="Primary">
                <ResponsiveHeaderNavList>
                  <ResponsiveHeaderNavItem>
                    <ResponsiveHeaderNavLink href="#hero" active>
                      Overview
                    </ResponsiveHeaderNavLink>
                  </ResponsiveHeaderNavItem>
                  <ResponsiveHeaderNavItem>
                    <ResponsiveHeaderNavLink href="#features">
                      Features
                    </ResponsiveHeaderNavLink>
                  </ResponsiveHeaderNavItem>
                </ResponsiveHeaderNavList>
              </ResponsiveHeaderNav>
              <ResponsiveHeaderActions>
                <Button size="sm">Sign in</Button>
              </ResponsiveHeaderActions>
            </ResponsiveHeaderBar>
          </ResponsiveHeader>
          <ResponsiveHeaderInset data-testid="inset">
            <main data-testid="main">
              <section id="hero" style={{ height: 600 }}>
                <h1>Hero section</h1>
              </section>
              <section id="features" style={{ height: 1800 }}>
                <h2>Features</h2>
              </section>
            </main>
          </ResponsiveHeaderInset>
        </ResponsiveHeaderProvider>,
      )

      await nextFrames(3)
      // Discard any initial mount entries before measuring scroll morph CLS
      recordedEntries.length = 0

      const header = page.getByTestId("header").element() as HTMLElement
      const inset = page.getByTestId("inset").element() as HTMLElement
      const bar = page.getByTestId("bar").element() as HTMLElement
      const backdrop = bar.querySelector<HTMLElement>(
        '[data-slot="responsive-header-backdrop"]',
      )
      expect(backdrop).not.toBeNull()

      // Outer <header> architectural invariants
      const headerStyle = getComputedStyle(header)
      expect(headerStyle.zIndex).toBe("40")
      expect(headerStyle.pointerEvents).toBe("none")
      expect(headerStyle.transform).toBe("none")
      expect(headerStyle.backdropFilter).toBe("none")
      expect(headerStyle.willChange).toBe("auto")
      expect(headerStyle.contain).toBe("none")
      expect(parsePx(headerStyle.height)).toBe(0)

      // Overlay flow: main starts at y = 0 behind transparent hero header
      const main = page.getByTestId("main").element() as HTMLElement
      expect(Math.round(main.getBoundingClientRect().top)).toBe(0)

      // At top: transparent fill, constant blur on opacity-0 backdrop
      expect(header.getAttribute("data-chrome")).toBe("full")
      expect(header.getAttribute("data-fill")).toBe("transparent")
      expect(header.getAttribute("data-density")).toBe("lg")
      expect(backdrop?.getAttribute("aria-hidden")).toBe("true")
      expect(getComputedStyle(backdrop!).backdropFilter).toContain("blur")

      // Scroll down to morph into floating glass pill with "sm" density
      await scrollWindowTo(160)
      await expect
        .element(page.getByTestId("header"))
        .toHaveAttribute("data-scrolled", "")
      expect(header.getAttribute("data-chrome")).toBe("pill")
      expect(header.getAttribute("data-fill")).toBe("glass")
      expect(header.getAttribute("data-border")).toBe("hairline")
      expect(header.getAttribute("data-shadow")).toBe("md")
      expect(header.getAttribute("data-top-offset")).toBe("md")
      expect(header.getAttribute("data-density")).toBe("sm")

      // Inner bar has bounded max-width and bounded border-radius (1.5rem = 24px, never 9999px)
      const barStyle = getComputedStyle(bar)
      expect(barStyle.pointerEvents).toBe("auto")
      expect(barStyle.isolation).toBe("isolate")
      await expect
        .poll(() => parsePx(getComputedStyle(bar).borderTopLeftRadius))
        .toBeGreaterThanOrEqual(20)
      const radiusPx = parsePx(getComputedStyle(bar).borderTopLeftRadius)
      expect(radiusPx).toBeLessThan(100)
      expect(barStyle.maxWidth).not.toBe("none")
      await expect
        .poll(() => bar.getBoundingClientRect().width)
        .toBeLessThan(1280)
      expect(getComputedStyle(backdrop!).backdropFilter).toContain("blur")

      // Scroll back to top
      await scrollWindowTo(0)
      await expect
        .element(page.getByTestId("header"))
        .not.toHaveAttribute("data-scrolled")
      await nextFrames(3)

      // Zero page-content CLS across overlay morph-pill scroll & un-morph
      expect(countContentCls(inset)).toBe(0)
      expect(Math.round(main.getBoundingClientRect().top)).toBe(0)

      // Inline flow with scrolling density change locks outer track height to atTop ("lg" = 64px) -> 0 CLS
      await rerender(
        <ResponsiveHeaderProvider
          preset="solid"
          flow="inline"
          density={{ atTop: "lg", scrolled: "sm" }}
        >
          <ResponsiveHeader data-testid="header">
            <ResponsiveHeaderBar data-testid="bar">
              <ResponsiveHeaderBrand>Acme</ResponsiveHeaderBrand>
            </ResponsiveHeaderBar>
          </ResponsiveHeader>
          <ResponsiveHeaderInset data-testid="inset">
            <main data-testid="main">
              <div style={{ height: 2200 }}>Content</div>
            </main>
          </ResponsiveHeaderInset>
        </ResponsiveHeaderProvider>,
      )

      await nextFrames(3)
      // Reset CLS accumulator after the deliberate overlay -> inline test harness swap
      recordedEntries.length = 0
      const inlineHeader = page.getByTestId("header").element() as HTMLElement
      const inlineInset = page.getByTestId("inset").element() as HTMLElement
      const inlineMain = page.getByTestId("main").element() as HTMLElement
      const initialMainTop = Math.round(inlineMain.getBoundingClientRect().top)
      const initialHeaderHeight = Math.round(
        inlineHeader.getBoundingClientRect().height,
      )
      expect(initialHeaderHeight).toBe(64)
      expect(initialMainTop).toBe(64)

      await scrollWindowTo(160)
      await expect
        .element(page.getByTestId("header"))
        .toHaveAttribute("data-density", "sm")
      expect(Math.round(inlineHeader.getBoundingClientRect().height)).toBe(64)

      await scrollWindowTo(0)
      await nextFrames(2)
      expect(Math.round(inlineMain.getBoundingClientRect().top)).toBe(64)

      // Zero page-content CLS across inline scrolling density transitions
      expect(countContentCls(inlineInset)).toBe(0)
    } finally {
      observer.disconnect()
    }
  })

  it("causes 0 per-pixel React re-renders and 0 ResponsiveHeaderInset re-renders during scroll while updating opt-in --header-scroll-* CSS vars", async () => {
    let headerRenderCount = 0
    let insetRenderCount = 0

    function HeaderScrollProbe() {
      const scroll = useResponsiveHeaderScroll()
      headerRenderCount += 1
      return (
        <span data-testid="header-scrolled-state">
          {scroll.scrolled ? "scrolled" : "top"}
        </span>
      )
    }

    function InsetProbe() {
      const layout = useResponsiveHeaderLayout()
      insetRenderCount += 1
      return (
        <output
          data-testid="inset-layout"
          data-behavior={layout.behavior}
          data-flow={layout.flow}
        >
          {layout.behavior}
        </output>
      )
    }

    function Harness() {
      const boxRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={boxRef}
          data-testid="scroll-container"
          style={{ height: 360, overflowY: "auto" }}
        >
          <ResponsiveHeaderProvider
            preset="morph-pill"
            container={boxRef}
            scrollThreshold={{ enter: 40, exit: 10 }}
            range={{ start: 0, end: 200 }}
            scrollCssVars
          >
            <ResponsiveHeader data-testid="header">
              <ResponsiveHeaderBar>
                <ResponsiveHeaderBrand>Acme</ResponsiveHeaderBrand>
                <HeaderScrollProbe />
              </ResponsiveHeaderBar>
            </ResponsiveHeader>
            <ResponsiveHeaderInset data-testid="inset">
              <InsetProbe />
              <div style={{ height: 1600 }} />
            </ResponsiveHeaderInset>
          </ResponsiveHeaderProvider>
        </div>
      )
    }

    await render(<Harness />)
    await nextFrames(3)

    const container = page
      .getByTestId("scroll-container")
      .element() as HTMLDivElement
    const header = page.getByTestId("header").element() as HTMLElement

    const baselineHeaderRenders = headerRenderCount
    const baselineInsetRenders = insetRenderCount

    // Scroll below enter threshold (40px): 0 React re-renders on header or inset
    await scrollContainerTo(container, 12)
    await scrollContainerTo(container, 24)
    await scrollContainerTo(container, 36)
    expect(headerRenderCount).toBe(baselineHeaderRenders)
    expect(insetRenderCount).toBe(baselineInsetRenders)
    expect(header.style.getPropertyValue("--header-scroll-y")).toBe("36px")

    // Cross enter threshold -> exactly 1 discrete header render, 0 inset renders
    await scrollContainerTo(container, 50)
    await expect
      .element(page.getByTestId("header"))
      .toHaveAttribute("data-scrolled", "")
    const afterEnterHeaderRenders = headerRenderCount
    expect(afterEnterHeaderRenders).toBe(baselineHeaderRenders + 1)
    expect(insetRenderCount).toBe(baselineInsetRenders)

    // Continue scrolling across many pixel steps -> 0 additional re-renders
    await scrollContainerTo(container, 100)
    await scrollContainerTo(container, 150)
    await scrollContainerTo(container, 200)
    await scrollContainerTo(container, 320)
    expect(headerRenderCount).toBe(afterEnterHeaderRenders)
    expect(insetRenderCount).toBe(baselineInsetRenders)
    expect(header.style.getPropertyValue("--header-scroll-progress")).toBe("1")
  })

  it("decouples container sizing from neutral density and enforces opt-in Header Density with >= 44px coarse tap targets", async () => {
    await emulateFineDesktop(1280, 800)

    const { rerender } = await render(
      <ResponsiveHeader data-testid="header">
        <ResponsiveHeaderBar data-testid="bar" className="h-24 max-w-4xl">
          <ResponsiveHeaderBrand data-testid="brand">
            Acme
          </ResponsiveHeaderBrand>
          <ResponsiveHeaderNav aria-label="Primary">
            <ResponsiveHeaderNavList>
              <ResponsiveHeaderNavItem>
                <ResponsiveHeaderNavLink data-testid="link" href="#docs">
                  <svg
                    data-testid="icon"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                  >
                    <circle cx="8" cy="8" r="6" />
                  </svg>
                  Docs
                </ResponsiveHeaderNavLink>
              </ResponsiveHeaderNavItem>
            </ResponsiveHeaderNavList>
          </ResponsiveHeaderNav>
        </ResponsiveHeaderBar>
      </ResponsiveHeader>,
    )

    await nextFrames(2)

    const header = page.getByTestId("header").element() as HTMLElement
    const bar = page.getByTestId("bar").element() as HTMLElement
    const link = page.getByTestId("link").element() as HTMLAnchorElement
    const icon = page.getByTestId("icon").element() as SVGElement

    // Omitting density -> no data-density, container h-24 (96px) does not scale text/icons/controls
    expect(header.hasAttribute("data-density")).toBe(false)
    expect(Math.round(bar.getBoundingClientRect().height)).toBe(96)
    expect(parsePx(getComputedStyle(link).fontSize)).toBe(14)
    expect(Math.round(link.getBoundingClientRect().height)).toBe(36)
    expect(Math.round(icon.getBoundingClientRect().width)).toBe(16)

    // Opt into density="xs" with a per-slot text override on a second link
    await rerender(
      <ResponsiveHeader data-testid="header" density="xs">
        <ResponsiveHeaderBar data-testid="bar">
          <ResponsiveHeaderBrand data-testid="brand">
            Acme
          </ResponsiveHeaderBrand>
          <ResponsiveHeaderNav aria-label="Primary">
            <ResponsiveHeaderNavList>
              <ResponsiveHeaderNavItem>
                <ResponsiveHeaderNavLink data-testid="link" href="#docs">
                  <svg
                    data-testid="icon"
                    viewBox="0 0 16 16"
                    aria-hidden="true"
                  >
                    <circle cx="8" cy="8" r="6" />
                  </svg>
                  Docs
                </ResponsiveHeaderNavLink>
              </ResponsiveHeaderNavItem>
              <ResponsiveHeaderNavItem>
                <ResponsiveHeaderNavLink
                  data-testid="override-link"
                  href="#blog"
                  className="text-base"
                >
                  Blog
                </ResponsiveHeaderNavLink>
              </ResponsiveHeaderNavItem>
            </ResponsiveHeaderNavList>
          </ResponsiveHeaderNav>
        </ResponsiveHeaderBar>
      </ResponsiveHeader>,
    )

    await nextFrames(2)

    expect(header.getAttribute("data-density")).toBe("xs")
    await expect
      .poll(() => Math.round(bar.getBoundingClientRect().height))
      .toBe(44)
    expect(parsePx(getComputedStyle(link).fontSize)).toBe(12)
    expect(Math.round(link.getBoundingClientRect().height)).toBe(28)
    expect(Math.round(icon.getBoundingClientRect().width)).toBe(14)

    // Per-slot override wins cleanly
    const overrideLink = page
      .getByTestId("override-link")
      .element() as HTMLAnchorElement
    expect(parsePx(getComputedStyle(overrideLink).fontSize)).toBe(16)

    // Zero transform: scale() anywhere (matrix scale factors strictly 1)
    for (const el of [header, bar, link]) {
      const transform = getComputedStyle(el).transform
      if (transform !== "none") {
        const matrix = new DOMMatrixReadOnly(transform)
        expect(matrix.a).toBe(1)
        expect(matrix.d).toBe(1)
      }
    }

    // Coarse-pointer tap target expansion >= 44px on nav links even in "xs" density
    await emulateCoarseTouch(390, 844)
    const afterStyle = getComputedStyle(link, "::after")
    expect(parsePx(afterStyle.minHeight)).toBeGreaterThanOrEqual(44)
    expect(parsePx(afterStyle.minWidth)).toBeGreaterThanOrEqual(44)
  })

  it("coordinates accessible retraction (inert without aria-hidden), hasFocusWithin, HeaderRetractionLockContext, and explicit retractionLocked", async () => {
    function LockChild({ active }: { readonly active: boolean }) {
      useHeaderRetractionLock(active)
      const lockCtx = useHeaderRetractionLockContext()
      return (
        <span
          data-testid="inside-lock-probe"
          data-position-method={lockCtx?.positionMethod ?? "none"}
        />
      )
    }

    function SiblingLockProbe() {
      const lockCtx = useHeaderRetractionLockContext()
      return (
        <span
          data-testid="sibling-lock-probe"
          data-has-lock={String(lockCtx !== null)}
        />
      )
    }

    function Harness() {
      const boxRef = useRef<HTMLDivElement | null>(null)
      const [contextLocked, setContextLocked] = useState(false)
      const [explicitLocked, setExplicitLocked] = useState(false)

      return (
        <div>
          <button
            type="button"
            data-testid="toggle-context-lock"
            onClick={() => setContextLocked((prev) => !prev)}
          >
            Context lock
          </button>
          <button
            type="button"
            data-testid="toggle-explicit-lock"
            onClick={() => setExplicitLocked((prev) => !prev)}
          >
            Explicit lock
          </button>
          <button type="button" data-testid="outside-focus">
            Outside
          </button>
          <div
            ref={boxRef}
            data-testid="scroll-box"
            style={{ height: 360, overflowY: "auto" }}
          >
            <ResponsiveHeaderProvider
              behavior="retractable"
              container={boxRef}
              retract={{ threshold: 60, hideDelta: 10, showDelta: 8 }}
              retractionLocked={explicitLocked}
            >
              <ResponsiveHeader data-testid="header">
                <ResponsiveHeaderBar data-testid="bar">
                  <ResponsiveHeaderNav aria-label="Main">
                    <ResponsiveHeaderNavList>
                      <ResponsiveHeaderNavItem>
                        <ResponsiveHeaderNavLink
                          data-testid="header-link"
                          href="#a"
                          onClick={(e) => e.preventDefault()}
                        >
                          Home
                        </ResponsiveHeaderNavLink>
                      </ResponsiveHeaderNavItem>
                    </ResponsiveHeaderNavList>
                  </ResponsiveHeaderNav>
                  <LockChild active={contextLocked} />
                </ResponsiveHeaderBar>
              </ResponsiveHeader>
              <ResponsiveHeaderInset>
                <SiblingLockProbe />
                <div style={{ height: 1800 }} />
              </ResponsiveHeaderInset>
            </ResponsiveHeaderProvider>
          </div>
        </div>
      )
    }

    await render(<Harness />)
    await nextFrames(2)

    const box = page.getByTestId("scroll-box").element() as HTMLDivElement
    const header = page.getByTestId("header").element() as HTMLElement
    const bar = page.getByTestId("bar").element() as HTMLElement

    // HeaderRetractionLockContext is provided only inside <ResponsiveHeader> with positionMethod="fixed"
    expect(
      page
        .getByTestId("inside-lock-probe")
        .element()
        .getAttribute("data-position-method"),
    ).toBe("fixed")
    expect(
      page
        .getByTestId("sibling-lock-probe")
        .element()
        .getAttribute("data-has-lock"),
    ).toBe("false")

    // Scroll down past threshold -> retracts with inert (never aria-hidden)
    await scrollContainerTo(box, 40)
    await scrollContainerTo(box, 90)
    await scrollContainerTo(box, 140)
    await expect
      .element(page.getByTestId("header"))
      .toHaveAttribute("data-retracted", "")
    expect(header.inert).toBe(true)
    expect(header.hasAttribute("inert")).toBe(true)
    expect(header.hasAttribute("aria-hidden")).toBe(false)
    expect(getComputedStyle(bar).pointerEvents).toBe("none")

    // Scroll up -> reveals
    await scrollContainerTo(box, 100)
    await expect
      .element(page.getByTestId("header"))
      .not.toHaveAttribute("data-retracted")
    expect(header.inert).toBe(false)
    expect(getComputedStyle(bar).pointerEvents).toBe("auto")

    // Focus inside header -> prevents retraction via hasFocusWithin
    const headerLink = page
      .getByTestId("header-link")
      .element() as HTMLAnchorElement
    headerLink.focus()
    await nextFrames(2)
    expect(header.hasAttribute("data-locked")).toBe(true)

    await scrollContainerTo(box, 200)
    await scrollContainerTo(box, 260)
    expect(header.hasAttribute("data-retracted")).toBe(false)
    expect(header.inert).toBe(false)

    // Blur to outside button and acquire context lock -> prevents retraction
    ;(page.getByTestId("outside-focus").element() as HTMLButtonElement).focus()
    await userEvent.click(page.getByTestId("toggle-context-lock"))
    await nextFrames(2)
    expect(header.hasAttribute("data-locked")).toBe(true)

    await scrollContainerTo(box, 340)
    await scrollContainerTo(box, 420)
    expect(header.hasAttribute("data-retracted")).toBe(false)

    // Release context lock, enable explicit retractionLocked -> still locked
    await userEvent.click(page.getByTestId("toggle-explicit-lock"))
    await userEvent.click(page.getByTestId("toggle-context-lock"))
    await nextFrames(2)
    expect(header.hasAttribute("data-locked")).toBe(true)

    await scrollContainerTo(box, 500)
    expect(header.hasAttribute("data-retracted")).toBe(false)

    // Release explicit lock and scroll down -> retracts
    await userEvent.click(page.getByTestId("toggle-explicit-lock"))
    await nextFrames(2)
    await scrollContainerTo(box, 580)
    await scrollContainerTo(box, 640)
    await expect
      .element(page.getByTestId("header"))
      .toHaveAttribute("data-retracted", "")
    expect(header.inert).toBe(true)
  })

  it("drives native ::before Nav Indicator with zero re-renders and switches to <nav> reference frame with isolated leaf re-renders when <ResponsiveHeaderNavIndicator> is mounted", async () => {
    await emulateFineDesktop(1280, 800)

    const nativeEvents: NavIndicatorState[] = []
    let nativeNavRenders = 0

    function NativeHarness() {
      return (
        <div>
          <button type="button" data-testid="outside">
            Outside
          </button>
          <ResponsiveHeader>
            <ResponsiveHeaderBar>
              <Profiler
                id="native-nav"
                onRender={() => {
                  nativeNavRenders += 1
                }}
              >
                <ResponsiveHeaderNav
                  aria-label="Primary"
                  onIndicatorChange={(state) => nativeEvents.push(state)}
                >
                  <ResponsiveHeaderNavList data-testid="native-list">
                    <ResponsiveHeaderNavItem>
                      <ResponsiveHeaderNavLink
                        data-testid="native-a"
                        href="#a"
                        onClick={(e) => e.preventDefault()}
                      >
                        Overview
                      </ResponsiveHeaderNavLink>
                    </ResponsiveHeaderNavItem>
                    <ResponsiveHeaderNavItem>
                      <ResponsiveHeaderNavLink
                        data-testid="native-b"
                        href="#b"
                        onClick={(e) => e.preventDefault()}
                      >
                        Documentation
                      </ResponsiveHeaderNavLink>
                    </ResponsiveHeaderNavItem>
                  </ResponsiveHeaderNavList>
                </ResponsiveHeaderNav>
              </Profiler>
            </ResponsiveHeaderBar>
          </ResponsiveHeader>
        </div>
      )
    }

    const { unmount } = await render(<NativeHarness />)
    await nextFrames(2)

    const rendersBeforeHover = nativeNavRenders
    const nativeList = page.getByTestId("native-list").element() as HTMLElement

    await userEvent.hover(page.getByTestId("native-a"))
    await nextFrames(3)
    expect(nativeList.hasAttribute("data-indicator-visible")).toBe(true)
    expect(nativeEvents.some((s) => s.visible && s.reason === "pointer")).toBe(
      true,
    )

    await userEvent.hover(page.getByTestId("native-b"))
    await nextFrames(3)
    expect(nativeNavRenders).toBe(rendersBeforeHover)

    await userEvent.hover(page.getByTestId("outside"))
    await unmount()

    // Custom <ResponsiveHeaderNavIndicator> mounted inside <ResponsiveHeaderNav> outside <ul>
    let customListSiblingRenders = 0
    let customLeafRenders = 0

    function CustomListSibling() {
      customListSiblingRenders += 1
      return (
        <ResponsiveHeaderNavList data-testid="custom-list">
          <ResponsiveHeaderNavItem>
            <ResponsiveHeaderNavLink
              data-testid="custom-a"
              href="#a"
              active
              onClick={(e) => e.preventDefault()}
            >
              Overview
            </ResponsiveHeaderNavLink>
          </ResponsiveHeaderNavItem>
          <ResponsiveHeaderNavItem>
            <ResponsiveHeaderNavLink
              data-testid="custom-b"
              href="#b"
              onClick={(e) => e.preventDefault()}
            >
              Pricing
            </ResponsiveHeaderNavLink>
          </ResponsiveHeaderNavItem>
        </ResponsiveHeaderNavList>
      )
    }

    function CustomIndicatorHarness() {
      return (
        <div>
          <button type="button" data-testid="outside-custom">
            Outside
          </button>
          <ResponsiveHeader>
            <ResponsiveHeaderBar>
              <ResponsiveHeaderNav
                data-testid="custom-nav"
                aria-label="Custom"
                indicatorActivePolicy="rest"
              >
                <CustomListSibling />
                <Profiler
                  id="custom-leaf"
                  onRender={() => {
                    customLeafRenders += 1
                  }}
                >
                  <ResponsiveHeaderNavIndicator
                    data-testid="custom-indicator"
                    render={(props, state) => (
                      <span
                        {...props}
                        data-custom-reason={state.reason}
                        data-custom-w={
                          state.rect ? String(Math.round(state.rect.width)) : ""
                        }
                      />
                    )}
                  />
                </Profiler>
              </ResponsiveHeaderNav>
            </ResponsiveHeaderBar>
          </ResponsiveHeader>
        </div>
      )
    }

    await render(<CustomIndicatorHarness />)
    await nextFrames(3)

    const customNav = page.getByTestId("custom-nav").element() as HTMLElement
    const customList = page.getByTestId("custom-list").element() as HTMLElement
    const customIndicator = page
      .getByTestId("custom-indicator")
      .element() as HTMLElement

    // <ul> ::before is disabled and measurement moved to <nav>
    expect(getComputedStyle(customList, "::before").content).toBe("none")
    expect(customList.hasAttribute("data-indicator-visible")).toBe(false)
    expect(customNav.hasAttribute("data-indicator-visible")).toBe(true)
    expect(customIndicator.hasAttribute("data-visible")).toBe(true)
    expect(customIndicator.getAttribute("data-custom-reason")).toBe("active")
    expect(customIndicator.getAttribute("aria-hidden")).toBe("true")

    const siblingRendersSettled = customListSiblingRenders
    const leafRendersSettled = customLeafRenders

    await userEvent.hover(page.getByTestId("custom-b"))
    await nextFrames(3)

    expect(customIndicator.getAttribute("data-custom-reason")).toBe("pointer")
    // Re-renders are isolated strictly to <ResponsiveHeaderNavIndicator> leaf
    expect(customListSiblingRenders).toBe(siblingRendersSettled)
    expect(customLeafRenders).toBeGreaterThan(leafRendersSettled)

    // Leave returns indicator to resting active link
    await userEvent.hover(page.getByTestId("outside-custom"))
    await nextFrames(3)
    expect(customIndicator.getAttribute("data-custom-reason")).toBe("active")
  })

  it("re-attaches Nav Indicator cleanly across dynamic <ResponsiveHeaderNavList> mount/remount/unmount and dynamic <ResponsiveHeaderNavIndicator> toggles", async () => {
    await emulateFineDesktop(1280, 800)

    function DynamicNavHarness() {
      const [showList, setShowList] = useState(false)
      const [listKey, setListKey] = useState(1)
      const [showCustomIndicator, setShowCustomIndicator] = useState(false)

      return (
        <div>
          <button
            type="button"
            data-testid="toggle-list"
            onClick={() => setShowList((prev) => !prev)}
          >
            Toggle list
          </button>
          <button
            type="button"
            data-testid="swap-list"
            onClick={() => setListKey((prev) => prev + 1)}
          >
            Swap list
          </button>
          <button
            type="button"
            data-testid="toggle-custom-indicator"
            onClick={() => setShowCustomIndicator((prev) => !prev)}
          >
            Toggle custom indicator
          </button>
          <ResponsiveHeader>
            <ResponsiveHeaderBar>
              <ResponsiveHeaderNav
                data-testid="dynamic-nav"
                aria-label="Dynamic"
                indicatorActivePolicy="rest"
              >
                {showList ? (
                  <ResponsiveHeaderNavList
                    key={listKey}
                    data-testid={`dynamic-list-${listKey}`}
                  >
                    <ResponsiveHeaderNavItem>
                      <ResponsiveHeaderNavLink
                        data-testid="dynamic-a"
                        href="#a"
                        active
                        onClick={(e) => e.preventDefault()}
                      >
                        Overview
                      </ResponsiveHeaderNavLink>
                    </ResponsiveHeaderNavItem>
                    <ResponsiveHeaderNavItem>
                      <ResponsiveHeaderNavLink
                        data-testid="dynamic-b"
                        href="#b"
                        onClick={(e) => e.preventDefault()}
                      >
                        Pricing
                      </ResponsiveHeaderNavLink>
                    </ResponsiveHeaderNavItem>
                  </ResponsiveHeaderNavList>
                ) : null}
                {showCustomIndicator ? (
                  <ResponsiveHeaderNavIndicator data-testid="dynamic-custom-indicator" />
                ) : null}
              </ResponsiveHeaderNav>
            </ResponsiveHeaderBar>
          </ResponsiveHeader>
        </div>
      )
    }

    await render(<DynamicNavHarness />)
    await nextFrames(2)

    const nav = page.getByTestId("dynamic-nav").element() as HTMLElement

    // 1. Mount <ResponsiveHeaderNavList> dynamically after <ResponsiveHeaderNav> mounted empty
    await userEvent.click(page.getByTestId("toggle-list"))
    await nextFrames(3)

    const list1 = page.getByTestId("dynamic-list-1").element() as HTMLElement
    expect(list1.hasAttribute("data-indicator-visible")).toBe(true)

    await userEvent.hover(page.getByTestId("dynamic-b"))
    await nextFrames(3)
    const widthB = list1.style.getPropertyValue("--nav-indicator-w")
    expect(widthB).not.toBe("")

    // 2. Swap DOM node via key -> re-attaches cleanly to the new <ul>
    await userEvent.click(page.getByTestId("swap-list"))
    await nextFrames(3)

    const list2 = page.getByTestId("dynamic-list-2").element() as HTMLElement
    expect(list2.hasAttribute("data-indicator-visible")).toBe(true)

    // 3. Dynamically mount <ResponsiveHeaderNavIndicator> -> moves measurement frame to <nav>
    await userEvent.click(page.getByTestId("toggle-custom-indicator"))
    await nextFrames(3)

    const customIndicator = page
      .getByTestId("dynamic-custom-indicator")
      .element() as HTMLElement
    expect(list2.hasAttribute("data-indicator-visible")).toBe(false)
    expect(nav.hasAttribute("data-indicator-visible")).toBe(true)
    expect(customIndicator.hasAttribute("data-visible")).toBe(true)

    // 4. Dynamically unmount <ResponsiveHeaderNavIndicator> -> restores measurement frame to <ul>
    await userEvent.click(page.getByTestId("toggle-custom-indicator"))
    await nextFrames(3)

    expect(nav.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list2.hasAttribute("data-indicator-visible")).toBe(true)

    // 5. Unmount <ResponsiveHeaderNavList> cleanly
    await userEvent.click(page.getByTestId("toggle-list"))
    await nextFrames(2)
    expect(nav.hasAttribute("data-indicator-visible")).toBe(false)
  })

  it("preserves focus Retraction Lock across Breakpoint transitions while focus remains inside <header>", async () => {
    await page.viewport(1280, 800)

    await render(
      <ResponsiveHeaderProvider
        preset={{ base: "solid", md: "morph-pill" }}
        behavior="retractable"
      >
        <ResponsiveHeader data-testid="focus-bp-header">
          <ResponsiveHeaderBar>
            <ResponsiveHeaderNav aria-label="Main">
              <ResponsiveHeaderNavList>
                <ResponsiveHeaderNavItem>
                  <ResponsiveHeaderNavLink
                    data-testid="focus-bp-link"
                    href="#a"
                    onClick={(e) => e.preventDefault()}
                  >
                    Docs
                  </ResponsiveHeaderNavLink>
                </ResponsiveHeaderNavItem>
              </ResponsiveHeaderNavList>
            </ResponsiveHeaderNav>
          </ResponsiveHeaderBar>
        </ResponsiveHeader>
      </ResponsiveHeaderProvider>,
    )

    await nextFrames(2)
    const header = page.getByTestId("focus-bp-header").element() as HTMLElement
    const link = page
      .getByTestId("focus-bp-link")
      .element() as HTMLAnchorElement

    expect(header.getAttribute("data-preset")).toBe("morph-pill")
    link.focus()
    await nextFrames(2)
    expect(header.hasAttribute("data-locked")).toBe(true)

    // Cross Breakpoint while focus remains on the link inside <header>
    await page.viewport(390, 844)
    await nextFrames(3)
    expect(header.getAttribute("data-preset")).toBe("solid")
    expect(document.activeElement).toBe(link)
    expect(header.hasAttribute("data-locked")).toBe(true)
  })

  it("exposes local --header-scroll-padding-top without mutating <html>, respects prefers-reduced-motion, supports useRender, adapts across Breakpoints, hydrates cleanly, and passes axe-core with 0 violations", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. SSR hydration parity check
    await page.viewport(1280, 800)
    const ssrElement = (
      <ResponsiveHeaderProvider preset="morph-pill">
        <ResponsiveHeader>
          <ResponsiveHeaderBar>
            <ResponsiveHeaderBrand render={<a href="#home" />}>
              Acme
            </ResponsiveHeaderBrand>
            <ResponsiveHeaderNav aria-label="Primary">
              <ResponsiveHeaderNavList>
                <ResponsiveHeaderNavItem>
                  <ResponsiveHeaderNavLink href="#docs" active>
                    Docs
                  </ResponsiveHeaderNavLink>
                </ResponsiveHeaderNavItem>
              </ResponsiveHeaderNavList>
            </ResponsiveHeaderNav>
          </ResponsiveHeaderBar>
        </ResponsiveHeader>
        <ResponsiveHeaderInset
          render={(props, state) => (
            <main {...props} data-render-flow={state.flow}>
              <h1>Welcome</h1>
            </main>
          )}
        />
      </ResponsiveHeaderProvider>
    )

    const hydrateHost = document.createElement("div")
    hydrateHost.innerHTML = renderToString(ssrElement)
    document.body.appendChild(hydrateHost)
    activeContainers.push(hydrateHost)
    const root = hydrateRoot(hydrateHost, ssrElement)
    activeHydratedRoots.push(root)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    // Local --header-scroll-padding-top exposed on header & inset without mutating <html>
    const hydratedHeader = hydrateHost.querySelector<HTMLElement>(
      '[data-slot="responsive-header"]',
    )!
    const hydratedInset = hydrateHost.querySelector<HTMLElement>(
      '[data-slot="responsive-header-inset"]',
    )!
    expect(hydratedInset.tagName).toBe("MAIN")
    expect(hydratedInset.getAttribute("data-render-flow")).toBe("overlay")
    expect(
      getComputedStyle(hydratedHeader)
        .getPropertyValue("--header-scroll-padding-top")
        .trim(),
    ).not.toBe("")
    expect(
      getComputedStyle(hydratedInset)
        .getPropertyValue("--header-scroll-padding-top")
        .trim(),
    ).not.toBe("")
    expect(document.documentElement.style.scrollPaddingTop).toBe("")
    expect(
      document.documentElement.style.getPropertyValue(
        "--header-scroll-padding-top",
      ),
    ).toBe("")

    // Zero axe-core violations
    const axeResults = await runAxe(hydrateHost)
    expect(axeResults.violations).toEqual([])

    root.unmount()
    hydrateHost.remove()

    // 2. Breakpoint cascade + prefers-reduced-motion: reduce
    const session = cdp()
    await session.send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    })

    await render(
      <ResponsiveHeaderProvider preset={{ base: "solid", md: "morph-pill" }}>
        <ResponsiveHeader data-testid="bp-header">
          <ResponsiveHeaderBar data-testid="bp-bar">
            <ResponsiveHeaderBrand>Acme</ResponsiveHeaderBrand>
            <ResponsiveHeaderNav aria-label="Site">
              <ResponsiveHeaderNavList>
                <ResponsiveHeaderNavItem>
                  <ResponsiveHeaderNavLink href="#start" active>
                    Start
                  </ResponsiveHeaderNavLink>
                </ResponsiveHeaderNavItem>
              </ResponsiveHeaderNavList>
            </ResponsiveHeaderNav>
          </ResponsiveHeaderBar>
        </ResponsiveHeader>
        <ResponsiveHeaderInset>
          <main>
            <h1>Content</h1>
          </main>
        </ResponsiveHeaderInset>
      </ResponsiveHeaderProvider>,
    )

    await nextFrames(2)
    const bpHeader = page.getByTestId("bp-header").element() as HTMLElement
    const bpBar = page.getByTestId("bp-bar").element() as HTMLElement
    const bpBackdrop = bpBar.querySelector<HTMLElement>(
      '[data-slot="responsive-header-backdrop"]',
    )!

    // Desktop (>= md): morph-pill / overlay
    expect(bpHeader.getAttribute("data-preset")).toBe("morph-pill")
    expect(bpHeader.getAttribute("data-flow")).toBe("overlay")

    // Reduced motion disables transitions on bar and backdrop
    expect(getComputedStyle(bpBar).transitionProperty).toBe("none")
    expect(getComputedStyle(bpBackdrop).transitionProperty).toBe("none")

    // Narrow to mobile (< md): solid / inline
    await page.viewport(390, 844)
    await nextFrames(3)
    expect(bpHeader.getAttribute("data-preset")).toBe("solid")
    expect(bpHeader.getAttribute("data-flow")).toBe("inline")

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])
  })

  it("releases focus-within retraction lock when a clicked header action disables itself in the same commit", async () => {
    await emulateFineDesktop(1280, 800)

    function SelfDisablingActionHeader() {
      const [disabled, setDisabled] = useState(false)
      return (
        <ResponsiveHeaderProvider behavior="retractable">
          <ResponsiveHeader data-testid="self-disable-header">
            <ResponsiveHeaderBar>
              <ResponsiveHeaderBrand>Acme</ResponsiveHeaderBrand>
              <ResponsiveHeaderActions>
                <Button
                  type="button"
                  data-testid="self-disable-btn"
                  disabled={disabled}
                  onClick={() => setDisabled(true)}
                >
                  Submit
                </Button>
              </ResponsiveHeaderActions>
            </ResponsiveHeaderBar>
          </ResponsiveHeader>
          <ResponsiveHeaderInset>
            <main className="h-[2400px] p-6">Body</main>
          </ResponsiveHeaderInset>
        </ResponsiveHeaderProvider>
      )
    }

    await render(<SelfDisablingActionHeader />)
    const header = page
      .getByTestId("self-disable-header")
      .element() as HTMLElement

    await userEvent.click(page.getByTestId("self-disable-btn"))
    await nextFrames(3)

    expect(header.hasAttribute("data-locked")).toBe(false)
  })
})
