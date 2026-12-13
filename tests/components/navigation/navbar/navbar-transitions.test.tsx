import { useRef } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, server } from "vitest/browser"

import {
  Navbar,
  NavbarAccessory,
  NavbarBrand,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
} from "@/components/ui/shadcn-extended/navbar"
import {
  emulateFineDesktop,
  nextFrames,
  resetEmulation,
  scrollWindowTo,
} from "../../../setup/browser-helpers"

function trackCssTransition(
  element: HTMLElement,
  properties: ReadonlySet<string>,
) {
  let started = false
  let completedElapsed = 0
  let midpointWidth: number | null = null

  const sampleMidpoint = () => {
    if (midpointWidth !== null || typeof element.getAnimations !== "function") {
      return
    }
    const matching = element
      .getAnimations()
      .filter(
        (candidate): candidate is CSSTransition =>
          "transitionProperty" in candidate &&
          properties.has((candidate as CSSTransition).transitionProperty),
      )
    if (matching.length === 0) {
      return
    }
    const saved = matching.map((anim) => ({
      anim,
      currentTime: anim.currentTime,
      playState: anim.playState,
      duration: Number(anim.effect?.getComputedTiming().duration ?? 0),
    }))
    if (!saved.some((entry) => entry.duration > 0)) {
      return
    }
    for (const entry of saved) {
      if (entry.duration > 0) {
        entry.anim.pause()
        entry.anim.currentTime = entry.duration * 0.5
      }
    }
    midpointWidth = Math.round(element.getBoundingClientRect().width)
    for (const entry of saved) {
      if (entry.duration > 0) {
        entry.anim.currentTime = entry.currentTime
        if (entry.playState === "running") {
          entry.anim.play()
        }
      }
    }
  }

  const onRun = (event: TransitionEvent) => {
    if (event.target === element && properties.has(event.propertyName)) {
      started = true
      sampleMidpoint()
    }
  }
  const onEnd = (event: TransitionEvent) => {
    if (event.target === element && properties.has(event.propertyName)) {
      completedElapsed = Math.max(completedElapsed, event.elapsedTime)
    }
  }
  element.addEventListener("transitionrun", onRun)
  element.addEventListener("transitionend", onEnd)
  return {
    get started() {
      return started
    },
    get completedElapsed() {
      return completedElapsed
    },
    get midpointWidth() {
      return midpointWidth
    },
    sampleMidpoint,
    cleanup() {
      element.removeEventListener("transitionrun", onRun)
      element.removeEventListener("transitionend", onEnd)
    },
  }
}

afterEach(async () => {
  vi.restoreAllMocks()
  window.scrollTo({ top: 0, behavior: "instant" })
  await resetEmulation()
  await page.viewport(1280, 800)
  await nextFrames(2)
})

