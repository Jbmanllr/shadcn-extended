import axe from "axe-core"
import { StrictMode, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import patternsManifest from "../../../registry/shadcn/styles/patterns.manifest.json"
import { serializeManifestCssTree } from "../../../scripts/lib/css-syntax.mjs"
import {
  expectFocusRingUnclipped,
  nextFrames,
  pressTab,
} from "../../setup/browser-helpers"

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

async function captureElementPixels(element: Element): Promise<DecodedImage> {
  const shot = (await page.elementLocator(element).screenshot({
    save: false,
    base64: true,
  })) as string | { readonly base64: string }
  return decodePngBase64(typeof shot === "string" ? shot : shot.base64)
}

function pixelAt(
  image: DecodedImage,
  x: number,
  y: number,
): readonly [number, number, number, number] {
  const idx = (y * image.width + x) * 4
  return [
    image.data[idx],
    image.data[idx + 1],
    image.data[idx + 2],
    image.data[idx + 3],
  ]
}

function colorDistance(
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number],
): number {
  return Math.max(
    Math.abs(a[0] - b[0]),
    Math.abs(a[1] - b[1]),
    Math.abs(a[2] - b[2]),
  )
}

function summarizePixelsAgainstBg(
  image: DecodedImage,
  bgRgb: readonly [number, number, number],
  inset = 2,
): {
  readonly total: number
  readonly bgMatches: number
  readonly patternHits: number
} {
  const bg: readonly [number, number, number, number] = [...bgRgb, 255]
  let total = 0
  let bgMatches = 0
  let patternHits = 0
  for (let y = inset; y < image.height - inset; y += 1) {
    for (let x = inset; x < image.width - inset; x += 1) {
      total += 1
      const dist = colorDistance(pixelAt(image, x, y), bg)
      if (dist <= 3) {
        bgMatches += 1
      } else if (dist >= 20) {
        patternHits += 1
      }
    }
  }
  return { total, bgMatches, patternHits }
}

function imagesMatch(a: DecodedImage, b: DecodedImage, tolerance = 2): boolean {
  if (a.width !== b.width || a.height !== b.height) {
    return false
  }
  for (let i = 0; i < a.data.length; i += 4) {
    if (
      Math.abs(a.data[i] - b.data[i]) > tolerance ||
      Math.abs(a.data[i + 1] - b.data[i + 1]) > tolerance ||
      Math.abs(a.data[i + 2] - b.data[i + 2]) > tolerance
    ) {
      return false
    }
  }
  return true
}

function buildScriptsDisabledSrcDoc(): string {
  const manifestCss = serializeManifestCssTree(
    patternsManifest.css as Record<string, unknown>,
  )
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  :root { --border: rgb(25, 55, 195); }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 12px; font-family: sans-serif; background: rgb(255, 255, 255); }
  .grid { display: flex; flex-wrap: wrap; gap: 12px; }
  .box {
    display: block;
    width: 80px;
    height: 60px;
    padding: 8px 10px;
    overflow: hidden;
    border: 0;
    margin: 0;
    background-color: rgb(255, 240, 200);
    color: rgb(15, 23, 42);
    text-decoration: none;
    font: 12px/1.2 sans-serif;
  }
  ${manifestCss}
</style>
</head>
<body>
  <script>window.__PATTERN_SCRIPT_RAN = true;</script>
  <div class="grid">
    <div id="plain-div" class="box"></div>
    <div id="hatched-div" class="box pattern-hatched"></div>
    <div id="dotted-div" class="box pattern-dotted"></div>
    <div id="cell-hatched" class="box" data-slot="grid-cell" data-pattern="hatched"></div>
    <div id="cell-dotted" class="box" data-slot="grid-cell" data-pattern="dotted"></div>
    <div id="unrelated-hatched" class="box" data-pattern="hatched"></div>
    <div id="unrelated-dotted" class="box" data-pattern="dotted"></div>
    <section id="plain-section" class="box"></section>
    <section id="hatched-section" class="box pattern-hatched"></section>
    <a id="plain-link" href="#demo" class="box"></a>
    <a id="hatched-link" href="#demo" class="box pattern-hatched"></a>
    <button id="plain-button" type="button" class="box"></button>
    <button id="dotted-button" type="button" class="box pattern-dotted"></button>
  </div>
