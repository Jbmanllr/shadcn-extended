import { chromium, type Browser } from "playwright"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  assertDocsLayoutGeometry,
  assertFaviconServed,
  assertNavbarGeometry,
  assertRootCssTokens,
  createMonitoredPage,
  getE2eBaseUrl,
  runAxeAudit,
} from "./e2e-helpers"

let browser: Browser
let baseUrl: string

beforeAll(async () => {
  baseUrl = getE2eBaseUrl()
  browser = await chromium.launch({ headless: true })

  // Warm up Vite client optimizeDeps before strict error monitoring so cold-start
  // dependency discovery reloads do not abort in-flight module fetches.
  const warmupContext = await browser.newContext()
  const warmupPage = await warmupContext.newPage()
  try {
    for (const routePath of [
      "/",
      "/components",
      "/docs/components/responsive-dialog",
      "/playgrounds",
    ]) {
      await warmupPage.goto(`${baseUrl}${routePath}`, {
        waitUntil: "networkidle",
      })
    }
  } finally {
    await warmupContext.close()
  }
})

afterAll(async () => {
  await browser?.close()
})

const FORBIDDEN_WARNING_PATTERNS = [
  /require is not defined/i,
  /called use\(\) to suspend/i,
  /Encountered two children with the same key/i,
  /Encountered a script tag while rendering/i,
]

function assertNoForbiddenConsoleMessages(
  messages: readonly string[],
  label: string,
): void {
  for (const msg of messages) {
    for (const pattern of FORBIDDEN_WARNING_PATTERNS) {
      expect(
        pattern.test(msg),
        `${label} unexpected console message matching ${String(pattern)}: ${msg}`,
      ).toBe(false)
    }
  }
}

describe("Live react-router dev regression suite", () => {
  it("serves /, /components, /docs, /docs/guides/getting-started, /docs/components/responsive-dialog, and /playgrounds with HTTP 200, zero console/React errors, and valid desktop/mobile geometry", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 1280, height: 900 },
    })
    try {
      const { page } = session

      // 1. Desktop 1280x900 direct route loads
      for (const routePath of [
        "/",
        "/components",
        "/docs",
        "/docs/guides/getting-started",
        "/docs/components/responsive-dialog",
        "/playgrounds",
        "/playgrounds/faceted-filter",
      ]) {
        const res = await page.goto(`${baseUrl}${routePath}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status(), `GET ${routePath}`).toBe(200)
        await assertRootCssTokens(page, `dev desktop ${routePath}`)
        await assertFaviconServed(page, baseUrl)

        if (routePath.startsWith("/docs")) {
          await assertDocsLayoutGeometry(page, {
            desktop: true,
            label: `dev desktop ${routePath}`,
          })
        } else {
          await assertNavbarGeometry(page, {
            desktop: true,
            label: `dev desktop ${routePath}`,
          })
        }

        await runAxeAudit(page, { label: `dev desktop ${routePath}` })

        if (routePath === "/") {
          await page.locator('[data-theme-option="dark"]').click()
          await expect
            .poll(async () =>
              page.evaluate(() =>
                document.documentElement.classList.contains("dark"),
              ),
            )
            .toBe(true)
          await runAxeAudit(page, { label: "dev desktop / (dark)" })
          await page.locator('[data-theme-option="light"]').click()
          await expect
            .poll(async () =>
              page.evaluate(() =>
                document.documentElement.classList.contains("dark"),
              ),
            )
            .toBe(false)
        }

        if (routePath === "/playgrounds/faceted-filter") {
          const smRadius = await page
            .locator('[data-slot="button"].cn-button-size-sm')
            .first()
            .evaluate((el) =>
              Number.parseFloat(getComputedStyle(el).borderTopLeftRadius),
            )
          expect(
            smRadius,
            "dev desktop /playgrounds/faceted-filter small button border-radius must stay > 0 under default style",
          ).toBeGreaterThan(0)
        }
      }

      // 2. Real client-side navigation: /components -> /docs/components/responsive-dialog
      const componentsRes = await page.goto(`${baseUrl}/components`, {
        waitUntil: "networkidle",
      })
      expect(componentsRes?.status()).toBe(200)
      await page
        .locator(
          '[data-component-card="responsive-dialog"] a[href="/docs/components/responsive-dialog"]',
        )
        .click()
      await page.waitForURL("**/docs/components/responsive-dialog")
      await page.locator("#nd-page h1").waitFor({ state: "visible" })
      await expect
        .poll(
          async () => (await page.locator("#nd-page h1").textContent()) ?? "",
        )
        .toContain("Responsive Dialog")
      await assertDocsLayoutGeometry(page, {
        desktop: true,
        label: "dev desktop client-nav /docs/components/responsive-dialog",
      })

      // 2b. Switch shadcn sidebar layout variants (floating -> inset -> sidebar) with persistence
      for (const variant of ["floating", "inset", "sidebar"] as const) {
        await page.locator(`[data-sidebar-variant-option="${variant}"]`).click()
        await expect
          .poll(async () =>
            page.evaluate(() => ({
              html: document.documentElement.getAttribute(
                "data-sidebar-variant",
              ),
              layout: document
                .querySelector("#nd-docs-layout")
                ?.getAttribute("data-sidebar-variant"),
              stored: window.localStorage.getItem(
                "shadcn-extended:sidebar-variant",
              ),
            })),
          )
          .toEqual({ html: variant, layout: variant, stored: variant })
        await assertDocsLayoutGeometry(page, {
          desktop: true,
          label: `dev desktop /docs/components/responsive-dialog (${variant})`,
        })
        await runAxeAudit(page, {
          label: `dev desktop /docs/components/responsive-dialog (${variant})`,
        })
      }

      // 2c. Dark-mode axe-core audit on docs layout (sidebar + Shiki + badges)
      await page.locator('[data-theme-option="dark"]').click()
      await expect
        .poll(async () =>
          page.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          ),
        )
        .toBe(true)
      await runAxeAudit(page, {
        label: "dev desktop /docs/components/responsive-dialog (dark)",
      })
      await page.locator('[data-theme-option="light"]').click()
      await expect
        .poll(async () =>
          page.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          ),
        )
        .toBe(false)

      // 3. Mobile 390x844 geometry checks
      await page.setViewportSize({ width: 390, height: 844 })
      for (const routePath of ["/", "/components", "/playgrounds"]) {
        const res = await page.goto(`${baseUrl}${routePath}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status()).toBe(200)
        await assertNavbarGeometry(page, {
          desktop: false,
          label: `dev mobile ${routePath}`,
        })
      }

      const mobileDocsRes = await page.goto(
        `${baseUrl}/docs/components/responsive-dialog`,
        { waitUntil: "networkidle" },
      )
      expect(mobileDocsRes?.status()).toBe(200)
      await assertDocsLayoutGeometry(page, {
        desktop: false,
        label: "dev mobile /docs/components/responsive-dialog",
      })

      session.assertZeroErrors("react-router dev regression suite")
      assertNoForbiddenConsoleMessages(
        session.consoleWarnings,
        "react-router dev warnings",
      )
    } finally {
      await session.close()
    }
  })
})
