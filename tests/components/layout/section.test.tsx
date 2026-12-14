import { createRef, useState } from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import {
  SECTION_ELEMENTS,
  Section,
  type SectionRules,
} from "@/components/ui/shadcn-extended/section"

import { SectionDemo } from "../../../registry/shadcn/examples/layout/section-demo"
import { runAxe } from "../../setup/axe"
import {
  expectFocusRingUnclipped,
  nextFrames,
  pressTab,
  resetEmulation,
  supportsCdp,
} from "../../setup/browser-helpers"

const activeRoots: Root[] = []
const activeContainers: HTMLElement[] = []

function createScratchContainer(): HTMLDivElement {
  const host = document.createElement("div")
  document.body.append(host)
  activeContainers.push(host)
  return host
}

function validateHtmlTreeSeparatelyFromAxe(root: Element): string[] {
  const errors: string[] = []
  const seenIds = new Set<string>()
  const elements = [root, ...Array.from(root.querySelectorAll("*"))]

  for (const el of elements) {
    const id = el.getAttribute("id")
    if (id !== null) {
      if (id.trim().length === 0) {
        errors.push(`<${el.tagName.toLowerCase()}> has empty id attribute`)
      } else if (seenIds.has(id)) {
        errors.push(`Duplicate id="${id}"`)
      } else {
        seenIds.add(id)
      }
    }

    const labelledBy = el.getAttribute("aria-labelledby")
    if (labelledBy !== null) {
      for (const refId of labelledBy.trim().split(/\s+/)) {
        if (refId.length > 0 && !document.getElementById(refId)) {
          errors.push(
            `<${el.tagName.toLowerCase()}> aria-labelledby references missing id "${refId}"`,
          )
        }
      }
    }

    if (el.tagName === "FORM" && el.parentElement?.closest("form") !== null) {
      errors.push("Nested <form> element is invalid HTML")
    }
    if (
      (el.tagName === "UL" || el.tagName === "OL") &&
      Array.from(el.children).some(
        (child) =>
          child.tagName !== "LI" &&
          child.tagName !== "SCRIPT" &&
          child.tagName !== "TEMPLATE",
      )
    ) {
      errors.push(
        `<${el.tagName.toLowerCase()}> contains invalid non-<li> direct child`,
      )
    }
    if (el.tagName === "MAIN" && el.parentElement?.closest("main") !== null) {
      errors.push("Nested <main> element is invalid HTML")
    }
  }

  return errors
}

interface EdgeRuntimeCounters {
  readonly geometryReads: number
  readonly observers: number
  readonly subscriptions: number
}

function createEdgeOperationTracker() {
  let geometryReads = 0
  let observers = 0
  let subscriptions = 0
  let active = true

  const origGetBoundingClientRect = Element.prototype.getBoundingClientRect
  const origGetClientRects = Element.prototype.getClientRects
  const origGetComputedStyle = window.getComputedStyle
  const origMatchMedia = window.matchMedia
  const origResizeObserve = ResizeObserver.prototype.observe
  const origMutationObserve = MutationObserver.prototype.observe
  const origIntersectionObserve = IntersectionObserver.prototype.observe
  const offsetWidthDesc = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "offsetWidth",
  )
  const clientWidthDesc = Object.getOwnPropertyDescriptor(
    Element.prototype,
    "clientWidth",
  )
  const scrollWidthDesc = Object.getOwnPropertyDescriptor(
    Element.prototype,
    "scrollWidth",
  )

  const liveSpies = [
    vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        if (active) geometryReads += 1
        return origGetBoundingClientRect.call(this)
      }),
    vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (
      this: Element,
    ) {
      if (active) geometryReads += 1
      return origGetClientRects.call(this)
    }),
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      if (active) geometryReads += 1
      return origGetComputedStyle.call(window, el, pseudo)
    }),
    vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        if (active) geometryReads += 1
        return offsetWidthDesc?.get?.call(this) ?? 0
      }),
    vi
      .spyOn(Element.prototype, "clientWidth", "get")
      .mockImplementation(function (this: Element) {
        if (active) geometryReads += 1
        return clientWidthDesc?.get?.call(this) ?? 0
      }),
    vi
      .spyOn(Element.prototype, "scrollWidth", "get")
      .mockImplementation(function (this: Element) {
        if (active) geometryReads += 1
        return scrollWidthDesc?.get?.call(this) ?? 0
      }),
    vi.spyOn(ResizeObserver.prototype, "observe").mockImplementation(function (
      this: ResizeObserver,
      target,
      options,
    ) {
      if (active) observers += 1
      return origResizeObserve.call(this, target, options)
    }),
    vi
      .spyOn(MutationObserver.prototype, "observe")
      .mockImplementation(function (this: MutationObserver, target, options) {
        if (active) observers += 1
        return origMutationObserve.call(this, target, options)
      }),
    vi
      .spyOn(IntersectionObserver.prototype, "observe")
      .mockImplementation(function (this: IntersectionObserver, target) {
        if (active) observers += 1
        return origIntersectionObserve.call(this, target)
      }),
    vi.spyOn(window, "matchMedia").mockImplementation((query) => {
      if (active) subscriptions += 1
      return origMatchMedia.call(window, query)
    }),
  ]

  return {
    snapshot(): EdgeRuntimeCounters {
      return { geometryReads, observers, subscriptions }
    },
    reset() {
      geometryReads = 0
      observers = 0
      subscriptions = 0
    },
    pause() {
      active = false
    },
    resume() {
      active = true
    },
    restore() {
      active = false
      for (const spy of liveSpies) spy.mockRestore()
    },
  }
}

