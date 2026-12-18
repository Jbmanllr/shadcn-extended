import type { Browser, FrameLocator, Page } from "playwright"
import { expect, it } from "vitest"

import { getE2eBaseUrl } from "../e2e-helpers"
import {
  checkPair,
  copyExample,
  isFocused,
  openStudio,
  pick,
  previewStyles,
} from "./harness"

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

export async function checkStudioSelect(browser: Browser, baseUrl: string) {
  const { session, preview, page, frame } = await openStudio(browser, baseUrl)
  try {
    await page.getByRole("combobox", { name: /Starting recipe/ }).click()
    await page
      .getByRole("option", { name: "Quick-edit a project", exact: true })
      .click()
    await pick(page, /^Content,/, "Select")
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

async function checkForm(
  scope: FrameLocator | Page,
  resize: (width: number) => Promise<void>,
  direct: boolean,
) {
  const widths = direct ? [1024, 375, 1024] : [375, 768, 1024, 768, 375]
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
  const fields = scope.locator('form [data-slot="field-group"]')
  const name = fields.getByLabel("Project name", { exact: true })
  const role = fields.getByLabel("Owner role", { exact: true })
  await name.waitFor()
  expect(await fields.getByRole("group").count()).toBe(2)
  expect(await fields.getByRole("status").innerText()).toContain("Enter")
  expect(await name.inputValue()).toBe("shadcn-extended Studio")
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
    const panel =
      width >= 1024
        ? '[data-slot="dialog-content"]'
        : `[data-slot="drawer-popup"][data-swipe-direction="${width < 768 ? "down" : "right"}"]`
    await scope.locator(panel).getByLabel("Project name").waitFor()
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

export async function checkStudioForm(browser: Browser, baseUrl: string) {
  const { session, preview, page, frame } = await openStudio(browser, baseUrl)
  try {
    const styles = await previewStyles(frame)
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
          // Resize without moving focus from the form to the toolbar's number input.
          const bp = width === 375 ? "base" : width === 768 ? "md" : "lg"
          await preview
            .locator(`[data-breakpoint-preset="${bp}"]`)
            .dispatchEvent("click")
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
    await pick(page, /^Content,/, "Select")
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

export function checkStudioWithdrawal(
  browser: Browser,
  baseUrl: string,
  preset: "breadcrumb-collapse" | "action-bar-drawer",
) {
  const breadcrumb = preset === "breadcrumb-collapse"
  const configure = async (page: Page) => {
    if (!breadcrumb) {
      await page
        .getByRole("button", { name: /^ActionBar settings at lg/ })
        .click()
      await page.getByText("Top", { exact: true }).click()
      await page.getByText("End", { exact: true }).click()
      await page.keyboard.press("Escape")
      return
    }
    await page.getByRole("button", { name: /^Drawer settings at sm/ }).click()
    await page.getByRole("switch", { name: "Corner close" }).click()
    await page.keyboard.press("Escape")
  }
  return checkPair(
    browser,
    baseUrl,
    preset,
    async (scope, resize) => {
      const opener = scope
        .getByRole("button", {
          name: breadcrumb ? /^Show .*collapsed breadcrumb/i : /actions/i,
        })
        .first()
      const drawer = scope.getByRole("dialog")
      await resize(390)
      await opener.click()
      await drawer.waitFor()
      if (breadcrumb) {
        const close = drawer.getByRole("button", { name: "Close", exact: true })
        expect(await close.count()).toBe(0)
        await resize(660)
        await close.waitFor()
      }
      await resize(breadcrumb ? 1150 : 800)
      await drawer.waitFor({ state: "detached" })
      if (!breadcrumb) {
        const bar = scope.locator('[data-slot="action-bar-content"]')
        for (const [width, position, anchor] of [
          [800, "bottom", "center"],
          [1100, "top", "end"],
          [800, "bottom", "center"],
        ] as const) {
          await resize(width)
          await expect
            .poll(() => bar.getAttribute("data-position"))
            .toBe(position)
          expect(await bar.getAttribute("data-anchor")).toBe(anchor)
        }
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
    },
    configure,
  )
}

export function studioFormsOverlays(getBrowser: () => Browser) {
  it("Adaptive Studio keeps the opening policy through Select resizes", async () => {
    await checkStudioOpening(getBrowser(), getE2eBaseUrl())
  })

  it.each(["breadcrumb-collapse", "action-bar-drawer"] as const)(
    "Adaptive Studio withdraws the Drawer before rendering the %s layout",
    async (preset) => {
      await checkStudioWithdrawal(getBrowser(), getE2eBaseUrl(), preset)
    },
  )

  it("Adaptive Studio staged and immediate Select in preview and copied TSX", async () => {
    await checkStudioSelect(getBrowser(), getE2eBaseUrl())
  })

  it.each(["drawer-dialog", "drawer-sheet-dialog", "drawer-popover"])(
    "Adaptive Studio preserves Close and Save through %s in preview and copy",
    async (preset) => {
      await checkStudioFormAction(getBrowser(), getE2eBaseUrl(), preset)
    },
  )

  it.each([false, true])(
    "Adaptive Studio confirms Delete exactly once and preserves Cancel in preview and copy (swap %s)",
    async (swap) => {
      await checkStudioAlert(getBrowser(), getE2eBaseUrl(), swap)
    },
  )

  it("Adaptive Studio keeps the Drilldown back action through both swaps in preview and copy", async () => {
    await checkStudioDrilldown(getBrowser(), getE2eBaseUrl())
  })

  it("Adaptive Studio project form submits the same edits after a resize", async () => {
    await checkStudioForm(getBrowser(), getE2eBaseUrl())
  })
}
