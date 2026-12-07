import { memo, Profiler, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveCombobox,
  ResponsiveComboboxApply,
  ResponsiveComboboxCancel,
  ResponsiveComboboxChip,
  ResponsiveComboboxChips,
  ResponsiveComboboxChipsInput,
  ResponsiveComboboxClear,
  ResponsiveComboboxContent,
  ResponsiveComboboxDescription,
  ResponsiveComboboxEmpty,
  ResponsiveComboboxFooter,
  ResponsiveComboboxHeader,
  ResponsiveComboboxInput,
  ResponsiveComboboxItem,
  ResponsiveComboboxList,
  ResponsiveComboboxReset,
  ResponsiveComboboxSearch,
  ResponsiveComboboxTitle,
  ResponsiveComboboxTrigger,
  ResponsiveComboboxValue,
  createComboboxItems,
} from "@/components/ui/responsive-combobox"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateSafeAreaInsets,
  nextFrames,
  parsePx,
  pressTab,
  resetEmulation,
} from "../../setup/browser-helpers"

interface FrameworkOption {
  readonly id: string
  readonly name: string
}

const FRAMEWORKS: readonly FrameworkOption[] = [
  { id: "next", name: "Next.js" },
  { id: "vite", name: "Vite" },
  { id: "astro", name: "Astro" },
  { id: "remix", name: "Remix" },
  { id: "sveltekit", name: "SvelteKit" },
  { id: "nuxt", name: "Nuxt" },
  { id: "solid", name: "SolidStart" },
  { id: "qwik", name: "Qwik" },
]

const FRAMEWORK_ITEMS = createComboboxItems(FRAMEWORKS, {
  getValue: (item) => item.id,
  getLabel: (item) => item.name,
})

