import type { Browser, FrameLocator, Locator, Page } from "playwright"
import { expect } from "vitest"

import { checkReadingNavbar } from "./studio-reading"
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
  const trigger = scope.getByRole("combobox", { name: "Target framework" })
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
      .getByRole("option", { name: "Menu List → Menubar", exact: true })
      .click()
    for (const hidden of [false, true]) {
      await pick(
        page,
        "Container controls at lg",
        hidden ? "Hidden (null)" : "Dialog",
      )
      const example = await copyExample(page)
      await example.addStyleTag({ content: await previewStyles(frame) })
      await checkMenuTarget(example, hidden, (wide) =>
        example.setViewportSize({ width: wide ? 1100 : 800, height: 844 }),
      )
      await example.close()
      await page.bringToFront()
      await checkMenuTarget(frame, hidden, async (wide) => {
        const width = wide ? 1100 : 800
        await preview.getByRole("spinbutton").fill(String(width))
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

async function previewStyles(frame: FrameLocator) {
  return frame.locator("body").evaluate((body) =>
    Array.from(body.ownerDocument.styleSheets)
      .filter((sheet) => !sheet.href || sheet.href.startsWith(location.origin))
      .flatMap((sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText))
      .join("\n"),
  )
}

async function checkForm(
  scope: FrameLocator | Page,
  resize: (width: number) => Promise<void>,
  direct: boolean,
) {
  const widths = direct ? [1150, 390, 1150] : [390, 800, 1150, 800, 390]
  await resize(widths[0]!)
  const body = scope.locator("body")
  await body.evaluate((el) => {
    // Reset replaces the example but intentionally keeps the iframe document.
    if (el.dataset.submissions !== undefined) {
      delete el.dataset.submissions
      return
    }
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
  const opener = scope.getByRole("button", { name: /Edit (project|profile)/ })
  await opener.click()
  const name = scope.getByLabel("Project name", { exact: true })
  const role = scope.getByLabel("Owner role", { exact: true })
  expect(await name.inputValue()).toBe("Systheme Studio")
  expect(await role.inputValue()).toBe("Design Systems Lead")
  const save = scope.getByRole("button", { name: /^Save/ })
  expect(await save.count()).toBe(1)
  await name.fill("Private workspace")
  await role.fill("Designer")
  const scroll = await role.evaluate((field: HTMLInputElement, direct) => {
    field.setSelectionRange(1, 4, "backward")
    if (direct) field.form!.scrollTop = 18
    return field.form!.scrollTop
  }, direct)
  if (direct) expect(scroll).toBeGreaterThan(0)
  for (const width of widths.slice(1)) {
    await resize(width)
    const surface = width < 640 ? "drawer" : width < 1024 ? "sheet" : "dialog"
    await scope
      .locator(`[data-slot="${surface}-content"]`)
      .getByLabel("Project name")
      .waitFor()
    expect(await name.inputValue()).toBe("Private workspace")
    expect(await role.inputValue()).toBe("Designer")
    await expect
      .poll(() =>
        role.evaluate((field: HTMLInputElement) => [
          field.ownerDocument.activeElement === field,
          field.selectionStart,
          field.selectionEnd,
          field.selectionDirection,
          field.form!.scrollTop,
        ]),
      )
      .toEqual([true, 1, 4, "backward", scroll])
    expect(await body.getAttribute("data-submissions")).toBeNull()
  }
  if (direct) await role.press("Enter")
  else await save.click()
  await scope.getByText("Saved (1)", { exact: true }).waitFor()
  expect(
    await body.evaluate((el) => JSON.parse(el.dataset.submissions ?? "[]")),
  ).toEqual([{ projectName: "Private workspace", projectRole: "Designer" }])
  await role.press("Escape")
  await opener.click()
  expect(await name.inputValue()).toBe("Private workspace")
  expect(await role.inputValue()).toBe("Designer")
}

export function checkStudioFormAction(
  browser: Browser,
  baseUrl: string,
  preset: string,
) {
  return checkPair(browser, baseUrl, preset, async (scope, resize) => {
    await resize(390)
    await scope.locator("[data-slot=drawer-trigger]").waitFor()
    const opener = scope.getByRole("button", { name: /Edit (project|profile)/ })
    await opener.press("Enter")
    const field = scope.getByLabel("Project name", { exact: true })
    await field.fill("Unsaved work")
    await field.press("Tab")
    await scope.getByLabel("Owner role").press("Tab")
    const close = scope
      .getByRole("button", { name: "Close", exact: true })
      .first()
    const save = scope.getByRole("button", {
      name: "Save changes",
      exact: true,
    })
    const widths = preset === "drawer-sheet-dialog" ? [710, 1120] : [1120]
    for (const width of widths) {
      await resize(width)
      const surface =
        width === 710
          ? "sheet"
          : preset === "drawer-popover"
            ? "popover"
            : "dialog"
      await scope.locator("[data-slot=" + surface + "-content]").waitFor()
      await expect.poll(() => close.evaluate(isFocused)).toBe(true)
    }
    await close.press("Enter")
    await field.waitFor({ state: "hidden" })
    await opener.press("Enter")
    expect(await field.inputValue()).toBe("Unsaved work")
    expect(await scope.getByText(/^Saved/).count()).toBe(0)
    await save.focus()
    await resize(390)
    await scope.locator("[data-slot=drawer-popup]").waitFor()
    await expect.poll(() => save.evaluate(isFocused)).toBe(true)
    await save.press("Enter")
    await scope.getByText("Saved (1)", { exact: true }).waitFor()
  })
}

export function checkStudioAlert(
  browser: Browser,
  baseUrl: string,
  swap: boolean,
) {
  return checkPair(
    browser,
    baseUrl,
    "alert-drawer-dialog",
    async (scope, resize) => {
      const opener = scope.getByRole("button", { name: /^Delete project/ })
      const panel = scope.getByRole("alertdialog")
      const cancel = panel.getByRole("button", { name: "Cancel" })
      const confirm = panel.getByRole("button", { name: "Delete", exact: true })
      await resize(390)
      await scope.locator("[data-slot=drawer-trigger]").waitFor()
      await opener.press("Enter")
      await cancel.press("Enter")
      await panel.waitFor({ state: "hidden" })
      expect(await scope.getByText(/^Confirmed/).count()).toBe(0)
      for (const [index, width] of [390, 1120, 390].entries()) {
        const surface = width === 390 ? "drawer" : "alert-dialog"
        if (!swap) {
          await resize(width)
          await scope.locator(`[data-slot=${surface}-trigger]`).waitFor()
        }
        await opener.press("Enter")
        await expect.poll(() => cancel.evaluate(isFocused)).toBe(true)
        await cancel.press("Tab")
        if (swap && index > 0) {
          await resize(width)
          await scope.locator(`[data-slot=${surface}-content]`).waitFor()
        }
        await expect.poll(() => confirm.evaluate(isFocused)).toBe(true)
        await confirm.press("Enter")
        await panel.waitFor({ state: "hidden" })
        await scope
          .getByText("Confirmed (" + (index + 1) + ")", { exact: true })
          .waitFor()
      }
    },
    swap
      ? undefined
      : (page) => page.getByRole("switch", { name: /Sync overlay/ }).click(),
  )
}

export function checkStudioDrilldown(browser: Browser, baseUrl: string) {
  return checkPair(
    browser,
    baseUrl,
    "drilldown-drawer-sheet-dialog",
    async (scope, resize) => {
      await resize(390)
      await scope.locator("[data-slot=drawer-trigger]").waitFor()
      await scope
        .getByRole("button", { name: /Workspace settings/ })
        .press("Enter")
      const notifications = scope.getByRole("button", {
        name: "Notifications",
        exact: true,
      })
      const quiet = scope.getByRole("button", {
        name: "Quiet hours",
        exact: true,
      })
      await notifications.press("Enter")
      await quiet.press("Enter")
      for (const [width, slot] of [
        [710, "sheet-content"],
        [1120, "dialog-content"],
        [390, "drawer-popup"],
      ] as const) {
        await resize(width)
        await scope.locator("[data-slot=" + slot + "]").waitFor()
        await expect.poll(() => notifications.evaluate(isFocused)).toBe(true)
        if (width !== 710) {
          await notifications.press("Enter")
          await expect.poll(() => quiet.evaluate(isFocused)).toBe(true)
          if (width === 1120) await quiet.press("Enter")
        }
      }
    },
  )
}

export function checkStudioScroll(browser: Browser, baseUrl: string) {
  return checkPair(
    browser,
    baseUrl,
    "navbar-scroll-progress",
    async (scope, resize) => {
      for (const width of [390, 1120, 390]) {
        await resize(width)
        const bars = scope.getByRole("progressbar")
        const region = scope.getByRole("region", {
          name:
            width === 1120
              ? "Scrollable studio reading preview"
              : "Scrollable studio navigation preview",
        })
        if (width === 390) await checkReadingNavbar(scope)
        const progress = await region.evaluate((container) => {
          container.scrollTop = 150
          return Math.round(
            (container.scrollTop /
              (container.scrollHeight - container.clientHeight)) *
              100,
          )
        })
        expect(progress).toBeGreaterThan(0)
        if (width === 1120) {
          expect(progress).toBeLessThan(100)
          await expect
            .poll(() =>
              bars.evaluateAll((els) =>
                els.map((el) => Number(el.getAttribute("aria-valuenow"))),
              ),
            )
            .toEqual([progress, progress, progress])
        }
      }
    },
  )
}

export async function checkStudioForm(browser: Browser, baseUrl: string) {
  const { session, preview, page, frame } = await openStudio(browser, baseUrl)
  try {
    const styles = await previewStyles(frame)
    const input = preview.getByRole("spinbutton")
    const telemetry = preview.locator('[data-slot="preview-telemetry"]')
    for (const direct of [false, true]) {
      const height = direct ? 320 : 600
      if (direct) {
        await page.getByRole("button", { name: "Reset", exact: true }).click()
        await frame.getByLabel("Owner role").waitFor({ state: "hidden" })
        await preview
          .locator("iframe")
          .evaluate((el) => (el.style.height = "320px"))
      }
      await checkForm(
        frame,
        async (width) => {
          await input.fill(String(width))
          await expect
            .poll(() => telemetry.innerText())
            .toContain(`${width} px`)
        },
        direct,
      )
      const example = await copyExample(page)
      await example.addStyleTag({ content: styles })
      await checkForm(
        example,
        (width) => example.setViewportSize({ width, height }),
        direct,
      )
      if (direct) {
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
      }
      await example.close()
      await page.bringToFront()
    }
    session.assertZeroErrors("Studio form")
  } finally {
    await session.close()
  }
}

export async function checkStudioEntry(browser: Browser, baseUrl: string) {
  for (const width of [1440, 390]) {
    const { session, page, frame, previewRequests } = await openStudio(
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
      expect(previewRequests).toHaveLength(1)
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

export async function checkStudioCascade(browser: Browser, baseUrl: string) {
  const { session, page, frame, preview } = await openStudio(
    browser,
    baseUrl,
    "?preset=accordion-tabs",
  )
  try {
    await preview.locator('[data-breakpoint-preset="sm"]').click()
    const inspector = page.getByRole("region", { name: "Inspector" })
    const target = inspector.getByRole("combobox", { name: /Edit Breakpoint/ })
    await target.click()
    await page.getByRole("option", { name: /^md / }).click()
    await inspector.getByText("Previewing sm").waitFor()
    await inspector.getByText("Inherited from base").waitFor()
    await inspector.getByText("Override at md").waitFor()
    const setContainer = async (name: RegExp) => {
      await inspector.getByRole("combobox", { name: /Container at md/ }).click()
      await page.getByRole("option", { name }).click()
    }
    await setContainer(/^DropdownMenu/)
    await inspector
      .getByRole("alert")
      .filter({ hasText: /cannot display Tabs/ })
      .waitFor()
    await inspector.getByRole("button", { name: "Undo" }).click()
    await inspector
      .getByRole("combobox", { name: /Content at md: Tabs/ })
      .waitFor()
    await setContainer(/^Hidden/)
    await frame.getByRole("button", { name: "Overview" }).waitFor()
    await preview.locator('[data-breakpoint-preset="md"]').click()
    await frame.getByText(/Hidden at md/).waitFor()
    const hidden = await copyExample(page)
    await hidden.setViewportSize({ width: 800, height: 844 })
    await hidden.getByRole("tab").first().waitFor({ state: "detached" })
    await hidden.setViewportSize({ width: 640, height: 844 })
    await hidden.getByRole("button", { name: "Overview" }).waitFor()
    await hidden.setViewportSize({ width: 800, height: 844 })
    await hidden
      .getByRole("button", { name: "Overview" })
      .waitFor({ state: "detached" })
    expect(await hidden.getByRole("tab").count()).toBe(0)
    await hidden.close()
    await page.bringToFront()
    await inspector
      .getByRole("button", { name: /Clear Container override/ })
      .click()
    await inspector.getByText("Inherited from base").waitFor()
    await frame.getByRole("tab", { name: "Overview" }).waitFor()
    session.assertZeroErrors("Studio editing")
  } finally {
    await session.close()
  }
}

export async function checkStudioLayouts(browser: Browser, baseUrl: string) {
  const { session, page, frame, preview } = await openStudio(
    browser,
    baseUrl,
    "?preset=accordion-tabs",
  )
  try {
    for (const recipe of ["sections", "projects"]) {
      if (recipe === "projects") {
        await page.getByRole("combobox", { name: /Starting recipe/ }).click()
        await page
          .getByRole("option", { name: "Cards → Table → Split" })
          .click()
      }
      const example = await copyExample(page)
      for (const scope of [frame, example]) {
        const resize = async (bp: "base" | "md") => {
          if (scope === frame)
            await preview.locator(`[data-breakpoint-preset="${bp}"]`).click()
          else
            await example.setViewportSize({
              width: bp === "md" ? 800 : 390,
              height: 844,
            })
        }
        await resize("base")
        if (recipe === "sections") {
          const billing = scope.getByRole("button", { name: "Billing" })
          await billing.click()
          await resize("md")
          await scope
            .getByRole("tab", { name: "Billing", selected: true })
            .waitFor()
          await scope.getByRole("button", { name: "Next tab" }).click()
          await resize("base")
          await scope
            .getByRole("button", { name: "Overview", expanded: true })
            .waitFor()
        } else {
          await scope
            .getByRole("button", { name: "Select Docs Studio", pressed: false })
            .click()
          await resize("md")
          const table = scope.getByRole("table")
          await table
            .getByRole("button", { name: "Docs Studio", pressed: true })
            .waitFor()
          await table.getByRole("button", { name: "Temporal Pickers" }).click()
          await resize("base")
          await scope
            .getByRole("button", {
              name: "Selected Temporal Pickers",
              pressed: true,
            })
            .waitFor()
        }
      }
      await example.close()
      await page.bringToFront()
    }
    session.assertZeroErrors("Studio layouts")
  } finally {
    await session.close()
  }
}

export async function checkStudioViewport(browser: Browser, baseUrl: string) {
  const { session, page, frame, preview } = await openStudio(browser, baseUrl)
  try {
    const input = preview.getByRole("spinbutton", {
      name: "Preview width in pixels",
    })
    const readout = preview.locator('[data-slot="preview-telemetry"]')
    const resize = async (width: number) => {
      await input.fill(String(width))
      await input.press("Enter")
      await expect
        .poll(() =>
          frame
            .locator("body")
            .evaluate((el) => el.ownerDocument.defaultView?.innerWidth),
        )
        .toBe(width)
    }
    await resize(375)
    await frame.getByRole("button", { name: /Edit project/ }).click()
    for (const [width, bp, surface, edge] of [
      [375, "base", "Drawer", "bottom"],
      [639, "base", "Drawer", "bottom"],
      [640, "sm", "Sheet", "right"],
      [767, "sm", "Sheet", "right"],
      [768, "md", "Sheet", "right"],
      [1023, "md", "Sheet", "right"],
      [1024, "lg", "Dialog", ""],
      [1150, "lg", "Dialog", ""],
      [1279, "lg", "Dialog", ""],
      [1280, "xl", "Dialog", ""],
      [1535, "xl", "Dialog", ""],
      [1536, "2xl", "Dialog", ""],
    ] as const) {
      await resize(width)
      const panel = frame
        .locator(`[data-slot="${surface.toLowerCase()}-content"]`)
        .filter({ hasText: "Owner role" })
      await panel.waitFor()
      if (edge) {
        await expect
          .poll(() =>
            panel.evaluate((el, edge) => {
              const box = el.getBoundingClientRect()
              return Math.abs(
                edge === "bottom"
                  ? box.bottom - window.innerHeight
                  : box.right - window.innerWidth,
              )
            }, edge),
          )
          .toBeLessThan(2)
      }
      await expect
        .poll(() => readout.innerText())
        .toContain(
          `${width} px · ${bp} · ${surface}${edge ? " (" + edge + ")" : ""}`,
        )
    }
    await resize(375)
    const role = frame.getByLabel("Owner role")
    await role.focus()
    await role.dispatchEvent("compositionstart")
    await resize(1150)
    await expect.poll(() => readout.innerText()).toContain("Drawer (bottom)")
    await preview.getByText(/Finish composing/).waitFor()
    await role.dispatchEvent("compositionend")
    await expect.poll(() => readout.innerText()).toContain("Dialog")
    await role.press("Escape")
    const handle = preview.getByRole("separator", {
      name: "Resize preview width",
    })
    await handle.press("ArrowLeft")
    await expect.poll(() => input.inputValue()).toBe("1134")
    await page.getByRole("button", { name: "Reset", exact: true }).click()
    await preview.locator('[data-breakpoint-preset="sm"]').click()
    await expect
      .poll(() => readout.innerText())
      .toContain("640 px · sm · Sheet (right)")
    const box = (await handle.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 64, box.y + box.height / 2, {
      steps: 10,
    })
    await page.mouse.up()
    await expect
      .poll(() => readout.innerText())
      .toContain("768 px · md · Sheet (right)")
    await expect.poll(() => input.inputValue()).toBe("768")
    await page.getByRole("combobox", { name: /Starting recipe/ }).click()
    await page
      .getByRole("option", { name: "Drawer → Popover", exact: true })
      .click()
    for (const width of ["375", "1150", "390", "800"]) await input.fill(width)
    await expect
      .poll(() => readout.innerText())
      .toContain("800 px · md · Popover")
    session.assertZeroErrors("Studio viewport")
  } finally {
    await session.close()
  }
}

export async function checkStudioPhone(browser: Browser, baseUrl: string) {
  const { session, page, frame, preview } = await openStudio(
    browser,
    baseUrl,
    "",
    390,
    true,
  )
  try {
    await page.emulateMedia({ reducedMotion: "reduce" })
    const edit = page.getByRole("button", { name: "Edit base", exact: true })
    await edit.waitFor()
    const telemetry = preview.locator('[data-slot="preview-telemetry"]')
    const open = frame.getByRole("button", { name: /Edit (project|profile)/ })
    for (const control of [edit, telemetry, open]) {
      const rect = await control.boundingBox()
      expect(rect!.x).toBeGreaterThanOrEqual(0)
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(390)
      expect(rect!.y + rect!.height).toBeLessThan(844)
    }
    await open.tap()
    const name = frame.getByLabel("Project name")
    await name.fill("Still editing")
    const save = frame.getByRole("button", { name: "Save changes" })
    await expect
      .poll(async () => {
        const rect = (await save.boundingBox())!
        return rect.y + rect.height
      })
      .toBeLessThan(844)
    await edit.tap()
    const settings = page.getByRole("dialog", { name: "Editing base" })
    await settings.waitFor()
    expect(
      await page.getByRole("region", { name: "Live adaptive preview" }).count(),
    ).toBe(0)
    await settings.getByRole("switch", { name: /Sync overlay/ }).waitFor()
    await settings.getByRole("button", { name: "Done" }).tap()
    await settings.waitFor({ state: "hidden" })
    expect(await name.inputValue()).toBe("Still editing")
    const focused = (el: Element) => el === el.ownerDocument.activeElement
    await edit.press("Enter")
    await settings.waitFor()
    await page.keyboard.press("Escape")
    await expect.poll(() => edit.evaluate(focused)).toBe(true)
    const code = page.getByRole("button", { name: "View code" })
    await code.press("Enter")
    const view = page.getByRole("dialog")
    await view.getByRole("button", { name: "Copy command" }).tap()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
      "shadcn",
    )
    await view.getByRole("button", { name: "Copy recipe" }).tap()
    expect(
      await page.evaluate(() => navigator.clipboard.readText()),
    ).not.toContain("Still editing")
    await page.keyboard.press("Escape")
    await expect.poll(() => code.evaluate(focused)).toBe(true)
    expect(await name.inputValue()).toBe("Still editing")
    await name.press("Escape")
    await name.waitFor({ state: "hidden" })
    await edit.tap()
    await settings.getByRole("combobox", { name: /Edit Breakpoint/ }).tap()
    await page.getByRole("option", { name: /^md / }).tap()
    const dialog = page.getByRole("dialog", { name: "Editing md" })
    await dialog.getByRole("combobox", { name: /Container at md/ }).tap()
    await page.getByRole("option", { name: /^DropdownMenu/ }).tap()
    await dialog.getByRole("button", { name: "Undo" }).tap()
    await dialog
      .getByRole("combobox", { name: /Content at md: inherited/ })
      .waitFor()
    await page.setViewportSize({ width: 390, height: 320 })
    await dialog.getByRole("button", { name: "Done" }).tap()
    await page.getByRole("button", { name: "Edit md" }).waitFor()
    await page.getByText("Compare all Breakpoints").tap()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390)
    session.assertZeroErrors("Phone inspector")
  } finally {
    await session.close()
  }
}

async function repeatCopy(button: Locator, message: Locator) {
  // Identical text must still produce a new update in the live region.
  const refreshed = await message.evaluateHandle((region) => {
    const original = region.textContent
    let updated = false
    const observer = new MutationObserver(() => {
      if (original && region.textContent === original) {
        updated = true
        observer.disconnect()
      }
    })
    observer.observe(region, {
      childList: true,
      subtree: true,
      characterData: true,
    })
    return () => updated
  })
  await button.click()
  await expect.poll(() => refreshed.evaluate((read) => read())).toBe(true)
  await refreshed.dispose()
}

export async function checkStudioClipboard(browser: Browser, baseUrl: string) {
  const { session, page } = await openStudio(browser, baseUrl)
  try {
    await page.getByRole("button", { name: "View code" }).click()
    const dialog = page.getByRole("dialog")
    const command = dialog.getByRole("button", { name: "Copy command" })
    const recipe = dialog.getByRole("button", { name: "Copy recipe" })
    const source = dialog.getByTestId("adaptive-builder-code-output")
    await command.click()
    await dialog.getByText("Copied command", { exact: true }).waitFor()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      await dialog.getByTestId("adaptive-builder-install-cmd").textContent(),
    )
    await repeatCopy(
      dialog.getByRole("button", { name: "Copied command" }),
      dialog.getByRole("status").filter({ hasText: /command/i }),
    )
    await recipe.click()
    await dialog.getByText("Copied recipe", { exact: true }).waitFor()
    const expected = await page.evaluate(() => navigator.clipboard.readText())
    expect(await source.textContent()).toBe(expected)
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async () => {
            throw new Error("Permission denied")
          },
        },
      })
      document.execCommand = () => false
    })
    await command.click()
    const failure = dialog.getByRole("alert").filter({ hasText: /command/i })
    await failure.waitFor()
    await repeatCopy(command, failure)
    await recipe.click()
    await dialog
      .getByRole("alert")
      .filter({ hasText: /recipe/i })
      .waitFor()
    expect(await source.textContent()).toBe(expected)
    await page.keyboard.press("Escape")
    await dialog.waitFor({ state: "hidden" })
    await page.getByRole("button", { name: "Copy recipe" }).click()
    await page
      .getByRole("alert")
      .filter({ hasText: /View code/ })
      .waitFor()
    session.assertZeroErrors("Studio Clipboard")
  } finally {
    await session.close()
  }
}

