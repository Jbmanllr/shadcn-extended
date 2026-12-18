// @vitest-environment jsdom
import { act, memo, useEffect, useState, type ReactElement } from "react"
import { assert, describe, expect, it, vi } from "vitest"

import { Dialog, DialogContent } from "@/components/ui/dialog"
import {
  CommandPanel,
  CommandPanelEmpty,
  CommandPanelGroup,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
  CommandPanelLoading,
  CommandPanelSeparator,
  useCommandActions,
  useCommandFilteredItems,
  useCommandMeta,
} from "@/components/ui/shadcn-extended/command-panel"
import { createTestRoot } from "../../setup/react-client"

async function renderAndFlush(
  root: ReturnType<typeof createTestRoot>,
  element: ReactElement,
) {
  await act(async () => {
    await root.render(element)
    await Promise.resolve()
  })
}

describe("CommandPanel client visibility, loading, and declarative filtering", () => {
  it("tracks group-empty, separator, list-empty, forceMount, and empty-state visibility through CommandPanel", async () => {
    const root = createTestRoot()

    function renderPanel(search: string) {
      return renderAndFlush(
        root,
        <CommandPanel value={search}>
          <CommandPanelInput placeholder="Search commands..." />
          <CommandPanelList data-testid="list">
            <CommandPanelGroup data-testid="group-1" heading="Suggestions">
              <CommandPanelItem value="calendar">Calendar</CommandPanelItem>
              <CommandPanelSeparator data-testid="sep-in-group-1" />
            </CommandPanelGroup>
            <CommandPanelSeparator data-testid="sep-between" />
            <CommandPanelSeparator data-testid="sep-always" alwaysRender />
            <CommandPanelGroup data-testid="group-2" heading="Settings">
              <CommandPanelItem value="profile">Profile</CommandPanelItem>
            </CommandPanelGroup>
            <CommandPanelGroup
              data-testid="group-forced"
              heading="Pinned"
              forceMount
            >
              <CommandPanelItem value="status">Status</CommandPanelItem>
            </CommandPanelGroup>
          </CommandPanelList>
          <CommandPanelEmpty data-testid="empty">
            No results found.
          </CommandPanelEmpty>
        </CommandPanel>,
      )
    }

    await renderPanel("")

    const list = root.container.querySelector('[data-testid="list"]')
    const group1 = root.container.querySelector('[data-testid="group-1"]')
    const group2 = root.container.querySelector('[data-testid="group-2"]')
    const groupForced = root.container.querySelector(
      '[data-testid="group-forced"]',
    )
    const sepInGroup1 = root.container.querySelector(
      '[data-testid="sep-in-group-1"]',
    )
    const sepBetween = root.container.querySelector(
      '[data-testid="sep-between"]',
    )
    const sepAlways = root.container.querySelector('[data-testid="sep-always"]')
    const empty = root.container.querySelector('[data-testid="empty"]')

    assert(list)
    assert(group1)
    assert(group2)
    assert(groupForced)
    assert(sepInGroup1)
    assert(sepBetween)
    assert(sepAlways)
    assert(empty)

    expect(list.hasAttribute("data-empty")).toBe(false)
    expect(group1.hasAttribute("hidden")).toBe(false)
    expect(group2.hasAttribute("hidden")).toBe(false)
    expect(groupForced.hasAttribute("hidden")).toBe(false)
    expect(sepInGroup1.hasAttribute("hidden")).toBe(false)
    expect(sepBetween.hasAttribute("hidden")).toBe(false)
    expect(sepAlways.hasAttribute("hidden")).toBe(false)
    expect(empty.textContent).toBe("")

    // Filtering to group-2 hides group-1 and its inner separator while keeping list non-empty.
    await renderPanel("profile")
    expect(group1.hasAttribute("hidden")).toBe(true)
    expect(sepInGroup1.hasAttribute("hidden")).toBe(true)
    expect(group2.hasAttribute("hidden")).toBe(false)
    expect(groupForced.hasAttribute("hidden")).toBe(false)
    expect(sepBetween.hasAttribute("hidden")).toBe(false)
    expect(list.hasAttribute("data-empty")).toBe(false)
    expect(empty.textContent).toBe("")

    // Filtering to zero matches hides both standard groups, non-alwaysRender separators, and shows Empty.
    await renderPanel("zzz-no-match")
    expect(group1.hasAttribute("hidden")).toBe(true)
    expect(group2.hasAttribute("hidden")).toBe(true)
    expect(groupForced.hasAttribute("hidden")).toBe(false)
    expect(sepInGroup1.hasAttribute("hidden")).toBe(true)
    expect(sepBetween.hasAttribute("hidden")).toBe(true)
    expect(sepAlways.hasAttribute("hidden")).toBe(false)
    expect(list.getAttribute("data-empty")).toBe("")
    expect(empty.textContent).toBe("No results found.")

    // Clearing the query restores all groups, separators, and clears Empty.
    await renderPanel("")
    expect(group1.hasAttribute("hidden")).toBe(false)
    expect(group2.hasAttribute("hidden")).toBe(false)
    expect(sepInGroup1.hasAttribute("hidden")).toBe(false)
    expect(sepBetween.hasAttribute("hidden")).toBe(false)
    expect(list.hasAttribute("data-empty")).toBe(false)
    expect(empty.textContent).toBe("")
  })

  it("ref-counts concurrent CommandPanelLoading mounts, sets aria-busy on list, and suppresses CommandPanelEmpty until all unmount", async () => {
    const root = createTestRoot()

    function renderLoadingPanel(loadingCount: number) {
      return renderAndFlush(
        root,
        <CommandPanel value="zzz-no-match">
          <CommandPanelInput placeholder="Search..." />
          <CommandPanelList data-testid="list">
            <CommandPanelItem value="calendar">Calendar</CommandPanelItem>
          </CommandPanelList>
          <CommandPanelEmpty data-testid="empty">
            No results found.
          </CommandPanelEmpty>
          {loadingCount >= 1 ? (
            <CommandPanelLoading>Loading primary...</CommandPanelLoading>
          ) : null}
          {loadingCount >= 2 ? (
            <CommandPanelLoading progress={50}>
              Loading secondary...
            </CommandPanelLoading>
          ) : null}
        </CommandPanel>,
      )
    }

    await renderLoadingPanel(0)
    const list = root.container.querySelector('[data-testid="list"]')
    const empty = root.container.querySelector('[data-testid="empty"]')
    assert(list)
    assert(empty)

    expect(list.getAttribute("aria-busy")).toBeNull()
    expect(empty.textContent).toBe("No results found.")

    await renderLoadingPanel(1)
    expect(list.getAttribute("aria-busy")).toBe("true")
    expect(empty.textContent).toBe("")

    await renderLoadingPanel(2)
    expect(list.getAttribute("aria-busy")).toBe("true")
    expect(empty.textContent).toBe("")

    // Unmounting one loading slot keeps busy/suppressed while another stays mounted.
    await renderLoadingPanel(1)
    expect(list.getAttribute("aria-busy")).toBe("true")
    expect(empty.textContent).toBe("")

    // Unmounting the final loading slot clears aria-busy and reveals Empty.
    await renderLoadingPanel(0)
    expect(list.getAttribute("aria-busy")).toBeNull()
    expect(empty.textContent).toBe("No results found.")
  })

  it("batches 200 declarative item visibility updates into a single flush and coalesces dynamic child mount/unmount transitions", async () => {
    const root = createTestRoot()
    const items = Array.from({ length: 200 }, (_, i) => ({
      id: `item-${i}`,
      group: i % 5,
      value: i < 5 ? `match-target-${i}` : `other-entry-${i}`,
    }))

    let emptyRenderCount = 0
    let group0RenderCount = 0
    let group1RenderCount = 0

    const MemoizedEmpty = memo(function MemoizedEmpty() {
      return (
        <CommandPanelEmpty
          data-testid="batched-empty"
          render={(props) => {
            emptyRenderCount += 1
            return <div {...props} />
          }}
        >
          Nothing matched.
        </CommandPanelEmpty>
      )
    })

    const MemoizedStaticList = memo(function MemoizedStaticList() {
      return (
        <CommandPanelList data-testid="batched-list">
          {[0, 1, 2, 3, 4].map((groupIndex) => (
            <CommandPanelGroup
              key={groupIndex}
              data-testid={`batched-group-${groupIndex}`}
              heading={`Group ${groupIndex}`}
              render={
                groupIndex === 0
                  ? (props) => {
                      group0RenderCount += 1
                      return <div {...props} />
                    }
                  : groupIndex === 1
                    ? (props) => {
                        group1RenderCount += 1
                        return <div {...props} />
                      }
                    : undefined
              }
            >
              {items
                .filter((item) => item.group === groupIndex)
                .map((item) => (
                  <CommandPanelItem key={item.id} value={item.value}>
                    {item.value}
                  </CommandPanelItem>
                ))}
            </CommandPanelGroup>
          ))}
        </CommandPanelList>
      )
    })

    const memoizedBody = (
      <>
        <CommandPanelInput placeholder="Search 200 items..." />
        <MemoizedStaticList />
        <MemoizedEmpty />
      </>
    )

    await renderAndFlush(
      root,
      <CommandPanel value="">{memoizedBody}</CommandPanel>,
    )

    const list = root.container.querySelector('[data-testid="batched-list"]')
    const empty = root.container.querySelector('[data-testid="batched-empty"]')
    const group0 = root.container.querySelector(
      '[data-testid="batched-group-0"]',
    )
    const group1 = root.container.querySelector(
      '[data-testid="batched-group-1"]',
    )
    assert(list)
    assert(empty)
    assert(group0)
    assert(group1)

    expect(list.hasAttribute("data-empty")).toBe(false)
    expect(group0.hasAttribute("hidden")).toBe(false)
    expect(group1.hasAttribute("hidden")).toBe(false)

    // Filter 200 -> 1 item (only item-0 in group-0 matches): group-1 re-renders once
    // on batched flush while group-0 and Empty stay untouched.
    const emptyBeforePartial = emptyRenderCount
    const g0BeforePartial = group0RenderCount
    const g1BeforePartial = group1RenderCount

    await renderAndFlush(
      root,
      <CommandPanel value="match-target-0">{memoizedBody}</CommandPanel>,
    )

    expect(list.hasAttribute("data-empty")).toBe(false)
    expect(group0.hasAttribute("hidden")).toBe(false)
    expect(group1.hasAttribute("hidden")).toBe(true)
    expect(empty.textContent).toBe("")
    expect(emptyRenderCount - emptyBeforePartial).toBe(0)
    expect(group0RenderCount - g0BeforePartial).toBe(0)
    expect(group1RenderCount - g1BeforePartial).toBe(1)

    // Filter 1 -> 0 items: Empty re-renders once (not per hidden item).
    const emptyBeforeEmpty = emptyRenderCount
    await renderAndFlush(
      root,
      <CommandPanel value="zzz-none">{memoizedBody}</CommandPanel>,
    )
    expect(list.getAttribute("data-empty")).toBe("")
    expect(group0.hasAttribute("hidden")).toBe(true)
    expect(empty.textContent).toBe("Nothing matched.")
    expect(emptyRenderCount - emptyBeforeEmpty).toBe(1)

    // Descendant-owned dynamic child mounts/unmounts (without re-rendering CommandPanel)
    // coalesce into a single microtask flush.
    let setDynamicItems!: (next: readonly string[]) => void
    let dynamicEmptyRenders = 0

    function DynamicItemsBranch() {
      const [dynamicItems, setItems] = useState<readonly string[]>(["alpha"])
      setDynamicItems = setItems
      return (
        <>
          {dynamicItems.map((entry) => (
            <CommandPanelItem key={entry} value={entry}>
              {entry}
            </CommandPanelItem>
          ))}
        </>
      )
    }

    const dynamicRoot = createTestRoot()
    await renderAndFlush(
      dynamicRoot,
      <CommandPanel defaultValue="">
        <CommandPanelList data-testid="dynamic-list">
          <CommandPanelGroup data-testid="dynamic-group" heading="Dynamic">
            <DynamicItemsBranch />
          </CommandPanelGroup>
        </CommandPanelList>
        <CommandPanelEmpty
          data-testid="dynamic-empty"
          render={(props) => {
            dynamicEmptyRenders += 1
            return <div {...props} />
          }}
        >
          Empty dynamic list
        </CommandPanelEmpty>
      </CommandPanel>,
    )

    const dynamicList = dynamicRoot.container.querySelector(
      '[data-testid="dynamic-list"]',
    )
    const dynamicGroup = dynamicRoot.container.querySelector(
      '[data-testid="dynamic-group"]',
    )
    const dynamicEmpty = dynamicRoot.container.querySelector(
      '[data-testid="dynamic-empty"]',
    )
    assert(dynamicList)
    assert(dynamicGroup)
    assert(dynamicEmpty)

    expect(dynamicList.hasAttribute("data-empty")).toBe(false)
    expect(dynamicGroup.hasAttribute("hidden")).toBe(false)

    // Unmount the final dynamic item -> group hides & list becomes empty via microtask flush.
    const beforeUnmount = dynamicEmptyRenders
    await act(async () => {
      setDynamicItems([])
      await Promise.resolve()
    })
    expect(dynamicGroup.hasAttribute("hidden")).toBe(true)
    expect(dynamicList.getAttribute("data-empty")).toBe("")
    expect(dynamicEmpty.textContent).toBe("Empty dynamic list")
    expect(dynamicEmptyRenders - beforeUnmount).toBe(1)

    // Mount 10 dynamic items at once -> coalesces into a single Empty re-render.
    const beforeBatchMount = dynamicEmptyRenders
    await act(async () => {
      setDynamicItems(Array.from({ length: 10 }, (_, i) => `dyn-${i}`))
      await Promise.resolve()
    })
    expect(dynamicGroup.hasAttribute("hidden")).toBe(false)
    expect(dynamicList.hasAttribute("data-empty")).toBe(false)
    expect(dynamicEmpty.textContent).toBe("")
    expect(dynamicEmptyRenders - beforeBatchMount).toBe(1)
  })

  it("handles items + static JSX fallback vs useCommandFilteredItems consumer and keeps shouldFilter=false render-isolated", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const root = createTestRoot()

    // Static JSX items alongside `items` prop still filter declaratively and warn once.
    await renderAndFlush(
      root,
      <CommandPanel items={["Calendar", "Settings"]} value="set">
        <CommandPanelInput placeholder="Search..." />
        <CommandPanelList>
          <CommandPanelItem data-testid="static-cal" value="Calendar">
            Calendar
          </CommandPanelItem>
          <CommandPanelItem data-testid="static-set" value="Settings">
            Settings
          </CommandPanelItem>
        </CommandPanelList>
      </CommandPanel>,
    )
    expect(
      root.container.querySelector('[data-testid="static-cal"]'),
    ).toBeNull()
    expect(
      root.container.querySelector('[data-testid="static-set"]'),
    ).not.toBeNull()
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("CommandPanelCollection"),
    )

    // With an active useCommandFilteredItems consumer, keyword-matched items are not double-filtered.
    interface KeywordItem {
      readonly id: string
      readonly label: string
      readonly keywords: readonly string[]
    }
    const keywordItems: readonly KeywordItem[] = [
      { id: "deploy", label: "Deploy Production", keywords: ["ship"] },
      { id: "billing", label: "Manage Billing", keywords: ["invoice"] },
    ]
    function FilteredConsumerList() {
      const filtered = useCommandFilteredItems<KeywordItem>()
      return (
        <>
          {filtered.map((item) => (
            <CommandPanelItem<KeywordItem>
              key={item.id}
              data-testid={`consumer-${item.id}`}
              value={item}
            >
              {item.label}
            </CommandPanelItem>
          ))}
        </>
      )
    }

    await renderAndFlush(
      root,
      <CommandPanel<KeywordItem>
        items={keywordItems}
        itemToStringValue={(item) => item.label}
        value="ship"
      >
        <CommandPanelInput placeholder="Search..." />
        <CommandPanelList>
          <FilteredConsumerList />
        </CommandPanelList>
      </CommandPanel>,
    )
    expect(
      root.container.querySelector('[data-testid="consumer-deploy"]'),
    ).not.toBeNull()
    expect(
      root.container.querySelector('[data-testid="consumer-billing"]'),
    ).toBeNull()

    // Split-context isolation: updating search with shouldFilter={false} does not re-render
    // useCommandActions, useCommandMeta, or memoized CommandPanelItem children.
    const counts = { actions: 0, meta: 0, itemChild: 0 }
    function ActionsProbe() {
      useCommandActions()
      useEffect(() => {
        counts.actions += 1
      })
      return null
    }
    function MetaProbe() {
      useCommandMeta()
      useEffect(() => {
        counts.meta += 1
      })
      return null
    }
    function ItemChildProbe() {
      useEffect(() => {
        counts.itemChild += 1
      })
      return <span>Alpha</span>
    }

    const stableTree = (
      <>
        <ActionsProbe />
        <MetaProbe />
        <CommandPanelInput placeholder="Search..." />
        <CommandPanelList>
          <CommandPanelItem value="alpha">
            <ItemChildProbe />
          </CommandPanelItem>
        </CommandPanelList>
      </>
    )

    const isoRoot = createTestRoot()
    await renderAndFlush(
      isoRoot,
      <CommandPanel shouldFilter={false} value="">
        {stableTree}
      </CommandPanel>,
    )
    const before = { ...counts }
    await renderAndFlush(
      isoRoot,
      <CommandPanel shouldFilter={false} value="xyz">
        {stableTree}
      </CommandPanel>,
    )
    expect(counts).toEqual(before)
  })

  it("stops WebKit IME keyCode=229 Escape in CommandPanelInput from dismissing a host Dialog", async () => {
    const onOpenChange = vi.fn()
    const root = createTestRoot()
    await renderAndFlush(
      root,
      <Dialog defaultOpen onOpenChange={onOpenChange}>
        <DialogContent>
          <CommandPanel>
            <CommandPanelInput placeholder="Search commands..." />
            <CommandPanelList>
              <CommandPanelItem value="calendar">Calendar</CommandPanelItem>
            </CommandPanelList>
          </CommandPanel>
        </DialogContent>
      </Dialog>,
    )

    const input = document.querySelector<HTMLInputElement>(
      '[data-slot="dialog-content"] input',
    )
    assert(input)
    input.focus()

    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          keyCode: 229,
          bubbles: true,
          cancelable: true,
        }),
      )
      await Promise.resolve()
    })

    expect(onOpenChange).not.toHaveBeenCalled()
    expect(
      document.querySelector('[data-slot="dialog-content"]'),
    ).not.toBeNull()

    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      )
      await Promise.resolve()
    })

    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
  })
})
