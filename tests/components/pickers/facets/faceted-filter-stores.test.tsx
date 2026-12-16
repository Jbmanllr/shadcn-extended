import { useEffect } from "react"
import { describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import {
  useSlotPresence,
  useSlotRegistrationStore,
  useTitleRegistrySelector,
  useTitleRegistryStore,
} from "@/components/ui/shadcn-extended/faceted-filter-stores"
import { nextFrames } from "../../../setup/browser-helpers"

describe("faceted-filter-stores", () => {
  it("preserves same-ID registration across two-owner handover in useTitleRegistryStore", async () => {
    function TitleOwner({
      register,
      id,
    }: {
      readonly register: (id?: string) => () => void
      readonly id: string
    }) {
      useEffect(() => register(id), [id, register])
      return <span data-owner={id} />
    }

    const observedRegisters: Array<(id?: string) => () => void> = []

    function HandoverHarness({
      showA,
      showB,
    }: {
      readonly showA: boolean
      readonly showB: boolean
    }) {
      const store = useTitleRegistryStore()
      const titleId = useTitleRegistrySelector(store, (s) => s.titleId)
      const titleIds = useTitleRegistrySelector(store, (s) => s.titleIds)
      const hasMountedTitle = useTitleRegistrySelector(
        store,
        (s) => s.hasMountedTitle,
      )
      useEffect(() => {
        observedRegisters.push(store.registerTitle)
      })

      return (
        <div>
          <output
            data-testid="registry-state"
            data-title-id={titleId ?? "none"}
            data-title-ids={titleIds.join(",")}
            data-mounted={String(hasMountedTitle)}
          />
          {showA ? (
            <TitleOwner register={store.registerTitle} id="shared-title" />
          ) : null}
          {showB ? (
            <TitleOwner register={store.registerTitle} id="shared-title" />
          ) : null}
        </div>
      )
    }

    // Owner A registers -> Owner B registers same ID -> Owner A unmounts -> Owner B stays registered
    const view = await render(<HandoverHarness showA={true} showB={false} />)
    const state = page.getByTestId("registry-state")
    await expect.element(state).toHaveAttribute("data-title-id", "shared-title")
    await expect
      .element(state)
      .toHaveAttribute("data-title-ids", "shared-title")
    await expect.element(state).toHaveAttribute("data-mounted", "true")

    await view.rerender(<HandoverHarness showA={true} showB={true} />)
    await expect.element(state).toHaveAttribute("data-title-id", "shared-title")
    await expect
      .element(state)
      .toHaveAttribute("data-title-ids", "shared-title")

    await view.rerender(<HandoverHarness showA={false} showB={true} />)
    await expect.element(state).toHaveAttribute("data-title-id", "shared-title")
    await expect
      .element(state)
      .toHaveAttribute("data-title-ids", "shared-title")
    await expect.element(state).toHaveAttribute("data-mounted", "true")

    await view.rerender(<HandoverHarness showA={false} showB={false} />)
    await expect.element(state).toHaveAttribute("data-title-id", "none")
    await expect.element(state).toHaveAttribute("data-title-ids", "")
    await expect.element(state).toHaveAttribute("data-mounted", "false")
    expect(observedRegisters.length).toBeGreaterThanOrEqual(4)
    expect(new Set(observedRegisters).size).toBe(1)
    await view.unmount()
  })

  it("avoids root mount cascades with store-backed title/slot primitives and suppresses 1<->2+ churn in useSlotPresence", async () => {
    const storeRootRenderSpy = vi.fn()
    const slotPresenceRenderSpy = vi.fn()

    function TitleRegistrant({
      registerTitle,
      id,
    }: {
      readonly registerTitle: (id?: string) => () => void
      readonly id: string
    }) {
      useEffect(() => registerTitle(id), [id, registerTitle])
      return null
    }

    function SlotRegistrant({
      register,
    }: {
      readonly register: () => () => void
    }) {
      useEffect(() => register(), [register])
      return null
    }

    function LeafTitleObserver({
      store,
    }: {
      readonly store: ReturnType<typeof useTitleRegistryStore>
    }) {
      const titleId = useTitleRegistrySelector(store, (s) => s.titleId)
      return <output data-testid="leaf-title-id">{titleId ?? "none"}</output>
    }

    function LeafSlotObserver({
      store,
    }: {
      readonly store: ReturnType<typeof useSlotRegistrationStore>
    }) {
      const hasRegistered = useSlotPresence(store)
      return (
        <output data-testid="leaf-slot-presence">
          {String(hasRegistered)}
        </output>
      )
    }

    function StoreRootHarness() {
      const titleStore = useTitleRegistryStore()
      const slotStore = useSlotRegistrationStore()
      useEffect(() => {
        storeRootRenderSpy()
      })
      return (
        <div>
          <TitleRegistrant
            registerTitle={titleStore.registerTitle}
            id="heading-1"
          />
          <SlotRegistrant register={slotStore.register} />
          <LeafTitleObserver store={titleStore} />
          <LeafSlotObserver store={slotStore} />
        </div>
      )
    }

    const storeView = await render(<StoreRootHarness />)
    await expect
      .element(page.getByTestId("leaf-title-id"))
      .toHaveTextContent("heading-1")
    await expect
      .element(page.getByTestId("leaf-slot-presence"))
      .toHaveTextContent("true")
    expect(storeRootRenderSpy).toHaveBeenCalledTimes(1)
    await storeView.unmount()

    function SlotPresenceChurnHarness({ count }: { readonly count: number }) {
      const slotStore = useSlotRegistrationStore()
      const hasRegistered = useSlotPresence(slotStore)
      const activeCount = hasRegistered ? 1 : 0
      useEffect(() => {
        slotPresenceRenderSpy()
      })
      return (
        <div>
          <output
            data-testid="slot-counter-output"
            data-count={String(activeCount)}
            data-registered={String(hasRegistered)}
          >
            {`${activeCount}:${String(hasRegistered)}`}
          </output>
          {Array.from({ length: count }, (_, index) => (
            <SlotRegistrant key={index} register={slotStore.register} />
          ))}
        </div>
      )
    }

    const counterView = await render(<SlotPresenceChurnHarness count={1} />)
    await expect
      .element(page.getByTestId("slot-counter-output"))
      .toHaveTextContent("1:true")

    const rendersAtOne = slotPresenceRenderSpy.mock.calls.length
    // Increasing from 1 -> 2 -> 3 registrants triggers only the explicit rerender, ZERO extra store notifications.
    await counterView.rerender(<SlotPresenceChurnHarness count={2} />)
    await nextFrames(2)
    expect(slotPresenceRenderSpy.mock.calls.length).toBe(rendersAtOne + 1)

    await counterView.rerender(<SlotPresenceChurnHarness count={3} />)
    await nextFrames(2)
    expect(slotPresenceRenderSpy.mock.calls.length).toBe(rendersAtOne + 2)

    // Dropping from 3 -> 1 triggers only the explicit rerender, ZERO extra store notifications.
    await counterView.rerender(<SlotPresenceChurnHarness count={1} />)
    await nextFrames(2)
    expect(slotPresenceRenderSpy.mock.calls.length).toBe(rendersAtOne + 3)
    await expect
      .element(page.getByTestId("slot-counter-output"))
      .toHaveTextContent("1:true")

    await counterView.rerender(<SlotPresenceChurnHarness count={0} />)
    await expect
      .element(page.getByTestId("slot-counter-output"))
      .toHaveTextContent("0:false")
    await counterView.unmount()
  })
})
