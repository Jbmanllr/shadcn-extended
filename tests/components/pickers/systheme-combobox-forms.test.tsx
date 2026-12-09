import { memo, Profiler, useState } from "react"
import { Field } from "@base-ui/react/field"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  SysthemeCombobox,
  SysthemeComboboxApply,
  SysthemeComboboxCancel,
  SysthemeComboboxChip,
  SysthemeComboboxChips,
  SysthemeComboboxChipsInput,
  SysthemeComboboxClear,
  SysthemeComboboxContent,
  SysthemeComboboxDescription,
  SysthemeComboboxFooter,
  SysthemeComboboxHeader,
  SysthemeComboboxInput,
  SysthemeComboboxItem,
  SysthemeComboboxList,
  SysthemeComboboxReset,
  SysthemeComboboxSearch,
  SysthemeComboboxTitle,
  SysthemeComboboxTrigger,
  SysthemeComboboxValue,
  createComboboxItems,
} from "@/components/ui/systheme-combobox"
import { useSysthemeComboboxStatic } from "@/components/ui/systheme-combobox-core"
import { runAxe } from "../../setup/axe"
import { nextFrames, resetEmulation } from "../../setup/browser-helpers"
import { sheetSurface } from "@/components/ui/sheet-surface"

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

describe("SysthemeCombobox clearCommitted, form reset, and static context isolation", () => {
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
        <SysthemeCombobox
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
          sheetSurface={sheetSurface}
        >
          <SysthemeComboboxInput
            aria-label="Framework"
            placeholder="Select framework..."
            showClear
            data-testid="f10a-trigger"
          />
          <SysthemeComboboxContent>
            <SysthemeComboboxHeader>
              <SysthemeComboboxTitle>Framework</SysthemeComboboxTitle>
            </SysthemeComboboxHeader>
            <SysthemeComboboxSearch placeholder="Filter frameworks..." />
            <SysthemeComboboxList>
              {(item: FrameworkOption) => (
                <SysthemeComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </SysthemeComboboxItem>
              )}
            </SysthemeComboboxList>
            <SysthemeComboboxFooter>
              <SysthemeComboboxApply />
            </SysthemeComboboxFooter>
          </SysthemeComboboxContent>
        </SysthemeCombobox>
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
    expect(onValueChange.mock.calls.at(-1)?.[1]).toMatchObject({
      reason: "clear-press",
    })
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
              <SysthemeCombobox
                name="framework"
                items={FRAMEWORK_ITEMS}
                defaultValue="vite"
                responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
                sheetSurface={sheetSurface}
              >
                <SysthemeComboboxInput
                  aria-label="Framework"
                  placeholder="Select framework..."
                  data-testid={`form-trigger-${surface.name}`}
                />
                <SysthemeComboboxContent>
                  <SysthemeComboboxSearch placeholder="Filter frameworks..." />
                  <SysthemeComboboxList>
                    {(item: FrameworkOption) => (
                      <SysthemeComboboxItem key={item.id} value={item.id}>
                        {item.name}
                      </SysthemeComboboxItem>
                    )}
                  </SysthemeComboboxList>
                </SysthemeComboboxContent>
              </SysthemeCombobox>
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
            <SysthemeCombobox
              name="framework"
              items={FRAMEWORK_ITEMS}
              value={value}
              onValueChange={(next) => setValue(next)}
              responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
              sheetSurface={sheetSurface}
            >
              <SysthemeComboboxInput
                aria-label="Framework"
                placeholder="Select framework..."
                data-testid="controlled-form-input"
              />
              <SysthemeComboboxContent>
                <SysthemeComboboxSearch placeholder="Filter frameworks..." />
                <SysthemeComboboxList>
                  {(item: FrameworkOption) => (
                    <SysthemeComboboxItem key={item.id} value={item.id}>
                      {item.name}
                    </SysthemeComboboxItem>
                  )}
                </SysthemeComboboxList>
              </SysthemeComboboxContent>
            </SysthemeCombobox>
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
            <SysthemeCombobox
              name="framework"
              form={targetFormId}
              items={FRAMEWORK_ITEMS}
              defaultValue="vite"
              responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
              sheetSurface={sheetSurface}
            >
              <SysthemeComboboxInput
                aria-label="Framework"
                placeholder="Select framework..."
                data-testid={`explicit-form-trigger-${surface.name}`}
              />
              <SysthemeComboboxContent>
                <SysthemeComboboxSearch placeholder="Filter frameworks..." />
                <SysthemeComboboxList>
                  {(item: FrameworkOption) => (
                    <SysthemeComboboxItem key={item.id} value={item.id}>
                      {item.name}
                    </SysthemeComboboxItem>
                  )}
                </SysthemeComboboxList>
              </SysthemeComboboxContent>
            </SysthemeCombobox>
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

  it("isolates untouched SysthemeComboboxItem from dynamic search and selection changes via SysthemeComboboxStaticContext (F-09c)", async () => {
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
          <SysthemeComboboxItem value="vite">Vite</SysthemeComboboxItem>
        </Profiler>
      )
    })

    const view = await render(
      <main className="p-4">
        <SysthemeCombobox
          multiple
          commitMode="immediate"
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer", lg: "combobox" }}
          sheetSurface={sheetSurface}
        >
          <SysthemeComboboxTrigger data-testid="f09c-trigger">
            <SysthemeComboboxValue placeholder="Pick" />
          </SysthemeComboboxTrigger>
          <SysthemeComboboxContent>
            <SysthemeComboboxSearch placeholder="Search..." />
            <SysthemeComboboxList>
              <SysthemeComboboxItem value="next">Next.js</SysthemeComboboxItem>
              <StaticViteItem />
            </SysthemeComboboxList>
          </SysthemeComboboxContent>
        </SysthemeCombobox>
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

  it("syncs Pattern A label across Drawer swap, controlled value, and async items", async () => {
    await page.viewport(375, 812) // drawer first

    function SyncHarness() {
      const [val, setVal] = useState<string | null>("vite")
      const [loadedItems, setLoadedItems] = useState<
        readonly FrameworkOption[]
      >([])
      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="load-items-btn"
            onClick={() => setLoadedItems(FRAMEWORKS)}
          >
            Load items
          </button>
          <button
            type="button"
            data-testid="set-astro-btn"
            onClick={() => setVal("astro")}
          >
            Set Astro
          </button>
          <SysthemeCombobox
            items={createComboboxItems(loadedItems, {
              getValue: (item) => item.id,
              getLabel: (item) => item.name,
            })}
            value={val}
            onValueChange={setVal}
            responsive={{ base: "drawer", lg: "combobox" }}
            sheetSurface={sheetSurface}
          >
            <SysthemeComboboxInput
              aria-label="Framework"
              placeholder="Select framework..."
              data-testid="sync-input"
            />
            <SysthemeComboboxContent>
              <SysthemeComboboxSearch placeholder="Filter..." />
              <SysthemeComboboxList>
                {(item: FrameworkOption) => (
                  <SysthemeComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </SysthemeComboboxItem>
                )}
              </SysthemeComboboxList>
            </SysthemeComboboxContent>
          </SysthemeCombobox>
        </main>
      )
    }

    const view = await render(<SyncHarness />)

    // Open Drawer, close it, then resize live Drawer -> Native combobox
    await userEvent.click(view.getByTestId("sync-input"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => queryComboboxContent()).toBeNull()

    await page.viewport(1280, 800) // live resize to combobox
    await expect
      .poll(() => view.getByTestId("sync-input").element().tagName)
      .toBe("INPUT")
    expect(
      (view.getByTestId("sync-input").element() as HTMLInputElement).value,
    ).toBe("vite")

    // Async items resolve post-mount -> display label updates automatically from "vite" -> "Vite"
    await userEvent.click(view.getByTestId("load-items-btn"))
    await expect
      .poll(
        () =>
          (view.getByTestId("sync-input").element() as HTMLInputElement).value,
      )
      .toBe("Vite")

    // External controlled value update -> display label updates automatically to "Astro"
    await userEvent.click(view.getByTestId("set-astro-btn"))
    await expect
      .poll(
        () =>
          (view.getByTestId("sync-input").element() as HTMLInputElement).value,
      )
      .toBe("Astro")

    await view.unmount()
  })

  it("opens Pattern B with empty form-dissociated filter on mount and reset", async () => {
    await page.viewport(1280, 800)

    const view = await render(
      <main className="p-4">
        <form data-testid="pattern-b-form">
          <SysthemeCombobox
            name="framework"
            defaultValue="remix"
            items={FRAMEWORK_ITEMS}
            responsive={{ base: "drawer", lg: "combobox" }}
            sheetSurface={sheetSurface}
          >
            <SysthemeComboboxTrigger data-testid="pattern-b-trigger">
              <SysthemeComboboxValue placeholder="Choose framework" />
            </SysthemeComboboxTrigger>
            <SysthemeComboboxContent>
              <SysthemeComboboxInput
                placeholder="Filter frameworks..."
                data-testid="pattern-b-search"
              />
              <SysthemeComboboxList>
                {(item: FrameworkOption) => (
                  <SysthemeComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </SysthemeComboboxItem>
                )}
              </SysthemeComboboxList>
            </SysthemeComboboxContent>
          </SysthemeCombobox>
          <button type="reset" data-testid="pattern-b-reset">
            Reset
          </button>
        </form>
      </main>,
    )

    // Initial open: filter input MUST be empty with form="" dissociation
    await userEvent.click(view.getByTestId("pattern-b-trigger"))
    const searchEl = view
      .getByTestId("pattern-b-search")
      .element() as HTMLInputElement
    expect(searchEl.value).toBe("")
    expect(searchEl.getAttribute("form")).toBe("")
    expect(searchEl.form).toBeNull()

    // Pick Astro, close, reset form, reopen -> still opens empty!
    await userEvent.click(view.getByRole("option", { name: "Astro" }))
    await expect.poll(() => queryComboboxContent()).toBeNull()
    await userEvent.click(view.getByTestId("pattern-b-reset"))
    await nextFrames(3)

    await userEvent.click(view.getByTestId("pattern-b-trigger"))
    await expect
      .poll(
        () =>
          (view.getByTestId("pattern-b-search").element() as HTMLInputElement)
            .value,
      )
      .toBe("")

    await view.unmount()
  })

  it("enforces 4-state HTML form matrix including late-mounted refs", async () => {
    await page.viewport(375, 812) // drawer

    for (const formMode of [
      "undefined-late",
      "empty",
      "external",
      "missing",
    ] as const) {
      const formProp =
        formMode === "undefined-late"
          ? undefined
          : formMode === "empty"
            ? ""
            : formMode === "external"
              ? "ext-cb-form"
              : "missing-cb-form"

      function LateFormHarness() {
        const [showControl, setShowControl] = useState(
          formMode !== "undefined-late",
        )
        return (
          <main className="p-4">
            <button
              type="button"
              data-testid={`mount-late-${formMode}`}
              onClick={() => setShowControl(true)}
            >
              Mount
            </button>
            <form id="ext-cb-form" data-testid={`ext-cb-form-${formMode}`} />
            <form id="anc-cb-form" data-testid={`anc-cb-form-${formMode}`}>
              <SysthemeCombobox
                name="framework"
                form={formProp}
                required
                items={FRAMEWORK_ITEMS}
                responsive={{ base: "drawer", lg: "combobox" }}
                sheetSurface={sheetSurface}
              >
                {showControl ? (
                  <SysthemeComboboxInput
                    aria-label="Framework"
                    placeholder="Pick..."
                    data-testid={`cb-matrix-trigger-${formMode}`}
                  />
                ) : null}
                <SysthemeComboboxContent>
                  <SysthemeComboboxSearch placeholder="Filter..." />
                  <SysthemeComboboxList>
                    {(item: FrameworkOption) => (
                      <SysthemeComboboxItem key={item.id} value={item.id}>
                        {item.name}
                      </SysthemeComboboxItem>
                    )}
                  </SysthemeComboboxList>
                </SysthemeComboboxContent>
              </SysthemeCombobox>
              <button type="reset" data-testid={`anc-cb-reset-${formMode}`}>
                Reset anc
              </button>
            </form>
            <button
              type="reset"
              form="ext-cb-form"
              data-testid={`ext-cb-reset-${formMode}`}
            >
              Reset ext
            </button>
          </main>
        )
      }

      const view = await render(<LateFormHarness />)
      if (formMode === "undefined-late") {
        await userEvent.click(view.getByTestId(`mount-late-${formMode}`))
        await nextFrames(2)
      }

      const ancForm = view
        .getByTestId(`anc-cb-form-${formMode}`)
        .element() as HTMLFormElement
      const extForm = view
        .getByTestId(`ext-cb-form-${formMode}`)
        .element() as HTMLFormElement
      const expectedOwner =
        formMode === "undefined-late"
          ? ancForm
          : formMode === "external"
            ? extForm
            : null

      expect(ancForm.checkValidity()).toBe(expectedOwner !== ancForm)
      expect(extForm.checkValidity()).toBe(expectedOwner !== extForm)

      const controls = Array.from(
        document.querySelectorAll<HTMLInputElement>("input"),
      ).filter((el) => el.name === "framework" || el.required)
      expect(controls.length).toBeGreaterThan(0)
      for (const control of controls) {
        expect(control.form).toBe(expectedOwner)
      }

      // Select Vite
      await userEvent.click(view.getByTestId(`cb-matrix-trigger-${formMode}`))
      await expect.poll(() => queryComboboxContent()).not.toBeNull()
      await userEvent.click(view.getByRole("option", { name: "Vite" }))
      await expect.poll(() => queryComboboxContent()).toBeNull()

      expect(new FormData(ancForm).get("framework")).toBe(
        expectedOwner === ancForm ? "vite" : null,
      )
      expect(new FormData(extForm).get("framework")).toBe(
        expectedOwner === extForm ? "vite" : null,
      )

      // Ancestor reset
      await userEvent.click(view.getByTestId(`anc-cb-reset-${formMode}`))
      await nextFrames(3)
      const triggerTextAfterAnc = view
        .getByTestId(`cb-matrix-trigger-${formMode}`)
        .element().textContent
      expect(triggerTextAfterAnc).toContain(
        expectedOwner === ancForm ? "Pick..." : "Vite",
      )

      // External reset
      await userEvent.click(view.getByTestId(`ext-cb-reset-${formMode}`))
      await nextFrames(3)
      const triggerTextAfterExt = view
        .getByTestId(`cb-matrix-trigger-${formMode}`)
        .element().textContent
      if (expectedOwner === extForm) {
        expect(triggerTextAfterExt).toContain("Pick...")
      } else if (expectedOwner === null) {
        expect(triggerTextAfterExt).toContain("Vite")
      }

      await view.unmount()
    }
  })

  it("serializes committedValue with required focus redirect and zero Field duplicates", async () => {
    for (const { width, surface } of [
      { width: 1280, surface: "combobox" },
      { width: 700, surface: "sheet" },
      { width: 375, surface: "drawer" },
    ] as const) {
      await page.viewport(width, 812)

      for (const multiple of [false, true] as const) {
        const tag = `${surface}-${multiple ? "multi" : "single"}`
        const view = await render(
          <main className="p-4">
            <form
              data-testid={`staged-cb-form-${tag}`}
              onSubmit={(e) => e.preventDefault()}
            >
              <Field.Root name="framework">
                <SysthemeCombobox
                  name="framework"
                  required
                  multiple={multiple}
                  commitMode="staged"
                  items={FRAMEWORK_ITEMS}
                  responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
                  sheetSurface={sheetSurface}
                >
                  <SysthemeComboboxInput
                    aria-label="Framework"
                    placeholder="Pick..."
                    data-testid={`staged-cb-trigger-${tag}`}
                  />
                  <SysthemeComboboxContent>
                    <SysthemeComboboxSearch placeholder="Filter..." />
                    <SysthemeComboboxList>
                      {(item: FrameworkOption) => (
                        <SysthemeComboboxItem key={item.id} value={item.id}>
                          {item.name}
                        </SysthemeComboboxItem>
                      )}
                    </SysthemeComboboxList>
                    <SysthemeComboboxFooter>
                      <SysthemeComboboxCancel />
                      <SysthemeComboboxApply />
                    </SysthemeComboboxFooter>
                  </SysthemeComboboxContent>
                </SysthemeCombobox>
              </Field.Root>
              <button type="submit" data-testid={`staged-cb-submit-${tag}`}>
                Submit
              </button>
            </form>
          </main>,
        )

        const formEl = view
          .getByTestId(`staged-cb-form-${tag}`)
          .element() as HTMLFormElement
        const triggerEl = view.getByTestId(`staged-cb-trigger-${tag}`).element()
        if (surface === "combobox") {
          expect(triggerEl.getAttribute("aria-required")).toBe("true")
        } else {
          expect(triggerEl.hasAttribute("aria-required")).toBe(false)
        }
        expect(triggerEl.hasAttribute("data-required")).toBe(true)

        // Submit empty required -> blocked & focus redirected to visible input/trigger!
        expect(formEl.checkValidity()).toBe(false)
        await userEvent.click(view.getByTestId(`staged-cb-submit-${tag}`))
        await nextFrames(2)
        expect(document.activeElement).toBe(triggerEl)

        // Open, stage Vite without Apply -> FormData & checkValidity stay committed (empty) with zero Field.Root duplicate!
        await userEvent.click(view.getByTestId(`staged-cb-trigger-${tag}`))
        await expect
          .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
          .toBe(surface)
        await userEvent.click(view.getByRole("option", { name: "Vite" }))
        await nextFrames(2)
        expect(formEl.checkValidity()).toBe(false)
        expect(new FormData(formEl).getAll("framework")).toEqual(
          multiple ? [] : [""],
        )

        // Cancel -> still empty committed value
        await userEvent.click(view.getByRole("button", { name: "Cancel" }))
        await expect.poll(() => queryComboboxContent()).toBeNull()
        expect(formEl.checkValidity()).toBe(false)
        expect(new FormData(formEl).getAll("framework")).toEqual(
          multiple ? [] : [""],
        )

        // Open, stage, Apply -> committed, valid, zero Field.Root duplicate!
        await userEvent.click(view.getByTestId(`staged-cb-trigger-${tag}`))
        await expect
          .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
          .toBe(surface)
        await userEvent.click(view.getByRole("option", { name: "Vite" }))
        if (multiple) {
          await userEvent.click(view.getByRole("option", { name: "Astro" }))
        }
        await userEvent.click(view.getByRole("button", { name: "Apply" }))
        await expect.poll(() => queryComboboxContent()).toBeNull()

        expect(formEl.checkValidity()).toBe(true)
        expect(new FormData(formEl).getAll("framework")).toEqual(
          multiple ? ["vite", "astro"] : ["vite"],
        )

        await view.unmount()
      }
    }
  })

  it("preserves controlled Staged Draft and honors veto without stale details", async () => {
    await page.viewport(375, 812) // drawer

    // 1. Controlled open={true} ignored close vs external open: true -> false
    const onCancel = vi.fn()
    const onControlledValueChange = vi.fn()

    function ControlledOpenHarness() {
      const [open, setOpen] = useState(true)
      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="cb-ext-close"
            onClick={() => setOpen(false)}
          >
            Ext close
          </button>
          <button
            type="button"
            data-testid="cb-ext-open"
            onClick={() => setOpen(true)}
          >
            Ext open
          </button>
          <SysthemeCombobox
            open={open}
            onOpenChange={() => {
              // Ignore dismiss requests while parent keeps open={true}
            }}
            commitMode="staged"
            dismissPolicy="commit"
            defaultValue="vite"
            onValueChange={onControlledValueChange}
            onCancel={onCancel}
            items={FRAMEWORK_ITEMS}
            responsive={{ base: "drawer", lg: "combobox" }}
            sheetSurface={sheetSurface}
          >
            <SysthemeComboboxInput
              aria-label="Framework"
              placeholder="Pick..."
            />
            <SysthemeComboboxContent>
              <SysthemeComboboxSearch placeholder="Filter..." />
              <SysthemeComboboxList>
                {(item: FrameworkOption) => (
                  <SysthemeComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </SysthemeComboboxItem>
                )}
              </SysthemeComboboxList>
              <SysthemeComboboxFooter>
                <SysthemeComboboxClear />
                <SysthemeComboboxReset />
                <SysthemeComboboxApply />
              </SysthemeComboboxFooter>
            </SysthemeComboboxContent>
          </SysthemeCombobox>
        </main>
      )
    }

    const controlledView = await render(<ControlledOpenHarness />)
    await expect.poll(() => queryComboboxContent()).not.toBeNull()
    const searchEl = controlledView.getByPlaceholder("Filter...")
    await userEvent.fill(searchEl, "as")
    await userEvent.click(controlledView.getByRole("option", { name: "Astro" }))
    expect(
      controlledView
        .getByRole("option", { name: "Astro" })
        .element()
        .getAttribute("aria-selected"),
    ).toBe("true")

    // Escape while parent keeps open={true} -> draft & search stay intact, zero onCancel / onValueChange
    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(onCancel).not.toHaveBeenCalled()
    expect(onControlledValueChange).not.toHaveBeenCalled()
    expect((searchEl.element() as HTMLInputElement).value).toBe("as")
    expect(
      controlledView
        .getByRole("option", { name: "Astro" })
        .element()
        .getAttribute("aria-selected"),
    ).toBe("true")

    // Staged Apply MUST receive eventDetails === undefined (never stale item-press ChangeEventDetails!)
    await userEvent.click(controlledView.getByRole("button", { name: "Apply" }))
    expect(onControlledValueChange).toHaveBeenCalledTimes(1)
    expect(onControlledValueChange.mock.calls[0]?.[0]).toBe("astro")
    expect(onControlledValueChange.mock.calls[0]?.[1]).toBeUndefined()

    // Stage Remix, then external open: true -> false silently discards without onCancel
    await userEvent.click(controlledView.getByPlaceholder("Filter..."))
    await userEvent.clear(controlledView.getByPlaceholder("Filter..."))
    await userEvent.click(controlledView.getByRole("option", { name: "Remix" }))
    ;(
      controlledView.getByTestId("cb-ext-close").element() as HTMLButtonElement
    ).click()
    await expect.poll(() => queryComboboxContent()).toBeNull()
    expect(onCancel).not.toHaveBeenCalled()
    expect(onControlledValueChange).toHaveBeenCalledTimes(1)

    await controlledView.unmount()

    // 2. Cancelable onValueChange veto in closed chip-remove fast-path AND immediate select()
    const vetoCalls: Array<{
      readonly val: unknown
      readonly reason: string | undefined
    }> = []
    const vetoView = await render(
      <main className="p-4">
        <SysthemeCombobox
          multiple
          commitMode="immediate"
          defaultValue={["next", "vite"]}
          items={FRAMEWORK_ITEMS}
          onValueChange={(next, details) => {
            vetoCalls.push({ val: next, reason: details?.reason })
            details?.cancel()
          }}
          responsive={{ base: "drawer", lg: "combobox" }}
          sheetSurface={sheetSurface}
        >
          <SysthemeComboboxChips>
            <SysthemeComboboxValue>
              {(values: readonly string[]) => (
                <>
                  {values.map((v) => (
                    <SysthemeComboboxChip key={v}>
                      {FRAMEWORK_ITEMS.getLabel(v)}
                    </SysthemeComboboxChip>
                  ))}
                  <SysthemeComboboxChipsInput
                    aria-label="Frameworks"
                    placeholder="Add frameworks..."
                    data-testid="veto-chips-trigger"
                  />
                </>
              )}
            </SysthemeComboboxValue>
          </SysthemeComboboxChips>
          <SysthemeComboboxContent>
            <SysthemeComboboxSearch placeholder="Filter..." />
            <SysthemeComboboxList>
              {(item: FrameworkOption) => (
                <SysthemeComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </SysthemeComboboxItem>
              )}
            </SysthemeComboboxList>
          </SysthemeComboboxContent>
        </SysthemeCombobox>
      </main>,
    )

    // Closed chip-remove veto MUST keep both chips intact!
    await userEvent.click(
      vetoView.getByRole("button", { name: "Remove Next.js" }),
    )
    await nextFrames(2)
    expect(vetoCalls.at(-1)?.reason).toBe("chip-remove-press")
    expect(
      document.querySelectorAll('[data-slot="combobox-chip"]').length,
    ).toBe(2)

    // Open and immediate select() veto MUST keep selection unchanged!
    await userEvent.click(vetoView.getByTestId("veto-chips-trigger"))
    await expect.poll(() => queryComboboxContent()).not.toBeNull()
    await userEvent.click(vetoView.getByRole("option", { name: "Astro" }))
    await nextFrames(2)
    expect(vetoCalls.at(-1)?.reason).toBe("item-press")
    expect(
      vetoView
        .getByRole("option", { name: "Astro" })
        .element()
        .getAttribute("aria-selected"),
    ).toBe("false")

    await vetoView.unmount()
  })

  it("passes WCAG 2.5.3 on ChipsInput, syncs Title ID, and avoids Trigger/Input re-renders", async () => {
    await page.viewport(375, 812) // drawer
    let triggerActionsRenders = 0
    let inputContextRenders = 0

    const OverlayActionsProbe = memo(function OverlayActionsProbe({
      onRender,
    }: {
      readonly onRender: () => void
    }) {
      useSysthemeComboboxStatic()
      onRender()
      return null
    })

    const view = await render(
      <main className="flex flex-col gap-4 p-4">
        <SysthemeCombobox
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer", lg: "combobox" }}
          sheetSurface={sheetSurface}
        >
          <OverlayActionsProbe
            onRender={() => {
              triggerActionsRenders += 1
            }}
          />
          <SysthemeComboboxTrigger data-testid="perf-trigger">
            <SysthemeComboboxValue placeholder="Pick" />
          </SysthemeComboboxTrigger>
          <SysthemeComboboxContent>
            <SysthemeComboboxHeader>
              <SysthemeComboboxTitle
                render={(props) => (
                  <h2 {...props} id="adapted-fn-combobox-title" />
                )}
              >
                Pick framework
              </SysthemeComboboxTitle>
              <SysthemeComboboxDescription>
                Choose one
              </SysthemeComboboxDescription>
            </SysthemeComboboxHeader>
            <SysthemeComboboxSearch placeholder="Search..." />
            <SysthemeComboboxList>
              {(item: FrameworkOption) => (
                <SysthemeComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </SysthemeComboboxItem>
              )}
            </SysthemeComboboxList>
          </SysthemeComboboxContent>
        </SysthemeCombobox>

        <SysthemeCombobox
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer", lg: "combobox" }}
          sheetSurface={sheetSurface}
        >
          <OverlayActionsProbe
            onRender={() => {
              inputContextRenders += 1
            }}
          />
          <SysthemeComboboxInput
            aria-label="Framework"
            placeholder="Pick framework..."
            data-testid="perf-input"
          />
          <SysthemeComboboxContent>
            <SysthemeComboboxSearch placeholder="Search input..." />
            <SysthemeComboboxList>
              {(item: FrameworkOption) => (
                <SysthemeComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </SysthemeComboboxItem>
              )}
            </SysthemeComboboxList>
          </SysthemeComboboxContent>
        </SysthemeCombobox>

        <SysthemeCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer", lg: "combobox" }}
          sheetSurface={sheetSurface}
        >
          <SysthemeComboboxChips>
            <SysthemeComboboxChipsInput
              aria-label="Frameworks"
              placeholder="Add frameworks..."
              data-testid="wcag-chips-input"
            />
          </SysthemeComboboxChips>
          <SysthemeComboboxContent>
            <SysthemeComboboxSearch placeholder="Filter chips..." />
            <SysthemeComboboxList>
              {(item: FrameworkOption) => (
                <SysthemeComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </SysthemeComboboxItem>
              )}
            </SysthemeComboboxList>
          </SysthemeComboboxContent>
        </SysthemeCombobox>
      </main>,
    )

    // WCAG 2.5.3 on adapted ChipsInput
    const chipsTrigger = view.getByTestId("wcag-chips-input").element()
    expect(chipsTrigger.getAttribute("aria-label")).toBe(
      "Frameworks: Add frameworks...",
    )
    expect((await runAxe(document.body)).violations).toEqual([])

    const triggerCountBefore = triggerActionsRenders
    await userEvent.click(view.getByTestId("perf-trigger"))
    await expect.poll(() => queryComboboxContent()).not.toBeNull()
    // Adapted Title custom render id synced to dialog aria-labelledby + stock drawer-title data-slot preserved
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.getAttribute("aria-labelledby")).toBe(
      "adapted-fn-combobox-title",
    )
    expect(
      document
        .querySelector('[data-combobox-part="title"]')
        ?.getAttribute("data-slot"),
    ).toBe("drawer-title")
    expect(
      document
        .querySelector('[data-combobox-part="header"]')
        ?.getAttribute("data-slot"),
    ).toBe("drawer-header")
    expect(
      document
        .querySelector('[data-combobox-part="description"]')
        ?.getAttribute("data-slot"),
    ).toBe("drawer-description")
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => queryComboboxContent()).toBeNull()
    expect(triggerActionsRenders).toBe(triggerCountBefore)

    const inputCountBefore = inputContextRenders
    await userEvent.click(view.getByTestId("perf-input"))
    await expect.poll(() => queryComboboxContent()).not.toBeNull()
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => queryComboboxContent()).toBeNull()
    expect(inputContextRenders).toBe(inputCountBefore)

    await view.unmount()
  })
})