describe("Navbar Transitions", () => {
  it("morphs morph-pill width smoothly on scroll-down, keeps lateral above/below accessories inside the viewport, and prevents horizontal overflow on right-edge custom-container retraction", async () => {
    await emulateFineDesktop(1440, 900)

    // 1. morph-pill smooth width interpolation on full -> pill (never snaps to 1024px on frame 1)
    const { rerender } = await render(
      <NavbarProvider edge="top" preset="morph-pill" landmark="banner">
        <NavbarLayout>
          <Navbar data-testid="morph-nav">
            <NavbarContent data-testid="morph-content">
              <NavbarBrand>Acme</NavbarBrand>
              <NavbarNav aria-label="Primary">
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#top" active>
                      <NavbarLabel>Overview</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2200 }}>
              <h1>Morph Pill</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(3)
    const morphContent = page
      .getByTestId("morph-content")
      .element() as HTMLElement
    expect(Math.round(morphContent.getBoundingClientRect().width)).toBe(1440)

    const widthTransition = trackCssTransition(
      morphContent,
      new Set(["max-width", "width"]),
    )
    const sampledWidths: number[] = []
    try {
      window.scrollTo({ top: 120, behavior: "instant" })
      for (let i = 0; i < 24; i += 1) {
        await nextFrames(1)
        widthTransition.sampleMidpoint()
        const width = Math.round(morphContent.getBoundingClientRect().width)
        sampledWidths.push(width)
        if (width === 1024 && widthTransition.completedElapsed >= 0.2) {
          break
        }
      }
      await expect
        .poll(() => Math.round(morphContent.getBoundingClientRect().width))
        .toBe(1024)
      await expect
        .poll(() => widthTransition.completedElapsed)
        .toBeGreaterThanOrEqual(0.2)
    } finally {
      widthTransition.cleanup()
    }
    const intermediateWidths = sampledWidths.filter((w) => w > 1024 && w < 1440)
    expect(
      widthTransition.started,
      `Expected morph-pill max-width/width CSS transition to start (sampledWidths=${JSON.stringify(sampledWidths)})`,
    ).toBe(true)
    if (server.browser === "chromium") {
      expect(
        intermediateWidths.length,
        `sampledWidths=${JSON.stringify(sampledWidths)}`,
      ).toBeGreaterThanOrEqual(2)
    } else {
      const hasIntermediateWidth =
        intermediateWidths.length >= 2 ||
        (widthTransition.midpointWidth !== null &&
          widthTransition.midpointWidth > 1024 &&
          widthTransition.midpointWidth < 1440)
      expect(
        hasIntermediateWidth,
        `sampledWidths=${JSON.stringify(sampledWidths)} midpointWidth=${String(widthTransition.midpointWidth)}`,
      ).toBe(true)
    }

    // 2. Lateral overlay above/below accessories stay strictly within [0, innerWidth]
    await scrollWindowTo(0)
    await rerender(
      <NavbarProvider
        edge="left"
        flow="overlay"
        chrome="pill"
        landmark="navigation"
      >
        <NavbarLayout>
          <Navbar aria-label="Left rail">
            <NavbarContent data-testid="rail-content">
              <NavbarBrand>L</NavbarBrand>
            </NavbarContent>
            <NavbarAccessory
              placement="above"
              data-testid="rail-acc-above"
              style={{ width: 220 }}
            >
              Quick filter
            </NavbarAccessory>
            <NavbarAccessory
              placement="below"
              data-testid="rail-acc-below"
              style={{ width: 180 }}
            >
              Status
            </NavbarAccessory>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 1200 }}>
              <h1>Left Rail</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await nextFrames(3)
    const aboveRect = (
      page.getByTestId("rail-acc-above").element() as HTMLElement
    ).getBoundingClientRect()
    const belowRect = (
      page.getByTestId("rail-acc-below").element() as HTMLElement
    ).getBoundingClientRect()
    expect(aboveRect.left).toBeGreaterThanOrEqual(0)
    expect(belowRect.left).toBeGreaterThanOrEqual(0)

    // 3. Custom container right-edge overlay retraction preserves scrollWidth === clientWidth
    function CustomRightHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div
          ref={containerRef}
          data-testid="custom-right-container"
          style={{ height: 500, width: 900, overflowY: "auto" }}
        >
          <NavbarProvider
            edge="right"
            flow="overlay"
            chrome="pill"
            behavior="retractable"
            container={containerRef}
            retract={{
              threshold: 40,
              revealAtTop: 16,
              hideDelta: 12,
              showDelta: 10,
              minVelocity: 0,
            }}
          >
            <NavbarLayout>
              <Navbar data-testid="custom-right-nav" aria-label="Right rail">
                <NavbarContent data-testid="custom-right-content">
                  <NavbarBrand>R</NavbarBrand>
                </NavbarContent>
              </Navbar>
              <NavbarInset>
                <main style={{ height: 1800 }}>
                  <h1>Custom Right Container</h1>
                </main>
              </NavbarInset>
            </NavbarLayout>
          </NavbarProvider>
        </div>
      )
    }

    await rerender(<CustomRightHarness />)
    await nextFrames(3)
    const customContainer = page
      .getByTestId("custom-right-container")
      .element() as HTMLElement
    expect(customContainer.scrollWidth).toBe(customContainer.clientWidth)

    customContainer.scrollTop = 260
    await nextFrames(4)
    expect(customContainer.scrollWidth).toBe(customContainer.clientWidth)
    await expect
      .element(page.getByTestId("custom-right-nav"))
      .toHaveAttribute("data-retracted", "")
    expect(customContainer.scrollWidth).toBe(customContainer.clientWidth)

    // 4. Bottom minimizable without sibling accessories smoothly interpolates pill width via interpolate-size: allow-keywords
    await rerender(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        behavior="minimizable"
        minimize={{
          threshold: 40,
          revealAtTop: 16,
          hideDelta: 12,
          showDelta: 10,
          minVelocity: 0,
        }}
        landmark="navigation"
      >
        <NavbarLayout>
          <Navbar data-testid="min-smooth-nav" aria-label="Bottom tabs">
            <NavbarContent data-testid="min-smooth-content">
              <NavbarNav>
                <NavbarList>
                  <NavbarItem>
                    <NavbarLink href="#overview" active>
                      <NavbarLabel>Overview</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink href="#arch">
                      <NavbarLabel>Architecture</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink href="#pricing">
                      <NavbarLabel>Pricing</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2200 }}>
              <h1>Minimizable Smooth</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await scrollWindowTo(0)
    await nextFrames(3)
    const minSmoothContent = page
      .getByTestId("min-smooth-content")
      .element() as HTMLElement
    const expandedMinWidth = Math.round(
      minSmoothContent.getBoundingClientRect().width,
    )
    expect(expandedMinWidth).toBeGreaterThan(800)

    const minWidthTransition = trackCssTransition(
      minSmoothContent,
      new Set(["max-width", "width"]),
    )
    const minSampledWidths: number[] = []
    try {
      window.scrollTo({ top: 200, behavior: "instant" })
      for (let i = 0; i < 24; i += 1) {
        await nextFrames(1)
        minWidthTransition.sampleMidpoint()
        const width = Math.round(minSmoothContent.getBoundingClientRect().width)
        minSampledWidths.push(width)
        if (width < 140 && minWidthTransition.completedElapsed >= 0.2) {
          break
        }
      }
      await expect
        .element(page.getByTestId("min-smooth-nav"))
        .toHaveAttribute("data-minimized", "")
      await expect
        .poll(() => Math.round(minSmoothContent.getBoundingClientRect().width))
        .toBeLessThan(140)
      await expect
        .poll(() => minWidthTransition.completedElapsed)
        .toBeGreaterThanOrEqual(0.2)
    } finally {
      minWidthTransition.cleanup()
    }
    const finalMinWidth = Math.round(
      minSmoothContent.getBoundingClientRect().width,
    )
    const midMinWidths = minSampledWidths.filter(
      (w) => w > finalMinWidth + 20 && w < expandedMinWidth - 20,
    )
    expect(
      minWidthTransition.started,
      `Expected minimizable width CSS transition to start (minSampledWidths=${JSON.stringify(minSampledWidths)})`,
    ).toBe(true)
    if (server.browser === "chromium") {
      expect(
        midMinWidths.length,
        `minSampledWidths=${JSON.stringify(minSampledWidths)}`,
      ).toBeGreaterThanOrEqual(2)
    } else {
      const hasIntermediateWidth =
        midMinWidths.length >= 2 ||
        (minWidthTransition.midpointWidth !== null &&
          minWidthTransition.midpointWidth > finalMinWidth + 20 &&
          minWidthTransition.midpointWidth < expandedMinWidth - 20)
      expect(
        hasIntermediateWidth,
        `minSampledWidths=${JSON.stringify(minSampledWidths)} midpointWidth=${String(minWidthTransition.midpointWidth)}`,
      ).toBe(true)
    }
  })

  it("slides out across intermediate frames without vanishing prematurely when an earlier transform transition ends during exit", async () => {
    await emulateFineDesktop(1280, 900)
    await scrollWindowTo(0)

    const { rerender } = await render(
      <NavbarProvider
        edge="top"
        preset="morph-pill"
        visibility={{ scrollingDown: "retracted", scrollingUp: "visible" }}
        trackDirection
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar data-testid="dir-nav" aria-label="Primary">
            <NavbarContent data-testid="dir-content">
              <NavbarBrand>Acme</NavbarBrand>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2600 }}>
              <h1>Directional Slide Regression</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await nextFrames(3)

    // Switch to floating-pill (starts an edgeOffset 0 -> 12px transform transition),
    // then scroll down partway through so an earlier transform transition is active.
    await rerender(
      <NavbarProvider
        edge="top"
        preset="floating-pill"
        visibility={{ scrollingDown: "retracted", scrollingUp: "visible" }}
        trackDirection
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar data-testid="dir-nav" aria-label="Primary">
            <NavbarContent data-testid="dir-content">
              <NavbarBrand>Acme</NavbarBrand>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2600 }}>
              <h1>Directional Slide Regression</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await new Promise<void>((resolve) => setTimeout(resolve, 180))

    const content = page.getByTestId("dir-content").element() as HTMLElement
    const slideTransition = trackCssTransition(content, new Set(["transform"]))
    const visibleTops: number[] = []
    try {
      window.scrollTo({ top: 260, behavior: "instant" })

      for (let i = 0; i < 32; i += 1) {
        await nextFrames(1)
        if (!content.hidden) {
          visibleTops.push(Math.round(content.getBoundingClientRect().top))
        }
      }

      await expect
        .element(page.getByTestId("dir-nav"))
        .toHaveAttribute("data-retracted", "")
      await expect.poll(() => content.hidden).toBe(true)
    } finally {
      slideTransition.cleanup()
    }

    const midSlideTops = visibleTops.filter((top) => top < 0 && top > -65)
    expect(
      slideTransition.started,
      `Expected slide-out transform CSS transition to start (visibleTops=${JSON.stringify(visibleTops)})`,
    ).toBe(true)
    const minMidSlideFrames = server.browser === "chromium" ? 2 : 1
    expect(
      midSlideTops.length,
      `visibleTops=${JSON.stringify(visibleTops)}`,
    ).toBeGreaterThanOrEqual(minMidSlideFrames)
    expect(
      Math.min(...visibleTops),
      `visibleTops=${JSON.stringify(visibleTops)}`,
    ).toBeLessThanOrEqual(-55)
  })
})
