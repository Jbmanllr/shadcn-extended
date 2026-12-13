import { chromium, type Browser, type Page, type Route } from "playwright"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { REGISTRY_SOURCES } from "../../src/.generated/sources"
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
  assertNovaPage,
  assertRootCssTokens,
  createMonitoredPage,
  getE2eBaseUrl,
  runAxeAudit,
  setColorTheme,
  waitForFamilyPageReady,
  waitForPreviewReady,
} from "./e2e-helpers"

let browser: Browser
let baseUrl: string

beforeAll(async () => {
  baseUrl = getE2eBaseUrl()
  browser = await chromium.launch({ headless: true })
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

    await assertNovaPage(page)

    await page.setViewportSize({ width: 390, height: 844 })
    await assertNavbarGeometry(page, {
      desktop: false,
      label: `dev mobile /families/${slug}`,
    })
  }
}

describe("Live react-router dev regression suite", () => {
  it("opens Components and Navbar on the first click without reloading the document", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session
      const documents: string[] = []
      page.on("request", (request) => {
        if (
          request.isNavigationRequest() &&
          request.frame() === page.mainFrame()
        ) {
          documents.push(request.url())
        }
      })

      await page.goto(baseUrl, { waitUntil: "networkidle" })
      await page.getByRole("link", { name: /Explore .*Components/ }).click()
      await page.waitForURL("**/components", { waitUntil: "networkidle" })
      expect(documents).toEqual([`${baseUrl}/`])

      await page
        .locator(
          '[data-component-card="navbar"] a[href="/docs/components/navbar"]',
        )
        .click()
      await page.waitForURL("**/docs/components/navbar", {
        waitUntil: "networkidle",
      })
      await waitForPreviewReady(page.locator('[data-demo="navbar-demo"]'))
      expect(documents).toEqual([`${baseUrl}/`])
      session.assertZeroErrors("Cold navigation")
    } finally {
      await session.close()
    }
  })

  it("expands and copies the demo and its source file independently", async () => {
    const session = await createMonitoredPage(browser, { grantClipboard: true })
    try {
      const { page } = session
      await page.goto(`${baseUrl}/docs/components/by-input`, {
        waitUntil: "networkidle",
      })
      const demo = page.locator('[data-demo="by-input-demo"]')
      await waitForPreviewReady(demo)
      const source = page
        .locator(
          '[data-slot="component-source"] [data-slot="source-file-block"]',
        )
        .first()
      const codeView = demo.getByRole("button", { name: "Code", exact: true })
      await codeView.click()
      const block = demo.locator('[data-slot="component-preview-code"]')
      for (const [region, copyName, item] of [
        [block, "Copy demo source code", "by-input-demo"],
        [source, "Copy @ui/by-input.tsx", "by-input"],
      ] as const) {
        const expand = region.getByRole("button", {
          name: "Expand",
          expanded: false,
        })
        await expand.click()
        const collapse = region.getByRole("button", {
          name: "Collapse",
          expanded: true,
        })
        await collapse.waitFor()
        const content = REGISTRY_SOURCES[item]?.files[0]?.content.replaceAll(
          "\r\n",
          "\n",
        )
        expect(await region.locator("pre code").textContent()).toBe(content)
        const copy = region.getByRole("button", { name: copyName })
        await copy.click()
        await expect.poll(() => copy.textContent()).toBe("Copied")
        const clipboard = await page.evaluate(() =>
          navigator.clipboard.readText(),
        )
        expect(clipboard.replaceAll("\r\n", "\n")).toBe(content)
        if (region === block) {
          await demo
            .getByRole("button", { name: "Preview", exact: true })
            .click()
          await codeView.click()
          expect(
            await source
              .getByRole("button", { name: "Expand", expanded: false })
              .count(),
          ).toBe(1)
        }
        await collapse.click()
        await expand.waitFor()
      }
      session.assertZeroErrors("Demo and file source controls")
    } finally {
      await session.close()
    }
  })

  it("loads and copies a CSS-only installation dependency and reuses it on reopen", async () => {
    const session = await createMonitoredPage(browser, { grantClipboard: true })
    try {
      const { page } = session
      const path = "/r/adaptive-overlay-css.json"
      let requests = 0
      page.on("request", (request) => {
        if (new URL(request.url()).pathname === path) requests += 1
      })
      await page.goto(`${baseUrl}/docs/components/drawer-keyboard-shell`, {
        waitUntil: "networkidle",
      })
      const install = page.locator('[data-slot="install-tabs"]').first()
      const manual = install.getByRole("tab", { name: "Manual" })
      await manual.click()
      const disclosure = install.locator(
        '[data-dep-disclosure="adaptive-overlay-css"]',
      )
      expect(requests).toBe(0)
      const fetching = page.waitForResponse(
        (response) => new URL(response.url()).pathname === path,
      )
      await disclosure.click()
      expect((await fetching).status()).toBe(200)
      const css = install.locator('[data-slot="dependency-required-css"]')
      await css.waitFor()
      const content = await css.locator("pre code").textContent()
      const manualCss = install.locator(
        '[data-slot="install-required-css"] pre code',
      )
      expect(content).toBeTruthy()
      expect(await manualCss.allTextContents()).toContain(content)
      await css.getByRole("button", { name: "Copy CSS" }).click()
      await expect
        .poll(async () =>
          (
            await page.evaluate(() => navigator.clipboard.readText())
          ).replaceAll("\r\n", "\n"),
        )
        .toBe(content)
      await install.getByRole("tab", { name: "CLI" }).click()
      await manual.click()
      await disclosure.click()
      await css.waitFor()
      expect(requests).toBe(1)
      session.assertZeroErrors("CSS-only dependency")
    } finally {
      await session.close()
    }
  })

  it("fetches route data alongside MDX and signals a slow page change", async () => {
    const session = await createMonitoredPage(browser)
    const { page } = session
    let hold!: (route: Route) => void
    const mdx = new Promise<Route>((resolve) => {
      hold = resolve
    })
    try {
      await page.goto(`${baseUrl}/components`, { waitUntil: "networkidle" })
      await page.clock.install()
      await page.clock.pauseAt(new Date(Date.now() + 1000))
      // Allow the eager frontmatter imports so the route can start loading.
      await page.route(
        (url) =>
          url.pathname.endsWith("/components/navbar.mdx") &&
          !url.searchParams.has("only"),
        hold,
      )
      const [route, response] = await Promise.all([
        mdx,
        page.waitForResponse(
          (res) =>
            new URL(res.url()).pathname === "/docs/components/navbar.data",
          { timeout: 10_000 },
        ),
        page
          .locator(
            '[data-component-card="navbar"] a[href="/docs/components/navbar"]',
          )
          .click(),
      ])
      expect(response.ok()).toBe(true)
      expect(new URL(page.url()).pathname).toBe("/components")
      const status = page
        .getByRole("status")
        .filter({ hasText: "Loading page" })
      await page.clock.runFor(100)
      expect(await status.count()).toBe(0)
      await page.clock.runFor(250)
      await status.waitFor({ timeout: 2000 })
      await page.clock.resume()
      await route.continue()
      await page.waitForURL("**/docs/components/navbar")
      await waitForPreviewReady(page.locator('[data-demo="navbar-demo"]'))
      expect(await status.count()).toBe(0)
      session.assertZeroErrors("Documentation loading")
    } finally {
      await session.close()
    }
  })

  it("keeps the home heading readable and the simulator in view across the desktop breakpoint", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session
      await page.goto(baseUrl, { waitUntil: "networkidle" })
      const heading = page.getByRole("heading", { level: 1 })
      const preview = page.locator('[data-demo="landing-hero"]')
      await waitForPreviewReady(preview)
      await page.evaluate(() => document.fonts.ready)

      const height = 768
      for (const width of [390, 1023, 1024, 1440]) {
        await page.setViewportSize({ width, height })
        const lines = await heading.evaluate((el) =>
          Math.round(
            el.getBoundingClientRect().height /
              Number.parseFloat(getComputedStyle(el).lineHeight),
          ),
        )
        expect(lines, `heading lines at ${width}px`).toBeLessThanOrEqual(2)
        expect(
          await preview.evaluate((el) => el.getBoundingClientRect().top),
          `simulator top at ${width}px`,
        ).toBeLessThan(height / 2)
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width)
      }
      session.assertZeroErrors("Home layout")
    } finally {
      await session.close()
    }
  })

  it("keeps a modal draft through theme changes without offering a style switcher", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 1440, height: 900 },
    })
    try {
      const { page } = session
      await page.goto(`${baseUrl}/?theme=light`, { waitUntil: "networkidle" })
      await assertNovaPage(page)
      const preview = page.locator('[data-demo="landing-hero"]')
      await waitForPreviewReady(preview)
      const frame = preview.frameLocator("iframe")
      const initialUrl = await preview.locator("iframe").getAttribute("src")
      expect(initialUrl).toContain("/preview/landing-hero")
      expect(initialUrl).not.toContain("style=")
      expect(
        await frame
          .getByRole("radiogroup", { name: "Simulator Base UI style" })
          .count(),
      ).toBe(0)

      await preview.locator('[data-breakpoint-preset="lg"]').click()
      await frame.locator('[data-surface="dialog"]').click()
      const draft = frame.getByLabel("Display name")
      await draft.fill("A new name")
      await setColorTheme(page, "dark")
      expect(await draft.inputValue()).toBe("A new name")

      await preview.getByRole("button", { name: "Preview overrides" }).click()
      const overrides = page.locator('[data-slot="preview-overrides-popover"]')
      await overrides.waitFor()
      expect(await overrides.locator("[data-override-style]").count()).toBe(0)
      await overrides.locator('[data-override-theme="light"]').click()
      await overrides.locator('[data-override-dir="rtl"]').click()
      await page.keyboard.press("Escape")
      await frame.locator('html.light[dir="rtl"]').waitFor()
      expect(await draft.inputValue()).toBe("A new name")
      expect(await preview.locator("iframe").getAttribute("src")).toBe(
        initialUrl,
      )
      expect(
        await preview
          .getByRole("link", { name: "Open preview in new tab" })
          .getAttribute("href"),
      ).toContain("?theme=light&dir=rtl")
      expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(
        "dark",
      )
      await frame.getByRole("button", { name: "Cancel" }).click()

      await page.setViewportSize({ width: 390, height: 844 })
      await page.getByRole("button", { name: "Open navigation menu" }).click()
      await page.getByRole("navigation", { name: "Mobile" }).waitFor()
      await assertNovaPage(page)
      session.assertZeroErrors("Nova preview")
      assertNoForbiddenConsoleMessages(session.consoleWarnings, "Nova preview")
    } finally {
      await session.close()
    }
  })

  it("serves /, /components, /docs, /docs/guides/getting-started, /docs/components/menu-list, and /playgrounds with HTTP 200, zero console/React errors, and valid desktop/mobile geometry", async () => {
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
        "/docs/components/menu-list",
        "/playgrounds",
        "/playgrounds/faceted-filter",
      ]) {
        const res = await page.goto(`${baseUrl}${routePath}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status(), `GET ${routePath}`).toBe(200)
        await assertNovaPage(page)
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
            .getByRole("button", { name: "Clear Cache", exact: true })
            .evaluate((el) =>
              Number.parseFloat(getComputedStyle(el).borderTopLeftRadius),
            )
          expect(
            smRadius,
            "dev desktop /playgrounds/faceted-filter small button border-radius must stay > 0 under Nova",
          ).toBeGreaterThan(0)
        }
      }

      // 2. Real client-side navigation: /components -> /docs/components/menu-list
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
          '[data-component-card="menu-list"] a[href="/docs/components/menu-list"]',
        )
        .click()
      await page.waitForURL("**/docs/components/menu-list")
      await page.locator("#nd-page h1").waitFor({ state: "visible" })
      await expect
        .poll(
          async () => (await page.locator("#nd-page h1").textContent()) ?? "",
        )
        .toContain("Menu List")
      await assertDocsLayoutGeometry(page, {
        desktop: true,
        label: "dev desktop client-nav /docs/components/menu-list",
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
          label: `dev desktop /docs/components/menu-list (${variant})`,
        })
        await runAxeAudit(page, {
          label: `dev desktop /docs/components/menu-list (${variant})`,
        })
      }

      // 2c. Dark-mode axe-core audit on docs layout (sidebar + Shiki + badges)
      await setColorTheme(page, "dark")
      await runAxeAudit(page, {
        label: "dev desktop /docs/components/menu-list (dark)",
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
        `${baseUrl}/docs/components/menu-list`,
        { waitUntil: "networkidle" },
      )
      expect(mobileDocsRes?.status()).toBe(200)
      await assertDocsLayoutGeometry(page, {
        desktop: false,
        label: "dev mobile /docs/components/menu-list",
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

  it("serves /families/{forms,data-display,feedback,ai} and /components family banner client nav in react-router dev with zero console/axe errors", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 1280, height: 900 },
    })
    try {
      const { page } = session

      // 1. Remaining 4 /families/<slug> routes on desktop + mobile + light/dark axe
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
