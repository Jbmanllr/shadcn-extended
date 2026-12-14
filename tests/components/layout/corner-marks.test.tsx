import { useState } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  CORNER_MARKS_FINISHES,
  CornerMarks,
  type CornerMarksFinish,
} from "@/components/ui/shadcn-extended/corner-marks"
import cornerMarksManifest from "../../../registry/shadcn/ui/layout/corner-marks.manifest.json"
import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import { runAxe } from "../../setup/axe"
import {
  expectFocusRingUnclipped,
  nextFrames,
  resetEmulation,
  supportsCdp,
} from "../../setup/browser-helpers"
import { createLayoutRuntimeCounter } from "../../setup/layout-runtime-counter"

afterEach(async () => {
  document.documentElement.dir = ""
  await resetEmulation()
})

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

function buildCornerMarksScriptsDisabledSrcDoc(): string {
  const manifestCss = serializeManifestCssTree(
    cornerMarksManifest.css as Record<string, unknown>,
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
    --mark-color: rgb(220, 38, 38);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 44px;
    margin-bottom: 44px;
  }
  .box {
    position: relative;
    width: 72px;
    height: 44px;
    border: 1px solid rgb(225, 230, 240);
    background: rgb(255, 255, 255);
  }
  .borderless {
    border: 0;
    background: rgb(245, 247, 250);
    --corner-border-width: 0px;
  }
  .join {
    display: flex;
    align-items: center;
  }
  .join-right {
    position: relative;
    margin-left: -1px;
    width: 72px;
    height: 44px;
    border: 1px solid rgb(200, 215, 235);
    background: rgb(230, 240, 255);
  }
  ${manifestCss}
</style>
</head>
<body>
  <script>window.__CORNER_MARKS_SCRIPT_RAN = true;</script>
  <div class="row">
    <div id="plain-box" class="box"></div>
    <div id="finish-crosshair" class="box"><span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair"></span></div>
    <div id="finish-dots" class="box"><span aria-hidden="true" data-slot="corner-marks" data-finish="dots"></span></div>
    <div id="finish-brackets" class="box"><span aria-hidden="true" data-slot="corner-marks" data-finish="brackets"></span></div>
    <div id="finish-extend" class="box"><span aria-hidden="true" data-slot="corner-marks" data-finish="extend"></span></div>
    <div id="finish-crop" class="box"><span aria-hidden="true" data-slot="corner-marks" data-finish="crop"></span></div>
  </div>
  <div class="row">
    <div id="borderless-box" class="box borderless"><span aria-hidden="true" data-slot="corner-marks" data-finish="brackets"></span></div>
    <div class="join">
      <div id="opaque-join-left" class="box"><span aria-hidden="true" data-slot="corner-marks" data-finish="extend"></span></div>
      <div id="opaque-join-right" class="join-right"></div>
    </div>
    <div id="ltr-suppressed" dir="ltr" class="box"><span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair" style="--corner-start-end: transparent;"></span></div>
    <div id="rtl-suppressed" dir="rtl" class="box"><span aria-hidden="true" data-slot="corner-marks" data-finish="crosshair" style="--corner-start-end: transparent;"></span></div>
  </div>
</body>
</html>`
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
            <div
              data-testid="utility-override-host"
              className="relative h-12 w-24 border border-border text-foreground"
            >
              Utility override
              <CornerMarks className="z-10 opacity-50" />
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

    // 5b. Tailwind utilities passed via className win cleanly over layered base corner styles
    const utilityOverrideMark = document
      .querySelector<HTMLElement>('[data-testid="utility-override-host"]')!
      .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
    const utilityOverrideStyle = getComputedStyle(utilityOverrideMark)
    expect(utilityOverrideStyle.zIndex).toBe("10")
    expect(utilityOverrideStyle.opacity).toBe("0.5")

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

  it("paints all five finishes, opaque joins, borderless hosts and logical RTL suppression with scripts disabled", async () => {
    await page.viewport(960, 640)
    await render(
      <iframe
        data-testid="corner-marks-noscript-frame"
        title="Scripts disabled CornerMarks fixture"
        sandbox="allow-same-origin"
        srcDoc={buildCornerMarksScriptsDisabledSrcDoc()}
        style={{ width: 760, height: 280, border: 0 }}
      />,
    )

    const iframe = document.querySelector<HTMLIFrameElement>(
      '[data-testid="corner-marks-noscript-frame"]',
    )
    expect(iframe).not.toBeNull()
    await expect
      .poll(() => iframe?.contentDocument?.getElementById("rtl-suppressed"))
      .not.toBeNull()
    await nextFrames(3)

    const frameDoc = iframe!.contentDocument!
    const frameWin = iframe!.contentWindow as Window & {
      __CORNER_MARKS_SCRIPT_RAN?: boolean
    }
    // Proves browser-level script execution is blocked inside sandboxed iframe
    expect(frameWin.__CORNER_MARKS_SCRIPT_RAN).toBeUndefined()

    const verifyPixelsAtCurrentDpr = async (expectedDpr?: number) => {
      const frameImg = await captureElementPng(iframe!)
      const frameRect = iframe!.getBoundingClientRect()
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

      // Undecorated control paints zero mark pixels across its padded perimeter
      const plainRect = frameDoc
        .getElementById("plain-box")!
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

      // All five finishes visibly paint all four corners
      for (const finish of CORNER_MARKS_FINISHES) {
        const mark = frameDoc
          .getElementById(`finish-${finish}`)!
          .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
        const hits = cornerHits(mark.getBoundingClientRect())
        expect(hits.tl, `${finish} TL at dpr=${dpr}`).toBeGreaterThan(0)
        expect(hits.tr, `${finish} TR at dpr=${dpr}`).toBeGreaterThan(0)
        expect(hits.bl, `${finish} BL at dpr=${dpr}`).toBeGreaterThan(0)
        expect(hits.br, `${finish} BR at dpr=${dpr}`).toBeGreaterThan(0)
      }

      // Hidden/zero border host visibly paints all four corners
      const borderlessMark = frameDoc
        .getElementById("borderless-box")!
        .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
      const borderlessHits = cornerHits(borderlessMark.getBoundingClientRect())
      expect(borderlessHits.tl).toBeGreaterThan(0)
      expect(borderlessHits.tr).toBeGreaterThan(0)
      expect(borderlessHits.bl).toBeGreaterThan(0)
      expect(borderlessHits.br).toBeGreaterThan(0)

      // Opaque join: left box's extended mark paints visibly over the opaque right sibling
      const rightRect = frameDoc
        .getElementById("opaque-join-right")!
        .getBoundingClientRect()
      const rightTopOverlap = countVividRedPixelsInRect(
        frameImg,
        dpr,
        rightRect.left + 2,
        rightRect.top - 2,
        10,
        10,
      )
      const rightBottomOverlap = countVividRedPixelsInRect(
        frameImg,
        dpr,
        rightRect.left + 2,
        rightRect.bottom - 8,
        10,
        10,
      )
      const rightCenter = countVividRedPixelsInRect(
        frameImg,
        dpr,
        rightRect.left + 24,
        rightRect.top + 10,
        24,
        24,
      )
      expect(rightTopOverlap).toBeGreaterThan(0)
      expect(rightBottomOverlap).toBeGreaterThan(0)
      expect(rightCenter).toBe(0)

      // Logical start-end suppression: hides TR in LTR and TL in RTL while keeping the other 3 corners painted
      const ltrMark = frameDoc
        .getElementById("ltr-suppressed")!
        .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
      const ltrHits = cornerHits(ltrMark.getBoundingClientRect())
      expect(ltrHits.tl).toBeGreaterThan(0)
      expect(ltrHits.tr).toBe(0)
      expect(ltrHits.bl).toBeGreaterThan(0)
      expect(ltrHits.br).toBeGreaterThan(0)

      const rtlMark = frameDoc
        .getElementById("rtl-suppressed")!
        .querySelector<HTMLElement>('[data-slot="corner-marks"]')!
      const rtlHits = cornerHits(rtlMark.getBoundingClientRect())
      expect(rtlHits.tl).toBe(0)
      expect(rtlHits.tr).toBeGreaterThan(0)
      expect(rtlHits.bl).toBeGreaterThan(0)
      expect(rtlHits.br).toBeGreaterThan(0)
    }

    if (supportsCdp()) {
      try {
        for (const dpr of [1, 2]) {
          await cdp().send("Emulation.setDeviceMetricsOverride", {
            width: 960,
            height: 640,
            deviceScaleFactor: dpr,
            mobile: false,
          })
          await nextFrames(2)
          await verifyPixelsAtCurrentDpr(dpr)
        }
      } finally {
        await resetEmulation()
      }
    } else {
      await verifyPixelsAtCurrentDpr()
    }
  })

  it("counts zero runtime reads, observers, subscriptions and color-only layouts", async () => {
    await page.viewport(1024, 768)
    const counter = createLayoutRuntimeCounter()
    const useCdp = supportsCdp()
    if (useCdp) {
      await cdp().send("Performance.enable")
    }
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
      await nextFrames(2)

      // Zero geometry reads, observers, or subscriptions on mount across 3 marked + 3 unmarked boxes
      expect(counter.snapshot()).toEqual({
        geometryReads: 0,
        observers: 0,
        subscriptions: 0,
      })

      const measureBoxRects = () =>
        counter.whilePaused(() =>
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
        counter.whilePaused(
          () =>
            view.container.querySelectorAll('[data-slot="corner-marks"]')
              .length,
        ),
      ).toBe(3)

      // Color-only updates: zero reads, observers, subscriptions, and zero layout passes (CDP LayoutCount on Chromium + rect fallback on WebKit)
      counter.reset()
      const layoutBeforeRecolor = useCdp ? await readCdpLayoutCount() : 0
      let layoutChangesOnRecolor = 0
      for (const nextColor of [
        "rgb(220, 38, 38)",
        "rgb(22, 163, 74)",
        "rgb(37, 99, 235)",
      ]) {
        setTone!(nextColor)
        await nextFrames(2)
        if (!useCdp) {
          const afterRects = measureBoxRects()
          if (afterRects.join("|") !== beforeRects.join("|")) {
            layoutChangesOnRecolor += 1
          }
        }
      }
      const layoutDeltaOnRecolor = useCdp
        ? (await readCdpLayoutCount()) - layoutBeforeRecolor
        : layoutChangesOnRecolor
      expect(measureBoxRects()).toEqual(beforeRects)
      expect(counter.snapshot()).toEqual({
        geometryReads: 0,
        observers: 0,
        subscriptions: 0,
      })
      expect(layoutDeltaOnRecolor).toBe(0)

      // Negative controls: prove each counter detects one deliberately added operation
      counter.reset()
      view.container.getBoundingClientRect()
      expect(counter.snapshot().geometryReads).toBe(1)

      counter.reset()
      const ro = new ResizeObserver(() => {})
      ro.disconnect()
      expect(counter.snapshot().observers).toBe(1)

      counter.reset()
      window.matchMedia("(min-width: 768px)")
      expect(counter.snapshot().subscriptions).toBe(1)

      // Negative control for CM7 layout detector: mutating width triggers a real layout pass and rect change
      const firstBox = counter.whilePaused(() =>
        view.container.querySelector<HTMLElement>(
          '[data-testid="budget-root"] > *',
        )!,
      )
      const baseline = measureBoxRects()
      const layoutBeforeMutate = useCdp ? await readCdpLayoutCount() : 0
      firstBox.style.width = "180px"
      await nextFrames(2)
      const mutated = measureBoxRects()
      expect(mutated.join("|")).not.toBe(baseline.join("|"))
      if (useCdp) {
        const layoutAfterMutate = await readCdpLayoutCount()
        expect(layoutAfterMutate - layoutBeforeMutate).toBeGreaterThan(0)
      }
    } finally {
      counter.restore()
      if (useCdp) {
        await cdp().send("Performance.disable")
      }
    }
  })
})
