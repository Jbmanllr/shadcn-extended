import type { Browser, Locator } from "playwright"
import { expect, it } from "vitest"

import { getE2eBaseUrl } from "../e2e-helpers"
import {
  checkPair,
  copyExample,
  openStudio,
  pick,
  previewStyles,
} from "./harness"
import { checkReadingNavbar } from "./studio-reading"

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

export async function checkStudioCascade(browser: Browser, baseUrl: string) {
  const { session, page, frame, preview } = await openStudio(
    browser,
    baseUrl,
    "?preset=accordion-tabs",
  )
  try {
    await preview.locator('[data-breakpoint-preset="sm"]').click()
    const inspector = page.getByRole("region", { name: "Inspector" })
    expect(
      await inspector.getByRole("combobox", { name: /^Content,/ }).count(),
    ).toBe(1)
    expect(
      await inspector.getByRole("combobox", { name: /^Surface at / }).count(),
    ).toBe(6)
    const md = inspector.getByRole("combobox", { name: /^Surface at md/ })
    await md.click()
    await page.getByRole("option", { name: "Dialog", exact: true }).waitFor()
    expect(
      await page.getByRole("option", { name: /DropdownMenu/ }).count(),
    ).toBe(0)
    await page.getByRole("option", { name: "Dialog", exact: true }).click()
    await inspector
      .getByRole("combobox", { name: /^Content, Accordion → Tabs/ })
      .waitFor()
    await inspector
      .getByRole("combobox", { name: /^Surface at md: Dialog/ })
      .waitFor()
    await pick(page, /^Content,/, "Navbar")
    await inspector
      .getByRole("alert")
      .filter({ hasText: /md → Inline/ })
      .waitFor()
    await inspector.getByRole("button", { name: "Undo" }).click()
    await inspector
      .getByRole("combobox", { name: /^Content, Accordion → Tabs/ })
      .waitFor()
    await inspector
      .getByRole("combobox", { name: /^Surface at md: Dialog/ })
      .waitFor()
    await pick(page, /^Surface at md/, "Hidden (null)")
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
      .getByRole("button", { name: /Clear surface override at md/ })
      .click()
    await inspector
      .getByRole("combobox", { name: /^Surface at md: inherited from base/ })
      .waitFor()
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
        await page.getByRole("option", { name: "Compare projects" }).click()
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
      [640, "sm", "Drawer", "bottom"],
      [767, "sm", "Drawer", "bottom"],
      [768, "md", "Drawer", "right"],
      [1023, "md", "Drawer", "right"],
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
    // The iframe resizes before React replaces the wide Dialog with the Drawer.
    await expect
      .poll(() => readout.innerText())
      .toContain("375 px · base · Drawer (bottom)")
    const role = frame
      .locator('[data-slot="drawer-content"]')
      .getByLabel("Owner role")
    await role.focus()
    await role.dispatchEvent("compositionstart")
    await resize(1150)
    // Direction changes in place. Only the swap to Dialog waits for composition.
    await expect.poll(() => readout.innerText()).toContain("Drawer (right)")
    await preview.getByText(/Finish composing/).waitFor()
    await role.dispatchEvent("compositionend")
    await expect.poll(() => readout.innerText()).toContain("Dialog")
    await frame
      .locator('[data-slot="dialog-content"]')
      .getByLabel("Owner role")
      .press("Escape")
    const handle = preview.getByRole("separator", {
      name: "Resize preview width",
    })
    await handle.press("ArrowLeft")
    await expect.poll(() => input.inputValue()).toBe("1134")
    await page.getByRole("button", { name: "Reset", exact: true }).click()
    await preview.locator('[data-breakpoint-preset="sm"]').click()
    await expect
      .poll(() => readout.innerText())
      .toContain("640 px · sm · Drawer (bottom)")
    const box = (await handle.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 64, box.y + box.height / 2, {
      steps: 10,
    })
    await page.mouse.up()
    await expect
      .poll(() => readout.innerText())
      .toContain("768 px · md · Drawer (right)")
    await expect.poll(() => input.inputValue()).toBe("768")
    await page.getByRole("combobox", { name: /Starting recipe/ }).click()
    await page
      .getByRole("option", { name: "Quick-edit a project", exact: true })
      .click()
    // Let the new recipe reach the frame before the burst of resizes.
    await expect
      .poll(() => readout.innerText())
      .toContain("768 px · md · Popover")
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
    const edit = page.getByRole("button", {
      name: "Edit composition",
      exact: true,
    })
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
    const settings = page.getByRole("dialog", { name: "Edit composition" })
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
    expect(
      await settings.getByRole("combobox", { name: /^Surface at / }).count(),
    ).toBe(6)
    await settings.getByRole("combobox", { name: /^Content,/ }).tap()
    await page.getByRole("option", { name: "Navbar", exact: true }).tap()
    await settings.getByRole("button", { name: "Undo" }).tap()
    await settings
      .getByRole("combobox", { name: /^Content, Project Form/ })
      .waitFor()
    await page.setViewportSize({ width: 390, height: 320 })
    await settings.getByRole("combobox", { name: /^Surface at 2xl/ }).tap()
    await page.getByRole("option", { name: "Popover", exact: true }).tap()
    await settings
      .getByRole("combobox", { name: /^Surface at 2xl: Popover/ })
      .waitFor()
    await settings.getByRole("button", { name: "Done" }).tap()
    await edit.waitFor()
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

export function studioViewportCascade(getBrowser: () => Browser) {
  it("Adaptive Studio keeps the example alive behind phone settings and code", async () => {
    await checkStudioPhone(getBrowser(), getE2eBaseUrl())
  })

  it("Adaptive Studio reports both clipboard outcomes and exposes exact source", async () => {
    await checkStudioClipboard(getBrowser(), getE2eBaseUrl())
  })

  it("Adaptive Studio shares content across six surfaces and supports inheritance, Hidden and Undo", async () => {
    await checkStudioCascade(getBrowser(), getE2eBaseUrl())
  })

  it("Adaptive Studio preserves layout selections in the copy and preview", async () => {
    await checkStudioLayouts(getBrowser(), getE2eBaseUrl())
  })

  it("Adaptive Studio reports actual width, edges and deferred changes", async () => {
    await checkStudioViewport(getBrowser(), getE2eBaseUrl())
  })

  it("Adaptive Studio uses working pointer controls in both versions", async () => {
    await checkStudioPointer(getBrowser(), getE2eBaseUrl())
  })

  it("Adaptive Studio scrolls the Navbar and updates all three reading indicators in preview and copy", async () => {
    await checkStudioScroll(getBrowser(), getE2eBaseUrl())
  })
}
