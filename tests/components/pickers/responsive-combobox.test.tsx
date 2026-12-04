import { useRef, useState } from "react"
import { Field } from "@base-ui/react/field"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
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
  ResponsiveComboboxCollection,
  ResponsiveComboboxContent,
  ResponsiveComboboxDescription,
  ResponsiveComboboxEmpty,
  ResponsiveComboboxFooter,
  ResponsiveComboboxGroup,
  ResponsiveComboboxHeader,
  ResponsiveComboboxInput,
  ResponsiveComboboxItem,
  ResponsiveComboboxLabel,
  ResponsiveComboboxList,
  ResponsiveComboboxReset,
  ResponsiveComboboxSearch,
  ResponsiveComboboxSeparator,
  ResponsiveComboboxStatus,
  ResponsiveComboboxTitle,
  ResponsiveComboboxTrigger,
  ResponsiveComboboxValue,
  createComboboxItems,
  useComboboxAnchor,
  useComboboxFilter,
} from "@/components/ui/responsive-combobox"
import type { StagedDismissPolicy } from "@/components/ui/selection-commit"
import { ResponsiveComboboxDemo } from "../../../registry/base/examples/pickers/responsive-combobox-demo"
import { runAxe, runPortalAxe } from "../../setup/axe"
import {
  dispatchTouchTap,
  dispatchVerticalSwipeDismiss,
  emulateSafeAreaInsets,
  nextFrames,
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

const FRAMEWORK_LABEL_BY_ID = new Map<string, string>(
  FRAMEWORKS.map((item) => [item.id, item.name]),
)

function visibleComboboxInputs(): NodeListOf<HTMLInputElement> {
  return document.querySelectorAll<HTMLInputElement>(
    'input[role="combobox"], input:not([aria-hidden="true"]):not([type="hidden"])',
  )
}

function queryComboboxContent(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-combobox-content]")
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

function PatternASingleHarness({
  initialValue = "vite",
  withTitle = false,
  contentAriaLabel,
  onValueChange,
}: {
  readonly initialValue?: string | null
  readonly withTitle?: boolean
  readonly contentAriaLabel?: string
  readonly onValueChange?: (next: string | null) => void
}) {
  const [value, setValue] = useState<string | null>(initialValue)

  return (
    <main className="p-4">
      <ResponsiveCombobox
        items={FRAMEWORK_ITEMS}
        value={value}
        onValueChange={(next) => {
          setValue(next)
          onValueChange?.(next)
        }}
        responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
      >
        <ResponsiveComboboxInput
          aria-label="Framework"
          placeholder="Select framework..."
          showClear
        />
        <ResponsiveComboboxContent aria-label={contentAriaLabel}>
          {withTitle ? (
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>Pick framework</ResponsiveComboboxTitle>
              <ResponsiveComboboxDescription>
                Select one framework.
              </ResponsiveComboboxDescription>
            </ResponsiveComboboxHeader>
          ) : null}
          <ResponsiveComboboxSearch
            aria-label="Search frameworks"
            placeholder="Search frameworks..."
          />
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
          <ResponsiveComboboxEmpty>No framework found.</ResponsiveComboboxEmpty>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>
      <output data-testid="single-output">{value ?? "none"}</output>
    </main>
  )
}

function PatternAMultiHarness({
  initialValue = ["next", "vite"],
  resetValue,
  dismissPolicy = "discard",
  onValueChange,
  onCancel,
  onDirtyDismissAttempt,
}: {
  readonly initialValue?: string[]
  readonly resetValue?: string[]
  readonly dismissPolicy?: StagedDismissPolicy
  readonly onValueChange?: (next: string[]) => void
  readonly onCancel?: (draft: string[]) => void
  readonly onDirtyDismissAttempt?: () => void
}) {
  const [value, setValue] = useState<string[]>(initialValue)
  const anchor = useComboboxAnchor()

  return (
    <main className="p-4">
      <ResponsiveCombobox
        multiple
        items={FRAMEWORK_ITEMS}
        value={value}
        resetValue={resetValue ?? initialValue}
        onValueChange={(next) => {
          setValue(next)
          onValueChange?.(next)
        }}
        dismissPolicy={dismissPolicy}
        onCancel={(draft) => onCancel?.(draft)}
        onDirtyDismissAttempt={() => onDirtyDismissAttempt?.()}
        responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
      >
        <div data-testid="page-value-readout">
          <ResponsiveComboboxValue placeholder="Nothing selected" />
        </div>
        <ResponsiveComboboxChips ref={anchor}>
          <ResponsiveComboboxValue>
            {(values: readonly string[]) => (
              <>
                {values.map((val) => (
                  <ResponsiveComboboxChip
                    key={val}
                    removeLabel={`Remove ${FRAMEWORK_LABEL_BY_ID.get(val) ?? val}`}
                  >
                    {FRAMEWORK_LABEL_BY_ID.get(val) ?? val}
                  </ResponsiveComboboxChip>
                ))}
                <ResponsiveComboboxChipsInput placeholder="Select frameworks" />
              </>
            )}
          </ResponsiveComboboxValue>
        </ResponsiveComboboxChips>
        <ResponsiveComboboxContent anchor={anchor}>
          <ResponsiveComboboxHeader>
            <ResponsiveComboboxTitle>Choose frameworks</ResponsiveComboboxTitle>
          </ResponsiveComboboxHeader>
          <ResponsiveComboboxSearch
            aria-label="Filter frameworks"
            placeholder="Filter frameworks..."
          />
          <ResponsiveComboboxChips data-testid="content-summary-chips">
            <ResponsiveComboboxValue>
              {(values: readonly string[]) =>
                values.map((val) => (
                  <ResponsiveComboboxChip
                    key={val}
                    removeLabel={`Remove draft ${FRAMEWORK_LABEL_BY_ID.get(val) ?? val}`}
                  >
                    {FRAMEWORK_LABEL_BY_ID.get(val) ?? val}
                  </ResponsiveComboboxChip>
                ))
              }
            </ResponsiveComboboxValue>
          </ResponsiveComboboxChips>
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
          <ResponsiveComboboxEmpty>No matches.</ResponsiveComboboxEmpty>
          <ResponsiveComboboxFooter>
            <ResponsiveComboboxClear />
            <ResponsiveComboboxReset />
            <ResponsiveComboboxCancel />
            <ResponsiveComboboxApply />
          </ResponsiveComboboxFooter>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>
      <output data-testid="multi-output">{value.join(",")}</output>
    </main>
  )
}

function PatternBHarness({
  initialValue = "astro",
  onValueChange,
}: {
  readonly initialValue?: string | null
  readonly onValueChange?: (next: string | null) => void
}) {
  const [value, setValue] = useState<string | null>(initialValue)

  return (
    <main className="p-4">
      <Field.Root className="flex flex-col gap-1.5">
        <Field.Label>Framework</Field.Label>
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          value={value}
          onValueChange={(next) => {
            setValue(next)
            onValueChange?.(next)
          }}
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxTrigger
            data-testid="pattern-b-trigger"
            render={<Button variant="outline" />}
          >
            <ResponsiveComboboxValue placeholder="Pick a framework" />
          </ResponsiveComboboxTrigger>
          <ResponsiveComboboxContent>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>
                Framework picker
              </ResponsiveComboboxTitle>
            </ResponsiveComboboxHeader>
            <ResponsiveComboboxInput
              aria-label="Search framework"
              placeholder="Filter frameworks..."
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
      </Field.Root>
      <output data-testid="pattern-b-output">{value ?? "none"}</output>
    </main>
  )
}

describe("ResponsiveCombobox Pattern A single-select", () => {
  it("enforces single input invariant, sibling showClear, fallback/superseded aria-label, and zero axe across all 3 surfaces", async () => {
    const onValueChange = vi.fn()

    // 1. Native "combobox" surface (lg >= 1024)
    await page.viewport(1280, 800)
    const view = await render(
      <PatternASingleHarness
        initialValue="vite"
        onValueChange={onValueChange}
      />,
    )

    expect(visibleComboboxInputs().length).toBe(1)
    const nativeClosedAxe = await runAxe(document.body)
    expect(nativeClosedAxe.violations).toEqual([])

    const input = view.getByPlaceholder("Select framework...")
    await userEvent.click(input)
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("combobox")
    // ResponsiveComboboxSearch returns null on "combobox" -> still only 1 Combobox.Input!
    expect(visibleComboboxInputs().length).toBe(1)
    await expect
      .poll(() => {
        const el = queryComboboxContent()
        return el ? getComputedStyle(el).opacity : "0"
      })
      .toBe("1")

    const nativeOpenAxe = await runPortalAxe()
    expect(nativeOpenAxe.violations).toEqual([])

    await userEvent.click(view.getByRole("option", { name: "Astro" }))
    await expect
      .poll(() => view.getByTestId("single-output").element().textContent)
      .toBe("astro")
    await expect.poll(() => queryComboboxContent()).toBeNull()

    // 2. Adapted "drawer" surface (base < 640)
    await page.viewport(375, 812)
    await expect.poll(() => visibleComboboxInputs().length).toBe(0)

    // Non-nested sibling clear button works while closed WITHOUT opening Drawer.
    const drawerClosedAxe = await runAxe(document.body)
    expect(drawerClosedAxe.violations).toEqual([])

    await userEvent.click(view.getByRole("button", { name: "Clear selection" }))
    expect(view.getByTestId("single-output").element().textContent).toBe("none")
    expect(queryComboboxContent()).toBeNull()

    // Open Drawer via adapted trigger button -> single Combobox.Input in Zone 1 + fallback aria-label="Combobox".
    await userEvent.click(view.getByRole("button", { name: /Framework/ }))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")

    expect(visibleComboboxInputs().length).toBe(1)
    expect(queryComboboxContent()?.getAttribute("aria-label")).toBe("Combobox")

    const drawerOpenAxe = await runAxe(document.body)
    expect(drawerOpenAxe.violations).toEqual([])

    // Immediate commit on single-select Drawer closes after picking an item.
    await userEvent.click(view.getByRole("option", { name: "Remix" }))
    await expect
      .poll(() => view.getByTestId("single-output").element().textContent)
      .toBe("remix")
    await expect.poll(() => queryComboboxContent()).toBeNull()

    // 3. Adapted "sheet" surface (sm 640..1023)
    await page.viewport(700, 812)
    await userEvent.click(view.getByRole("button", { name: /Framework/ }))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")
    expect(visibleComboboxInputs().length).toBe(1)

    const sheetOpenAxe = await runAxe(document.body)
    expect(sheetOpenAxe.violations).toEqual([])

    await view.unmount()

    // Verify fallback aria-label="Combobox" is superseded by Title and custom aria-label.
    await page.viewport(375, 812)
    const titledView = await render(<PatternASingleHarness withTitle />)
    await userEvent.click(titledView.getByRole("button", { name: /Framework/ }))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")
    const titledPopup = queryComboboxContent()
    expect(titledPopup?.getAttribute("aria-label")).toBeNull()
    expect(titledPopup?.getAttribute("aria-labelledby")).toBeTruthy()
    await titledView.unmount()

    const customLabelView = await render(
      <PatternASingleHarness contentAriaLabel="Custom picker name" />,
    )
    await userEvent.click(
      customLabelView.getByRole("button", { name: /Framework/ }),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("aria-label"))
      .toBe("Custom picker name")
    await customLabelView.unmount()
  })
})

describe("ResponsiveCombobox Pattern A multi-select and Staged Draft", () => {
  it("supports closed chip removal, zero nested-interactive axe, Staged Draft without page flicker, and swipeable rail", async () => {
    const onValueChange = vi.fn()
    const onCancel = vi.fn()

    await page.viewport(375, 812)
    const view = await render(
      <PatternAMultiHarness
        initialValue={["next", "vite"]}
        onValueChange={onValueChange}
        onCancel={onCancel}
      />,
    )

    // Closed page axe check (non-nested ChipRemove + sibling ChipsInput trigger).
    const closedAxe = await runAxe(document.body)
    expect(closedAxe.violations).toEqual([])

    // Verify ChipRemove meets min-w-7 min-h-7 (>= 28px).
    const removeViteBtn = view.getByRole("button", { name: "Remove Vite" })
    const removeRect = removeViteBtn.element().getBoundingClientRect()
    expect(removeRect.width).toBeGreaterThanOrEqual(28)
    expect(removeRect.height).toBeGreaterThanOrEqual(28)

    // Closed chip removal updates committed value immediately WITHOUT opening Drawer!
    await userEvent.click(removeViteBtn)
    expect(view.getByTestId("multi-output").element().textContent).toBe("next")
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["next"])
    expect(queryComboboxContent()).toBeNull()

    onValueChange.mockClear()

    // Open Drawer via sibling ChipsInput trigger button.
    await userEvent.click(
      view.getByRole("button", { name: "Select frameworks" }),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")

    const openAxe = await runAxe(document.body)
    expect(openAxe.violations).toEqual([])

    // Verify adapted option rows enforce >= 44px height (min-h-11).
    const astroOption = view.getByRole("option", { name: "Astro" })
    expect(
      astroOption.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)

    // Verify in-Content summary chips rail carries data-base-ui-swipe-ignore="x".
    const summaryChips = document.querySelector(
      '[data-testid="content-summary-chips"]',
    )
    expect(summaryChips?.getAttribute("data-base-ui-swipe-ignore")).toBe("x")

    // Edit Staged Draft: select Astro & Remix -> page Value stays on committedValue ("Next.js"), zero flicker!
    await userEvent.click(astroOption)
    await userEvent.click(view.getByRole("option", { name: "Remix" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(view.getByTestId("page-value-readout").element().textContent).toBe(
      "Next.js",
    )
    expect(summaryChips?.textContent).toContain("Astro")
    expect(summaryChips?.textContent).toContain("Remix")

    // Clear empties Staged Draft without closing Drawer.
    await userEvent.click(view.getByRole("button", { name: "Clear" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(queryComboboxContent()).not.toBeNull()

    // Reset restores configured resetValue ("next") without closing.
    await userEvent.click(view.getByRole("button", { name: "Reset" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(summaryChips?.textContent).toContain("Next.js")

    // Dirty edit + Cancel discards draft without touching page Value and closes.
    await userEvent.click(view.getByRole("option", { name: "Astro" }))
    await userEvent.click(view.getByRole("button", { name: "Cancel" }))
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(view.getByTestId("page-value-readout").element().textContent).toBe(
      "Next.js",
    )
    await expect.poll(() => queryComboboxContent()).toBeNull()

    // Reopen, edit draft, and Apply -> commits once and updates page Value.
    await userEvent.click(
      view.getByRole("button", { name: "Select frameworks" }),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")

    await userEvent.click(view.getByRole("option", { name: "Astro" }))
    await userEvent.click(view.getByRole("button", { name: "Apply" }))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["next", "astro"])
    expect(view.getByTestId("page-value-readout").element().textContent).toBe(
      "Next.js, Astro",
    )
    await expect.poll(() => queryComboboxContent()).toBeNull()

    // Reopen and verify vertical swipe-down starting on the horizontal summary chip rail still dismisses Drawer!
    await userEvent.click(
      view.getByRole("button", { name: "Select frameworks" }),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")
    await nextFrames(4)
    const railEl = document.querySelector<HTMLElement>(
      '[data-testid="content-summary-chips"]',
    )!
    await dispatchVerticalSwipeDismiss(railEl, {
      enableTouch: true,
    })
    await expect
      .poll(() => queryComboboxContent(), { timeout: 3000 })
      .toBeNull()

    await view.unmount()
  })

  it("enforces dismissPolicy ('prevent' and 'commit') on Sheet and passes axe", async () => {
    await page.viewport(700, 812)
    const onValueChange = vi.fn()
    const onDirtyDismissAttempt = vi.fn()

    const preventView = await render(
      <PatternAMultiHarness
        initialValue={["next"]}
        dismissPolicy="prevent"
        onValueChange={onValueChange}
        onDirtyDismissAttempt={onDirtyDismissAttempt}
      />,
    )

    await userEvent.click(
      preventView.getByRole("button", { name: "Select frameworks" }),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")

    const sheetAxe = await runAxe(document.body)
    expect(sheetAxe.violations).toEqual([])

    await userEvent.click(preventView.getByRole("option", { name: "Astro" }))
    await userEvent.keyboard("{Escape}")
    await nextFrames(4)
    expect(onDirtyDismissAttempt).toHaveBeenCalledTimes(1)
    expect(queryComboboxContent()).not.toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()

    await userEvent.click(preventView.getByRole("button", { name: "Cancel" }))
    await expect.poll(() => queryComboboxContent()).toBeNull()
    await preventView.unmount()

    // dismissPolicy="commit" commits dirty draft on Escape.
    const onCommit = vi.fn()
    const commitView = await render(
      <PatternAMultiHarness
        initialValue={["next"]}
        dismissPolicy="commit"
        onValueChange={onCommit}
      />,
    )

    await userEvent.click(
      commitView.getByRole("button", { name: "Select frameworks" }),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")
    await userEvent.click(commitView.getByRole("option", { name: "Vite" }))
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => queryComboboxContent()).toBeNull()
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenLastCalledWith(["next", "vite"])

    await commitView.unmount()
  })
})

describe("ResponsiveCombobox Pattern B, touch-safe initialFocus, and dev warning", () => {
  it("works across all 3 surfaces with zero axe and respects touch vs keyboard initialFocus", async () => {
    // 1. Combobox Native Surface
    await page.viewport(1280, 800)
    const view = await render(<PatternBHarness />)
    await userEvent.click(view.getByTestId("pattern-b-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("combobox")
    expect(visibleComboboxInputs().length).toBe(1)
    await expect
      .poll(() => {
        const el = queryComboboxContent()
        return el ? getComputedStyle(el).opacity : "0"
      })
      .toBe("1")
    const nativeAxe = await runAxe(document.body)
    expect(nativeAxe.violations).toEqual([])
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => queryComboboxContent()).toBeNull()

    // 2. Drawer Surface: keyboard Enter focuses search input; touch tap focuses popup (NOT input).
    await page.viewport(375, 812)
    await nextFrames(3)
    const triggerEl = view
      .getByTestId("pattern-b-trigger")
      .element() as HTMLElement
    triggerEl.focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")
    await expect
      .poll(() => document.activeElement?.hasAttribute("data-combobox-input"))
      .toBe(true)

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => queryComboboxContent(), { timeout: 3000 })
      .toBeNull()
    await nextFrames(4)

    const freshTriggerEl = view
      .getByTestId("pattern-b-trigger")
      .element() as HTMLElement
    await dispatchTouchTap(freshTriggerEl)
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")
    await nextFrames(4)
    expect(document.activeElement?.tagName.toLowerCase()).not.toBe("input")

    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toEqual([])

    // 3. Sheet Surface check for Pattern B
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => queryComboboxContent(), { timeout: 3000 })
      .toBeNull()
    await page.viewport(700, 812)
    await nextFrames(3)
    await userEvent.click(view.getByTestId("pattern-b-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")
    expect(visibleComboboxInputs().length).toBe(1)
    const sheetAxe = await runAxe(document.body)
    expect(sheetAxe.violations).toEqual([])

    await view.unmount()
  })

  it("emits a dev-only warning when Content opens on Drawer/Sheet with initialFocusRef.current === null", async () => {
    await page.viewport(375, 812)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const view = await render(
      <main className="p-4">
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          responsive={{ base: "drawer", lg: "combobox" }}
        >
          <ResponsiveComboboxInput
            aria-label="Framework"
            placeholder="Select..."
          />
          <ResponsiveComboboxContent>
            {/* Intentionally omitting ResponsiveComboboxSearch to trigger warning */}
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

    await userEvent.click(view.getByRole("button", { name: /Framework/ }))
    await expect.poll(() => warnSpy.mock.calls.length).toBeGreaterThanOrEqual(1)

    expect(
      warnSpy.mock.calls.some((args) =>
        String(args[0]).includes("initialFocusRef.current === null"),
      ),
    ).toBe(true)

    await view.unmount()
  })
})

describe("ResponsiveCombobox live Breakpoint swaps and post-close filter reset", () => {
  it("preserves open state, query, Staged Draft, and single input across swaps and clears filter after exit", async () => {
    await page.viewport(375, 812) // drawer
    const onValueChange = vi.fn()

    const view = await render(
      <PatternAMultiHarness
        initialValue={["next"]}
        onValueChange={onValueChange}
      />,
    )

    // Open on Drawer, select a draft option, and type a filter query.
    await userEvent.click(
      view.getByRole("button", { name: "Select frameworks" }),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")

    await userEvent.click(view.getByRole("option", { name: "Astro" }))
    const drawerSearch = view.getByPlaceholder("Filter frameworks...")
    await userEvent.fill(drawerSearch, "vi")
    await expect
      .poll(() => document.querySelectorAll('[role="option"]').length)
      .toBe(1)
    expect(visibleComboboxInputs().length).toBe(1)

    // Live swap Drawer -> Sheet: open state, query "vi", Staged Draft, and single input survive!
    await page.viewport(700, 812)
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")
    expect(visibleComboboxInputs().length).toBe(1)
    expect(visibleComboboxInputs()[0]?.value).toBe("vi")
    expect(document.querySelectorAll('[role="option"]').length).toBe(1)
    expect(onValueChange).not.toHaveBeenCalled()

    // Live swap Sheet -> Combobox: open state, query "vi", Staged Draft (latched footer!), and single input survive!
    await page.viewport(1280, 800)
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("combobox")
    expect(visibleComboboxInputs().length).toBe(1)
    expect(visibleComboboxInputs()[0]?.value).toBe("vi")
    expect(
      document.querySelector('[data-slot="responsive-combobox-footer"]'),
    ).not.toBeNull()
    expect(onValueChange).not.toHaveBeenCalled()

    // Apply commits the survived Staged Draft once and closes.
    await userEvent.click(view.getByRole("button", { name: "Apply" }))
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["next", "astro"])
    await expect.poll(() => queryComboboxContent()).toBeNull()

    // Verify filter text clears cleanly after close animation completes on Drawer.
    await page.viewport(375, 812)
    await userEvent.click(
      view.getByRole("button", { name: "Select frameworks" }),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")
    await userEvent.fill(view.getByPlaceholder("Filter frameworks..."), "re")
    await expect
      .poll(() => document.querySelectorAll('[role="option"]').length)
      .toBe(1)
    await userEvent.click(view.getByRole("button", { name: "Cancel" }))
    await expect
      .poll(() => queryComboboxContent(), { timeout: 3000 })
      .toBeNull()

    // Reopen Drawer -> query must be freshly cleared, showing all options!
    await userEvent.click(
      view.getByRole("button", { name: "Select frameworks" }),
    )
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")
    await expect.poll(() => visibleComboboxInputs()[0]?.value).toBe("")
    expect(document.querySelectorAll('[role="option"]').length).toBe(
      FRAMEWORKS.length,
    )

    await view.unmount()
  })
})

describe("ResponsiveCombobox inline fixes and scale ergonomics", () => {
  it("keeps inline Empty visible on Drawer and fills Zone 2 List height without --available-height clipping", async () => {
    await page.viewport(375, 812)
    const view = await render(<PatternASingleHarness initialValue={null} />)

    await userEvent.click(view.getByRole("button", { name: /Framework/ }))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")

    const listEl = document.querySelector(
      '[data-slot="combobox-list"]',
    ) as HTMLElement | null
    expect(listEl).not.toBeNull()
    expect(listEl!.getBoundingClientRect().height).toBeGreaterThan(150)

    // Filter to zero matches -> inline Empty is visible with role="status" and aria-live="polite".
    await userEvent.fill(
      view.getByPlaceholder("Search frameworks..."),
      "zzzz-none",
    )
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="combobox-empty"]')
          ?.textContent?.trim(),
      )
      .toBe("No framework found.")

    const emptyEl = document.querySelector(
      '[data-slot="combobox-empty"]',
    ) as HTMLElement
    expect(emptyEl.getAttribute("role")).toBe("status")
    expect(emptyEl.getAttribute("aria-live")).toBe("polite")
    expect(getComputedStyle(emptyEl).display).not.toBe("none")
    expect(emptyEl.getBoundingClientRect().height).toBeGreaterThan(0)

    await view.unmount()
  })

  it("supports async filter={null} + aria-busy + Status, virtualized toggle + List ref forwarding, and groups", async () => {
    await page.viewport(375, 812)

    function AsyncAndVirtualizedHarness() {
      const [query, setQuery] = useState("")
      const [busy, setBusy] = useState(true)
      const [virtualized, setVirtualized] = useState(false)
      const listRef = useRef<HTMLDivElement | null>(null)
      const [capturedListSlot, setCapturedListSlot] = useState("none")
      const filter = useComboboxFilter()

      const groups = [
        {
          label: "Meta-frameworks",
          items: FRAMEWORKS.slice(0, 4).filter((item) =>
            filter.contains(item.name, query),
          ),
        },
        {
          label: "Tools",
          items: FRAMEWORKS.slice(4).filter((item) =>
            filter.contains(item.name, query),
          ),
        },
      ].filter((group) => group.items.length > 0)

      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="toggle-virtualized"
            onClick={() => setVirtualized((v) => !v)}
          >
            Toggle virtualized
          </button>
          <button
            type="button"
            data-testid="toggle-busy"
            onClick={() => setBusy((b) => !b)}
          >
            Toggle busy
          </button>
          <button
            type="button"
            data-testid="read-list-ref"
            onClick={() =>
              setCapturedListSlot(
                listRef.current?.getAttribute("data-slot") ?? "null",
              )
            }
          >
            Read list ref
          </button>
          <output data-testid="list-ref-slot">{capturedListSlot}</output>

          <ResponsiveCombobox
            items={groups}
            filter={null}
            virtualized={virtualized}
            inputValue={query}
            onInputValueChange={(next) => setQuery(next)}
            responsive={{ base: "drawer", lg: "combobox" }}
          >
            <ResponsiveComboboxTrigger
              data-testid="async-trigger"
              render={<Button variant="outline" />}
            >
              <ResponsiveComboboxValue placeholder="Select async..." />
            </ResponsiveComboboxTrigger>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxInput
                aria-label="Async search"
                placeholder="Type async query..."
              />
              <ResponsiveComboboxStatus data-testid="async-status">
                {busy ? "Loading remote results..." : "Results ready"}
              </ResponsiveComboboxStatus>
              <ResponsiveComboboxList ref={listRef} aria-busy={busy}>
                {(group: { label: string; items: FrameworkOption[] }) => (
                  <ResponsiveComboboxGroup
                    key={group.label}
                    items={group.items}
                  >
                    <ResponsiveComboboxLabel>
                      {group.label}
                    </ResponsiveComboboxLabel>
                    <ResponsiveComboboxCollection>
                      {(item: FrameworkOption) => (
                        <ResponsiveComboboxItem key={item.id} value={item.id}>
                          {item.name}
                        </ResponsiveComboboxItem>
                      )}
                    </ResponsiveComboboxCollection>
                    <ResponsiveComboboxSeparator />
                  </ResponsiveComboboxGroup>
                )}
              </ResponsiveComboboxList>
              <ResponsiveComboboxEmpty>
                No remote items.
              </ResponsiveComboboxEmpty>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
        </main>
      )
    }

    const view = await render(<AsyncAndVirtualizedHarness />)
    await userEvent.click(view.getByTestId("async-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")

    expect(
      document
        .querySelector('[data-slot="combobox-list"]')
        ?.getAttribute("aria-busy"),
    ).toBe("true")
    expect(view.getByTestId("async-status").element().textContent).toContain(
      "Loading remote results...",
    )

    // Non-virtualized item has content-visibility: auto.
    const firstItem = document.querySelector(
      '[data-slot="combobox-item"]',
    ) as HTMLElement
    expect(getComputedStyle(firstItem).contentVisibility).toBe("auto")

    const asyncAxe = await runAxe(document.body)
    expect(asyncAxe.violations).toEqual([])

    // Close, toggle virtualized & busy, reopen, verify content-visibility disabled & React 19 List ref forwarding.
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => queryComboboxContent()).toBeNull()

    await userEvent.click(view.getByTestId("toggle-virtualized"))
    await userEvent.click(view.getByTestId("toggle-busy"))
    await userEvent.click(view.getByTestId("async-trigger"))
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("drawer")

    const virtualItem = document.querySelector(
      '[data-slot="combobox-item"]',
    ) as HTMLElement
    expect(getComputedStyle(virtualItem).contentVisibility).not.toBe("auto")

    ;(view.getByTestId("read-list-ref").element() as HTMLButtonElement).click()
    await expect
      .poll(() => view.getByTestId("list-ref-slot").element().textContent)
      .toBe("combobox-list")

    await view.unmount()
  })
})

describe("ResponsiveCombobox SSR hydration and runnable demo", () => {
  it("hydrates renderToString output cleanly with zero warnings and passes axe on demo", async () => {
    await page.viewport(1280, 800)
    const consoleErrors: string[] = []
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation((...args) => {
        consoleErrors.push(args.map(String).join(" "))
      })

    const element = (
      <main>
        <ResponsiveComboboxDemo />
      </main>
    )
    const html = renderToString(element)
    const container = document.createElement("div")
    container.innerHTML = html
    document.body.appendChild(container)

    const root = hydrateRoot(container, element)
    await nextFrames(4)

    expect(consoleErrors).toEqual([])

    const demoAxe = await runAxe(container)
    expect(demoAxe.violations).toEqual([])

    root.unmount()
    container.remove()
    errorSpy.mockRestore()
  })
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

      // 2. Controlled inputValue: receives post-exit input-clear notification and clears controlled state.
      cancelClearRef.current = false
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
      '[data-slot="responsive-combobox-title"]',
    ) as HTMLElement | null
    expect(heading?.tagName).toBe("H4")
    expect(heading?.id).toBe("fn-combobox-title")
    expect(heading?.style.letterSpacing).toBe("1px")
    expect(queryComboboxContent()?.getAttribute("aria-labelledby")).toBe(
      "fn-combobox-title",
    )
    const description = document.querySelector(
      '[data-slot="responsive-combobox-description"]',
    )
    expect(description?.tagName).toBe("SPAN")

    // Removing function-form render must not stay stuck on "fn-combobox-title"
    await view.rerender(<RenderTitleHarness useFnRender={false} />)
    await expect
      .poll(
        () =>
          document.querySelector('[data-slot="responsive-combobox-title"]')?.id,
      )
      .toBe("next-static-title")
    expect(queryComboboxContent()?.getAttribute("aria-labelledby")).toBe(
      "next-static-title",
    )

    // Switch to Sheet and verify SheetHeader renders directly with logical pe-12 (no wrapper div)
    await page.viewport(700, 800)
    await expect
      .poll(() => queryComboboxContent()?.getAttribute("data-surface"))
      .toBe("sheet")
    const sheetHeader = document.querySelector(
      '[data-slot="responsive-combobox-header"]',
    )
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
