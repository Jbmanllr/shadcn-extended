import { useState } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  CORNER_MARKS_FINISHES,
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"
import { runAxe } from "../../setup/axe"
import { expectFocusRingUnclipped } from "../../setup/browser-helpers"

afterEach(() => {
  document.documentElement.dir = ""
})

interface RuntimeCounterSnapshot {
  geometryReads: number
  observers: number
  subscriptions: number
}

function createRuntimeCounter() {
  const counts: RuntimeCounterSnapshot = {
    geometryReads: 0,
    observers: 0,
    subscriptions: 0,
  }
  let paused = false

  const origGetRect = Element.prototype.getBoundingClientRect
  const origGetComputedStyle = window.getComputedStyle
  const origMatchMedia = window.matchMedia
  const origAddEventListener = window.addEventListener
  const OrigResizeObserver = window.ResizeObserver
  const OrigMutationObserver = window.MutationObserver
  const OrigIntersectionObserver = window.IntersectionObserver

  Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
    if (!paused) counts.geometryReads += 1
    return origGetRect.call(this)
  }
  window.getComputedStyle = function (
    elt: Element,
    pseudoElt?: string | null,
  ): CSSStyleDeclaration {
    if (!paused) counts.geometryReads += 1
    return origGetComputedStyle.call(window, elt, pseudoElt)
  }
  window.matchMedia = function (query: string): MediaQueryList {
    if (!paused) counts.subscriptions += 1
    return origMatchMedia.call(window, query)
  }
  window.addEventListener = function (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ) {
    if (!paused && type === "resize") counts.subscriptions += 1
    return origAddEventListener.call(window, type, listener, options)
  } as typeof window.addEventListener

  class TrackedResizeObserver extends OrigResizeObserver {
    constructor(callback: ResizeObserverCallback) {
      super(callback)
      if (!paused) counts.observers += 1
    }
  }
  class TrackedMutationObserver extends OrigMutationObserver {
    constructor(callback: MutationCallback) {
      super(callback)
      if (!paused) counts.observers += 1
    }
  }
  class TrackedIntersectionObserver extends OrigIntersectionObserver {
    constructor(
      callback: IntersectionObserverCallback,
      options?: IntersectionObserverInit,
    ) {
      super(callback, options)
      if (!paused) counts.observers += 1
    }
  }

  window.ResizeObserver = TrackedResizeObserver
  window.MutationObserver = TrackedMutationObserver
  window.IntersectionObserver = TrackedIntersectionObserver

  return {
    counts,
    pause<T>(fn: () => T): T {
      const prev = paused
      paused = true
      try {
        return fn()
      } finally {
        paused = prev
      }
    },
    reset() {
      counts.geometryReads = 0
      counts.observers = 0
      counts.subscriptions = 0
    },
    restore() {
      Element.prototype.getBoundingClientRect = origGetRect
      window.getComputedStyle = origGetComputedStyle
      window.matchMedia = origMatchMedia
      window.addEventListener = origAddEventListener
      window.ResizeObserver = OrigResizeObserver
      window.MutationObserver = OrigMutationObserver
      window.IntersectionObserver = OrigIntersectionObserver
    },
  }
}

