import { cdp, page } from "vitest/browser"

import { supportsCdp } from "../browser-helpers"

export type DecodedImage = Pick<ImageData, "width" | "height" | "data">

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
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

export async function captureElementPixels(element: Element) {
  const shot = await page
    .elementLocator(element)
    .screenshot({ save: false, base64: true })
  return decodePngBase64(typeof shot === "string" ? shot : shot.base64)
}

export async function captureViewportPixels(
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">,
) {
  const { data } = await cdp().send("Page.captureScreenshot", {
    format: "png",
    clip: {
      x: Math.floor(rect.left),
      y: Math.floor(rect.top),
      width: Math.ceil(rect.width),
      height: Math.ceil(rect.height),
      scale: 1,
    },
  })
  return decodePngBase64(data)
}

// CDP clips the outer viewport. The tested iframe sits inside Vitest's own frame.
function captureFramePixels(element: Element) {
  if (!supportsCdp()) return captureElementPixels(element)
  const rect = element.getBoundingClientRect()
  const frame = window.frameElement?.getBoundingClientRect()
  return captureViewportPixels({
    left: (frame?.left ?? 0) + rect.left,
    top: (frame?.top ?? 0) + rect.top,
    width: rect.width,
    height: rect.height,
  })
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

export async function captureCornerPaint(frame: HTMLIFrameElement) {
  const image = await captureFramePixels(frame)
  const dpr = image.width / frame.getBoundingClientRect().width
  const redPixels = countVividRedPixelsInRect.bind(null, image, dpr)
  // Sample 18 CSS pixels at each corner and allow the same margin for
  // outward strokes around the undecorated control.
  const size = 18
  return {
    dpr,
    redPixels,
    cornerHits({ left, top, right, bottom }: DOMRectReadOnly) {
      return {
        tl: redPixels(left, top, size, size),
        tr: redPixels(right - size, top, size, size),
        bl: redPixels(left, bottom - size, size, size),
        br: redPixels(right - size, bottom - size, size, size),
      }
    },
    paddedBoxHits({ left, top, width, height }: DOMRectReadOnly) {
      return redPixels(
        left - size,
        top - size,
        width + 2 * size,
        height + 2 * size,
      )
    },
  }
}

export async function readCdpLayoutCount(): Promise<number> {
  const { metrics } = await cdp().send("Performance.getMetrics")
  const entry = metrics.find((metric) => metric.name === "LayoutCount")
  if (!entry) {
    throw new Error(
      "Expected CDP Performance.getMetrics to include LayoutCount",
    )
  }
  return entry.value
}
