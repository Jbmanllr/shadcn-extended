import { Profiler, memo } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  useFacetedFilterActions,
  useFacetedFilterHasInput,
  useFacetedFilterMeta,
  useFacetedFilterQueryState,
  useFacetedFilterState,
} from "@/components/ui/shadcn-extended/faceted-filter-core"
import {
  FacetedFilter,
  FacetedFilterContent,
  FacetedFilterHeader,
  FacetedFilterInline,
  FacetedFilterInput,
  FacetedFilterItem,
  FacetedFilterList,
  FacetedFilterTitle,
  FacetedFilterTrigger,
  FacetedFilterTriggerClear,
  FacetedFilterTriggerGroup,
  createFacetItems,
  useFacetedFilter,
  type FacetOption,
} from "@/components/ui/shadcn-extended/faceted-filter"
import { FacetedFilterShowcase } from "../../../../apps/docs/src/playgrounds/faceted-filter-showcase"
import { FacetedFilterDemo } from "../../../../registry/shadcn/examples/pickers/faceted-filter-demo"
import { runAxe } from "../../../setup/axe"
import {
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
} from "../../../setup/browser-helpers"

const MULTI_ITEMS = createFacetItems<FacetOption<string>>([
  { value: "alpha", label: "Alpha", count: 10 },
  { value: "beta", label: "Beta", count: 8 },
  { value: "gamma", label: "Gamma", count: 6 },
  { value: "delta", label: "Delta", count: 4 },
  { value: "epsilon", label: "Epsilon", count: 2 },
])

function PublicContextObserver() {
  useFacetedFilter()
  return null
}

function InputSliceObserver() {
  useFacetedFilterState()
  useFacetedFilterQueryState()
  useFacetedFilterActions()
  useFacetedFilterMeta()
  return null
}

