import type { Browser, FrameLocator, Page } from "playwright"
import { expect, it } from "vitest"

import { getE2eBaseUrl } from "../e2e-helpers"
import {
  centerReachable,
  checkPair,
  copyExample,
  isFocused,
  openStudio,
  pick,
  previewStyles,
  studioListVersions,
} from "./harness"
import { exerciseOverflow } from "./studio-overflow"

async function checkMenuTarget(
  scope: FrameLocator | Page,
  hidden: boolean,
  resize: (wide: boolean) => Promise<void>,
) {
  await resize(false)
  const edit = scope.getByRole("menuitem", { name: "Edit", exact: true })
  const bar = scope.getByRole("menubar")
  const undo = scope.getByRole("menuitem", { name: "Undo" })
  await edit.click()
  await undo.waitFor()
  await expect
    .poll(() =>
      edit.evaluate(
        (el) =>
          el.getAttribute("aria-expanded") === "true" &&
          el.ownerDocument
            .getElementById(el.getAttribute("aria-controls") ?? "")
            ?.getAttribute("role"),
      ),
    )
    .toBe("menu")
  await resize(true)
  if (hidden) {
    await bar.waitFor({ state: "detached" })
    await resize(false)
    await edit.waitFor()
    expect(await undo.count()).toBe(0)
    return
  }
  const dialog = scope.getByRole("dialog", { name: "Edit" })
  await dialog.getByRole("menuitem", { name: "Undo" }).waitFor()
  await expect
    .poll(() =>
      scope.locator('[data-slot="menubar-trigger"]').evaluateAll(
        (items) =>
          items.length === 3 &&
          items.every((el) => {
            const target = el.getAttribute("aria-controls")
            return target
              ? !!el.ownerDocument.getElementById(target)
              : el.getAttribute("aria-expanded") !== "true"
          }),
      ),
    )
    .toBe(true)
  await expect.poll(() => undo.evaluate(centerReachable)).toBe(true)
  await undo.press("Escape")
  await dialog.waitFor({ state: "hidden" })
  await expect.poll(() => edit.evaluate(isFocused)).toBe(true)
  await resize(false)
  const file = scope.getByRole("menuitem", { name: "File", exact: true })
  await file.click()
  const comfortable = scope.getByRole("menuitemradio", { name: "Comfortable" })
  const compact = scope.getByRole("menuitemradio", { name: "Compact" })
  await comfortable.press("ArrowUp")
  await expect.poll(() => compact.evaluate(isFocused)).toBe(true)
  await compact.press("Enter")
  await expect.poll(() => compact.getAttribute("aria-checked")).toBe("true")
  await compact.press("Escape")
  await edit.click()
  await undo.click()
  await scope.getByText(/^Last: Undo · compact/).waitFor()
  const view = scope.getByRole("menuitem", { name: "View", exact: true })
  await view.click()
  await scope.getByRole("menuitem", { name: "Zoom in" }).click()
  await scope.getByText(/^Last: Zoom in · compact/).waitFor()
}

export async function checkStudioMenubar(browser: Browser, baseUrl: string) {
  const { session, preview, page, frame } = await openStudio(browser, baseUrl)
  try {
    await page.getByRole("combobox", { name: /Starting recipe/ }).click()
    await page
      .getByRole("option", { name: "Adjust the document view", exact: true })
      .click()
    for (const hidden of [false, true]) {
      await pick(page, /^Surface at lg/, hidden ? "Hidden (null)" : "Dialog")
      const example = await copyExample(page)
      await example.addStyleTag({ content: await previewStyles(frame) })
      await checkMenuTarget(example, hidden, (wide) =>
        example.setViewportSize({ width: wide ? 1100 : 800, height: 844 }),
      )
      await example.close()
      await page.bringToFront()
      await checkMenuTarget(frame, hidden, async (wide) => {
        const width = wide ? 1100 : 800
        const input = preview.getByRole("spinbutton")
        await input.click()
        await input.fill(String(width))
        await expect
          .poll(() =>
            preview.locator('[data-slot="preview-telemetry"]').innerText(),
          )
          .toContain(width + " px")
      })
    }
    session.assertZeroErrors("Studio Menubar")
  } finally {
    await session.close()
  }
}