describe("CornerMarks runtime and parity", () => {
  it("renders all five finishes and matches plain control interaction", async () => {
    await page.viewport(1024, 768)

    let plainClicks = 0
    let decoratedClicks = 0
    let linkClicks = 0

    function InteractionHarness() {
      const [count, setCount] = useState(0)
      return (
        <main className="flex flex-col gap-6 p-8">
          <div className="flex items-center gap-6 overflow-x-auto p-3">
            <Button
              data-testid="plain-btn"
              variant="outline"
              className="relative rounded-none border"
              onClick={() => {
                plainClicks += 1
              }}
            >
              Save draft
            </Button>

            <Button
              data-testid="decorated-btn"
              variant="outline"
              className="relative rounded-none border"
              onClick={() => {
                decoratedClicks += 1
                setCount((c) => c + 1)
              }}
            >
              Save draft
              <CornerMarks />
            </Button>

            <Button
              data-testid="after-btn"
              variant="outline"
              className="relative rounded-none border"
            >
              Next control
            </Button>

            <a
              data-testid="plain-link"
              href="#plain-guide"
              className="relative inline-flex h-9 items-center border border-border px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onClick={(event) => {
                event.preventDefault()
              }}
            >
              Guide link
            </a>

            <a
              data-testid="decorated-link"
              href="#guide"
              className="relative inline-flex h-9 items-center border border-border px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              onClick={(event) => {
                event.preventDefault()
                linkClicks += 1
              }}
            >
              Guide link
              <CornerMarks finish="brackets" />
            </a>
          </div>

          <output data-testid="click-count">{count}</output>

          {/* All 5 finishes with uniform 1px border */}
          <div className="flex flex-wrap gap-10">
            {CORNER_MARKS_FINISHES.map((finish) => (
              <div
                key={finish}
                data-testid={`host-${finish}`}
                className="relative h-12 w-24 border border-border bg-card"
              >
                {finish}
                <CornerMarks finish={finish} />
              </div>
            ))}
          </div>

          {/* Independent dot size and crop offset under thick stroke */}
          <div className="flex gap-10 [--mark-stroke:4px]">
            <div
              data-testid="dots-thick-stroke"
              className="relative h-12 w-24 border border-border bg-card"
            >
              <CornerMarks finish="dots" />
            </div>
            <div
              data-testid="crop-thick-stroke"
              className="relative h-12 w-24 border border-border bg-card"
            >
              <CornerMarks finish="crop" />
            </div>
          </div>

          {/* Borderless host + inherited token + local override + host pseudo-element */}
          <div className="flex gap-10 [--mark-color:rgb(20,100,200)]">
            <div
              data-testid="borderless-host"
              className="relative h-12 w-24 bg-muted [--corner-border-width:0px] before:content-['*']"
            >
              <CornerMarks finish="brackets" />
            </div>
            <div
              data-testid="local-override-host"
              className="relative h-12 w-24 border border-border text-foreground"
            >
              Text stays inherited
              <CornerMarks className="[--mark-color:rgb(220,38,38)]" />
            </div>
            <div
              data-testid="inherited-sibling-host"
              className="relative h-12 w-24 border border-border text-foreground"
            >
              Sibling
              <CornerMarks />
            </div>
          </div>
        </main>
      )
    }

    const view = await render(<InteractionHarness />)

    // 1. Plain vs decorated button bounds & accessible name parity
    const plainBtn = document.querySelector<HTMLElement>(
      '[data-testid="plain-btn"]',
    )!
    const decoratedBtn = document.querySelector<HTMLElement>(
      '[data-testid="decorated-btn"]',
    )!
    const plainRect = plainBtn.getBoundingClientRect()
    const decoratedRect = decoratedBtn.getBoundingClientRect()
    expect(Math.abs(decoratedRect.width - plainRect.width)).toBeLessThan(0.1)
    expect(Math.abs(decoratedRect.height - plainRect.height)).toBeLessThan(0.1)
    expect(decoratedBtn.textContent?.trim()).toBe(plainBtn.textContent?.trim())

    // 2. Decoration span attributes, containment on decoration alone, and host pseudo-elements intact
    const btnMark = decoratedBtn.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    expect(btnMark.getAttribute("aria-hidden")).toBe("true")
    expect(btnMark.getAttribute("data-finish")).toBe("crosshair")
    const markStyle = getComputedStyle(btnMark)
    expect(markStyle.position).toBe("absolute")
    expect(markStyle.contain).toBe("content")
    expect(markStyle.pointerEvents).toBe("none")
    expect(markStyle.userSelect).toBe("none")
    expect(markStyle.zIndex).toBe("1")
    expect(markStyle.opacity).toBe("1")
    expect(getComputedStyle(decoratedBtn).contain).toBe("none")

    const borderlessHost = document.querySelector<HTMLElement>(
      '[data-testid="borderless-host"]',
    )!
    expect(getComputedStyle(borderlessHost, "::before").content).toBe('"*"')

    // 3. Exact geometry of all 5 finishes against ADR-0032 defaults (12px, 1px, 6px dot, 4px crop offset, 1px border)
    const expectedExpansion: Record<CornerMarksFinish, number> = {
      crosshair: 11, // 2 * 5.5px past outer border
      dots: 5, // 2 * 2.5px past outer border
      brackets: 0, // flush with outer border
      extend: 22, // 2 * 11px past outer border
      crop: 32, // 2 * 16px past outer border
    }
    for (const finish of CORNER_MARKS_FINISHES) {
      const host = document.querySelector<HTMLElement>(
        `[data-testid="host-${finish}"]`,
      )!
      const mark = host.querySelector<HTMLElement>(
        '[data-slot="corner-marks"]',
      )!
      const hRect = host.getBoundingClientRect()
      const mRect = mark.getBoundingClientRect()
      expect(
        Math.abs(mRect.width - hRect.width - expectedExpansion[finish]),
        `${finish} width expansion`,
      ).toBeLessThan(0.25)
      expect(
        Math.abs(mRect.height - hRect.height - expectedExpansion[finish]),
        `${finish} height expansion`,
      ).toBeLessThan(0.25)
      expect(getComputedStyle(mark).backgroundImage).not.toBe("none")
    }

    // 4. Dot size and crop offset independence from stroke thickness
    const dotsThickHost = document.querySelector<HTMLElement>(
      '[data-testid="dots-thick-stroke"]',
    )!
    const dotsThickMark = dotsThickHost.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    expect(
      Math.abs(
        dotsThickMark.getBoundingClientRect().width -
          dotsThickHost.getBoundingClientRect().width -
          5,
      ),
    ).toBeLessThan(0.25)

    const cropThickHost = document.querySelector<HTMLElement>(
      '[data-testid="crop-thick-stroke"]',
    )!
    const cropThickMark = cropThickHost.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    // With 4px stroke & 4px offset, outer = 12 + 4 = 16px; inset = -16 - (4+1)/2 = -18.5px
    // Outside 1px border: 17.5px per side => +35px total width (gap stays exactly 4px from corner square)
    expect(
      Math.abs(
        cropThickMark.getBoundingClientRect().width -
          cropThickHost.getBoundingClientRect().width -
          35,
      ),
    ).toBeLessThan(0.25)

    // Borderless brackets align cleanly to 0px border
    const borderlessMark = borderlessHost.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    expect(
      Math.abs(
        borderlessMark.getBoundingClientRect().width -
          borderlessHost.getBoundingClientRect().width -
          1,
      ),
    ).toBeLessThan(0.25)

    // 5. Local color override stays local; sibling inherits ancestor token
    const localOverrideHost = document.querySelector<HTMLElement>(
      '[data-testid="local-override-host"]',
    )!
    const localMark = localOverrideHost.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    const siblingMark = document
      .querySelector<HTMLElement>('[data-testid="inherited-sibling-host"]')!
      .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
    expect(getComputedStyle(localMark).backgroundImage).toContain(
      "rgb(220, 38, 38)",
    )
    expect(getComputedStyle(localOverrideHost).color).not.toBe(
      "rgb(220, 38, 38)",
    )
    expect(getComputedStyle(siblingMark).backgroundImage).toContain(
      "rgb(20, 100, 200)",
    )

    // 6. Tab order (proving zero added tab stops), unclipped focus ring, Enter & Space activation, and corner pointer clicks
    plainBtn.focus()
    expect(document.activeElement).toBe(plainBtn)
    await userEvent.tab()
    expect(document.activeElement).toBe(decoratedBtn)
    expectFocusRingUnclipped(decoratedBtn)

    await userEvent.keyboard("{Enter}")
    await userEvent.keyboard(" ")
    expect(decoratedClicks).toBe(2)

    await userEvent.tab()
    const afterBtn = document.querySelector<HTMLElement>(
      '[data-testid="after-btn"]',
    )!
    expect(document.activeElement).toBe(afterBtn)

    // Plain vs decorated link bounds, accessible name, focus clearance, corner click, and native Enter
    const plainLink = document.querySelector<HTMLElement>(
      '[data-testid="plain-link"]',
    )!
    const decoratedLink = document.querySelector<HTMLElement>(
      '[data-testid="decorated-link"]',
    )!
    expect(
      Math.abs(
        decoratedLink.getBoundingClientRect().width -
          plainLink.getBoundingClientRect().width,
      ),
    ).toBeLessThan(0.1)
    expect(decoratedLink.textContent?.trim()).toBe(
      plainLink.textContent?.trim(),
    )
    decoratedLink.focus()
    expect(document.activeElement).toBe(decoratedLink)
    expectFocusRingUnclipped(decoratedLink)
    await userEvent.keyboard("{Enter}")
    expect(linkClicks).toBe(1)

    // Click right near the top-left corner of decorated button and link (within 2px of border)
    await userEvent.click(decoratedBtn, { position: { x: 2, y: 2 } })
    expect(decoratedClicks).toBe(3)
    expect(plainClicks).toBe(0)
    await userEvent.click(decoratedLink, { position: { x: 2, y: 2 } })
    expect(linkClicks).toBe(2)

    // 7. Accessibility audit passes with zero violations
    const axe = await runAxe(view.container)
    expect(axe.violations).toEqual([])
  })

  it("supports logical RTL suppression, opaque joins, fractional positions and 320px clearance", async () => {
    await page.viewport(420, 640)

    await render(
      <div className="flex flex-col gap-6 p-6">
        <div
          dir="ltr"
          data-testid="ltr-box"
          className="relative h-12 w-24 border"
        >
          LTR
          <CornerMarks className="[--mark-color:rgb(10,20,30)] [--corner-start-end:transparent] md:[--corner-start-end:initial] md:[--corner-end-start:transparent]" />
        </div>

        <div
          dir="rtl"
          data-testid="rtl-box"
          className="relative h-12 w-24 border"
        >
          RTL
          <CornerMarks className="[--mark-color:rgb(10,20,30)] [--corner-start-end:transparent] md:[--corner-start-end:initial] md:[--corner-end-start:transparent]" />
        </div>

        {/* Opaque join: first box extends marks over opaque following sibling */}
        <div className="flex">
          <div
            data-testid="join-left"
            className="relative h-12 w-20 border bg-card"
          >
            Left
            <CornerMarks finish="extend" />
          </div>
          <div
            data-testid="join-right"
            className="relative -ms-px h-12 w-20 border bg-white"
          >
            Right
          </div>
        </div>

        {/* Fractional position & width */}
        <div
          data-testid="fractional-host"
          className="relative border"
          style={{
            width: "101.5px",
            height: "37.5px",
            transform: "translate(0.5px, 0.25px)",
          }}
        >
          Fractional
          <CornerMarks finish="crosshair" />
        </div>
      </div>,
    )

    const ltrMark = document
      .querySelector<HTMLElement>('[data-testid="ltr-box"]')!
      .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
    const rtlMark = document
      .querySelector<HTMLElement>('[data-testid="rtl-box"]')!
      .querySelector<HTMLElement>('[data-slot="corner-marks"]')!

    const readLogicalSlots = (el: HTMLElement) => {
      const cs = getComputedStyle(el)
      return {
        tl: cs.getPropertyValue("--_tl").trim(),
        tr: cs.getPropertyValue("--_tr").trim(),
        bl: cs.getPropertyValue("--_bl").trim(),
        br: cs.getPropertyValue("--_br").trim(),
      }
    }

    // At 420px (< md): start-end is hidden => top-right in LTR, top-left in RTL
    const ltrNarrow = readLogicalSlots(ltrMark)
    const rtlNarrow = readLogicalSlots(rtlMark)
    expect(ltrNarrow.tr).toBe("transparent")
    expect(ltrNarrow.tl).not.toBe("transparent")
    expect(rtlNarrow.tl).toBe("transparent")
    expect(rtlNarrow.tr).not.toBe("transparent")

    // Resize to 820px (>= md): start-end restores, end-start hides => bottom-left in LTR, bottom-right in RTL
    await page.viewport(820, 640)
    const ltrWide = readLogicalSlots(ltrMark)
    const rtlWide = readLogicalSlots(rtlMark)
    expect(ltrWide.tr).not.toBe("transparent")
    expect(ltrWide.bl).toBe("transparent")
    expect(rtlWide.tl).not.toBe("transparent")
    expect(rtlWide.br).toBe("transparent")
    // Zero extra elements across breakpoints
    expect(
      document.querySelectorAll(
        '[data-testid="ltr-box"] [data-slot="corner-marks"]',
      ),
    ).toHaveLength(1)

    // Opaque join z-index keeps marks visible above following opaque sibling
    const joinLeftMark = document
      .querySelector<HTMLElement>('[data-testid="join-left"]')!
      .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
    const joinRight = document.querySelector<HTMLElement>(
      '[data-testid="join-right"]',
    )!
    expect(Number(getComputedStyle(joinLeftMark).zIndex)).toBeGreaterThan(0)
    expect(getComputedStyle(joinRight).zIndex).toBe("auto")

    // Fractional host stays symmetrically centered
    const fracHost = document.querySelector<HTMLElement>(
      '[data-testid="fractional-host"]',
    )!
    const fracMark = fracHost.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    const fh = fracHost.getBoundingClientRect()
    const fm = fracMark.getBoundingClientRect()
    const leftDiff = fh.left - fm.left
    const rightDiff = fm.right - fh.right
    const topDiff = fh.top - fm.top
    const bottomDiff = fm.bottom - fh.bottom
    expect(Math.abs(leftDiff - rightDiff)).toBeLessThan(0.25)
    expect(Math.abs(topDiff - bottomDiff)).toBeLessThan(0.25)

    // 320px viewport clearance with inner clip keeps every crop arm visible without widening the page
    await page.viewport(320, 640)
    const narrowView = await render(
      <div className="w-full px-5 py-5">
        <div
          data-testid="narrow-crop-host"
          className="relative w-full border border-border bg-card"
        >
          <div data-testid="narrow-inner-clip" className="overflow-hidden p-3">
            <div className="w-[420px] whitespace-nowrap">
              Wide inner content clipped inside host
            </div>
          </div>
          <CornerMarks finish="crop" />
        </div>
      </div>,
    )
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320)
    const cropMark = narrowView.container.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    const cropRect = cropMark.getBoundingClientRect()
    expect(cropRect.left).toBeGreaterThanOrEqual(0)
    expect(cropRect.right).toBeLessThanOrEqual(320)
    const innerClip = narrowView.container.querySelector<HTMLElement>(
      '[data-testid="narrow-inner-clip"]',
    )!
    expect(getComputedStyle(innerClip).overflowX).toBe("hidden")
    expect(getComputedStyle(cropMark.parentElement!).overflowX).toBe("visible")
  })

  it("counts zero runtime reads, observers, subscriptions and color-only layouts", async () => {
    await page.viewport(1024, 768)
    const counter = createRuntimeCounter()
    try {
      let setTone: ((tone: string) => void) | undefined

      function ThreeHostPair() {
        const [tone, setToneState] = useState("rgb(15, 23, 42)")
        setTone = setToneState
        return (
          <div
            data-testid="budget-root"
            style={{ ["--mark-color" as string]: tone }}
            className="flex flex-wrap gap-6 p-6"
          >
            <Button variant="outline" className="relative rounded-none border">
              Plain 1
            </Button>
            <a href="#p2" className="relative border px-3 py-1">
              Plain 2
            </a>
            <div className="relative border px-3 py-1">Plain 3</div>

            <Button variant="outline" className="relative rounded-none border">
              Marked 1
              <CornerMarks finish="crosshair" />
            </Button>
            <a href="#m2" className="relative border px-3 py-1">
              Marked 2
              <CornerMarks finish="dots" />
            </a>
            <div className="relative border px-3 py-1">
              Marked 3
              <CornerMarks finish="crop" />
            </div>
          </div>
        )
      }

      counter.reset()
      const view = await render(<ThreeHostPair />)

      // Zero geometry reads, observers, or subscriptions on mount across 3 marked + 3 unmarked boxes
      expect(counter.counts.geometryReads).toBe(0)
      expect(counter.counts.observers).toBe(0)
      expect(counter.counts.subscriptions).toBe(0)

      const measureBoxRects = () =>
        counter.pause(() =>
          Array.from(
            view.container.querySelectorAll<HTMLElement>(
              '[data-testid="budget-root"] > *',
            ),
            (el) => {
              const r = el.getBoundingClientRect()
              return `${r.left.toFixed(2)},${r.top.toFixed(2)},${r.width.toFixed(2)},${r.height.toFixed(2)}`
            },
          ),
        )

      const beforeRects = measureBoxRects()
      expect(
        counter.pause(
          () =>
            view.container.querySelectorAll('[data-slot="corner-marks"]')
              .length,
        ),
      ).toBe(3)

      // Color-only updates: zero reads, observers, subscriptions, and zero layout geometry changes
      counter.reset()
      let layoutChangesOnRecolor = 0
      for (const nextColor of [
        "rgb(220, 38, 38)",
        "rgb(22, 163, 74)",
        "rgb(37, 99, 235)",
      ]) {
        setTone!(nextColor)
        await new Promise((resolve) => requestAnimationFrame(resolve))
        const afterRects = measureBoxRects()
        if (afterRects.join("|") !== beforeRects.join("|")) {
          layoutChangesOnRecolor += 1
        }
      }
      expect(counter.counts.geometryReads).toBe(0)
      expect(counter.counts.observers).toBe(0)
      expect(counter.counts.subscriptions).toBe(0)
      expect(layoutChangesOnRecolor).toBe(0)

      // Negative controls: prove each counter detects one deliberately added operation
      counter.reset()
      view.container.getBoundingClientRect()
      expect(counter.counts.geometryReads).toBe(1)

      counter.reset()
      const ro = new ResizeObserver(() => {})
      ro.disconnect()
      expect(counter.counts.observers).toBe(1)

      counter.reset()
      window.matchMedia("(min-width: 768px)")
      expect(counter.counts.subscriptions).toBe(1)

      // Negative control for layout-change detector: mutating width registers a layout change
      const firstBox = counter.pause(() =>
        view.container.querySelector<HTMLElement>(
          '[data-testid="budget-root"] > *',
        )!,
      )
      const baseline = measureBoxRects()
      firstBox.style.width = "180px"
      const mutated = measureBoxRects()
      expect(mutated.join("|")).not.toBe(baseline.join("|"))
    } finally {
      counter.restore()
    }
  })
})
