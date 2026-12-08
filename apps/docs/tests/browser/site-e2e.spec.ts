import { chromium, type Browser } from "playwright"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  assertDocsLayoutGeometry,
  assertFaviconServed,
  assertNavbarGeometry,
  assertRootCssTokens,
  createMonitoredPage,
  getE2eBaseUrl,
  getModShortcutKey,
  measureClsDuringAction,
  runAxeAudit,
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

describe("Live Cloudflare Workers Static Assets E2E (wrangler dev)", () => {
  it("Journey 1 (/): zero console/axe errors, live /preview/landing-hero Breakpoint & Input Capability adaptation, and 5-style switcher", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session
      const response = await page.goto(`${baseUrl}/`, {
        waitUntil: "domcontentloaded",
      })
      expect(response?.status()).toBe(200)

      const preview = page.locator(
        '[data-slot="component-preview"][data-demo="landing-hero"]',
      )
      await waitForPreviewReady(preview)
      await runAxeAudit(page, { label: "Landing (/)" })

      const frame = page.frameLocator(
        '[data-slot="component-preview"][data-demo="landing-hero"] iframe',
      )

      // 1. base (375px) -> Drawer
      await preview.locator('[data-breakpoint-preset="base"]').click()
      await expect
        .poll(
          async () =>
            (await frame
              .locator('[data-slot="landing-hero-demo"]')
              .getAttribute("data-surface")) ?? "",
        )
        .toBe("drawer")
      await frame.getByRole("button", { name: /Open drawer/i }).click()
      await frame
        .locator('[data-slot="drawer-popup"]')
        .waitFor({ state: "visible" })
      await frame.getByRole("button", { name: "Cancel" }).click()
      await frame
        .locator('[data-slot="drawer-popup"]')
        .waitFor({ state: "hidden" })

      // 2. sm (640px) -> Sheet
      await preview.locator('[data-breakpoint-preset="sm"]').click()
      await expect
        .poll(
          async () =>
            (await frame
              .locator('[data-slot="landing-hero-demo"]')
              .getAttribute("data-surface")) ?? "",
        )
        .toBe("sheet")
      await frame.getByRole("button", { name: /Open sheet/i }).click()
      await frame
        .locator('[data-slot="sheet-content"]')
        .waitFor({ state: "visible" })
      await frame.getByRole("button", { name: "Cancel" }).click()
      await frame
        .locator('[data-slot="sheet-content"]')
        .waitFor({ state: "hidden" })

      // 3. lg (1024px) -> Native Surface (Dialog)
      await preview.locator('[data-breakpoint-preset="lg"]').click()
      await expect
        .poll(
          async () =>
            (await frame
              .locator('[data-slot="landing-hero-demo"]')
              .getAttribute("data-surface")) ?? "",
        )
        .toBe("dialog")
      await frame.getByRole("button", { name: /Open dialog/i }).click()
      await frame
        .locator('[data-slot="dialog-content"]')
        .waitFor({ state: "visible" })
      await frame.getByRole("button", { name: "Cancel" }).click()
      await frame
        .locator('[data-slot="dialog-content"]')
        .waitFor({ state: "hidden" })

      // 4. Input Capability adaptation (Coarse Touch vs Fine Pointer)
      await preview.locator('[data-input-option="coarse"]').click()
      await expect
        .poll(
          async () =>
            (await frame
              .locator('[data-slot="landing-hero-demo"]')
              .textContent()) ?? "",
        )
        .toContain("Coarse Touch · Popover")
      await frame
        .getByRole("button", { name: "Resolution Cascade details" })
        .click()
      await expect
        .poll(async () => (await frame.locator("body").textContent()) ?? "")
        .toContain("Coarse Touch promoted HybridTooltip")
      await frame
        .getByRole("button", { name: "Resolution Cascade details" })
        .click()

      await preview.locator('[data-input-option="fine"]').click()
      await expect
        .poll(
          async () =>
            (await frame
              .locator('[data-slot="landing-hero-demo"]')
              .textContent()) ?? "",
        )
        .toContain("Fine Pointer · Tooltip")

      // 5. 5-style switcher inside /preview/landing-hero
      const styleGroup = frame.getByRole("radiogroup", {
        name: "Simulator Base UI style",
      })
      for (const label of ["Vega", "Maia", "Lyra", "Mira", "Nova"]) {
        await styleGroup.getByRole("radio", { name: label }).click()
        await expect
          .poll(async () =>
            styleGroup
              .getByRole("radio", { name: label })
              .getAttribute("aria-checked"),
          )
          .toBe("true")
      }

      // Dark-mode axe-core check on landing page
      await page.locator('[data-theme-option="dark"]').click()
      await expect
        .poll(async () =>
          page.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          ),
        )
        .toBe(true)
      await runAxeAudit(page, { label: "Landing (/) dark" })

      session.assertZeroErrors("Landing (/)")
    } finally {
      await session.close()
    }
  })

  it("Journey 2 (/components): zero axe violations, ⌘K search (zero shortcut leak), 5-style swap CLS = 0, PM-aware Copy CLI, and localStorage bookmarks", async () => {
    const session = await createMonitoredPage(browser, { grantClipboard: true })
    try {
      const { page } = session
      const response = await page.goto(`${baseUrl}/components`, {
        waitUntil: "networkidle",
      })
      expect(response?.status()).toBe(200)

      await runAxeAudit(page, {
        label: "Catalog (/components)",
      })

      // Explicit landmark + heading-order check
      await runAxeAudit(page, {
        label: "Catalog (/components) landmarks & headings",
        includeRules: [
          "landmark-unique",
          "landmark-no-duplicate-banner",
          "heading-order",
        ],
      })

      // ⌘K opens site search with zero shortcut leak
      const shortcutKey = await getModShortcutKey(page)
      await page.keyboard.press(shortcutKey)
      const searchDialog = page.locator("[data-site-search-dialog]")
      await searchDialog.waitFor({ state: "visible" })
      const searchInput = searchDialog.getByRole("combobox")
      await expect.poll(async () => searchInput.inputValue()).toBe("")
      await searchInput.fill("dialog")
      await expect
        .poll(async () => (await searchDialog.textContent()) ?? "")
        .toContain("Responsive Dialog")
      await page.keyboard.press("Escape")
      await searchDialog.waitFor({ state: "hidden" })

      // Live 5-style swap with CLS = 0
      const cls = await measureClsDuringAction(page, async () => {
        for (const styleName of [
          "vega",
          "maia",
          "lyra",
          "mira",
          "nova",
        ] as const) {
          await page.locator(`[data-style-option="${styleName}"]`).click()
          await expect
            .poll(async () =>
              page.evaluate(() =>
                document.documentElement.getAttribute("data-style"),
              ),
            )
            .toBe(styleName)
        }
      })
      expect(cls).toBe(0)

      // PM-aware Copy CLI
      await page.evaluate(() => {
        window.localStorage.setItem("shadcn-extended:pm", "npm")
      })
      const dialogCard = page.locator(
        '[data-component-card="responsive-dialog"]',
      )
      const copyBtn = dialogCard.locator('[data-action="copy-cli"]')
      await copyBtn.click()
      await expect
        .poll(async () => copyBtn.getAttribute("data-copied"))
        .toBe("true")
      const copiedText = await page.evaluate(() =>
        navigator.clipboard.readText(),
      )
      expect(copiedText).toContain("npx shadcn@latest add")
      expect(copiedText).toContain("/r/responsive-dialog.json")

      // localStorage bookmarks persistence & filter
      const bookmarkBtn = dialogCard.locator('[data-action="toggle-bookmark"]')
      await bookmarkBtn.click()
      await expect
        .poll(async () => bookmarkBtn.getAttribute("aria-pressed"))
        .toBe("true")
      const savedRaw = await page.evaluate(() =>
        window.localStorage.getItem("shadcn-extended:bookmarks"),
      )
      expect(savedRaw).toBe('["responsive-dialog"]')

      await page.reload({ waitUntil: "networkidle" })
      const savedToggle = page.getByRole("button", { name: /Saved \(1\)/ })
      await savedToggle.click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(1)

      await page.locator('[data-theme-option="dark"]').click()
      await expect
        .poll(async () =>
          page.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          ),
        )
        .toBe(true)
      await runAxeAudit(page, { label: "Catalog (/components) dark" })

      session.assertZeroErrors("Catalog (/components)")
    } finally {
      await session.close()
    }
  })

  it("Journey 3 (/docs/components/responsive-dialog & staged draft): Breakpoint Drawer↔Sheet↔Dialog, narrow-column scaling, postMessage overlay/draft preservation, Reset preview, and /preview/* HTTP headers", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session

      // Verify /preview/* HTTP headers directly from wrangler dev
      const previewRes = await page.request.get(
        `${baseUrl}/preview/responsive-dialog-demo`,
      )
      expect(previewRes.status()).toBe(200)
      const previewHeaders = previewRes.headers()
      expect(previewHeaders["x-robots-tag"]).toBe("noindex, nofollow")
      expect(previewHeaders["x-frame-options"]).toBe("SAMEORIGIN")
      expect(previewHeaders["content-security-policy"]).toContain(
        "frame-ancestors 'self'",
      )

      const response = await page.goto(
        `${baseUrl}/docs/components/responsive-dialog`,
        { waitUntil: "networkidle" },
      )
      expect(response?.status()).toBe(200)
      await runAxeAudit(page, {
        label: "Docs (/docs/components/responsive-dialog)",
      })

      // Dark-mode axe-core audit on docs layout before switching back to light
      await page.locator('[data-theme-option="dark"]').click()
      await expect
        .poll(async () =>
          page.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          ),
        )
        .toBe(true)
      await runAxeAudit(page, {
        label: "Docs (/docs/components/responsive-dialog) dark",
      })
      await page.locator('[data-theme-option="light"]').click()
      await expect
        .poll(async () =>
          page.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          ),
        )
        .toBe(false)

      const preview = page.locator(
        '[data-slot="component-preview"][data-demo="responsive-dialog-demo"]',
      )
      await waitForPreviewReady(preview)
      const frame = page.frameLocator(
        '[data-slot="component-preview"][data-demo="responsive-dialog-demo"] iframe',
      )

      // Breakpoint resize: base -> Drawer, sm -> Sheet, lg -> Native Surface
      await preview.locator('[data-breakpoint-preset="base"]').click()
      await frame.getByRole("button", { name: "Edit Profile" }).click()
      await frame
        .locator('[data-slot="drawer-popup"]')
        .waitFor({ state: "visible" })

      // Mutate input inside open Drawer and send postMessage style + dir sync
      const nameInput = frame.getByLabel("Display name")
      await nameInput.fill("Ada Lovelace")

      await preview.locator('[data-slot="preview-overrides-trigger"]').click()
      await page.locator('[data-override-style="lyra"]').click()
      await page.locator('[data-override-dir="rtl"]').click()
      await page.keyboard.press("Escape")

      await expect
        .poll(async () =>
          frame.locator(":root").evaluate((el) => ({
            style: el.getAttribute("data-style"),
            dir: el.getAttribute("dir"),
          })),
        )
        .toEqual({ style: "lyra", dir: "rtl" })

      // Drawer stayed open & edited value survived postMessage sync
      await frame
        .locator('[data-slot="drawer-popup"]')
        .waitFor({ state: "visible" })
      expect(await nameInput.inputValue()).toBe("Ada Lovelace")

      // Resize across sm (Sheet) and lg (Dialog)
      await preview.locator('[data-breakpoint-preset="sm"]').click()
      await frame
        .locator('[data-slot="sheet-content"]')
        .waitFor({ state: "visible" })
      await preview.locator('[data-breakpoint-preset="lg"]').click()
      await frame
        .locator('[data-slot="dialog-content"]')
        .waitFor({ state: "visible" })
      await frame.getByRole("button", { name: "Cancel" }).click()
      await frame
        .locator('[data-slot="dialog-content"]')
        .waitFor({ state: "hidden" })

      // Reset preview restores defaults cleanly
      await preview.locator('[data-slot="reset-preview-button"]').click()
      await expect
        .poll(async () =>
          preview
            .locator('[data-slot="preview-overrides-trigger"]')
            .getAttribute("data-active-override"),
        )
        .toBe("false")
      await expect
        .poll(async () =>
          frame.locator(":root").evaluate((el) => ({
            style: el.getAttribute("data-style"),
            dir: el.getAttribute("dir"),
          })),
        )
        .toEqual({ style: "nova", dir: "ltr" })
      await frame.getByRole("button", { name: "Edit Profile" }).click()
      expect(await frame.getByLabel("Display name").inputValue()).toBe(
        "Jean-Baptiste",
      )
      await frame.getByRole("button", { name: "Cancel" }).click()

      // Narrow-column scaling preserves media query (lg) with zero horizontal overflow
      await page.setViewportSize({ width: 420, height: 900 })
      await preview.locator('[data-breakpoint-preset="lg"]').click()
      await preview.locator('[data-slot="preview-zoom-badge"]').waitFor({
        state: "visible",
      })
      await expect
        .poll(
          async () =>
            (await preview
              .locator('[data-slot="preview-telemetry"]')
              .textContent()) ?? "",
        )
        .toContain("lg")
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      )
      expect(overflow).toBeLessThanOrEqual(0)

      // Also verify Staged Draft preservation across postMessage sync on /docs/components/responsive-select
      await page.setViewportSize({ width: 1440, height: 900 })
      const selectRes = await page.goto(
        `${baseUrl}/docs/components/responsive-select`,
        { waitUntil: "networkidle" },
      )
      expect(selectRes?.status()).toBe(200)
      const selectPreview = page.locator(
        '[data-slot="component-preview"][data-demo="responsive-select-demo"]',
      )
      await waitForPreviewReady(selectPreview)
      await selectPreview.locator('[data-breakpoint-preset="lg"]').click()
      const selectFrame = page.frameLocator(
        '[data-slot="component-preview"][data-demo="responsive-select-demo"] iframe',
      )

      await selectFrame.getByLabel("Read replica regions").click()
      const stagedPopup = selectFrame.locator('[data-slot="select-content"]')
      await stagedPopup.waitFor({ state: "visible" })
      // Toggle an unselected option to create an uncommitted Staged Draft
      await selectFrame
        .getByRole("option", { name: /EU West \(Dublin\)/i })
        .click()
      const draftChecked = await selectFrame
        .getByRole("option", { name: /EU West \(Dublin\)/i })
        .getAttribute("aria-selected")
      expect(draftChecked).toBe("true")

      // Trigger postMessage style override while Staged Draft overlay is open
      await selectPreview
        .locator('[data-slot="preview-overrides-trigger"]')
        .click()
      await page.locator('[data-override-style="maia"]').click()
      await page.keyboard.press("Escape")

      await expect
        .poll(async () =>
          selectFrame
            .locator(":root")
            .evaluate((el) => el.getAttribute("data-style")),
        )
        .toBe("maia")
      await stagedPopup.waitFor({ state: "visible" })
      expect(
        await selectFrame
          .getByRole("option", { name: /EU West \(Dublin\)/i })
          .getAttribute("aria-selected"),
      ).toBe("true")

      session.assertZeroErrors(
        "Docs (/docs/components/responsive-dialog & staged draft)",
      )
    } finally {
      await session.close()
    }
  })

  it("Journey 4 (/playgrounds & all 4 /playgrounds/*): zero console/axe errors, live :root style switching, and FOUC-free query boot", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session

      for (const routePath of [
        "/playgrounds",
        "/playgrounds/navbar",
        "/playgrounds/time-pickers",
        "/playgrounds/faceted-filter",
        "/playgrounds/resolution-cascade",
      ]) {
        const res = await page.goto(`${baseUrl}${routePath}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status()).toBe(200)
        await runAxeAudit(page, { label: routePath })

        const readSmallButtonRadius = async (): Promise<number> =>
          page
            .locator('[data-slot="button"].cn-button-size-sm')
            .first()
            .evaluate((el) =>
              Number.parseFloat(getComputedStyle(el).borderTopLeftRadius),
            )

        if (routePath !== "/playgrounds") {
          expect(
            await readSmallButtonRadius(),
            `${routePath} small button radius under Nova must be > 0`,
          ).toBeGreaterThan(0)
        }

        if (routePath === "/playgrounds/faceted-filter") {
          await page.locator('[data-style-option="vega"]').click()
          await expect
            .poll(async () =>
              page.evaluate(() =>
                document.documentElement.getAttribute("data-style"),
              ),
            )
            .toBe("vega")
          expect(
            await readSmallButtonRadius(),
            `${routePath} small button radius under Vega must be > 0`,
          ).toBeGreaterThan(0)
        }

        // Verify live :root style switching
        await page.locator('[data-style-option="lyra"]').click()
        await expect
          .poll(async () =>
            page.evaluate(() => ({
              scope: document.documentElement.getAttribute("data-docs-scope"),
              style: document.documentElement.getAttribute("data-style"),
              hasClass:
                document.documentElement.classList.contains("style-lyra"),
              radius: getComputedStyle(document.documentElement)
                .getPropertyValue("--radius")
                .trim(),
            })),
          )
          .toEqual({
            scope: "root",
            style: "lyra",
            hasClass: true,
            radius: "0rem",
          })

        if (routePath !== "/playgrounds") {
          await expect.poll(readSmallButtonRadius).toBe(0)
        }

        // Reset back to nova for clean next check
        await page.locator('[data-style-option="nova"]').click()
        await expect
          .poll(async () =>
            page.evaluate(() =>
              document.documentElement.getAttribute("data-style"),
            ),
          )
          .toBe("nova")

        if (routePath !== "/playgrounds") {
          await expect.poll(readSmallButtonRadius).toBeGreaterThan(0)
        }
      }

      // ?style=lyra&theme=dark FOUC-free boot check
      const queryRes = await page.goto(
        `${baseUrl}/playgrounds/resolution-cascade?style=lyra&theme=dark`,
        { waitUntil: "domcontentloaded" },
      )
      expect(queryRes?.status()).toBe(200)
      const bootState = await page.evaluate(() => ({
        isDark: document.documentElement.classList.contains("dark"),
        isLyra: document.documentElement.classList.contains("style-lyra"),
        dataStyle: document.documentElement.getAttribute("data-style"),
        colorScheme: document.documentElement.style.colorScheme,
        radius: getComputedStyle(document.documentElement)
          .getPropertyValue("--radius")
          .trim(),
      }))
      expect(bootState).toEqual({
        isDark: true,
        isLyra: true,
        dataStyle: "lyra",
        colorScheme: "dark",
        radius: "0rem",
      })
      await page.waitForLoadState("networkidle")
      await runAxeAudit(page, {
        label: "Playgrounds (/playgrounds/resolution-cascade lyra dark)",
      })

      session.assertZeroErrors("Playgrounds")
    } finally {
      await session.close()
    }
  })

  it("Journey 5 (Error paths): /r/nonexistent.json -> HTTP 404 (not 200 HTML); /docs/does-not-exist -> HTTP 404 serving 404.html with zero hydration errors and working ⌘K search", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session

      // Missing registry item must return HTTP 404 (never 200 OK HTML)
      const missingJsonRes = await page.request.get(
        `${baseUrl}/r/nonexistent.json`,
      )
      expect(missingJsonRes.status()).toBe(404)

      // Unknown docs route must return HTTP 404 serving /404.html with zero React #418 hydration errors
      const missingDocRes = await page.goto(`${baseUrl}/docs/does-not-exist`, {
        waitUntil: "networkidle",
      })
      expect(missingDocRes?.status()).toBe(404)

      const isStatic404 = await page.evaluate(() =>
        document.documentElement.hasAttribute("data-static-404"),
      )
      expect(isStatic404).toBe(true)
      await expect
        .poll(async () => (await page.locator("h1").textContent()) ?? "")
        .toContain("Page not found")

      await runAxeAudit(page, { label: "Static 404 (/docs/does-not-exist)" })

      // ⌘K site search works on static 404 page
      const shortcutKey = await getModShortcutKey(page)
      await page.keyboard.press(shortcutKey)
      const searchDialog = page.locator("[data-site-search-dialog]")
      await searchDialog.waitFor({ state: "visible" })
      await searchDialog.getByRole("combobox").fill("navbar")
      await expect
        .poll(async () => (await searchDialog.textContent()) ?? "")
        .toContain("Navbar")
      await page.keyboard.press("Escape")
      await searchDialog.waitFor({ state: "hidden" })

      expect(session.pageErrors).toEqual([])
      expect(session.serverErrors).toEqual([])
      const unexpectedConsoleErrors = session.consoleErrors.filter(
        (msg) => !msg.includes("status of 404"),
      )
      expect(unexpectedConsoleErrors).toEqual([])
    } finally {
      await session.close()
    }
  })

  it("Journey 6 (Geometry, CSS tokens, favicon, and client-side nav): enforces :root --spacing/--text-sm, ShowcaseShell Navbar geometry, and Docs 3-column layout at 1280x900 and 390x844", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 1280, height: 900 },
    })
    try {
      const { page } = session

      for (const routePath of ["/", "/components"]) {
        const res = await page.goto(`${baseUrl}${routePath}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status()).toBe(200)
        await assertRootCssTokens(page, `wrangler desktop ${routePath}`)
        await assertFaviconServed(page, baseUrl)
        await assertNavbarGeometry(page, {
          desktop: true,
          label: `wrangler desktop ${routePath}`,
        })
      }

      // Client-side navigation /components -> /docs/components/responsive-dialog
      await page
        .locator(
          '[data-component-card="responsive-dialog"] a[href="/docs/components/responsive-dialog"]',
        )
        .click()
      await page.waitForURL("**/docs/components/responsive-dialog")
      await page.locator("#nd-page h1").waitFor({ state: "visible" })
      await assertDocsLayoutGeometry(page, {
        desktop: true,
        label: "wrangler desktop client-nav /docs/components/responsive-dialog",
      })

      // Direct load on /docs/components/responsive-dialog at 1280x900
      const docsDesktopRes = await page.goto(
        `${baseUrl}/docs/components/responsive-dialog`,
        { waitUntil: "networkidle" },
      )
      expect(docsDesktopRes?.status()).toBe(200)
      await assertDocsLayoutGeometry(page, {
        desktop: true,
        label: "wrangler desktop direct /docs/components/responsive-dialog",
      })

      // Mobile 390x844 checks
      await page.setViewportSize({ width: 390, height: 844 })
      for (const routePath of ["/", "/components", "/playgrounds"]) {
        const res = await page.goto(`${baseUrl}${routePath}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status()).toBe(200)
        await assertNavbarGeometry(page, {
          desktop: false,
          label: `wrangler mobile ${routePath}`,
        })
      }

      const docsMobileRes = await page.goto(
        `${baseUrl}/docs/components/responsive-dialog`,
        { waitUntil: "networkidle" },
      )
      expect(docsMobileRes?.status()).toBe(200)
      await assertDocsLayoutGeometry(page, {
        desktop: false,
        label: "wrangler mobile /docs/components/responsive-dialog",
      })

      session.assertZeroErrors("Wrangler geometry & client-side navigation")
    } finally {
      await session.close()
    }
  })
})