async function exerciseSelectOpening(
  scope: FrameLocator | Page,
  resize: (width: number) => Promise<void>,
  sync: boolean,
  verifyPolicy?: () => Promise<void>,
) {
  const trigger = scope.getByRole("combobox")
  const option = (name: string) =>
    scope.getByRole("option", { name, exact: true })
  const radio = (name: string) =>
    scope.getByRole("radio", { name, exact: true })
  const apply = scope.getByRole("button", { name: "Apply" })
  await resize(800)
  await trigger.click()
  await option("Astro").click()
  await apply.waitFor()
  await resize(390)
  if (sync) {
    await scope.getByRole("radio", { name: "Astro", checked: true }).waitFor()
    await verifyPolicy?.()
    await apply.click()
    await radio("Astro").waitFor({ state: "hidden" })
    await expect.poll(() => trigger.innerText()).toContain("Astro")
    await trigger.click()
    await radio("Astro").waitFor()
    await resize(800)
    await option("Next.js").click()
    await option("Next.js").waitFor({ state: "detached" })
    await expect.poll(() => trigger.innerText()).toContain("Next.js")
    await trigger.click()
    await option("Next.js").waitFor()
    await resize(390)
    await radio("React Router").click()
    await apply.waitFor()
    await radio("React Router").press("Escape")
    await radio("React Router").waitFor({ state: "hidden" })
    await expect.poll(() => trigger.innerText()).toContain("Next.js")
    await trigger.click()
    await radio("React Router").click()
    await radio("React Router").waitFor({ state: "hidden" })
  } else {
    await trigger.waitFor({ state: "hidden" })
    expect(await radio("Astro").count()).toBe(0)
    await resize(800)
    await expect.poll(() => trigger.innerText()).toContain("React Router")
    expect(await option("Astro").count()).toBe(0)
    await checkSelection(scope, true)
    await resize(390)
    await scope
      .getByRole("button", { name: /Astro|Choose framework/ })
      .first()
      .click()
    await scope.getByRole("radio", { name: "Astro", checked: true }).waitFor()
    await radio("Next.js").click()
    await radio("Next.js").waitFor({ state: "hidden" })
    await resize(800)
    await expect.poll(() => trigger.innerText()).toContain("Next.js")
  }
}