async function exerciseRange(
  scope: FrameLocator | Page,
  resize: (width: number) => Promise<void>,
) {
  const opener = scope.getByRole("button").first()
  await resize(390)
  await opener.click()
  const slot = (value: string) =>
    scope
      .getByRole("listbox", {
        name: value === "12:30" ? "End options" : "Start options",
      })
      .getByRole("option", { name: value, exact: true })
  const footer = scope.locator('[data-slot="drawer-footer"]')
  await footer.getByRole("button", { name: "Apply" }).waitFor()
  // The footer is mounted before the Drawer finishes sliding into view.
  await expect
    .poll(() =>
      footer.evaluate(
        (el) =>
          el.getBoundingClientRect().bottom -
          el.ownerDocument.documentElement.clientHeight,
      ),
    )
    .toBeLessThanOrEqual(1)
  await slot("11:00").click()
  const apply = scope.getByRole("button", { name: "Apply" })
  await expect.poll(() => apply.isDisabled()).toBe(true)
  await resize(800)
  await scope.locator('[data-slot="popover-content"]').waitFor()
  await expect
    .poll(() => slot("11:00").getAttribute("aria-selected"))
    .toBe("true")
  await expect.poll(() => apply.isDisabled()).toBe(true)
  await slot("12:30").click()
  await expect.poll(() => apply.isEnabled()).toBe(true)
  const form = scope.locator("form").first()
  const submit = () =>
    form.evaluate((node: HTMLFormElement) => {
      let data: FormData | undefined
      node.addEventListener(
        "submit",
        (event) => {
          event.preventDefault()
          data = new FormData(node)
        },
        { once: true },
      )
      node.requestSubmit()
      return data ? Object.fromEntries(data) : null
    })
  expect(await submit()).toEqual({ start: "09:00:00", end: "10:30:00" })
  await apply.click()
  await apply.waitFor({ state: "hidden" })
  expect(await submit()).toEqual({ start: "11:00:00", end: "12:30:00" })
  await resize(390)
  await opener.click()
  await slot("13:00").click()
  await scope.getByRole("button", { name: "Cancel" }).click()
  expect(await submit()).toEqual({ start: "11:00:00", end: "12:30:00" })

  await apply.waitFor({ state: "hidden" })
  await resize(800)
  await opener.press("Enter")
  await scope.locator('[data-slot="popover-content"]').waitFor()
  await slot("11:00").press("Enter")
  await expect
    .poll(() => slot("11:00").evaluate((el) => el.matches(":focus")))
    .toBe(true)
  await resize(390)
  await scope.locator('[data-slot="drawer-popup"]').waitFor()
  await expect
    .poll(() => slot("11:00").evaluate((el) => el.matches(":focus")))
    .toBe(true)
  await slot("11:00").press("ArrowRight")
  await expect
    .poll(() => slot("11:30").evaluate((el) => el.matches(":focus")))
    .toBe(true)
}

export function checkStudioRange(
  browser: Browser,
  baseUrl: string,
  layout: "inherited" | "hidden" | "inline",
) {
  return checkPair(
    browser,
    baseUrl,
    "time-range-picker",
    async (scope, resize) => {
      await exerciseRange(scope, resize)
      if (layout !== "inline") return
      await resize(1300)
      await scope.getByRole("dialog").waitFor({ state: "hidden" })
      const starts = scope.getByRole("listbox", { name: "Start options" })
      await starts
        .getByRole("option", { name: "11:00", selected: true })
        .waitFor()
      await starts.getByRole("option", { name: "10:00" }).click()
      await resize(390)
      await scope.getByRole("button").first().click()
      await starts
        .getByRole("option", { name: "10:00", selected: true })
        .waitFor()
    },
    async (page) => {
      if (layout === "hidden")
        await pick(page, /^Surface at lg/, "Hidden (null)")
      if (layout === "inline") await pick(page, /^Surface at xl/, "Inline")
    },
  )
}

