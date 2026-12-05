import { useRef, useState } from "react"
import { Field } from "@base-ui/react/field"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  ResponsiveSelect,
  ResponsiveSelectApply,
  ResponsiveSelectCancel,
  ResponsiveSelectContent,
  ResponsiveSelectFooter,
  ResponsiveSelectGroup,
  ResponsiveSelectHeader,
  ResponsiveSelectItem,
  ResponsiveSelectLabel,
  ResponsiveSelectTitle,
  ResponsiveSelectTrigger,
  ResponsiveSelectValue,
} from "@/components/ui/responsive-select"
import { runAxe } from "../../setup/axe"
import { nextFrames, resetEmulation } from "../../setup/browser-helpers"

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

describe("ResponsiveSelect hardening (#212)", () => {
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
                <ResponsiveSelect
                  responsive={THREE_WAY_MAP}
                  name="region"
                  form={formProp}
                  required
                  inputRef={inputRef}
                  defaultValue={null}
                  items={REGIONS}
                >
                  <ResponsiveSelectTrigger
                    data-testid={`matrix-trigger-${surface}-${formMode}`}
                    aria-label="Region"
                  >
                    <ResponsiveSelectValue placeholder="Choose region" />
                  </ResponsiveSelectTrigger>
                  <ResponsiveSelectContent>
                    <ResponsiveSelectGroup>
                      {REGIONS.map((item) => (
                        <ResponsiveSelectItem
                          key={item.value}
                          value={item.value}
                        >
                          {item.label}
                        </ResponsiveSelectItem>
                      ))}
                    </ResponsiveSelectGroup>
                  </ResponsiveSelectContent>
                </ResponsiveSelect>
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
                <ResponsiveSelect
                  responsive={THREE_WAY_MAP}
                  commitMode="staged"
                  multiple={multiple}
                  name="region"
                  required
                  items={REGIONS}
                >
                  <ResponsiveSelectTrigger
                    data-testid={`staged-trigger-${surface}-${modeTag}`}
                    aria-label="Region"
                  >
                    <ResponsiveSelectValue placeholder="Choose region" />
                  </ResponsiveSelectTrigger>
                  <ResponsiveSelectContent>
                    <ResponsiveSelectGroup>
                      {REGIONS.map((item) => (
                        <ResponsiveSelectItem
                          key={item.value}
                          value={item.value}
                        >
                          {item.label}
                        </ResponsiveSelectItem>
                      ))}
                    </ResponsiveSelectGroup>
                    <ResponsiveSelectFooter>
                      <ResponsiveSelectCancel />
                      <ResponsiveSelectApply />
                    </ResponsiveSelectFooter>
                  </ResponsiveSelectContent>
                </ResponsiveSelect>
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
          <ResponsiveSelect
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
          >
            <ResponsiveSelectTrigger
              data-testid="controlled-open-trigger"
              aria-label="Region"
            >
              <ResponsiveSelectValue placeholder="Choose region" />
            </ResponsiveSelectTrigger>
            <ResponsiveSelectContent>
              <ResponsiveSelectGroup>
                {REGIONS.map((item) => (
                  <ResponsiveSelectItem key={item.value} value={item.value}>
                    {item.label}
                  </ResponsiveSelectItem>
                ))}
              </ResponsiveSelectGroup>
              <ResponsiveSelectFooter>
                <ResponsiveSelectCancel />
                <ResponsiveSelectApply />
              </ResponsiveSelectFooter>
            </ResponsiveSelectContent>
          </ResponsiveSelect>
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
          <ResponsiveSelect
            responsive={THREE_WAY_MAP}
            defaultOpen
            defaultValue="us-east"
            items={REGIONS}
          >
            <ResponsiveSelectTrigger
              data-testid="render-parity-trigger"
              aria-label="Region"
            >
              <ResponsiveSelectValue placeholder="Choose region" />
            </ResponsiveSelectTrigger>
            <ResponsiveSelectContent>
              <ResponsiveSelectHeader>
                <ResponsiveSelectTitle
                  render={
                    titleMode === "element" ? (
                      <h2 id="elem-select-title" />
                    ) : titleMode === "fn" ? (
                      (props) => <h2 {...props} id="fn-select-title" />
                    ) : undefined
                  }
                >
                  Region Title
                </ResponsiveSelectTitle>
              </ResponsiveSelectHeader>
              <ResponsiveSelectGroup
                render={<section data-testid="custom-group" />}
                style={() => ({ paddingLeft: "10px" })}
              >
                <ResponsiveSelectLabel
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
                </ResponsiveSelectLabel>
                <ResponsiveSelectItem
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
                </ResponsiveSelectItem>
                <ResponsiveSelectItem
                  value="eu-west"
                  nativeButton={false}
                  data-testid="custom-item-unselected"
                  style={(state) => ({
                    fontWeight: state.selected ? 700 : 400,
                  })}
                >
                  EU West
                </ResponsiveSelectItem>
              </ResponsiveSelectGroup>
            </ResponsiveSelectContent>
          </ResponsiveSelect>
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
          <ResponsiveSelect
            responsive={THREE_WAY_MAP}
            items={nullItems}
            defaultValue={null}
          >
            <ResponsiveSelectTrigger
              data-testid={`null-trigger-${surface}`}
              aria-label="Region"
            >
              <ResponsiveSelectValue placeholder="Choose region" />
            </ResponsiveSelectTrigger>
            <ResponsiveSelectContent>
              <ResponsiveSelectGroup>
                {nullItems.map((item) => (
                  <ResponsiveSelectItem
                    key={String(item.value)}
                    value={item.value}
                  >
                    {item.label}
                  </ResponsiveSelectItem>
                ))}
              </ResponsiveSelectGroup>
            </ResponsiveSelectContent>
          </ResponsiveSelect>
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
})