export async function checkStudioOpening(browser: Browser, baseUrl: string) {
  const { session, preview, page, frame } = await openStudio(
    browser,
    baseUrl,
    "?preset=drawer-popover",
  )
  try {
    await pick(page, "Content controls at base", "Select")
    const resize = async (width: number) => {
      const input = preview.getByRole("spinbutton")
      await input.click()
      await input.fill(String(width))
      await expect
        .poll(
          () => preview.locator('[data-slot="preview-telemetry"]').innerText(),
          { timeout: 5000 },
        )
        .toContain(width + " px")
    }
    await resize(800)
    await page.getByRole("button", { name: /Popover settings at md/ }).click()
    await page.getByRole("switch", { name: /Staged draft/ }).click()
    await page.keyboard.press("Escape")
    for (const sync of [true, false]) {
      if (!sync)
        await page.getByRole("switch", { name: /Sync overlay/ }).click()
      const description = page.getByText(
        sync ? /Keep the current interaction/ : /Reopen after resizing/,
      )
      await description.waitFor()
      await exerciseSelectOpening(frame, resize, sync, async () => {
        await expect
          .poll(() =>
            preview.locator('[data-slot="preview-telemetry"]').innerText(),
          )
          .toContain("Apply required now. Next opening saves immediately.")
      })
      const example = await copyExample(page)
      await example.addStyleTag({ content: await previewStyles(frame) })
      await exerciseSelectOpening(
        example,
        (width) => example.setViewportSize({ width, height: 844 }),
        sync,
      )
      await example.close()
      await page.bringToFront()
    }
    session.assertZeroErrors("Studio opening policy")
  } finally {
    await session.close()
  }
}