export function checkStudioLocalRange(
  browser: Browser,
  baseUrl: string,
  width: number,
  mode: "independent" | "hidden" | "inline",
) {
  return checkPair(
    browser,
    baseUrl,
    "time-range-picker",
    async (scope, resize) => {
      await resize(width)
      const trigger = scope.getByRole("button").first()
      const dialog = scope.getByRole("dialog")
      const slot = (value: string) =>
        dialog
          .getByRole("listbox", {
            name: value === "12:30" ? "End options" : "Start options",
          })
          .getByRole("option", { name: value, exact: true })
      const apply = dialog.getByRole("button", { name: "Apply" })
      await trigger.click()
      await slot("11:00").click()
      expect(await apply.isDisabled()).toBe(true)
      await slot("12:30").click()
      await apply.click()
      await dialog.waitFor({ state: "hidden" })
      await trigger.click()
      await expect
        .poll(() => slot("11:00").getAttribute("aria-selected"))
        .toBe("true")
      expect(await slot("12:30").getAttribute("aria-selected")).toBe("true")
      await slot("13:00").click()
      await dialog.getByRole("button", { name: "Cancel" }).click()
      await dialog.waitFor({ state: "hidden" })
      await trigger.click()
      expect(await slot("11:00").getAttribute("aria-selected")).toBe("true")
      if (mode === "inline") return
      await slot("13:00").click()
      await resize(width === 390 ? 800 : 390)
      await dialog.waitFor({ state: "hidden" })
      await resize(width)
      await trigger.click()
      expect(await slot("12:30").getAttribute("aria-selected")).toBe("true")
      expect(await slot("13:00").getAttribute("aria-selected")).toBe("false")
    },
    async (page) => {
      if (mode === "hidden")
        return pick(page, /^Surface at md/, "Hidden (null)")
      if (mode === "inline") return pick(page, /^Surface at md/, "Inline")
      const sync = page.getByRole("switch", { name: /Sync overlay/ })
      await sync.click()
      await expect.poll(() => sync.isChecked()).toBe(false)
      if (width === 800) {
        await page
          .getByRole("button", { name: /Popover settings at md/ })
          .click()
        await page.getByRole("switch", { name: /Staged draft/ }).click()
        await page.keyboard.press("Escape")
      }
    },
  )
}

async function exerciseNavigation(
  scope: FrameLocator | Page,
  resize: (width: number) => Promise<void>,
  sync: boolean,
) {
  const button = (name: RegExp) => scope.getByRole("button", { name })
  const products = button(/^Products/)
  const trigger = button(/^Navigation/)
  const sdk = scope.getByRole("link", { name: "React SDK" })
  const dialog = scope.getByRole("dialog")
  await resize(800)
  await products.hover()
  await sdk.waitFor()
  await resize(390)
  await trigger.waitFor()
  expect(await dialog.count()).toBe(0)
  await trigger.click()
  await products.click()
  await button(/^Developer SDKs/).click()
  await sdk.focus()
  await resize(800)
  await products.waitFor()
  if (!sync) {
    await sdk.waitFor({ state: "hidden" })
    await resize(390)
    await trigger.waitFor()
    expect(await dialog.count()).toBe(0)
    await trigger.click()
    await products.waitFor()
    expect(await sdk.count()).toBe(0)
    return
  }
  await expect.poll(() => products.getAttribute("aria-expanded")).toBe("true")
  await expect
    .poll(() => sdk.evaluate((el) => el.ownerDocument.activeElement === el))
    .toBe(true)
  await resize(390)
  await dialog.waitFor()
  await expect
    .poll(() => sdk.evaluate((el) => el.ownerDocument.activeElement === el))
    .toBe(true)
  await sdk.click()
  await dialog.waitFor({ state: "hidden" })
  await resize(800)
  await products.press("ArrowDown")
  await expect.poll(() => sdk.getAttribute("aria-current")).toBe("page")
  await expect
    .poll(() =>
      scope
        .getByRole("link", { name: "Analytics" })
        .getAttribute("aria-current"),
    )
    .toBeNull()
  await sdk.press("Escape")
}

