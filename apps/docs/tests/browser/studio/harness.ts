import type { Browser, FrameLocator, Page } from "playwright"
import { expect } from "vitest"

import { bundleFixture } from "../../../../../tests/setup/rolldown-bundle-helper"
import { createMonitoredPage, waitForPreviewReady } from "../e2e-helpers"

export async function copyExample(page: Page) {
  await page.getByRole("button", { name: "Copy recipe", exact: true }).click()
  const tsx = await page.evaluate(() => navigator.clipboard.readText())
  const bundle = await bundleFixture(
    tsx +
      '\nimport {createRoot} from "react-dom/client"\ncreateRoot(document.getElementById("root")).render(<AdaptiveExample />)',
    { includeReact: true },
  )
  const example = await page.context().newPage()
  example.setDefaultTimeout(5000)
  await example.setContent('<main id="root"></main>')
  await example.addScriptTag({ type: "module", content: bundle.code })
  return example
}

export async function pick(page: Page, control: RegExp, name: string) {
  await page
    .getByRole("region", { name: "Inspector" })
    .getByRole("combobox", { name: control })
    .click()
  await page.getByRole("option", { name, exact: true }).click()
}

export async function openStudio(
  browser: Browser,
  baseUrl: string,
  search = "",
  width = 1540,
  hasTouch = false,
  timezoneId?: string,
) {
  const session = await createMonitoredPage(browser, {
    hasTouch,
    timezoneId,
    grantClipboard: browser.browserType().name() === "chromium",
    viewport: { width, height: 844 },
  })
  const { page } = session
  page.setDefaultTimeout(6500)
  if (browser.browserType().name() === "webkit") {
    // WebKit cannot grant read access to the operating system clipboard.
    await page.addInitScript(() => {
      let copy = ""
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            copy = text
          },
          readText: async () => copy,
        },
        configurable: true,
      })
    })
  }
  const previewRequests: string[] = []
  page.on("request", (request) => {
    if (
      request.isNavigationRequest() &&
      request.url().includes("/preview/adaptive-builder")
    )
      previewRequests.push(request.url())
  })
  await page.goto(baseUrl + "/playgrounds/adaptive" + search, {
    waitUntil: "networkidle",
    timeout: 25000,
  })
  const preview = page.locator('[data-slot="component-preview"]')
  session.assertZeroErrors("Studio")
  await waitForPreviewReady(preview)
  const frame = page.frameLocator(
    'iframe[data-slot="component-preview-iframe"]',
  )
  return { session, preview, page, frame, previewRequests }
}

export async function previewStyles(frame: FrameLocator) {
  return frame.locator("body").evaluate((body) =>
    Array.from(body.ownerDocument.styleSheets)
      .filter((sheet) => !sheet.href || sheet.href.startsWith(location.origin))
      .flatMap((sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText))
      .join("\n"),
  )
}

export type ExercisePair = (
  scope: FrameLocator | Page,
  resize: (width: number, keepFocus?: boolean) => Promise<void>,
) => Promise<void>

export async function checkPair(
  browser: Browser,
  baseUrl: string,
  preset: string,
  exercise: ExercisePair,
  configure?: (page: Page) => Promise<void>,
  height = 600,
) {
  const { session, page, frame, preview } = await openStudio(
    browser,
    baseUrl,
    "?preset=" + preset,
    undefined,
    false,
    preset === "date-time-picker" ? "Europe/Paris" : undefined,
  )
  try {
    await configure?.(page)
    // Give the Popover room to honor the requested side and alignment without collision adjustments.
    if (height !== 600) {
      await preview.locator("iframe").evaluate((el, h) => {
        el.style.height = h + "px"
      }, height)
    }
    await exercise(frame, async (width, keepFocus) => {
      const input = preview.getByRole("spinbutton")
      if (keepFocus) {
        // Changing the outer control with fill() deliberately shifts focus out of the frame.
        await input.evaluate((el: HTMLInputElement, width) => {
          el.valueAsNumber = width
          el.dispatchEvent(new Event("input", { bubbles: true }))
        }, width)
      } else {
        await input.fill(String(width))
      }
      await expect
        .poll(() =>
          preview.locator('[data-slot="preview-telemetry"]').innerText(),
        )
        .toContain(width + " px")
    })
    const example = await copyExample(page)
    await example.addStyleTag({ content: await previewStyles(frame) })
    if (height !== 600) {
      await example.addStyleTag({
        content: "#root {display:grid;place-items:center;min-height:100vh}",
      })
    }
    await exercise(example, (width) =>
      example.setViewportSize({ width, height }),
    )
    await example.close()
    session.assertZeroErrors(preset)
  } finally {
    await session.close()
  }
}

export async function studioListVersions(
  browser: Browser,
  baseUrl: string,
  preset: string,
  run: (
    scope: FrameLocator | Page,
    resize: (width: number) => Promise<void>,
    sync: boolean,
  ) => Promise<void>,
) {
  const { session, page, frame, preview } = await openStudio(
    browser,
    baseUrl,
    "?preset=" + preset,
  )
  try {
    for (const sync of [true, false]) {
      if (!sync)
        await page.getByRole("switch", { name: /Sync overlay/ }).click()
      const example = await copyExample(page)
      await example.addStyleTag({ content: await previewStyles(frame) })
      await run(
        example,
        (width) => example.setViewportSize({ width, height: 600 }),
        sync,
      )
      await example.close()
      await page.bringToFront()
      await run(
        frame,
        async (width) => {
          // Move the pointer to the editor like a real resize. A programmatic
          // fill leaves it over the widening frame, which WebKit treats as
          // a hover over whichever desktop command appears beneath it.
          const input = preview.getByRole("spinbutton")
          await input.click()
          await input.fill(String(width))
          await expect
            .poll(() =>
              preview.locator('[data-slot="preview-telemetry"]').innerText(),
            )
            .toContain(width + " px")
        },
        sync,
      )
    }
    session.assertZeroErrors(preset)
  } finally {
    await session.close()
  }
}

export function centerReachable(el: Element) {
  const { x, y, width, height } = el.getBoundingClientRect()
  return (
    width > 0 &&
    height > 0 &&
    el.contains(
      el.ownerDocument.elementFromPoint(x + width / 2, y + height / 2),
    )
  )
}

export function isFocused(el: Element) {
  return el.ownerDocument.activeElement === el
}