function queryComboboxContent(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-combobox-content]")
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ResponsiveCombobox input & trigger ARIA", () => {
  it("prevents uncontrolled input updates and search-clear mutations when onInputValueChange calls details.cancel() across combobox, drawer, and sheet", async () => {
    const cancelRef = { current: false }
    const calls: Array<{
      readonly query: string
      readonly reason: string
      readonly canceled: boolean
    }> = []

    function CancelableInputHarness() {
      return (
        <main className="p-4">
          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            onInputValueChange={(nextQuery, details) => {
              const shouldCancel = cancelRef.current
              if (shouldCancel) {
                details.cancel()
              }
              calls.push({
                query: nextQuery,
                reason: details.reason,
                canceled: details.isCanceled,
              })
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxTrigger
              data-testid="cancelable-trigger"
              render={<Button variant="outline" />}
            >
              <ResponsiveComboboxValue placeholder="Pick framework" />
            </ResponsiveComboboxTrigger>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxHeader>
                <ResponsiveComboboxTitle>
                  Pick framework
                </ResponsiveComboboxTitle>
              </ResponsiveComboboxHeader>
              <ResponsiveComboboxInput
                aria-label="Search framework"
                placeholder="Type query..."
                showClear
                clearSearchLabel="Clear search"
              />
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
              <ResponsiveComboboxEmpty>No results.</ResponsiveComboboxEmpty>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
        </main>
      )
    }

    const surfaces = [
      { name: "combobox", width: 1280, height: 800 },
      { name: "drawer", width: 375, height: 812 },
      { name: "sheet", width: 700, height: 812 },
    ] as const

    for (const surface of surfaces) {
      cancelRef.current = false
      calls.length = 0
      await page.viewport(surface.width, surface.height)
      const view = await render(<CancelableInputHarness />)

      await userEvent.click(view.getByTestId("cancelable-trigger"))
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)

      const input = view.getByPlaceholder("Type query...")
      await userEvent.fill(input, "vi")
      await expect
        .poll(() => (input.element() as HTMLInputElement).value)
        .toBe("vi")

      // Veto subsequent typing: input must stay "vi".
      cancelRef.current = true
      calls.length = 0
      await userEvent.click(input)
      await userEvent.keyboard("z")
      await nextFrames(2)
      expect(calls.some((c) => c.query === "viz" && c.canceled)).toBe(true)
      expect((input.element() as HTMLInputElement).value).toBe("vi")

      // Veto search-clear button: input must stay "vi".
      calls.length = 0
      await userEvent.click(view.getByRole("button", { name: "Clear search" }))
      await nextFrames(2)
      expect(calls).toContainEqual({
        query: "",
        reason: "input-clear",
        canceled: true,
      })
      expect((input.element() as HTMLInputElement).value).toBe("vi")

      // Allow search-clear button: input clears to "".
      cancelRef.current = false
      calls.length = 0
      await userEvent.click(view.getByRole("button", { name: "Clear search" }))
      await expect
        .poll(() => (input.element() as HTMLInputElement).value)
        .toBe("")
      expect(calls).toContainEqual({
        query: "",
        reason: "input-clear",
        canceled: false,
      })

      await view.unmount()
    }
  })

  it("notifies onInputValueChange('', input-clear) after adapted Drawer/Sheet exit completes and respects cancellation", async () => {
    const cancelClearRef = { current: false }
    const log: Array<string> = []

    function UncontrolledPostExitHarness() {
      return (
        <main className="p-4">
          <ResponsiveCombobox
            multiple
            items={FRAMEWORK_ITEMS}
            onInputValueChange={(nextQuery, details) => {
              if (cancelClearRef.current && details.reason === "input-clear") {
                details.cancel()
              }
              log.push(
                `input:${nextQuery}:${details.reason}:${details.isCanceled}`,
              )
            }}
            onOpenChangeComplete={(nextOpen) => {
              log.push(`complete:${nextOpen}`)
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxTrigger
              data-testid="post-exit-trigger"
              render={<Button variant="outline" />}
            >
              <ResponsiveComboboxValue placeholder="Pick frameworks" />
            </ResponsiveComboboxTrigger>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxHeader>
                <ResponsiveComboboxTitle>
                  Pick frameworks
                </ResponsiveComboboxTitle>
              </ResponsiveComboboxHeader>
              <ResponsiveComboboxInput
                aria-label="Search frameworks"
                placeholder="Filter..."
              />
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
              <ResponsiveComboboxEmpty>No matches.</ResponsiveComboboxEmpty>
              <ResponsiveComboboxFooter>
                <ResponsiveComboboxCancel />
                <ResponsiveComboboxApply />
              </ResponsiveComboboxFooter>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
        </main>
      )
    }

    function ControlledPostExitHarness() {
      const [query, setQuery] = useState("")
      return (
        <main className="p-4">
          <ResponsiveCombobox
            multiple
            items={FRAMEWORK_ITEMS}
            inputValue={query}
            onInputValueChange={(nextQuery, details) => {
              if (cancelClearRef.current && details.reason === "input-clear") {
                details.cancel()
              }
              log.push(
                `controlled-input:${nextQuery}:${details.reason}:${details.isCanceled}`,
              )
              if (!details.isCanceled) {
                setQuery(nextQuery)
              }
            }}
            onOpenChangeComplete={(nextOpen) => {
              log.push(`controlled-complete:${nextOpen}`)
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxTrigger
              data-testid="controlled-post-exit-trigger"
              render={<Button variant="outline" />}
            >
              <ResponsiveComboboxValue placeholder="Pick frameworks" />
            </ResponsiveComboboxTrigger>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxHeader>
                <ResponsiveComboboxTitle>
                  Pick frameworks
                </ResponsiveComboboxTitle>
              </ResponsiveComboboxHeader>
              <ResponsiveComboboxInput
                aria-label="Search frameworks"
                placeholder="Controlled filter..."
              />
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
              <ResponsiveComboboxFooter>
                <ResponsiveComboboxCancel />
                <ResponsiveComboboxApply />
              </ResponsiveComboboxFooter>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
          <output data-testid="controlled-query">{query}</output>
        </main>
      )
    }

    const adaptedSurfaces = [
      { name: "drawer", width: 375, height: 812 },
      { name: "sheet", width: 700, height: 812 },
    ] as const

    for (const surface of adaptedSurfaces) {
      await page.viewport(surface.width, surface.height)

      // 1. Uncontrolled: canceled reset preserves query; uncanceled reset clears query; empty close is silent.
      cancelClearRef.current = false
      log.length = 0
      const uncontrolledView = await render(<UncontrolledPostExitHarness />)

      await userEvent.click(uncontrolledView.getByTestId("post-exit-trigger"))
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)
      await userEvent.fill(uncontrolledView.getByPlaceholder("Filter..."), "vi")
      await expect
        .poll(() => document.querySelectorAll('[role="option"]').length)
        .toBe(1)

      // Cancel post-exit clear.
      cancelClearRef.current = true
      log.length = 0
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => queryComboboxContent(), { timeout: 3000 })
        .toBeNull()
      await expect.poll(() => log.includes("complete:false")).toBe(true)
      expect(log).toContain("input::input-clear:true")

      // Reopen -> query "vi" must still be preserved because input-clear was canceled.
      await userEvent.click(uncontrolledView.getByTestId("post-exit-trigger"))
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)
      expect(
        (
          uncontrolledView
            .getByPlaceholder("Filter...")
            .element() as HTMLInputElement
        ).value,
      ).toBe("vi")
      expect(document.querySelectorAll('[role="option"]').length).toBe(1)

      // Allow post-exit clear.
      cancelClearRef.current = false
      log.length = 0
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => queryComboboxContent(), { timeout: 3000 })
        .toBeNull()
      await expect.poll(() => log.includes("complete:false")).toBe(true)
      expect(log).toContain("input::input-clear:false")
      expect(log.indexOf("input::input-clear:false")).toBeLessThan(
        log.indexOf("complete:false"),
      )

      // Reopen -> query is freshly cleared to "", showing all options.
      await userEvent.click(uncontrolledView.getByTestId("post-exit-trigger"))
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)
      expect(
        (
          uncontrolledView
            .getByPlaceholder("Filter...")
            .element() as HTMLInputElement
        ).value,
      ).toBe("")
      expect(document.querySelectorAll('[role="option"]').length).toBe(
        FRAMEWORKS.length,
      )

      // Closing with an already-empty query must not fire a redundant input-clear.
      log.length = 0
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => queryComboboxContent(), { timeout: 3000 })
        .toBeNull()
      await expect.poll(() => log.includes("complete:false")).toBe(true)
      expect(log.some((entry) => entry.startsWith("input:"))).toBe(false)

      await uncontrolledView.unmount()

      // 2. Controlled inputValue: emits input-clear upon close completion (matches Native Surface "combobox" parity),
      // respects cancellation, and leaves query untouched on ignored controlled closes.
      cancelClearRef.current = true
      log.length = 0
      const controlledView = await render(<ControlledPostExitHarness />)

      await userEvent.click(
        controlledView.getByTestId("controlled-post-exit-trigger"),
      )
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)
      await userEvent.fill(
        controlledView.getByPlaceholder("Controlled filter..."),
        "as",
      )
      await expect
        .poll(
          () =>
            controlledView.getByTestId("controlled-query").element()
              .textContent,
        )
        .toBe("as")

      // Vetoed controlled input-clear preserves "as".
      log.length = 0
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => queryComboboxContent(), { timeout: 3000 })
        .toBeNull()
      await expect
        .poll(() => log.includes("controlled-complete:false"))
        .toBe(true)
      expect(log).toContain("controlled-input::input-clear:true")
      expect(
        controlledView.getByTestId("controlled-query").element().textContent,
      ).toBe("as")

      // Reopen and close without veto -> emits input-clear and clears controlled query to "".
      cancelClearRef.current = false
      await userEvent.click(
        controlledView.getByTestId("controlled-post-exit-trigger"),
      )
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)
      expect(
        (
          controlledView
            .getByPlaceholder("Controlled filter...")
            .element() as HTMLInputElement
        ).value,
      ).toBe("as")

      log.length = 0
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => queryComboboxContent(), { timeout: 3000 })
        .toBeNull()
      await expect
        .poll(() => log.includes("controlled-complete:false"))
        .toBe(true)
      expect(log).toContain("controlled-input::input-clear:false")
      await expect
        .poll(
          () =>
            controlledView.getByTestId("controlled-query").element()
              .textContent,
        )
        .toBe("")

      await controlledView.unmount()

      // Ignored controlled close (open stays true) leaves controlled query untouched.
      const ignoredLog: string[] = []
      function IgnoredControlledCloseHarness() {
        const [query, setQuery] = useState("vi")
        return (
          <main className="p-4">
            <ResponsiveCombobox
              multiple
              open={true}
              onOpenChange={() => {
                // Intentionally ignore dismissal requests
              }}
              items={FRAMEWORK_ITEMS}
              inputValue={query}
              onInputValueChange={(nextQuery, details) => {
                ignoredLog.push(`${nextQuery}:${details.reason}`)
                if (!details.isCanceled) {
                  setQuery(nextQuery)
                }
              }}
              responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
            >
              <ResponsiveComboboxTrigger render={<Button variant="outline" />}>
                <ResponsiveComboboxValue placeholder="Pick" />
              </ResponsiveComboboxTrigger>
              <ResponsiveComboboxContent>
                <ResponsiveComboboxHeader>
                  <ResponsiveComboboxTitle>Pick</ResponsiveComboboxTitle>
                </ResponsiveComboboxHeader>
                <ResponsiveComboboxInput
                  aria-label="Search frameworks"
                  placeholder="Ignored close filter…"
                />
                <ResponsiveComboboxList>
                  {(item: FrameworkOption) => (
                    <ResponsiveComboboxItem key={item.id} value={item.id}>
                      {item.name}
                    </ResponsiveComboboxItem>
                  )}
                </ResponsiveComboboxList>
              </ResponsiveComboboxContent>
            </ResponsiveCombobox>
            <output data-testid="ignored-controlled-query">{query}</output>
          </main>
        )
      }

      const ignoredView = await render(<IgnoredControlledCloseHarness />)
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)
      await userEvent.keyboard("{Escape}")
      await nextFrames(4)
      expect(queryComboboxContent()).not.toBeNull()
      expect(ignoredLog).toEqual([])
      expect(
        ignoredView.getByTestId("ignored-controlled-query").element()
          .textContent,
      ).toBe("vi")
      await ignoredView.unmount()
    }
  })

  it("omits invalid aria-readonly on all five plain button triggers while preserving data-readonly, read-only guards, and zero axe violations", async () => {
    const onOpenChange = vi.fn()

    // 1. ResponsiveComboboxTrigger on "combobox" as a plain <button> (paired with page input -> no role="combobox").
    onOpenChange.mockClear()
    await page.viewport(1280, 800)
    const nativePlainTriggerView = await render(
      <main className="p-4">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          defaultValue="vite"
          readOnly
          onOpenChange={onOpenChange}
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxInput
            aria-label="Framework"
            placeholder="Select framework..."
            showTrigger={false}
          />
          <ResponsiveComboboxTrigger
            data-testid="ro-native-plain-trigger"
            render={<Button variant="outline" />}
          >
            Toggle list
          </ResponsiveComboboxTrigger>
          <ResponsiveComboboxContent>
            <ResponsiveComboboxList>
              {(item: FrameworkOption) => (
                <ResponsiveComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </ResponsiveComboboxItem>
              )}
            </ResponsiveComboboxList>
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </main>,
    )

    const nativePlainTrigger = nativePlainTriggerView
      .getByTestId("ro-native-plain-trigger")
      .element() as HTMLButtonElement
    expect(nativePlainTrigger.getAttribute("role")).toBeNull()
    expect(nativePlainTrigger.getAttribute("aria-readonly")).toBeNull()
    expect(nativePlainTrigger.getAttribute("data-readonly")).toBe("")

    const nativePlainAxe = await runAxe(document.body)
    expect(nativePlainAxe.violations).toEqual([])

    await userEvent.click(nativePlainTrigger)
    nativePlainTrigger.focus()
    await userEvent.keyboard("{Enter}")
    await userEvent.keyboard("{ArrowDown}")
    await nextFrames(2)
    expect(queryComboboxContent()).toBeNull()
    expect(onOpenChange).not.toHaveBeenCalled()

    await nativePlainTriggerView.unmount()

    // 2–3. ResponsiveComboboxTrigger on adapted drawer and sheet (plain <button> without role="combobox").
    const adaptedTriggerSurfaces = [
      { name: "drawer", width: 375, height: 812 },
      { name: "sheet", width: 700, height: 812 },
    ] as const

    for (const surface of adaptedTriggerSurfaces) {
      onOpenChange.mockClear()
      await page.viewport(surface.width, surface.height)
      const view = await render(
        <main className="p-4">
          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            defaultValue="vite"
            readOnly
            onOpenChange={onOpenChange}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxTrigger
              data-testid="ro-button-trigger"
              render={<Button variant="outline" />}
            >
              <ResponsiveComboboxValue placeholder="Pick framework" />
            </ResponsiveComboboxTrigger>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxInput
                aria-label="Search framework"
                placeholder="Filter..."
              />
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
        </main>,
      )

      const triggerEl = view
        .getByTestId("ro-button-trigger")
        .element() as HTMLButtonElement
      expect(triggerEl.getAttribute("role")).toBeNull()
      expect(triggerEl.getAttribute("aria-readonly")).toBeNull()
      expect(triggerEl.getAttribute("data-readonly")).toBe("")

      const axeResult = await runAxe(document.body)
      expect(axeResult.violations).toEqual([])

      await userEvent.click(triggerEl)
      triggerEl.focus()
      await userEvent.keyboard("{Enter}")
      await userEvent.keyboard("{ArrowDown}")
      await nextFrames(2)
      expect(queryComboboxContent()).toBeNull()
      expect(onOpenChange).not.toHaveBeenCalled()

      await view.unmount()
    }

    // 4. ResponsiveComboboxInput adapted trigger on drawer & sheet.
    // 5. ResponsiveComboboxChipsInput adapted trigger on drawer & sheet.
    const adaptedSurfaces = [
      { name: "drawer", width: 375, height: 812 },
      { name: "sheet", width: 700, height: 812 },
    ] as const

    for (const surface of adaptedSurfaces) {
      onOpenChange.mockClear()
      await page.viewport(surface.width, surface.height)

      const inputView = await render(
        <main className="p-4">
          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            defaultValue="vite"
            readOnly
            onOpenChange={onOpenChange}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxInput
              aria-label="Framework"
              placeholder="Select framework..."
              showClear
              data-testid="ro-input-trigger"
            />
            <ResponsiveComboboxContent>
              <ResponsiveComboboxSearch placeholder="Search..." />
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
        </main>,
      )

      const inputTriggerEl = inputView
        .getByTestId("ro-input-trigger")
        .element() as HTMLButtonElement
      expect(inputTriggerEl.getAttribute("aria-readonly")).toBeNull()
      expect(inputTriggerEl.getAttribute("data-readonly")).toBe("")

      const inputAxe = await runAxe(document.body)
      expect(inputAxe.violations).toEqual([])

      const clearBtn = inputView
        .getByRole("button", { name: "Clear selection" })
        .element() as HTMLButtonElement
      expect(clearBtn.getAttribute("aria-disabled")).toBe("true")
      expect(clearBtn.tabIndex).toBe(-1)
      expect(getComputedStyle(clearBtn).pointerEvents).toBe("none")
      expect(
        Number.parseFloat(getComputedStyle(clearBtn).opacity),
      ).toBeLessThan(1)
      clearBtn.click()
      expect(inputTriggerEl.textContent).toContain("Vite")

      await userEvent.click(inputTriggerEl)
      inputTriggerEl.focus()
      await userEvent.keyboard("{Enter}")
      await nextFrames(2)
      expect(queryComboboxContent()).toBeNull()
      expect(onOpenChange).not.toHaveBeenCalled()

      await inputView.unmount()

      const chipsView = await render(
        <main className="p-4">
          <ResponsiveCombobox
            multiple
            items={FRAMEWORK_ITEMS}
            defaultValue={[]}
            readOnly
            onOpenChange={onOpenChange}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxChips>
              <ResponsiveComboboxValue>
                {(values: readonly string[]) => (
                  <>
                    {values.map((val) => (
                      <ResponsiveComboboxChip key={val}>
                        {FRAMEWORK_ITEMS.getLabel(val)}
                      </ResponsiveComboboxChip>
                    ))}
                    <ResponsiveComboboxChipsInput
                      placeholder="Add framework..."
                      data-testid="ro-chips-trigger"
                    />
                  </>
                )}
              </ResponsiveComboboxValue>
            </ResponsiveComboboxChips>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxSearch placeholder="Search..." />
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
        </main>,
      )

      const chipsTriggerEl = chipsView
        .getByTestId("ro-chips-trigger")
        .element() as HTMLButtonElement
      expect(chipsTriggerEl.getAttribute("role")).toBeNull()
      expect(chipsTriggerEl.getAttribute("aria-readonly")).toBeNull()
      expect(chipsTriggerEl.getAttribute("data-readonly")).toBe("")

      const chipsAxe = await runAxe(document.body)
      expect(chipsAxe.violations).toEqual([])

      await userEvent.click(chipsTriggerEl)
      chipsTriggerEl.focus()
      await userEvent.keyboard("{Enter}")
      await nextFrames(2)
      expect(queryComboboxContent()).toBeNull()
      expect(onOpenChange).not.toHaveBeenCalled()

      await chipsView.unmount()
    }
  })

  it("restores uncontrolled defaultValue on Reset (despite local uncontrolled state) and supports immediate-mode resetValue", async () => {
    await page.viewport(390, 844)
    const onUncontrolledChange = vi.fn()

    const uncontrolledView = await render(
      <main className="p-4">
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          defaultValue={["next"]}
          onValueChange={onUncontrolledChange}
          responsive={{ base: "drawer", lg: "combobox" }}
        >
          <ResponsiveComboboxTrigger data-testid="uncontrolled-reset-trigger">
            <ResponsiveComboboxValue placeholder="Pick frameworks" />
          </ResponsiveComboboxTrigger>
          <ResponsiveComboboxContent>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>Frameworks</ResponsiveComboboxTitle>
            </ResponsiveComboboxHeader>
            <ResponsiveComboboxInput placeholder="Filter frameworks..." />
            <ResponsiveComboboxList>
              {(item: FrameworkOption) => (
                <ResponsiveComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </ResponsiveComboboxItem>
              )}
            </ResponsiveComboboxList>
            <ResponsiveComboboxFooter>
              <ResponsiveComboboxClear />
              <ResponsiveComboboxReset />
              <ResponsiveComboboxApply />
            </ResponsiveComboboxFooter>
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </main>,
    )

    await userEvent.click(
      uncontrolledView.getByTestId("uncontrolled-reset-trigger"),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")

    // Clear draft, then click Reset -> MUST restore defaultValue ("next"), NOT stay empty!
    await userEvent.click(
      uncontrolledView.getByRole("button", { name: "Clear" }),
    )
    const resetBtn = uncontrolledView
      .getByRole("button", { name: "Reset" })
      .element() as HTMLButtonElement
    expect(resetBtn.disabled).toBe(false)
    await userEvent.click(resetBtn)
    expect(resetBtn.disabled).toBe(true)

    // Select Vite, Apply, reopen, and click Reset -> restores defaultValue ("next") in draft!
    await userEvent.click(
      uncontrolledView.getByRole("option", { name: "Vite" }),
    )
    await userEvent.click(
      uncontrolledView.getByRole("button", { name: "Apply" }),
    )
    expect(onUncontrolledChange.mock.calls.at(-1)?.[0]).toEqual([
      "next",
      "vite",
    ])
    await expect.poll(() => queryComboboxContent()).toBeNull()

    await userEvent.click(
      uncontrolledView.getByTestId("uncontrolled-reset-trigger"),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")
    const resetBtnReopened = uncontrolledView
      .getByRole("button", { name: "Reset" })
      .element() as HTMLButtonElement
    expect(resetBtnReopened.disabled).toBe(false)
    await userEvent.click(resetBtnReopened)
    await userEvent.click(
      uncontrolledView.getByRole("button", { name: "Apply" }),
    )
    expect(onUncontrolledChange.mock.calls.at(-1)?.[0]).toEqual(["next"])
    await uncontrolledView.unmount()
  })

  it("supports render on ComboboxTitle/Description with id sync and logical SheetHeader padding", async () => {
    await page.viewport(1280, 800)

    function RenderTitleHarness({
      useFnRender,
    }: {
      readonly useFnRender: boolean
    }) {
      return (
        <main className="p-4">
          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxTrigger data-testid="render-title-trigger">
              <ResponsiveComboboxValue placeholder="Pick framework" />
            </ResponsiveComboboxTrigger>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxHeader>
                <ResponsiveComboboxTitle
                  id={useFnRender ? undefined : "next-static-title"}
                  render={
                    useFnRender
                      ? (props) => (
                          <h4
                            {...props}
                            id="fn-combobox-title"
                            style={{ letterSpacing: "1px", ...props.style }}
                          />
                        )
                      : undefined
                  }
                >
                  Frameworks
                </ResponsiveComboboxTitle>
                <ResponsiveComboboxDescription render={<span />}>
                  Filter the list
                </ResponsiveComboboxDescription>
              </ResponsiveComboboxHeader>
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
        </main>
      )
    }

    const view = await render(<RenderTitleHarness useFnRender={true} />)

    await userEvent.click(view.getByTestId("render-title-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("combobox")

    const heading = document.querySelector(
      '[data-combobox-part="title"]',
    ) as HTMLElement | null
    expect(heading?.tagName).toBe("H4")
    expect(heading?.id).toBe("fn-combobox-title")
    expect(heading?.style.letterSpacing).toBe("1px")
    expect(queryComboboxContent()?.getAttribute("aria-labelledby")).toBe(
      "fn-combobox-title",
    )
    const description = document.querySelector(
      '[data-combobox-part="description"]',
    )
    expect(description?.tagName).toBe("SPAN")

    // Removing function-form render must not stay stuck on "fn-combobox-title"
    await view.rerender(<RenderTitleHarness useFnRender={false} />)
    await expect
      .poll(() => document.querySelector('[data-combobox-part="title"]')?.id)
      .toBe("next-static-title")
    expect(queryComboboxContent()?.getAttribute("aria-labelledby")).toBe(
      "next-static-title",
    )

    // Switch to Sheet and verify SheetHeader preserves stock data-slot="sheet-header" with logical pe-12
    await page.viewport(700, 800)
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")
    const sheetHeader = document.querySelector('[data-combobox-part="header"]')
    expect(sheetHeader?.getAttribute("data-slot")).toBe("sheet-header")
    expect(
      document
        .querySelector('[data-combobox-part="title"]')
        ?.getAttribute("data-slot"),
    ).toBe("sheet-title")
    expect(
      document
        .querySelector('[data-combobox-part="description"]')
        ?.getAttribute("data-slot"),
    ).toBe("sheet-description")
    expect(sheetHeader?.className).toContain("pe-12")
    expect(sheetHeader?.parentElement?.getAttribute("data-slot")).toBe(
      "responsive-picker-frame",
    )

    await view.unmount()
  })

  it("preserves ResponsiveComboboxList design padding and consumer p-4 alongside frame-owned bottom inset on Drawer and Sheet", async () => {
    await page.viewport(390, 844)
    const defaultView = await render(
      <ResponsiveCombobox<FrameworkOption>
        items={FRAMEWORKS}
        itemToStringLabel={(item) => item.name}
        itemToStringValue={(item) => item.id}
        defaultOpen
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          sm: "sheet",
        }}
      >
        <ResponsiveComboboxTrigger render={<Button variant="outline" />}>
          <ResponsiveComboboxValue placeholder="Pick framework" />
        </ResponsiveComboboxTrigger>
        <ResponsiveComboboxContent>
          <ResponsiveComboboxHeader>
            <ResponsiveComboboxTitle>Framework</ResponsiveComboboxTitle>
          </ResponsiveComboboxHeader>
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )
    await expect
      .poll(() => document.querySelector('[data-slot="combobox-list"]'))
      .not.toBeNull()
    await nextFrames(4)

    const drawerPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )!
    const drawerInner = document.querySelector<HTMLElement>(
      '[data-slot="responsive-combobox-inner"]',
    )!
    const drawerFrame = document.querySelector<HTMLElement>(
      "[data-responsive-picker-frame]",
    )!
    const listEl = document.querySelector<HTMLElement>(
      '[data-slot="combobox-list"]',
    )!
    const items = Array.from(
      listEl.querySelectorAll<HTMLElement>('[data-slot="combobox-item"]'),
    )
    expect(Number.parseFloat(getComputedStyle(listEl).paddingBottom)).toBe(8)
    expect(
      drawerPopup.getBoundingClientRect().bottom -
        items.at(-1)!.getBoundingClientRect().bottom,
    ).toBeGreaterThanOrEqual(8)

    drawerPopup.style.setProperty("--drawer-keyboard-inset", "220px")
    await nextFrames(2)
    expect(getComputedStyle(drawerInner).paddingBottom).toBe("0px")
    expect(getComputedStyle(drawerFrame).paddingBottom).toBe("220px")
    expect(getComputedStyle(listEl).paddingBottom).toBe("8px")

    // Resize to Sheet (640x844): list retains p-1 (4px) while frame owns simulated 34px safe-area
    await page.viewport(640, 844)
    await expect
      .poll(() =>
        document
          .querySelector("[data-combobox-content]")
          ?.getAttribute("data-surface"),
      )
      .toBe("sheet")
    await emulateSafeAreaInsets({ bottom: 34 })
    expect(
      getComputedStyle(
        document.querySelector("[data-responsive-picker-frame]")!,
      ).paddingBottom,
    ).toBe("34px")
    expect(
      getComputedStyle(document.querySelector('[data-slot="combobox-list"]')!)
        .paddingBottom,
    ).toBe("4px")
    await emulateSafeAreaInsets({ bottom: 0 })
    await defaultView.unmount()

    // Consumer className="p-4" override retains 16px while frame keeps 220px clearance
    await page.viewport(390, 844)
    const customView = await render(
      <ResponsiveCombobox<FrameworkOption>
        items={FRAMEWORKS}
        itemToStringLabel={(item) => item.name}
        itemToStringValue={(item) => item.id}
        defaultOpen
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
      >
        <ResponsiveComboboxTrigger render={<Button variant="outline" />}>
          <ResponsiveComboboxValue placeholder="Pick framework" />
        </ResponsiveComboboxTrigger>
        <ResponsiveComboboxContent>
          <ResponsiveComboboxList className="p-4">
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )
    await expect
      .poll(() => document.querySelector('[data-slot="combobox-list"]'))
      .not.toBeNull()
    await nextFrames(4)
    document
      .querySelector<HTMLElement>('[data-slot="drawer-popup"]')!
      .style.setProperty("--drawer-keyboard-inset", "220px")
    await nextFrames(2)
    expect(
      getComputedStyle(document.querySelector('[data-slot="combobox-list"]')!)
        .paddingBottom,
    ).toBe("16px")
    expect(
      getComputedStyle(
        document.querySelector("[data-responsive-picker-frame]")!,
      ).paddingBottom,
    ).toBe("220px")
    await customView.unmount()
  })
})

