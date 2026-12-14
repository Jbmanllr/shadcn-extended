import { createRef, useState } from "react"
import { hydrateRoot, type Root } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import {
  CONTAINER_ELEMENTS,
  Container,
  type ContainerRails,
} from "@/components/ui/shadcn-extended/container"
import {
  CORNER_MARKS_FINISHES,
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"
import { Section } from "@/components/ui/shadcn-extended/section"

import { ContainerDemo } from "../../../registry/shadcn/examples/layout/container-demo"
import containerManifest from "../../../registry/shadcn/ui/layout/container.manifest.json"
import cornerMarksManifest from "../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import { runAxe } from "../../setup/axe"
import {
  expectFocusRingUnclipped,
  nextFrames,
  pressTab,
  resetEmulation,
  supportsCdp,
} from "../../setup/browser-helpers"
import { createLayoutRuntimeCounter } from "../../setup/layout-runtime-counter"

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

interface DecodedImage {
  readonly width: number
  readonly height: number
  readonly data: Uint8ClampedArray
}

async function decodePngBase64(base64: string): Promise<DecodedImage> {
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error("Failed to decode screenshot PNG"))
    img.src = `data:image/png;base64,${base64}`
  })
  const canvas = document.createElement("canvas")
  canvas.width = img.naturalWidth
  canvas.height = img.naturalHeight
  const ctx = canvas.getContext("2d")
  if (!ctx) {
    throw new Error("2D canvas context unavailable")
  }
  ctx.drawImage(img, 0, 0)
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return {
    width: canvas.width,
    height: canvas.height,
    data: imageData.data,
  }
}

async function captureElementPng(element: Element): Promise<DecodedImage> {
  if (supportsCdp()) {
    const rect = element.getBoundingClientRect()
    const frameRect = window.frameElement?.getBoundingClientRect()
    const { data } = (await cdp().send("Page.captureScreenshot", {
      format: "png",
      clip: {
        x: Math.floor((frameRect?.left ?? 0) + rect.left),
        y: Math.floor((frameRect?.top ?? 0) + rect.top),
        width: Math.ceil(rect.width),
        height: Math.ceil(rect.height),
        scale: 1,
      },
    })) as { readonly data: string }
    return decodePngBase64(data)
  }
  const shot = (await page.elementLocator(element).screenshot({
    save: false,
    base64: true,
  })) as string | { readonly base64: string }
  return decodePngBase64(typeof shot === "string" ? shot : shot.base64)
}

function countVividRedPixelsInRect(
  image: DecodedImage,
  dpr: number,
  cssLeft: number,
  cssTop: number,
  cssWidth: number,
  cssHeight: number,
): number {
  const x0 = Math.max(0, Math.floor(cssLeft * dpr))
  const y0 = Math.max(0, Math.floor(cssTop * dpr))
  const x1 = Math.min(image.width, Math.ceil((cssLeft + cssWidth) * dpr))
  const y1 = Math.min(image.height, Math.ceil((cssTop + cssHeight) * dpr))
  let hits = 0
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const idx = (y * image.width + x) * 4
      const r = image.data[idx]
      const g = image.data[idx + 1]
      const b = image.data[idx + 2]
      if (r - g >= 50 && r - b >= 50) {
        hits += 1
      }
    }
  }
  return hits
}

async function readCdpLayoutCount(): Promise<number> {
  const { metrics } = (await cdp().send("Performance.getMetrics")) as {
    readonly metrics: ReadonlyArray<{
      readonly name: string
      readonly value: number
    }>
  }
  const entry = metrics.find((metric) => metric.name === "LayoutCount")
  if (!entry) {
    throw new Error(
      "Expected CDP Performance.getMetrics to include LayoutCount",
    )
  }
  return entry.value
}

function buildContainerScriptsDisabledSrcDoc(): string {
  const cornerCss = serializeManifestCssTree(
    cornerMarksManifest.css as Record<string, unknown>,
  )
  const containerCss = serializeManifestCssTree(
    containerManifest.css as Record<string, unknown>,
  )
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 28px;
    background: rgb(255, 255, 255);
    color: rgb(15, 23, 42);
    font: 12px/1.2 sans-serif;
    --border: rgb(210, 215, 225);
    --mark-color: rgb(220, 38, 38);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 44px;
    margin-bottom: 44px;
  }
  .standalone-box {
    position: relative;
    width: 72px;
    height: 44px;
    border: 1px solid rgb(210, 215, 225);
    background: rgb(255, 255, 255);
  }
  .container-host {
    --layout-max-width: 72px;
    height: 44px;
    margin-inline: 0;
    background: rgb(255, 255, 255);
  }
  .join {
    display: flex;
    align-items: center;
  }
  .join-right {
    position: relative;
    width: 72px;
    height: 44px;
    background: rgb(230, 240, 255);
  }
  ${cornerCss}
  ${containerCss}
</style>
</head>
<body>
  <script>window.__CONTAINER_SCRIPT_RAN = true;</script>
  <div class="row">
    <div id="plain-container" data-slot="container" class="container-host"></div>
    <div id="standalone-crosshair" class="standalone-box"><span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair"></span></div>
    <div id="container-crosshair" data-slot="container" data-rails="start end" class="container-host"><span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair"></span></div>
    <div id="container-dots" data-slot="container" data-rails="start end" class="container-host"><span aria-hidden="true" data-slot="corner-marks" data-finish="dots"></span></div>
    <div id="container-brackets" data-slot="container" data-rails="start end" class="container-host"><span aria-hidden="true" data-slot="corner-marks" data-finish="brackets"></span></div>
    <div id="container-extend" data-slot="container" data-rails="start end" class="container-host"><span aria-hidden="true" data-slot="corner-marks" data-finish="extend"></span></div>
    <div id="container-crop" data-slot="container" data-rails="start end" class="container-host"><span aria-hidden="true" data-slot="corner-marks" data-finish="crop"></span></div>
  </div>
  <div class="row">
    <div id="no-rails-corners" data-slot="container" class="container-host"><span aria-hidden="true" data-slot="corner-marks" data-finish="brackets"></span></div>
    <div class="join">
      <div id="opaque-join-container" data-slot="container" data-rails="start end" class="container-host"><span aria-hidden="true" data-slot="corner-marks" data-finish="extend"></span></div>
      <div id="opaque-join-sibling" class="join-right"></div>
    </div>
    <div id="ltr-suppressed" dir="ltr" data-slot="container" data-rails="start end" class="container-host" style="--corner-start-end: transparent;"><span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair"></span></div>
    <div id="rtl-suppressed" dir="rtl" data-slot="container" data-rails="start end" class="container-host" style="--corner-start-end: transparent;"><span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair"></span></div>
  </div>