export async function checkStudioPointer(browser: Browser, baseUrl: string) {
  for (const coarse of [false, true]) {
    const { session, page, frame } = await openStudio(
      browser,
      baseUrl,
      "?preset=by-input-capability",
      1320,
      coarse,
    )
    try {
      const example = await copyExample(page)
      await example.addStyleTag({ content: await previewStyles(frame) })
      for (const scope of [example, frame]) {
        const save = scope.getByRole("button", {
          name: coarse ? /Tap to save draft/ : /^Save/,
        })
        await save.waitFor()
        if (coarse)
          await expect
            .poll(async () => (await save.boundingBox())?.height, {
              message:
                scope === frame ? "Preview touch target" : "Copy touch target",
            })
            .toBeGreaterThanOrEqual(44)
        const activate = () => (coarse ? save.tap() : save.press("Enter"))
        await activate()
        await scope
          .getByRole("status")
          .filter({ hasText: "Saved 1 time." })
          .waitFor()
        await activate()
        await scope
          .getByRole("status")
          .filter({ hasText: "Saved 2 times." })
          .waitFor()
      }
      await example.close()
      session.assertZeroErrors("ByInput")
    } finally {
      await session.close()
    }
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
    scope.locator(`button[data-slot-value="${value}"]`)
  await slot("11:00").click()
  const apply = scope.getByRole("button", { name: "Apply" })
  await expect.poll(() => apply.isDisabled()).toBe(true)
  await resize(800)
  await scope.locator('[data-slot="popover-content"]').waitFor()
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
  expect(await submit()).toEqual({ start: "09:00", end: "10:30" })
  await apply.click()
  await apply.waitFor({ state: "hidden" })
  expect(await submit()).toEqual({ start: "11:00", end: "12:30" })
  await resize(390)
  await opener.click()
  await slot("13:00").click()
  await scope.getByRole("button", { name: "Cancel" }).click()
  expect(await submit()).toEqual({ start: "11:00", end: "12:30" })

  await apply.waitFor({ state: "hidden" })
  await resize(800)
  await opener.press("Enter")
  await scope.locator('[data-slot="popover-content"]').waitFor()
  await slot("11:00").press("Enter")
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

type ExercisePair = (
  scope: FrameLocator | Page,
  resize: (width: number) => Promise<void>,
) => Promise<void>

async function checkPair(
  browser: Browser,
  baseUrl: string,
  preset: string,
  exercise: ExercisePair,
  configure?: (page: Page) => Promise<void>,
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
    await exercise(frame, async (width) => {
      await preview.getByRole("spinbutton").fill(String(width))
      await expect
        .poll(() =>
          preview.locator('[data-slot="preview-telemetry"]').innerText(),
        )
        .toContain(width + " px")
    })
    const example = await copyExample(page)
    await example.addStyleTag({ content: await previewStyles(frame) })
    await exercise(example, (width) =>
      example.setViewportSize({ width, height: 600 }),
    )
    await example.close()
    session.assertZeroErrors(preset)
  } finally {
    await session.close()
  }
}

export function checkStudioRange(
  browser: Browser,
  baseUrl: string,
  hidden: boolean,
) {
  return checkPair(
    browser,
    baseUrl,
    "time-range-picker",
    exerciseRange,
    hidden
      ? (page) => pick(page, "Container controls at lg", "Hidden (null)")
      : undefined,
  )
}

export function checkStudioLocalRange(
  browser: Browser,
  baseUrl: string,
  width: number,
  mode: "independent" | "hidden" | "mixed",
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
        dialog.locator(`button[data-slot-value="${value}"]`)
      const apply = dialog.getByRole("button", { name: "Apply" })
      await trigger.click()
      await slot("11:00").click()
      expect(await apply.isDisabled()).toBe(true)
      await slot("12:30").click()
      await apply.click()
      await dialog.waitFor({ state: "hidden" })
      await trigger.click()
      await expect
        .poll(() => slot("11:00").getAttribute("aria-pressed"))
        .toBe("true")
      expect(await slot("12:30").getAttribute("aria-pressed")).toBe("true")
      await slot("13:00").click()
      await dialog.getByRole("button", { name: "Cancel" }).click()
      await dialog.waitFor({ state: "hidden" })
      await trigger.click()
      expect(await slot("11:00").getAttribute("aria-pressed")).toBe("true")
      if (mode === "mixed") return
      await slot("13:00").click()
      await resize(width === 390 ? 800 : 390)
      await dialog.waitFor({ state: "hidden" })
      await resize(width)
      await trigger.click()
      expect(await slot("12:30").getAttribute("aria-pressed")).toBe("true")
      expect(await slot("13:00").getAttribute("aria-pressed")).toBe("false")
    },
    async (page) => {
      if (mode === "hidden")
        return pick(page, "Container controls at md", "Hidden (null)")
      if (mode === "mixed")
        return pick(page, "Content controls at md", "Select")
      const sync = page.getByRole("switch", { name: /Sync overlay/ })
      await sync.click()
      await expect.poll(() => sync.isChecked()).toBe(false)
      if (width === 800) {
        // Configure the tier directly. The exercise resizes both previews.
        await page.getByRole("combobox", { name: /Edit Breakpoint/ }).click()
        await page.getByRole("option", { name: /^md / }).click()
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

async function studioListVersions(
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

function centerReachable(el: Element) {
  const { x, y, width, height } = el.getBoundingClientRect()
  return (
    width > 0 &&
    height > 0 &&
    el.contains(
      el.ownerDocument.elementFromPoint(x + width / 2, y + height / 2),
    )
  )
}

function isFocused(el: Element) {
  return el.ownerDocument.activeElement === el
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

export function checkStudioCalendar(
  browser: Browser,
  baseUrl: string,
  preset: string,
) {
  return checkPair(browser, baseUrl, preset, async (scope, resize) => {
    const meeting = preset === "date-time-picker"
    const name = meeting ? "Schedule event" : "Pick a date"
    await resize(390)
    const trigger = scope.getByRole("button").first()
    await trigger.waitFor()
    if (meeting) await scope.getByText(/10:30/).first().waitFor()
    await trigger.press("Enter")
    const dialog = scope.getByRole("dialog")
    await dialog.waitFor()
    if (meeting) {
      await dialog.locator('button[data-slot-value="11:00"]').click()
    } else {
      await dialog.getByRole("button", { name: "Go to the Next Month" }).click()
      const current = dialog.locator('td[data-day="2026-07-14"] button')
      await current.press("ArrowRight")
      await expect
        .poll(() =>
          dialog.locator('td[data-day="2026-07-15"] button:focus').count(),
        )
        .toBe(1)
      await dialog.locator("button:focus").press("Enter")
    }
    await resize(1120)
    await scope.locator('[data-slot="popover-content"]').waitFor()
    expect(await scope.getByRole("dialog", { name }).count()).toBe(1)
    if (meeting) {
      expect(
        await dialog
          .locator('[data-column="hour"] [aria-selected="true"]')
          .innerText(),
      ).toBe("11")
      if (!("setViewportSize" in scope)) {
        const summary = dialog.getByTestId("adaptive-builder-staged-banner")
        expect(await summary.innerText()).toContain("11:00")
        expect(await summary.innerText()).toContain("10:30")
      }
    } else {
      await expect
        .poll(() =>
          dialog
            .locator('td[data-day="2026-07-15"][data-selected] button:focus')
            .count(),
        )
        .toBe(1)
    }
    await resize(390)
    await scope.locator('[data-slot="drawer-popup"]').waitFor()
    await dialog.getByRole("button", { name: "Apply" }).click()
    await dialog.waitFor({ state: "hidden" })
    if (meeting) {
      await expect
        .poll(() => scope.locator("body").innerText())
        .toContain("11:00")
      await resize(1120)
      await expect.poll(() => trigger.innerText()).toContain("11:00")
    }
  })
}

export function checkStudioSlots(
  browser: Browser,
  baseUrl: string,
  preset: string,
) {
  return checkPair(browser, baseUrl, preset, async (scope, resize) => {
    await resize(390)
    await scope.getByRole("button").first().click()
    const dialog = scope.getByRole("dialog")
    await dialog.waitFor()
    const slots = dialog.locator("button[data-slot-value]")
    const times = await slots.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-slot-value")),
    )
    expect([times.length, times[0], times[1], times.at(-1)]).toEqual(
      preset === "time-picker"
        ? [12, "09:00", "09:30", "14:30"]
        : [8, "09:00", "09:30", "12:30"],
    )
    await dialog.locator('button[data-slot-value="11:00"]').click()
    await dialog.getByRole("button", { name: "Apply" }).click()
    await dialog.waitFor({ state: "hidden" })
  })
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

export function checkStudioWithdrawal(
  browser: Browser,
  baseUrl: string,
  preset: "breadcrumb-collapse" | "action-bar-drawer",
) {
  return checkPair(browser, baseUrl, preset, async (scope, resize) => {
    const breadcrumb = preset === "breadcrumb-collapse"
    const opener = scope
      .getByRole("button", {
        name: breadcrumb ? /^Show .*collapsed breadcrumb/i : /actions/i,
      })
      .first()
    const drawer = scope.getByRole("dialog")
    await resize(390)
    await opener.click()
    await drawer.waitFor()
    await resize(breadcrumb ? 1150 : 800)
    await drawer.waitFor({ state: "detached" })
    if (!breadcrumb) {
      await scope.locator('[data-slot="action-bar-clear"]').click()
      await expect
        .poll(() => scope.getByRole("checkbox", { checked: true }).count())
        .toBe(0)
    }
    await resize(390)
    await opener.waitFor()
    expect(await drawer.count()).toBe(0)
    if (!breadcrumb) {
      expect(await opener.isDisabled()).toBe(true)
      await scope.getByRole("checkbox").first().click()
      await expect.poll(() => opener.isEnabled()).toBe(true)
    }
  })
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
    const select = page
      .getByRole("region", { name: "Inspector" })
      .getByRole("combobox", { name: /Overflow Surface/ })
    await select.click()
    await page.getByRole("option", { name: "Inherit", exact: false }).click()
    await expect
      .poll(() => trigger.getAttribute("aria-haspopup"))
      .toBe("dialog")
    await resize(690)
    await select.click()
    await page
      .getByRole("option", { name: "Dropdown Menu", exact: true })
      .click()
    await expect.poll(() => trigger.getAttribute("aria-haspopup")).toBe("menu")
    expect(await select.innerText()).toContain("Dropdown Menu")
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
    await select.click()
    await page
      .getByRole("option", { name: "Dropdown Menu", exact: true })
      .click()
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

async function exerciseOverflow(
  scope: FrameLocator | Page,
  navigation: boolean,
  selected: number,
  resize: (width: number) => Promise<void>,
) {
  const trigger = scope.getByRole("button", {
    name: navigation ? "More links" : "Show project ancestors",
  })
  const row = scope.getByRole("navigation", {
    name: navigation ? "Site" : "Project path",
  })
  const destination = navigation ? "SDK" : "Atlas"
  const item = (name: string) =>
    scope.getByRole("menuitem", { name, exact: true })
  const focused = async (target: Locator) => {
    await target.waitFor()
    await expect.poll(() => target.evaluate(isFocused)).toBe(true)
  }
  await resize(690)
  await trigger.waitFor()
  await expect.poll(() => row.evaluate((el) => el.clientWidth)).toBe(selected)
  await trigger.press("Enter")
  if (navigation) {
    await focused(item("Products"))
    await item("Products").press("ArrowRight")
    await focused(item("Overview"))
    await item("Overview").press("ArrowDown")
    expect(await item("SDK").getAttribute("aria-current")).toBe("page")
  } else {
    await focused(item("Projects"))
    await item("Projects").press("ArrowDown")
    expect(await row.locator('[aria-current="page"]').textContent()).toBe(
      "Settings",
    )
  }
  await focused(item(destination))
  await resize(390)
  const drawer = scope.getByRole("dialog", {
    name: navigation ? "More destinations" : "Project folders",
  })
  const link = drawer.getByRole("link", { name: destination })
  await focused(link)
  expect(await link.getAttribute("href")).toBe("#" + destination.toLowerCase())
  expect(await drawer.getByRole("link").allTextContents()).toEqual(
    navigation
      ? ["Overview", "SDK", "API", "Docs", "Pricing"]
      : ["Projects", "Atlas", "API"],
  )
  await resize(690)
  await focused(item(destination))
  if (navigation) await item("SDK").press("ArrowLeft")
  await item(navigation ? "Products" : "Atlas").press("Escape")
  await focused(trigger)
  await trigger.press("Enter")
  const first = item(navigation ? "Products" : "Projects")
  await focused(first)
  await first.press("Escape")
  await focused(trigger)
}
