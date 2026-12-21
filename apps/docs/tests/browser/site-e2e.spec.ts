import { chromium, webkit, type Browser, type Page } from "playwright"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { studioFormsOverlays } from "./studio/forms-overlays"
import { studioMenusPickers } from "./studio/menus-pickers"
import { studioControlJourneys } from "./studio/studio-controls"
import { studioDrawerJourney } from "./studio/studio-recipes"
import { studioSurfaceJourneys } from "./studio/studio-surfaces"
import { studioViewportCascade } from "./studio/viewport-cascade"
import { overlayRecipes } from "./recipes/recipe-overlays"
import { actionRecipes } from "./recipes/recipe-actions"
import { choiceRecipes } from "./recipes/recipe-choices"
import { navigationRecipes } from "./recipes/recipe-navigation"
import { schedulingRecipes } from "./recipes/recipe-pickers"
import { recipeJourneys } from "./recipes/recipes"
import { CATALOG_STATS, CATALOG_COMPONENTS } from "../../src/.generated/catalog"
import { formatRegistryAddCommand } from "../../src/lib/cli-command"
import { resolveSiteConfigFromEnv } from "../../src/lib/site-config-core.mjs"
import {
  assertDocsLayoutGeometry,
  assertFaviconServed,
  assertNavbarGeometry,
  assertNovaPage,
  assertNoHeavyLazyChunksLoaded,
  assertRootCssTokens,
  createMonitoredPage,
  getE2eBaseUrl,
  getModShortcutKey,
  measureClsDuringAction,
  NOVA_RADIUS,
  runAxeAudit,
  setColorTheme,
  trackRequestedJsUrls,
  waitForFiniteAnimations,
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
  studioViewportCascade(() => browser)
  studioDrawerJourney(() => browser)
  studioFormsOverlays(() => browser)
  studioControlJourneys(() => browser)
  studioSurfaceJourneys(() => browser)
  studioMenusPickers(() => browser)

  it("counts Navbar and inset layout changes independently from scroll in the workbench and scenarios", async ({
    onTestFinished,
  }) => {
    const session = await createMonitoredPage(browser)
    onTestFinished(session.close)
    const { page } = session
    await page.goto(baseUrl + "/playgrounds/navbar", {
      waitUntil: "networkidle",
    })
    const navbar = page.getByTestId("playground-navbar-render-count")
    const inset = page.getByTestId("playground-inset-render-count")
    const reset = page.getByRole("button", { name: "Reset Counts" })
    const expectLayout = async () => {
      await expect
        .poll(async () => Number(await navbar.innerText()))
        .toBeGreaterThan(0)
      await expect
        .poll(async () => Number(await inset.innerText()))
        .toBeGreaterThan(0)
    }
    await expectLayout()
    await reset.click()
    await page
      .locator('[aria-label="Edge Direction"]')
      .getByText("bottom", { exact: true })
      .click()
    await expectLayout()
    await reset.click()
    await page.getByRole("button", { name: "14 Scenarios" }).click()
    await expectLayout()
    await reset.click()
    await page.evaluate(() => window.scrollTo(0, 600))
    const scrolled = page
      .getByTestId("playground-inspector")
      .locator("dt", { hasText: "scrolled" })
      .locator("+ dd")
    await expect.poll(() => scrolled.textContent()).toBe("true")
    await expect
      .poll(async () => Number(await navbar.innerText()))
      .toBeGreaterThan(0)
    expect(await inset.innerText()).toBe("0")
    session.assertZeroErrors()
  })

  it("announces the Dialog probe's own Native Surface after choosing Popover", async ({
    onTestFinished,
  }) => {
    const session = await createMonitoredPage(browser)
    onTestFinished(session.close)
    const { page } = session
    await page.goto(baseUrl + "/playgrounds/resolution-cascade", {
      waitUntil: "networkidle",
    })
    await page
      .locator('[aria-label="Native Surface target"]')
      .getByText("Popover")
      .click()
    await expect
      .poll(() => page.getByTestId("cascade-live-surface").textContent())
      .toContain("Native Surface (popover)")
    await page.getByRole("button", { name: "Open Dialog Probe" }).click()
    const dialog = page.getByRole("dialog", { name: "Inherited Dialog Probe" })
    await dialog.waitFor()
    const description = await dialog.getAttribute("aria-describedby")
    expect(description).toBeTruthy()
    expect(await page.locator(`[id="${description}"]`).innerText()).toContain(
      "Resolved to Native Surface (dialog)",
    )
    session.assertZeroErrors()
  })

  it("copies separate components.json and .mcp.json entries from the handoff menu", async ({
    onTestFinished,
  }) => {
    const session = await createMonitoredPage(browser, { grantClipboard: true })
    onTestFinished(session.close)
    const { page } = session
    await page.goto(baseUrl + "/docs/components/alert-drawer", {
      waitUntil: "networkidle",
    })
    await page.getByRole("button", { name: "Open AI handoff options" }).click()
    await page.getByRole("button", { name: "MCP & llms.txt" }).click()
    const dialog = page.getByRole("dialog", {
      name: "MCP & llms.txt Endpoints",
    })
    const origin = resolveSiteConfigFromEnv(process.env).registryOrigin
    for (const [slot, label, expected] of [
      [
        "registry",
        "components.json",
        { registries: { "@shadcn-extended": origin + "/r/{name}.json" } },
      ],
      [
        "mcp",
        ".mcp.json",
        {
          mcpServers: {
            shadcn: { command: "npx", args: ["shadcn@latest", "mcp"] },
          },
        },
      ],
    ] as const) {
      expect(await dialog.innerText()).toContain(label)
      await dialog.locator(`[data-slot="ai-handoff-copy-${slot}"]`).click()
      await expect
        .poll(async () =>
          JSON.parse(await page.evaluate(() => navigator.clipboard.readText())),
        )
        .toEqual(expected)
    }
    session.assertZeroErrors()
  })

  it("reserves editable shortcuts and keeps local component matches when the search index fails", async ({
    onTestFinished,
  }) => {
    const session = await createMonitoredPage(browser)
    onTestFinished(session.close)
    const { page } = session
    await page.route("**/api/search.json*", (route) => route.abort())
    await page.goto(baseUrl + "/components", { waitUntil: "networkidle" })
    const key = await getModShortcutKey(page)
    const dialog = page.locator("[data-site-search-dialog]")
    await page.evaluate(() => {
      const editor = document.createElement("div")
      editor.contentEditable = "true"
      document.body.append(editor)
      editor.focus()
    })
    await page.keyboard.press(key)
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    )
    expect(await dialog.isVisible()).toBe(false)
    await page
      .locator('[data-slot="site-search-trigger"]:visible')
      .first()
      .focus()
    await page.keyboard.press(key)
    await dialog.waitFor()
    expect(await dialog.count()).toBe(1)
    await dialog.getByRole("combobox").fill("navbar")
    await dialog
      .getByText(/Full-text docs search index failed to load/)
      .waitFor()
    await dialog.getByText("Navbar", { exact: true }).first().waitFor()
    expect(
      session.consoleErrors.filter(
        (error) => !error.includes("net::ERR_FAILED"),
      ),
    ).toEqual([])
    expect(session.pageErrors).toEqual([])
    expect(session.serverErrors).toEqual([])
  })

  it.each([
    ["MacIntel", "⌘K"],
    ["Win32", "Ctrl K"],
  ])("hydrates both static 404 shortcuts for %s", async (platform, label) => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session
      await page.addInitScript((platform) => {
        Object.defineProperty(navigator, "platform", { value: platform })
        Object.defineProperty(navigator, "userAgentData", { value: undefined })
      }, platform)
      const response = await page.goto(baseUrl + "/docs/does-not-exist", {
        waitUntil: "networkidle",
      })
      expect(response?.status()).toBe(404)
      await expect
        .poll(() => page.locator("main kbd").allTextContents())
        .toEqual([label, label])
      await page.getByRole("button", { name: /Search site/ }).click()
      await page.locator("[data-site-search-dialog]").waitFor()
      expect(session.pageErrors).toEqual([])
      expect(
        session.consoleErrors.filter(
          (error) => !error.includes("status of 404"),
        ),
      ).toEqual([])
    } finally {
      await session.close()
    }
  })

  it("recovers a ready iframe before host hydration and after reload, ignoring sibling messages", async ({
    onTestFinished,
  }) => {
    const session = await createMonitoredPage(browser)
    onTestFinished(session.close)
    const { page } = session
    await page.addInitScript(() => {
      window.addEventListener("message", (event) => {
        if (
          event.source === window.parent &&
          event.data?.type === "shadcn-extended:preview-sync" &&
          event.data.ping
        )
          document.documentElement.dataset.receivedPing = "true"
        if (
          event.source !== window.parent &&
          event.data?.type === "shadcn-extended:preview-sync" &&
          event.origin === location.origin
        )
          document.documentElement.dataset.receivedSibling = "true"
        if (
          window === window.parent &&
          event.data?.type === "shadcn-extended:preview-state"
        )
          document.documentElement.dataset.receivedState = "true"
      })
    })
    // An eager iframe can hydrate before the host attaches its message listener.
    let releaseHost: (() => void) | undefined
    const host = new Promise<void>((resolve) => {
      releaseHost = resolve
    })
    await page.route("**/*.js", async (route) => {
      if (route.request().frame() === page.mainFrame()) await host
      await route.continue()
    })
    try {
      await page.goto(baseUrl, { waitUntil: "commit" })
      await page
        .locator("html[data-received-state]")
        .waitFor({ state: "attached", timeout: 10000 })
    } finally {
      releaseHost?.()
    }
    const preview = page.locator('[data-demo="landing-hero"]')
    await waitForPreviewReady(preview)
    const frame = preview.frameLocator("iframe")
    const root = frame.locator("html[data-received-ping]")
    await root.waitFor({ state: "attached" })
    await preview.locator('[data-slot="preview-overrides-trigger"]').click()
    await page.locator('[data-override-dir="rtl"]').click()
    await page.keyboard.press("Escape")
    await expect.poll(() => root.getAttribute("dir")).toBe("rtl")
    const reloaded = page.waitForEvent("framenavigated", (f) =>
      f.url().includes("/preview/landing-hero"),
    )
    await preview
      .locator("iframe")
      .evaluate((iframe: HTMLIFrameElement) =>
        iframe.contentWindow?.location.reload(),
      )
    await reloaded
    await expect.poll(() => root.getAttribute("dir")).toBe("rtl")

    // Use a real same-origin sibling. Its message precedes the parent's input
    // change, which proves that the new frame is processing sync events.
    await preview
      .locator("iframe")
      .evaluate(async (iframe: HTMLIFrameElement) => {
        const sibling = document.createElement("iframe")
        sibling.hidden = true
        sibling.srcdoc =
          '<script>parent.document.querySelector("[data-demo=landing-hero] iframe").contentWindow.postMessage({type:"shadcn-extended:preview-sync",dir:"ltr"},parent.location.origin)</script>'
        const loaded = new Promise<void>((resolve) => {
          sibling.onload = () => resolve()
        })
        document.body.append(sibling)
        await loaded
        iframe.contentWindow?.postMessage(
          { type: "shadcn-extended:preview-sync", inputCapability: "coarse" },
          location.origin,
        )
      })
    await expect
      .poll(() => root.getAttribute("data-simulated-input"))
      .toBe("coarse")
    expect(await root.getAttribute("data-received-sibling")).toBe("true")
    expect(await root.getAttribute("dir")).toBe("rtl")
    session.assertZeroErrors()
  })

  it("uses the iframe media query Breakpoint for the host resize handle when width estimates disagree", async ({
    onTestFinished,
  }) => {
    const session = await createMonitoredPage(browser)
    onTestFinished(session.close)
    const { page } = session
    await page.goto(baseUrl, { waitUntil: "networkidle" })
    const preview = page.locator('[data-demo="landing-hero"]')
    await waitForPreviewReady(preview)
    await preview.locator('[data-breakpoint-preset="lg"]').click()
    const handle = preview.locator('[data-slot="preview-resize-handle"]')
    await expect
      .poll(() => handle.getAttribute("aria-valuetext"))
      .toBe("1024 pixels (lg)")
    // Keep both width estimates at 1024px while the live media queries cross to base.
    await preview.locator("iframe").evaluate((iframe: HTMLIFrameElement) => {
      Object.defineProperty(iframe.contentWindow, "innerWidth", { value: 1024 })
      iframe.style.width = "390px"
    })
    await expect
      .poll(() => handle.getAttribute("aria-valuetext"))
      .toBe("1024 pixels (base)")
    expect(
      await preview
        .frameLocator("iframe")
        .locator("html")
        .evaluate(() => matchMedia("(min-width: 40rem)").matches),
    ).toBe(false)
    session.assertZeroErrors()
  })

  it("sizes menus and Selection Commit controls for coarse and fine input while preserving Drawer and Sheet targets", async ({
    onTestFinished,
  }) => {
    const session = await createMonitoredPage(browser)
    onTestFinished(session.close)
    const { page } = session
    for (const input of ["coarse", "fine"]) {
      await page.goto(baseUrl + "/preview/menu-list-demo?input=" + input)
      await page
        .locator(`html[data-simulated-input="${input}"]`)
        .waitFor({ state: "attached" })
      const { menu, actions } = await page.evaluate(() => {
        const fixture = document.body.appendChild(document.createElement("div"))
        // An unstyled button already has a zero minimum in this layout.
        // Give each menu slot a conflicting baseline to exercise the fine reset.
        fixture.id = "input-fixture"
        const style = fixture.appendChild(document.createElement("style"))
        style.textContent =
          ":where(#input-fixture) > button { min-height: 17px }"
        // Start with the opposite inherited target so missing rules are observable.
        fixture.style.setProperty(
          "--selection-commit-action-min",
          document.documentElement.dataset.simulatedInput === "fine"
            ? "2.75rem"
            : "auto",
        )
        const menu: Record<string, string> = {}
        const actions: Record<string, string> = {}
        function control(slot: string) {
          const button = fixture.appendChild(document.createElement("button"))
          button.dataset.slot = slot
          return button
        }
        for (const family of ["dropdown-menu", "context-menu", "menubar"]) {
          const items = ["item", "checkbox-item", "radio-item", "sub-trigger"]
          if (family === "menubar") items.push("trigger")
          for (const item of items) {
            const slot = family + "-" + item
            menu[slot] = getComputedStyle(control(slot)).minHeight
          }
        }
        for (const surface of ["native", "drawer", "sheet"]) {
          for (const action of ["apply", "cancel", "clear", "reset"]) {
            const button = control("selection-commit-" + action)
            button.dataset.surface = surface
            button.style.minHeight = "var(--selection-commit-action-min)"
            actions[surface + "-" + action] = getComputedStyle(button).minHeight
          }
        }
        fixture.remove()
        return { menu, actions }
      })
      for (const [slot, height] of Object.entries(menu))
        expect(height, slot).toBe(input === "fine" ? "0px" : "44px")
      for (const [slot, height] of Object.entries(actions))
        expect(height, slot).toBe(
          input === "fine" && slot.startsWith("native") ? "0px" : "44px",
        )
    }
    session.assertZeroErrors()
  })

  it("Journey 1 (/): zero console/axe errors, live /preview/landing-hero Breakpoint & Input Capability adaptation, and theme sync", async () => {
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

      await assertNovaPage(page)
      expect(
        await frame
          .getByRole("radiogroup", { name: "Simulator Base UI style" })
          .count(),
      ).toBe(0)

      await setColorTheme(page, "dark")
      await runAxeAudit(page, { label: "Landing (/) dark" })

      session.assertZeroErrors("Landing (/)")
    } finally {
      await session.close()
    }
  })

  it("Journey 2 (/components): registry catalog, category filtering, lazy loading, search, theme, bookmarks, CLI and accessibility", async () => {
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

      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(CATALOG_STATS.publicComponents)
      await expect(
        page.locator('[data-component-card="menu-list"]').isVisible(),
      ).resolves.toBe(true)

      await runAxeAudit(page, {
        label: "Catalog (/components)",
      })

      const cards = page.locator("[data-component-card]")
      expect(
        await cards.evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute("data-component-card")).sort(),
        ),
      ).toEqual(CATALOG_COMPONENTS.map((c) => c.name).sort())
      const categoryGroup = page.locator('[aria-label="Filter by category"]')
      await categoryGroup.getByRole("button", { name: /^Navigation/ }).click()
      await expect
        .poll(() => cards.count())
        .toBe(CATALOG_STATS.categories.navigation)
      expect(await page.locator('a[href^="/families"]').count()).toBe(0)
      await categoryGroup.getByRole("button", { name: /^All\b/ }).click()
      await expect
        .poll(async () => page.locator("[data-component-card]").count())
        .toBe(CATALOG_STATS.publicComponents)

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

      await searchInput.fill("disambiguation")
      await expect
        .poll(async () => (await searchDialog.textContent()) ?? "", {
          timeout: 15_000,
        })
        .toContain("Date and time")
      await expect
        .poll(async () => (await searchDialog.textContent()) ?? "")
        .toContain("Documentation")
      await page.keyboard.press("Escape")
      await searchDialog.waitFor({ state: "hidden" })

      // Measure all layout shifts, including those caused by user input.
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
            snap('[data-component-card="adaptive"]'),
            snap('[data-component-card="navbar"]'),
          ]
        })
      const baselineGeometry = await readStableGeometry()
      expect(
        baselineGeometry.every((entry) => entry !== null),
        "all sampled catalog chrome & card elements must be mounted before changing theme",
      ).toBe(true)
      const cls = await measureClsDuringAction(page, async () => {
        for (const theme of ["dark", "light"] as const) {
          await setColorTheme(page, theme)
          expect(
            await readStableGeometry(),
            `catalog chrome & card rects must remain stationary after switching to ${theme}`,
          ).toEqual(baselineGeometry)
        }
      })
      expect(cls).toBe(0)

      const siteConfig = resolveSiteConfigFromEnv(process.env)
      const expectedCliCommand = formatRegistryAddCommand(
        "menu-list",
        "npm",
        {},
        siteConfig,
      )
      await page.evaluate(() => {
        window.localStorage.setItem("shadcn-extended:pm", "npm")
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

      const bookmarkBtn = menuCard.locator('[data-action="toggle-bookmark"]')
      await bookmarkBtn.click()
      await expect
        .poll(async () => bookmarkBtn.getAttribute("aria-pressed"))
        .toBe("true")
      const savedRaw = await page.evaluate(() =>
        window.localStorage.getItem("shadcn-extended:bookmarks"),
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

      await page.keyboard.press(shortcutKey)
      await searchDialog.waitFor({ state: "visible" })
      await searchInput.fill("disambiguation")
      const dstSearchResult = searchDialog
        .locator('[data-slot="command-panel-item"]')
        .filter({ hasText: /Date and time/i })
        .first()
      await dstSearchResult.waitFor({ state: "visible", timeout: 15_000 })
      await dstSearchResult.click()
      await page.waitForURL("**/docs/learn/date-and-time*")

      session.assertZeroErrors("Catalog (/components)")
    } finally {
      await session.close()
    }
  })

  async function openNavbarAndReturn(page: Page) {
    const link = page.getByRole("link", { name: "Navbar", exact: true })
    await link.focus()
    await expect
      .poll(() =>
        link.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
      )
      .toBe(true)
    const scroll = await page.evaluate(() => scrollY)
    expect(scroll).toBeGreaterThan(0)
    await page.keyboard.press("Enter")
    await page.getByRole("heading", { name: "Navbar", level: 1 }).waitFor()
    await page.goBack()
    await page.getByRole("searchbox", { name: "Search components" }).waitFor()
    await expect
      .poll(() => link.evaluate((el) => el.matches(":focus")))
      .toBe(true)
    expect(await page.evaluate(() => scrollY)).toBe(scroll)
    return link
  }

  it("restores catalog filters and scroll only for the matching history entry", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 390, height: 640 },
    })
    try {
      const { page } = session
      const catalog = baseUrl + "/components?theme=light"
      await page.goto(catalog, { waitUntil: "networkidle" })
      const search = page.getByRole("searchbox", { name: "Search components" })
      const category = page.getByRole("combobox", {
        name: "Filter by category",
      })
      const entries = await page.evaluate(() => history.length)
      await category.selectOption("navigation")
      await search.pressSequentially("Navbar")
      expect(await search.evaluate((el) => el.matches(":focus"))).toBe(true)
      expect(await page.evaluate(() => history.length)).toBe(entries)
      expect(page.url()).toBe(catalog)

      await page.getByRole("button", { name: "Bookmark Navbar" }).click()
      const saved = page.getByRole("button", { name: /^Saved/ })
      await saved.click()
      await openNavbarAndReturn(page)
      expect(await saved.getAttribute("aria-pressed")).toBe("true")
      expect(await search.inputValue()).toBe("Navbar")
      expect(await category.inputValue()).toBe("navigation")

      await page.getByRole("button", { name: "Clear search" }).click()
      await page.goForward()
      await page.getByRole("heading", { name: "Navbar", level: 1 }).waitFor()
      await page.goBack()
      await search.waitFor()
      expect(await search.inputValue()).toBe("")
      expect(await category.inputValue()).toBe("navigation")

      await page
        .getByRole("link", { name: "shadcn-extended", exact: true })
        .click()
      await page.getByRole("link", { name: /^Explore .* Components/ }).click()
      await search.waitFor()
      expect(await category.inputValue()).toBe("all")
      session.assertZeroErrors("Catalog history")
    } finally {
      await session.close()
    }
  })

  it("resumes keyboard navigation at the catalog card after Back", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session
      await page.goto(baseUrl + "/components", { waitUntil: "networkidle" })
      const link = await openNavbarAndReturn(page)
      await page.keyboard.press("Tab")
      const card = page.locator('[data-component-card="navbar"]')
      expect(await card.evaluate((el) => el.matches(":focus-within"))).toBe(
        true,
      )
      expect(await link.evaluate((el) => el.matches(":focus"))).toBe(false)
      session.assertZeroErrors("Catalog keyboard history")
    } finally {
      await session.close()
    }
  })

  it("Journey 3 (/docs/components/menu-list & staged draft): Breakpoint Drawer↔DropdownMenu, narrow-column scaling, postMessage overlay/draft preservation, Reset preview, and /preview/* HTTP headers", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session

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

      await setColorTheme(page, "dark")
      await runAxeAudit(page, {
        label: "Docs (/docs/components/menu-list) dark",
      })
      await setColorTheme(page, "light")

      const frame = page.frameLocator(
        '[data-slot="component-preview"][data-demo="menu-list-demo"] iframe',
      )

      await preview.locator('[data-breakpoint-preset="base"]').click()
      await frame.getByRole("button", { name: "Document actions" }).click()
      await frame
        .locator('[data-slot="drawer-popup"]')
        .waitFor({ state: "visible" })

      await preview.locator('[data-slot="preview-overrides-trigger"]').click()
      await page.locator('[data-override-theme="dark"]').click()
      await page.locator('[data-override-dir="rtl"]').click()
      await page.keyboard.press("Escape")

      await expect
        .poll(async () =>
          frame.locator(":root").evaluate((el) => ({
            theme: el.style.colorScheme,
            dir: el.getAttribute("dir"),
          })),
        )
        .toEqual({ theme: "dark", dir: "rtl" })

      await frame
        .locator('[data-slot="drawer-popup"]')
        .waitFor({ state: "visible" })

      await preview.locator('[data-breakpoint-preset="lg"]').click()
      await frame
        .locator('[data-slot="dropdown-menu-content"]')
        .waitFor({ state: "visible" })
      await page.keyboard.press("Escape")
      await frame
        .locator('[data-slot="dropdown-menu-content"]')
        .waitFor({ state: "hidden" })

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
            theme: el.style.colorScheme,
            dir: el.getAttribute("dir"),
          })),
        )
        .toEqual({ theme: "light", dir: "ltr" })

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

      await drilldownPreview
        .locator('[data-slot="preview-overrides-trigger"]')
        .click()
      await page.locator('[data-override-theme="dark"]').click()
      await page.keyboard.press("Escape")

      await expect
        .poll(async () =>
          drilldownFrame
            .locator(":root")
            .evaluate((el) => el.style.colorScheme),
        )
        .toBe("dark")
      await drilldownSheet.waitFor({ state: "visible" })
      await drilldownSheet
        .getByText("Push alerts")
        .waitFor({ state: "visible" })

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

  it("Journey 4 (/playgrounds & all 4 /playgrounds/*): zero console/axe errors, theme switching, and FOUC-free query boot", async () => {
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
            .getByRole("button", {
              name:
                routePath === "/playgrounds/faceted-filter"
                  ? "Clear Cache"
                  : "Back to Playgrounds",
              exact: true,
            })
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
          // Both examples start on the first occurrence of 02:30 in Paris.
          const instant = await page.getByTestId("datetime-instant").innerText()
          expect(instant).toBe("2026-10-25T00:30:00.000Z")
          expect(
            await page
              .getByTestId("adaptive-datetime-picker-committed")
              .innerText(),
          ).toBe(instant)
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
          await waitForFiniteAnimations(page.mainFrame())
          await runAxeAudit(page, {
            label: `${routePath} (open DrawerKeyboardShell OSK 320px)`,
          })
          await oskGroup
            .getByRole("button", { name: "0px", exact: true })
            .click()
          await drawerPopup.getByTestId("adaptive-time-picker-cancel").click()
          await drawerPopup.waitFor({ state: "hidden" })
        }

        await assertNovaPage(page)
        await setColorTheme(page, "dark")
        if (routePath !== "/playgrounds") {
          await expect.poll(readSmallButtonRadius).toBeGreaterThan(0)
        }
        await setColorTheme(page, "light")
        session.assertZeroErrors(routePath)
      }

      // Abort client bundles to exercise the blocking head script before hydration.
      const noJsContext = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      })
      try {
        const noJsPage = await noJsContext.newPage()
        await noJsPage.route("**/assets/*.js", (route) => route.abort())
        const noJsRes = await noJsPage.goto(
          `${baseUrl}/playgrounds/resolution-cascade?sidebar=inset&theme=dark`,
          { waitUntil: "domcontentloaded" },
        )
        expect(noJsRes?.status()).toBe(200)
        const noJsBootState = await noJsPage.evaluate(() => ({
          isDark: document.documentElement.classList.contains("dark"),
          sidebar: document.documentElement.getAttribute(
            "data-sidebar-variant",
          ),
          colorScheme: document.documentElement.style.colorScheme,
          radius: getComputedStyle(document.documentElement)
            .getPropertyValue("--radius")
            .trim(),
        }))
        expect(noJsBootState).toEqual({
          isDark: true,
          sidebar: null,
          colorScheme: "dark",
          radius: expect.stringMatching(NOVA_RADIUS),
        })
      } finally {
        await noJsContext.close()
      }

      const queryRes = await page.goto(
        `${baseUrl}/playgrounds/resolution-cascade?sidebar=inset&theme=dark`,
        { waitUntil: "networkidle" },
      )
      expect(queryRes?.status()).toBe(200)
      await runAxeAudit(page, {
        label: "Playgrounds (/playgrounds/resolution-cascade dark)",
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

      const missingJsonRes = await page.request.get(
        `${baseUrl}/r/nonexistent.json`,
      )
      expect(missingJsonRes.status()).toBe(404)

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

      const docsDesktopRes = await page.goto(
        `${baseUrl}/docs/components/menu-list`,
        { waitUntil: "networkidle" },
      )
      expect(docsDesktopRes?.status()).toBe(200)
      await assertDocsLayoutGeometry(page, {
        desktop: true,
        label: "wrangler desktop direct /docs/components/menu-list",
      })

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

  it("keeps the mobile Navbar preview in place when telemetry arrives", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    })
    try {
      const { page } = session
      await page.goto(baseUrl + "/components", { waitUntil: "networkidle" })
      const preview = page.locator('[data-demo="navbar-demo"]')
      const toolbarHeight = () =>
        preview
          .locator('[data-slot="component-preview-toolbar"]')
          .evaluate((toolbar) => toolbar.getBoundingClientRect().height)
      let connectingHeight: number | undefined
      await page.route(
        "**/preview/navbar-demo*",
        async (route) => {
          connectingHeight = await toolbarHeight()
          await route.continue()
        },
        { times: 1 },
      )

      await page.locator('a[href="/docs/components/navbar"]').first().tap()
      await preview
        .locator('[data-slot="preview-telemetry"]')
        .filter({ hasText: "Drawer" })
        .waitFor()
      expect(await toolbarHeight()).toBe(connectingHeight)
      session.assertZeroErrors("Navbar preview")
    } finally {
      await session.close()
    }
  })

  it("returns 404 for the removed family index and detail pages", async () => {
    for (const path of ["/families", "/families/ai"]) {
      expect((await fetch(baseUrl + path)).status).toBe(404)
    }
  })

  it("keeps mobile site search steady when filtering immediately after opening", async () => {
    const session = await createMonitoredPage(browser, {
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    })
    try {
      const { page } = session
      await page.emulateMedia({ colorScheme: "dark" })
      await page.goto(baseUrl + "/components", {
        waitUntil: "networkidle",
      })
      await page
        .locator("[data-slot=site-search-trigger]:visible")
        .first()
        .tap()
      const drawer = page.locator("[data-site-search-dialog]")
      const height = () =>
        drawer.evaluate((panel) => panel.getBoundingClientRect().height)
      const initialHeight = await height()
      await drawer.getByRole("combobox").fill("Navbar")
      const result = drawer.getByRole("option", { name: /^Navbar/ }).first()
      await result.waitFor()
      expect(await height()).toBe(initialHeight)

      // In landscape the software keyboard can cover half the viewport.
      await page.setViewportSize({ width: 568, height: 320 })
      await page.addStyleTag({
        content:
          "[data-site-search-dialog] { --drawer-keyboard-inset: 160px !important; }",
      })
      const box = await result.boundingBox()
      expect(box && box.y + box.height).toBeLessThanOrEqual(160)
      await result.tap()
      await page.waitForURL(baseUrl + "/docs/components/navbar")
      session.assertZeroErrors("Immediate mobile site search")
    } finally {
      await session.close()
    }
  })

  it("requires a choice between the two occurrences in the Paris appointment demo", async () => {
    const session = await createMonitoredPage(browser)
    try {
      const { page } = session
      page.setDefaultTimeout(5000)
      await page.goto(baseUrl + "/preview/date-time-picker-demo", {
        waitUntil: "networkidle",
        timeout: 25000,
      })
      await page.getByRole("option", { name: /^0?2:30$/ }).click()
      const apply = page.getByRole("button", { name: "Apply" })
      expect(await apply.isDisabled()).toBe(true)
      await page.getByRole("button", { name: /Second \(/ }).click()
      await apply.click()
      await expect
        .poll(() => page.locator("output").innerText())
        .toBe("2026-10-25T01:30:00.000Z")
      session.assertZeroErrors()
    } finally {
      await session.close()
    }
  })

  it("Journey 7 (Restructured IA, live _redirects, recipe DocsLayout, Aside & code-fold disclosures, and heading aliases): verifies 301 redirects, recipe shell, interactive disclosures, alias anchors, and axe", async () => {
    const redirectExpectations = [
      ["/docs/guides/getting-started", "/docs/quick-start/vite"],
      ["/docs/guides/choosing-a-surface", "/docs/learn/choosing-a-surface"],
      ["/docs/guides/styling", "/docs/learn/styling"],
      ["/docs/guides/hooks", "/docs/reference/hooks"],
    ] as const

    for (const [legacyPath, targetPath] of redirectExpectations) {
      const res = await fetch(`${baseUrl}${legacyPath}`, {
        redirect: "manual",
      })
      expect(res.status, legacyPath).toBe(301)
      const location = res.headers.get("location")
      expect(location, `${legacyPath} Location header`).toBeTruthy()
      expect(new URL(location!, baseUrl).pathname, legacyPath).toBe(targetPath)
    }

    const session = await createMonitoredPage(browser, {
      viewport: { width: 1280, height: 900 },
    })
    try {
      const { page } = session

      // Redirected legacy URL preserves fragment hash onto a live heading-alias DOM anchor.
      const redirectedRes = await page.goto(
        `${baseUrl}/docs/guides/choosing-a-surface#keep-an-open-session`,
        { waitUntil: "networkidle" },
      )
      expect(redirectedRes?.status()).toBe(200)
      const redirectedUrl = new URL(page.url())
      expect(redirectedUrl.pathname).toBe("/docs/learn/choosing-a-surface")
      expect(redirectedUrl.hash).toBe("#keep-an-open-session")
      expect(await page.locator("#keep-an-open-session").count()).toBe(1)

      // Recipe detail renders inside DocsLayout with sidebar, TOC, breadcrumbs, guideTitle, and interactive code folds.
      const recipeRes = await page.goto(`${baseUrl}/recipes/edit-profile`, {
        waitUntil: "networkidle",
      })
      expect(recipeRes?.status()).toBe(200)
      await page.locator("#nd-docs-layout").waitFor({ state: "visible" })
      await page.locator("#nd-sidebar").waitFor({ state: "visible" })
      await page.locator("#nd-toc").waitFor({ state: "visible" })
      await page
        .getByRole("heading", { level: 1, name: "Edit a profile" })
        .waitFor({ state: "visible" })
      expect(await page.locator("#nd-page").textContent()).toContain(
        "Build an adaptive profile form across Drawer, Sheet, and Dialog",
      )
      const breadcrumbText =
        (await page
          .getByRole("navigation", { name: "breadcrumb" })
          .textContent()) ?? ""
      expect(breadcrumbText).toContain("Docs")
      expect(breadcrumbText).toContain("Guides")
      expect(breadcrumbText).toContain("Recipes")
      expect(breadcrumbText).toContain("Edit a profile")

      const recipeFold = page.locator('[data-slot="code-fold"]').first()
      await recipeFold.waitFor({ state: "visible" })
      expect(
        await recipeFold.evaluate((el) => (el as HTMLDetailsElement).open),
      ).toBe(false)
      await recipeFold.locator("summary").click()
      expect(
        await recipeFold.evaluate((el) => (el as HTMLDetailsElement).open),
      ).toBe(true)
      await recipeFold.locator("summary").click()
      expect(
        await recipeFold.evaluate((el) => (el as HTMLDetailsElement).open),
      ).toBe(false)
      await waitForPreviewReady(page.locator('[data-demo="edit-profile"]'))
      await runAxeAudit(page, {
        label: "Recipe DocsLayout (/recipes/edit-profile)",
      })

      // Representative restructured docs routes: Aside disclosure toggle, heading-alias DOM anchors, and axe.
      const restructuredRoutes = [
        {
          route: "/docs/quick-start/vite",
          aliasIds: ["core-concepts", "next-steps"],
          testAside: false,
        },
        {
          route: "/docs/learn/choosing-a-surface",
          aliasIds: ["keep-an-open-session"],
          testAside: true,
        },
        {
          route: "/docs/guides",
          aliasIds: [],
          testAside: false,
        },
        {
          route: "/docs/reference/styles",
          aliasIds: ["background-patterns-patterns"],
          testAside: false,
        },
      ] as const

      for (const entry of restructuredRoutes) {
        const res = await page.goto(`${baseUrl}${entry.route}`, {
          waitUntil: "networkidle",
        })
        expect(res?.status(), entry.route).toBe(200)
        await page.locator("#nd-page h1").waitFor({ state: "visible" })
        for (const aliasId of entry.aliasIds) {
          expect(
            await page.locator(`#${aliasId}`).count(),
            `${entry.route} missing alias #${aliasId}`,
          ).toBe(1)
        }
        if (entry.testAside) {
          const aside = page.locator('[data-slot="aside"]').first()
          await aside.waitFor({ state: "visible" })
          expect(
            await aside.evaluate((el) => (el as HTMLDetailsElement).open),
          ).toBe(false)
          await aside.locator("summary").click()
          expect(
            await aside.evaluate((el) => (el as HTMLDetailsElement).open),
          ).toBe(true)
          await aside.locator("summary").click()
          expect(
            await aside.evaluate((el) => (el as HTMLDetailsElement).open),
          ).toBe(false)
        }
        await runAxeAudit(page, {
          label: `Restructured route (${entry.route})`,
        })
      }

      session.assertZeroErrors(
        "Restructured IA, live _redirects, and recipe DocsLayout",
      )
    } finally {
      await session.close()
    }
  })
})