</body>
</html>`
}

describe("patterns CSS (#457)", () => {
  afterEach(async () => {
    document.documentElement.classList.remove("dark")
    await page.viewport(1280, 800)
  })

  it("paints hatched and dotted gradients with scripts disabled and keeps unrelated data-pattern plain", async () => {
    await page.viewport(960, 480)
    await render(
      <StrictMode>
        <iframe
          data-testid="noscript-frame"
          title="Scripts disabled patterns fixture"
          sandbox="allow-same-origin"
          srcDoc={buildScriptsDisabledSrcDoc()}
          style={{ width: 900, height: 320, border: 0 }}
        />
      </StrictMode>,
    )

    const iframe = document.querySelector<HTMLIFrameElement>(
      '[data-testid="noscript-frame"]',
    )
    expect(iframe).not.toBeNull()
    await expect
      .poll(() => iframe?.contentDocument?.getElementById("hatched-div"))
      .not.toBeNull()
    await nextFrames(3)

    const frameDoc = iframe!.contentDocument!
    const frameWin = iframe!.contentWindow as Window & {
      __PATTERN_SCRIPT_RAN?: boolean
    }

    // Proves browser-level script blocking inside sandboxed iframe (no allow-scripts).
    expect(frameWin.__PATTERN_SCRIPT_RAN).toBeUndefined()

    const byId = (id: string) => frameDoc.getElementById(id)!
    const plainDiv = byId("plain-div")
    const hatchedDiv = byId("hatched-div")
    const dottedDiv = byId("dotted-div")
    const cellHatched = byId("cell-hatched")
    const cellDotted = byId("cell-dotted")
    const unrelatedHatched = byId("unrelated-hatched")
    const unrelatedDotted = byId("unrelated-dotted")

    // Zero added elements and identical bounds/padding/overflow across plain vs patterned hosts
    for (const [plainEl, patternedEl] of [
      [plainDiv, hatchedDiv],
      [plainDiv, dottedDiv],
      [plainDiv, cellHatched],
      [plainDiv, cellDotted],
      [byId("plain-section"), byId("hatched-section")],
      [byId("plain-link"), byId("hatched-link")],
      [byId("plain-button"), byId("dotted-button")],
    ] as const) {
      expect(patternedEl.childElementCount).toBe(plainEl.childElementCount)
      const plainRect = plainEl.getBoundingClientRect()
      const patRect = patternedEl.getBoundingClientRect()
      expect(patRect.width).toBeCloseTo(plainRect.width, 2)
      expect(patRect.height).toBeCloseTo(plainRect.height, 2)
      const plainStyle = frameWin.getComputedStyle(plainEl)
      const patStyle = frameWin.getComputedStyle(patternedEl)
      expect(patStyle.paddingTop).toBe(plainStyle.paddingTop)
      expect(patStyle.paddingRight).toBe(plainStyle.paddingRight)
      expect(patStyle.paddingBottom).toBe(plainStyle.paddingBottom)
      expect(patStyle.paddingLeft).toBe(plainStyle.paddingLeft)
      expect(patStyle.overflowX).toBe(plainStyle.overflowX)
      expect(patStyle.overflowY).toBe(plainStyle.overflowY)
      expect(patStyle.backgroundColor).toBe(plainStyle.backgroundColor)
    }

    // Shared rules apply to utilities and grid-cell slots; unrelated data-pattern stays plain
    expect(frameWin.getComputedStyle(plainDiv).backgroundImage).toBe("none")
    expect(frameWin.getComputedStyle(unrelatedHatched).backgroundImage).toBe(
      "none",
    )
    expect(frameWin.getComputedStyle(unrelatedDotted).backgroundImage).toBe(
      "none",
    )
    expect(frameWin.getComputedStyle(hatchedDiv).backgroundImage).toContain(
      "repeating-linear-gradient",
    )
    expect(frameWin.getComputedStyle(cellHatched).backgroundImage).toBe(
      frameWin.getComputedStyle(hatchedDiv).backgroundImage,
    )
    expect(frameWin.getComputedStyle(dottedDiv).backgroundImage).toContain(
      "radial-gradient",
    )
    expect(frameWin.getComputedStyle(cellDotted).backgroundImage).toBe(
      frameWin.getComputedStyle(dottedDiv).backgroundImage,
    )

    // Real painted pixel verification inside the scripts-disabled iframe
    const frameShot = (await page.elementLocator(iframe!).screenshot({
      save: false,
      base64: true,
    })) as string | { readonly base64: string }
    const frameImg = await decodePngBase64(
      typeof frameShot === "string" ? frameShot : frameShot.base64,
    )
    const dpr = frameImg.width / iframe!.getBoundingClientRect().width

    const cropBox = (el: Element): DecodedImage => {
      const rect = el.getBoundingClientRect()
      const sx = Math.round(rect.left * dpr)
      const sy = Math.round(rect.top * dpr)
      const w = Math.max(1, Math.round(rect.width * dpr))
      const h = Math.max(1, Math.round(rect.height * dpr))
      const out = new Uint8ClampedArray(w * h * 4)
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const srcIdx = ((sy + y) * frameImg.width + (sx + x)) * 4
          const dstIdx = (y * w + x) * 4
          out[dstIdx] = frameImg.data[srcIdx]
          out[dstIdx + 1] = frameImg.data[srcIdx + 1]
          out[dstIdx + 2] = frameImg.data[srcIdx + 2]
          out[dstIdx + 3] = frameImg.data[srcIdx + 3]
        }
      }
      return { width: w, height: h, data: out }
    }

    const tintBg: readonly [number, number, number] = [255, 240, 200]
    const plainPx = cropBox(plainDiv)
    const hatchedPx = cropBox(hatchedDiv)
    const dottedPx = cropBox(dottedDiv)
    const cellHatchedPx = cropBox(cellHatched)
    const cellDottedPx = cropBox(cellDotted)
    const unrelatedHatchedPx = cropBox(unrelatedHatched)
    const unrelatedDottedPx = cropBox(unrelatedDotted)

    expect(summarizePixelsAgainstBg(plainPx, tintBg).patternHits).toBe(0)
    expect(
      summarizePixelsAgainstBg(unrelatedHatchedPx, tintBg).patternHits,
    ).toBe(0)
    expect(
      summarizePixelsAgainstBg(unrelatedDottedPx, tintBg).patternHits,
    ).toBe(0)

    const hatchedSummary = summarizePixelsAgainstBg(hatchedPx, tintBg)
    expect(hatchedSummary.patternHits).toBeGreaterThan(20)
    expect(hatchedSummary.bgMatches).toBeGreaterThan(hatchedSummary.total * 0.4)

    const dottedSummary = summarizePixelsAgainstBg(dottedPx, tintBg)
    expect(dottedSummary.patternHits).toBeGreaterThan(10)
    expect(dottedSummary.bgMatches).toBeGreaterThan(dottedSummary.total * 0.5)

    // Utility and grid-cell attribute share the exact same painted pixels
    expect(imagesMatch(hatchedPx, cellHatchedPx)).toBe(true)
    expect(imagesMatch(dottedPx, cellDottedPx)).toBe(true)
  })

  it("resolves tokens across themes, inheritance, overrides, non-default angle, and CSS hide/restore", async () => {
    await page.viewport(960, 720)

    function TokenHarness() {
      const [hideHatched, setHideHatched] = useState(false)
      const [hideDotted, setHideDotted] = useState(false)
      const [rotated, setRotated] = useState(false)

      return (
        <div className="space-y-4 p-4">
          <div className="flex gap-2">
            <button
              type="button"
              data-testid="toggle-hide-hatched"
              onClick={() => setHideHatched((v) => !v)}
            >
              Toggle hatched
            </button>
            <button
              type="button"
              data-testid="toggle-hide-dotted"
              onClick={() => setHideDotted((v) => !v)}
            >
              Toggle dotted
            </button>
            <button
              type="button"
              data-testid="toggle-angle"
              onClick={() => setRotated((v) => !v)}
            >
              Toggle angle
            </button>
          </div>

          {/* Light vs Dark local --border default */}
          <div className="flex gap-4">
            <div
              data-testid="light-region"
              className="flex gap-2 bg-background p-2"
              style={
                {
                  "--border": "rgb(30, 64, 175)",
                } as React.CSSProperties
              }
            >
              <div
                data-testid="light-plain"
                className="h-16 w-24 bg-background"
              />
              <div
                data-testid="light-hatched"
                className="pattern-hatched h-16 w-24 bg-background"
              />
            </div>
            <div
              data-testid="dark-region"
              className="dark flex gap-2 bg-background p-2"
              style={
                {
                  "--border": "rgb(250, 204, 21)",
                } as React.CSSProperties
              }
            >
              <div
                data-testid="dark-plain"
                className="h-16 w-24 bg-background"
              />
              <div
                data-testid="dark-hatched"
                className="pattern-hatched h-16 w-24 bg-background"
              />
            </div>
          </div>

          {/* Ancestor inheritance vs single descendant override */}
          <div
            data-testid="inherited-ancestor"
            className="flex gap-4 bg-background p-2"
            style={
              {
                "--pattern-color": "rgb(220, 38, 38)",
                "--pattern-size": "14px",
                "--pattern-stroke": "2px",
                "--hatch-angle": "315deg",
              } as React.CSSProperties
            }
          >
            <div
              data-testid="inherited-plain-ref"
              className="h-16 w-24 bg-background"
            />
            <div
              data-testid="inherited-sibling-a"
              className="pattern-hatched h-16 w-24 bg-background"
            />
            <div
              data-testid="inherited-sibling-b"
              className="pattern-hatched h-16 w-24 bg-background"
            />
            <div
              data-testid="overridden-descendant"
              className="pattern-hatched h-16 w-24 bg-background"
              style={
                {
                  "--pattern-color": "rgb(22, 163, 74)",
                  "--pattern-size": "18px",
                  "--pattern-stroke": "3px",
                  "--hatch-angle": "45deg",
                } as React.CSSProperties
              }
            />
          </div>

          {/* Non-default angle continuity (20deg) and unchanged dots */}
          <div
            data-testid="angle-region"
            className="flex gap-4 bg-background p-2"
            style={
              {
                "--pattern-color": "rgb(234, 88, 12)",
                "--pattern-size": "16px",
                "--pattern-stroke": "3px",
                "--hatch-angle": rotated ? "20deg" : "315deg",
              } as React.CSSProperties
            }
          >
            <div
              data-testid="angle-plain-ref"
              className="h-20 w-20 bg-background"
            />
            <div
              data-testid="angle-hatched"
              className="pattern-hatched h-20 w-32 bg-background"
            />
            <div
              data-testid="angle-dotted"
              className="pattern-dotted h-20 w-32 bg-background"
            />
          </div>

          {/* CSS hide and restore */}
          <div
            className="flex gap-4 bg-background p-2"
            style={
              {
                "--pattern-color": "rgb(37, 99, 235)",
                "--pattern-size": "12px",
                "--pattern-stroke": "2px",
              } as React.CSSProperties
            }
          >
            <div data-testid="hide-plain-ref" className="h-16 w-24 bg-muted" />
            <div
              data-testid="hideable-hatched"
              className={`pattern-hatched h-16 w-24 bg-muted ${hideHatched ? "bg-none" : ""}`}
            />
            <div
              data-testid="hideable-dotted"
              className={`pattern-dotted h-16 w-24 bg-muted ${hideDotted ? "[--pattern-color:transparent]" : ""}`}
            />
          </div>
        </div>
      )
    }

    await render(
      <StrictMode>
        <TokenHarness />
      </StrictMode>,
    )
    await nextFrames(3)

    const byTestId = (id: string) =>
      document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!

    // Light and dark regions both paint using their local --border colors
    const lightPlainPx = await captureElementPixels(byTestId("light-plain"))
    const darkPlainPx = await captureElementPixels(byTestId("dark-plain"))
    const lightPx = await captureElementPixels(byTestId("light-hatched"))
    const darkPx = await captureElementPixels(byTestId("dark-hatched"))
    const lightBg = pixelAt(lightPlainPx, 10, 10)
    const darkBg = pixelAt(darkPlainPx, 10, 10)
    expect(
      summarizePixelsAgainstBg(lightPx, [lightBg[0], lightBg[1], lightBg[2]])
        .patternHits,
    ).toBeGreaterThan(20)
    expect(
      summarizePixelsAgainstBg(darkPx, [darkBg[0], darkBg[1], darkBg[2]])
        .patternHits,
    ).toBeGreaterThan(20)
    expect(imagesMatch(lightPx, darkPx)).toBe(false)

    // Verify full inheritance, local override, 20deg hatch continuity + unchanged dots, and CSS hide/restore matrix in BOTH light and .dark themes
    const rad = (20 * Math.PI) / 180
    const dx = Math.cos(rad)
    const dy = Math.sin(rad)

    for (const dark of [false, true]) {
      const themeLabel = dark ? "dark" : "light"
      document.documentElement.classList.toggle("dark", dark)
      await nextFrames(3)

      // Ancestor inheritance matches across siblings while local override changes only the target
      const inheritedPlainPx = await captureElementPixels(
        byTestId("inherited-plain-ref"),
      )
      const inheritedBg = pixelAt(inheritedPlainPx, 10, 10)
      const sibA = await captureElementPixels(byTestId("inherited-sibling-a"))
      const sibB = await captureElementPixels(byTestId("inherited-sibling-b"))
      const overridden = await captureElementPixels(
        byTestId("overridden-descendant"),
      )
      expect(
        summarizePixelsAgainstBg(sibA, [
          inheritedBg[0],
          inheritedBg[1],
          inheritedBg[2],
        ]).patternHits,
        `${themeLabel} inherited pattern visible`,
      ).toBeGreaterThan(20)
      expect(
        summarizePixelsAgainstBg(overridden, [
          inheritedBg[0],
          inheritedBg[1],
          inheritedBg[2],
        ]).patternHits,
        `${themeLabel} overridden pattern visible`,
      ).toBeGreaterThan(20)
      expect(imagesMatch(sibA, sibB), `${themeLabel} siblings match`).toBe(true)
      expect(
        imagesMatch(sibA, overridden),
        `${themeLabel} local override differs`,
      ).toBe(false)

      // Rotate hatch angle from 315deg to 20deg: dots stay identical, hatched changes & stays unbroken
      const anglePlainPx = await captureElementPixels(
        byTestId("angle-plain-ref"),
      )
      const angleBg = pixelAt(anglePlainPx, 10, 10)
      const dotsBeforeAngle = await captureElementPixels(
        byTestId("angle-dotted"),
      )
      const hatchedBeforeAngle = await captureElementPixels(
        byTestId("angle-hatched"),
      )

      await page.getByTestId("toggle-angle").click()
      await nextFrames(3)

      const dotsAfterAngle = await captureElementPixels(
        byTestId("angle-dotted"),
      )
      const hatchedAfterAngle = await captureElementPixels(
        byTestId("angle-hatched"),
      )
      expect(
        imagesMatch(dotsBeforeAngle, dotsAfterAngle),
        `${themeLabel} dots unchanged when hatch rotates`,
      ).toBe(true)
      expect(
        imagesMatch(hatchedBeforeAngle, hatchedAfterAngle),
        `${themeLabel} hatch changes on 20deg`,
      ).toBe(false)

      // Verify unbroken stroke continuity at 20deg across > 3x --pattern-size (60 CSS px):
      // In CSS gradients, 20deg points 20deg clockwise from upward (0deg -> -Y),
      // so gradient normal is (sin 20deg, -cos 20deg) and stroke direction is (cos 20deg, sin 20deg).
      let startX = -1
      let startY = -1
      const midY = Math.floor(hatchedAfterAngle.height * 0.35)
      for (
        let x = Math.floor(hatchedAfterAngle.width * 0.1);
        x < Math.floor(hatchedAfterAngle.width * 0.45);
        x += 1
      ) {
        if (colorDistance(pixelAt(hatchedAfterAngle, x, midY), angleBg) > 80) {
          startX = x
          startY = midY
          break
        }
      }
      expect(startX, `${themeLabel} stroke start pixel`).toBeGreaterThan(-1)
      let unbrokenSteps = 0
      for (let step = 0; step < 50; step += 1) {
        const sx = Math.round(startX + dx * step)
        const sy = Math.round(startY + dy * step)
        if (
          sx < 1 ||
          sy < 1 ||
          sx >= hatchedAfterAngle.width - 1 ||
          sy >= hatchedAfterAngle.height - 1
        ) {
          break
        }
        // Allow +-1px perpendicular rounding for subpixel anti-aliasing
        let hit = false
        for (let oy = -1; oy <= 1 && !hit; oy += 1) {
          for (let ox = -1; ox <= 1 && !hit; ox += 1) {
            if (
              colorDistance(
                pixelAt(hatchedAfterAngle, sx + ox, sy + oy),
                angleBg,
              ) > 35
            ) {
              hit = true
            }
          }
        }
        expect(
          hit,
          `${themeLabel} broken hatch stroke at step ${step} (${sx}, ${sy})`,
        ).toBe(true)
        unbrokenSteps += 1
      }
      expect(unbrokenSteps).toBeGreaterThanOrEqual(40)

      // Reset angle back to 315deg before next theme iteration
      await page.getByTestId("toggle-angle").click()
      await nextFrames(2)

      // CSS hide and restore for both hatched (bg-none) and dotted (--pattern-color: transparent)
      const plainRef = await captureElementPixels(byTestId("hide-plain-ref"))
      const initialHatched = await captureElementPixels(
        byTestId("hideable-hatched"),
      )
      const initialDotted = await captureElementPixels(
        byTestId("hideable-dotted"),
      )
      expect(
        imagesMatch(initialHatched, plainRef),
        `${themeLabel} initial hatched visible`,
      ).toBe(false)
      expect(
        imagesMatch(initialDotted, plainRef),
        `${themeLabel} initial dotted visible`,
      ).toBe(false)

      await page.getByTestId("toggle-hide-hatched").click()
      await page.getByTestId("toggle-hide-dotted").click()
      await nextFrames(3)

      const hiddenHatched = await captureElementPixels(
        byTestId("hideable-hatched"),
      )
      const hiddenDotted = await captureElementPixels(
        byTestId("hideable-dotted"),
      )
      expect(
        imagesMatch(hiddenHatched, plainRef),
        `${themeLabel} hidden hatched matches plain`,
      ).toBe(true)
      expect(
        imagesMatch(hiddenDotted, plainRef),
        `${themeLabel} hidden dotted matches plain`,
      ).toBe(true)

      await page.getByTestId("toggle-hide-hatched").click()
      await page.getByTestId("toggle-hide-dotted").click()
      await nextFrames(3)

      const restoredHatched = await captureElementPixels(
        byTestId("hideable-hatched"),
      )
      const restoredDotted = await captureElementPixels(
        byTestId("hideable-dotted"),
      )
      expect(
        imagesMatch(restoredHatched, initialHatched),
        `${themeLabel} restored hatched matches initial`,
      ).toBe(true)
      expect(
        imagesMatch(restoredDotted, initialDotted),
        `${themeLabel} restored dotted matches initial`,
      ).toBe(true)
    }

    document.documentElement.classList.remove("dark")
  })

  it("keeps focused input node and selection across theme and pattern toggles with zero observers", async () => {
    const resizeSpy = vi.spyOn(window, "ResizeObserver")
    const intersectionSpy = vi.spyOn(window, "IntersectionObserver")
    const mutationSpy = vi.spyOn(window, "MutationObserver")
    const matchMediaSpy = vi.spyOn(window, "matchMedia")

    function EditablePatternHarness() {
      const [dark, setDark] = useState(false)
      const [pattern, setPattern] = useState<"hatched" | "dotted" | "none">(
        "hatched",
      )

      return (
        <div
          className={
            dark
              ? "dark bg-background text-foreground p-6"
              : "bg-background text-foreground p-6"
          }
        >
          <div className="mb-3 flex gap-2">
            <button
              type="button"
              data-testid="switch-theme"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setDark((v) => !v)}
            >
              Switch theme
            </button>
            <button
              type="button"
              data-testid="cycle-pattern"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                setPattern((p) =>
                  p === "hatched"
                    ? "dotted"
                    : p === "dotted"
                      ? "none"
                      : "hatched",
                )
              }
            >
              Cycle pattern
            </button>
          </div>
          <section
            data-testid="editable-band"
            className={`p-4 ${
              pattern === "hatched"
                ? "pattern-hatched"
                : pattern === "dotted"
                  ? "pattern-dotted"
                  : ""
            }`}
          >
            <label htmlFor="plan-name" className="block text-sm font-medium">
              Plan name
            </label>
            <input
              id="plan-name"
              data-testid="plan-input"
              defaultValue="Quarterly plan"
              className="mt-1 rounded border border-border bg-background px-2 py-1 text-foreground"
            />
          </section>
        </div>
      )
    }

    try {
      await render(
        <StrictMode>
          <EditablePatternHarness />
        </StrictMode>,
      )
      await nextFrames(2)

      expect(resizeSpy).not.toHaveBeenCalled()
      expect(intersectionSpy).not.toHaveBeenCalled()
      expect(mutationSpy).not.toHaveBeenCalled()
      expect(matchMediaSpy).not.toHaveBeenCalled()

      const inputBefore = document.querySelector<HTMLInputElement>(
        '[data-testid="plan-input"]',
      )!
      inputBefore.focus()
      inputBefore.setSelectionRange(0, 9)
      expect(document.activeElement).toBe(inputBefore)
      expect(inputBefore.selectionStart).toBe(0)
      expect(inputBefore.selectionEnd).toBe(9)

      // Toggle dark theme while editing
      await page.getByTestId("switch-theme").click()
      await nextFrames(2)
      const inputAfterTheme = document.querySelector<HTMLInputElement>(
        '[data-testid="plan-input"]',
      )!
      expect(inputAfterTheme).toBe(inputBefore)
      expect(document.activeElement).toBe(inputBefore)
      expect(inputAfterTheme.selectionStart).toBe(0)
      expect(inputAfterTheme.selectionEnd).toBe(9)

      // Switch hatched -> dotted -> none -> hatched while editing
      for (let i = 0; i < 3; i += 1) {
        await page.getByTestId("cycle-pattern").click()
        await nextFrames(1)
        const currentInput = document.querySelector<HTMLInputElement>(
          '[data-testid="plan-input"]',
        )!
        expect(currentInput).toBe(inputBefore)
        expect(document.activeElement).toBe(inputBefore)
        expect(currentInput.selectionStart).toBe(0)
        expect(currentInput.selectionEnd).toBe(9)
      }

      // Replacing the preserved selection continues editing seamlessly
      await userEvent.keyboard("Annual")
      expect(inputBefore.value).toBe("Annual plan")
    } finally {
      resizeSpy.mockRestore()
      intersectionSpy.mockRestore()
      mutationSpy.mockRestore()
      matchMediaSpy.mockRestore()
    }
  })

  it("keeps readable content, tab order, visible focus, pointer/keyboard activation, and zero axe violations", async () => {
    await page.viewport(960, 640)
    const activations: string[] = []

    function InteractiveHarness() {
      const variants = [
        { id: "plain", patternClass: "" },
        { id: "hatched", patternClass: "pattern-hatched" },
        { id: "dotted", patternClass: "pattern-dotted" },
      ] as const

      return (
        <main className="space-y-6 overflow-auto bg-background p-6 text-foreground">
          {variants.map(({ id, patternClass }) => (
            <section
              key={id}
              data-testid={`band-${id}`}
              aria-labelledby={`heading-${id}`}
              className={`${patternClass} flex items-center gap-4 border border-border bg-background p-4`}
            >
              <h2 id={`heading-${id}`} className="text-sm font-semibold">
                {id} band
              </h2>
              <p className="text-sm text-foreground">Readable copy</p>
              <a
                href={`#${id}-details`}
                data-testid={`link-${id}`}
                className={`${patternClass} inline-flex items-center rounded border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
                onClick={(e) => {
                  e.preventDefault()
                  activations.push(`link:${id}`)
                }}
              >
                Open {id}
              </a>
              <button
                type="button"
                data-testid={`button-${id}`}
                className={`${patternClass} inline-flex items-center rounded border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
                onClick={() => activations.push(`button:${id}`)}
              >
                Run {id}
              </button>
            </section>
          ))}
        </main>
      )
    }

    const { container } = await render(
      <StrictMode>
        <InteractiveHarness />
      </StrictMode>,
    )
    await nextFrames(3)

    // Zero axe violations across plain, hatched, and dotted bands/controls
    const axeResult = await axe.run(container)
    expect(axeResult.violations).toEqual([])

    const byTestId = (id: string) =>
      document.querySelector<HTMLElement>(`[data-testid="${id}"]`)!

    // Bounds, padding, overflow, and childElementCount match plain host 1:1
    const plainBand = byTestId("band-plain")
    const plainBandRect = plainBand.getBoundingClientRect()
    for (const id of ["hatched", "dotted"] as const) {
      const band = byTestId(`band-${id}`)
      const rect = band.getBoundingClientRect()
      expect(band.childElementCount).toBe(plainBand.childElementCount)
      expect(rect.width).toBeCloseTo(plainBandRect.width, 1)
      expect(rect.height).toBeCloseTo(plainBandRect.height, 1)
      expect(getComputedStyle(band).padding).toBe(
        getComputedStyle(plainBand).padding,
      )
      expect(getComputedStyle(band).overflow).toBe(
        getComputedStyle(plainBand).overflow,
      )
    }

    // Accessible tab order: link -> button in identical sequence with zero extra stops
    const expectedTabOrder = [
      "link-plain",
      "button-plain",
      "link-hatched",
      "button-hatched",
      "link-dotted",
      "button-dotted",
    ]
    const observedTabOrder: string[] = []
    for (const expectedId of expectedTabOrder) {
      await pressTab()
      const active = document.activeElement as HTMLElement | null
      observedTabOrder.push(active?.getAttribute("data-testid") ?? "")
      if (expectedId.endsWith("hatched") || expectedId.endsWith("dotted")) {
        expect(active).not.toBeNull()
        expectFocusRingUnclipped(active!)
        const style = getComputedStyle(active!)
        expect(style.outlineStyle).not.toBe("none")
        expect(Number.parseFloat(style.outlineWidth)).toBeGreaterThanOrEqual(2)
      }
    }
    expect(observedTabOrder).toEqual(expectedTabOrder)

    // Keyboard activation on patterned link (Enter) and button (Enter & Space)
    const linkHatched = byTestId("link-hatched")
    linkHatched.focus()
    await userEvent.keyboard("{Enter}")
    const buttonHatched = byTestId("button-hatched")
    buttonHatched.focus()
    await userEvent.keyboard("{Enter}")
    await userEvent.keyboard(" ")

    const buttonDotted = byTestId("button-dotted")
    buttonDotted.focus()
    await userEvent.keyboard(" ")

    // Pointer activation on full target (center and near edge)
    await page.getByTestId("link-dotted").click({ position: { x: 4, y: 4 } })
    await page.getByTestId("button-dotted").click({ position: { x: 4, y: 4 } })

    expect(activations).toEqual([
      "link:hatched",
      "button:hatched",
      "button:hatched",
      "button:dotted",
      "link:dotted",
      "button:dotted",
    ])
  })
})