</body>
</html>`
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

describe("Container browser runtime", () => {
  it("centers up to --container-7xl with zero padding, honors inherited --layout-max-width, uncapped siblings, inline-start alignment in LTR and RTL, and fixed rails around narrowed articles", async () => {
    await page.viewport(1440, 900)

    const view = await render(
      <div className="w-full">
        {/* Narrow parent: zero padding / minimum gutter */}
        <div style={{ width: "320px" }} data-testid="narrow-parent">
          <Container data-testid="narrow-container">
            <p>Full narrow width</p>
          </Container>
        </div>

        {/* Wide parent: default --container-7xl (80rem = 1280px) centered */}
        <div style={{ width: "1440px" }} data-testid="wide-parent">
          <Container data-testid="default-cap-container">
            <p>Default 80rem cap</p>
          </Container>
        </div>

        {/* Custom --container-7xl theme override */}
        <div
          style={
            {
              width: "1440px",
              "--container-7xl": "60rem",
            } as React.CSSProperties
          }
          data-testid="custom-theme-parent"
        >
          <Container data-testid="custom-theme-container">
            <p>Custom 60rem host cap</p>
          </Container>
        </div>

        {/* Inherited --layout-max-width + uncapped max-w-none sibling + narrow article vs narrow Container */}
        <div
          style={
            {
              width: "1000px",
              "--layout-max-width": "640px",
            } as React.CSSProperties
          }
          data-testid="shared-cap-parent"
        >
          <Container rails data-testid="shared-cap-container">
            <article
              data-testid="narrowed-article"
              className="mx-auto max-w-[300px]"
            >
              Narrowed article inside fixed rails
            </article>
          </Container>

          <Container
            rails
            data-testid="narrowed-container"
            className="max-w-[420px]"
          >
            <p>Narrowed Container moves rails</p>
          </Container>

          <Container data-testid="uncapped-sibling" className="max-w-none">
            <p>Uncapped sibling</p>
          </Container>
        </div>

        {/* Logical inline-start alignment in LTR and RTL */}
        <div
          dir="ltr"
          style={{ width: "800px" }}
          data-testid="ltr-align-parent"
        >
          <Container
            rails
            data-testid="ltr-start-aligned"
            className="ms-0 me-auto max-w-[400px]"
          >
            <p>LTR start aligned</p>
          </Container>
        </div>

        <div
          dir="rtl"
          style={{ width: "800px" }}
          data-testid="rtl-align-parent"
        >
          <Container
            rails
            data-testid="rtl-start-aligned"
            className="ms-0 me-auto max-w-[400px]"
          >
            <p>RTL start aligned</p>
          </Container>
        </div>
      </div>,
    )

    // 1. Narrow parent uses full 320px with zero padding/gutter
    const narrow = document.querySelector<HTMLElement>(
      '[data-testid="narrow-container"]',
    )!
    expect(narrow.tagName).toBe("DIV")
    expect(narrow.dataset.slot).toBe("container")
    expect(narrow.hasAttribute("data-rails")).toBe(false)
    const narrowStyle = getComputedStyle(narrow)
    expect(narrowStyle.paddingLeft).toBe("0px")
    expect(narrowStyle.paddingRight).toBe("0px")
    expect(narrowStyle.paddingTop).toBe("0px")
    expect(narrowStyle.paddingBottom).toBe("0px")
    expect(narrow.getBoundingClientRect().width).toBeCloseTo(320, 1)

    // 2. Wide parent centers at 80rem (1280px)
    const wideParentRect = document
      .querySelector('[data-testid="wide-parent"]')!
      .getBoundingClientRect()
    const defaultCapRect = document
      .querySelector('[data-testid="default-cap-container"]')!
      .getBoundingClientRect()
    expect(defaultCapRect.width).toBeCloseTo(1280, 1)
    expect(
      Math.abs(
        defaultCapRect.left -
          wideParentRect.left -
          (wideParentRect.right - defaultCapRect.right),
      ),
    ).toBeLessThan(1)

    // 3. Custom --container-7xl theme override (60rem = 960px)
    expect(
      document
        .querySelector('[data-testid="custom-theme-container"]')!
        .getBoundingClientRect().width,
    ).toBeCloseTo(960, 1)

    // 4. Shared --layout-max-width (640px), narrowed inner article keeps rails at 640px, narrowed Container moves rails to 420px, uncapped max-w-none fills 1000px
    const sharedCapRect = document
      .querySelector('[data-testid="shared-cap-container"]')!
      .getBoundingClientRect()
    const narrowedArticleRect = document
      .querySelector('[data-testid="narrowed-article"]')!
      .getBoundingClientRect()
    const narrowedContainerRect = document
      .querySelector('[data-testid="narrowed-container"]')!
      .getBoundingClientRect()
    const uncappedRect = document
      .querySelector('[data-testid="uncapped-sibling"]')!
      .getBoundingClientRect()

    expect(sharedCapRect.width).toBeCloseTo(640, 1)
    expect(narrowedArticleRect.width).toBeCloseTo(300, 1)
    expect(narrowedContainerRect.width).toBeCloseTo(420, 1)
    expect(narrowedContainerRect.left).toBeGreaterThan(sharedCapRect.left + 50)
    expect(uncappedRect.width).toBeCloseTo(1000, 1)

    // 5. Inline-start alignment in LTR (flush left) and RTL (flush right)
    const ltrParent = document
      .querySelector('[data-testid="ltr-align-parent"]')!
      .getBoundingClientRect()
    const ltrAligned = document
      .querySelector('[data-testid="ltr-start-aligned"]')!
      .getBoundingClientRect()
    expect(ltrAligned.width).toBeCloseTo(400, 1)
    expect(Math.abs(ltrAligned.left - ltrParent.left)).toBeLessThan(1)

    const rtlParent = document
      .querySelector('[data-testid="rtl-align-parent"]')!
      .getBoundingClientRect()
    const rtlAligned = document
      .querySelector('[data-testid="rtl-start-aligned"]')!
      .getBoundingClientRect()
    expect(rtlAligned.width).toBeCloseTo(400, 1)
    expect(Math.abs(rtlAligned.right - rtlParent.right)).toBeLessThan(1)

    await view.unmount()
  })

  it("compares neutral div vs named nav host, verifies all nine hosts, form refs/events, spread protection, separate HTML validation, and axe", async () => {
    const formRef = createRef<HTMLFormElement>()
    let submittedTag = ""
    let clickedTag = ""

    const untypedSpread: Record<string, unknown> = {
      "data-slot": "hijacked",
      "data-rails": "start end",
      "data-testid": "spread-guard-container",
      "data-category": "editorial",
    }

    const view = await render(
      <div data-testid="semantics-root">
        <ContainerDemo />

        <Container
          data-testid="neutral-container"
          onClick={(event) => {
            clickedTag = event.currentTarget.tagName
          }}
        >
          <p>Neutral container without landmark semantics.</p>
        </Container>

        <Container
          as="nav"
          aria-label="Container outline landmark"
          rails
          data-testid="named-nav-container"
        >
          <a href="#outline">Outline link</a>
        </Container>

        <Container {...(untypedSpread as object)}>
          <p>Spread guard</p>
        </Container>

        <div data-testid="all-nine-hosts">
          {CONTAINER_ELEMENTS.map((tag) =>
            tag === "form" ? (
              <Container
                key={tag}
                as="form"
                ref={formRef}
                action="/signup"
                method="post"
                noValidate
                aria-label="Container signup form"
                data-testid={`host-${tag}`}
                onSubmit={(event) => {
                  event.preventDefault()
                  submittedTag = event.currentTarget.tagName
                }}
              >
                <button type="submit">Submit container form</button>
              </Container>
            ) : (
              <Container
                key={tag}
                as={tag}
                aria-label={tag === "nav" ? "Container host nav" : undefined}
                data-testid={`host-${tag}`}
              >
                <span>{tag}</span>
              </Container>
            ),
          )}
        </div>
      </div>,
    )

    // Neutral Container is a plain <div> with no landmark role; named nav exposes navigation landmark directly without extra wrapper
    const neutral = document.querySelector<HTMLElement>(
      '[data-testid="neutral-container"]',
    )!
    const namedNav = document.querySelector<HTMLElement>(
      '[data-testid="named-nav-container"]',
    )!
    expect(neutral.tagName).toBe("DIV")
    expect(neutral.dataset.slot).toBe("container")
    expect(namedNav.tagName).toBe("NAV")
    expect(namedNav.dataset.slot).toBe("container")
    expect(namedNav.parentElement?.getAttribute("data-testid")).toBe(
      "semantics-root",
    )
    await expect
      .element(
        page.getByRole("navigation", { name: "Container outline landmark" }),
      )
      .toBeVisible()

    // Click handler target & form ref/attributes/submit
    await page
      .getByText("Neutral container without landmark semantics.")
      .click()
    expect(clickedTag).toBe("DIV")

    expect(formRef.current?.tagName).toBe("FORM")
    expect(formRef.current?.getAttribute("action")).toBe("/signup")
    expect(formRef.current?.getAttribute("method")).toBe("post")
    expect(formRef.current?.noValidate).toBe(true)
    await page.getByRole("button", { name: "Submit container form" }).click()
    expect(submittedTag).toBe("FORM")

    for (const tag of CONTAINER_ELEMENTS) {
      const host = document.querySelector<HTMLElement>(
        `[data-testid="host-${tag}"]`,
      )
      expect(host?.tagName.toLowerCase()).toBe(tag)
      expect(host?.dataset.slot).toBe("container")
    }

    const spreadEl = document.querySelector<HTMLElement>(
      '[data-testid="spread-guard-container"]',
    )!
    expect(spreadEl.dataset.slot).toBe("container")
    expect(spreadEl.hasAttribute("data-rails")).toBe(false)
    expect(spreadEl.dataset.category).toBe("editorial")
    expect(getComputedStyle(spreadEl, "::before").content).toBe("none")
    expect(getComputedStyle(spreadEl, "::after").content).toBe("none")

    const semanticsRoot = document.querySelector(
      '[data-testid="semantics-root"]',
    )!
    expect(validateHtmlTreeSeparatelyFromAxe(semanticsRoot)).toEqual([])
    const axe = await runAxe(semanticsRoot)
    expect(axe.violations).toEqual([])

    await view.unmount()
  })

  it("resolves Frame Rails, RTL start/end side swaps, inherited and local tokens, dotted/dashed styles, opacity fading, logical side visibility, and light/dark themes", async () => {
    const view = await render(
      <div
        data-testid="rail-token-ancestor"
        style={
          {
            "--rail-color": "rgb(18, 92, 180)",
            "--rail-width": "2px",
            "--rail-style": "dashed",
            "--rail-opacity": "0.5",
          } as React.CSSProperties
        }
      >
        <Container rails cornerMarks="crosshair" data-testid="inherited-both">
          <p data-testid="faded-content">Inherited dashed rails</p>
        </Container>

        <Container
          rails
          data-testid="local-override"
          style={
            {
              "--rail-color": "rgb(180, 32, 48)",
              "--rail-width": "3px",
              "--rail-style": "dotted",
              "--rail-opacity": "0.25",
              "--rail-visibility": "hidden",
              "--rail-inline-start-visibility": "visible",
            } as React.CSSProperties
          }
        >
          <p data-testid="local-content">Local dotted + start visible</p>
        </Container>

        <Container
          rails="start"
          data-testid="start-only-ltr"
          dir="ltr"
          style={
            {
              "--rail-inline-end-visibility": "visible",
            } as React.CSSProperties
          }
        >
          <p>Start only LTR</p>
        </Container>

        <Container rails="start" data-testid="start-only-rtl" dir="rtl">
          <p>Start only RTL</p>
        </Container>

        <Container
          rails="end"
          data-testid="end-only-rtl"
          dir="rtl"
          style={
            {
              "--rail-inline-start-visibility": "visible",
              "--rail-inline-end-visibility": "hidden",
            } as React.CSSProperties
          }
        >
          <p>End eligible RTL</p>
        </Container>
      </div>,
    )

    // Default theme --border tracking in light vs dark
    const defaultHost = createScratchContainer()
    defaultHost.innerHTML = renderToString(
      <Container rails data-testid="theme-default">
        <p>Default border</p>
      </Container>,
    )
    const themeDefaultEl = defaultHost.querySelector<HTMLElement>(
      '[data-testid="theme-default"]',
    )!
    const lightBorder = getComputedStyle(
      themeDefaultEl,
      "::before",
    ).borderLeftColor
    expect(getComputedStyle(themeDefaultEl, "::before").borderLeftWidth).toBe(
      "1px",
    )
    expect(getComputedStyle(themeDefaultEl, "::before").borderLeftStyle).toBe(
      "solid",
    )
    expect(getComputedStyle(themeDefaultEl, "::before").opacity).toBe("1")
    expect(getComputedStyle(themeDefaultEl, "::before").visibility).toBe(
      "visible",
    )

    document.documentElement.classList.add("dark")
    await nextFrames(2)
    const darkBorder = getComputedStyle(
      themeDefaultEl,
      "::before",
    ).borderLeftColor
    expect(darkBorder).not.toBe(lightBorder)
    document.documentElement.classList.remove("dark")

    // Inherited dashed rails + opacity leaves content & corner marks fully opaque
    const inherited = document.querySelector<HTMLElement>(
      '[data-testid="inherited-both"]',
    )!
    const inheritedStart = getComputedStyle(inherited, "::before")
    const inheritedEnd = getComputedStyle(inherited, "::after")
    expect(inheritedStart.borderLeftColor).toBe("rgb(18, 92, 180)")
    expect(inheritedStart.borderLeftWidth).toBe("2px")
    expect(inheritedStart.borderLeftStyle).toBe("dashed")
    expect(inheritedStart.opacity).toBe("0.5")
    expect(inheritedEnd.borderRightColor).toBe("rgb(18, 92, 180)")
    expect(inheritedEnd.borderRightStyle).toBe("dashed")
    expect(
      getComputedStyle(document.querySelector('[data-testid="faded-content"]')!)
        .opacity,
    ).toBe("1")
    expect(
      getComputedStyle(inherited.querySelector('[data-slot="corner-marks"]')!)
        .opacity,
    ).toBe("1")

    // Local dotted override + logical inline-start overrides shared hidden visibility
    const local = document.querySelector<HTMLElement>(
      '[data-testid="local-override"]',
    )!
    expect(getComputedStyle(local, "::before").borderLeftColor).toBe(
      "rgb(180, 32, 48)",
    )
    expect(getComputedStyle(local, "::before").borderLeftWidth).toBe("3px")
    expect(getComputedStyle(local, "::before").borderLeftStyle).toBe("dotted")
    expect(getComputedStyle(local, "::before").opacity).toBe("0.25")
    expect(getComputedStyle(local, "::before").visibility).toBe("visible")
    expect(getComputedStyle(local, "::after").visibility).toBe("hidden")
    expect(
      getComputedStyle(document.querySelector('[data-testid="local-content"]')!)
        .visibility,
    ).toBe("visible")

    // Start rail sits on physical left in LTR and physical right in RTL; excluded side stays absent
    const startLtr = document.querySelector<HTMLElement>(
      '[data-testid="start-only-ltr"]',
    )!
    expect(getComputedStyle(startLtr, "::before").left).toBe("0px")
    expect(getComputedStyle(startLtr, "::before").borderLeftWidth).toBe("2px")
    expect(getComputedStyle(startLtr, "::after").content).toBe("none")

    const startRtl = document.querySelector<HTMLElement>(
      '[data-testid="start-only-rtl"]',
    )!
    expect(getComputedStyle(startRtl, "::before").right).toBe("0px")
    expect(getComputedStyle(startRtl, "::before").borderRightWidth).toBe("2px")
    expect(getComputedStyle(startRtl, "::after").content).toBe("none")

    // End rail sits on physical left in RTL; CSS can hide and restore eligible rail only
    const endRtl = document.querySelector<HTMLElement>(
      '[data-testid="end-only-rtl"]',
    )!
    expect(getComputedStyle(endRtl, "::before").content).toBe("none")
    expect(getComputedStyle(endRtl, "::after").left).toBe("0px")
    expect(getComputedStyle(endRtl, "::after").borderLeftWidth).toBe("2px")
    expect(getComputedStyle(endRtl, "::after").visibility).toBe("hidden")
    endRtl.style.setProperty("--rail-inline-end-visibility", "visible")
    await nextFrames(1)
    expect(getComputedStyle(endRtl, "::after").visibility).toBe("visible")

    await view.unmount()
  })

  it("matches standalone CornerMarks geometry, edge widths, logical RTL suppression, opaque joins, fractional bounds, clipping, 320px clearance, and 1x/2x paint", async () => {
    await page.viewport(960, 720)

    const view = await render(
      <div className="flex flex-col gap-6 p-6">
        {/* All 5 finishes compared directly against standalone 1px bordered host */}
        <div className="flex flex-wrap gap-10">
          {CORNER_MARKS_FINISHES.map((finish) => (
            <div key={finish} className="flex items-center gap-6">
              <div
                data-testid={`standalone-${finish}`}
                className="relative h-12 w-24 border border-border bg-card"
              >
                <CornerMarks finish={finish} />
              </div>
              <Container
                rails
                cornerMarks={finish}
                data-testid={`container-${finish}`}
                className="mx-0 h-12 max-w-[96px] bg-card"
              >
                {finish}
              </Container>
            </div>
          ))}
        </div>

        {/* Thick rail width centers corner marks in CSS without leaking to nested standalone CornerMarks */}
        <Container
          rails
          cornerMarks="crosshair"
          data-testid="thick-rail-container"
          className="mx-0 h-20 max-w-[200px] p-4 [--rail-width:4px]"
        >
          <div
            data-testid="nested-standalone-host"
            className="relative h-10 w-24 border border-border bg-card"
          >
            <CornerMarks finish="brackets" />
          </div>
        </Container>

        {/* Absent rails and CSS-hidden rails keep marks in the exact same positions */}
        <div className="flex gap-10">
          <Container
            cornerMarks="crosshair"
            data-testid="absent-rails-corners"
            className="mx-0 h-12 max-w-[96px]"
          >
            Absent
          </Container>
          <Container
            rails
            cornerMarks="crosshair"
            data-testid="hidden-rails-corners"
            className="mx-0 h-12 max-w-[96px] [--rail-visibility:hidden]"
          >
            Hidden
          </Container>
        </div>

        {/* Logical corner suppression in LTR and RTL */}
        <div className="flex gap-10">
          <Container
            dir="ltr"
            rails
            cornerMarks
            data-testid="ltr-corner-suppress"
            className="mx-0 h-12 max-w-[96px] [--corner-start-end:transparent] [--mark-color:rgb(10,20,30)]"
          >
            LTR
          </Container>
          <Container
            dir="rtl"
            rails
            cornerMarks
            data-testid="rtl-corner-suppress"
            className="mx-0 h-12 max-w-[96px] [--corner-start-end:transparent] [--mark-color:rgb(10,20,30)]"
          >
            RTL
          </Container>
        </div>

        {/* Fractional position & width */}
        <Container
          rails
          cornerMarks="crosshair"
          data-testid="fractional-container"
          className="mx-0"
          style={{
            maxWidth: "101.5px",
            height: "37.5px",
            transform: "translate(0.5px, 0.25px)",
          }}
        >
          Fractional
        </Container>
      </div>,
    )

    // 1. All 5 finishes match standalone CornerMarks geometry within 0.25px
    const expectedExpansion: Record<CornerMarksFinish, number> = {
      crosshair: 11,
      dots: 5,
      brackets: 0,
      extend: 22,
      crop: 32,
    }
    for (const finish of CORNER_MARKS_FINISHES) {
      const sHost = document.querySelector<HTMLElement>(
        `[data-testid="standalone-${finish}"]`,
      )!
      const sMark = sHost.querySelector<HTMLElement>(
        '[data-slot="corner-marks"]',
      )!
      const cHost = document.querySelector<HTMLElement>(
        `[data-testid="container-${finish}"]`,
      )!
      const cMark = cHost.querySelector<HTMLElement>(
        '[data-slot="corner-marks"]',
      )!
      const sExpW =
        sMark.getBoundingClientRect().width -
        sHost.getBoundingClientRect().width
      const cExpW =
        cMark.getBoundingClientRect().width -
        cHost.getBoundingClientRect().width
      expect(Math.abs(cExpW - expectedExpansion[finish])).toBeLessThan(0.25)
      expect(Math.abs(cExpW - sExpW)).toBeLessThan(0.25)
    }

    // 2. Thick 4px rail centers Container's corner mark without leaking to nested standalone host
    const thickContainer = document.querySelector<HTMLElement>(
      '[data-testid="thick-rail-container"]',
    )!
    const thickMark = thickContainer.querySelector<HTMLElement>(
      ':scope > [data-slot="corner-marks"]',
    )!
    // With 4px rail & 12px crosshair (1px stroke): _outer = 5.5, inset-inline = -5.5 - (1 - 4)/2 = -4px => width = W + 8px
    expect(
      Math.abs(
        thickMark.getBoundingClientRect().width -
          thickContainer.getBoundingClientRect().width -
          8,
      ),
    ).toBeLessThan(0.25)

    const nestedHost = document.querySelector<HTMLElement>(
      '[data-testid="nested-standalone-host"]',
    )!
    const nestedMark = nestedHost.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    // Standalone 1px bordered host brackets remain flush (0px expansion), unaffected by outer Container's --rail-width: 4px
    expect(
      Math.abs(
        nestedMark.getBoundingClientRect().width -
          nestedHost.getBoundingClientRect().width,
      ),
    ).toBeLessThan(0.25)

    // 3. Absent & hidden rails preserve identical corner geometry
    for (const id of ["absent-rails-corners", "hidden-rails-corners"]) {
      const host = document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!
      const mark = host.querySelector<HTMLElement>(
        '[data-slot="corner-marks"]',
      )!
      expect(
        Math.abs(
          mark.getBoundingClientRect().width -
            host.getBoundingClientRect().width -
            11,
        ),
      ).toBeLessThan(0.25)
    }

    // 4. Logical corner suppression mirrors between LTR (TR hidden) and RTL (TL hidden)
    const ltrMark = document
      .querySelector('[data-testid="ltr-corner-suppress"]')!
      .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
    const rtlMark = document
      .querySelector('[data-testid="rtl-corner-suppress"]')!
      .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
    expect(getComputedStyle(ltrMark).getPropertyValue("--_tr").trim()).toBe(
      "transparent",
    )
    expect(getComputedStyle(ltrMark).getPropertyValue("--_tl").trim()).not.toBe(
      "transparent",
    )
    expect(getComputedStyle(rtlMark).getPropertyValue("--_tl").trim()).toBe(
      "transparent",
    )
    expect(getComputedStyle(rtlMark).getPropertyValue("--_tr").trim()).not.toBe(
      "transparent",
    )

    // 5. Fractional Container stays symmetrically centered
    const fracHost = document.querySelector<HTMLElement>(
      '[data-testid="fractional-container"]',
    )!
    const fracMark = fracHost.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    const fh = fracHost.getBoundingClientRect()
    const fm = fracMark.getBoundingClientRect()
    expect(Math.abs(fh.left - fm.left - (fm.right - fh.right))).toBeLessThan(
      0.25,
    )
    expect(Math.abs(fh.top - fm.top - (fm.bottom - fh.bottom))).toBeLessThan(
      0.25,
    )

    await view.unmount()

    // 6. 320px viewport clearance with inner clipping vs unpadded full-width crop
    await page.viewport(320, 640)
    const clearanceView = await render(
      <div className="w-full px-5 py-5">
        <Container rails cornerMarks="crop" data-testid="narrow-crop-container">
          <div data-testid="narrow-inner-clip" className="overflow-hidden p-3">
            <div className="w-[420px] whitespace-nowrap">
              Wide inner content clipped inside Container
            </div>
          </div>
        </Container>
      </div>,
    )
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320)
    const cropMark = clearanceView.container.querySelector<HTMLElement>(
      '[data-slot="corner-marks"]',
    )!
    const cropRect = cropMark.getBoundingClientRect()
    expect(cropRect.left).toBeGreaterThanOrEqual(0)
    expect(cropRect.right).toBeLessThanOrEqual(320)
    expect(
      getComputedStyle(
        clearanceView.container.querySelector(
          '[data-testid="narrow-inner-clip"]',
        )!,
      ).overflowX,
    ).toBe("hidden")
    expect(getComputedStyle(cropMark.parentElement!).overflowX).toBe("visible")
    await clearanceView.unmount()

    // 7. Scripts-disabled 1x & 2x painted pixel parity (standalone vs Container, all 5 finishes, absent rails, opaque join, LTR/RTL suppression)
    await page.viewport(960, 640)
    const frameView = await render(
      <iframe
        data-testid="container-noscript-frame"
        title="Scripts disabled Container fixture"
        sandbox="allow-same-origin"
        srcDoc={buildContainerScriptsDisabledSrcDoc()}
        style={{ width: 820, height: 280, border: 0 }}
      />,
    )

    const iframe = document.querySelector<HTMLIFrameElement>(
      '[data-testid="container-noscript-frame"]',
    )!
    await expect
      .poll(() => iframe.contentDocument?.getElementById("rtl-suppressed"))
      .not.toBeNull()
    await nextFrames(3)

    const frameDoc = iframe.contentDocument!
    const frameWin = iframe.contentWindow as Window & {
      __CONTAINER_SCRIPT_RAN?: boolean
    }
    expect(frameWin.__CONTAINER_SCRIPT_RAN).toBeUndefined()

    const verifyPaintedAtCurrentDpr = async (expectedDpr?: number) => {
      const frameImg = await captureElementPng(iframe)
      const frameRect = iframe.getBoundingClientRect()
      const dpr = frameImg.width / frameRect.width
      if (expectedDpr !== undefined) {
        expect(Math.round(dpr)).toBe(expectedDpr)
      }

      const patchSize = 18
      const cornerHits = (rect: DOMRect) => ({
        tl: countVividRedPixelsInRect(
          frameImg,
          dpr,
          rect.left,
          rect.top,
          patchSize,
          patchSize,
        ),
        tr: countVividRedPixelsInRect(
          frameImg,
          dpr,
          rect.right - patchSize,
          rect.top,
          patchSize,
          patchSize,
        ),
        bl: countVividRedPixelsInRect(
          frameImg,
          dpr,
          rect.left,
          rect.bottom - patchSize,
          patchSize,
          patchSize,
        ),
        br: countVividRedPixelsInRect(
          frameImg,
          dpr,
          rect.right - patchSize,
          rect.bottom - patchSize,
          patchSize,
          patchSize,
        ),
      })

      // Plain Container paints zero red corner pixels
      const plainRect = frameDoc
        .getElementById("plain-container")!
        .getBoundingClientRect()
      expect(
        countVividRedPixelsInRect(
          frameImg,
          dpr,
          plainRect.left - 18,
          plainRect.top - 18,
          plainRect.width + 36,
          plainRect.height + 36,
        ),
      ).toBe(0)

      // Standalone crosshair vs Container crosshair paint matching corners
      const standaloneHits = cornerHits(
        frameDoc
          .getElementById("standalone-crosshair")!
          .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
          .getBoundingClientRect(),
      )
      const containerCrossHits = cornerHits(
        frameDoc
          .getElementById("container-crosshair")!
          .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
          .getBoundingClientRect(),
      )
      expect(containerCrossHits.tl).toBeGreaterThan(0)
      expect(
        Math.abs(containerCrossHits.tl - standaloneHits.tl),
      ).toBeLessThanOrEqual(Math.max(4, Math.round(standaloneHits.tl * 0.2)))

      // All five finishes + absent-rails host visibly paint all four corners
      for (const id of [
        ...CORNER_MARKS_FINISHES.map((finish) => `container-${finish}`),
        "no-rails-corners",
      ]) {
        const mark = frameDoc
          .getElementById(id)!
          .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
        const hits = cornerHits(mark.getBoundingClientRect())
        expect(hits.tl, `${id} TL at dpr=${dpr}`).toBeGreaterThan(0)
        expect(hits.tr, `${id} TR at dpr=${dpr}`).toBeGreaterThan(0)
        expect(hits.bl, `${id} BL at dpr=${dpr}`).toBeGreaterThan(0)
        expect(hits.br, `${id} BR at dpr=${dpr}`).toBeGreaterThan(0)
      }

      // Opaque join: Container's extended mark paints visibly over the opaque following sibling
      const siblingRect = frameDoc
        .getElementById("opaque-join-sibling")!
        .getBoundingClientRect()
      expect(
        countVividRedPixelsInRect(
          frameImg,
          dpr,
          siblingRect.left + 2,
          siblingRect.top - 2,
          10,
          10,
        ),
      ).toBeGreaterThan(0)

      // LTR suppresses top-right; RTL suppresses top-left
      const ltrHits = cornerHits(
        frameDoc
          .getElementById("ltr-suppressed")!
          .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
          .getBoundingClientRect(),
      )
      expect(ltrHits.tl).toBeGreaterThan(0)
      expect(ltrHits.tr).toBe(0)
      expect(ltrHits.bl).toBeGreaterThan(0)
      expect(ltrHits.br).toBeGreaterThan(0)

      const rtlHits = cornerHits(
        frameDoc
          .getElementById("rtl-suppressed")!
          .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
          .getBoundingClientRect(),
      )
      expect(rtlHits.tl).toBe(0)
      expect(rtlHits.tr).toBeGreaterThan(0)
      expect(rtlHits.bl).toBeGreaterThan(0)
      expect(rtlHits.br).toBeGreaterThan(0)
    }

    if (supportsCdp()) {
      for (const dpr of [1, 2]) {
        await cdp().send("Emulation.setDeviceMetricsOverride", {
          width: 960,
          height: 640,
          deviceScaleFactor: dpr,
          mobile: false,
        })
        await nextFrames(3)
        await verifyPaintedAtCurrentDpr(dpr)
      }
      await resetEmulation()
    } else {
      await verifyPaintedAtCurrentDpr()
    }

    await frameView.unmount()
  })

  it("composes article alone and with Section + dotted patterns across hydration, resize, padding transfer, 448px query width, 0/1/4px rails, focused editing, and edge links", async () => {
    await page.viewport(960, 720)

    let edgeClickCount = 0

    function ComposedPageApp({
      initialWidth = 448,
    }: {
      readonly initialWidth?: number
    }) {
      const [width, setWidth] = useState(initialWidth)
      const [rails, setRails] = useState<ContainerRails>(true)
      const [railWidthPx, setRailWidthPx] = useState(1)
      const [paddingInside, setPaddingInside] = useState(false)

      return (
        <div>
          {/* 1. Hydrated 448px query-width + focus + edge link harness */}
          <div style={{ width: `${width}px` }}>
            <Container
              rails={rails}
              cornerMarks="crosshair"
              data-testid="hydrated-container"
              className="max-w-none"
              style={
                {
                  "--rail-width": `${railWidthPx}px`,
                } as React.CSSProperties
              }
            >
              <div className="@container w-full">
                <div
                  className="grid grid-cols-1 @md:grid-cols-2"
                  data-testid="cq-grid"
                >
                  <div>
                    <a
                      href="#edge-start"
                      data-testid="edge-start-link"
                      className="block py-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      onClick={(event) => {
                        event.preventDefault()
                        edgeClickCount += 1
                      }}
                    >
                      Start edge link
                    </a>
                  </div>
                  <div>
                    <input
                      aria-label="Article title"
                      data-testid="hydrated-input"
                      defaultValue="Hello world"
                    />
                  </div>
                </div>
              </div>
            </Container>
          </div>

          {/* 2. Section + Container padding transfer (narrow parent 360px, 40px block + 12px vertical padding) + dotted band */}
          <div style={{ width: "360px" }}>
            <Section
              rules
              data-testid="padding-section"
              style={
                paddingInside
                  ? undefined
                  : { paddingInline: "24px", paddingBlock: "12px" }
              }
            >
              <Container
                rails
                data-testid="padding-container"
                style={
                  paddingInside
                    ? { paddingInline: "24px", paddingBlock: "12px" }
                    : undefined
                }
              >
                <div data-testid="fixed-block" style={{ height: "40px" }}>
                  Article block
                </div>
              </Container>
            </Section>

            <Section as="div" rules="bottom">
              <Container
                rails
                data-testid="dotted-container"
                className="pattern-dotted py-3"
              >
                <p>Dotted spacer</p>
              </Container>
            </Section>
          </div>

          <button
            type="button"
            onClick={() =>
              setRailWidthPx((prev) => (prev === 1 ? 4 : prev === 4 ? 0 : 1))
            }
          >
            Cycle rail width
          </button>
          <button
            type="button"
            onClick={() => setRails((prev) => (prev ? false : true))}
          >
            Toggle rails
          </button>
          <button
            type="button"
            onClick={() => setPaddingInside((prev) => !prev)}
          >
            Move padding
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

    // 1. Pre-hydration SSR markup (scripts-disabled first paint)
    const host = createScratchContainer()
    host.style.padding = "16px"
    host.style.overflow = "auto"
    host.innerHTML = renderToString(<ComposedPageApp initialWidth={448} />)
    await nextFrames(2)

    const hydratedContainer = host.querySelector<HTMLElement>(
      '[data-testid="hydrated-container"]',
    )!
    const cqGrid = host.querySelector<HTMLElement>('[data-testid="cq-grid"]')!
    const preInput = host.querySelector<HTMLInputElement>(
      '[data-testid="hydrated-input"]',
    )!
    const preRect = hydratedContainer.getBoundingClientRect()
    expect(preRect.width).toBeCloseTo(448, 1)
    expect(cqGrid.offsetWidth).toBe(448)
    expect((cqGrid.children[0] as HTMLElement).offsetTop).toBe(
      (cqGrid.children[1] as HTMLElement).offsetTop,
    )

    // Dotted Container renders radial-gradient from opt-in patterns CSS with zero extra nodes
    const dottedContainer = host.querySelector<HTMLElement>(
      '[data-testid="dotted-container"]',
    )!
    expect(getComputedStyle(dottedContainer).backgroundImage).toContain(
      "radial-gradient",
    )
    expect(dottedContainer.children).toHaveLength(1)

    // Padding on Section: inner block is 312px wide, Container rail box is 312px wide and 40px tall
    const paddingContainer = host.querySelector<HTMLElement>(
      '[data-testid="padding-container"]',
    )!
    const fixedBlock = host.querySelector<HTMLElement>(
      '[data-testid="fixed-block"]',
    )!
    expect(fixedBlock.getBoundingClientRect().width).toBeCloseTo(312, 1)
    expect(paddingContainer.getBoundingClientRect().width).toBeCloseTo(312, 1)
    expect(paddingContainer.getBoundingClientRect().height).toBeCloseTo(40, 1)

    // 2. Hydrate with zero errors
    const consoleErrorSpy = vi.spyOn(console, "error")
    const root = hydrateRoot(host, <ComposedPageApp initialWidth={448} />)
    activeRoots.push(root)
    await nextFrames(3)
    expect(consoleErrorSpy).not.toHaveBeenCalled()

    // Move horizontal & vertical padding from Section into Container: content stays 312px, rails expand out to 360px and grow from 40px to 64px!
    await page.getByRole("button", { name: "Move padding" }).click()
    await nextFrames(1)
    expect(fixedBlock.getBoundingClientRect().width).toBeCloseTo(312, 1)
    expect(paddingContainer.getBoundingClientRect().width).toBeCloseTo(360, 1)
    expect(paddingContainer.getBoundingClientRect().height).toBeCloseTo(64, 1)

    // Focus input & establish selection, then cycle rail widths 1px -> 4px -> 0px -> 1px
    const input = host.querySelector<HTMLInputElement>(
      '[data-testid="hydrated-input"]',
    )!
    expect(input).toBe(preInput)
    input.focus()
    input.setSelectionRange(2, 7)

    for (const expectedWidth of ["4px", "0px", "1px"]) {
      await page.getByRole("button", { name: "Cycle rail width" }).click()
      await nextFrames(1)
      expect(
        getComputedStyle(hydratedContainer, "::before").borderLeftWidth,
      ).toBe(expectedWidth)
      const rect = hydratedContainer.getBoundingClientRect()
      expect(rect.width).toBeCloseTo(preRect.width, 1)
      expect(rect.height).toBeCloseTo(preRect.height, 1)
      expect(cqGrid.offsetWidth).toBe(448)
      expect((cqGrid.children[0] as HTMLElement).offsetTop).toBe(
        (cqGrid.children[1] as HTMLElement).offsetTop,
      )
      expect(host.querySelector('[data-testid="hydrated-input"]')).toBe(
        preInput,
      )
      expect(input.selectionStart).toBe(2)
      expect(input.selectionEnd).toBe(7)
    }

    // 447px (1 col), 448px (2 cols), 449px (2 cols) in LTR & RTL and light & dark
    for (const dir of ["ltr", "rtl"] as const) {
      document.documentElement.dir = dir
      for (const dark of [false, true]) {
        document.documentElement.classList.toggle("dark", dark)
        await page.getByRole("button", { name: "Set 447" }).click()
        await nextFrames(1)
        expect(cqGrid.offsetWidth).toBe(447)
        expect((cqGrid.children[0] as HTMLElement).offsetTop).not.toBe(
          (cqGrid.children[1] as HTMLElement).offsetTop,
        )

        await page.getByRole("button", { name: "Set 448" }).click()
        await nextFrames(1)
        expect(cqGrid.offsetWidth).toBe(448)
        expect((cqGrid.children[0] as HTMLElement).offsetTop).toBe(
          (cqGrid.children[1] as HTMLElement).offsetTop,
        )

        await page.getByRole("button", { name: "Set 449" }).click()
        await nextFrames(1)
        expect(cqGrid.offsetWidth).toBe(449)
        expect((cqGrid.children[0] as HTMLElement).offsetTop).toBe(
          (cqGrid.children[1] as HTMLElement).offsetTop,
        )
      }
    }
    document.documentElement.dir = ""
    document.documentElement.classList.remove("dark")

    // Visible focus ring & edge link click/Enter under 4px rail
    await page.getByRole("button", { name: "Cycle rail width" }).click()
    await nextFrames(1)
    expect(
      getComputedStyle(hydratedContainer, "::before").borderLeftWidth,
    ).toBe("4px")

    const edgeLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="edge-start-link"]',
    )!
    await page.getByTestId("edge-start-link").click()
    expect(edgeClickCount).toBe(1)

    input.focus()
    await pressTab({ shift: true })
    expect(document.activeElement).toBe(edgeLink)
    expect(getComputedStyle(edgeLink).outlineStyle).not.toBe("none")
    expectFocusRingUnclipped(edgeLink, 3)
    await userEvent.keyboard("{Enter}")
    expect(edgeClickCount).toBe(2)
  })

  it("counts zero edge wrappers, excluded-side elements, geometry reads, observers, subscriptions, and color-only layouts across three Containers (with negative controls)", async () => {
    await page.viewport(960, 720)
    const counter = createLayoutRuntimeCounter()

    try {
      const view = await render(
        <div data-testid="counter-root">
          {/* 3 undecorated Containers */}
          <Container>
            <p>Plain 1</p>
          </Container>
          <Container as="article" rails={false} cornerMarks="none">
            <p>Plain 2</p>
          </Container>
          <Container as="aside" cornerMarks={false}>
            <p>Plain 3</p>
          </Container>

          {/* 3 Containers with rails */}
          <Container rails>
            <p>Rails 1</p>
          </Container>
          <Container as="article" rails="start">
            <p>Rails 2</p>
          </Container>
          <Container as="aside" rails="end">
            <p>Rails 3</p>
          </Container>

          {/* 3 Containers with cornerMarks */}
          <Container rails cornerMarks="crosshair">
            <p>Corners 1</p>
          </Container>
          <Container as="article" rails="start" cornerMarks="crop">
            <p>Corners 2</p>
          </Container>
          <Container as="aside" cornerMarks="dots">
            <p>Corners 3</p>
          </Container>
        </div>,
      )

      // Three consecutive resizes
      for (const width of [640, 448, 820]) {
        await page.viewport(width, 720)
        await nextFrames(2)
      }

      const counts = counter.snapshot()
      expect(counts).toEqual({
        geometryReads: 0,
        observers: 0,
        subscriptions: 0,
      })

      // Pause counter while inspecting DOM element counts
      counter.whilePaused(() => {
        const root = document.querySelector('[data-testid="counter-root"]')!
        const allContainers = root.querySelectorAll('[data-slot="container"]')
        const allMarks = root.querySelectorAll('[data-slot="corner-marks"]')
        const allParagraphs = root.querySelectorAll("p")
        const allElements = root.querySelectorAll("*")

        expect(allContainers).toHaveLength(9)
        expect(allMarks).toHaveLength(3)
        expect(allParagraphs).toHaveLength(9)
        // Exact DOM count = 9 containers + 9 paragraphs + 3 corner-marks spans = 21 (0 edge wrappers, 0 excluded-side elements)
        expect(allElements).toHaveLength(21)
      })

      // CM7: color-only change adds 0 layouts (measured via CDP Performance.getMetrics LayoutCount)
      if (supportsCdp()) {
        await cdp().send("Performance.enable")
        await nextFrames(2)
        const root = counter.whilePaused(() =>
          document.querySelector<HTMLElement>('[data-testid="counter-root"]')!,
        )
        const beforeColor = await readCdpLayoutCount()
        root.style.setProperty("--rail-color", "rgb(14, 116, 144)")
        root.style.setProperty("--mark-color", "rgb(220, 38, 38)")
        await nextFrames(2)
        const afterColor = await readCdpLayoutCount()
        expect(afterColor - beforeColor).toBe(0)

        // Negative control for CM7: a real layout change increments LayoutCount
        const beforeResizeLayout = await readCdpLayoutCount()
        root.style.width = "520px"
        await nextFrames(2)
        const afterResizeLayout = await readCdpLayoutCount()
        expect(afterResizeLayout - beforeResizeLayout).toBeGreaterThanOrEqual(1)
      }

      // Negative controls for geometryReads, observers, and subscriptions
      counter.reset()
      document.body.getBoundingClientRect()
      expect(counter.snapshot().geometryReads).toBe(1)

      counter.reset()
      const ro = new ResizeObserver(() => {})
      ro.observe(document.body)
      ro.disconnect()
      expect(counter.snapshot().observers).toBe(1)

      counter.reset()
      window.matchMedia("(min-width: 768px)")
      expect(counter.snapshot().subscriptions).toBe(1)

      await view.unmount()
    } finally {
      counter.restore()
    }
  })
})
