import { chromium, type Browser, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { FAMILY_ORDER, type FamilySlug } from "../../src/families/taxonomy"
import {
  getFamilySummary,
  UNIFIED_COUNTS,
} from "../../src/families/unified-catalog"
import {
  assertDocsLayoutGeometry,
  assertFamilyAnchorsPresent,
  assertFaviconServed,
  assertNavbarGeometry,
  assertRootCssTokens,
  createMonitoredPage,
  getE2eBaseUrl,
  runAxeAudit,
  setColorTheme,
  waitForFamilyPageReady,
} from "./e2e-helpers"

let browser: Browser
let baseUrl: string

beforeAll(async () => {
  baseUrl = getE2eBaseUrl()
  browser = await chromium.launch({ headless: true })

  // Warm up Vite client optimizeDeps across every family showcase route before
  // strict error monitoring so cold-start dependency discovery (e.g. pickers
  // virtualizer/date/time deps) never returns 504 (Outdated Optimize Dep) mid-test.
  const warmupContext = await browser.newContext()
  const warmupPage = await warmupContext.newPage()
  try {
    for (const routePath of [
      "/",
      "/components",
      "/families",
      ...FAMILY_ORDER.map((slug) => `/families/${slug}`),
      "/docs/components/adaptive-dropdown-menu",
      "/playgrounds",
    ]) {
      let sawOptimizeDep504 = false
      const onResponse = (response: { status(): number }) => {
        if (response.status() === 504) {
          sawOptimizeDep504 = true
        }
      }
      warmupPage.on("response", onResponse)
      try {
        await warmupPage.goto(`${baseUrl}${routePath}`, {
          waitUntil: "networkidle",
        })
        if (sawOptimizeDep504) {
          await warmupPage.reload({ waitUntil: "networkidle" })
        }
      } finally {
        warmupPage.off("response", onResponse)
      }
    }
  } finally {
    await warmupContext.close()
  }
}, 90_000)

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

async function verifyDevFamilyRoutes(
  page: Page,
  slugs: readonly FamilySlug[],
): Promise<void> {
  for (const slug of slugs) {
    await page.setViewportSize({ width: 1280, height: 900 })
    const res = await page.goto(`${baseUrl}/families/${slug}`, {
      waitUntil: "networkidle",
    })
    expect(res?.status(), `dev GET /families/${slug}`).toBe(200)
    await waitForFamilyPageReady(page, slug)

    await assertFamilyAnchorsPresent(
      page,
      getFamilySummary(slug).items.map((item) => item.name),
      `dev /families/${slug}`,
    )
    await assertNavbarGeometry(page, {
      desktop: true,
      label: `dev desktop /families/${slug}`,
    })
    await runAxeAudit(page, {
      label: `dev desktop /families/${slug} light`,
    })
    await setColorTheme(page, "dark")
    await runAxeAudit(page, { label: `dev desktop /families/${slug} dark` })
    await setColorTheme(page, "light")

    if (slug === "ai") {
      await page.locator('[data-style-option="maia"]').click()
      await expect
        .poll(async () =>
          page.evaluate(() =>
            document.documentElement.getAttribute("data-style"),
          ),
        )
        .toBe("maia")
      await page.locator('[data-style-option="nova"]').click()
      await expect
        .poll(async () =>
          page.evaluate(() =>
            document.documentElement.getAttribute("data-style"),
          ),
        )
        .toBe("nova")
    }

    await page.setViewportSize({ width: 390, height: 844 })
    await assertNavbarGeometry(page, {
      desktop: false,
      label: `dev mobile /families/${slug}`,
    })
  }
}

describe("Live react-router dev regression suite", () => {
  it("serves /, /components, /docs, /docs/guides/getting-started, /docs/components/adaptive-dropdown-menu, and /playgrounds with HTTP 200, zero console/React errors, and valid desktop/mobile geometry", async () => {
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
        "/docs/components/adaptive-dropdown-menu",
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
          await setColorTheme(page, "dark")
          await runAxeAudit(page, { label: "dev desktop / (dark)" })
          await setColorTheme(page, "light")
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

      // 2. Real client-side navigation: /components -> /docs/components/adaptive-dropdown-menu
      const componentsRes = await page.goto(`${baseUrl}/components`, {
        waitUntil: "networkidle",
      })
      expect(componentsRes?.status()).toBe(200)
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(UNIFIED_COUNTS.total)
      const devSourceGroup = page.locator('[aria-label="Filter by source"]')
      await devSourceGroup.getByRole("button", { name: /^Extended\b/ }).click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(UNIFIED_COUNTS.extended)
      await devSourceGroup.getByRole("button", { name: /^Stock\b/ }).click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(UNIFIED_COUNTS.stock)
      await devSourceGroup.getByRole("button", { name: /^All\b/ }).click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(UNIFIED_COUNTS.total)
      await page
        .locator(
          '[data-component-card="adaptive-dropdown-menu"] a[href="/docs/components/adaptive-dropdown-menu"]',
        )
        .click()
      await page.waitForURL("**/docs/components/adaptive-dropdown-menu")
      await page.locator("#nd-page h1").waitFor({ state: "visible" })
      await expect
        .poll(
          async () => (await page.locator("#nd-page h1").textContent()) ?? "",
        )
        .toContain("Adaptive Dropdown Menu")
      await assertDocsLayoutGeometry(page, {
        desktop: true,
        label: "dev desktop client-nav /docs/components/adaptive-dropdown-menu",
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
              stored: window.localStorage.getItem("systheme:sidebar-variant"),
            })),
          )
          .toEqual({ html: variant, layout: variant, stored: variant })
        await assertDocsLayoutGeometry(page, {
          desktop: true,
          label: `dev desktop /docs/components/adaptive-dropdown-menu (${variant})`,
        })
        await runAxeAudit(page, {
          label: `dev desktop /docs/components/adaptive-dropdown-menu (${variant})`,
        })
      }

      // 2c. Dark-mode axe-core audit on docs layout (sidebar + Shiki + badges)
      await setColorTheme(page, "dark")
      await runAxeAudit(page, {
        label: "dev desktop /docs/components/adaptive-dropdown-menu (dark)",
      })
      await setColorTheme(page, "light")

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
        `${baseUrl}/docs/components/adaptive-dropdown-menu`,
        { waitUntil: "networkidle" },
      )
      expect(mobileDocsRes?.status()).toBe(200)
      await assertDocsLayoutGeometry(page, {
        desktop: false,
        label: "dev mobile /docs/components/adaptive-dropdown-menu",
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

  it("serves /families index and /families/{overlays,menus,navigation,layout,pickers} in react-router dev with zero console/axe errors, valid anchors, and desktop/mobile geometry", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 1280, height: 900 },
    })
    try {
      const { page } = session

      // 1. /families index desktop + light/dark axe
      const indexRes = await page.goto(`${baseUrl}/families`, {
        waitUntil: "networkidle",
      })
      expect(indexRes?.status()).toBe(200)
      await assertRootCssTokens(page, "dev desktop /families")
      await assertNavbarGeometry(page, {
        desktop: true,
        label: "dev desktop /families",
      })
      expect(await page.locator("[data-family-overview-card]").count()).toBe(
        FAMILY_ORDER.length,
      )
      await runAxeAudit(page, { label: "dev desktop /families light" })
      await setColorTheme(page, "dark")
      await runAxeAudit(page, { label: "dev desktop /families dark" })
      await setColorTheme(page, "light")

      // 2. First 5 /families/<slug> routes on desktop + mobile + light/dark axe
      await verifyDevFamilyRoutes(page, [
        "overlays",
        "menus",
        "navigation",
        "layout",
        "pickers",
      ])

      // 3. Mobile 390x844 on /families index
      await page.setViewportSize({ width: 390, height: 844 })
      const mobileFamiliesRes = await page.goto(`${baseUrl}/families`, {
        waitUntil: "networkidle",
      })
      expect(mobileFamiliesRes?.status()).toBe(200)
      await assertNavbarGeometry(page, {
        desktop: false,
        label: "dev mobile /families",
      })

      session.assertZeroErrors("react-router dev families batch 1")
      assertNoForbiddenConsoleMessages(
        session.consoleWarnings,
        "react-router dev families batch 1 warnings",
      )
    } finally {
      await session.close()
    }
  })

  it("serves /families/{forms,data-display,feedback,ai} and /components family banner client nav in react-router dev with zero console/axe errors and live style switching", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 1280, height: 900 },
    })
    try {
      const { page } = session

      // 1. Remaining 4 /families/<slug> routes on desktop + mobile + light/dark axe + AI style switching
      await verifyDevFamilyRoutes(page, [
        "forms",
        "data-display",
        "feedback",
        "ai",
      ])

      // 2. Client-side navigation from /components family filter banner -> /families/ai
      await page.setViewportSize({ width: 1280, height: 900 })
      const compRes = await page.goto(`${baseUrl}/components`, {
        waitUntil: "networkidle",
      })
      expect(compRes?.status()).toBe(200)
      await page
        .locator('[aria-label="Filter by family"]')
        .getByRole("button", { name: /^AI, Chat & Code\b/ })
        .click()
      await page
        .locator(
          '[data-slot="family-showcase-banner"][data-family="ai"] a[href="/families/ai"]',
        )
        .click()
      await page.waitForURL("**/families/ai")
      await waitForFamilyPageReady(page, "ai")

      session.assertZeroErrors("react-router dev families batch 2")
      assertNoForbiddenConsoleMessages(
        session.consoleWarnings,
        "react-router dev families batch 2 warnings",
      )
    } finally {
      await session.close()
    }
  })
})
