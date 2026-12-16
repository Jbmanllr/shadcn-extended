// @vitest-environment jsdom
import {
  cloneElement,
  isValidElement,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  useSyncedRenderElementId,
  type SyncedRenderElementIdResult,
} from "@/lib/react-utils"
import { createTestRoot } from "../../../setup/react-client"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

type HeadingRenderFn = (
  props: ComponentProps<"h4">,
  state: { readonly active: boolean },
) => ReactElement

type HeadingRender = HeadingRenderFn | ReactElement<ComponentProps<"h4">>

describe("useSyncedRenderElementId", () => {
  it("returns render unchanged when mounted id matches fallbackId, wraps divergent function/element render ids with fallbackId, preserves memoized identity, and recovers when render changes", async () => {
    const snapshots: Array<
      SyncedRenderElementIdResult<HTMLHeadingElement, HeadingRender | undefined>
    > = []
    const observedRenderProps: Array<ComponentProps<"h4">> = []

    const fnWithOverride: HeadingRenderFn = (props, state) => {
      observedRenderProps.push(props)
      return (
        <h4 {...props} id="dom-fn-override" data-active={String(state.active)}>
          fn
        </h4>
      )
    }

    function DynamicOverrideHeading({
      overrideId,
      ...props
    }: ComponentProps<"h4"> & { readonly overrideId?: string | undefined }) {
      return (
        <h4 {...props} id={overrideId ?? props.id}>
          el
        </h4>
      )
    }

    function Harness({
      render,
      id,
      fallbackId,
      tick = 0,
    }: {
      readonly render?: HeadingRender | undefined
      readonly id?: string | undefined
      readonly fallbackId?: string | undefined
      readonly tick?: number | undefined
    }) {
      const result = useSyncedRenderElementId({
        render,
        id,
        fallbackId,
      })
      snapshots.push(result)

      const resolvedId =
        render === undefined ? (id ?? result.fallbackId) : result.syncedId
      let node: ReactNode
      if (typeof result.effectiveRender === "function") {
        node = result.effectiveRender(
          { id: resolvedId, ref: result.ref, className: "title" },
          { active: true },
        )
      } else if (isValidElement(result.effectiveRender)) {
        node = cloneElement(result.effectiveRender, {
          ref: result.ref,
          "data-tick": String(tick),
        } as ComponentProps<"h4">)
      } else {
        node = (
          <h4 id={resolvedId} ref={result.ref} data-tick={String(tick)}>
            default
          </h4>
        )
      }

      return <div data-synced-id={result.syncedId}>{node}</div>
    }

    const root = createTestRoot()

    // 1. Default render (undefined) passes through verbatim without wrapping.
    await root.render(<Harness id="fb-1" />)
    const initial = snapshots.at(-1)!
    expect(initial.fallbackId).toBe("fb-1")
    expect(initial.syncedId).toBe("fb-1")
    expect(initial.effectiveRender).toBeUndefined()

    // 2. Function render overriding mounted DOM id diverges syncedId and wraps
    //    effectiveRender so subsequent renders still receive fallbackId (no sticky loop).
    await root.render(<Harness id="fb-1" render={fnWithOverride} tick={1} />)
    const afterFn = snapshots.at(-1)!
    expect(afterFn.fallbackId).toBe("fb-1")
    expect(afterFn.syncedId).toBe("dom-fn-override")
    expect(afterFn.effectiveRender).not.toBe(fnWithOverride)
    expect(observedRenderProps.at(-1)?.id).toBe("fb-1")

    // Unrelated rerender preserves memoized effectiveRender identity.
    await root.render(<Harness id="fb-1" render={fnWithOverride} tick={2} />)
    const afterFnRerender = snapshots.at(-1)!
    expect(afterFnRerender.syncedId).toBe("dom-fn-override")
    expect(afterFnRerender.effectiveRender).toBe(afterFn.effectiveRender)
    expect(observedRenderProps.at(-1)?.id).toBe("fb-1")

    // Updating fallbackId refreshes effectiveRender to pass the new fallbackId.
    await root.render(<Harness id="fb-2" render={fnWithOverride} tick={3} />)
    const afterFallbackChange = snapshots.at(-1)!
    expect(afterFallbackChange.fallbackId).toBe("fb-2")
    expect(afterFallbackChange.syncedId).toBe("dom-fn-override")
    expect(afterFallbackChange.effectiveRender).not.toBe(
      afterFnRerender.effectiveRender,
    )
    expect(observedRenderProps.at(-1)?.id).toBe("fb-2")

    // 3. Element render overriding DOM id without a static `id` prop on the element
    //    clones effectiveRender with `id: fallbackId` while preserving custom props.
    const elRender = (
      <DynamicOverrideHeading
        overrideId="dom-el-override"
        data-role="heading"
      />
    )
    await root.render(<Harness id="fb-2" render={elRender} tick={4} />)
    const afterEl = snapshots.at(-1)!
    expect(afterEl.fallbackId).toBe("fb-2")
    expect(afterEl.syncedId).toBe("dom-el-override")
    expect(afterEl.effectiveRender).not.toBe(elRender)
    expect(isValidElement(afterEl.effectiveRender)).toBe(true)
    if (isValidElement(afterEl.effectiveRender)) {
      expect(afterEl.effectiveRender.props.id).toBe("fb-2")
      expect(
        (afterEl.effectiveRender.props as Record<string, unknown>)["data-role"],
      ).toBe("heading")
    }

    // 4. Removing custom render immediately recovers syncedId to fallbackId.
    await root.render(<Harness id="fb-2" tick={5} />)
    const afterClear = snapshots.at(-1)!
    expect(afterClear.syncedId).toBe("fb-2")
    expect(afterClear.effectiveRender).toBeUndefined()
  })

  it("creates zero MutationObservers when mounted with ready: false", async () => {
    const observeSpy = vi.fn()
    class SpyMutationObserver {
      observe = observeSpy
      disconnect = vi.fn()
      takeRecords = vi.fn(() => [])
    }
    vi.stubGlobal("MutationObserver", SpyMutationObserver)
    Object.defineProperty(window, "MutationObserver", {
      value: SpyMutationObserver,
      configurable: true,
      writable: true,
    })

    const staticEl = <p id="static-id">desc</p>
    let captured: SyncedRenderElementIdResult<
      HTMLParagraphElement,
      typeof staticEl
    > | null = null

    function ReadyFalseProbe() {
      const result = useSyncedRenderElementId({
        render: staticEl,
        ready: false,
      })
      captured = result
      return <p ref={result.ref} id={result.fallbackId} />
    }

    const root = createTestRoot()
    await root.render(<ReadyFalseProbe />)

    expect(observeSpy).not.toHaveBeenCalled()
    expect(captured!.fallbackId).toBe("static-id")
    expect(captured!.syncedId).toBe("static-id")
    expect(captured!.effectiveRender).toBe(staticEl)
  })
})