function ListSliceObserver() {
  useFacetedFilterState()
  useFacetedFilterMeta()
  useFacetedFilterHasInput()
  return null
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("FacetedFilter & FacetedFilterInline hardening (#238)", () => {
  it("isolates item toggles from unrelated rows, input, and list and avoids mount-time cascades when resetValue is outside value", async () => {
    const inlineMountPhases: string[] = []
    let inlineInputSliceUpdates = 0
    let inlineListSliceUpdates = 0
    const inlineItemUpdates = new Map<string, number>()

    const renderProfiledInlineItem = (item: FacetOption<string>) => (
      <Profiler
        key={item.value}
        id={`inline-item-${item.value}`}
        onRender={(id, phase) => {
          if (phase !== "mount") {
            inlineItemUpdates.set(id, (inlineItemUpdates.get(id) ?? 0) + 1)
          }
        }}
      >
        <FacetedFilterItem value={item.value} count={item.count}>
          {item.label}
        </FacetedFilterItem>
      </Profiler>
    )

    const inlineView = await render(
      <main className="p-6">
        <FacetedFilterInline
          title="Status"
          items={MULTI_ITEMS}
          defaultValue={["alpha"]}
          resetValue={["delta"]}
        >
          <Profiler
            id="public-context"
            onRender={(_id, phase) => {
              inlineMountPhases.push(phase)
            }}
          >
            <PublicContextObserver />
          </Profiler>
          <Profiler
            id="inline-input-slice"
            onRender={(_id, phase) => {
              if (phase !== "mount") {
                inlineInputSliceUpdates += 1
              }
            }}
          >
            <InputSliceObserver />
          </Profiler>
          <Profiler
            id="inline-list-slice"
            onRender={(_id, phase) => {
              if (phase !== "mount") {
                inlineListSliceUpdates += 1
              }
            }}
          >
            <ListSliceObserver />
          </Profiler>
          <FacetedFilterHeader>
            <FacetedFilterTitle render={<h4 />}>
              Status Filter
            </FacetedFilterTitle>
          </FacetedFilterHeader>
          <FacetedFilterInput />
          <FacetedFilterList>{renderProfiledInlineItem}</FacetedFilterList>
        </FacetedFilterInline>
      </main>,
    )
    await nextFrames(3)

    // Initial mount with resetValue outside value plus Title/Input/List registration
    // must NOT trigger synchronous parent/root state or query-state cascades.
    expect(inlineMountPhases).toEqual(["mount"])
    expect(inlineInputSliceUpdates).toBe(0)

    inlineInputSliceUpdates = 0
    inlineListSliceUpdates = 0
    inlineItemUpdates.clear()

    // Toggle "Beta" -> unrelated items, input slice, and list slice must NOT re-render.
    await userEvent.click(inlineView.getByRole("option", { name: /Beta/ }))
    await nextFrames(2)

    expect(
      inlineView
        .getByRole("option", { name: /Beta/ })
        .element()
        .getAttribute("aria-selected"),
    ).toBe("true")
    expect(inlineInputSliceUpdates).toBe(0)
    expect(inlineListSliceUpdates).toBe(0)
    expect(inlineItemUpdates.get("inline-item-gamma") ?? 0).toBe(0)
    expect(inlineItemUpdates.get("inline-item-delta") ?? 0).toBe(0)
    expect(inlineItemUpdates.get("inline-item-epsilon") ?? 0).toBe(0)
    await inlineView.unmount()

    // Standalone Popover FacetedFilter: same isolation & zero root mount cascade.
    const popoverMountPhases: string[] = []
    let popInputSliceUpdates = 0
    let popListSliceUpdates = 0
    const popItemUpdates = new Map<string, number>()

    const renderProfiledPopoverItem = (item: FacetOption<string>) => (
      <Profiler
        key={item.value}
        id={`pop-item-${item.value}`}
        onRender={(id, phase) => {
          if (phase !== "mount") {
            popItemUpdates.set(id, (popItemUpdates.get(id) ?? 0) + 1)
          }
        }}
      >
        <FacetedFilterItem value={item.value} count={item.count}>
          {item.label}
        </FacetedFilterItem>
      </Profiler>
    )

    const popoverView = await render(
      <main className="p-6">
        <FacetedFilter
          title="Status"
          items={MULTI_ITEMS}
          defaultValue={["alpha"]}
          resetValue={["delta"]}
          defaultOpen
        >
          <Profiler
            id="popover-public-context"
            onRender={(_id, phase) => {
              popoverMountPhases.push(phase)
            }}
          >
            <PublicContextObserver />
          </Profiler>
          <Profiler
            id="pop-input-slice"
            onRender={(_id, phase) => {
              if (phase !== "mount") {
                popInputSliceUpdates += 1
              }
            }}
          >
            <InputSliceObserver />
          </Profiler>
          <Profiler
            id="pop-list-slice"
            onRender={(_id, phase) => {
              if (phase !== "mount") {
                popListSliceUpdates += 1
              }
            }}
          >
            <ListSliceObserver />
          </Profiler>
          <FacetedFilterTrigger />
          <FacetedFilterContent>
            <FacetedFilterHeader>
              <FacetedFilterTitle>Status Filter</FacetedFilterTitle>
            </FacetedFilterHeader>
            <FacetedFilterInput />
            <FacetedFilterList>{renderProfiledPopoverItem}</FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      </main>,
    )
    await nextFrames(3)

    expect(popoverMountPhases).toEqual(["mount"])
    expect(popInputSliceUpdates).toBe(0)

    popInputSliceUpdates = 0
    popListSliceUpdates = 0
    popItemUpdates.clear()

    await userEvent.click(popoverView.getByRole("option", { name: /Beta/ }))
    await nextFrames(2)

    expect(
      popoverView
        .getByRole("option", { name: /Beta/ })
        .element()
        .getAttribute("aria-selected"),
    ).toBe("true")
    expect(popInputSliceUpdates).toBe(0)
    expect(popListSliceUpdates).toBe(0)
    expect(popItemUpdates.get("pop-item-gamma") ?? 0).toBe(0)
    expect(popItemUpdates.get("pop-item-delta") ?? 0).toBe(0)
    expect(popItemUpdates.get("pop-item-epsilon") ?? 0).toBe(0)
    await popoverView.unmount()
  })

  it("jumps in O(1) without synthetic Arrow/Home/End keydown loops on searchless non-virtualized typeahead and scrolls match into view", async () => {
    const fortyItems = createFacetItems<FacetOption<string>>(
      Array.from({ length: 40 }, (_, idx) => ({
        value: `opt-${idx}`,
        label: `Opt${String(idx).padStart(2, "0")}`,
      })),
    )

    const view = await render(
      <main className="p-6">
        <FacetedFilterInline
          title="Options"
          items={fortyItems}
          className="h-48 w-64"
        >
          <FacetedFilterList>
            {(item: FacetOption<string>) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      </main>,
    )
    await nextFrames(3)

    const listbox = view.getByRole("listbox").element() as HTMLElement
    const viewport = document.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-viewport"]',
    )!
    listbox.focus()
    await nextFrames(1)

    const syntheticNavKeys: string[] = []
    const navKeyListener = (event: KeyboardEvent) => {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Home" ||
        event.key === "End"
      ) {
        syntheticNavKeys.push(event.key)
      }
    }
    listbox.addEventListener("keydown", navKeyListener)

    await userEvent.keyboard("opt30")
    await nextFrames(2)
    listbox.removeEventListener("keydown", navKeyListener)

    const highlighted = listbox.querySelector<HTMLElement>(
      '[role="option"][data-highlighted]',
    )
    expect(highlighted?.getAttribute("data-label")).toBe("Opt30")
    expect(syntheticNavKeys).toEqual([])

    const optionRect = highlighted!.getBoundingClientRect()
    const viewportRect = viewport.getBoundingClientRect()
    expect(optionRect.top).toBeGreaterThanOrEqual(viewportRect.top - 1)
    expect(optionRect.bottom).toBeLessThanOrEqual(viewportRect.bottom + 1)

    await view.unmount()
  })

  it("blocks CJK IME Enter/Escape in FacetedFilterInput and FacetedFilter, and ignores IME Space/typeahead in searchless FacetedFilterList", async () => {
    const onPopoverValueChange = vi.fn()
    const onPopoverOpenChange = vi.fn()

    const popView = await render(
      <main className="p-6">
        <FacetedFilter
          title="Status"
          items={MULTI_ITEMS}
          defaultOpen
          onValueChange={onPopoverValueChange}
          onOpenChange={onPopoverOpenChange}
        >
          <FacetedFilterTrigger />
          <FacetedFilterContent>
            <FacetedFilterInput />
            <FacetedFilterList>
              {(item: FacetOption<string>) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      </main>,
    )
    await nextFrames(3)

    const input = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="input"]',
    )!
    input.focus()
    await userEvent.keyboard("{ArrowDown}")
    await nextFrames(2)

    // 1. IME Enter (isComposing=true and keyCode=229) must call preventBaseUIHandler() so option is NOT committed
    const composingEnter = new KeyboardEvent("keydown", {
      key: "Enter",
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(composingEnter, "isComposing", { value: true })
    input.dispatchEvent(composingEnter)
    await nextFrames(2)
    expect(onPopoverValueChange).not.toHaveBeenCalled()

    const keyCode229Enter = new KeyboardEvent("keydown", {
      key: "Enter",
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    })
    input.dispatchEvent(keyCode229Enter)
    await nextFrames(2)
    expect(onPopoverValueChange).not.toHaveBeenCalled()

    // 2. IME Escape (keyCode=229 and isComposing=true) on empty input must NOT close FacetedFilter popover
    onPopoverOpenChange.mockClear()
    const keyCode229Esc = new KeyboardEvent("keydown", {
      key: "Escape",
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    })
    input.dispatchEvent(keyCode229Esc)
    await nextFrames(2)
    expect(
      document.querySelector('[data-faceted-filter-part="content"]'),
    ).not.toBeNull()

    // Dispatch Escape keyCode=229 on the popup itself (bypassing input) to prove FacetedFilter handleOpenChange cancels it
    const popupEl = document.querySelector<HTMLElement>(
      '[data-faceted-filter-part="content"]',
    )!
    popupEl.focus()
    const popupKeyCode229Esc = new KeyboardEvent("keydown", {
      key: "Escape",
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    })
    document.dispatchEvent(popupKeyCode229Esc)
    await nextFrames(2)
    expect(
      document.querySelector('[data-faceted-filter-part="content"]'),
    ).not.toBeNull()
    await popView.unmount()

    // 3. Searchless FacetedFilterList ignores IME Space and IME typeahead characters
    const onInlineValueChange = vi.fn()
    const inlineView = await render(
      <main className="p-6">
        <FacetedFilterInline
          title="Searchless IME"
          items={MULTI_ITEMS}
          onValueChange={onInlineValueChange}
        >
          <FacetedFilterList>
            {(item: FacetOption<string>) => (
              <FacetedFilterItem key={item.value} value={item.value}>
                {item.label}
              </FacetedFilterItem>
            )}
          </FacetedFilterList>
        </FacetedFilterInline>
      </main>,
    )
    await nextFrames(3)

    const listbox = inlineView.getByRole("listbox").element() as HTMLElement
    listbox.focus()
    await userEvent.keyboard("{Home}")
    await nextFrames(2)
    expect(
      listbox
        .querySelector('[role="option"][data-highlighted]')
        ?.getAttribute("data-label"),
    ).toBe("Alpha")

    const composingSpace = new KeyboardEvent("keydown", {
      key: " ",
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(composingSpace, "isComposing", { value: true })
    listbox.dispatchEvent(composingSpace)
    await nextFrames(2)
    expect(onInlineValueChange).not.toHaveBeenCalled()

    const keyCode229Space = new KeyboardEvent("keydown", {
      key: " ",
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    })
    listbox.dispatchEvent(keyCode229Space)
    await nextFrames(2)
    expect(onInlineValueChange).not.toHaveBeenCalled()

    const composingTypeahead = new KeyboardEvent("keydown", {
      key: "g",
      bubbles: true,
      cancelable: true,
    })
    Object.defineProperty(composingTypeahead, "isComposing", { value: true })
    listbox.dispatchEvent(composingTypeahead)
    await nextFrames(2)
    expect(
      listbox
        .querySelector('[role="option"][data-highlighted]')
        ?.getAttribute("data-label"),
    ).toBe("Alpha")

    const keyCode229Typeahead = new KeyboardEvent("keydown", {
      key: "g",
      keyCode: 229,
      bubbles: true,
      cancelable: true,
    })
    listbox.dispatchEvent(keyCode229Typeahead)
    await nextFrames(2)
    expect(
      listbox
        .querySelector('[role="option"][data-highlighted]')
        ?.getAttribute("data-label"),
    ).toBe("Alpha")

    await inlineView.unmount()
  })

  it("keeps coarse FacetedFilterTriggerClear hit pad off FacetedFilterTrigger trailing edge while preserving >= 44x44px touch target", async () => {
    await emulateCoarseTouch(390, 844)
    const onValueChange = vi.fn()

    const view = await render(
      <main className="p-8">
        <FacetedFilter
          title="Status"
          items={MULTI_ITEMS}
          defaultValue={["alpha"]}
          onValueChange={onValueChange}
        >
          <FacetedFilterTriggerGroup>
            <FacetedFilterTrigger />
            <FacetedFilterTriggerClear />
          </FacetedFilterTriggerGroup>
          <FacetedFilterContent>
            <FacetedFilterList>
              {(item: FacetOption<string>) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterContent>
        </FacetedFilter>
      </main>,
    )
    await nextFrames(3)

    const trigger = document.querySelector<HTMLElement>(
      '[data-faceted-filter-part="trigger"]',
    )!
    const clearBtn = document.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-trigger-clear"]',
    )!
    const triggerRect = trigger.getBoundingClientRect()
    const hitTarget = document.elementFromPoint(
      triggerRect.right - 2,
      triggerRect.top + triggerRect.height / 2,
    )
    expect(hitTarget).not.toBeNull()
    expect(trigger.contains(hitTarget)).toBe(true)
    expect(clearBtn.contains(hitTarget)).toBe(false)

    const afterStyle = getComputedStyle(clearBtn, "::after")
    expect(Number.parseFloat(afterStyle.width)).toBeGreaterThanOrEqual(44)
    expect(Number.parseFloat(afterStyle.height)).toBeGreaterThanOrEqual(44)

    await view.unmount()
  })

  it("keeps FacetedFilterShowcase async status badge width stable (0 CLS) during Load more", async () => {
    await page.viewport(1280, 900)
    const view = await render(
      <main className="p-6">
        <FacetedFilterShowcase />
      </main>,
    )
    await nextFrames(3)

    await userEvent.click(
      view.getByRole("button", { name: "Local Simulated API" }),
    )
    await userEvent.click(view.getByRole("button", { name: /^Products/ }))

    await expect
      .poll(() => document.body.textContent ?? "")
      .toContain("Loaded 10 / 45")

    const findStatusBadge = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>('[data-slot="badge"]'),
      ).find((el) => el.textContent?.startsWith("Status:")) ?? null
    const findLoadedBadge = () =>
      Array.from(
        document.querySelectorAll<HTMLElement>('[data-slot="badge"]'),
      ).find((el) => el.textContent?.startsWith("Loaded ")) ?? null

    const statusBefore = findStatusBadge()!
    const loadedBefore = findLoadedBadge()!
    const initialStatusWidth = statusBefore.getBoundingClientRect().width
    const initialLoadedLeft = loadedBefore.getBoundingClientRect().left
    const observedStatusWidths: number[] = [initialStatusWidth]
    const observedLoadedLefts: number[] = [initialLoadedLeft]

    const sampleGeometry = () => {
      const s = findStatusBadge()
      const l = findLoadedBadge()
      if (s !== null) {
        observedStatusWidths.push(s.getBoundingClientRect().width)
      }
      if (l !== null) {
        observedLoadedLefts.push(l.getBoundingClientRect().left)
      }
    }

    const observer = new MutationObserver(sampleGeometry)
    observer.observe(statusBefore.parentElement!, {
      childList: true,
      subtree: true,
      characterData: true,
    })

    // 1. Click Load more -> Loaded 10 / 45 -> Loaded 20 / 45 with 0px shift on status/loaded badges
    const loadMoreBtn = document.querySelector<HTMLButtonElement>(
      '[data-slot="faceted-filter-load-more-button"]',
    )!
    await userEvent.click(loadMoreBtn)

    await expect
      .poll(() => findLoadedBadge()?.textContent?.trim())
      .toBe("Loaded 20 / 45")
    sampleGeometry()

    // 2. Type a query -> Status: success -> Status: refetching -> Status: success with 0px shift
    const asyncInput = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="content"] [data-faceted-filter-part="input"]',
    )!
    await userEvent.fill(asyncInput, "audio")
    await expect
      .poll(() => findLoadedBadge()?.textContent?.trim())
      .toBe("Loaded 9 / 9")
    sampleGeometry()
    observer.disconnect()

    for (const width of observedStatusWidths) {
      expect(Math.abs(width - initialStatusWidth)).toBeLessThan(0.5)
    }
    for (const left of observedLoadedLefts) {
      expect(Math.abs(left - initialLoadedLeft)).toBeLessThan(0.5)
    }

    await view.unmount()
  })

  it("renders expanded FacetedFilterDemo with axe/landmark hygiene, disabled filter, custom filter, out-of-page badges, and FacetedFilterClose", async () => {
    await page.viewport(1280, 900)
    const view = await render(
      <main className="p-6">
        <h1>Showcase</h1>
        <h2>Tier 2A</h2>
        <h3>FacetedFilter</h3>
        <FacetedFilterDemo />
      </main>,
    )
    await nextFrames(3)

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    const resolveAccessibleRegionName = (el: HTMLElement): string => {
      const ariaLabel = el.getAttribute("aria-label")?.trim()
      if (ariaLabel) {
        return ariaLabel
      }
      const labelledBy = el.getAttribute("aria-labelledby")?.trim()
      if (!labelledBy) {
        return ""
      }
      return labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
        .filter((text) => text.length > 0)
        .join(" ")
    }

    const regions = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[role="region"], section[aria-label], section[aria-labelledby]',
      ),
    )
    expect(regions.length).toBeGreaterThanOrEqual(1)
    const regionNames = regions.map(resolveAccessibleRegionName)
    expect(regionNames).toContain("Embedded Environment Filter")
    expect(regionNames.every((name) => name.length > 0)).toBe(true)
    expect(new Set(regionNames).size).toBe(regionNames.length)

    const disabledTrigger = view
      .getByRole("button", { name: /Region/ })
      .element() as HTMLButtonElement
    expect(disabledTrigger.disabled).toBe(true)

    const ownerTrigger = view
      .getByRole("button", { name: /^Owner/ })
      .element() as HTMLButtonElement
    expect(ownerTrigger.textContent).toContain("Pat (Archived)")

    await userEvent.click(ownerTrigger)
    await nextFrames(2)

    const ownerInput = document.querySelector<HTMLInputElement>(
      '[data-faceted-filter-part="content"] [data-faceted-filter-part="input"]',
    )!
    await userEvent.fill(ownerInput, "@ada")
    await nextFrames(2)

    const visibleOptions = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-faceted-filter-part="content"] [role="option"]',
      ),
    )
    expect(visibleOptions.map((el) => el.getAttribute("data-label"))).toEqual([
      "Ada Lovelace",
    ])

    const closeBtn = document.querySelector<HTMLButtonElement>(
      '[data-faceted-filter-part="close"]',
    )!
    expect(closeBtn).not.toBeNull()
    await userEvent.click(closeBtn)
    await expect
      .poll(() =>
        document.querySelector('[data-faceted-filter-part="content"]'),
      )
      .toBeNull()

    await view.unmount()
  })

  it("preserves aria-labelledby across two-owner FacetedFilterTitle handovers, avoids root mount cascades, and suppresses list re-renders across 1 <-> 2 input handovers", async () => {
    let siblingRenders = 0
    let listPresenceRenders = 0

    const MemoStateSibling = memo(function MemoStateSibling() {
      useFacetedFilterState()
      useFacetedFilterActions()
      return (
        <Profiler
          id="browser-faceted-state-sibling"
          onRender={() => {
            siblingRenders += 1
          }}
        >
          <span />
        </Profiler>
      )
    })

    const MemoListPresenceObserver = memo(function MemoListPresenceObserver() {
      const hasInput = useFacetedFilterHasInput()
      return (
        <Profiler
          id="browser-faceted-list-presence"
          onRender={() => {
            listPresenceRenders += 1
          }}
        >
          <output data-testid="browser-list-tab-index">
            {hasInput ? -1 : 0}
          </output>
        </Profiler>
      )
    })

    function HandoverAndIsolationHarness({
      showTitleA,
      showTitleB,
      showSecondaryTitle,
      showInputA,
      showInputB,
    }: {
      readonly showTitleA: boolean
      readonly showTitleB: boolean
      readonly showSecondaryTitle: boolean
      readonly showInputA: boolean
      readonly showInputB: boolean
    }) {
      return (
        <main className="p-6">
          <FacetedFilterInline title="Fallback Status" items={MULTI_ITEMS}>
            <MemoStateSibling />
            <MemoListPresenceObserver />
            <FacetedFilterHeader>
              {showTitleA ? (
                <FacetedFilterTitle key="title-a" id="browser-shared-title">
                  Shared Status Title A
                </FacetedFilterTitle>
              ) : null}
              {showTitleB ? (
                <FacetedFilterTitle key="title-b" id="browser-shared-title">
                  Shared Status Title B
                </FacetedFilterTitle>
              ) : null}
              {showSecondaryTitle ? (
                <FacetedFilterTitle key="title-c" id="browser-secondary-title">
                  Secondary Status Title
                </FacetedFilterTitle>
              ) : null}
            </FacetedFilterHeader>
            {showInputA ? (
              <FacetedFilterInput key="input-a" aria-label="Search A" />
            ) : null}
            {showInputB ? (
              <FacetedFilterInput key="input-b" aria-label="Search B" />
            ) : null}
            <FacetedFilterList>
              {(item: FacetOption<string>) => (
                <FacetedFilterItem key={item.value} value={item.value}>
                  {item.label}
                </FacetedFilterItem>
              )}
            </FacetedFilterList>
          </FacetedFilterInline>
        </main>
      )
    }

    const view = await render(
      <HandoverAndIsolationHarness
        showTitleA={true}
        showTitleB={false}
        showSecondaryTitle={false}
        showInputA={true}
        showInputB={false}
      />,
    )
    await nextFrames(2)

    const region = page.getByRole("region")
    const listEl = document.querySelector<HTMLElement>(
      '[data-slot="faceted-filter-list"]',
    )!
    await expect
      .element(region)
      .toHaveAttribute("aria-labelledby", "browser-shared-title")
    expect(listEl.getAttribute("tabindex")).toBe("-1")
    expect(siblingRenders).toBe(1)

    const presenceRendersAtOne = listPresenceRenders

    // Same-ID second title + second input mount: aria-labelledby stays wired, zero extra presence/sibling renders.
    await view.rerender(
      <HandoverAndIsolationHarness
        showTitleA={true}
        showTitleB={true}
        showSecondaryTitle={false}
        showInputA={true}
        showInputB={true}
      />,
    )
    await nextFrames(2)
    await expect
      .element(region)
      .toHaveAttribute("aria-labelledby", "browser-shared-title")
    expect(listEl.getAttribute("tabindex")).toBe("-1")
    expect(listPresenceRenders).toBe(presenceRendersAtOne)
    expect(siblingRenders).toBe(1)

    // Handover: Title A & Input A unmount while Title B & Input B stay mounted.
    await view.rerender(
      <HandoverAndIsolationHarness
        showTitleA={false}
        showTitleB={true}
        showSecondaryTitle={true}
        showInputA={false}
        showInputB={true}
      />,
    )
    await nextFrames(2)
    await expect
      .element(region)
      .toHaveAttribute("aria-labelledby", "browser-shared-title")
    expect(listEl.getAttribute("tabindex")).toBe("-1")
    expect(listPresenceRenders).toBe(presenceRendersAtOne)
    expect(siblingRenders).toBe(1)

    // Title B unmounts -> secondary title becomes primary; Input B unmounts -> list tabIndex flips to 0 once.
    await view.rerender(
      <HandoverAndIsolationHarness
        showTitleA={false}
        showTitleB={false}
        showSecondaryTitle={true}
        showInputA={false}
        showInputB={false}
      />,
    )
    await nextFrames(2)
    await expect
      .element(region)
      .toHaveAttribute("aria-labelledby", "browser-secondary-title")
    expect(listEl.getAttribute("tabindex")).toBe("0")
    expect(listPresenceRenders).toBe(presenceRendersAtOne + 1)
    expect(siblingRenders).toBe(1)

    // Unmounting remaining secondary title falls back to aria-label cleanly.
    await view.rerender(
      <HandoverAndIsolationHarness
        showTitleA={false}
        showTitleB={false}
        showSecondaryTitle={false}
        showInputA={false}
        showInputB={false}
      />,
    )
    await nextFrames(2)
    await expect
      .element(region)
      .toHaveAttribute("aria-label", "Fallback Status")
    expect(region.element().getAttribute("aria-labelledby")).toBeNull()
    expect(siblingRenders).toBe(1)

    await view.unmount()
  })
})
