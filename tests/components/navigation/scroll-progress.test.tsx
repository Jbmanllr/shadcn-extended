import { Profiler, useRef, useState } from "react"
import { describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
  type ScrollProgressEdge,
} from "@/components/ui/scroll-progress"

import { ScrollProgressDemo } from "../../../registry/base/examples/navigation/scroll-progress-demo"
import { runAxe } from "../../setup/axe"
import { nextFrames } from "../../setup/browser-helpers"

function ScopedScrollHarness({ onRender }: { readonly onRender: () => void }) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [edge, setEdge] = useState<ScrollProgressEdge>("top")

  return (
    <main className="flex flex-col gap-4 p-4">
      <div className="flex gap-2">
        {(["top", "bottom", "left", "right"] as const).map((dir) => (
          <button key={dir} type="button" onClick={() => setEdge(dir)}>
            {dir}
          </button>
        ))}
      </div>

      <Profiler id="scroll-progress-tree" onRender={onRender}>
        <ScrollProgress container={containerRef}>
          <ScrollProgressBar edge={edge} position="static" data-testid="bar" />
          <ScrollProgressRing data-testid="ring">
            <ScrollProgressValue data-testid="value" />
          </ScrollProgressRing>
          <ScrollProgressSegments
            edge={edge}
            position="static"
            segments={4}
            data-testid="segments"
          />
          <div
            ref={containerRef}
            data-testid="scroller"
            className="h-40 overflow-y-auto border"
          >
            <div className="h-[600px]" />
          </div>
        </ScrollProgress>
      </Profiler>
    </main>
  )
}