describe("ResponsiveCombobox Spec 3 hardening (Decision A3, IME 229, render isolation, coarse targets)", () => {
  it("Decision A3: closed multi-select Escape clears only typed search text, never wipes committed chips, and bubbles when empty", async () => {
    await page.viewport(1280, 800)
    const parentEscapes: string[] = []
    const valueChanges: Array<readonly string[]> = []

    function MultiEscapeHarness() {
      const [value, setValue] = useState<string[]>(["next"])
      return (
        <main
          className="p-4"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              parentEscapes.push("parent-escape")
            }
          }}
        >
          <ResponsiveCombobox
            multiple
            items={FRAMEWORK_ITEMS}
            value={value}
            onValueChange={(next) => {
              valueChanges.push(next)
              setValue(next)
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxChips>
              <ResponsiveComboboxValue>
                {(values: readonly string[]) => (
                  <>
                    {values.map((val) => (
                      <ResponsiveComboboxChip key={val}>
                        {FRAMEWORK_ITEMS.getLabel(val)}
                      </ResponsiveComboboxChip>
                    ))}
                    <ResponsiveComboboxChipsInput
                      data-testid="a3-chips-input"
                      placeholder="Add frameworks…"
                    />
                  </>
                )}
              </ResponsiveComboboxValue>
            </ResponsiveComboboxChips>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
          <output data-testid="a3-output">{value.join(",")}</output>
        </main>
      )
    }

    const view = await render(<MultiEscapeHarness />)
    const input = view.getByTestId("a3-chips-input")

    // 1. Type "vi", highlight Vite, press Enter -> selects "vite" and closes popup with focus in input.
    await userEvent.click(input)
    await userEvent.fill(input, "vi")
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("combobox")
    await userEvent.keyboard("{ArrowDown}{Enter}")
    await expect.poll(() => queryComboboxContent()).toBeNull()
    await expect
      .poll(() => view.getByTestId("a3-output").element().textContent)
      .toBe("next,vite")
    expect(document.activeElement).toBe(input.element())

    // Wait for popup unmount so Base UI's `!mounted && event.key === 'Escape'` path is armed.
    await nextFrames(6)
    parentEscapes.length = 0
    valueChanges.length = 0

    // 2. Press Escape on closed empty input -> committed chips MUST stay intact AND Escape MUST bubble!
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(view.getByTestId("a3-output").element().textContent).toBe(
      "next,vite",
    )
    expect(valueChanges).toEqual([])
    expect(parentEscapes).toEqual(["parent-escape"])

    await view.unmount()

    // 3. Closed multi-select with non-empty typed search text: first Escape clears ONLY search text and stops propagation;
    // second Escape (now empty) leaves committed chips intact and bubbles!
    const closedParentEscapes: string[] = []
    const closedValueChanges: Array<readonly string[]> = []

    function ClosedTypedEscapeHarness() {
      const [value, setValue] = useState<string[]>(["next", "vite"])
      return (
        <main
          className="p-4"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              closedParentEscapes.push("parent-escape")
            }
          }}
        >
          <ResponsiveCombobox
            multiple
            open={false}
            defaultInputValue="as"
            items={FRAMEWORK_ITEMS}
            value={value}
            onValueChange={(next) => {
              closedValueChanges.push(next)
              setValue(next)
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxChips>
              <ResponsiveComboboxValue>
                {(values: readonly string[]) => (
                  <>
                    {values.map((val) => (
                      <ResponsiveComboboxChip key={val}>
                        {FRAMEWORK_ITEMS.getLabel(val)}
                      </ResponsiveComboboxChip>
                    ))}
                    <ResponsiveComboboxChipsInput
                      data-testid="a3-closed-input"
                      placeholder="Add frameworks…"
                    />
                  </>
                )}
              </ResponsiveComboboxValue>
            </ResponsiveComboboxChips>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
          <output data-testid="a3-closed-output">{value.join(",")}</output>
        </main>
      )
    }

    const closedView = await render(<ClosedTypedEscapeHarness />)
    const closedInputEl = closedView
      .getByTestId("a3-closed-input")
      .element() as HTMLInputElement
    expect(closedInputEl.value).toBe("as")
    closedInputEl.focus()

    // First Escape clears typed text "as", stops propagation, and preserves committed chips ["next", "vite"].
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => closedInputEl.value).toBe("")
    expect(
      closedView.getByTestId("a3-closed-output").element().textContent,
    ).toBe("next,vite")
    expect(closedValueChanges).toEqual([])
    expect(closedParentEscapes).toEqual([])

    // Second Escape (now empty) preserves committed chips AND bubbles to parent!
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(
      closedView.getByTestId("a3-closed-output").element().textContent,
    ).toBe("next,vite")
    expect(closedValueChanges).toEqual([])
    expect(closedParentEscapes).toEqual(["parent-escape"])

    await closedView.unmount()
  })

  it("guards CJK IME keyCode === 229 on Escape, Enter, and Backspace across combobox, drawer, and sheet", async () => {
    const surfaces = [
      { name: "combobox", width: 1280, height: 800 },
      { name: "drawer", width: 375, height: 812 },
      { name: "sheet", width: 700, height: 812 },
    ] as const

    for (const surface of surfaces) {
      await page.viewport(surface.width, surface.height)
      const onValueChange = vi.fn()

      const view = await render(
        <main className="p-4">
          <ResponsiveCombobox
            multiple
            commitMode="immediate"
            defaultValue={["next"]}
            onValueChange={onValueChange}
            items={FRAMEWORK_ITEMS}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxChips>
              <ResponsiveComboboxValue>
                {(values: readonly string[]) => (
                  <>
                    {values.map((val) => (
                      <ResponsiveComboboxChip key={val}>
                        {FRAMEWORK_ITEMS.getLabel(val)}
                      </ResponsiveComboboxChip>
                    ))}
                    <ResponsiveComboboxChipsInput
                      data-testid={`ime-trigger-${surface.name}`}
                      placeholder="Add…"
                    />
                  </>
                )}
              </ResponsiveComboboxValue>
            </ResponsiveComboboxChips>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxHeader>
                <ResponsiveComboboxTitle>Frameworks</ResponsiveComboboxTitle>
              </ResponsiveComboboxHeader>
              <ResponsiveComboboxSearch
                data-testid={`ime-search-${surface.name}`}
                placeholder="Search…"
              />
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    {item.name}
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
        </main>,
      )

      await userEvent.click(view.getByTestId(`ime-trigger-${surface.name}`))
      await expect
        .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
        .toBe(surface.name)

      const activeInput = (
        surface.name === "combobox"
          ? view.getByTestId(`ime-trigger-${surface.name}`).element()
          : view.getByTestId(`ime-search-${surface.name}`).element()
      ) as HTMLInputElement
      activeInput.focus()

      // Highlight first option before IME Enter check.
      await userEvent.keyboard("{ArrowDown}")

      const dispatchIme229 = (key: string) => {
        const evt = new KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
        })
        Object.defineProperty(evt, "isComposing", { value: false })
        Object.defineProperty(evt, "keyCode", { value: 229 })
        activeInput.dispatchEvent(evt)
      }

      // WebKit IME Escape (isComposing=false, keyCode=229) must NOT dismiss overlay.
      dispatchIme229("Escape")
      await nextFrames(3)
      expect(queryComboboxContent()).not.toBeNull()

      // WebKit IME Enter (keyCode=229) must NOT commit highlighted option.
      dispatchIme229("Enter")
      await nextFrames(2)
      expect(onValueChange).not.toHaveBeenCalled()

      // WebKit IME Backspace (keyCode=229) must NOT delete committed chip.
      dispatchIme229("Backspace")
      await nextFrames(2)
      expect(onValueChange).not.toHaveBeenCalled()

      await view.unmount()
    }
  })

  it("avoids mount callback-ref setState cascades and isolates page chips and items during Staged Draft toggles", async () => {
    await page.viewport(1280, 800)

    // 1. Pattern A single-select initial mount: page value readout commits once (zero callback-ref setState cascade).
    let patternAValueCommits = 0
    const ProfiledPatternAValue = memo(function ProfiledPatternAValue() {
      return (
        <Profiler
          id="pattern-a-value-mount"
          onRender={() => {
            patternAValueCommits += 1
          }}
        >
          <ResponsiveComboboxValue />
        </Profiler>
      )
    })

    const patternAView = await render(
      <ResponsiveCombobox
        items={FRAMEWORK_ITEMS}
        defaultValue="vite"
        responsive={{ base: "drawer", lg: "combobox" }}
      >
        <ProfiledPatternAValue />
        <ResponsiveComboboxInput aria-label="Framework" placeholder="Pick…" />
        <ResponsiveComboboxContent>
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )
    await nextFrames(2)
    expect(patternAValueCommits).toBe(1)
    await patternAView.unmount()

    // 2. Pattern B closed initial mount: value readout commits once (zero setHasPageTrigger callback-ref setState cascade).
    let patternBValueCommits = 0
    const ProfiledPatternBValue = memo(function ProfiledPatternBValue() {
      return (
        <Profiler
          id="pattern-b-value-mount"
          onRender={() => {
            patternBValueCommits += 1
          }}
        >
          <ResponsiveComboboxValue placeholder="Pick…" />
        </Profiler>
      )
    })

    const patternBView = await render(
      <ResponsiveCombobox
        items={FRAMEWORK_ITEMS}
        defaultValue="remix"
        responsive={{ base: "drawer", lg: "combobox" }}
      >
        <ResponsiveComboboxTrigger>
          <ProfiledPatternBValue />
        </ResponsiveComboboxTrigger>
        <ResponsiveComboboxContent>
          <ResponsiveComboboxInput aria-label="Search" placeholder="Filter…" />
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )
    await nextFrames(2)
    expect(patternBValueCommits).toBe(1)
    await patternBView.unmount()

    // 3. Staged Drawer multi-select: toggling draft options & typing must NOT re-render page chips or unrelated memoized items.
    await page.viewport(375, 812)
    let pageValueRenderCount = 0
    let pageChipBodyRenders = 0
    let pageChipTreeRenders = 0
    let unrelatedItemRenders = 0

    function PageChipLabel({ label }: { readonly label: string }) {
      pageChipBodyRenders += 1
      return <>{label}</>
    }

    const ProfiledPageChip = memo(function ProfiledPageChip({
      label,
    }: {
      readonly label: string
    }) {
      return (
        <Profiler
          id={`page-chip-${label}`}
          onRender={() => {
            pageChipTreeRenders += 1
          }}
        >
          <ResponsiveComboboxChip>
            <PageChipLabel label={label} />
          </ResponsiveComboboxChip>
        </Profiler>
      )
    })

    const ProfiledUnrelatedItem = memo(function ProfiledUnrelatedItem() {
      return (
        <Profiler
          id="unrelated-item-remix"
          onRender={() => {
            unrelatedItemRenders += 1
          }}
        >
          <ResponsiveComboboxItem value="remix">Remix</ResponsiveComboboxItem>
        </Profiler>
      )
    })

    const stagedView = await render(
      <main className="p-4">
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          defaultValue={["next"]}
          responsive={{ base: "drawer", lg: "combobox" }}
        >
          <ResponsiveComboboxChips>
            <ResponsiveComboboxValue>
              {(values: readonly string[]) => {
                pageValueRenderCount += 1
                return (
                  <>
                    {values.map((val) => (
                      <ProfiledPageChip
                        key={val}
                        label={FRAMEWORK_ITEMS.getLabel(val)}
                      />
                    ))}
                    <ResponsiveComboboxChipsInput
                      data-testid="staged-iso-trigger"
                      placeholder="Add…"
                    />
                  </>
                )
              }}
            </ResponsiveComboboxValue>
          </ResponsiveComboboxChips>
          <ResponsiveComboboxContent>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>Frameworks</ResponsiveComboboxTitle>
            </ResponsiveComboboxHeader>
            <ResponsiveComboboxSearch placeholder="Search…" />
            <ResponsiveComboboxList>
              <ResponsiveComboboxItem value="next">
                Next.js
              </ResponsiveComboboxItem>
              <ResponsiveComboboxItem value="vite">Vite</ResponsiveComboboxItem>
              <ResponsiveComboboxItem value="astro">
                Astro
              </ResponsiveComboboxItem>
              <ProfiledUnrelatedItem />
            </ResponsiveComboboxList>
            <ResponsiveComboboxFooter>
              <ResponsiveComboboxCancel />
              <ResponsiveComboboxApply />
            </ResponsiveComboboxFooter>
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </main>,
    )

    await userEvent.click(stagedView.getByTestId("staged-iso-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")
    await nextFrames(2)

    const valueCallsBeforeToggle = pageValueRenderCount
    const chipBodyBeforeToggle = pageChipBodyRenders
    const itemsBeforeToggle = unrelatedItemRenders

    // First toggle (clean -> dirty) and second toggle (dirty -> dirty)
    await userEvent.click(stagedView.getByRole("option", { name: "Vite" }))
    await userEvent.click(stagedView.getByRole("option", { name: "Astro" }))
    await nextFrames(2)

    expect(pageValueRenderCount).toBe(valueCallsBeforeToggle)
    expect(pageChipBodyRenders).toBe(chipBodyBeforeToggle)
    expect(unrelatedItemRenders).toBe(itemsBeforeToggle)

    // Typing updates hasInputValue (false -> true) without re-rendering page chips or unrelated items
    const chipTreeBeforeType = pageChipTreeRenders
    const itemsBeforeType = unrelatedItemRenders
    await userEvent.fill(stagedView.getByPlaceholder("Search…"), "e")
    await nextFrames(2)
    expect(pageChipTreeRenders).toBe(chipTreeBeforeType)
    expect(unrelatedItemRenders).toBe(itemsBeforeType)

    await stagedView.unmount()
  })

  it("enforces >= 44px coarse targets on native items and icon buttons, and :has(:focus-visible) ring on Chips", async () => {
    // 1. Coarse pointer emulation on desktop "combobox" Surface
    await emulateCoarseTouch(1280, 800)

    const coarseView = await render(
      <main className="p-8">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          defaultValue="vite"
          responsive={{ base: "drawer", lg: "combobox" }}
        >
          <ResponsiveComboboxInput
            aria-label="Framework"
            placeholder="Pick…"
            showTrigger
            showClear
            data-testid="coarse-native-input"
          />
          <ResponsiveComboboxContent>
            <ResponsiveComboboxList>
              {(item: FrameworkOption) => (
                <ResponsiveComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </ResponsiveComboboxItem>
              )}
            </ResponsiveComboboxList>
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </main>,
    )

    // Clear icon-xs button exposes >= 44x44px ::after hit box under coarse emulation
    const clearBtn = coarseView
      .getByRole("button", { name: "Clear selection" })
      .element() as HTMLElement
    const clearAfter = getComputedStyle(clearBtn, "::after")
    expect(clearAfter.content).not.toBe("none")
    expect(parsePx(clearAfter.width)).toBeGreaterThanOrEqual(44)
    expect(parsePx(clearAfter.height)).toBeGreaterThanOrEqual(44)

    // Clear selection so showTrigger becomes visible and check its >= 44x44px ::after hit box
    await userEvent.click(clearBtn)
    await nextFrames(2)
    const triggerBtn = coarseView
      .getByRole("button", { name: "Toggle options" })
      .element() as HTMLElement
    const triggerAfter = getComputedStyle(triggerBtn, "::after")
    expect(triggerAfter.content).not.toBe("none")
    expect(parsePx(triggerAfter.width)).toBeGreaterThanOrEqual(44)
    expect(parsePx(triggerAfter.height)).toBeGreaterThanOrEqual(44)

    // Open native popup -> ResponsiveComboboxItem measures >= 44px tall once zoom-in settles
    await userEvent.click(triggerBtn)
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("combobox")
    const optionEl = coarseView
      .getByRole("option", { name: "Next.js" })
      .element() as HTMLElement
    expect(
      parsePx(getComputedStyle(optionEl).minHeight),
    ).toBeGreaterThanOrEqual(44)
    await expect
      .poll(() => optionEl.getBoundingClientRect().height)
      .toBeGreaterThanOrEqual(44)

    await coarseView.unmount()

    // 2. Fine desktop pointer on Chips: mouse click on adapted/button child does NOT paint :focus-visible ring; keyboard Tab DOES.
    await emulateFineDesktop(375, 812)
    const focusRingView = await render(
      <main className="p-4">
        <button type="button" data-testid="before-chips">
          Before
        </button>
        <ResponsiveCombobox
          multiple
          readOnly
          items={FRAMEWORK_ITEMS}
          defaultValue={["next"]}
          responsive={{ base: "drawer", lg: "combobox" }}
        >
          <ResponsiveComboboxChips data-testid="focus-ring-chips">
            <ResponsiveComboboxValue>
              {(values: readonly string[]) => (
                <>
                  {values.map((val) => (
                    <ResponsiveComboboxChip key={val} showRemove={false}>
                      {FRAMEWORK_ITEMS.getLabel(val)}
                    </ResponsiveComboboxChip>
                  ))}
                  <ResponsiveComboboxChipsInput
                    data-testid="focus-ring-chips-trigger"
                    placeholder="Add…"
                  />
                </>
              )}
            </ResponsiveComboboxValue>
          </ResponsiveComboboxChips>
        </ResponsiveCombobox>
      </main>,
    )

    const chipsEl = focusRingView
      .getByTestId("focus-ring-chips")
      .element() as HTMLElement
    const chipsTriggerEl = focusRingView
      .getByTestId("focus-ring-chips-trigger")
      .element() as HTMLButtonElement

    // Mouse click on the readOnly chips trigger button focuses it without :focus-visible -> no ring!
    await userEvent.click(chipsTriggerEl)
    await nextFrames(2)
    expect(document.activeElement).toBe(chipsTriggerEl)
    expect(getComputedStyle(chipsEl).boxShadow).toBe("none")

    // Keyboard Tab into the chips trigger button triggers :focus-visible -> paints ring!
    ;(
      focusRingView.getByTestId("before-chips").element() as HTMLButtonElement
    ).focus()
    await pressTab()
    await nextFrames(2)
    expect(document.activeElement).toBe(chipsTriggerEl)
    expect(getComputedStyle(chipsEl).boxShadow).not.toBe("none")

    await focusRingView.unmount()
  })
})
