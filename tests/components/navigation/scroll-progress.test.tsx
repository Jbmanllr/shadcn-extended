import { Activity, Profiler, useRef, useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ScrollProgress,
  ScrollProgressBar,
  ScrollProgressRing,
  ScrollProgressSegments,
  ScrollProgressValue,
  type ScrollProgressEdge,
} from "@/components/ui/shadcn-extended/scroll-progress"

import { ScrollProgressDemo } from "../../../registry/shadcn/examples/navigation/scroll-progress-demo"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateSafeAreaInsets,
  nextFrames,
  parsePx,
  resetEmulation,
  scrollWindowTo,
} from "../../setup/browser-helpers"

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

  it("renders ScrollProgressDemo cleanly with interactive edge switching, semantics, custom range, custom format, onProgress telemetry, and zero axe violations", async () => {
    await page.viewport(1024, 768)
    await render(
      <main className="p-6">
        <ScrollProgressDemo />
      </main>,
    )
    await nextFrames(2)

    const scroller = page
      .getByRole("region", { name: "Scrollable reading preview" })
      .element()
    const maxScroll = scroller.scrollHeight - scroller.clientHeight
    expect(maxScroll).toBeGreaterThan(100)

    scroller.scrollTop = maxScroll
    scroller.dispatchEvent(new Event("scroll"))
    await nextFrames(2)

    const valueEl = document.querySelector<HTMLElement>(
      '[data-slot="scroll-progress-value"]',
    )!
    expect(valueEl.textContent).toBe("100%")

    // onProgress callback telemetry updates imperatively
    const telemetryEl = document.querySelector<HTMLElement>(
      '[data-slot="scroll-progress-demo-telemetry"]',
    )!
    expect(telemetryEl.textContent).toContain("100%")

    // Switch through all remaining edges (bottom, left, right)
    for (const edge of ["bottom", "left", "right"] as const) {
      await page.getByRole("button", { name: edge, exact: true }).click()
      await nextFrames(2)
      expect(
        document
          .querySelector('[data-slot="scroll-progress-bar"]')
          ?.getAttribute("data-edge"),
      ).toBe(edge)
    }

    // Switch presentation from explicit progressbar to decorative (role="presentation" aria-hidden="true")
    expect(
      document
        .querySelector('[data-slot="scroll-progress-bar"]')
        ?.getAttribute("role"),
    ).toBe("progressbar")
    await page.getByRole("button", { name: "Decorative" }).click()
    await nextFrames(2)
    const decorativeBar = document.querySelector(
      '[data-slot="scroll-progress-bar"]',
    )
    expect(decorativeBar?.getAttribute("role")).toBe("presentation")
    expect(decorativeBar?.getAttribute("aria-hidden")).toBe("true")
    await page.getByRole("button", { name: "Progressbar" }).click()
    await nextFrames(2)
    expect(
      document
        .querySelector('[data-slot="scroll-progress-bar"]')
        ?.getAttribute("role"),
    ).toBe("progressbar")

    // Switch format while scrolled to bottom: updates cleanly to custom chapter readout
    await page.getByRole("button", { name: "Chapters" }).click()
    await nextFrames(2)
    expect(valueEl.textContent).toBe("4/4")
    await page.getByRole("button", { name: "Percent" }).click()
    await nextFrames(2)
    expect(valueEl.textContent).toBe("100%")

    // Switch scroll range to custom Intro (0..160px) while scrolled partway
    scroller.scrollTop = 80
    scroller.dispatchEvent(new Event("scroll"))
    await nextFrames(2)
    await page.getByRole("button", { name: "0–160px" }).click()
    await nextFrames(2)
    expect(valueEl.textContent).toBe("50%")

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
              aria-label="Up to top via fn"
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
          aria-label="Link to top"
        >
          Link
        </ScrollProgressRing>
        <ScrollProgressRing
          data-testid="wrapper-btn-ring"
          interactive
          render={<BackToTopButton />}
        >
          Top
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
    expect(interactiveFnEl.getAttribute("aria-label")).toBe("Up to top via fn")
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

  it("updates progress from 50% to 20% when a new sibling child increases fixed-height container scrollHeight", async () => {
    function DynamicSiblingHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      const [expanded, setExpanded] = useState(false)

      return (
        <div>
          <button type="button" onClick={() => setExpanded(true)}>
            Append sibling
          </button>
          <ScrollProgress container={containerRef}>
            <ScrollProgressBar
              data-testid="dynamic-bar"
              aria-label="Dynamic reading progress"
            />
          </ScrollProgress>
          <div
            ref={containerRef}
            data-testid="dynamic-scroll-container"
            style={{ height: 200, overflowY: "auto" }}
          >
            <div style={{ height: 200 }}>Block 1</div>
            <div style={{ height: 200 }}>Block 2</div>
            {expanded ? <div style={{ height: 300 }}>Block 3</div> : null}
          </div>
        </div>
      )
    }

    const view = await render(<DynamicSiblingHarness />)
    try {
      const container = page
        .getByTestId("dynamic-scroll-container")
        .element() as HTMLDivElement
      const bar = page.getByTestId("dynamic-bar")

      // Initial scrollHeight=400, clientHeight=200, maxScroll=200 -> scrollTop=100 => 50%
      container.scrollTop = 100
      container.dispatchEvent(new Event("scroll"))
      await expect.element(bar).toHaveAttribute("aria-valuenow", "50")

      // Append 300px sibling -> scrollHeight=700, maxScroll=500 -> scrollTop=100 => 20%
      await page.getByRole("button", { name: "Append sibling" }).click()
      await expect.element(bar).toHaveAttribute("aria-valuenow", "20")
    } finally {
      await view.unmount()
    }
  })

  it("emits exact initial onProgress counts on active mount and stays silent when enabled=false or container=null", async () => {
    const rootSpy = vi.fn()
    const childSpy = vi.fn()
    const disabledRootSpy = vi.fn()
    const disabledChildSpy = vi.fn()
    const nullContainerSpy = vi.fn()

    function NotificationHarness({
      tick,
      height,
    }: {
      readonly tick: number
      readonly height: number
    }) {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div data-tick={tick}>
          <ScrollProgress container={containerRef} onProgress={rootSpy}>
            <ScrollProgressBar onProgress={childSpy} />
          </ScrollProgress>
          <ScrollProgress
            container={containerRef}
            enabled={false}
            onProgress={disabledRootSpy}
          >
            <ScrollProgressBar onProgress={disabledChildSpy} />
          </ScrollProgress>
          <ScrollProgressBar container={null} onProgress={nullContainerSpy} />
          <div ref={containerRef} style={{ height: 200, overflowY: "auto" }}>
            <div style={{ height }} />
          </div>
        </div>
      )
    }

    const view = await render(<NotificationHarness tick={0} height={600} />)
    try {
      await nextFrames(3)
      // Exact initial notification count: 1 active, 0 disabled, 0 null container
      expect(rootSpy).toHaveBeenCalledTimes(1)
      expect(childSpy).toHaveBeenCalledTimes(1)
      expect(disabledRootSpy).toHaveBeenCalledTimes(0)
      expect(disabledChildSpy).toHaveBeenCalledTimes(0)
      expect(nullContainerSpy).toHaveBeenCalledTimes(0)

      // Unrelated parent re-render must NOT re-emit on active or disabled/null instances
      await view.rerender(<NotificationHarness tick={1} height={600} />)
      await nextFrames(3)
      expect(rootSpy).toHaveBeenCalledTimes(1)
      expect(childSpy).toHaveBeenCalledTimes(1)
      expect(disabledRootSpy).toHaveBeenCalledTimes(0)
      expect(disabledChildSpy).toHaveBeenCalledTimes(0)
      expect(nullContainerSpy).toHaveBeenCalledTimes(0)

      // Legitimate content resize still notifies active provider and child
      await view.rerender(<NotificationHarness tick={2} height={1000} />)
      await expect.poll(() => childSpy.mock.calls.length).toBeGreaterThan(1)
      expect(disabledChildSpy).toHaveBeenCalledTimes(0)
    } finally {
      await view.unmount()
    }

    // React <Activity> hide/re-show resets hasActiveMetricsRef so re-show emits once (no double-emit)
    const activityChildSpy = vi.fn()
    function ActivityHarness({
      mode,
    }: {
      readonly mode: "visible" | "hidden"
    }) {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <div>
          <Activity mode={mode}>
            <ScrollProgress container={containerRef}>
              <ScrollProgressBar onProgress={activityChildSpy} />
            </ScrollProgress>
          </Activity>
          <div ref={containerRef} style={{ height: 200, overflowY: "auto" }}>
            <div style={{ height: 600 }} />
          </div>
        </div>
      )
    }

    const activityView = await render(<ActivityHarness mode="visible" />)
    try {
      await nextFrames(3)
      expect(activityChildSpy).toHaveBeenCalledTimes(1)

      await activityView.rerender(<ActivityHarness mode="hidden" />)
      await nextFrames(2)
      expect(activityChildSpy).toHaveBeenCalledTimes(1)

      await activityView.rerender(<ActivityHarness mode="visible" />)
      await nextFrames(3)
      expect(activityChildSpy).toHaveBeenCalledTimes(2)
    } finally {
      await activityView.unmount()
    }
  })

  it("inherits parent ScrollProgress container when a child overrides range or enabled and renders keyboard-accessible native <button> for direct onClick ScrollProgressRing", async () => {
    await page.viewport(1024, 768)
    let activations = 0

    function InheritedOverrideHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      const [ringEnabled, setRingEnabled] = useState(true)
      return (
        <main className="flex flex-col gap-3 p-4">
          <button
            type="button"
            onClick={() => setRingEnabled((current) => !current)}
          >
            Toggle ring
          </button>
          <ScrollProgress container={containerRef}>
            <ScrollProgressValue
              range={{ start: 0, end: 200 }}
              data-testid="inherited-range-value"
            />
            <ScrollProgressValue
              enabled={ringEnabled}
              data-testid="inherited-enabled-value"
            />
            <ScrollProgressRing
              enabled={ringEnabled}
              onClick={() => {
                activations += 1
              }}
              data-testid="direct-onclick-ring"
              aria-label="Back to top direct"
            >
              <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5">
                <path d="M8 3v10" stroke="currentColor" strokeWidth="2" />
              </svg>
            </ScrollProgressRing>
            <div
              ref={containerRef}
              data-testid="inherited-scroller"
              className="h-40 overflow-y-auto border"
            >
              <div className="h-[560px]" />
            </div>
          </ScrollProgress>
        </main>
      )
    }

    const view = await render(<InheritedOverrideHarness />)
    try {
      await nextFrames(2)

      const scroller = document.querySelector<HTMLDivElement>(
        '[data-testid="inherited-scroller"]',
      )!
      scroller.scrollTop = 100
      scroller.dispatchEvent(new Event("scroll"))
      await nextFrames(2)

      // Child overriding ONLY `range` still tracks parent containerRef (100 / 200 = 50%), NOT window (0%)
      expect(
        document.querySelector('[data-testid="inherited-range-value"]')
          ?.textContent,
      ).toBe("50%")
      // Child overriding ONLY `enabled={true}` still tracks parent containerRef (100 / 400 = 25%)
      expect(
        document.querySelector('[data-testid="inherited-enabled-value"]')
          ?.textContent,
      ).toBe("25%")

      // Toggling enabled=false resets that child cleanly without detaching sibling
      await page.getByRole("button", { name: "Toggle ring" }).click()
      await nextFrames(2)
      expect(
        document.querySelector('[data-testid="inherited-enabled-value"]')
          ?.textContent,
      ).toBe("0%")
      expect(
        document.querySelector('[data-testid="inherited-range-value"]')
          ?.textContent,
      ).toBe("50%")

      // Direct onClick ScrollProgressRing renders a native <button> activatable via keyboard Enter and Space
      const directRing = page.getByTestId("direct-onclick-ring").element()
      expect(directRing.tagName).toBe("BUTTON")
      expect(directRing.getAttribute("type")).toBe("button")
      ;(directRing as HTMLButtonElement).focus()
      expect(document.activeElement).toBe(directRing)
      await userEvent.keyboard("{Enter}")
      await userEvent.keyboard(" ")
      expect(activations).toBe(2)

      const axeResult = await runAxe(document.body)
      expect(axeResult.violations).toEqual([])
    } finally {
      await view.unmount()
    }
  })

  it("updates ScrollProgressValue cleanly when format changes on an already-scrolled container without flashing zero-progress text", async () => {
    await page.viewport(1024, 768)

    function DynamicFormatHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      const [mode, setMode] = useState<"percent" | "steps">("percent")
      const format =
        mode === "steps"
          ? (p: number) => `Step ${Math.round(p * 10)}`
          : undefined

      return (
        <main className="flex flex-col gap-3 p-4">
          <button
            type="button"
            onClick={() =>
              setMode((current) =>
                current === "percent" ? "steps" : "percent",
              )
            }
          >
            Switch format
          </button>
          <ScrollProgress container={containerRef}>
            <ScrollProgressValue
              format={format}
              data-testid="dynamic-format-value"
            />
            <div
              ref={containerRef}
              data-testid="dynamic-format-scroller"
              className="h-40 overflow-y-auto border"
            >
              <div className="h-[560px]" />
            </div>
          </ScrollProgress>
        </main>
      )
    }

    const view = await render(<DynamicFormatHarness />)
    try {
      await nextFrames(2)
      const scroller = document.querySelector<HTMLDivElement>(
        '[data-testid="dynamic-format-scroller"]',
      )!
      const valueEl = document.querySelector<HTMLElement>(
        '[data-testid="dynamic-format-value"]',
      )!

      // Scroll to 50% (200 / 400)
      scroller.scrollTop = 200
      scroller.dispatchEvent(new Event("scroll"))
      await nextFrames(2)
      expect(valueEl.textContent).toBe("50%")

      const observedTexts: string[] = []
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if (record.oldValue !== null) {
            observedTexts.push(record.oldValue)
          }
          for (const node of record.addedNodes) {
            observedTexts.push(node.textContent ?? "")
          }
          for (const node of record.removedNodes) {
            observedTexts.push(node.textContent ?? "")
          }
        }
      })
      observer.observe(valueEl, {
        characterData: true,
        characterDataOldValue: true,
        childList: true,
        subtree: true,
      })

      try {
        await page.getByRole("button", { name: "Switch format" }).click()
        await nextFrames(2)

        expect(valueEl.textContent).toBe("Step 5")
        expect(observedTexts).not.toContain("Step 0")
        expect(observedTexts).not.toContain("0%")
      } finally {
        observer.disconnect()
      }
    } finally {
      await view.unmount()
    }
  })

  it("caches ScrollProgressSegments fill elements once on mount without double DOM queries", async () => {
    await page.viewport(1024, 768)
    const originalQsa = Element.prototype.querySelectorAll
    let segmentQueryCount = 0
    const qsaSpy = vi
      .spyOn(Element.prototype, "querySelectorAll")
      .mockImplementation(function (this: Element, selectors: string) {
        if (selectors === '[data-slot="scroll-progress-segment-indicator"]') {
          segmentQueryCount += 1
        }
        return originalQsa.call(this, selectors)
      })

    function SegmentsCacheHarness() {
      const containerRef = useRef<HTMLDivElement | null>(null)
      return (
        <main className="p-4">
          <ScrollProgress container={containerRef}>
            <ScrollProgressSegments
              segments={4}
              position="static"
              data-testid="cached-segments"
            />
            <div
              ref={containerRef}
              data-testid="cached-segments-scroller"
              className="h-40 overflow-y-auto border"
            >
              <div className="h-[560px]" />
            </div>
          </ScrollProgress>
        </main>
      )
    }

    const view = await render(<SegmentsCacheHarness />)
    try {
      await nextFrames(2)
      expect(segmentQueryCount).toBe(1)

      const scroller = document.querySelector<HTMLDivElement>(
        '[data-testid="cached-segments-scroller"]',
      )!
      scroller.scrollTop = 200
      scroller.dispatchEvent(new Event("scroll"))
      await nextFrames(2)

      // Zero extra DOM queries during scroll
      expect(segmentQueryCount).toBe(1)
    } finally {
      qsaSpy.mockRestore()
      await view.unmount()
    }
  })

  it("exposes >= 44x44px coarse-pointer hit area and touch-action: manipulation on interactive small ScrollProgressRing without altering visual diameter", async () => {
    let clicks = 0
    const view = await render(
      <main className="flex items-center gap-6 p-12">
        <ScrollProgressRing
          size="sm"
          onClick={() => {
            clicks += 1
          }}
          data-testid="coarse-small-ring"
          aria-label="Scroll to top"
        >
          Top
        </ScrollProgressRing>
        <ScrollProgressRing
          size="sm"
          data-testid="passive-small-ring"
          aria-label="Passive reading progress"
        >
          <ScrollProgressValue />
        </ScrollProgressRing>
      </main>,
    )

    try {
      await page.viewport(1024, 768)
      await nextFrames(2)

      const ringEl = document.querySelector<HTMLElement>(
        '[data-testid="coarse-small-ring"]',
      )!
      const passiveEl = document.querySelector<HTMLElement>(
        '[data-testid="passive-small-ring"]',
      )!

      expect(getComputedStyle(ringEl).touchAction).toBe("manipulation")
      expect(getComputedStyle(passiveEl).pointerEvents).toBe("none")

      // Visual ring stays compact 36x36px (size-9)
      const fineRect = ringEl.getBoundingClientRect()
      expect(Math.round(fineRect.width)).toBe(36)
      expect(Math.round(fineRect.height)).toBe(36)

      const hasCdp = await emulateCoarseTouch(390, 844)
      if (hasCdp) {
        expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)

        // Visual diameter stays 36x36px while ::after expands to >= 44x44px
        const coarseRect = ringEl.getBoundingClientRect()
        expect(Math.round(coarseRect.width)).toBe(36)
        expect(Math.round(coarseRect.height)).toBe(36)

        const afterStyle = getComputedStyle(ringEl, "::after")
        expect(afterStyle.position).toBe("absolute")
        expect(parsePx(afterStyle.width)).toBeGreaterThanOrEqual(44)
        expect(parsePx(afterStyle.height)).toBeGreaterThanOrEqual(44)

        // Hit-testing outside the 36px visual ring but inside the 44px ::after band hits the button
        const hitOutsideVisualBox = document.elementFromPoint(
          coarseRect.left - 3,
          coarseRect.top + coarseRect.height / 2,
        )
        expect(hitOutsideVisualBox).toBe(ringEl)

        // Passive ring keeps ::after inactive
        expect(getComputedStyle(passiveEl, "::after").content).toBe("none")

        await page.getByTestId("coarse-small-ring").click()
        expect(clicks).toBe(1)
      }
    } finally {
      await resetEmulation()
      await view.unmount()
    }
  })

  it("offsets fixed ScrollProgressBar and ScrollProgressSegments by env(safe-area-inset-*) per edge while honoring className overrides", async () => {
    const view = await render(
      <main>
        <ScrollProgressBar edge="top" position="fixed" data-testid="sa-top" />
        <ScrollProgressBar
          edge="bottom"
          position="fixed"
          data-testid="sa-bottom"
        />
        <ScrollProgressBar edge="left" position="fixed" data-testid="sa-left" />
        <ScrollProgressBar
          edge="right"
          position="fixed"
          data-testid="sa-right"
        />
        <ScrollProgressBar
          edge="top"
          position="fixed"
          className="top-14"
          data-testid="sa-top-override"
        />
        <ScrollProgressSegments
          edge="bottom"
          position="fixed"
          segments={4}
          data-testid="sa-seg-bottom"
        />
      </main>,
    )

    try {
      await page.viewport(390, 844)
      const hasCdp = await emulateSafeAreaInsets({
        top: 44,
        right: 20,
        bottom: 34,
        left: 20,
      })
      if (hasCdp) {
        const topEl = document.querySelector<HTMLElement>(
          '[data-testid="sa-top"]',
        )!
        const bottomEl = document.querySelector<HTMLElement>(
          '[data-testid="sa-bottom"]',
        )!
        const leftEl = document.querySelector<HTMLElement>(
          '[data-testid="sa-left"]',
        )!
        const rightEl = document.querySelector<HTMLElement>(
          '[data-testid="sa-right"]',
        )!
        const overrideEl = document.querySelector<HTMLElement>(
          '[data-testid="sa-top-override"]',
        )!
        const segBottomEl = document.querySelector<HTMLElement>(
          '[data-testid="sa-seg-bottom"]',
        )!

        expect(parsePx(getComputedStyle(topEl).top)).toBe(44)
        expect(parsePx(getComputedStyle(topEl).left)).toBe(20)
        expect(parsePx(getComputedStyle(topEl).right)).toBe(20)

        expect(parsePx(getComputedStyle(bottomEl).bottom)).toBe(34)
        expect(parsePx(getComputedStyle(bottomEl).left)).toBe(20)
        expect(parsePx(getComputedStyle(bottomEl).right)).toBe(20)

        expect(parsePx(getComputedStyle(leftEl).left)).toBe(20)
        expect(parsePx(getComputedStyle(leftEl).top)).toBe(44)
        expect(parsePx(getComputedStyle(leftEl).bottom)).toBe(34)

        expect(parsePx(getComputedStyle(rightEl).right)).toBe(20)
        expect(parsePx(getComputedStyle(rightEl).top)).toBe(44)
        expect(parsePx(getComputedStyle(rightEl).bottom)).toBe(34)

        // Consumer className="top-14" (56px) overrides safe-area-inset-top (44px)
        expect(parsePx(getComputedStyle(overrideEl).top)).toBe(56)

        // Fixed ScrollProgressSegments shares the same safe-area inset offsets
        expect(parsePx(getComputedStyle(segBottomEl).bottom)).toBe(34)
        expect(parsePx(getComputedStyle(segBottomEl).left)).toBe(20)
        expect(parsePx(getComputedStyle(segBottomEl).right)).toBe(20)
      }
    } finally {
      await resetEmulation()
      await view.unmount()
    }
  })

  it("recalculates window-scoped ScrollProgress immediately when document.body grows under a height:100% document root", async () => {
    await page.viewport(1024, 600)
    const prevHtmlHeight = document.documentElement.style.height
    document.documentElement.style.height = "100%"

    function WindowBodyGrowthHarness() {
      const [expanded, setExpanded] = useState(false)
      return (
        <div>
          <button
            type="button"
            data-testid="grow-window-body"
            onClick={() => setExpanded(true)}
            className="fixed top-2 left-2 z-50"
          >
            Expand body
          </button>
          <ScrollProgress>
            <ScrollProgressBar
              position="fixed"
              data-testid="window-growth-bar"
              aria-label="Window document progress"
            />
            <ScrollProgressValue
              data-testid="window-growth-value"
              className="fixed top-2 right-2 z-50"
            />
          </ScrollProgress>
          <div style={{ height: 1200 }} />
          {expanded ? <div style={{ height: 1800 }} /> : null}
        </div>
      )
    }

    const view = await render(<WindowBodyGrowthHarness />)
    try {
      await scrollWindowTo(0, 2)
      const initialMaxScroll =
        document.documentElement.scrollHeight - window.innerHeight
      expect(initialMaxScroll).toBeGreaterThan(400)

      // Scroll to 50% of initial document height
      const targetY = Math.round(initialMaxScroll * 0.5)
      await scrollWindowTo(targetY, 3)

      const bar = page.getByTestId("window-growth-bar")
      const valueEl = document.querySelector<HTMLElement>(
        '[data-testid="window-growth-value"]',
      )!
      await expect.element(bar).toHaveAttribute("aria-valuenow", "50")
      expect(valueEl.textContent).toBe("50%")

      // Grow document.body without scrolling: progress ratio must drop immediately
      await page.getByTestId("grow-window-body").click()
      await expect
        .poll(() =>
          Number(bar.element().getAttribute("aria-valuenow") ?? "100"),
        )
        .toBeLessThan(30)
    } finally {
      document.documentElement.style.height = prevHtmlHeight
      await scrollWindowTo(0, 1)
      await view.unmount()
    }
  })
})
