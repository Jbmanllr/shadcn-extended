import { chromium, webkit, type Browser } from "playwright"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  checkStudioOverflow,
  checkStudioCascade,
  checkStudioClipboard,
  checkStudioPhone,
  checkStudioLayouts,
  checkStudioViewport,
  checkStudioEntry,
  checkStudioFormAction,
  checkStudioAlert,
  checkStudioDrilldown,
  checkStudioScroll,
  checkStudioForm,
  checkStudioSelect,
  checkStudioOpening,
  checkStudioPointer,
  checkStudioRange,
  checkStudioLocalRange,
  checkStudioCombobox,
  checkStudioSearch,
  checkStudioFacets,
  checkStudioWithdrawal,
  checkStudioCalendar,
  checkStudioSlots,
  checkStudioNavigation,
  checkStudioMenu,
  checkStudioMenuRoundTrip,
  checkStudioMenubar,
} from "./adaptive-studio"
import { overlayRecipes } from "./recipe-overlays"
import { actionRecipes } from "./recipe-actions"
import { choiceRecipes } from "./recipe-choices"
import { navigationRecipes } from "./recipe-navigation"
import { schedulingRecipes } from "./recipe-pickers"
import { recipeJourneys } from "./recipes"
import { FAMILY_ORDER, type FamilySlug } from "../../src/families/taxonomy"
import {
  getFamilySummary,
  UNIFIED_COUNTS,
} from "../../src/families/unified-catalog"
import { formatRegistryAddCommand } from "../../src/lib/cli-command"
import { resolveSiteConfigFromEnv } from "../../src/lib/site-config-core.mjs"
import {
  assertDocsLayoutGeometry,
  assertFamilyAnchorsPresent,
  assertFaviconServed,
  assertNavbarGeometry,
  assertNoHeavyLazyChunksLoaded,
  assertRootCssTokens,
  createMonitoredPage,
  getE2eBaseUrl,
  getModShortcutKey,
  measureClsDuringAction,
  runAxeAudit,
  setColorTheme,
  trackRequestedJsUrls,
  waitForFamilyPageReady,
  waitForPreviewReady,
} from "./e2e-helpers"

let browser: Browser
let baseUrl: string

beforeAll(async () => {
  baseUrl = getE2eBaseUrl()
  const engine = process.env.PLAYWRIGHT_BROWSER === "webkit" ? webkit : chromium
  browser = await engine.launch({ headless: true })
})

afterAll(async () => {
  await browser?.close()
})

recipeJourneys(() => browser)
overlayRecipes(() => browser)
schedulingRecipes(() => browser)
navigationRecipes(() => browser)
choiceRecipes(() => browser)
actionRecipes(() => browser)

