// @vitest-environment jsdom
import type { BaseUIEvent } from "@base-ui/react/types"
import { act, type KeyboardEvent as ReactKeyboardEvent } from "react"
import { createPortal } from "react-dom"
import { assert, expect, it, vi } from "vitest"

import {
  CommandPanel,
  CommandPanelInput,
  CommandPanelItem,
  CommandPanelList,
} from "@/components/ui/shadcn-extended/command-panel"
import {
  FacetedFilterInline,
  FacetedFilterItem,
  FacetedFilterList,
  createFacetItems,
} from "@/components/ui/shadcn-extended/faceted-filter"
import { createTestRoot } from "../../setup/react-client"

const items = createFacetItems([
  { value: "alpha", label: "Alpha" },
  { value: "beta", label: "Beta" },
])

it.each(["CommandPanel", "FacetedFilter"])(
  "%s keeps portal, editable and IME keys out of list navigation",
  async (picker) => {
    const root = createTestRoot()
    const caller = vi.fn<(event: BaseUIEvent<ReactKeyboardEvent>) => void>()
    const selected = vi.fn()
    const bubble = vi.fn()
    const nestedControls = (
      <>
        {/* An item with its own Enter handler would act before the list sees the event. */}
        <div role="option" aria-label="Nested" aria-selected={false}>
          Nested option
        </div>
        <input aria-label="Nested" />
        <div contentEditable />
        {createPortal(<button>Portal</button>, document.body)}
      </>
    )
    await root.render(
      <div onKeyDown={bubble}>
        {picker === "CommandPanel" ? (
          <CommandPanel>
            <CommandPanelList onKeyDown={caller}>
              <CommandPanelItem value="alpha" onSelect={selected}>
                Alpha
              </CommandPanelItem>
              <CommandPanelItem value="beta" onSelect={selected}>
                Beta
              </CommandPanelItem>
              {nestedControls}
            </CommandPanelList>
          </CommandPanel>
        ) : (
          <FacetedFilterInline
            items={items}
            selectionMode="multiple"
            onValueChange={selected}
          >
            <FacetedFilterList onKeyDown={caller}>
              <FacetedFilterItem value="alpha">Alpha</FacetedFilterItem>
              <FacetedFilterItem value="beta">Beta</FacetedFilterItem>
              {nestedControls}
            </FacetedFilterList>
          </FacetedFilterInline>
        )}
      </div>,
    )

    const list = root.container.querySelector('[role="listbox"]')
    assert(list)
    const option = list.querySelector('[role="option"]')
    assert(option)

    async function press(
      target: Element | null,
      init: KeyboardEventInit,
      prevented = false,
    ) {
      assert(target)
      const event = new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        key: "Enter",
        keyCode: 13,
        ...init,
      })
      if (prevented) event.preventDefault()
      caller.mockClear()
      bubble.mockClear()
      await act(async () => {
        target.dispatchEvent(event)
      })
      expect(caller).toHaveBeenCalledOnce()
      expect(caller.mock.lastCall?.[0].nativeEvent).toBe(event)
      return event
    }

    const nestedOption = list.querySelector(
      '[role="option"][aria-label="Nested"]',
    )
    for (const [target, init] of [
      [document.body.querySelector(":scope > button"), {}],
      [list.querySelector("input"), {}],
      [list.querySelector("[contenteditable]"), {}],
      [list, { isComposing: true }],
      [nestedOption, { isComposing: true }],
      [list, { keyCode: 229 }],
    ] as const) {
      for (const prevented of [false, true]) {
        const event = await press(target, init, prevented)
        expect(caller.mock.lastCall?.[0].baseUIHandlerPrevented).toBe(true)
        expect(event.defaultPrevented).toBe(prevented)
        expect(bubble).toHaveBeenCalledOnce()
        expect(selected).not.toHaveBeenCalled()
      }
    }

    await press(list, { key: "ArrowDown", keyCode: 40 })
    expect(caller.mock.lastCall?.[0].baseUIHandlerPrevented).not.toBe(true)
    expect(list.querySelector("[data-highlighted]")?.textContent).toBe("Alpha")
    await press(option, {})

    expect(selected).toHaveBeenCalledOnce()
  },
)

it("keeps keyboard focus on the CommandPanel input and selects only after IME composition", async () => {
  const root = createTestRoot()
  const selected = vi.fn()
  await root.render(
    <CommandPanel>
      <CommandPanelInput />
      <CommandPanelList>
        <CommandPanelItem value="alpha" onSelect={selected}>
          Alpha
        </CommandPanelItem>
      </CommandPanelList>
    </CommandPanel>,
  )
  const input = root.container.querySelector("input")
  assert(input)
  await act(async () => input.focus())
  const press = async (init: KeyboardEventInit) => {
    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: "Enter",
          keyCode: 13,
          ...init,
        }),
      )
    })
  }
  await press({ key: "ArrowDown", keyCode: 40 })
  expect(root.container.querySelector("[data-highlighted]")?.textContent).toBe(
    "Alpha",
  )
  expect(document.activeElement).toBe(input)
  await press({ isComposing: true })
  await press({ keyCode: 229 })
  expect(selected).not.toHaveBeenCalled()
  await press({})
  expect(selected).toHaveBeenCalledExactlyOnceWith("alpha")
})