export function checkStudioNavigation(browser: Browser, baseUrl: string) {
  return studioListVersions(
    browser,
    baseUrl,
    "nav-list-navigation",
    exerciseNavigation,
  )
}

async function exerciseMenu(
  scope: FrameLocator | Page,
  resize: (width: number) => Promise<void>,
  sync: boolean,
) {
  const trigger = scope.getByRole("button", { name: /^Document actions/ })
  const item = (name: string) =>
    scope.getByRole("menuitem", { name, exact: true })
  const markdown = item("Export Markdown")
  await resize(390)
  await trigger.click()
  await item("Share").press("ArrowRight")
  await item("Export").press("ArrowRight")
  await item("Export PDF").press("ArrowDown")
  await expect.poll(() => markdown.evaluate(isFocused)).toBe(true)
  await resize(800)
  await scope.getByRole("dialog").waitFor({ state: "hidden" })
  if (!sync) {
    await markdown.waitFor({ state: "hidden" })
    await trigger.click()
    await item("Share").waitFor()
    expect(await markdown.count()).toBe(0)
    await item("Share").press("Escape")
    await resize(390)
    await trigger.click()
    await item("Share").waitFor()
    expect(await markdown.count()).toBe(0)
    return
  }
  await expect.poll(() => markdown.evaluate(isFocused)).toBe(true)
  await expect.poll(() => markdown.evaluate(centerReachable)).toBe(true)
  await markdown.press("Enter")
  await expect.poll(() => trigger.evaluate(isFocused)).toBe(true)
  await scope.getByText(/^Last: Export Markdown/).waitFor()
  await resize(390)
  await trigger.click()
  await item("Share").waitFor()
  const rename = scope.getByRole("menuitem", { name: /^Rename/ })
  await rename.evaluate((el) =>
    el.addEventListener("click", (event) => event.preventDefault(), {
      once: true,
    }),
  )
  await rename.click()
  await rename.waitFor()
  await resize(800)
  await rename.waitFor()
  await rename.click()
  await scope.getByText(/^Last: Rename/).waitFor()
}

export function checkStudioMenuRoundTrip(
  browser: Browser,
  baseUrl: string,
  preset: string,
) {
  return checkPair(browser, baseUrl, preset, async (scope, resize) => {
    const item = (name: string) =>
      scope.getByRole("menuitem", { name, exact: true })
    const drawer = scope.getByRole("dialog")
    for (const [width, command] of [
      [390, "Export PDF"],
      [1120, "Export Markdown"],
    ] as const) {
      await resize(width)
      if (preset === "menu-list-context") {
        await scope
          .getByText("Right-click or long-press here")
          .click({ button: "right" })
      } else await item("File").press("Enter")
      await item("Share").press("ArrowRight")
      await item("Export").press("ArrowRight")
      const leaf = item(command)
      await leaf.focus()
      if (width === 390) {
        await resize(1120)
        await drawer.waitFor({ state: "hidden" })
        await expect.poll(() => leaf.evaluate(isFocused)).toBe(true)
      }
      await resize(390)
      await drawer.waitFor()
      await expect.poll(() => leaf.evaluate(isFocused)).toBe(true)
      await leaf.press("Enter")
      await drawer.waitFor({ state: "hidden" })
      await scope.getByText(new RegExp("^Last: " + command)).waitFor()
    }
  })
}