async function sampleJoinColumnRedChannel(
  element: Element,
  sampleCount: number,
  dpr: number,
): Promise<readonly number[]> {
  const rect = element.getBoundingClientRect()
  const session = cdp()
  const { data } = (await session.send("Page.captureScreenshot", {
    format: "png",
    clip: {
      x: Math.floor(rect.left),
      y: Math.floor(rect.top),
      width: Math.ceil(rect.width),
      height: Math.ceil(rect.height),
      scale: 1,
    },
  })) as { readonly data: string }

  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  const blob = new Blob([bytes], { type: "image/png" })
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement("canvas")
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext("2d")
  if (!ctx) {
    bitmap.close()
    throw new Error("Expected 2D canvas context")
  }
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()

  const centerX = Math.floor(canvas.width / 2)
  const pixels: number[] = []
  const maxY = Math.min(canvas.height, sampleCount * dpr)
  for (let y = 0; y < maxY; y += 1) {
    const rgba = ctx.getImageData(centerX, y, 1, 1).data
    // Return green channel (255 = pure white, ~128 = 50% red once, ~64 = 50% red twice)
    pixels.push(rgba[1] ?? 255)
  }
  return pixels
}

afterEach(async () => {
  while (activeRoots.length > 0) {
    activeRoots.pop()?.unmount()
  }
  while (activeContainers.length > 0) {
    activeContainers.pop()?.remove()
  }
  document.documentElement.classList.remove("dark")
  document.documentElement.dir = ""
  await resetEmulation()
  vi.restoreAllMocks()
})

