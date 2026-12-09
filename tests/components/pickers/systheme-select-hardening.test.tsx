import { Profiler, useRef, useState } from "react"
import { Field } from "@base-ui/react/field"
import type { Select as SelectPrimitive } from "@base-ui/react/select"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  SysthemeSelect,
  SysthemeSelectApply,
  SysthemeSelectCancel,
  SysthemeSelectContent,
  SysthemeSelectFooter,
  SysthemeSelectGroup,
  SysthemeSelectHeader,
  SysthemeSelectItem,
  SysthemeSelectLabel,
  SysthemeSelectTitle,
  SysthemeSelectTrigger,
  SysthemeSelectValue,
} from "@/components/ui/systheme-select"
import { runAxe } from "../../setup/axe"
import { nextFrames, resetEmulation } from "../../setup/browser-helpers"
import { sheetSurface } from "@/components/ui/sheet-surface"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
})

const REGIONS = [
  { value: "us-east", label: "US East" },
  { value: "eu-west", label: "EU West" },
  { value: "ap-northeast", label: "Tokyo" },
] as const

const THREE_WAY_MAP = {
  base: "drawer",
  sm: "sheet",
  lg: "select",
} as const

describe("SysthemeSelect hardening (#212)", () => {
  it("enforces strict 4-state HTML form precedence across select, drawer, and sheet", async () => {
    for (const { width, surface } of [
      { width: 1280, surface: "select" },
      { width: 700, surface: "sheet" },
      { width: 390, surface: "drawer" },
    ] as const) {
      await page.viewport(width, 844)

      for (const formMode of [
        "undefined",
        "empty",
        "external",
        "missing",
      ] as const) {
        const formProp =
          formMode === "undefined"
            ? undefined
            : formMode === "empty"
              ? ""
              : formMode === "external"
                ? "external-select-form"
                : "missing-select-form"

        function FormMatrixHarness() {
          const inputRef = useRef<HTMLInputElement | null>(null)
          return (
            <main className="flex flex-col gap-4 p-4">
              <form
                id="external-select-form"
                data-testid={`ext-form-${surface}-${formMode}`}
              />
              <form
                id="ancestor-select-form"
                data-testid={`anc-form-${surface}-${formMode}`}
              >
                <SysthemeSelect
                  responsive={THREE_WAY_MAP}
                  name="region"
                  form={formProp}
                  required
                  inputRef={inputRef}
                  defaultValue={null}
                  items={REGIONS}
                  sheetSurface={sheetSurface}
                >
                  <SysthemeSelectTrigger
                    data-testid={`matrix-trigger-${surface}-${formMode}`}
                    aria-label="Region"
                  >
                    <SysthemeSelectValue placeholder="Choose region" />
                  </SysthemeSelectTrigger>
                  <SysthemeSelectContent>
                    <SysthemeSelectGroup>
                      {REGIONS.map((item) => (
                        <SysthemeSelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SysthemeSelectItem>
                      ))}
                    </SysthemeSelectGroup>
                  </SysthemeSelectContent>
                </SysthemeSelect>
                <button
                  type="reset"
                  data-testid={`anc-reset-${surface}-${formMode}`}
                >
                  Reset ancestor
                </button>
              </form>
              <button
                type="reset"
                form="external-select-form"
                data-testid={`ext-reset-${surface}-${formMode}`}
              >
                Reset external
              </button>
              <output data-testid={`input-form-id-${surface}-${formMode}`}>
                {inputRef.current?.form?.id ?? "none"}
              </output>
            </main>
          )
        }

        const view = await render(<FormMatrixHarness />)
        const ancForm = page
          .getByTestId(`anc-form-${surface}-${formMode}`)
          .element() as HTMLFormElement
        const extForm = page
          .getByTestId(`ext-form-${surface}-${formMode}`)
          .element() as HTMLFormElement
        const trigger = page.getByTestId(
          `matrix-trigger-${surface}-${formMode}`,
        )
        await expect.element(trigger).toHaveAttribute("data-surface", surface)

        const expectedOwner =
          formMode === "undefined"
            ? ancForm
            : formMode === "external"
              ? extForm
              : null

        // Check required checkValidity() agreement on empty required select
        expect(ancForm.checkValidity()).toBe(expectedOwner !== ancForm)
        expect(extForm.checkValidity()).toBe(expectedOwner !== extForm)

        // Check actual input.form ownership
        const formControls = Array.from(
          document.querySelectorAll<HTMLInputElement>("input"),
        ).filter((el) => el.name === "region" || el.required)
        expect(formControls.length).toBeGreaterThan(0)
        for (const control of formControls) {
          expect(control.form).toBe(expectedOwner)
        }

        // Select "EU West"
        await trigger.click()
        await page.getByRole("option", { name: "EU West" }).click()
        await expect
          .poll(() => trigger.element().getAttribute("aria-expanded"), {
            timeout: 2000,
          })
          .toBe("false")

        // Check FormData agreement across both forms
        expect(new FormData(ancForm).get("region")).toBe(
          expectedOwner === ancForm ? "eu-west" : null,
        )
        expect(new FormData(extForm).get("region")).toBe(
          expectedOwner === extForm ? "eu-west" : null,
        )
        expect(ancForm.checkValidity()).toBe(true)
        expect(extForm.checkValidity()).toBe(true)

        // Trigger ancestor <form> reset
        await page.getByTestId(`anc-reset-${surface}-${formMode}`).click()
        await nextFrames(3)

        if (expectedOwner === ancForm) {
          expect(
            trigger.element().querySelector('[data-slot="select-value"]')
              ?.textContent,
          ).toBe("Choose region")
        } else {
          expect(
            trigger.element().querySelector('[data-slot="select-value"]')
              ?.textContent,
          ).toBe("EU West")
        }

        // Trigger external <form> reset
        await page.getByTestId(`ext-reset-${surface}-${formMode}`).click()
        await nextFrames(3)

        if (expectedOwner === extForm) {
          expect(
            trigger.element().querySelector('[data-slot="select-value"]')
              ?.textContent,
          ).toBe("Choose region")
        } else if (expectedOwner === null) {
          expect(
            trigger.element().querySelector('[data-slot="select-value"]')
              ?.textContent,
          ).toBe("EU West")
        }

        await view.unmount()
      }
    }
  })

  it("serializes strictly committedValue with required/onInvalid and zero Field.Root duplicates across all 3 Surfaces", async () => {
    for (const { width, surface } of [
      { width: 1280, surface: "select" },
      { width: 700, surface: "sheet" },
      { width: 390, surface: "drawer" },
    ] as const) {
      await page.viewport(width, 844)

      for (const multiple of [false, true] as const) {
        const modeTag = multiple ? "multi" : "single"
        const view = await render(
          <main className="p-6">
            <form
              data-testid={`staged-form-${surface}-${modeTag}`}
              onSubmit={(event) => event.preventDefault()}
            >
              <Field.Root name="region">
                <SysthemeSelect
                  responsive={THREE_WAY_MAP}
                  commitMode="staged"
                  multiple={multiple}
                  name="region"
                  required
                  items={REGIONS}
                  sheetSurface={sheetSurface}
                >
                  <SysthemeSelectTrigger
                    data-testid={`staged-trigger-${surface}-${modeTag}`}
                    aria-label="Region"
                  >
                    <SysthemeSelectValue placeholder="Choose region" />
                  </SysthemeSelectTrigger>
                  <SysthemeSelectContent>
                    <SysthemeSelectGroup>
                      {REGIONS.map((item) => (
                        <SysthemeSelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SysthemeSelectItem>
                      ))}
                    </SysthemeSelectGroup>
                    <SysthemeSelectFooter>
                      <SysthemeSelectCancel />
                      <SysthemeSelectApply />
                    </SysthemeSelectFooter>
                  </SysthemeSelectContent>
                </SysthemeSelect>
              </Field.Root>
              <button
                type="submit"
                data-testid={`staged-submit-${surface}-${modeTag}`}
              >
                Submit
              </button>
            </form>
          </main>,
        )

        const formEl = page
          .getByTestId(`staged-form-${surface}-${modeTag}`)
          .element() as HTMLFormElement
        const trigger = page.getByTestId(`staged-trigger-${surface}-${modeTag}`)
        await expect.element(trigger).toHaveAttribute("data-surface", surface)
        await expect.element(trigger).toHaveAttribute("aria-required", "true")
        await expect.element(trigger).toHaveAttribute("data-required", "")

        // Empty required blocks submission and redirects focus to trigger
        expect(formEl.checkValidity()).toBe(false)
        await page.getByTestId(`staged-submit-${surface}-${modeTag}`).click()
        await nextFrames(2)
        expect(document.activeElement).toBe(trigger.element())

        // Open and stage an uncommitted option (do NOT Apply)
        await trigger.click()
        await expect.element(page.getByRole("listbox")).toBeVisible()
        await page.getByRole("option", { name: "EU West" }).click()
        await nextFrames(2)

        // Before Apply: FormData and checkValidity MUST reflect committed empty value (no draft leak, no Field.Root duplicate!)
        expect(formEl.checkValidity()).toBe(false)
        expect(new FormData(formEl).getAll("region")).toEqual(
          multiple ? [] : [""],
        )

        // Cancel -> still empty committed value
        const cancelBtn = document.querySelector<HTMLButtonElement>(
          '[data-slot="selection-commit-cancel"]',
        )!
        await userEvent.click(cancelBtn)
        await expect
          .poll(() => trigger.element().getAttribute("aria-expanded"), {
            timeout: 2000,
          })
          .toBe("false")
        expect(formEl.checkValidity()).toBe(false)
        expect(new FormData(formEl).getAll("region")).toEqual(
          multiple ? [] : [""],
        )

        // Open, select, and Apply -> now committed, valid, and ZERO duplicate inputs inside Field.Root name!
        await trigger.click()
        await expect.element(page.getByRole("listbox")).toBeVisible()
        await page.getByRole("option", { name: "EU West" }).click()
        if (multiple) {
          await page.getByRole("option", { name: "Tokyo" }).click()
        }
        const applyBtn = document.querySelector<HTMLButtonElement>(
          '[data-slot="selection-commit-apply"]',
        )!
        await userEvent.click(applyBtn)
        await expect
          .poll(() => trigger.element().getAttribute("aria-expanded"), {
            timeout: 2000,
          })
          .toBe("false")

        expect(formEl.checkValidity()).toBe(true)
        expect(new FormData(formEl).getAll("region")).toEqual(
          multiple ? ["eu-west", "ap-northeast"] : ["eu-west"],
        )

        await view.unmount()
      }
    }
  })

  it("preserves Staged Draft on ignored controlled close and silently discards on external controlled open false", async () => {
    await page.viewport(390, 844)
    const onCancel = vi.fn()
    const onValueChange = vi.fn()

    function ControlledOpenHarness() {
      const [open, setOpen] = useState(true)
      const [ignoreClose, setIgnoreClose] = useState(true)

      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="force-external-close"
            onClick={() => setOpen(false)}
          >
            Force external close
          </button>
          <button
            type="button"
            data-testid="reopen-select"
            onClick={() => setOpen(true)}
          >
            Reopen
          </button>
          <button
            type="button"
            data-testid="allow-close"
            onClick={() => setIgnoreClose(false)}
          >
            Allow close
          </button>
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            open={open}
            onOpenChange={(nextOpen) => {
              if (!nextOpen && ignoreClose) {
                return
              }
              setOpen(nextOpen)
            }}
            commitMode="staged"
            dismissPolicy="commit"
            defaultValue="us-east"
            onValueChange={onValueChange}
            onCancel={onCancel}
            items={REGIONS}
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              data-testid="controlled-open-trigger"
              aria-label="Region"
            >
              <SysthemeSelectValue placeholder="Choose region" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectGroup>
                {REGIONS.map((item) => (
                  <SysthemeSelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SysthemeSelectItem>
                ))}
              </SysthemeSelectGroup>
              <SysthemeSelectFooter>
                <SysthemeSelectCancel />
                <SysthemeSelectApply />
              </SysthemeSelectFooter>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>
      )
    }

    const view = await render(<ControlledOpenHarness />)
    await expect.element(page.getByRole("listbox")).toBeVisible()

    // Stage EU West
    await page.getByRole("option", { name: "EU West" }).click()
    await expect
      .element(page.getByRole("option", { name: "EU West" }))
      .toHaveAttribute("aria-selected", "true")

    // Press Escape while parent keeps open={true} -> draft MUST stay intact, no onCancel, no auto-commit!
    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(onCancel).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()
    await expect
      .element(page.getByRole("option", { name: "EU West" }))
      .toHaveAttribute("aria-selected", "true")

    // External parent sets open=false directly -> discards silently once (no onCancel, no onValueChange)
    ;(
      page.getByTestId("force-external-close").element() as HTMLButtonElement
    ).click()
    await expect
      .poll(() => document.querySelector('[role="listbox"]'), { timeout: 2000 })
      .toBeNull()
    expect(onCancel).not.toHaveBeenCalled()
    expect(onValueChange).not.toHaveBeenCalled()

    // Reopen -> draft was discarded, so committed "US East" is selected again
    ;(page.getByTestId("reopen-select").element() as HTMLButtonElement).click()
    await expect.element(page.getByRole("listbox")).toBeVisible()
    await expect
      .element(page.getByRole("option", { name: "US East" }))
      .toHaveAttribute("aria-selected", "true")
    await expect
      .element(page.getByRole("option", { name: "EU West" }))
      .toHaveAttribute("aria-selected", "false")

    await view.unmount()
  })

  it("syncs Title/Group/Label custom render IDs and strips nativeButton with function style on adapted Surfaces", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    await page.viewport(390, 844)

    function CustomRenderHarness() {
      const [titleMode, setTitleMode] = useState<"element" | "fn" | "default">(
        "element",
      )
      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="switch-title-fn"
            onClick={() => setTitleMode("fn")}
          >
            Fn title
          </button>
          <button
            type="button"
            data-testid="switch-title-default"
            onClick={() => setTitleMode("default")}
          >
            Default title
          </button>
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            defaultOpen
            defaultValue="us-east"
            items={REGIONS}
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              data-testid="render-parity-trigger"
              aria-label="Region"
            >
              <SysthemeSelectValue placeholder="Choose region" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectHeader>
                <SysthemeSelectTitle
                  render={
                    titleMode === "element" ? (
                      <h2 id="elem-select-title" />
                    ) : titleMode === "fn" ? (
                      (props) => <h2 {...props} id="fn-select-title" />
                    ) : undefined
                  }
                >
                  Region Title
                </SysthemeSelectTitle>
              </SysthemeSelectHeader>
              <SysthemeSelectGroup
                render={<section data-testid="custom-group" />}
                style={() => ({ paddingLeft: "10px" })}
              >
                <SysthemeSelectLabel
                  render={(props) => (
                    <h3
                      {...props}
                      id="fn-group-label"
                      data-testid="custom-group-label"
                    />
                  )}
                  style={() => ({ letterSpacing: "0.04em" })}
                >
                  Available regions
                </SysthemeSelectLabel>
                <SysthemeSelectItem
                  value="us-east"
                  nativeButton={false}
                  data-testid="custom-item-selected"
                  render={(props) => (
                    <div data-custom-item-el="yes" {...props} />
                  )}
                  style={(state) => ({
                    fontWeight: state.selected ? 700 : 400,
                  })}
                >
                  US East
                </SysthemeSelectItem>
                <SysthemeSelectItem
                  value="eu-west"
                  nativeButton={false}
                  data-testid="custom-item-unselected"
                  style={(state) => ({
                    fontWeight: state.selected ? 700 : 400,
                  })}
                >
                  EU West
                </SysthemeSelectItem>
              </SysthemeSelectGroup>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>
      )
    }

    const view = await render(<CustomRenderHarness />)
    const listbox = page.getByRole("listbox")
    await expect.element(listbox).toBeVisible()

    // Element-form Title id syncs to listbox aria-labelledby
    await expect
      .element(listbox)
      .toHaveAttribute("aria-labelledby", "elem-select-title")
    expect(document.getElementById("elem-select-title")).not.toBeNull()

    // Group + function-form Label render, style, and aria-labelledby sync
    const customGroup = page.getByTestId("custom-group")
    expect(customGroup.element().tagName.toLowerCase()).toBe("section")
    expect((customGroup.element() as HTMLElement).style.paddingLeft).toBe(
      "10px",
    )
    await expect
      .element(customGroup)
      .toHaveAttribute("aria-labelledby", "fn-group-label")
    const customLabel = page.getByTestId("custom-group-label")
    expect(customLabel.element().tagName.toLowerCase()).toBe("h3")
    expect((customLabel.element() as HTMLElement).style.letterSpacing).toBe(
      "0.04em",
    )

    // Item strips nativeButton and resolves function-form style
    const selectedItem = page.getByTestId("custom-item-selected")
    const unselectedItem = page.getByTestId("custom-item-unselected")
    expect(selectedItem.element().getAttribute("data-custom-item-el")).toBe(
      "yes",
    )
    expect(selectedItem.element().hasAttribute("nativebutton")).toBe(false)
    expect(selectedItem.element().hasAttribute("nativeButton")).toBe(false)
    expect((selectedItem.element() as HTMLElement).style.fontWeight).toBe("700")
    expect((unselectedItem.element() as HTMLElement).style.fontWeight).toBe(
      "400",
    )

    // Switch Title to function-form render -> listbox aria-labelledby updates
    ;(
      page.getByTestId("switch-title-fn").element() as HTMLButtonElement
    ).click()
    await expect
      .element(listbox)
      .toHaveAttribute("aria-labelledby", "fn-select-title")

    // Switch Title back to default -> no sticky feedback loop, aria-labelledby resolves to mounted default id!
    ;(
      page.getByTestId("switch-title-default").element() as HTMLButtonElement
    ).click()
    await expect
      .poll(() => listbox.element().getAttribute("aria-labelledby"), {
        timeout: 2000,
      })
      .not.toBe("fn-select-title")
    const defaultLabelledBy = listbox.element().getAttribute("aria-labelledby")
    expect(defaultLabelledBy).toBeTruthy()
    expect(document.getElementById(defaultLabelledBy!)).not.toBeNull()

    expect((await runAxe(document.body)).violations).toEqual([])
    expect(errorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("omits data-placeholder when selecting a null-valued option across all 3 Surfaces with zero axe violations", async () => {
    const nullItems = [
      { value: null, label: "All regions" },
      { value: "us-east", label: "US East" },
      { value: "eu-west", label: "EU West" },
    ] as const

    for (const { width, surface } of [
      { width: 1280, surface: "select" },
      { width: 700, surface: "sheet" },
      { width: 390, surface: "drawer" },
    ] as const) {
      await page.viewport(width, 844)
      const view = await render(
        <main className="p-6">
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            items={nullItems}
            defaultValue={null}
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              data-testid={`null-trigger-${surface}`}
              aria-label="Region"
            >
              <SysthemeSelectValue placeholder="Choose region" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectGroup>
                {nullItems.map((item) => (
                  <SysthemeSelectItem
                    key={String(item.value)}
                    value={item.value}
                  >
                    {item.label}
                  </SysthemeSelectItem>
                ))}
              </SysthemeSelectGroup>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>,
      )

      const trigger = page.getByTestId(`null-trigger-${surface}`)
      await expect.element(trigger).toHaveAttribute("data-surface", surface)
      const valueEl = trigger
        .element()
        .querySelector('[data-slot="select-value"]')!
      expect(valueEl.textContent).toBe("All regions")
      expect(trigger.element().hasAttribute("data-placeholder")).toBe(false)
      expect(valueEl.hasAttribute("data-placeholder")).toBe(false)

      const axeResults =
        surface === "select"
          ? await runAxe(document.body, {
              rules: { region: { enabled: false } },
            })
          : await runAxe(document.body)
      expect(axeResults.violations).toEqual([])

      await view.unmount()
    }
  })

  it("paints an opaque bg-popover background on native desktop staged SysthemeSelectFooter (#236)", async () => {
    await page.viewport(1280, 800)
    const manyItems = Array.from({ length: 24 }, (_, idx) => ({
      value: `region-${idx}`,
      label: `Cluster Region ${idx + 1}`,
    }))

    const view = await render(
      <main className="p-8">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          commitMode="staged"
          multiple
          items={manyItems}
          defaultValue={["region-0"]}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="opaque-footer-trigger"
            aria-label="Clusters"
          >
            <SysthemeSelectValue placeholder="Choose clusters" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              {manyItems.map((item) => (
                <SysthemeSelectItem key={item.value} value={item.value}>
                  {item.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
            <SysthemeSelectFooter>
              <SysthemeSelectCancel />
              <SysthemeSelectApply />
            </SysthemeSelectFooter>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )

    const trigger = page.getByTestId("opaque-footer-trigger")
    await expect.element(trigger).toHaveAttribute("data-surface", "select")
    await trigger.click()
    await expect.element(page.getByRole("listbox")).toBeVisible()

    const popup = document.querySelector<HTMLElement>(
      '[data-slot="select-content"]',
    )!
    const footer = document.querySelector<HTMLElement>(
      '[data-slot="selection-commit-footer"]',
    )!
    expect(popup).not.toBeNull()
    expect(footer).not.toBeNull()

    const popupBg = getComputedStyle(popup).backgroundColor
    const footerBg = getComputedStyle(footer).backgroundColor
    expect(footerBg).not.toBe("rgba(0, 0, 0, 0)")
    expect(footerBg).not.toBe("transparent")
    expect(footerBg).toBe(popupBg)
    expect(getComputedStyle(footer).position).toBe("sticky")

    await view.unmount()
  })

  it("maintains 0px adapted trigger geometry parity with native SelectTrigger across Breakpoints and sizes, and aligns SelectTriggerState on Drawer/Sheet (#236)", async () => {
    const view = await render(
      <main className="flex flex-col gap-4 p-8">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          items={REGIONS}
          defaultValue="eu-west"
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="geo-default"
            size="default"
            aria-label="Default trigger"
          >
            <SysthemeSelectValue placeholder="Choose region" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              {REGIONS.map((item) => (
                <SysthemeSelectItem key={item.value} value={item.value}>
                  {item.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>

        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          items={REGIONS}
          defaultValue="eu-west"
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="geo-sm"
            size="sm"
            aria-label="Small trigger"
          >
            <SysthemeSelectValue placeholder="Choose region" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              {REGIONS.map((item) => (
                <SysthemeSelectItem key={item.value} value={item.value}>
                  {item.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )

    const measure = async (width: number, surface: string) => {
      await page.viewport(width, 800)
      const defEl = page.getByTestId("geo-default")
      const smEl = page.getByTestId("geo-sm")
      await expect.element(defEl).toHaveAttribute("data-surface", surface)
      await expect.element(smEl).toHaveAttribute("data-surface", surface)
      await nextFrames(2)
      const defRect = defEl.element().getBoundingClientRect()
      const smRect = smEl.element().getBoundingClientRect()
      return {
        def: { width: defRect.width, height: defRect.height },
        sm: { width: smRect.width, height: smRect.height },
      }
    }

    const nativeGeo = await measure(1280, "select")
    const sheetGeo = await measure(700, "sheet")
    const drawerGeo = await measure(390, "drawer")

    for (const adapted of [sheetGeo, drawerGeo]) {
      expect(Math.abs(adapted.def.height - nativeGeo.def.height)).toBe(0)
      expect(Math.abs(adapted.def.width - nativeGeo.def.width)).toBe(0)
      expect(Math.abs(adapted.sm.height - nativeGeo.sm.height)).toBe(0)
      expect(Math.abs(adapted.sm.width - nativeGeo.sm.width)).toBe(0)
    }
    await view.unmount()

    // SelectTriggerState parity on Drawer and Sheet for style(state) and render(props, state)
    for (const { width, surface } of [
      { width: 390, surface: "drawer" },
      { width: 700, surface: "sheet" },
    ] as const) {
      await page.viewport(width, 800)
      const styleStates: SelectPrimitive.Trigger.State[] = []
      const renderStates: SelectPrimitive.Trigger.State[] = []

      const stateView = await render(
        <main className="p-6">
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            items={REGIONS}
            defaultValue="eu-west"
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              data-testid={`state-trigger-${surface}`}
              aria-label="State trigger"
              style={(state) => {
                styleStates.push(state)
                return { outlineOffset: state.open ? "4px" : "2px" }
              }}
              render={(props, state) => {
                renderStates.push(state)
                return <button {...props} />
              }}
            >
              <SysthemeSelectValue placeholder="Choose region" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectGroup>
                {REGIONS.map((item) => (
                  <SysthemeSelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SysthemeSelectItem>
                ))}
              </SysthemeSelectGroup>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>,
      )

      const trigger = page.getByTestId(`state-trigger-${surface}`)
      await expect.element(trigger).toHaveAttribute("data-surface", surface)

      const closedStyle = styleStates.at(-1)!
      const closedRender = renderStates.at(-1)!
      expect(closedStyle).toEqual({
        open: false,
        disabled: false,
        readOnly: false,
        popupSide: null,
        value: "eu-west",
        placeholder: false,
        valid: null,
        touched: false,
        dirty: false,
        filled: true,
        focused: false,
      })
      expect(closedRender).toEqual(closedStyle)
      expect((trigger.element() as HTMLElement).style.outlineOffset).toBe("2px")

      await trigger.click()
      await expect.element(page.getByRole("listbox")).toBeVisible()
      const openStyle = styleStates.at(-1)!
      const openRender = renderStates.at(-1)!
      expect(openStyle.open).toBe(true)
      expect(openStyle.popupSide).toBeNull()
      expect(openStyle.value).toBe("eu-west")
      expect(openRender).toEqual(openStyle)
      expect((trigger.element() as HTMLElement).style.outlineOffset).toBe("4px")

      await userEvent.keyboard("{Escape}")
      await stateView.unmount()
    }
  })

  it("re-renders only affected AdaptedSelectItem rows when toggling staged selections on Drawer and Sheet (#236)", async () => {
    const items = Array.from({ length: 8 }, (_, idx) => ({
      value: `opt-${idx}`,
      label: `Option ${idx}`,
    }))

    for (const { width, surface } of [
      { width: 390, surface: "drawer" },
      { width: 700, surface: "sheet" },
    ] as const) {
      await page.viewport(width, 844)
      const renderCounts = new Map<string, number>()

      const view = await render(
        <main className="p-4">
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            multiple
            commitMode="staged"
            items={items}
            defaultValue={["opt-0"]}
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              data-testid={`memo-trigger-${surface}`}
              aria-label="Options"
            >
              <SysthemeSelectValue placeholder="Choose options" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectGroup>
                {items.map((item) => (
                  <Profiler
                    key={item.value}
                    id={item.value}
                    onRender={(id) => {
                      renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1)
                    }}
                  >
                    <SysthemeSelectItem value={item.value}>
                      {item.label}
                    </SysthemeSelectItem>
                  </Profiler>
                ))}
              </SysthemeSelectGroup>
              <SysthemeSelectFooter>
                <SysthemeSelectCancel />
                <SysthemeSelectApply />
              </SysthemeSelectFooter>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>,
      )

      const trigger = page.getByTestId(`memo-trigger-${surface}`)
      await expect.element(trigger).toHaveAttribute("data-surface", surface)
      await trigger.click()
      await expect.element(page.getByRole("listbox")).toBeVisible()
      await nextFrames(2)

      // Click opt-4 once so it is active, then reset counters and toggle opt-4 again
      await page.getByRole("option", { name: "Option 4" }).click()
      await nextFrames(2)
      renderCounts.clear()

      await page.getByRole("option", { name: "Option 4" }).click()
      await nextFrames(2)
      expect(renderCounts.get("opt-4") ?? 0).toBeGreaterThanOrEqual(1)
      for (const item of items) {
        if (item.value !== "opt-4") {
          expect(renderCounts.get(item.value) ?? 0).toBe(0)
        }
      }

      // Now click opt-2 (opt-4 loses active highlight, opt-2 gains active + selection) -> other 6 stay untouched
      renderCounts.clear()
      await page.getByRole("option", { name: "Option 2" }).click()
      await nextFrames(2)
      expect(renderCounts.get("opt-2") ?? 0).toBeGreaterThanOrEqual(1)
      for (const item of items) {
        if (item.value !== "opt-2" && item.value !== "opt-4") {
          expect(renderCounts.get(item.value) ?? 0).toBe(0)
        }
      }

      await view.unmount()
    }
  })

  it("handles explicit empty-string option, Record object values, conditional Sheet header pe-8, and AdaptedListbox IME guards (#236)", async () => {
    // 1. Conditional Sheet header pe-8 based on showCloseButton
    await page.viewport(700, 844)
    for (const showCloseButton of [true, false] as const) {
      const sheetView = await render(
        <main className="p-4">
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            defaultOpen
            items={REGIONS}
            defaultValue="eu-west"
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger aria-label="Region">
              <SysthemeSelectValue placeholder="Choose" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent showCloseButton={showCloseButton}>
              <SysthemeSelectHeader data-testid="sheet-hdr">
                <SysthemeSelectTitle>Choose region</SysthemeSelectTitle>
              </SysthemeSelectHeader>
              <SysthemeSelectGroup>
                {REGIONS.map((item) => (
                  <SysthemeSelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SysthemeSelectItem>
                ))}
              </SysthemeSelectGroup>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>,
      )

      const header = page.getByTestId("sheet-hdr").element() as HTMLElement
      const innerWrapper = header.firstElementChild as HTMLElement
      expect(innerWrapper).not.toBeNull()
      if (showCloseButton) {
        expect(innerWrapper.className).toContain("pe-8")
      } else {
        expect(innerWrapper.className).not.toContain("pe-8")
      }
      await sheetView.unmount()
    }

    // 2. Explicit "" option and Record object value lookup in browser
    const emptyItems = [
      { value: "", label: "All regions" },
      { value: "eu-west", label: "EU West" },
    ] as const
    await page.viewport(1280, 800)
    const valView = await render(
      <main className="flex flex-col gap-4 p-4">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          items={emptyItems}
          defaultValue=""
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="empty-str-trigger"
            aria-label="Empty value select"
          >
            <SysthemeSelectValue placeholder="Choose region" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              {emptyItems.map((item) => (
                <SysthemeSelectItem key={item.value} value={item.value}>
                  {item.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>

        <SysthemeSelect<{ value: string }>
          responsive={{ base: "drawer" }}
          items={{ "eu-west": "EU West" }}
          defaultValue={{ value: "eu-west" }}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="record-obj-trigger"
            aria-label="Record object select"
          >
            <SysthemeSelectValue placeholder="Choose region" />
          </SysthemeSelectTrigger>
        </SysthemeSelect>
      </main>,
    )

    const emptyTrigger = page.getByTestId("empty-str-trigger").element()
    expect(
      emptyTrigger.querySelector('[data-slot="select-value"]')?.textContent,
    ).toBe("All regions")
    expect(emptyTrigger.hasAttribute("data-placeholder")).toBe(false)

    const recordObjTrigger = page.getByTestId("record-obj-trigger").element()
    expect(
      recordObjTrigger.querySelector('[data-slot="select-value"]')?.textContent,
    ).toBe("EU West")
    await valView.unmount()

    // 3. AdaptedListbox IME composition guard (isComposing and keyCode === 229)
    await page.viewport(390, 844)
    const onValueChange = vi.fn()
    const imeView = await render(
      <main className="p-4">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          items={REGIONS}
          defaultValue="us-east"
          onValueChange={onValueChange}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="ime-trigger"
            aria-label="IME region"
          >
            <SysthemeSelectValue placeholder="Choose region" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              {REGIONS.map((item) => (
                <SysthemeSelectItem key={item.value} value={item.value}>
                  {item.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )

    const imeTrigger = page.getByTestId("ime-trigger").element() as HTMLElement
    imeTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(page.getByRole("listbox")).toBeVisible()
    await expect
      .poll(() => document.activeElement?.textContent?.trim(), {
        timeout: 2000,
      })
      .toBe("US East")

    const activeOption = document.activeElement as HTMLElement
    const composingTypeahead = new KeyboardEvent("keydown", {
      key: "t",
      bubbles: true,
      cancelable: true,
      isComposing: true,
    })
    activeOption.dispatchEvent(composingTypeahead)
    expect(composingTypeahead.defaultPrevented).toBe(false)
    expect(document.activeElement?.textContent?.trim()).toBe("US East")

    const keyCode229Enter = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(keyCode229Enter, "keyCode", { value: 229 })
    activeOption.dispatchEvent(keyCode229Enter)
    expect(keyCode229Enter.defaultPrevented).toBe(false)
    expect(onValueChange).not.toHaveBeenCalled()

    // Normal non-IME typeahead still moves focus to Tokyo
    await userEvent.keyboard("t")
    await expect
      .poll(() => document.activeElement?.textContent?.trim(), {
        timeout: 2000,
      })
      .toBe("Tokyo")

    await imeView.unmount()
  })
})
