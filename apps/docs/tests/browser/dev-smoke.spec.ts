import { chromium, type Browser, type Route } from "playwright"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { REGISTRY_SOURCES } from "../../src/.generated/sources"
import { CATALOG_STATS } from "../../src/.generated/catalog"
import {
  assertDocsLayoutGeometry,
  assertFaviconServed,
  assertNavbarGeometry,
  assertNovaPage,
  assertRootCssTokens,
  createMonitoredPage,
  getE2eBaseUrl,
  runAxeAudit,
  setColorTheme,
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
        [source, "Copy @ui/shadcn-extended/by-input.tsx", "by-input"],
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
        .toBe(CATALOG_STATS.publicComponents)
      expect(
        await page.getByRole("group", { name: "Filter by source" }).count(),
      ).toBe(0)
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

      const sidebar = page.locator("#nd-sidebar")
      await sidebar.locator('a[href="/docs/components/menu-list"]').waitFor()
      expect(
        await page.getByRole("radiogroup", { name: "Sidebar layout" }).count(),
      ).toBe(0)
      expect(await page.locator("[data-sidebar-variant]").count()).toBe(0)
      await runAxeAudit(page, {
        label: "dev desktop /docs/components/menu-list",
      })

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

  it.each([1280, 390])(
    "starts with closed docs groups and shares the Fumadocs theme across routes at %ipx",
    async (width) => {
      const session = await createMonitoredPage(browser, {
        viewport: { width, height: 844 },
      })
      const { page } = session
      try {
        await page.goto(baseUrl + "/docs", { waitUntil: "networkidle" })
        const mobile = width < 768
        if (mobile)
          await page
            .getByRole("button", { name: "Toggle documentation navigation" })
            .click()
        const nav = page.locator(mobile ? "#nd-sidebar-mobile" : "#nd-sidebar")
        const adaptive = nav.locator('a[href="/playgrounds/adaptive"]')
        await adaptive.waitFor({ timeout: 4000 })
        expect(await adaptive.innerText()).toBe("Adaptive")
        expect(await nav.getByText("Families", { exact: true }).count()).toBe(0)
        expect(await nav.locator('a[href^="/recipes/"]:visible').count()).toBe(
          0,
        )
        expect(
          await nav.getByRole("link", { name: "Recipes" }).getAttribute("href"),
        ).toBe("/recipes")
        for (const name of ["Guides", "Packages", "Components"]) {
          expect(
            await nav
              .getByRole("button", { name, exact: true })
              .getAttribute("aria-expanded"),
          ).toBe("false")
        }
        await nav
          .getByRole("button", { name: "Components", exact: true })
          .click()
        const links = nav.locator('a[href^="/docs/components/"]:visible')
        await expect
          .poll(() => links.count())
          .toBe(CATALOG_STATS.publicComponents)
        expect(
          await links
            .first()
            .evaluate((link) =>
              parseFloat(getComputedStyle(link).paddingInlineStart),
            ),
        ).toBeGreaterThanOrEqual(12)
        await nav
          .getByRole("button", { name: "Components", exact: true })
          .click()
        await adaptive.click()
        await page.waitForURL("**/playgrounds/adaptive", { timeout: 5000 })
        const readTheme = () =>
          page.evaluate(() => {
            const body = getComputedStyle(document.body)
            const header = document.querySelector("header")
            if (!header) throw new Error("Missing site header")
            const bar = getComputedStyle(header)
            return {
              background: body.backgroundColor,
              text: body.color,
              font: body.fontFamily,
              height: bar.height,
              width: bar.width,
              color: bar.color,
            }
          })
        const backgrounds = new Set<string>()
        for (const theme of ["light", "dark"] as const) {
          await page.goto(baseUrl + "/docs", { waitUntil: "networkidle" })
          await setColorTheme(page, theme)
          const expected = await readTheme()
          backgrounds.add(expected.background)
          for (const path of [
            "/",
            "/components",
            "/recipes",
            "/playgrounds/adaptive",
          ]) {
            await page.goto(baseUrl + path, { waitUntil: "networkidle" })
            expect(await readTheme(), path).toEqual(expected)
            await assertNavbarGeometry(page, {
              desktop: !mobile,
              label: theme + " " + path,
            })
          }
        }
        expect(backgrounds.size).toBe(2)
        session.assertZeroErrors("site theme and collapsed docs navigation")
      } finally {
        await session.close()
      }
    },
  )
})
