import { memo, Profiler, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  ResponsiveCombobox,
  ResponsiveComboboxApply,
  ResponsiveComboboxContent,
  ResponsiveComboboxFooter,
  ResponsiveComboboxHeader,
  ResponsiveComboboxInput,
  ResponsiveComboboxItem,
  ResponsiveComboboxList,
  ResponsiveComboboxSearch,
  ResponsiveComboboxTitle,
  ResponsiveComboboxTrigger,
  ResponsiveComboboxValue,
  createComboboxItems,
} from "@/components/ui/responsive-combobox"
import { nextFrames, resetEmulation } from "../../setup/browser-helpers"

interface FrameworkOption {
  readonly id: string
  readonly name: string
}

const FRAMEWORKS: readonly FrameworkOption[] = [
  { id: "next", name: "Next.js" },
  { id: "vite", name: "Vite" },
  { id: "astro", name: "Astro" },
  { id: "remix", name: "Remix" },
]

const FRAMEWORK_ITEMS = createComboboxItems(FRAMEWORKS, {
  getValue: (item) => item.id,
  getLabel: (item) => item.name,
})

function queryComboboxContent(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-combobox-content]")
}

afterEach(async () => {
  await resetEmulation()
})

describe("ResponsiveCombobox clearCommitted, form reset, and static context isolation", () => {
  it("routes page clearCommitted through cancelable onInputValueChange and discards active Staged Drafts in non-modal Sheet (F-10a)", async () => {
    await page.viewport(700, 812) // sheet
    const cancelInputClearRef = { current: true }
    const inputCalls: Array<{
      readonly query: string
      readonly reason: string
      readonly canceled: boolean
    }> = []
    const onValueChange = vi.fn()

    const view = await render(
      <main className="w-60 p-4">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          defaultValue="vite"
          commitMode="staged"
          modal={false}
          sheetProps={{ disablePointerDismissal: true }}
          onValueChange={onValueChange}
          onInputValueChange={(nextQuery, details) => {
            if (
              cancelInputClearRef.current &&
              details.reason === "input-clear"
            ) {
              details.cancel()
            }
            inputCalls.push({
              query: nextQuery,
              reason: details.reason,
              canceled: details.isCanceled,
            })
          }}
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxInput
            aria-label="Framework"
            placeholder="Select framework..."
            showClear
            data-testid="f10a-trigger"
          />
          <ResponsiveComboboxContent>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>Framework</ResponsiveComboboxTitle>
            </ResponsiveComboboxHeader>
            <ResponsiveComboboxSearch placeholder="Filter frameworks..." />
            <ResponsiveComboboxList>
              {(item: FrameworkOption) => (
                <ResponsiveComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </ResponsiveComboboxItem>
              )}
            </ResponsiveComboboxList>
            <ResponsiveComboboxFooter>
              <ResponsiveComboboxApply />
            </ResponsiveComboboxFooter>
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </main>,
    )

    // Open non-modal Sheet, type a query, and stage a dirty draft ("astro").
    await userEvent.click(view.getByTestId("f10a-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")

    const searchInput = view.getByPlaceholder("Filter frameworks...")
    await userEvent.fill(searchInput, "as")
    const astroOption = view.getByRole("option", { name: "Astro" })
    await userEvent.click(astroOption)
    // Staged Draft now selects "astro" inside the open Sheet.
    expect(astroOption.element().getAttribute("aria-selected")).toBe("true")
    const applyBtn = view
      .getByRole("button", { name: "Apply" })
      .element() as HTMLButtonElement

    // Click page "Clear selection" while vetoing input-clear:
    // committed value clears to null AND Staged Draft is discarded (Astro becomes unselected),
    // while search query stays "as" because onInputValueChange canceled input-clear!
    inputCalls.length = 0
    await userEvent.click(view.getByRole("button", { name: "Clear selection" }))
    await nextFrames(2)

    expect(onValueChange.mock.calls.at(-1)?.[0]).toBeNull()
    expect(onValueChange.mock.calls.at(-1)?.[1]).toBeUndefined()
    expect(astroOption.element().getAttribute("aria-selected")).toBe("false")
    expect(inputCalls).toContainEqual({
      query: "",
      reason: "input-clear",
      canceled: true,
    })
    expect((searchInput.element() as HTMLInputElement).value).toBe("as")

    // Clicking Apply now must NOT re-commit the discarded "astro" Staged Draft.
    const callsAfterClear = onValueChange.mock.calls.length
    await userEvent.click(applyBtn)
    await expect.poll(() => queryComboboxContent()).toBeNull()
    expect(onValueChange).toHaveBeenCalledTimes(callsAfterClear)

    // Re-open, select Astro, Apply, then reopen & allow input-clear on page clearCommitted.
    await userEvent.click(view.getByTestId("f10a-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")
    await userEvent.click(view.getByRole("option", { name: "Astro" }))
    await userEvent.click(view.getByRole("button", { name: "Apply" }))
    await expect.poll(() => queryComboboxContent()).toBeNull()

    await userEvent.click(view.getByTestId("f10a-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")
    await userEvent.fill(view.getByPlaceholder("Filter frameworks..."), "vi")
    cancelInputClearRef.current = false
    inputCalls.length = 0
    await userEvent.click(view.getByRole("button", { name: "Clear selection" }))
    await expect
      .poll(
        () =>
          (
            view
              .getByPlaceholder("Filter frameworks...")
              .element() as HTMLInputElement
          ).value,
      )
      .toBe("")
    expect(inputCalls).toContainEqual({
      query: "",
      reason: "input-clear",
      canceled: false,
    })

    await view.unmount()
  })

  it("restores uncontrolled defaultValue on native HTML <form> reset across combobox, drawer, and sheet while honoring prevented onReset (F-10b)", async () => {
    const surfaces = [
      { name: "combobox", width: 1280, height: 800 },
      { name: "drawer", width: 375, height: 812 },
      { name: "sheet", width: 700, height: 812 },
    ] as const

    for (const surface of surfaces) {
      await page.viewport(surface.width, surface.height)

      function FormResetHarness() {
        const [preventReset, setPreventReset] = useState(true)
        return (
          <main className="p-4">
            <button
              type="button"
              data-testid={`allow-reset-${surface.name}`}
              onClick={() => setPreventReset(false)}
            >
              Allow Reset
            </button>
            <form
              data-testid={`combobox-form-${surface.name}`}
              onReset={(event) => {
                if (preventReset) {
                  event.preventDefault()
                }
              }}
            >
              <ResponsiveCombobox
                name="framework"
                items={FRAMEWORK_ITEMS}
                defaultValue="vite"
                responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
              >
                <ResponsiveComboboxInput
                  aria-label="Framework"
                  placeholder="Select framework..."
                  data-testid={`form-trigger-${surface.name}`}
                />
                <ResponsiveComboboxContent>
                  <ResponsiveComboboxSearch placeholder="Filter frameworks..." />
                  <ResponsiveComboboxList>
                    {(item: FrameworkOption) => (
                      <ResponsiveComboboxItem key={item.id} value={item.id}>
                        {item.name}
                      </ResponsiveComboboxItem>
                    )}
                  </ResponsiveComboboxList>
                </ResponsiveComboboxContent>
              </ResponsiveCombobox>
              <button type="reset" data-testid={`form-reset-${surface.name}`}>
                Reset
              </button>
            </form>
          </main>
        )
      }

      const view = await render(<FormResetHarness />)
      const formEl = view
        .getByTestId(`combobox-form-${surface.name}`)
        .element() as HTMLFormElement

      // Initial value is "vite".
      expect(new FormData(formEl).get("framework")).toBe("vite")

      // Change selection from "vite" to "astro".
      await userEvent.click(view.getByTestId(`form-trigger-${surface.name}`))
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)
      await userEvent.click(view.getByRole("option", { name: "Astro" }))
      await expect.poll(() => queryComboboxContent()).toBeNull()
      expect(new FormData(formEl).get("framework")).toBe("astro")

      // Prevented onReset MUST keep "astro".
      await userEvent.click(view.getByTestId(`form-reset-${surface.name}`))
      await nextFrames(3)
      expect(new FormData(formEl).get("framework")).toBe("astro")

      // Unprevented reset restores defaultValue "vite" and updates FormData & display.
      await userEvent.click(view.getByTestId(`allow-reset-${surface.name}`))
      await userEvent.click(view.getByTestId(`form-reset-${surface.name}`))
      await expect
        .poll(() => new FormData(formEl).get("framework"))
        .toBe("vite")
      const triggerEl = view
        .getByTestId(`form-trigger-${surface.name}`)
        .element()
      if (surface.name === "combobox") {
        expect((triggerEl as HTMLInputElement).value).toBe("Vite")
      } else {
        expect(triggerEl.textContent).toContain("Vite")
      }

      await view.unmount()
    }
  })

  it("preserves controlled value and visible input label on native-surface <form> reset (F-10b)", async () => {
    await page.viewport(1280, 800) // combobox

    function ControlledFormResetHarness() {
      const [value, setValue] = useState<string | null>("vite")
      return (
        <main className="p-4">
          <form
            data-testid="controlled-combobox-form"
            className="flex items-start gap-4"
          >
            <ResponsiveCombobox
              name="framework"
              items={FRAMEWORK_ITEMS}
              value={value}
              onValueChange={(next) => setValue(next)}
              responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
            >
              <ResponsiveComboboxInput
                aria-label="Framework"
                placeholder="Select framework..."
                data-testid="controlled-form-input"
              />
              <ResponsiveComboboxContent>
                <ResponsiveComboboxSearch placeholder="Filter frameworks..." />
                <ResponsiveComboboxList>
                  {(item: FrameworkOption) => (
                    <ResponsiveComboboxItem key={item.id} value={item.id}>
                      {item.name}
                    </ResponsiveComboboxItem>
                  )}
                </ResponsiveComboboxList>
              </ResponsiveComboboxContent>
            </ResponsiveCombobox>
            <button type="reset" data-testid="controlled-form-reset">
              Reset
            </button>
          </form>
        </main>
      )
    }

    const view = await render(<ControlledFormResetHarness />)
    const formEl = view
      .getByTestId("controlled-combobox-form")
      .element() as HTMLFormElement
    const input = view.getByTestId("controlled-form-input")

    // Change controlled value from "vite" to "astro".
    await userEvent.click(input)
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("combobox")
    await userEvent.click(view.getByRole("option", { name: "Astro" }))
    await expect.poll(() => queryComboboxContent()).toBeNull()
    expect(new FormData(formEl).get("framework")).toBe("astro")
    expect((input.element() as HTMLInputElement).value).toBe("Astro")

    // Resetting the form MUST preserve controlled value "astro" AND visible "Astro" text.
    await userEvent.click(view.getByTestId("controlled-form-reset"))
    await nextFrames(3)
    expect(new FormData(formEl).get("framework")).toBe("astro")
    expect((input.element() as HTMLInputElement).value).toBe("Astro")

    // Even after typing a partial query, form reset restores the active controlled label "Astro".
    await userEvent.fill(input, "as")
    await userEvent.click(view.getByTestId("controlled-form-reset"))
    await expect
      .poll(() => (input.element() as HTMLInputElement).value)
      .toBe("Astro")
    expect(new FormData(formEl).get("framework")).toBe("astro")

    await view.unmount()
  })

  it("binds form reset listener to explicit form prop instead of enclosing ancestor <form> (F-10b)", async () => {
    const surfaces = [
      { name: "combobox", width: 1280, height: 800 },
      { name: "drawer", width: 375, height: 812 },
    ] as const

    for (const surface of surfaces) {
      await page.viewport(surface.width, surface.height)
      const targetFormId = `target-combobox-form-${surface.name}`

      const view = await render(
        <main className="p-4">
          <form id={targetFormId} data-testid={`target-form-${surface.name}`}>
            <button type="reset" data-testid={`target-reset-${surface.name}`}>
              Reset Target
            </button>
          </form>
          <form data-testid={`outer-form-${surface.name}`}>
            <ResponsiveCombobox
              name="framework"
              form={targetFormId}
              items={FRAMEWORK_ITEMS}
              defaultValue="vite"
              responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
            >
              <ResponsiveComboboxInput
                aria-label="Framework"
                placeholder="Select framework..."
                data-testid={`explicit-form-trigger-${surface.name}`}
              />
              <ResponsiveComboboxContent>
                <ResponsiveComboboxSearch placeholder="Filter frameworks..." />
                <ResponsiveComboboxList>
                  {(item: FrameworkOption) => (
                    <ResponsiveComboboxItem key={item.id} value={item.id}>
                      {item.name}
                    </ResponsiveComboboxItem>
                  )}
                </ResponsiveComboboxList>
              </ResponsiveComboboxContent>
            </ResponsiveCombobox>
            <button type="reset" data-testid={`outer-reset-${surface.name}`}>
              Reset Outer
            </button>
          </form>
        </main>,
      )

      const targetFormEl = view
        .getByTestId(`target-form-${surface.name}`)
        .element() as HTMLFormElement

      expect(new FormData(targetFormEl).get("framework")).toBe("vite")

      // Change selection from "vite" to "astro".
      await userEvent.click(
        view.getByTestId(`explicit-form-trigger-${surface.name}`),
      )
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)
      await userEvent.click(view.getByRole("option", { name: "Astro" }))
      await expect.poll(() => queryComboboxContent()).toBeNull()
      expect(new FormData(targetFormEl).get("framework")).toBe("astro")

      // Resetting the enclosing outer <form> MUST NOT reset this combobox.
      await userEvent.click(view.getByTestId(`outer-reset-${surface.name}`))
      await nextFrames(3)
      expect(new FormData(targetFormEl).get("framework")).toBe("astro")

      // Resetting the explicit target <form> MUST restore defaultValue "vite".
      await userEvent.click(view.getByTestId(`target-reset-${surface.name}`))
      await expect
        .poll(() => new FormData(targetFormEl).get("framework"))
        .toBe("vite")
      const triggerEl = view
        .getByTestId(`explicit-form-trigger-${surface.name}`)
        .element()
      if (surface.name === "combobox") {
        expect((triggerEl as HTMLInputElement).value).toBe("Vite")
      } else {
        expect(triggerEl.textContent).toContain("Vite")
      }

      await view.unmount()
    }
  })

  it("isolates untouched ResponsiveComboboxItem from dynamic search and selection changes via ResponsiveComboboxStaticContext (F-09c)", async () => {
    await page.viewport(375, 812) // drawer
    let viteRenderCount = 0

    const StaticViteItem = memo(function StaticViteItem() {
      return (
        <Profiler
          id="item-vite"
          onRender={() => {
            viteRenderCount += 1
          }}
        >
          <ResponsiveComboboxItem value="vite">Vite</ResponsiveComboboxItem>
        </Profiler>
      )
    })

    const view = await render(
      <main className="p-4">
        <ResponsiveCombobox
          multiple
          commitMode="immediate"
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer", lg: "combobox" }}
        >
          <ResponsiveComboboxTrigger data-testid="f09c-trigger">
            <ResponsiveComboboxValue placeholder="Pick" />
          </ResponsiveComboboxTrigger>
          <ResponsiveComboboxContent>
            <ResponsiveComboboxSearch placeholder="Search..." />
            <ResponsiveComboboxList>
              <ResponsiveComboboxItem value="next">
                Next.js
              </ResponsiveComboboxItem>
              <StaticViteItem />
            </ResponsiveComboboxList>
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </main>,
    )

    await userEvent.click(view.getByTestId("f09c-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")

    const countAfterOpen = viteRenderCount
    expect(countAfterOpen).toBeGreaterThan(0)

    // Toggling Next.js updates committedValue / committedLabel / isCommittedEmpty
    // without touching Vite -> StaticViteItem must not re-render.
    await userEvent.click(view.getByRole("option", { name: "Next.js" }))
    await nextFrames(2)
    expect(viteRenderCount).toBe(countAfterOpen)

    // Typing "e" updates hasInputValue (false -> true) while keeping both items matching
    // -> untouched StaticViteItem must not re-render.
    const searchInput = view.getByPlaceholder("Search...")
    await userEvent.fill(searchInput, "e")
    await nextFrames(2)
    expect(viteRenderCount).toBe(countAfterOpen)

    await view.unmount()
  })
})