export function checkStudioMenu(browser: Browser, baseUrl: string) {
  return studioListVersions(
    browser,
    baseUrl,
    "menu-list-dropdown",
    exerciseMenu,
  )
}

export function checkStudioSearch(
  browser: Browser,
  baseUrl: string,
  preset: string,
  query: string,
  result: RegExp,
) {
  return checkPair(browser, baseUrl, preset, async (scope, resize) => {
    await resize(390)
    const trigger = scope.getByRole("button").first()
    await trigger.press("Enter")
    const input = scope.locator('input[role="combobox"]')
    if (preset === "command-palette") {
      await input.fill("no-such-command")
      const empty = scope.getByText("No matching command.", { exact: true })
      await empty.waitFor({ state: "visible", timeout: 5000 })
      expect(
        await empty.evaluate(
          (node) => node.closest('[role="listbox"]') === null,
        ),
      ).toBe(true)
    }
    await input.fill(query)
    await input.evaluate((el: HTMLInputElement) => el.setSelectionRange(1, 3))
    const option = scope.getByRole("option", { name: result })
    await option.waitFor()
    const drawer = scope.locator("[data-slot=drawer-popup]")
    for (const width of [1120, 390]) {
      await resize(width)
      await drawer.waitFor({ state: width === 390 ? "visible" : "detached" })
      await expect
        .poll(() =>
          input.evaluate((el: HTMLInputElement) => [
            el.value,
            el.selectionStart,
            el.selectionEnd,
            el.ownerDocument.activeElement === el,
          ]),
        )
        .toEqual([query, 1, 3, true])
      await option.waitFor()
      expect(await scope.getByRole("option").count()).toBe(1)
    }
    if (preset === "faceted-filter-staged") {
      // The first Escape clears the filter. Dismiss with a fresh query pending.
      await input.press("Escape")
      await expect.poll(() => input.inputValue()).toBe("")
      await input.fill(query)
      await drawer.getByRole("button", { name: "Cancel" }).click()
    } else await input.press("Escape")
    await drawer.waitFor({ state: "detached" })
    await trigger.press("Enter")
    await expect.poll(() => input.inputValue()).toBe("")
    await expect
      .poll(() => scope.getByRole("option").count())
      .toBeGreaterThan(1)
  })
}

export function checkStudioCombobox(browser: Browser, baseUrl: string) {
  return checkPair(
    browser,
    baseUrl,
    "combobox-inline-popup",
    async (scope, resize) => {
      await resize(390)
      await scope.getByRole("button").first().click()
      const drawer = scope.getByRole("dialog")
      await drawer.waitFor()
      expect(await drawer.getByRole("combobox").count()).toBe(1)
      await resize(800)
      await drawer.waitFor({ state: "hidden" })
      const option = (name: string) =>
        scope.getByRole("option", { name, exact: true })
      const apply = scope.getByRole("button", { name: "Apply" })
      await option("Astro").click()
      await apply.click()
      const input = scope.locator('input[role="combobox"]')
      await expect.poll(() => input.inputValue()).toBe("Astro")
      await input.press("ArrowDown")
      await option("Next.js").waitFor()
      await resize(390)
      await drawer.waitFor()
      expect(await apply.count()).toBe(0)
      await option("Next.js").click()
      await drawer.waitFor({ state: "hidden" })
      await resize(800)
      await expect.poll(() => input.inputValue()).toBe("Next.js")
    },
  )
}