describe("Live Cloudflare Workers Static Assets E2E (wrangler dev)", () => {
  it("Adaptive Studio keeps the example alive behind phone settings and code", async () => {
    await checkStudioPhone(browser, baseUrl)
  })

  it("Adaptive Studio reports both clipboard outcomes and exposes exact source", async () => {
    await checkStudioClipboard(browser, baseUrl)
  })

  it("Adaptive Studio distinguishes Hidden, inheritance and automatic adjustments", async () => {
    await checkStudioCascade(browser, baseUrl)
  })

  it("Adaptive Studio preserves layout selections in the copy and preview", async () => {
    await checkStudioLayouts(browser, baseUrl)
  })

  it("Adaptive Studio reports actual width, edges and deferred changes", async () => {
    await checkStudioViewport(browser, baseUrl)
  })

  it("Adaptive Studio opens a linked recipe, resets edits and explains stale links", async () => {
    await checkStudioEntry(browser, baseUrl)
  })

  it("Adaptive Studio keeps the opening policy through Select resizes", async () => {
    await checkStudioOpening(browser, baseUrl)
  })

  it("Adaptive Studio uses working pointer controls in both versions", async () => {
    await checkStudioPointer(browser, baseUrl)
  })

  it.each([false, true])(
    "Adaptive Studio keeps the partial time range and submits only the applied value (lg hidden %s)",
    async (hidden) => {
      await checkStudioRange(browser, baseUrl, hidden)
    },
  )

  it.each([
    [390, "independent"],
    [800, "independent"],
    [390, "hidden"],
    [390, "mixed"],
  ] as const)(
    "Adaptive Studio requires both time bounds at %i px (%s)",
    async (width, mode) => {
      await checkStudioLocalRange(browser, baseUrl, width, mode)
    },
  )

  it.each(["date-picker-staged", "date-time-picker"])(
    "Adaptive Studio names the calendar and keeps the selected value for %s",
    async (preset) => {
      await checkStudioCalendar(browser, baseUrl, preset)
    },
  )

  it.each(["time-picker", "date-time-picker"])(
    "Adaptive Studio offers matching half-hour slots for %s",
    async (preset) => {
      await checkStudioSlots(browser, baseUrl, preset)
    },
  )

  it.each(["breadcrumb-collapse", "action-bar-drawer"] as const)(
    "Adaptive Studio withdraws the Drawer before rendering the %s layout",
    async (preset) => {
      await checkStudioWithdrawal(browser, baseUrl, preset)
    },
  )

  it.each([
    ["command-palette", "prof", /profile/i],
    ["combobox-inline-popup", "Ast", /Astro/],
    ["faceted-filter-staged", "Back", /Backlog/],
  ] as const)(
    "Adaptive Studio carries the search through both swaps in %s",
    async (preset, query, result) => {
      await checkStudioSearch(browser, baseUrl, preset, query, result)
    },
  )

  it("Adaptive Studio swaps the status filter and preserves the selected facet", async () => {
    await checkStudioFacets(browser, baseUrl)
  })

  it("Adaptive Studio keeps the Combobox draft and closes on immediate choice", async () => {
    await checkStudioCombobox(browser, baseUrl)
  })

  it("Adaptive Studio staged and immediate Select in preview and copied TSX", async () => {
    await checkStudioSelect(browser, baseUrl)
  })

  it.each(["navigation-menu-overflow", "breadcrumb-overflow"])(
    "Adaptive Studio resizes %s independently and keeps the visit in preview and copy",
    async (preset) => {
      await checkStudioOverflow(browser, baseUrl, preset)
    },
  )

  it("Adaptive Studio preserves deliberate navigation and discards hover", async () => {
    await checkStudioNavigation(browser, baseUrl)
  })

  it("Adaptive Studio keeps the menu path through a swap and respects a canceled action", async () => {
    await checkStudioMenu(browser, baseUrl)
  })

  it.each(["menu-list-context", "menu-list-menubar"])(
    "Adaptive Studio preserves Export PDF across a %s round trip",
    async (preset) => {
      await checkStudioMenuRoundTrip(browser, baseUrl, preset)
    },
  )

  it("Adaptive Studio persistent Menubar keeps a live target through Dialog and Hidden", async () => {
    await checkStudioMenubar(browser, baseUrl)
  })

  it.each(["drawer-dialog", "drawer-sheet-dialog", "drawer-popover"])(
    "Adaptive Studio preserves Close and Save through %s in preview and copy",
    async (preset) => {
      await checkStudioFormAction(browser, baseUrl, preset)
    },
  )

  it.each([false, true])(
    "Adaptive Studio confirms Delete exactly once and preserves Cancel in preview and copy (swap %s)",
    async (swap) => {
      await checkStudioAlert(browser, baseUrl, swap)
    },
  )

  it("Adaptive Studio keeps the Drilldown back action through both swaps in preview and copy", async () => {
    await checkStudioDrilldown(browser, baseUrl)
  })

  it("Adaptive Studio scrolls the Navbar and updates all three reading indicators in preview and copy", async () => {
    await checkStudioScroll(browser, baseUrl)
  })

  it("Adaptive Studio project form submits the same edits after a resize", async () => {
    await checkStudioForm(browser, baseUrl)
  })

  it("Journey 1 (/): zero console/axe errors, live /preview/landing-hero Breakpoint & Input Capability adaptation, and 5-style switcher", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session
      const jsTracker = trackRequestedJsUrls(page)
      const response = await page.goto(`${baseUrl}/`, {
        waitUntil: "networkidle",
      })
      jsTracker.detach()
      expect(response?.status()).toBe(200)

      await assertNoHeavyLazyChunksLoaded(page, jsTracker.urls, "Landing (/)", {
        inspectBodies: true,
      })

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
              .getByRole("button", { name: "Edit profile" })
              .getAttribute("data-surface")) ?? "",
        )
        .toBe("drawer")
      await frame.getByRole("button", { name: "Edit profile" }).click()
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
              .getByRole("button", { name: "Edit profile" })
              .getAttribute("data-surface")) ?? "",
        )
        .toBe("sheet")
      await frame.getByRole("button", { name: "Edit profile" }).click()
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
              .getByRole("button", { name: "Edit profile" })
              .getAttribute("data-surface")) ?? "",
        )
        .toBe("dialog")
      await frame.getByRole("button", { name: "Edit profile" }).click()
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
        .toContain("Coarse Touch switched ByInput")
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
      await setColorTheme(page, "dark")
      await runAxeAudit(page, { label: "Landing (/) dark" })

      session.assertZeroErrors("Landing (/)")
    } finally {
      await session.close()
    }
  })

  it("Journey 2 (/components): 81-item unified catalog, Extended/Stock/All & family filtering, stock CLI/upstream links, lazy chunk isolation, ⌘K search, 5-style swap CLS = 0, bookmarks, and zero axe violations", async () => {
    const session = await createMonitoredPage(browser, { grantClipboard: true })
    try {
      const { page } = session
      const jsTracker = trackRequestedJsUrls(page)
      const response = await page.goto(`${baseUrl}/components`, {
        waitUntil: "networkidle",
      })
      jsTracker.detach()
      expect(response?.status()).toBe(200)

      await assertNoHeavyLazyChunksLoaded(
        page,
        jsTracker.urls,
        "Catalog (/components)",
        { inspectBodies: true },
      )

      // Default view shows all 81 items with menu-list visible
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(UNIFIED_COUNTS.total)
      await expect(
        page.locator('[data-component-card="menu-list"]').isVisible(),
      ).resolves.toBe(true)

      await runAxeAudit(page, {
        label: "Catalog (/components)",
      })

      // Source filtering: Extended (18) / Stock (63) / All (81)
      const sourceGroup = page.locator('[aria-label="Filter by source"]')
      await sourceGroup.getByRole("button", { name: /^Extended\b/ }).click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(UNIFIED_COUNTS.extended)

      await sourceGroup.getByRole("button", { name: /^Stock\b/ }).click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(UNIFIED_COUNTS.stock)

      await sourceGroup.getByRole("button", { name: /^All\b/ }).click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(UNIFIED_COUNTS.total)

      // Family filtering + direct showcase banner link to /families/<slug>
      const familyGroup = page.locator('[aria-label="Filter by family"]')
      await familyGroup
        .getByRole("button", { name: /^AI, Chat & Code\b/ })
        .click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(getFamilySummary("ai").total)
      const familyBanner = page.locator(
        '[data-slot="family-showcase-banner"][data-family="ai"]',
      )
      await familyBanner.waitFor({ state: "visible" })
      expect(await familyBanner.locator('a[href="/families/ai"]').count()).toBe(
        1,
      )

      await familyGroup.getByRole("button", { name: /^All\b/ }).click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(UNIFIED_COUNTS.total)

      // ⌘K opens site search with zero shortcut leak (tests both catalog quick-match and /api/search.json prose index)
      const shortcutKey = await getModShortcutKey(page)
      await page.keyboard.press(shortcutKey)
      const searchDialog = page.locator("[data-site-search-dialog]")
      await searchDialog.waitFor({ state: "visible" })
      const searchInput = searchDialog.getByRole("combobox")
      await expect.poll(async () => searchInput.inputValue()).toBe("")
      await searchInput.fill("floating toolbar")
      await expect
        .poll(async () => (await searchDialog.textContent()) ?? "")
        .toContain("Action Bar")

      // Query prose unique to @systheme/time/dst (not in 81-item component/family catalog) to verify /api/search.json
      await searchInput.fill("TimeClip")
      await expect
        .poll(async () => (await searchDialog.textContent()) ?? "", {
          timeout: 15_000,
        })
        .toContain("@systheme/time/dst")
      await expect
        .poll(async () => (await searchDialog.textContent()) ?? "")
        .toContain("Documentation")
      await page.keyboard.press("Escape")
      await searchDialog.waitFor({ state: "hidden" })

      // Live 5-style swap with CLS = 0 (counting click-driven input shifts outside
      // isolated live-font vignette preview stages + exact host-chrome & card rect stability) across all 81 items
      const readStableGeometry = () =>
        page.evaluate(() => {
          const snap = (selector: string) => {
            const rect = document
              .querySelector<HTMLElement>(selector)
              ?.getBoundingClientRect()
            return rect
              ? {
                  selector,
                  x: Math.round(rect.x),
                  y: Math.round(rect.y),
                  width: Math.round(rect.width),
                  height: Math.round(rect.height),
                }
              : null
          }
          return [
            snap('[data-slot="navbar-content"]'),
            snap('[data-docs-host-chrome="true"] [data-slot="toggle"]'),
            snap('[data-slot="catalog-status-readout"]'),
            snap('[data-component-card="menu-list"]'),
            snap(
              '[data-component-card="menu-list"] [data-slot="vignette-frame"]',
            ),
            snap('[data-component-card="badge"]'),
            snap('[data-component-card="navbar"]'),
          ]
        })
      const baselineGeometry = await readStableGeometry()
      expect(
        baselineGeometry.every((entry) => entry !== null),
        "all sampled catalog chrome & card elements must be mounted before style swap",
      ).toBe(true)
      const cls = await measureClsDuringAction(
        page,
        async () => {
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
                page.evaluate((target) => {
                  const activeStyle =
                    document.documentElement.getAttribute("data-style")
                  if (activeStyle !== target) {
                    return false
                  }
                  if (target === "nova") {
                    return true
                  }
                  const link = document.head.querySelector<HTMLLinkElement>(
                    `link[data-docs-style-sheet="${target}"]`,
                  )
                  return Boolean(
                    link &&
                    (link.getAttribute("data-loaded") === "true" ||
                      link.sheet !== null),
                  )
                }, styleName),
              )
              .toBe(true)

            const currentGeometry = await readStableGeometry()
            expect(
              currentGeometry,
              `catalog chrome & card rects must remain stationary after switching to ${styleName}`,
            ).toEqual(baselineGeometry)
          }
        },
        {
          includeRecentInput: true,
          ignoreSourcesInside:
            '[data-slot="vignette-frame"] > .docs-preview-surface',
        },
      )
      expect(cls).toBe(0)

      // PM-aware Copy CLI: Extended card matches exact formatRegistryAddCommand (full origin in URL mode, exact prefix in namespace mode)
      const siteConfig = resolveSiteConfigFromEnv(process.env)
      const expectedCliCommand = formatRegistryAddCommand(
        "menu-list",
        "npm",
        {},
        siteConfig,
      )
      await page.evaluate(() => {
        window.localStorage.setItem("systheme:pm", "npm")
      })
      const menuCard = page.locator('[data-component-card="menu-list"]')
      const copyBtn = menuCard.locator('[data-action="copy-cli"]')
      await copyBtn.click()
      await expect
        .poll(async () => copyBtn.getAttribute("data-copied"))
        .toBe("true")
      const copiedText = await page.evaluate(() =>
        navigator.clipboard.readText(),
      )
      expect(copiedText).toBe(expectedCliCommand)

      // Stock card CLI copy (`shadcn@latest add <slug>`) + upstream ui.shadcn.com link + family link
      const badgeCard = page.locator(
        '[data-component-card="badge"][data-source="stock"]',
      )
      const badgeDocsLink = badgeCard.locator('a[data-action="external-docs"]')
      expect(await badgeDocsLink.getAttribute("href")).toBe(
        "https://ui.shadcn.com/docs/components/base/badge",
      )
      expect(await badgeDocsLink.getAttribute("target")).toBe("_blank")
      expect(await badgeDocsLink.getAttribute("rel")).toContain("noopener")
      expect(
        await badgeCard
          .locator('a[href="/families/data-display#badge"]')
          .count(),
      ).toBe(1)

      const stockCopyBtn = badgeCard.locator('[data-action="copy-cli"]')
      await stockCopyBtn.click()
      await expect
        .poll(async () => stockCopyBtn.getAttribute("data-copied"))
        .toBe("true")
      const copiedStockCli = await page.evaluate(() =>
        navigator.clipboard.readText(),
      )
      expect(copiedStockCli).toBe("npx shadcn@latest add badge")

      // localStorage bookmarks persistence & filter
      const bookmarkBtn = menuCard.locator('[data-action="toggle-bookmark"]')
      await bookmarkBtn.click()
      await expect
        .poll(async () => bookmarkBtn.getAttribute("aria-pressed"))
        .toBe("true")
      const savedRaw = await page.evaluate(() =>
        window.localStorage.getItem("systheme:bookmarks"),
      )
      expect(savedRaw).toBe('["menu-list"]')

      await page.reload({ waitUntil: "networkidle" })
      const savedToggle = page.getByRole("button", { name: /Saved \(1\)/ })
      await savedToggle.click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(1)

      await setColorTheme(page, "dark")
      await runAxeAudit(page, { label: "Catalog (/components) dark" })

      // Confirm clicking a static-index documentation search result navigates to its docs URL
      await page.keyboard.press(shortcutKey)
      await searchDialog.waitFor({ state: "visible" })
      await searchInput.fill("TimeClip")
      const dstSearchResult = searchDialog
        .locator('[data-slot="command-panel-item"]')
        .filter({ hasText: /@systheme\/time\/dst|TimeClip/i })
        .first()
      await dstSearchResult.waitFor({ state: "visible", timeout: 15_000 })
      await dstSearchResult.click()
      await page.waitForURL("**/docs/packages/time/dst*")

      session.assertZeroErrors("Catalog (/components)")
    } finally {
      await session.close()
    }
  })

  it("Journey 3 (/docs/components/menu-list & staged draft): Breakpoint Drawer↔DropdownMenu, narrow-column scaling, postMessage overlay/draft preservation, Reset preview, and /preview/* HTTP headers", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session

      // Verify /preview/* security headers and CORS headers on /r/*.json, /docs/*.md, and /llms.txt directly from wrangler dev
      const previewRes = await page.request.get(
        `${baseUrl}/preview/menu-list-demo`,
      )
      expect(previewRes.status()).toBe(200)
      const previewHeaders = previewRes.headers()
      expect(previewHeaders["x-robots-tag"]).toBe("noindex, nofollow")
      expect(previewHeaders["x-frame-options"]).toBe("SAMEORIGIN")
      expect(previewHeaders["content-security-policy"]).toContain(
        "frame-ancestors 'self'",
      )

      const registryItemRes = await page.request.get(
        `${baseUrl}/r/menu-list.json`,
      )
      expect(registryItemRes.status()).toBe(200)
      expect(registryItemRes.headers()["access-control-allow-origin"]).toBe("*")
      expect(
        registryItemRes.headers()["access-control-allow-methods"],
      ).toContain("GET")
      expect(registryItemRes.headers()["content-type"]).toContain(
        "application/json",
      )

      const docMdRes = await page.request.get(
        `${baseUrl}/docs/components/menu-list.md`,
      )
      expect(docMdRes.status()).toBe(200)
      expect(docMdRes.headers()["access-control-allow-origin"]).toBe("*")
      expect(docMdRes.headers()["content-type"]).toContain("text/markdown")

      const llmsTxtRes = await page.request.get(`${baseUrl}/llms.txt`)
      expect(llmsTxtRes.status()).toBe(200)
      expect(llmsTxtRes.headers()["access-control-allow-origin"]).toBe("*")
      expect(llmsTxtRes.headers()["content-type"]).toContain("text/plain")

      const response = await page.goto(`${baseUrl}/docs/components/menu-list`, {
        waitUntil: "networkidle",
      })
      expect(response?.status()).toBe(200)

      const preview = page.locator(
        '[data-slot="component-preview"][data-demo="menu-list-demo"]',
      )
      await waitForPreviewReady(preview)

      await runAxeAudit(page, {
        label: "Docs (/docs/components/menu-list)",
      })

      // Dark-mode axe-core audit on docs layout (including live preview iframe) before switching back to light
      await setColorTheme(page, "dark")
      await runAxeAudit(page, {
        label: "Docs (/docs/components/menu-list) dark",
      })
      await setColorTheme(page, "light")

      const frame = page.frameLocator(
        '[data-slot="component-preview"][data-demo="menu-list-demo"] iframe',
      )

      // Breakpoint resize: base -> Drawer, lg -> Native Surface (DropdownMenu)
      await preview.locator('[data-breakpoint-preset="base"]').click()
      await frame.getByRole("button", { name: "Document actions" }).click()
      await frame
        .locator('[data-slot="drawer-popup"]')
        .waitFor({ state: "visible" })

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

      // Drawer stayed open across postMessage sync
      await frame
        .locator('[data-slot="drawer-popup"]')
        .waitFor({ state: "visible" })

      // Resize across lg (DropdownMenu)
      await preview.locator('[data-breakpoint-preset="lg"]').click()
      await frame
        .locator('[data-slot="dropdown-menu-content"]')
        .waitFor({ state: "visible" })
      await page.keyboard.press("Escape")
      await frame
        .locator('[data-slot="dropdown-menu-content"]')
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

      // Also verify Drilldown sub-view preservation across postMessage sync on /docs/components/drilldown at sm Sheet
      await page.setViewportSize({ width: 1440, height: 900 })
      const drilldownRes = await page.goto(
        `${baseUrl}/docs/components/drilldown`,
        { waitUntil: "networkidle" },
      )
      expect(drilldownRes?.status()).toBe(200)
      const drilldownPreview = page.locator(
        '[data-slot="component-preview"][data-demo="drilldown-demo"]',
      )
      await waitForPreviewReady(drilldownPreview)
      await drilldownPreview.evaluate((el) =>
        el.scrollIntoView({ block: "center", behavior: "instant" }),
      )
      await drilldownPreview.locator('[data-breakpoint-preset="sm"]').click()
      const drilldownFrame = page.frameLocator(
        '[data-slot="component-preview"][data-demo="drilldown-demo"] iframe',
      )

      const settingsTrigger = drilldownFrame.getByRole("button", {
        name: "Open settings",
      })
      await settingsTrigger.click()
      const drilldownSheet = drilldownFrame.locator(
        '[data-slot="sheet-content"]',
      )
      await drilldownSheet.waitFor({ state: "visible" })
      await drilldownSheet
        .getByRole("button", { name: "Notifications" })
        .click()
      await drilldownSheet
        .getByText("Push alerts")
        .waitFor({ state: "visible" })

      // Trigger postMessage style override while Drilldown Sheet is on a nested sub-view
      await drilldownPreview
        .locator('[data-slot="preview-overrides-trigger"]')
        .click()
      await page.locator('[data-override-style="maia"]').click()
      await page.keyboard.press("Escape")

      await expect
        .poll(async () =>
          drilldownFrame
            .locator(":root")
            .evaluate((el) => el.getAttribute("data-style")),
        )
        .toBe("maia")
      await drilldownSheet.waitFor({ state: "visible" })
      await drilldownSheet
        .getByText("Push alerts")
        .waitFor({ state: "visible" })

      // Back pops to root view; Close dismisses the Sheet cleanly
      await drilldownSheet.locator('[data-slot="drilldown-back"]').click()
      await drilldownSheet
        .getByRole("button", { name: "Notifications" })
        .waitFor({ state: "visible" })
      await drilldownSheet.locator('[data-slot="sheet-close"]').click()
      await drilldownSheet.waitFor({ state: "hidden" })

      session.assertZeroErrors(
        "Docs (/docs/components/menu-list & drilldown state)",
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

        if (routePath === "/playgrounds/time-pickers") {
          await page.getByTestId("adaptive-time-picker-trigger").click()
          const drawerPopup = page.locator(
            '[data-testid="adaptive-time-picker-drawer"]',
          )
          await drawerPopup.waitFor({ state: "visible" })
          const oskGroup = drawerPopup.getByRole("group", {
            name: "Adaptive Time Picker drawer OSK simulator",
          })
          await oskGroup
            .getByRole("button", { name: "320px", exact: true })
            .click()
          await expect
            .poll(async () =>
              drawerPopup.evaluate((el) => {
                const inner = el.querySelector<HTMLElement>(
                  '[data-slot="drawer-keyboard-shell-inner"]',
                )
                return {
                  inset: getComputedStyle(el)
                    .getPropertyValue("--drawer-keyboard-inset")
                    .trim(),
                  paddingBottom: inner
                    ? Number.parseFloat(getComputedStyle(inner).paddingBottom)
                    : 0,
                }
              }),
            )
            .toEqual({
              inset: "320px",
              paddingBottom: 320,
            })
          await page.evaluate(async () => {
            const finiteAnimations = document
              .getAnimations()
              .filter(
                (animation) =>
                  animation.effect?.getComputedTiming().iterations !==
                  Number.POSITIVE_INFINITY,
              )
            await Promise.race([
              Promise.allSettled(
                finiteAnimations.map((animation) => animation.finished),
              ),
              new Promise((resolve) => setTimeout(resolve, 1000)),
            ])
          })
          await runAxeAudit(page, {
            label: `${routePath} (open DrawerKeyboardShell OSK 320px)`,
          })
          await oskGroup
            .getByRole("button", { name: "0px", exact: true })
            .click()
          await drawerPopup.getByTestId("adaptive-time-picker-cancel").click()
          await drawerPopup.waitFor({ state: "hidden" })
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

      // ?style=lyra&theme=dark FOUC-free boot check with all /assets/*.js client bundles aborted
      // so ONLY the blocking synchronous inline <head> boot script can apply dark + style-lyra.
      const noJsContext = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      })
      try {
        const noJsPage = await noJsContext.newPage()
        await noJsPage.route("**/assets/*.js", (route) => route.abort())
        const noJsRes = await noJsPage.goto(
          `${baseUrl}/playgrounds/resolution-cascade?style=lyra&theme=dark`,
          { waitUntil: "domcontentloaded" },
        )
        expect(noJsRes?.status()).toBe(200)
        const noJsBootState = await noJsPage.evaluate(() => ({
          isDark: document.documentElement.classList.contains("dark"),
          isLyra: document.documentElement.classList.contains("style-lyra"),
          dataStyle: document.documentElement.getAttribute("data-style"),
          colorScheme: document.documentElement.style.colorScheme,
          radius: getComputedStyle(document.documentElement)
            .getPropertyValue("--radius")
            .trim(),
        }))
        expect(noJsBootState).toEqual({
          isDark: true,
          isLyra: true,
          dataStyle: "lyra",
          colorScheme: "dark",
          radius: "0rem",
        })
      } finally {
        await noJsContext.close()
      }

      // Full hydrated load & axe-core check for ?style=lyra&theme=dark
      const queryRes = await page.goto(
        `${baseUrl}/playgrounds/resolution-cascade?style=lyra&theme=dark`,
        { waitUntil: "networkidle" },
      )
      expect(queryRes?.status()).toBe(200)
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
      expect(await page.locator('[data-slot="command-panel"]').count()).toBe(1)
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

  it("Journey 6 (Geometry, CSS tokens, favicon, and client-side nav): enforces :root --spacing/--text-sm, ShowcaseShell Navbar geometry, and Docs 3-column layout at 1280x900, 1024x900, 854x900, and 390x844", async () => {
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

      // Client-side navigation /components -> /docs/components/menu-list
      await page
        .locator(
          '[data-component-card="menu-list"] a[href="/docs/components/menu-list"]',
        )
        .click()
      await page.waitForURL("**/docs/components/menu-list")
      await page.locator("#nd-page h1").waitFor({ state: "visible" })
      await assertDocsLayoutGeometry(page, {
        desktop: true,
        label: "wrangler desktop client-nav /docs/components/menu-list",
      })

      // Direct load on /docs/components/menu-list at 1280x900
      const docsDesktopRes = await page.goto(
        `${baseUrl}/docs/components/menu-list`,
        { waitUntil: "networkidle" },
      )
      expect(docsDesktopRes?.status()).toBe(200)
      await assertDocsLayoutGeometry(page, {
        desktop: true,
        label: "wrangler desktop direct /docs/components/menu-list",
      })

      // Intermediate tight-desktop (1024x900) and tablet (854x900) navbar checks
      await page.setViewportSize({ width: 1024, height: 900 })
      for (const routePath of ["/", "/components"]) {
        const res = await page.goto(`${baseUrl}${routePath}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status()).toBe(200)
        await assertNavbarGeometry(page, {
          desktop: true,
          label: `wrangler 1024px ${routePath}`,
        })
      }

      await page.setViewportSize({ width: 854, height: 900 })
      for (const routePath of ["/", "/components"]) {
        const res = await page.goto(`${baseUrl}${routePath}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status()).toBe(200)
        await assertNavbarGeometry(page, {
          desktop: false,
          label: `wrangler 854px ${routePath}`,
        })
      }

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

        if (routePath === "/") {
          await page
            .getByRole("button", { name: "Open navigation menu" })
            .click()
          const mobileNav = page.getByRole("navigation", { name: "Mobile" })
          await mobileNav.waitFor({ state: "visible" })
          await mobileNav
            .getByRole("link", { name: /Components/i })
            .waitFor({ state: "visible" })
          await page
            .getByRole("button", { name: "Close navigation menu" })
            .click()
          await mobileNav.waitFor({ state: "hidden" })
        }
      }

      const docsMobileRes = await page.goto(
        `${baseUrl}/docs/components/menu-list`,
        { waitUntil: "networkidle" },
      )
      expect(docsMobileRes?.status()).toBe(200)
      await assertDocsLayoutGeometry(page, {
        desktop: false,
        label: "wrangler mobile /docs/components/menu-list",
      })

      session.assertZeroErrors("Wrangler geometry & client-side navigation")
    } finally {
      await session.close()
    }
  })

  it("Journey 7 (/families index): all 9 family overview cards, lazy chunk isolation, desktop/mobile zero overflow, and light/dark axe audit", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 1280, height: 900 },
    })
    try {
      const { page } = session
      const jsTracker = trackRequestedJsUrls(page)
      const res = await page.goto(`${baseUrl}/families`, {
        waitUntil: "networkidle",
      })
      jsTracker.detach()
      expect(res?.status()).toBe(200)

      await assertNoHeavyLazyChunksLoaded(
        page,
        jsTracker.urls,
        "Families index (/families)",
        { inspectBodies: true },
      )

      for (const slug of FAMILY_ORDER) {
        const card = page.locator(`[data-family-overview-card="${slug}"]`)
        await card.waitFor({ state: "visible" })
        expect(await card.locator(`a[href="/families/${slug}"]`).count()).toBe(
          1,
        )
      }

      await assertNavbarGeometry(page, {
        desktop: true,
        label: "wrangler desktop /families",
      })
      await runAxeAudit(page, { label: "Families (/families) light" })

      await setColorTheme(page, "dark")
      await runAxeAudit(page, { label: "Families (/families) dark" })
      await setColorTheme(page, "light")

      await page.setViewportSize({ width: 390, height: 844 })
      await assertNavbarGeometry(page, {
        desktop: false,
        label: "wrangler mobile /families",
      })

      session.assertZeroErrors("Families index (/families)")
    } finally {
      await session.close()
    }
  })

  it("hydrates the New York pickers in Paris and moves focus in the stock calendar", async () => {
    const session = await createMonitoredPage(browser, {
      timezoneId: "Europe/Paris",
    })
    try {
      const { page } = session
      await page.goto(baseUrl + "/families/pickers#calendar", {
        waitUntil: "networkidle",
      })
      await waitForFamilyPageReady(page, "pickers")
      session.assertZeroErrors("Picker hydration")
      await page.locator('td[data-day="2026-05-14"] button').press("ArrowRight")
      await expect
        .poll(() =>
          page.locator('td[data-day="2026-05-15"] button:focus').count(),
        )
        .toBe(1)
      await page.keyboard.press("Enter")
      await page
        .locator('td[data-day="2026-05-15"][data-selected] button:focus')
        .waitFor()
    } finally {
      await session.close()
    }
  })

  it("names the date-time form popovers and restores 09:00 after clearing the offset schedule", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session
      page.setDefaultTimeout(5000)
      await page.goto(baseUrl + "/preview/date-time-picker-demo", {
        waitUntil: "networkidle",
        timeout: 25000,
      })
      for (const [action, title] of [
        ["Submit", "Publish window"],
        ["Submit Offset", "Offset schedule"],
      ] as const) {
        const form = page.locator("form").filter({
          has: page.getByRole("button", { name: action, exact: true }),
        })
        await form.locator('button[aria-haspopup="dialog"]').press("Enter")
        const dialog = page.getByRole("dialog")
        await dialog.waitFor()
        expect
          .soft(await page.getByRole("dialog", { name: title }).count())
          .toBe(1)
        if (action === "Submit Offset") {
          const clear = dialog.getByRole("button", { name: "Clear" })
          expect(await clear.isEnabled()).toBe(true)
          await clear.click()
          const readOffset = () =>
            form.evaluate((f) => {
              const owner = f as HTMLFormElement
              return [
                owner.checkValidity(),
                new FormData(owner).get("publishOffsetAt"),
              ]
            })
          await expect.poll(readOffset).toEqual([true, ""])
          await dialog.locator('td[data-day="2026-06-19"] button').click()
          await expect
            .poll(readOffset)
            .toEqual([true, "2026-06-19T09:00:00-04:00"])
        }
        await page.keyboard.press("Escape")
        await dialog.waitFor({ state: "hidden" })
      }
      session.assertZeroErrors()
    } finally {
      await session.close()
    }
  })

  it("Journey 8 (/families/{overlays,menus,navigation,layout,pickers}): anchors, desktop/mobile zero overflow, light/dark axe, live style switching, and Direction LTR/RTL toggle", async () => {
    const families: readonly FamilySlug[] = [
      "overlays",
      "menus",
      "navigation",
      "layout",
      "pickers",
    ]
    const session = await createMonitoredPage(browser, {
      viewport: { width: 1280, height: 900 },
    })
    try {
      const { page } = session

      for (const slug of families) {
        await page.setViewportSize({ width: 1280, height: 900 })
        const res = await page.goto(`${baseUrl}/families/${slug}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status(), `GET /families/${slug}`).toBe(200)
        await waitForFamilyPageReady(page, slug)

        const expectedSlugs = getFamilySummary(slug).items.map(
          (item) => item.name,
        )
        await assertFamilyAnchorsPresent(
          page,
          expectedSlugs,
          `wrangler /families/${slug}`,
        )

        await assertNavbarGeometry(page, {
          desktop: true,
          label: `wrangler desktop /families/${slug}`,
        })

        await runAxeAudit(page, { label: `wrangler /families/${slug} light` })

        await setColorTheme(page, "dark")
        await runAxeAudit(page, { label: `wrangler /families/${slug} dark` })
        await setColorTheme(page, "light")

        if (slug === "overlays") {
          for (const [styleName, expectedRadius] of [
            ["vega", "0.625rem"],
            ["maia", "0.625rem"],
            ["lyra", "0rem"],
            ["nova", "0.625rem"],
          ] as const) {
            await page.locator(`[data-style-option="${styleName}"]`).click()
            await expect
              .poll(async () =>
                page.evaluate(() => {
                  const surface = document.querySelector<HTMLElement>(
                    '[data-slot="family-card-canvas"]',
                  )
                  return {
                    style: document.documentElement.getAttribute("data-style"),
                    radius: surface
                      ? getComputedStyle(surface)
                          .getPropertyValue("--radius")
                          .trim()
                      : "",
                  }
                }),
              )
              .toEqual({ style: styleName, radius: expectedRadius })
          }
        }

        if (slug === "layout") {
          const dirCard = page.locator("#direction")
          const dirGroup = dirCard.locator('[aria-label="Reading direction"]')
          await dirGroup
            .getByRole("button", { name: "RTL", exact: true })
            .click()
          await expect
            .poll(async () =>
              dirCard
                .locator("[data-direction-surface]")
                .getAttribute("data-direction-surface"),
            )
            .toBe("rtl")
          await dirGroup
            .getByRole("button", { name: "LTR", exact: true })
            .click()
          await expect
            .poll(async () =>
              dirCard
                .locator("[data-direction-surface]")
                .getAttribute("data-direction-surface"),
            )
            .toBe("ltr")
        }

        await page.setViewportSize({ width: 390, height: 844 })
        await assertNavbarGeometry(page, {
          desktop: false,
          label: `wrangler mobile /families/${slug}`,
        })
      }

      session.assertZeroErrors("Families batch 1 (overlays..pickers)")
    } finally {
      await session.close()
    }
  })

  it("Journey 9 (/families/{forms,data-display,feedback,ai}): anchors, desktop/mobile zero overflow, light/dark axe (incl. CodeBlock & Badge contrast), and interactive Toast/Sonner/AI smokes", async () => {
    const families: readonly FamilySlug[] = [
      "forms",
      "data-display",
      "feedback",
      "ai",
    ]
    const session = await createMonitoredPage(browser, {
      viewport: { width: 1280, height: 900 },
    })
    try {
      const { page } = session

      for (const slug of families) {
        await page.setViewportSize({ width: 1280, height: 900 })
        const res = await page.goto(`${baseUrl}/families/${slug}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status(), `GET /families/${slug}`).toBe(200)
        await waitForFamilyPageReady(page, slug)

        const expectedSlugs = getFamilySummary(slug).items.map(
          (item) => item.name,
        )
        await assertFamilyAnchorsPresent(
          page,
          expectedSlugs,
          `wrangler /families/${slug}`,
        )

        await assertNavbarGeometry(page, {
          desktop: true,
          label: `wrangler desktop /families/${slug}`,
        })

        await runAxeAudit(page, { label: `wrangler /families/${slug} light` })

        await setColorTheme(page, "dark")
        await runAxeAudit(page, { label: `wrangler /families/${slug} dark` })
        await setColorTheme(page, "light")

        if (slug === "data-display") {
          const chartCard = page.locator("#chart")
          await expect
            .poll(async () =>
              chartCard.locator('[data-slot="chart"] svg').count(),
            )
            .toBeGreaterThan(0)
          await chartCard
            .locator('[aria-label="Chart interval"]')
            .getByRole("button", { name: "Quarterly", exact: true })
            .click()
          await expect
            .poll(async () => (await chartCard.textContent()) ?? "")
            .toContain("Q1")
        }

        if (slug === "feedback") {
          await page
            .locator("#toast")
            .getByRole("button", { name: "Default toast" })
            .click()
          await expect
            .poll(async () => (await page.locator("body").textContent()) ?? "")
            .toContain("Deployment queued")

          await page
            .locator("#sonner")
            .getByRole("button", { name: "Default Sonner" })
            .click()
          await expect
            .poll(async () => (await page.locator("body").textContent()) ?? "")
            .toContain("Audit scheduled")
        }

        if (slug === "ai") {
          // Verify Shiki syntax-highlighted spans render cleanly and support language switching
          const codeCard = page.locator("#code-block")
          expect(
            await codeCard
              .locator(
                '[data-slot="code-block-content"] code span[style*="--shiki-light"]',
              )
              .count(),
          ).toBeGreaterThan(0)
          await codeCard
            .locator('[aria-label="Code block language"]')
            .getByRole("button", { name: "Bash CLI", exact: true })
            .click()
          await expect
            .poll(async () => (await codeCard.textContent()) ?? "")
            .toContain("install-ai-primitives.sh")
          await expect
            .poll(async () =>
              codeCard
                .locator(
                  '[data-slot="code-block-content"] code span[style*="--shiki-light"]',
                )
                .count(),
            )
            .toBeGreaterThan(0)

          // Interactive Trace status toggle
          const traceCard = page.locator("#trace")
          await traceCard
            .locator('[aria-label="Trace line status"]')
            .getByRole("button", { name: "error", exact: true })
            .click()
          await expect
            .poll(async () => (await traceCard.textContent()) ?? "")
            .toContain("Failed registry invariant check")

          // Interactive Questionnaire step advance (assert visibility transition, not hidden/inert textContent)
          const questionnaireCard = page.locator("#questionnaire")
          const step1Title = questionnaireCard.getByText(
            "Which mobile surface should handle this overlay?",
          )
          const step2Title = questionnaireCard.getByText(
            "Which AI primitives should be scaffolded?",
          )
          await step1Title.waitFor({ state: "visible" })
          expect(await step2Title.isVisible()).toBe(false)
          await questionnaireCard.getByRole("button", { name: "Next" }).click()
          await step2Title.waitFor({ state: "visible" })
          await step1Title.waitFor({ state: "hidden" })

          // Interactive AI Elements suggestion chip appends user + simulated assistant message
          const chatWorkbench = page.locator('[data-ai-workbench="chat"]')
          await chatWorkbench
            .locator('[data-ai-element="suggestion"]')
            .getByRole("button", { name: /Audit dark-mode contrast/i })
            .click()
          await expect
            .poll(
              async () =>
                (await chatWorkbench
                  .locator('[data-ai-element="chat"]')
                  .textContent()) ?? "",
            )
            .toContain("Audit dark-mode Shiki token contrast in CodeBlock.")
        }

        await page.setViewportSize({ width: 390, height: 844 })
        await assertNavbarGeometry(page, {
          desktop: false,
          label: `wrangler mobile /families/${slug}`,
        })
      }

      session.assertZeroErrors("Families batch 2 (forms..ai)")
    } finally {
      await session.close()
    }
  })
})
