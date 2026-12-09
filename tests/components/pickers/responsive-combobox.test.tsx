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
import { ResponsiveComboboxDemo } from "../../../registry/shadcn/examples/pickers/responsive-combobox-demo"
import { runAxe, runPortalAxe } from "../../setup/axe"
import {
  dispatchTouchTap,
  dispatchVerticalSwipeDismiss,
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

describe("ResponsiveCombobox Wave 0E P0 hardening", () => {
  it("guards IME Escape, staged page chips, controlled query on close, cancelable clearCommitted, and reset validity", async () => {
    // 1. Adapted Drawer: IME Escape does not dismiss, controlled inputValue survives close, and clearCommitted honors cancel()
    await page.viewport(390, 844)
    const cancelClearValueRef = { current: true }
    const valueChangeReasons: Array<string | undefined> = []

    function DrawerP0Harness() {
      const [query, setQuery] = useState("vi")
      return (
        <main className="p-4">
          <form data-testid="p0-controlled-form">
            <Field.Root name="locked_fw" disabled>
              <ResponsiveCombobox
                items={FRAMEWORK_ITEMS}
                defaultValue="vite"
                responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
              >
                <ResponsiveComboboxInput
                  data-testid="p0-field-disabled-input"
                  placeholder="Locked"
                />
              </ResponsiveCombobox>
            </Field.Root>
            <ResponsiveCombobox
              items={FRAMEWORK_ITEMS}
              value="astro"
              name="controlled_fw"
              required
              onValueChange={() => {}}
              responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
            >
              <ResponsiveComboboxTrigger data-testid="p0-controlled-trigger">
                <ResponsiveComboboxValue placeholder="Controlled" />
              </ResponsiveComboboxTrigger>
            </ResponsiveCombobox>
            <button type="reset" data-testid="p0-controlled-reset">
              Reset
            </button>
          </form>

          <ResponsiveCombobox
            items={FRAMEWORK_ITEMS}
            defaultValue="vite"
            inputValue={query}
            onInputValueChange={(next) => setQuery(next)}
            onValueChange={(_val, details) => {
              valueChangeReasons.push(details?.reason)
              if (
                cancelClearValueRef.current &&
                details?.reason === "clear-press"
              ) {
                details.cancel()
              }
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
          >
            <ResponsiveComboboxInput
              data-testid="p0-drawer-trigger"
              aria-label="Framework"
              placeholder="Pick..."
              showClear
            />
            <ResponsiveComboboxContent>
              <ResponsiveComboboxHeader>
                <ResponsiveComboboxTitle>Framework</ResponsiveComboboxTitle>
              </ResponsiveComboboxHeader>
              <ResponsiveComboboxSearch
                data-testid="p0-drawer-search"
                placeholder="Search..."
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
          <output data-testid="p0-controlled-query">{query}</output>
          <button
            type="button"
            data-testid="p0-restore-query"
            onClick={() => setQuery("vi")}
          >
            Restore query
          </button>
        </main>
      )
    }

    const drawerView = await render(<DrawerP0Harness />)
    await nextFrames(2)

    // Field.Root disabled inherited on adapted Drawer
    await expect
      .element(drawerView.getByTestId("p0-field-disabled-input"))
      .toBeDisabled()

    // Controlled <form>.reset() keeps checkValidity() true (proxy value resynced)
    const formEl = drawerView
      .getByTestId("p0-controlled-form")
      .element() as HTMLFormElement
    expect(formEl.checkValidity()).toBe(true)
    await userEvent.click(drawerView.getByTestId("p0-controlled-reset"))
    await nextFrames(2)
    expect(formEl.checkValidity()).toBe(true)

    // Cancelable clearCommitted aborts before state mutation when vetoed
    await userEvent.click(
      drawerView.getByRole("button", { name: "Clear selection" }),
    )
    await nextFrames(2)
    expect(valueChangeReasons).toContain("clear-press")
    expect(
      drawerView.getByTestId("p0-drawer-trigger").element().textContent,
    ).toContain("Vite")

    // Unvetoed clearCommitted clears cleanly (and intentionally clears query to "")
    cancelClearValueRef.current = false
    await userEvent.click(
      drawerView.getByRole("button", { name: "Clear selection" }),
    )
    await nextFrames(2)
    expect(
      drawerView.getByTestId("p0-drawer-trigger").element().textContent,
    ).toContain("Pick...")

    // Restore controlled query back to "vi" before opening Drawer so Escape genuinely tests preserving "vi"
    await userEvent.click(drawerView.getByTestId("p0-restore-query"))
    await nextFrames(2)
    expect(
      drawerView.getByTestId("p0-controlled-query").element().textContent,
    ).toBe("vi")

    // Open Drawer -> IME Escape during composition must NOT close Drawer
    await userEvent.click(drawerView.getByTestId("p0-drawer-trigger"))
    await expect
      .poll(() => document.querySelector("[data-combobox-content]"))
      .not.toBeNull()
    const searchEl = drawerView
      .getByTestId("p0-drawer-search")
      .element() as HTMLInputElement
    searchEl.focus()
    const imeEsc = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(imeEsc, "isComposing", { value: true })
    searchEl.dispatchEvent(imeEsc)
    await nextFrames(2)
    expect(document.querySelector("[data-combobox-content]")).not.toBeNull()

    // Real Escape closes Drawer and emits close-time input-clear for controlled inputValue (Native Surface parity)
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector("[data-combobox-content]"))
      .toBeNull()
    await expect
      .poll(
        () =>
          drawerView.getByTestId("p0-controlled-query").element().textContent,
      )
      .toBe("")

    await drawerView.unmount()

    // 2. Non-modal staged Sheet: page ChipRemove is locked while Sheet is open so draft cannot lose the wrong index
    await page.viewport(700, 812)
    const sheetView = await render(
      <main className="p-4">
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          defaultValue={["next", "vite"]}
          commitMode="staged"
          modal={false}
          sheetProps={{ disablePointerDismissal: true }}
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxChips data-testid="p0-page-chips">
            <ResponsiveComboboxValue>
              {(values: readonly string[]) => (
                <>
                  {values.map((val) => (
                    <ResponsiveComboboxChip key={val}>
                      {FRAMEWORK_ITEMS.getLabel(val)}
                    </ResponsiveComboboxChip>
                  ))}
                  <ResponsiveComboboxChipsInput
                    data-testid="p0-sheet-chips-trigger"
                    placeholder="Add..."
                  />
                </>
              )}
            </ResponsiveComboboxValue>
          </ResponsiveComboboxChips>
          <ResponsiveComboboxContent>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>Frameworks</ResponsiveComboboxTitle>
            </ResponsiveComboboxHeader>
            <ResponsiveComboboxSearch placeholder="Filter..." />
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
      </main>,
    )

    await userEvent.click(sheetView.getByTestId("p0-sheet-chips-trigger"))
    await expect
      .poll(() => document.querySelector("[data-combobox-content]"))
      .not.toBeNull()
    // Diverge Staged Draft from committed ["next", "vite"] -> toggle "next" off and "astro" on
    await userEvent.click(sheetView.getByRole("option", { name: "Next.js" }))
    await userEvent.click(sheetView.getByRole("option", { name: "Astro" }))

    // Page chip remove button for "Next.js" must be aria-disabled while staged Sheet is open (without dimming contrast via HTML disabled)
    const pageRemoveNext = sheetView
      .getByTestId("p0-page-chips")
      .element()
      .querySelector<HTMLButtonElement>('button[aria-label="Remove Next.js"]')!
    expect(pageRemoveNext.getAttribute("aria-disabled")).toBe("true")
    expect(pageRemoveNext.disabled).toBe(false)
    pageRemoveNext.click()
    await nextFrames(2)

    // Applying commits ["vite", "astro"] intact (zero wrong-index corruption)
    await userEvent.click(sheetView.getByRole("button", { name: "Apply" }))
    await expect
      .poll(() => document.querySelector("[data-combobox-content]"))
      .toBeNull()
    expect(
      sheetView.getByTestId("p0-page-chips").element().textContent,
    ).toContain("Vite")
    expect(
      sheetView.getByTestId("p0-page-chips").element().textContent,
    ).toContain("Astro")
    expect(
      sheetView.getByTestId("p0-page-chips").element().textContent,
    ).not.toContain("Next.js")

    await sheetView.unmount()
  })
})