export function checkStudioFacets(browser: Browser, baseUrl: string) {
  return checkPair(
    browser,
    baseUrl,
    "faceted-filter-staged",
    async (scope, resize) => {
      const trigger = scope.getByRole("button").first()
      const drawer = scope.locator('[data-slot="drawer-popup"]')
      const inProgress = scope.getByRole("option", { name: "In Progress 6" })
      await resize(390)
      await trigger.click()
      await drawer.waitFor()
      const panel = drawer.locator('[data-slot="faceted-filter-inline"]')
      expect(
        await panel.evaluate((el) => getComputedStyle(el).borderLeftWidth),
      ).toBe("0px")
      expect(
        await inProgress.evaluate((el) => el.getBoundingClientRect().height),
      ).toBeGreaterThanOrEqual(44)
      await resize(800)
      await drawer.waitFor({ state: "detached" })
      await inProgress.click()
      await scope.getByRole("option", { name: "Done 23" }).click()
      await scope.getByRole("button", { name: "Cancel" }).click()
      await inProgress.waitFor({ state: "hidden" })
      await trigger.click()
      await scope
        .getByRole("option", { name: "In Progress 6", selected: false })
        .waitFor()
      const label = "Backlog 14"
      const option = scope.getByRole("option", { name: label })
      await option.waitFor()
      await resize(390)
      await drawer.waitFor()
      await option.click()
      const selected = scope.getByRole("option", {
        name: label,
        selected: true,
      })
      await selected.waitFor()
      await resize(800)
      await drawer.waitFor({ state: "detached" })
      await selected.waitFor()
      await selected.press("Escape")
      await option.waitFor({ state: "hidden" })
    },
  )
}

export async function checkStudioOverflow(
  browser: Browser,
  baseUrl: string,
  preset: string,
) {
  const { session, page, frame, preview, previewRequests } = await openStudio(
    browser,
    baseUrl,
    "?preset=" + preset,
  )
  try {
    const navigation = preset === "navigation-menu-overflow"
    const name = navigation ? "More links" : "Show project ancestors"
    const trigger = frame.getByRole("button", { name })
    const width = page.getByRole("slider", { name: "List width" })
    const viewport = preview.getByRole("spinbutton")
    const resize = async (value: number) => {
      await viewport.fill(String(value))
      await expect
        .poll(() =>
          preview.locator('[data-slot="preview-telemetry"]').innerText(),
        )
        .toContain(value + " px")
    }
    await resize(800)
    await trigger.waitFor()
    const requests = previewRequests.length
    await width.press("End")
    await trigger.waitFor({ state: "hidden" })
    await frame
      .getByRole("link", { name: navigation ? "Pricing" : "Atlas" })
      .waitFor()
    await width.press("Home")
    await trigger.waitFor()
    expect(await frame.getByRole("link", { name: "Home" }).count()).toBe(0)
    await page.getByRole("button", { name: "Reset", exact: true }).click()
    await frame.getByRole("link", { name: "Home" }).waitFor()
    await width.press("ArrowRight")
    const selected = navigation ? 145 : 209
    await expect.poll(() => width.inputValue()).toBe(String(selected))
    const surface = (bp: "base" | "sm" | "md") =>
      page.getByRole("region", { name: "Inspector" }).getByRole("combobox", {
        name: "Overflow Surface at " + bp,
        exact: true,
      })
    async function chooseSurface(bp: "base" | "sm" | "md", name: string) {
      await surface(bp).click()
      const popup = page.getByRole("listbox")
      await popup.getByRole("option", { name, exact: true }).click()
      // The closing list still contains the same options as the next control.
      await popup.waitFor({ state: "hidden" })
    }
    await chooseSurface("md", "Inherit · Drawer")
    await expect
      .poll(() => trigger.getAttribute("aria-haspopup"))
      .toBe("dialog")
    await resize(690)
    await chooseSurface("sm", "Dropdown Menu")
    await expect.poll(() => trigger.getAttribute("aria-haspopup")).toBe("menu")
    expect(await surface("sm").innerText()).toContain("Dropdown Menu")
    await page.getByRole("button", { name: "View code" }).click()
    const command = await page
      .getByTestId("adaptive-builder-install-cmd")
      .innerText()
    await page.getByRole("button", { name: "Copy command" }).click()
    await expect
      .poll(() => page.evaluate(() => navigator.clipboard.readText()))
      .toBe(command)
    expect(command).toContain(preset + "-list")
    await page.keyboard.press("Escape")
    await page.getByRole("dialog").waitFor({ state: "detached" })
    const copy = await copyExample(page)
    await copy.addStyleTag({ content: await previewStyles(frame) })
    await exerciseOverflow(copy, navigation, selected, (value) =>
      copy.setViewportSize({ width: value, height: 740 }),
    )
    await copy.close()
    await page.bringToFront()
    await exerciseOverflow(frame, navigation, selected, resize)
    await resize(390)
    await chooseSurface("base", "Dropdown Menu")
    await expect.poll(() => trigger.getAttribute("aria-haspopup")).toBe("menu")
    const standalone = await copyExample(page)
    await standalone.addStyleTag({ content: await previewStyles(frame) })
    await standalone.setViewportSize({ width: 390, height: 740 })
    await standalone.getByRole("button", { name }).press("Enter")
    await standalone
      .getByRole("menuitem", { name: navigation ? "Products" : "Atlas" })
      .waitFor()
    await standalone.close()
    expect(previewRequests).toHaveLength(requests)
    session.assertZeroErrors(preset)
  } finally {
    await session.close()
  }
}

