import type { Browser, FrameLocator, Page } from "playwright"
import { expect } from "vitest"

import { bundleFixture } from "../../../../tests/setup/rolldown-bundle-helper"
import { createMonitoredPage, waitForPreviewReady } from "./e2e-helpers"

async function copyExample(page: Page) {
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

async function pick(page: Page, group: string, name: string) {
  await page.getByText("Compare all Breakpoints").click()
  await page
    .getByRole("region", { name: /^Compare / })
    .getByRole("group", { name: group, exact: true })
    .getByRole("combobox")
    .click()
  await page.getByRole("option", { name, exact: true }).click()
  await page.getByText("Compare all Breakpoints").click()
}

async function checkSelection(scope: FrameLocator | Page, staged: boolean) {
  const trigger = scope.getByRole("combobox")
  await trigger.waitFor()
  await expect.poll(() => trigger.textContent()).toContain("React Router")
  const choices = staged
    ? ([
        ["Astro", "Apply"],
        ["Next.js", "Cancel"],
        ["Vite SPA", "Escape"],
      ] as const)
    : ([["Astro", "Immediate"]] as const)
  for (const [name, action] of choices) {
    await trigger.click()
    const option = scope.getByRole("option", { name, exact: true })
    await option.click()
    if (staged) {
      await scope.getByRole("button", { name: "Apply" }).waitFor()
      if (action === "Escape") await option.press("Escape")
      else await scope.getByRole("button", { name: action }).click()
    }
    await option.waitFor({ state: "hidden" })
    await expect.poll(() => trigger.textContent()).toContain("Astro")
    await trigger.click()
    const selected = scope.getByRole("option", {
      name: "Astro",
      selected: true,
    })
    await selected.waitFor()
    await selected.press("Escape")
    await selected.waitFor({ state: "hidden" })
  }
  if (!staged) {
    await trigger.click()
    const original = scope.getByRole("option", { name: "React Router" })
    await original.click()
    await original.waitFor({ state: "hidden" })
  }
}

async function checkRadio(scope: FrameLocator | Page) {
  const trigger = scope.getByRole("combobox")
  await trigger.click()
  const group = scope.getByRole("radiogroup", { name: "Target framework" })
  await group
    .getByRole("radio", { name: "Astro", checked: true })
    .press("ArrowUp")
  await group.waitFor({ state: "hidden" })
  await expect.poll(() => trigger.textContent()).toContain("TanStack Start")
  await trigger.click()
  await group
    .getByRole("radio", { name: "TanStack Start", checked: true })
    .press("Escape")
}

async function openStudio(
  browser: Browser,
  baseUrl: string,
  search = "",
  width = 1540,
) {
  const session = await createMonitoredPage(browser, {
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
  return { session, preview, page, frame }
}

export async function checkStudioSelect(browser: Browser, baseUrl: string) {
  const { session, preview, page, frame } = await openStudio(browser, baseUrl)
  try {
    await page.getByRole("combobox", { name: /Starting recipe/ }).click()
    await page
      .getByRole("option", { name: "Drawer → Popover", exact: true })
      .click()
    await pick(page, "Content controls at base", "Select")
    await preview.locator('[data-breakpoint-preset="md"]').click()
    for (const staged of [false, true]) {
      if (staged) {
        await page
          .getByRole("button", { name: /Popover settings at md/ })
          .click()
        await page.getByRole("switch", { name: /Staged draft/ }).click()
        await page.keyboard.press("Escape")
      }
      const example = await copyExample(page)
      await example.setViewportSize({ width: 800, height: 844 })
      await checkSelection(example, staged)
      if (staged) {
        await example.setViewportSize({ width: 375, height: 844 })
        await checkRadio(example)
      }
      await example.close()
      await page.bringToFront()
      await checkSelection(frame, staged)
    }
    await preview.locator('[data-breakpoint-preset="base"]').click()
    await checkRadio(frame)
    session.assertZeroErrors("Studio Select")
  } finally {
    await session.close()
  }
}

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
  await undo.press("Escape")
  await dialog.waitFor({ state: "hidden" })
  await expect
    .poll(() => edit.evaluate((el) => el === el.ownerDocument.activeElement))
    .toBe(true)
}

export async function checkStudioMenubar(browser: Browser, baseUrl: string) {
  const { session, preview, page, frame } = await openStudio(browser, baseUrl)
  try {
    await page.getByRole("combobox", { name: /Starting recipe/ }).click()
    await page
      .getByRole("option", { name: "Menu List → Menubar", exact: true })
      .click()
    for (const hidden of [false, true]) {
      await pick(
        page,
        "Container controls at lg",
        hidden ? "Hidden (null)" : "Dialog",
      )
      const example = await copyExample(page)
      await checkMenuTarget(example, hidden, (wide) =>
        example.setViewportSize({ width: wide ? 1100 : 800, height: 844 }),
      )
      await example.close()
      await page.bringToFront()
      await checkMenuTarget(frame, hidden, (wide) =>
        preview
          .locator(
            wide
              ? '[data-breakpoint-preset="lg"]'
              : '[data-breakpoint-preset="md"]',
          )
          .click(),
      )
    }
    session.assertZeroErrors("Studio Menubar")
  } finally {
    await session.close()
  }
}

async function checkForm(
  scope: FrameLocator | Page,
  resize: (size: "base" | "md" | "lg") => Promise<void>,
) {
  await resize("base")
  const opener = scope.getByRole("button", { name: /Edit (project|profile)/ })
  await opener.click()
  const name = scope.getByLabel("Project name", { exact: true })
  const role = scope.getByLabel("Owner role", { exact: true })
  expect(await name.inputValue()).toBe("Systheme Studio")
  expect(await role.inputValue()).toBe("Design Systems Lead")
  await name.fill("Workspace")
  await role.fill("Designer")
  await role.evaluate((field: HTMLInputElement) =>
    field.setSelectionRange(1, 4, "backward"),
  )
  for (const tier of ["md", "lg", "md", "base"] as const) {
    await resize(tier)
    const surface = { base: "drawer", md: "sheet", lg: "dialog" }[tier]
    await scope
      .locator(`[data-slot="${surface}-content"]`)
      .getByLabel("Project name")
      .waitFor()
    expect(await name.inputValue()).toBe("Workspace")
    expect(await role.inputValue()).toBe("Designer")
    await expect
      .poll(() =>
        role.evaluate((field: HTMLInputElement) => [
          field.ownerDocument.activeElement === field,
          field.selectionStart,
          field.selectionEnd,
          field.selectionDirection,
        ]),
      )
      .toEqual([true, 1, 4, "backward"])
  }
  const body = scope.locator("body")
  await body.evaluate((el) => {
    el.addEventListener(
      "submit",
      (event) => {
        if (event.target instanceof HTMLFormElement) {
          const submissions = JSON.parse(el.dataset.submissions ?? "[]")
          submissions.push(Object.fromEntries(new FormData(event.target)))
          el.dataset.submissions = JSON.stringify(submissions)
        }
      },
      true,
    )
  })
  await scope.getByRole("button", { name: /^Save( changes)?$/ }).press("Enter")
  await scope.getByText("Saved (1)", { exact: true }).waitFor()
  expect(
    await body.evaluate((el) => JSON.parse(el.dataset.submissions ?? "[]")),
  ).toEqual([{ projectName: "Workspace", projectRole: "Designer" }])
  await role.press("Escape")
  await opener.click()
  expect(await name.inputValue()).toBe("Workspace")
  expect(await role.inputValue()).toBe("Designer")
}

export async function checkStudioForm(browser: Browser, baseUrl: string) {
  const { session, preview, page, frame } = await openStudio(browser, baseUrl)
  try {
    const example = await copyExample(page)
    await checkForm(example, (tier) =>
      example.setViewportSize({
        width: { base: 375, md: 800, lg: 1100 }[tier],
        height: 844,
      }),
    )
    // The isolated TSX starts without styles. Exercise the actual stock
    // geometry and pointer hit targets with the preview's compiled utilities.
    const styles = await frame.locator("body").evaluate((body) =>
      Array.from(body.ownerDocument.styleSheets)
        .filter(
          (sheet) => !sheet.href || sheet.href.startsWith(location.origin),
        )
        .flatMap((sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText))
        .join("\n"),
    )
    await example.addStyleTag({ content: styles })
    await example.setViewportSize({ width: 390, height: 320 })
    const save = example.getByRole("button", { name: "Save changes" })
    await expect
      .poll(() =>
        save.evaluate((button) => {
          const { bottom, top } = button.getBoundingClientRect()
          return top >= 0 && bottom <= window.innerHeight
        }),
      )
      .toBe(true)
    await save.click()
    await example.getByText("Saved (2)", { exact: true }).waitFor()
    await example.close()
    await page.bringToFront()
    const telemetry = preview.locator('[data-slot="preview-telemetry"]')
    await checkForm(frame, async (tier) => {
      await preview.locator(`[data-breakpoint-preset="${tier}"]`).click()
      const surface = { base: "Drawer", md: "Sheet", lg: "Dialog" }[tier]
      await expect.poll(() => telemetry.innerText()).toContain(surface)
    })
    await preview.locator('[data-breakpoint-preset="sm"]').click()
    await frame
      .locator('[data-slot="sheet-content"]')
      .getByLabel("Project name")
      .waitFor()
    await expect.poll(() => telemetry.innerText()).toContain("Sheet")
    session.assertZeroErrors("Studio form")
  } finally {
    await session.close()
  }
}

export async function checkStudioEntry(browser: Browser, baseUrl: string) {
  for (const width of [1440, 390]) {
    const { session, page, frame } = await openStudio(
      browser,
      baseUrl,
      "?preset=accordion-tabs",
      width,
    )
    try {
      const recipes = page.getByRole("combobox", { name: /Starting recipe/ })
      await recipes.waitFor()
      expect(await recipes.innerText()).toContain("Accordion → Tabs")
      const section = frame.getByRole(width === 390 ? "button" : "tab", {
        name: "Overview",
      })
      await section.waitFor()
      await recipes.click()
      await page
        .getByRole("option", { name: "Drawer → Sheet → Dialog", exact: true })
        .click()
      const edit = frame.getByRole("button", { name: /Edit (project|profile)/ })
      await edit.waitFor()
      const bounds = await edit.boundingBox()
      expect(bounds!.y + bounds!.height).toBeLessThan(844)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width)
      await edit.click()
      const field = frame.getByLabel("Project name")
      await field.fill("Discard this")
      await page.getByRole("button", { name: "Reset", exact: true }).click()
      await field.waitFor({ state: "hidden" })
      await edit.click()
      expect(await field.inputValue()).toBe("Systheme Studio")
      await page.goto(baseUrl + "/playgrounds/adaptive?preset=constructor")
      await page
        .getByRole("alert")
        .filter({ hasText: /unavailable/ })
        .waitFor()
      await edit.waitFor()
      session.assertZeroErrors("Studio entry")
    } finally {
      await session.close()
    }
  }
}