describe("ScrollProgress browser behavior", () => {
  it("updates bar, ring, segments, and value across continuous scroll with zero React re-renders and zero axe violations", async () => {
    await page.viewport(1024, 768)
    let renders = 0
    await render(
      <ScopedScrollHarness
        onRender={() => {
          renders += 1
        }}
      />,
    )
    await nextFrames(2)
    const rendersAfterMount = renders

    const scroller = document.querySelector<HTMLDivElement>(
      '[data-testid="scroller"]',
    )
    expect(scroller).not.toBeNull()
    const maxScroll = scroller!.scrollHeight - scroller!.clientHeight
    expect(maxScroll).toBeGreaterThan(200)

    // Scroll to 50% across several steps and verify 0 React re-renders
    for (const ratio of [0.15, 0.3, 0.5]) {
      scroller!.scrollTop = Math.round(maxScroll * ratio)
      scroller!.dispatchEvent(new Event("scroll"))
      await nextFrames(2)
    }

    expect(renders).toBe(rendersAfterMount)

    const bar = document.querySelector<HTMLElement>('[data-testid="bar"]')!
    const barFill = bar.querySelector<HTMLElement>(
      '[data-slot="scroll-progress-indicator"]',
    )!
    expect(bar.getAttribute("aria-valuenow")).toBe("50")
    expect(barFill.style.scale).toContain("0.5")
    expect(barFill.getBoundingClientRect().width).toBeCloseTo(
      bar.getBoundingClientRect().width * 0.5,
      -1,
    )

    const ring = document.querySelector<HTMLElement>('[data-testid="ring"]')!
    const ringCircle = ring.querySelector<SVGCircleElement>(
      '[data-slot="scroll-progress-ring-indicator"]',
    )!
    expect(ring.getAttribute("aria-valuenow")).toBe("50")
    expect(Number(ringCircle.style.strokeDashoffset)).toBeCloseTo(50, 0)

    const valueEl = document.querySelector<HTMLElement>(
      '[data-testid="value"]',
    )!
    expect(valueEl.textContent).toBe("50%")

    const segmentFills = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-testid="segments"] [data-slot="scroll-progress-segment-indicator"]',
      ),
    )
    expect(segmentFills).toHaveLength(4)
    expect(segmentFills[0]!.getBoundingClientRect().width).toBeGreaterThan(20)
    expect(segmentFills[1]!.getBoundingClientRect().width).toBeGreaterThan(20)
    expect(segmentFills[2]!.getBoundingClientRect().width).toBe(0)
    expect(segmentFills[3]!.getBoundingClientRect().width).toBe(0)

    // Switching edge to vertical ("left") immediately re-applies vertical scale without needing another scroll event
    await page.getByRole("button", { name: "left" }).click()
    await nextFrames(2)
    expect(bar.getAttribute("data-orientation")).toBe("vertical")
    expect(barFill.style.scale).toContain("1 0.5")

    // Scroll to 100%
    scroller!.scrollTop = maxScroll
    scroller!.dispatchEvent(new Event("scroll"))
    await nextFrames(2)
    expect(valueEl.textContent).toBe("100%")
    expect(Number(ringCircle.style.strokeDashoffset)).toBeCloseTo(0, 0)
    expect(segmentFills[3]!.style.scale).toBe("1")

    const axeResult = await runAxe(document.body)
    expect(axeResult.violations).toEqual([])
  })

  it("renders ScrollProgressDemo cleanly with interactive edge switching and zero axe violations", async () => {
    await page.viewport(1024, 768)
    await render(
      <main className="p-6">
        <ScrollProgressDemo />
      </main>,
    )
    await nextFrames(2)

    const scroller = document.querySelector<HTMLDivElement>(
      '[data-testid="scroll-progress-demo-container"]',
    )!
    scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight
    scroller.dispatchEvent(new Event("scroll"))
    await nextFrames(2)

    const valueEl = document.querySelector<HTMLElement>(
      '[data-slot="scroll-progress-value"]',
    )!
    expect(valueEl.textContent).toBe("100%")

    // Switch edge in demo to right and bottom
    await page.getByRole("button", { name: "right" }).click()
    await nextFrames(2)
    expect(
      document
        .querySelector('[data-slot="scroll-progress-bar"]')
        ?.getAttribute("data-edge"),
    ).toBe("right")

    const axeResult = await runAxe(document.body)
    expect(axeResult.violations).toEqual([])
  })

  it("binds late-mounted container refs, honors explicit range overrides inside ambient ScrollProgress, and updates on content height resize", async () => {
    function LateContainerHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      const [mounted, setMounted] = useState(false)
      const [tall, setTall] = useState(false)

      return (
        <main className="flex flex-col gap-3 p-4">
          <button type="button" onClick={() => setMounted(true)}>
            Mount scroller
          </button>
          <button type="button" onClick={() => setTall(true)}>
            Grow content
          </button>
          <ScrollProgress container={containerRef}>
            <ScrollProgressValue data-testid="late-value" />
            <ScrollProgressValue
              container={containerRef}
              range={{ start: 0, end: 200 }}
              data-testid="range-value"
            />
          </ScrollProgress>
          {mounted ? (
            <div
              ref={containerRef}
              data-testid="late-scroller"
              className="h-40 overflow-y-auto border"
            >
              <div style={{ height: tall ? 1160 : 560 }} />
            </div>
          ) : null}
        </main>
      )
    }

    await page.viewport(1024, 768)
    await render(<LateContainerHarness />)
    await nextFrames(2)

    expect(
      document.querySelector('[data-testid="late-value"]')?.textContent,
    ).toBe("0%")

    // Mount scroller AFTER initial render and scroll to 200px (50% of 400px maxScroll, 100% of [0..200] range)
    await page.getByRole("button", { name: "Mount scroller" }).click()
    await nextFrames(2)
    const scroller = document.querySelector<HTMLDivElement>(
      '[data-testid="late-scroller"]',
    )!
    scroller.scrollTop = 200
    scroller.dispatchEvent(new Event("scroll"))
    await nextFrames(2)

    expect(
      document.querySelector('[data-testid="late-value"]')?.textContent,
    ).toBe("50%")
    expect(
      document.querySelector('[data-testid="range-value"]')?.textContent,
    ).toBe("100%")

    // Grow content height (maxScroll: 400 -> 1000) WITHOUT firing a scroll event: progress drops from 50% to 20%
    await page.getByRole("button", { name: "Grow content" }).click()
    await expect
      .poll(
        () => document.querySelector('[data-testid="late-value"]')?.textContent,
      )
      .toBe("20%")
  })

  it("supports clickable wrapped <Button /> and function-form render props on ScrollProgressRing without progressbar role or pointer-events-none", async () => {
    await page.viewport(1024, 768)
    let wrappedClicks = 0
    let renderOnClickClicks = 0
    let fnClicks = 0
    let interactiveFnClicks = 0
    let routerLinkClicks = 0
    let wrapperClicks = 0

    function RouterLink({
      to,
      onClick,
      ...rest
    }: React.ComponentPropsWithoutRef<"a"> & { readonly to: string }) {
      return (
        <a
          href={to}
          onClick={(event) => {
            event.preventDefault()
            onClick?.(event)
          }}
          {...rest}
        />
      )
    }

    function BackToTopButton(props: React.ComponentPropsWithoutRef<"button">) {
      return (
        <button
          type="button"
          aria-label="Back to top component"
          onClick={() => {
            wrapperClicks += 1
          }}
          {...props}
        />
      )
    }

    await render(
      <main className="flex gap-4 p-4">
        <ScrollProgressRing
          data-testid="wrapped-btn-ring"
          render={<Button variant="outline" />}
          onClick={() => {
            wrappedClicks += 1
          }}
          aria-label="Scroll to top wrapped"
        >
          Top
        </ScrollProgressRing>
        <ScrollProgressRing
          data-testid="render-onclick-btn-ring"
          render={
            <Button
              variant="outline"
              onClick={() => {
                renderOnClickClicks += 1
              }}
            />
          }
          aria-label="Jump to top"
        >
          Jump
        </ScrollProgressRing>
        <ScrollProgressRing
          data-testid="fn-btn-ring"
          render={(props) => <button type="button" {...props} />}
          onClick={() => {
            fnClicks += 1
          }}
        >
          Back up
        </ScrollProgressRing>
        <ScrollProgressRing
          data-testid="interactive-fn-ring"
          interactive
          render={(props) => (
            <button
              type="button"
              aria-label="Inner fn scroll top"
              {...props}
              onClick={() => {
                interactiveFnClicks += 1
              }}
            />
          )}
        >
          Up
        </ScrollProgressRing>
        <ScrollProgressRing
          data-testid="router-link-ring"
          render={
            <RouterLink
              to="#top"
              onClick={() => {
                routerLinkClicks += 1
              }}
            />
          }
          aria-label="Router jump to top"
        >
          Link
        </ScrollProgressRing>
        <ScrollProgressRing
          data-testid="wrapper-btn-ring"
          interactive
          render={<BackToTopButton />}
        >
          Wrap
        </ScrollProgressRing>
        <ScrollProgressRing
          data-testid="forced-passive-ring"
          interactive={false}
          onClick={() => {}}
          aria-label="Passive progress"
        >
          <ScrollProgressValue />
        </ScrollProgressRing>
      </main>,
    )
    await nextFrames(2)

    const wrappedEl = document.querySelector<HTMLElement>(
      '[data-testid="wrapped-btn-ring"]',
    )!
    const renderOnClickEl = document.querySelector<HTMLElement>(
      '[data-testid="render-onclick-btn-ring"]',
    )!
    const fnEl = document.querySelector<HTMLElement>(
      '[data-testid="fn-btn-ring"]',
    )!
    const interactiveFnEl = document.querySelector<HTMLElement>(
      '[data-testid="interactive-fn-ring"]',
    )!
    const routerLinkEl = document.querySelector<HTMLElement>(
      '[data-testid="router-link-ring"]',
    )!
    const wrapperEl = document.querySelector<HTMLElement>(
      '[data-testid="wrapper-btn-ring"]',
    )!
    const forcedPassiveEl = document.querySelector<HTMLElement>(
      '[data-testid="forced-passive-ring"]',
    )!

    expect(wrappedEl.getAttribute("role")).toBeNull()
    expect(getComputedStyle(wrappedEl).pointerEvents).toBe("auto")
    expect(renderOnClickEl.getAttribute("role")).toBeNull()
    expect(getComputedStyle(renderOnClickEl).pointerEvents).toBe("auto")
    expect(fnEl.getAttribute("role")).toBeNull()
    expect(getComputedStyle(fnEl).pointerEvents).toBe("auto")
    expect(interactiveFnEl.getAttribute("role")).toBeNull()
    expect(interactiveFnEl.getAttribute("aria-label")).toBe(
      "Inner fn scroll top",
    )
    expect(getComputedStyle(interactiveFnEl).pointerEvents).toBe("auto")
    expect(routerLinkEl.getAttribute("role")).toBeNull()
    expect(getComputedStyle(routerLinkEl).pointerEvents).toBe("auto")
    expect(wrapperEl.getAttribute("role")).toBeNull()
    expect(wrapperEl.getAttribute("aria-label")).toBe("Back to top component")
    expect(getComputedStyle(wrapperEl).pointerEvents).toBe("auto")
    expect(forcedPassiveEl.getAttribute("role")).toBe("progressbar")
    expect(getComputedStyle(forcedPassiveEl).pointerEvents).toBe("none")

    await page.getByTestId("wrapped-btn-ring").click()
    await page.getByTestId("render-onclick-btn-ring").click()
    await page.getByTestId("fn-btn-ring").click()
    await page.getByTestId("interactive-fn-ring").click()
    await page.getByTestId("router-link-ring").click()
    await page.getByTestId("wrapper-btn-ring").click()
    expect(wrappedClicks).toBe(1)
    expect(renderOnClickClicks).toBe(1)
    expect(fnClicks).toBe(1)
    expect(interactiveFnClicks).toBe(1)
    expect(routerLinkClicks).toBe(1)
    expect(wrapperClicks).toBe(1)

    const axeResult = await runAxe(document.body)
    expect(axeResult.violations).toEqual([])
  })
})