export function studioMenusPickers(getBrowser: () => Browser) {
  it.each(["inherited", "hidden", "inline"] as const)(
    "Adaptive Studio keeps the partial time range and submits only the applied value (%s)",
    async (layout) => {
      await checkStudioRange(getBrowser(), getE2eBaseUrl(), layout)
    },
  )

  it.each([
    [390, "independent"],
    [800, "independent"],
    [390, "hidden"],
    [390, "inline"],
  ] as const)(
    "Adaptive Studio requires both time bounds at %i px (%s)",
    async (width, mode) => {
      await checkStudioLocalRange(getBrowser(), getE2eBaseUrl(), width, mode)
    },
  )

  it.each([
    ["command-palette", "prof", /profile/i],
    ["combobox-inline-popup", "Ast", /Astro/],
    ["faceted-filter-staged", "Back", /Backlog/],
  ] as const)(
    "Adaptive Studio carries the search through both swaps in %s",
    async (preset, query, result) => {
      await checkStudioSearch(
        getBrowser(),
        getE2eBaseUrl(),
        preset,
        query,
        result,
      )
    },
  )

  it("Adaptive Studio swaps the status filter and preserves the selected facet", async () => {
    await checkStudioFacets(getBrowser(), getE2eBaseUrl())
  })

  it("Adaptive Studio keeps the Combobox draft and closes on immediate choice", async () => {
    await checkStudioCombobox(getBrowser(), getE2eBaseUrl())
  })

  it.each(["navigation-menu-overflow", "breadcrumb-overflow"])(
    "Adaptive Studio resizes %s independently and keeps the visit in preview and copy",
    async (preset) => {
      await checkStudioOverflow(getBrowser(), getE2eBaseUrl(), preset)
    },
  )

  it("Adaptive Studio preserves deliberate navigation and discards hover", async () => {
    await checkStudioNavigation(getBrowser(), getE2eBaseUrl())
  })

  it("Adaptive Studio keeps the menu path through a swap and respects a canceled action", async () => {
    await checkStudioMenu(getBrowser(), getE2eBaseUrl())
  })

  it.each(["menu-list-context", "menu-list-menubar"])(
    "Adaptive Studio preserves Export PDF across a %s round trip",
    async (preset) => {
      await checkStudioMenuRoundTrip(getBrowser(), getE2eBaseUrl(), preset)
    },
  )

  it("Adaptive Studio persistent Menubar keeps a live target through Dialog and Hidden", async () => {
    await checkStudioMenubar(getBrowser(), getE2eBaseUrl())
  })
}