describe("Section browser runtime", () => {
  it("fills parent width, grows with content, and starts transparent with zero spacing or rules", async () => {
    function GrowthFixture() {
      const [expanded, setExpanded] = useState(false)
      return (
        <div>
          <div
            style={{
              width: "260px",
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
            }}
          >
            <Section data-testid="narrow-band">
              <div style={{ height: expanded ? "120px" : "40px" }}>
                Content block
              </div>
              <div
                style={{ marginLeft: "-8px", width: "280px", height: "8px" }}
              >
                Overflow probe
              </div>
            </Section>
          </div>
          <div style={{ width: "680px" }}>
            <Section data-testid="wide-band">
              <p>Wide content</p>
            </Section>
          </div>
          <button type="button" onClick={() => setExpanded(true)}>
            Grow content
          </button>
        </div>
      )
    }

    const view = await render(<GrowthFixture />)
    const narrow = document.querySelector<HTMLElement>(
      '[data-testid="narrow-band"]',
    )
    const wide = document.querySelector<HTMLElement>(
      '[data-testid="wide-band"]',
    )
    expect(narrow?.tagName).toBe("SECTION")
    expect(narrow?.dataset.slot).toBe("section")
    expect(narrow?.hasAttribute("data-rules")).toBe(false)

    const narrowStyle = getComputedStyle(narrow!)
    expect(narrowStyle.backgroundColor).toBe("rgba(0, 0, 0, 0)")
    expect(narrowStyle.overflowX).toBe("visible")
    expect(narrowStyle.overflowY).toBe("visible")
    expect(narrowStyle.marginTop).toBe("0px")
    expect(narrowStyle.marginBottom).toBe("0px")
    expect(narrowStyle.paddingTop).toBe("0px")
    expect(narrowStyle.paddingBottom).toBe("0px")
    expect(getComputedStyle(narrow!, "::before").content).toBe("none")
    expect(getComputedStyle(narrow!, "::after").content).toBe("none")

    expect(narrow!.getBoundingClientRect().width).toBeCloseTo(260, 1)
    expect(wide!.getBoundingClientRect().width).toBeCloseTo(680, 1)
    const initialHeight = narrow!.getBoundingClientRect().height
    expect(initialHeight).toBeCloseTo(48, 1)

    await page.getByRole("button", { name: "Grow content" }).click()
    expect(narrow!.getBoundingClientRect().height).toBeCloseTo(128, 1)

    await view.unmount()
  })

  it("exposes discoverable headings, named region only with aria-labelledby, valid HTML separately from axe, and all nine hosts", async () => {
    const formRef = createRef<HTMLFormElement>()
    let submittedTag = ""
    let clickedTag = ""

    const untypedSpread: Record<string, unknown> = {
      "data-slot": "hijacked",
      "data-rules": "top bottom",
      "data-testid": "spread-guard-band",
      "data-category": "docs",
    }

    const view = await render(
      <div data-testid="semantics-root">
        <SectionDemo />

        <Section data-testid="heading-only-section">
          <h2>Unlabelled section heading</h2>
          <p>Heading stays discoverable without creating a region landmark.</p>
        </Section>

        <Section
          aria-labelledby="named-region-title"
          data-testid="named-region-section"
          onClick={(event) => {
            clickedTag = event.currentTarget.tagName
          }}
        >
          <h2 id="named-region-title">Named region heading</h2>
          <p>Named via aria-labelledby.</p>
        </Section>

        <Section as="div" data-testid="visual-band">
          <p>Purely visual band</p>
        </Section>

        <Section {...(untypedSpread as object)}>
          <p>Spread guard</p>
        </Section>

        <div data-testid="all-nine-hosts">
          {SECTION_ELEMENTS.map((tag) =>
            tag === "form" ? (
              <Section
                key={tag}
                as="form"
                ref={formRef}
                action="/submit"
                method="post"
                noValidate
                aria-label="Section intake form"
                data-testid={`host-${tag}`}
                onSubmit={(event) => {
                  event.preventDefault()
                  submittedTag = event.currentTarget.tagName
                }}
              >
                <button type="submit">Submit section form</button>
              </Section>
            ) : (
              <Section
                key={tag}
                as={tag}
                aria-label={tag === "nav" ? "Section nav band" : undefined}
                data-testid={`host-${tag}`}
              >
                <span>{tag}</span>
              </Section>
            ),
          )}
        </div>
      </div>,
    )

    // Both headings remain discoverable
    await expect
      .element(
        page.getByRole("heading", { name: "Unlabelled section heading" }),
      )
      .toBeVisible()
    await expect
      .element(page.getByRole("heading", { name: "Named region heading" }))
      .toBeVisible()

    // Only explicitly named Sections expose region landmarks (SectionDemo + named-region-section)
    const regions = await page.getByRole("region").all()
    const regionNames = regions.map((loc) =>
      loc.element().getAttribute("aria-labelledby"),
    )
    expect(regionNames).toEqual([
      "section-demo-highlights-heading",
      "named-region-title",
    ])
    await expect
      .element(page.getByRole("region", { name: "Named region heading" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("region", { name: "Section release highlights" }))
      .toBeVisible()

    // Click and form submit target types + ref
    await page.getByText("Named via aria-labelledby.").click()
    expect(clickedTag).toBe("SECTION")

    expect(formRef.current?.tagName).toBe("FORM")
    expect(formRef.current?.getAttribute("action")).toBe("/submit")
    expect(formRef.current?.getAttribute("method")).toBe("post")
    expect(formRef.current?.noValidate).toBe(true)
    await page.getByRole("button", { name: "Submit section form" }).click()
    expect(submittedTag).toBe("FORM")

    // Verify all 9 hosts keep data-slot="section"
    for (const tag of SECTION_ELEMENTS) {
      const host = document.querySelector<HTMLElement>(
        `[data-testid="host-${tag}"]`,
      )
      expect(host?.tagName.toLowerCase()).toBe(tag)
      expect(host?.dataset.slot).toBe("section")
    }

    // Conflicting runtime spread cannot override slot or forge rules
    const spreadBand = document.querySelector<HTMLElement>(
      '[data-testid="spread-guard-band"]',
    )
    expect(spreadBand?.dataset.slot).toBe("section")
    expect(spreadBand?.hasAttribute("data-rules")).toBe(false)
    expect(spreadBand?.dataset.category).toBe("docs")
    expect(getComputedStyle(spreadBand!, "::before").content).toBe("none")
    expect(getComputedStyle(spreadBand!, "::after").content).toBe("none")

    // Separate HTML validity check AND axe check
    const semanticsRoot = document.querySelector(
      '[data-testid="semantics-root"]',
    )!
    expect(validateHtmlTreeSeparatelyFromAxe(semanticsRoot)).toEqual([])
    const axe = await runAxe(semanticsRoot)
    expect(axe.violations).toEqual([])

    await view.unmount()
  })

  it("resolves rules, inherited and local CSS tokens, dotted/dashed styles, opacity fading, logical side visibility, and light/dark themes", async () => {
    const view = await render(
      <div
        data-testid="token-ancestor"
        style={
          {
            "--section-rule-color": "rgb(18, 92, 180)",
            "--section-rule-width": "2px",
            "--section-rule-style": "dashed",
            "--section-rule-opacity": "0.5",
          } as React.CSSProperties
        }
      >
        <Section rules data-testid="inherited-both">
          <p data-testid="faded-content">Inherited dashed band</p>
        </Section>

        <Section
          rules
          data-testid="local-override"
          style={
            {
              "--section-rule-color": "rgb(180, 32, 48)",
              "--section-rule-width": "3px",
              "--section-rule-style": "dotted",
              "--section-rule-opacity": "0.25",
              "--section-rule-visibility": "hidden",
              "--section-rule-block-start-visibility": "visible",
            } as React.CSSProperties
          }
        >
          <p data-testid="local-content">
            Local dotted + logical start visible
          </p>
        </Section>

        <Section
          rules="top"
          data-testid="top-only"
          style={
            {
              "--section-rule-block-end-visibility": "visible",
            } as React.CSSProperties
          }
        >
          <p>Top only (CSS cannot reveal excluded bottom)</p>
        </Section>

        <Section
          rules="bottom"
          data-testid="bottom-only"
          style={
            {
              "--section-rule-block-start-visibility": "visible",
              "--section-rule-block-end-visibility": "hidden",
            } as React.CSSProperties
          }
        >
          <p>Bottom eligible but CSS-hidden</p>
        </Section>
      </div>,
    )

    // Default theme border check on a sibling outside ancestor overrides
    const defaultHost = createScratchContainer()
    defaultHost.innerHTML = renderToString(
      <Section rules data-testid="theme-default">
        <p>Default border</p>
      </Section>,
    )
    const themeDefaultEl = defaultHost.querySelector<HTMLElement>(
      '[data-testid="theme-default"]',
    )!
    const lightBorder = getComputedStyle(
      themeDefaultEl,
      "::before",
    ).borderTopColor
    expect(getComputedStyle(themeDefaultEl, "::before").borderTopWidth).toBe(
      "1px",
    )
    expect(getComputedStyle(themeDefaultEl, "::before").borderTopStyle).toBe(
      "solid",
    )
    expect(getComputedStyle(themeDefaultEl, "::before").opacity).toBe("1")
    expect(getComputedStyle(themeDefaultEl, "::before").visibility).toBe(
      "visible",
    )

    // Switch to dark theme and verify stroke color tracks --border
    document.documentElement.classList.add("dark")
    await nextFrames(2)
    const darkBorder = getComputedStyle(
      themeDefaultEl,
      "::before",
    ).borderTopColor
    expect(darkBorder).not.toBe(lightBorder)
    document.documentElement.classList.remove("dark")

    // Inherited dashed rules + opacity leaves content fully opaque
    const inherited = document.querySelector<HTMLElement>(
      '[data-testid="inherited-both"]',
    )!
    const inheritedTop = getComputedStyle(inherited, "::before")
    const inheritedBottom = getComputedStyle(inherited, "::after")
    expect(inheritedTop.borderTopColor).toBe("rgb(18, 92, 180)")
    expect(inheritedTop.borderTopWidth).toBe("2px")
    expect(inheritedTop.borderTopStyle).toBe("dashed")
    expect(inheritedTop.opacity).toBe("0.5")
    expect(inheritedBottom.borderBottomColor).toBe("rgb(18, 92, 180)")
    expect(inheritedBottom.borderBottomStyle).toBe("dashed")
    expect(
      getComputedStyle(document.querySelector('[data-testid="faded-content"]')!)
        .opacity,
    ).toBe("1")

    // Local dotted override + logical block-start wins over shared hidden visibility
    const local = document.querySelector<HTMLElement>(
      '[data-testid="local-override"]',
    )!
    expect(getComputedStyle(local, "::before").borderTopColor).toBe(
      "rgb(180, 32, 48)",
    )
    expect(getComputedStyle(local, "::before").borderTopWidth).toBe("3px")
    expect(getComputedStyle(local, "::before").borderTopStyle).toBe("dotted")
    expect(getComputedStyle(local, "::before").opacity).toBe("0.25")
    expect(getComputedStyle(local, "::before").visibility).toBe("visible")
    expect(getComputedStyle(local, "::after").visibility).toBe("hidden")
    expect(
      getComputedStyle(document.querySelector('[data-testid="local-content"]')!)
        .visibility,
    ).toBe("visible")

    // Excluded side stays absent even when logical visibility requests visible
    const topOnly = document.querySelector<HTMLElement>(
      '[data-testid="top-only"]',
    )!
    expect(getComputedStyle(topOnly, "::before").content).not.toBe("none")
    expect(getComputedStyle(topOnly, "::after").content).toBe("none")

    // Eligible side can be hidden and then restored in CSS
    const bottomOnly = document.querySelector<HTMLElement>(
      '[data-testid="bottom-only"]',
    )!
    expect(getComputedStyle(bottomOnly, "::before").content).toBe("none")
    expect(getComputedStyle(bottomOnly, "::after").visibility).toBe("hidden")
    bottomOnly.style.setProperty(
      "--section-rule-block-end-visibility",
      "visible",
    )
    await nextFrames(1)
    expect(getComputedStyle(bottomOnly, "::after").visibility).toBe("visible")

    await view.unmount()
  })

  it("preserves bounds, 448px query width, input identity, focus, and edge link clicks across hydration and themes", async () => {
    await page.viewport(960, 720)

    let edgeClickCount = 0

    function HydratedBandApp({
      initialWidth = 448,
    }: {
      readonly initialWidth?: number
    }) {
      const [width, setWidth] = useState(initialWidth)
      const [rules, setRules] = useState<SectionRules>(true)
      const [strokePx, setStrokePx] = useState(1)
      return (
        <div data-testid="hydration-wrapper" style={{ width: `${width}px` }}>
          <Section
            rules={rules}
            data-testid="hydrated-section"
            style={
              { "--section-rule-width": `${strokePx}px` } as React.CSSProperties
            }
          >
            <div className="@container w-full">
              <div
                className="grid grid-cols-1 @md:grid-cols-2"
                data-testid="cq-grid"
              >
                <div>
                  <a
                    href="#edge-top"
                    data-testid="edge-top-link"
                    className="block py-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    onClick={(event) => {
                      event.preventDefault()
                      edgeClickCount += 1
                    }}
                  >
                    Top edge link
                  </a>
                </div>
                <div>
                  <input
                    aria-label="Draft title"
                    data-testid="hydrated-input"
                    defaultValue="Hello world"
                  />
                </div>
              </div>
            </div>
          </Section>
          <button
            type="button"
            onClick={() =>
              setStrokePx((prev) => (prev === 1 ? 4 : prev === 4 ? 0 : 1))
            }
          >
            Cycle stroke
          </button>
          <button
            type="button"
            onClick={() => setRules((prev) => (prev ? false : true))}
          >
            Toggle rules
          </button>
          <button type="button" onClick={() => setWidth(447)}>
            Set 447
          </button>
          <button type="button" onClick={() => setWidth(448)}>
            Set 448
          </button>
          <button type="button" onClick={() => setWidth(449)}>
            Set 449
          </button>
        </div>
      )
    }

    // 1. Pre-hydration SSR markup (simulates scripts disabled / first paint)
    const host = createScratchContainer()
    host.style.padding = "16px"
    host.style.overflow = "auto"
    host.innerHTML = renderToString(<HydratedBandApp initialWidth={448} />)
    await nextFrames(2)

    const preHydrationSection = host.querySelector<HTMLElement>(
      '[data-testid="hydrated-section"]',
    )!
    const preHydrationGrid = host.querySelector<HTMLElement>(
      '[data-testid="cq-grid"]',
    )!
    const preHydrationInput = host.querySelector<HTMLInputElement>(
      '[data-testid="hydrated-input"]',
    )!
    expect(
      getComputedStyle(preHydrationSection, "::before").borderTopWidth,
    ).toBe("1px")
    const preRect = preHydrationSection.getBoundingClientRect()
    expect(preRect.width).toBeCloseTo(448, 1)
    expect(preHydrationGrid.offsetWidth).toBe(448)
    // At 448px (28rem), container query switches to 2 columns
    expect((preHydrationGrid.children[0] as HTMLElement).offsetTop).toBe(
      (preHydrationGrid.children[1] as HTMLElement).offsetTop,
    )

    // 2. Hydrate with zero errors
    const consoleErrorSpy = vi.spyOn(console, "error")
    const root = hydrateRoot(host, <HydratedBandApp initialWidth={448} />)
    activeRoots.push(root)
    await nextFrames(3)
    expect(consoleErrorSpy).not.toHaveBeenCalled()

    // Focus input and establish selection before toggling strokes and resizing
    const input = host.querySelector<HTMLInputElement>(
      '[data-testid="hydrated-input"]',
    )!
    expect(input).toBe(preHydrationInput)
    input.focus()
    input.setSelectionRange(2, 7)

    // Cycle 1px -> 4px -> 0px -> 1px and verify identical bounds, 448px query width, node identity, and selection
    for (const expectedWidth of ["4px", "0px", "1px"]) {
      await page.getByRole("button", { name: "Cycle stroke" }).click()
      await nextFrames(1)
      expect(
        getComputedStyle(preHydrationSection, "::before").borderTopWidth,
      ).toBe(expectedWidth)
      const rect = preHydrationSection.getBoundingClientRect()
      expect(rect.width).toBeCloseTo(preRect.width, 1)
      expect(rect.height).toBeCloseTo(preRect.height, 1)
      expect(preHydrationGrid.offsetWidth).toBe(448)
      expect((preHydrationGrid.children[0] as HTMLElement).offsetTop).toBe(
        (preHydrationGrid.children[1] as HTMLElement).offsetTop,
      )
      expect(host.querySelector('[data-testid="hydrated-input"]')).toBe(
        preHydrationInput,
      )
      expect(input.selectionStart).toBe(2)
      expect(input.selectionEnd).toBe(7)
    }

    // Check immediately below (447px -> 1 col), at (448px -> 2 cols), and above (449px -> 2 cols) in LTR & RTL and light & dark
    for (const dir of ["ltr", "rtl"] as const) {
      document.documentElement.dir = dir
      for (const dark of [false, true]) {
        document.documentElement.classList.toggle("dark", dark)
        await page.getByRole("button", { name: "Set 447" }).click()
        await nextFrames(1)
        expect(preHydrationGrid.offsetWidth).toBe(447)
        expect(
          (preHydrationGrid.children[0] as HTMLElement).offsetTop,
        ).not.toBe((preHydrationGrid.children[1] as HTMLElement).offsetTop)

        await page.getByRole("button", { name: "Set 448" }).click()
        await nextFrames(1)
        expect(preHydrationGrid.offsetWidth).toBe(448)
        expect((preHydrationGrid.children[0] as HTMLElement).offsetTop).toBe(
          (preHydrationGrid.children[1] as HTMLElement).offsetTop,
        )

        await page.getByRole("button", { name: "Set 449" }).click()
        await nextFrames(1)
        expect(preHydrationGrid.offsetWidth).toBe(449)
        expect((preHydrationGrid.children[0] as HTMLElement).offsetTop).toBe(
          (preHydrationGrid.children[1] as HTMLElement).offsetTop,
        )
      }
    }
    document.documentElement.dir = ""
    document.documentElement.classList.remove("dark")

    // Visible focus ring & keyboard/pointer activation on an edge link with 4px top rule
    await page.getByRole("button", { name: "Cycle stroke" }).click()
    await nextFrames(1)
    expect(
      getComputedStyle(preHydrationSection, "::before").borderTopWidth,
    ).toBe("4px")

    const topLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="edge-top-link"]',
    )!
    // Pointer click right on the edge link succeeds (rule has pointer-events: none)
    await page.getByTestId("edge-top-link").click()
    expect(edgeClickCount).toBe(1)

    // Keyboard focus & Enter activation + unclipped focus ring (Shift+Tab from input lands on edge link)
    input.focus()
    await pressTab({ shift: true })
    expect(document.activeElement).toBe(topLink)
    expect(getComputedStyle(topLink).outlineStyle).not.toBe("none")
    expectFocusRingUnclipped(topLink, 3)
    await userEvent.keyboard("{Enter}")
    expect(edgeClickCount).toBe(2)
  })

  it("distinguishes a single shared translucent join from gaps, adjacent lines, and dark overlaps at fractional widths and densities", async () => {
    const view = await render(
      <div style={{ backgroundColor: "rgb(255, 255, 255)", padding: "16px" }}>
        <div
          data-testid="join-single"
          style={
            {
              width: "333.5px",
              "--section-rule-color": "rgba(255, 0, 0, 0.5)",
              "--section-rule-width": "2px",
            } as React.CSSProperties
          }
        >
          <Section style={{ height: "20px" }}>
            <div className="relative h-full bg-white" />
          </Section>
          <Section rules="top" style={{ height: "20px" }}>
            <div className="relative h-full bg-white" />
          </Section>
        </div>

        <div
          data-testid="join-doubled"
          style={
            {
              width: "333.5px",
              "--section-rule-color": "rgba(255, 0, 0, 0.5)",
              "--section-rule-width": "2px",
            } as React.CSSProperties
          }
        >
          <Section rules="bottom" style={{ height: "20px" }}>
            <div className="relative h-full bg-white" />
          </Section>
          <Section rules="top" style={{ height: "20px" }}>
            <div className="relative h-full bg-white" />
          </Section>
        </div>

        <div data-testid="join-none" style={{ width: "333.5px" }}>
          <Section style={{ height: "20px" }}>
            <div className="relative h-full bg-white" />
          </Section>
          <Section style={{ height: "20px" }}>
            <div className="relative h-full bg-white" />
          </Section>
        </div>
      </div>,
    )

    const singleEl = document.querySelector('[data-testid="join-single"]')!
    const doubledEl = document.querySelector('[data-testid="join-doubled"]')!
    const noneEl = document.querySelector('[data-testid="join-none"]')!

    expect(singleEl.getBoundingClientRect().width).toBeCloseTo(333.5, 1)
    expect(doubledEl.getBoundingClientRect().width).toBeCloseTo(333.5, 1)

    if (supportsCdp()) {
      for (const dpr of [1, 2]) {
        await cdp().send("Emulation.setDeviceMetricsOverride", {
          width: 800,
          height: 600,
          deviceScaleFactor: dpr,
          mobile: false,
        })
        await nextFrames(2)

        const singleGreens = await sampleJoinColumnRedChannel(singleEl, 40, dpr)
        const doubledGreens = await sampleJoinColumnRedChannel(
          doubledEl,
          40,
          dpr,
        )
        const noneGreens = await sampleJoinColumnRedChannel(noneEl, 40, dpr)

        const countTintedRows = (greens: readonly number[]) =>
          greens.filter((g) => g < 220).length

        // None has 0 tinted rows; single has exactly 2px * dpr tinted rows (visible over opaque relative white child!); doubled has 4px * dpr tinted rows
        expect(countTintedRows(noneGreens)).toBe(0)
        expect(countTintedRows(singleGreens)).toBe(2 * dpr)
        expect(countTintedRows(doubledGreens)).toBe(4 * dpr)
        // Translucent single line preserves ~50% blend (green channel ~128, not darkened overlap ~64)
        const minSingleGreen = Math.min(...singleGreens)
        expect(minSingleGreen).toBeGreaterThan(100)
        expect(minSingleGreen).toBeLessThan(160)
      }
      await resetEmulation()
    }

    await view.unmount()
  })

  it("counts zero edge wrappers, excluded-side elements, geometry reads, observers, and subscriptions across three Section hosts (with negative controls)", async () => {
    const tracker = createEdgeOperationTracker()

    function ThreeBands({
      enabled,
      width,
    }: {
      readonly enabled: boolean
      readonly width: number
    }) {
      return (
        <div data-testid="three-bands" style={{ width: `${width}px` }}>
          <Section rules={enabled}>
            <p>First band</p>
          </Section>
          <Section as="div" rules={enabled ? "top" : false}>
            <p>Second band</p>
          </Section>
          <Section as="article" rules={enabled ? "bottom" : false}>
            <p>Third band</p>
          </Section>
        </div>
      )
    }

    tracker.reset()
    const view = await render(<ThreeBands enabled={false} width={480} />)
    await nextFrames(2)
    const offCounts = tracker.snapshot()
    tracker.pause()

    const container = document.querySelector('[data-testid="three-bands"]')!
    expect(container.querySelectorAll('[data-slot="section"]')).toHaveLength(3)
    expect(container.querySelectorAll("*")).toHaveLength(6)

    // Enable rules and resize three consecutive times
    tracker.reset()
    tracker.resume()
    await view.rerender(<ThreeBands enabled={true} width={480} />)
    await nextFrames(1)
    await view.rerender(<ThreeBands enabled={true} width={360} />)
    await nextFrames(1)
    await view.rerender(<ThreeBands enabled={true} width={620} />)
    await nextFrames(2)
    const onCounts = tracker.snapshot()
    tracker.pause()

    expect(offCounts).toEqual({
      geometryReads: 0,
      observers: 0,
      subscriptions: 0,
    })
    expect(onCounts).toEqual({
      geometryReads: 0,
      observers: 0,
      subscriptions: 0,
    })
    expect(container.querySelectorAll('[data-slot="section"]')).toHaveLength(3)
    expect(container.querySelectorAll("*")).toHaveLength(6)

    // Negative controls: prove each counter fails when one extra operation is injected
    tracker.reset()
    tracker.resume()
    container.getBoundingClientRect()
    const ro = new ResizeObserver(() => {})
    ro.observe(container)
    window.matchMedia("(min-width: 48rem)")
    const injectedCounts = tracker.snapshot()
    ro.disconnect()
    tracker.restore()

    expect(injectedCounts.geometryReads).toBeGreaterThan(0)
    expect(injectedCounts.observers).toBeGreaterThan(0)
    expect(injectedCounts.subscriptions).toBeGreaterThan(0)

    await view.unmount()
  })

  it("supports opting into standalone pattern-hatched on Section while keeping section free of pattern dependencies", async () => {
    const view = await render(
      <div style={{ width: "420px" }}>
        <Section
          as="div"
          rules
          className="pattern-hatched bg-card p-6"
          data-testid="hatched-section"
        >
          <p>Hatched band content</p>
        </Section>
      </div>,
    )

    const band = document.querySelector<HTMLElement>(
      '[data-testid="hatched-section"]',
    )!
    expect(band.dataset.slot).toBe("section")
    expect(band.children).toHaveLength(1)
    expect(getComputedStyle(band).backgroundImage).toContain(
      "repeating-linear-gradient",
    )
    expect(getComputedStyle(band, "::before").borderTopWidth).toBe("1px")
    expect(getComputedStyle(band, "::after").borderBottomWidth).toBe("1px")
    expect(band.getBoundingClientRect().width).toBeCloseTo(420, 1)

    await view.unmount()
  })
})
